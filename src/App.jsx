import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './ui/pages/LoginPage';
import DashboardPage from './ui/pages/DashboardPage';
import InventoryPage from './ui/pages/InventoryPage';
import OrdersPage from './ui/pages/OrdersPage';
import CashierPage from './ui/pages/CashierPage';
import POSPage from './ui/pages/POSPage';
import Layout from './ui/components/Layout';
import { isSessionValid, clearSession } from './infrastructure/api';
import { requestForToken, onForegroundMessage } from './infrastructure/firebase';
import { handleRemotePrint, initQZSecurity } from './infrastructure/PrinterService';
import './index.css';

// Initialize QZ Security early
initQZSecurity();

const BranchesPage       = React.lazy(() => import('./ui/pages/BranchesPage'));
const UsersPage          = React.lazy(() => import('./ui/pages/UsersPage'));
const TablesPage         = React.lazy(() => import('./ui/pages/TablesPage'));
const CategoriesPage     = React.lazy(() => import('./ui/pages/CategoriesPage'));
const BrandsPage         = React.lazy(() => import('./ui/pages/BrandsPage'));
const BankAccountsPage   = React.lazy(() => import('./ui/pages/BankAccountsPage'));
const PrinterSettingsPage = React.lazy(() => import('./ui/pages/PrinterSettingsPage'));
const WeeklyPlanningPage  = React.lazy(() => import('./ui/pages/WeeklyPlanningPage'));
const InventoryReportPage = React.lazy(() => import('./ui/pages/InventoryReportPage'));
const KitchenDisplayPage  = React.lazy(() => import('./ui/pages/KitchenDisplayPage'));
const CustomersPage       = React.lazy(() => import('./ui/pages/CustomersPage'));

const Lazy = ({ children }) => <React.Suspense fallback={<div className="p-8 text-primary-400">Cargando...</div>}>{children}</React.Suspense>;

// Checks token validity on mount and when the tab regains focus
const ProtectedRoute = ({ children }) => {
  const [valid, setValid] = useState(() => isSessionValid());

  useEffect(() => {
    const check = () => {
      if (!isSessionValid()) {
        clearSession();
        setValid(false);
      }
    };

    // Check immediately
    check();

    // Re-check every minute
    const interval = setInterval(check, 60 * 1000);

    // Re-check when tab becomes visible again (user returns to the tab)
    const handleVisibility = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', handleVisibility);

    // Re-check when window regains focus
    window.addEventListener('focus', check);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', check);
    };
  }, []);

  if (!valid) return <Navigate to="/login" replace />;
  return children;
};

function App() {
  useEffect(() => {
    // Check permission and request token on mount if already granted
    const initNotifications = async () => {
      try {
        if (typeof Notification === 'undefined') return;
        let permission = Notification.permission;
        if (permission === 'granted') {
          requestForToken();
        } else if (permission === 'default') {
          console.warn("FCM: Permission is 'default'. User must click to enable.");
          // We can't request automatically in some browsers, so we rely on the UI buttons
        }
      } catch (err) {
        console.error("Error checking notification permission:", err);
      }
    };

    initNotifications();

    // Channel for cross-tab communication
    const channel = new BroadcastChannel('fcm_updates');

    let unsubscribe = () => {};
    let cancelled = false;

    // Listen for foreground messages
    const handleForegroundMessage = (payload) => {
      const { type, order_id, origin_host } = payload.data || {};

      console.log('%c🚀 NOTIFICACIÓN RECIBIDA DEL SERVIDOR', 'background: #22c55e; color: white; font-weight: bold; font-size: 14px; padding: 4px; border-radius: 4px;');
      console.log('%cTIPO:', 'font-weight: bold;', type);
      console.log('%cID:', 'font-weight: bold;', order_id || payload?.data?.session_id);
      console.log('%cORIGEN:', 'font-weight: bold;', origin_host || 'Desconocido (Servidor viejo)');
      console.log('%cPAYLOAD COMPLETO:', 'color: #94a3b8;', payload);
      
      // Filter by origin_host to avoid cross-environment triggers (dev vs prod)
      const isLocal = window.location.host.includes('localhost') || window.location.host.includes('127.0.0.1');
      if (origin_host) {
        if (origin_host !== window.location.host) {
          console.warn(`%c[FCM] Ignorando mensaje de otro entorno (${origin_host}). Nosotros somos: ${window.location.host}`, 'color: #f59e0b; font-weight: bold;');
          return;
        }
      } else if (isLocal) {
        // Si estamos en LOCAL y llega sin origin_host, asumimos que viene de PROD (viejo) y lo ignoramos
        console.warn('%c[FCM] Ignorando mensaje sin origin_host (viene de Producción antigua).', 'color: #f59e0b; font-weight: bold;');
        return;
      }
      
      // Broadcast to other tabs
      channel.postMessage(payload);
      
      // Anti-rebote (Debounce) CROSS-TAB para evitar impresiones dobles en múltiples pestañas
      const printKey = `last_print_${payload?.data?.type}_${payload?.data?.order_id || payload?.data?.session_id}`;
      const lastPrint = localStorage.getItem(printKey);
      const now = Date.now();

      // Si se imprimió hace menos de 8 segundos en cualquier pestaña, ignorar
      if (lastPrint && (now - parseInt(lastPrint)) < 8000) {
        console.log('%c[FCM] Ignorando impresión duplicada (ya procesada en otra pestaña)', 'color: #f59e0b; font-weight: bold;');
        return;
      }

      // Marcar como procesado inmediatamente en todas las pestañas vía localStorage
      localStorage.setItem(printKey, now.toString());

      // Handle automatic printing if it's a print request
      if (type === 'print_request' && order_id) {
        console.log('Triggering remote print for order:', order_id);
        handleRemotePrint(order_id);
      } else if (type === 'print_kitchen_request' && order_id) {
        console.log('Triggering remote kitchen print for order:', order_id);
        import('./infrastructure/PrinterService').then(({ handleRemoteKitchenPrint }) => {
          handleRemoteKitchenPrint(order_id);
        });
      } else if (type === 'print_cash_request' && payload?.data?.session_id) {
        import('./infrastructure/PrinterService').then(({ handleRemoteCashPrint }) => {
          handleRemoteCashPrint(payload.data.session_id);
        });
      } else if (type === 'print_inventory_request') {
        import('./infrastructure/PrinterService').then(({ handleRemoteInventoryPrint }) => {
          handleRemoteInventoryPrint(payload.data.filter, payload.data.branch_id);
        });
      }

      // Show browser notification if there is a notification block
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        if (payload?.notification) {
          new Notification(payload.notification.title, {
            body: payload.notification.body,
          });
        } else if (payload?.data && payload?.data?.type) {
          // Si es un data-only message, mostrar notificación manual amigable
          let title = "Nueva Notificación";
          let body = "Hay una nueva actualización en el sistema.";
          
          if (payload.data.type === 'print_kitchen_request') {
            title = "Imprimiendo Comanda";
            body = "Comanda de cocina enviada a la impresora.";
          } else if (payload.data.type === 'print_request') {
            title = "Imprimiendo Ticket";
            body = "Ticket de venta enviado a la impresora.";
          }
          new Notification(title, { body, icon: '/favicon.png' });
        }
      }

      // Dispatch custom event for components to listen in THIS tab
      console.log('Dispatching fcm-message event to current window...');
      window.dispatchEvent(new CustomEvent('fcm-message', { detail: payload }));
    };

    onForegroundMessage(handleForegroundMessage).then((cleanup) => {
      if (cancelled) cleanup();
      else unsubscribe = cleanup;
    });

    // Listen for messages from OTHER tabs
    channel.onmessage = (event) => {
      console.log('%c FCM RECEIVED from another tab:', 'background: #ff8800; color: white; font-weight: bold;', event.data);
      window.dispatchEvent(new CustomEvent('fcm-message', { detail: event.data }));
    };

    return () => {
      cancelled = true;
      unsubscribe();
      channel.close();
    };
  }, []);

  // Note: Polling removed to rely exclusively on FCM events as per user request

  return (
    <Router>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        
        <Route path="/kitchen" element={<ProtectedRoute><Lazy><KitchenDisplayPage /></Lazy></ProtectedRoute>} />

        <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard"  element={<DashboardPage />} />
          <Route path="inventory"  element={<InventoryPage />} />
          <Route path="inventory/categories" element={<Lazy><CategoriesPage /></Lazy>} />
          <Route path="inventory/brands"     element={<Lazy><BrandsPage /></Lazy>} />
          <Route path="inventory/report"     element={<Lazy><InventoryReportPage /></Lazy>} />
          <Route path="orders"     element={<OrdersPage />} />
          <Route path="pos"        element={<POSPage />} />
          <Route path="cashier"    element={<CashierPage />} />
          <Route path="branches"   element={<Lazy><BranchesPage /></Lazy>} />
          <Route path="users"      element={<Lazy><UsersPage /></Lazy>} />
          <Route path="tables"     element={<Lazy><TablesPage /></Lazy>} />
          <Route path="bank-accounts" element={<Lazy><BankAccountsPage /></Lazy>} />
          <Route path="printers" element={<Lazy><PrinterSettingsPage /></Lazy>} />
          <Route path="planning" element={<Lazy><WeeklyPlanningPage /></Lazy>} />
          <Route path="customers" element={<Lazy><CustomersPage /></Lazy>} />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;
