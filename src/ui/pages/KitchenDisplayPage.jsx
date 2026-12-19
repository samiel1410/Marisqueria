import React, { useEffect, useState, useCallback } from 'react';
import api from '../../infrastructure/api';
import { requestForToken } from '../../infrastructure/firebase';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  CheckCircle2,
  Clock,
  ChefHat,
  Maximize2,
  Minimize2,
  AlertCircle,
} from 'lucide-react';

const KitchenDisplayPage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fcmStatus, setFcmStatus] = useState('connecting');

  const fetchOrders = useCallback(async () => {
    try {
      const response = await api.get('/orders/kitchen');
      setOrders(response.data);
      setLoading(false);
    } catch (err) {
      console.error('Error fetching kitchen orders:', err);
    }
  }, []);

  useEffect(() => {
    fetchOrders();

    // Inicializar Firebase si el permiso ya fue otorgado
    if (typeof Notification === 'undefined') {
      setFcmStatus('unsupported');
    } else if (Notification.permission === 'granted') {
      setFcmStatus('active');
      requestForToken();
    } else if (Notification.permission === 'denied') {
      setFcmStatus('denied');
    } else {
      setFcmStatus('connecting');
    }

    // Actualización en tiempo real vía FCM (sin polling)
    const handleFCMMessage = (e) => {
      console.log('%c Kitchen: REFRESH', 'background: #22c55e; color: white; font-weight: bold;', e.detail);
      setFcmStatus('active');
      fetchOrders();
    };

    const handleFCMStatus = (e) => {
      console.log('%c Kitchen: FCM STATUS', 'background: #3b82f6; color: white; font-weight: bold;', e.detail);
      setFcmStatus(e.detail);
    };

    window.addEventListener('fcm-message', handleFCMMessage);
    window.addEventListener('fcm-status', handleFCMStatus);

    return () => {
      window.removeEventListener('fcm-message', handleFCMMessage);
      window.removeEventListener('fcm-status', handleFCMStatus);
    };
  }, [fetchOrders]);

  const requestPermission = async () => {
    if (typeof Notification === 'undefined') {
      setFcmStatus('unsupported');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      window.location.reload();
    } else {
      setFcmStatus('denied');
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  if (loading && orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-primary-950 text-white">
        <ChefHat className="w-24 h-24 mb-6 animate-bounce text-accent-400" />
        <h1 className="text-4xl font-black tracking-tight uppercase text-white">Sincronizando...</h1>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#021b3f] text-white p-4 font-sans overflow-x-hidden">
      <style>{`
        body { background-color: #021b3f !important; }
        .kitchen-card-pending { background-color: #042b5f; border-color: #f5820b; }
        .kitchen-card-preparing { background-color: #042b5f; border-color: #0ca1db; }
        .kitchen-card-header-pending { background-color: #5a2a08; }
        .kitchen-card-header-preparing { background-color: #064c82; }
      `}</style>

      {/* Header Bar */}
      <div className="flex items-center justify-between mb-6 px-2">
        <div className="flex items-center">
          <ChefHat className="w-10 h-10 text-accent-400 mr-3" />
          <div>
            <h1 className="text-3xl font-black text-white tracking-tight uppercase leading-none">COCINA</h1>
            <p className="text-primary-400 text-sm font-bold uppercase tracking-widest">{orders.length} pedido{orders.length !== 1 ? 's' : ''} activo{orders.length !== 1 ? 's' : ''}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* FCM Status */}
          <div className="flex items-center bg-primary-900 px-4 py-2 rounded-2xl border border-primary-700">
            <span className="relative flex h-3 w-3 mr-2">
              {fcmStatus === 'active' && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success-400 opacity-75"></span>}
            <span className={`relative inline-flex rounded-full h-3 w-3 ${
                fcmStatus === 'active' ? 'bg-success-400' :
                fcmStatus === 'denied' || fcmStatus === 'error' ? 'bg-red-500' : 'bg-accent-400'
              }`}></span>
            </span>
            <span className="text-sm font-black uppercase tracking-widest text-primary-300">
              {fcmStatus === 'active' ? 'EN VIVO' :
               fcmStatus === 'denied' ? 'BLOQUEADO' :
               fcmStatus === 'unsupported' ? 'NO SOPORTADO' :
               fcmStatus === 'error' ? 'ERROR FCM' :
               fcmStatus === 'error_subscription' ? 'ERROR SYNC' :
               fcmStatus === 'no_token' ? 'SIN TOKEN' : 'CONECTANDO...'}
            </span>
            {(fcmStatus === 'denied' || fcmStatus === 'connecting' || fcmStatus.includes('error') || fcmStatus === 'no_token') && (
              <button
                onClick={() => {
                  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
                    requestPermission();
                  } else {
                    requestForToken();
                  }
                }}
                className="ml-2 text-xs font-black text-accent-400 underline uppercase"
              >
                {fcmStatus === 'active' ? '' : 'Reintentar'}
              </button>
            )}
          </div>

          {/* Fullscreen */}
          <button
            onClick={toggleFullscreen}
            className="p-3 bg-primary-900 hover:bg-primary-800 text-primary-300 rounded-2xl transition-all border border-primary-700"
          >
            {isFullscreen ? <Minimize2 className="w-6 h-6" /> : <Maximize2 className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Orders Grid */}
      {orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-40 animate-in fade-in duration-500">
          <CheckCircle2 className="w-32 h-32 text-success-500 mb-6 opacity-20" />
          <h2 className="text-4xl font-black text-primary-600 uppercase tracking-widest">Sin Pedidos Pendientes</h2>
          <p className="text-primary-700 text-xl mt-2 font-bold uppercase">¡Todo al día!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {orders.map((order) => {
            const isPending = order.status === 'pendiente';
            return (
              <div
                key={order.id}
                className={`flex flex-col rounded-3xl border-2 shadow-2xl transition-all duration-300 overflow-hidden ${
                  isPending ? 'kitchen-card-pending' : 'kitchen-card-preparing'
                }`}
              >
                {/* Card Header */}
                <div className={`px-6 py-5 flex justify-between items-center ${
                  isPending ? 'kitchen-card-header-pending' : 'kitchen-card-header-preparing'
                }`}>
                  <div className="flex flex-col">
                    {/* Order number — very large */}
                    <span className="text-6xl font-black leading-none text-white mb-1">
                      #{order.daily_number || order.id}
                    </span>
                    <span className={`text-lg font-black uppercase tracking-wider px-3 py-1 rounded-xl w-fit ${
                      order.table_number
                        ? 'bg-primary-600 text-white'
                        : 'bg-brand-600 text-white'
                    }`}>
                      {order.table_number ? `MESA ${order.table_number}` : 'PARA LLEVAR'}
                    </span>
                  </div>
                  <div className="flex flex-col items-end">
                    <div className="flex items-center text-primary-400 mb-1">
                      <Clock className="w-5 h-5 mr-2" />
                      <span className="text-base font-bold">
                        {formatDistanceToNow(new Date(order.created_at), { locale: es, addSuffix: false }).replace('alrededor de ', '')}
                      </span>
                    </div>
                    <span className="text-sm text-primary-500 font-bold uppercase">
                      {order.waiter_name || 'Admin'}
                    </span>
                  </div>
                </div>

                {/* Status badge */}
                <div className={`py-2 text-center text-base font-black uppercase tracking-[0.3em] border-b ${
                  isPending
                    ? 'bg-accent-500 text-white border-accent-600'
                    : 'bg-primary-700 text-white border-primary-800'
                }`}>
                  {isPending ? '🔴 NUEVO PEDIDO' : '🔵 EN PREPARACIÓN'}
                </div>

                {/* Items List */}
                <div className="flex-1 p-5 space-y-4">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="flex items-start border-b border-primary-800 pb-4 last:border-0 last:pb-0">
                      <div className="text-4xl font-black text-accent-400 leading-none min-w-[3rem] text-center mr-4">
                        {item.quantity}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xl font-black leading-tight text-white uppercase break-words">
                          {item.product_name}
                        </div>
                        {item.notes && (
                          <div className="mt-2 text-base font-bold text-accent-300 bg-accent-900/40 px-3 py-2 rounded-xl border border-accent-700/50 flex items-start">
                            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-accent-400 mr-2" />
                            <span>{item.notes}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default KitchenDisplayPage;
