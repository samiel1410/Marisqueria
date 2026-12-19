import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Waves, Shell, Fish, User, Lock, LogIn, Eye, EyeOff } from 'lucide-react';
import api from '../../infrastructure/api';
import { isSessionValid } from '../../infrastructure/api';

const LoginPage = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  // If already logged in with a valid session, skip login
  React.useEffect(() => {
    if (isSessionValid()) navigate('/dashboard', { replace: true });
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const response = await api.post('/login', { username: username.trim(), password });
      if (!response.data.token || !response.data.user) {
        setError('El servidor no completó el inicio de sesión. Inténtalo más tarde.');
        return;
      }

      localStorage.setItem('token', response.data.token);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      navigate('/dashboard');
    } catch (err) {
      if (err.response) {
        const errorMessage = err.response.data?.error || err.response.data?.message;
        if (err.response.status === 401) {
          setError('Usuario o contraseña incorrectos. Por favor, verifica tus datos.');
        } else if (errorMessage === 'Database migration failed') {
          setError('El servicio de acceso no pudo preparar la base de datos. Inténtalo más tarde o contacta al administrador.');
        } else if (err.response.status >= 500) {
          setError('El servidor no pudo completar el inicio de sesión. Inténtalo más tarde.');
        } else if (errorMessage) {
          setError(errorMessage);
        } else {
          setError('Error en el servidor. Inténtalo más tarde.');
        }
      } else if (err.request) {
        setError('No se pudo conectar con el servidor. Verifica tu conexión a internet.');
      } else {
        setError('Ocurrió un error al intentar iniciar sesión.');
      }
      console.error('Login request failed', err.response?.status ?? 'network error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Left Side - Branding */}
      <div className="hidden lg:flex lg:w-[54%] xl:w-[58%] relative overflow-hidden bg-primary-950">
        {/* Fondo océano */}
        <div className="absolute inset-0 bg-gradient-to-br from-primary-950 via-primary-900 to-[#075a9e]"></div>

        {/* Sol naranja/amarillo del logo */}
        <div className="absolute -top-20 -right-20 w-96 h-96 rounded-full bg-gradient-to-br from-sun-300 via-accent-400 to-accent-600 opacity-30 blur-3xl"></div>
        <div className="absolute top-14 right-16 w-36 h-36 xl:w-44 xl:h-44 rounded-full bg-gradient-to-br from-sun-200 via-sun-300 to-accent-500 shadow-2xl shadow-accent-500/30"></div>
        <div className="absolute top-6 right-8 w-52 h-52 xl:w-60 xl:h-60 rounded-full border border-white/15"></div>

        {/* Brillos cian y verde palmera */}
        <div className="absolute -bottom-24 -left-16 w-[28rem] h-[28rem] rounded-full bg-brand-400/30 blur-3xl"></div>
        <div className="absolute bottom-16 right-8 w-56 h-56 rounded-full bg-success-400/20 blur-3xl"></div>
        <div className="absolute top-28 left-16 w-28 h-28 rounded-full border border-brand-300/25 animate-pulse-soft"></div>
        <div className="absolute top-52 left-28 w-4 h-4 rounded-full bg-sun-300/80"></div>
        <div className="absolute top-40 left-56 w-2.5 h-2.5 rounded-full bg-brand-300/80"></div>
        <div className="absolute bottom-64 right-24 w-3 h-3 rounded-full bg-accent-300/80"></div>

        {/* Olas del logo */}
        <div className="absolute bottom-0 left-0 right-0 h-56 opacity-80">
          <svg viewBox="0 0 1440 320" className="w-full h-full" preserveAspectRatio="none">
            <path fill="#0ca1db" fillOpacity="0.28" d="M0,160L60,149.3C120,139,240,117,360,138.7C480,160,600,224,720,224C840,224,960,160,1080,128C1200,96,1320,96,1380,96L1440,96L1440,320L0,320Z" />
            <path fill="#0ca1db" fillOpacity="0.35" d="M0,192L60,181.3C120,171,240,149,360,170.7C480,192,600,256,720,250.7C840,245,960,171,1080,138.7C1200,107,1320,117,1380,122.7L1440,128L1440,320L0,320Z" />
          </svg>
        </div>

        {/* Content */}
        <div className="relative z-10 flex flex-col justify-center px-12 xl:px-20 py-12">
          <div className="mb-6 max-w-xl">
            <div className="inline-flex p-1.5 mb-6 rounded-[1.9rem] bg-gradient-to-r from-brand-400 via-sun-300 to-accent-500 shadow-2xl shadow-primary-950/40">
              <div className="bg-white rounded-[1.6rem] px-5 py-3">
                <img
                  src="/logo-la-playita.png"
                  alt="La Playita 593 Marisquería"
                  className="w-full h-auto max-h-28 object-contain"
                />
              </div>
            </div>

            <p className="text-sm xl:text-base font-bold uppercase tracking-[0.22em] text-brand-200 mb-3">
              Sistema POS de La Playita 593
            </p>

            <h1 className="text-4xl xl:text-5xl font-display font-bold text-white leading-tight mb-4">
              Gestiona tu<br />
              <span className="bg-gradient-to-r from-brand-300 via-sun-300 to-accent-400 bg-clip-text text-transparent">negocio</span> con<br />
              estilo
            </h1>

            <p className="text-lg text-primary-100/90 max-w-md leading-relaxed">
              Pedidos, inventario, caja y ventas en un solo lugar, con la frescura del mar.
            </p>
          </div>

          {/* Feature Pills */}
          <div className="flex flex-wrap gap-3 mt-2">
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-brand-400/15 border border-brand-300/30 text-white/90 text-sm backdrop-blur-sm">
              <Fish className="w-4 h-4 text-brand-300" />
              <span>Gestión de Pedidos</span>
            </div>
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-accent-500/15 border border-accent-300/30 text-white/90 text-sm backdrop-blur-sm">
              <Shell className="w-4 h-4 text-accent-300" />
              <span>Control de Inventario</span>
            </div>
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-success-500/15 border border-success-300/30 text-white/90 text-sm backdrop-blur-sm">
              <Waves className="w-4 h-4 text-success-300" />
              <span>Reportes en Tiempo Real</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Side - Login Form */}
      <div className="flex-1 relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-white via-primary-50 to-brand-50 p-6 sm:p-8 lg:p-12">
        {/* Brillos decorativos del logo */}
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-brand-200/50 blur-3xl"></div>
        <div className="absolute -bottom-28 -left-24 w-72 h-72 rounded-full bg-accent-200/50 blur-3xl"></div>
        <div className="absolute bottom-16 right-10 w-28 h-28 rounded-full bg-success-200/40 blur-2xl"></div>

        <div className="relative w-full max-w-md">
          {/* Mobile Logo */}
          <div className="lg:hidden mb-8 flex justify-center">
            <div className="inline-flex p-1 rounded-[1.75rem] bg-gradient-to-r from-brand-400 via-sun-300 to-accent-500 shadow-lg shadow-primary-900/10">
              <div className="bg-white rounded-[1.5rem] px-5 py-3">
                <img
                  src="/logo-la-playita.png"
                  alt="La Playita 593 Marisquería"
                  className="h-20 w-auto object-contain"
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-[2rem] shadow-glass border border-primary-100 p-8 sm:p-10 overflow-hidden relative">
            <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-primary-900 via-brand-500 to-accent-500"></div>

            <div className="mb-8">
              <span className="inline-flex items-center gap-2 mb-4 rounded-full bg-gradient-to-r from-brand-50 to-accent-50 border border-brand-100 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary-700">
                <span className="w-1.5 h-1.5 rounded-full bg-accent-500"></span>
                Acceso al sistema
              </span>
              <h2 className="text-3xl font-display font-bold text-primary-900 mb-2">
                Bienvenido de vuelta
              </h2>
              <p className="text-primary-500">
                Ingresa tus credenciales para acceder al panel
              </p>
            </div>

            {error && (
              <div id="login-error" role="alert" aria-live="assertive" className="bg-red-50 border border-red-200 text-red-600 p-4 rounded-xl mb-6 text-sm font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} aria-busy={isLoading} className="flex flex-col gap-5">
              <div>
                <label htmlFor="login-username" className="block mb-2 text-sm font-semibold text-primary-700">
                  Usuario
                </label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-400 pointer-events-none" size={18} />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setError('');
                    }}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck="false"
                    aria-describedby={error ? 'login-error' : undefined}
                    className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-primary-50/70 border-2 border-primary-200 text-primary-900 placeholder-primary-400 outline-none focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 transition-all duration-300"
                    placeholder="Ingresa tu usuario"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block mb-2 text-sm font-semibold text-primary-700">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-400 pointer-events-none" size={18} />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError('');
                    }}
                    autoComplete="current-password"
                    aria-describedby={error ? 'login-error' : undefined}
                    className="w-full pl-11 pr-12 py-3.5 rounded-xl bg-primary-50/70 border-2 border-primary-200 text-primary-900 placeholder-primary-400 outline-none focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 transition-all duration-300"
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    aria-pressed={showPassword}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-lg text-primary-500 hover:text-primary-800 focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                  >
                    {showPassword
                      ? <EyeOff size={18} aria-hidden="true" />
                      : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl font-bold text-white bg-gradient-to-r from-brand-500 via-brand-600 to-primary-700 hover:from-brand-600 hover:via-brand-700 hover:to-primary-800 shadow-lg shadow-brand-500/25 hover:shadow-brand-500/35 transition-all duration-300 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:shadow-brand-500/25"
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Iniciando sesión...
                  </span>
                ) : (
                  <>
                    <LogIn size={19} />
                    Iniciar Sesión
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-primary-100">
              <p className="text-sm text-center text-primary-500">
                ¿No tienes acceso? Solicita tus credenciales al administrador.
              </p>
            </div>
          </div>

          <p className="mt-8 text-sm text-center text-primary-400">
            © 2026 La Playita 593 Marisquería · Sistema POS. Todos los derechos reservados.
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
