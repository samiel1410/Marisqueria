import axios from 'axios';

const getBaseUrl = () => {
  // Vite selecciona automáticamente el valor de .env o .env.production según el comando (npm run dev vs npm run build)
  return import.meta.env.VITE_API_URL || '/api/public';
};

export const BASE_URL = getBaseUrl();

const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

// Attach token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
}, (error) => Promise.reject(error));

// Handle responses
api.interceptors.response.use((response) => response, (error) => {
  if (error.response?.status === 401 && !window.location.pathname.includes('/login')) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
    return Promise.reject(error);
  }

  if (error.response) {
    const msg = error.response.data?.error || error.response.data?.message || error.response.statusText;
    console.error('API error:', msg);
  } else if (error.request) {
    console.error('No response from server');
  }

  return Promise.reject(error);
});

function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

// Decode JWT expiry without a library
export function getTokenExpiry(token) {
  try {
    const payload = JSON.parse(decodeBase64Url(token.split('.')[1]));
    return payload.exp ? payload.exp * 1000 : null; // ms
  } catch {
    return null;
  }
}

export async function fetchAuthenticatedBlob(path) {
  const response = await api.get(path, { responseType: 'blob' });
  return response.data;
}

export async function downloadAuthenticatedFile(path, filename) {
  const blob = await fetchAuthenticatedBlob(path);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function openAuthenticatedPdf(path) {
  const newWindow = window.open('', '_blank');
  try {
    const blob = await fetchAuthenticatedBlob(path);
    const url = URL.createObjectURL(blob);
    if (newWindow) {
      newWindow.opener = null;
      newWindow.location.href = url;
    } else {
      window.location.href = url;
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    if (newWindow) newWindow.close();
    throw error;
  }
}

// Returns true if token exists and is not expired
export function isSessionValid() {
  const token = localStorage.getItem('token');
  if (!token) return false;
  const expiry = getTokenExpiry(token);
  if (!expiry) return false;
  return Date.now() < expiry;
}

// Clear session data
export function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

export default api;
