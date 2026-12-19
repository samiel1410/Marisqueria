import React, { useState, useEffect } from 'react';
import api, { BASE_URL, downloadAuthenticatedFile } from '../../infrastructure/api';
import {
  X,
  Search,
  UserPlus,
  CreditCard,
  Banknote,
  ArrowRight,
  CheckCircle2,
  Printer,
  ChevronRight,
  QrCode,
  Plus,
  MessageCircle,
  Download,
  Camera,
  Image as ImageIcon
} from 'lucide-react';
import { handleRemotePrint } from '../../infrastructure/PrinterService';

const CheckoutModal = ({ isOpen, onClose, order, onCheckoutSuccess }) => {
  const [step, setStep] = useState(1); // 1: Customer, 2: Payment, 3: Success/Print
  const [identification, setIdentification] = useState('');
  const [customer, setCustomer] = useState(null);
  const [customerForm, setCustomerForm] = useState({
    identification: '',
    name: '',
    email: '',
    phone: ''
  });
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('efectivo');
  const [banks, setBanks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [checkoutResult, setCheckoutResult] = useState(null);
  const [cashPart, setCashPart] = useState(0);
  const [transferPart, setTransferPart] = useState(0);
  const [selectedBankId, setSelectedBankId] = useState(null);
  const [tenderedAmount, setTenderedAmount] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setIdentification('');
      setCustomer(null);
      setShowNewCustomerForm(false);
      setPaymentMethod('efectivo');
      const balance = Number(order?.total || 0) - Number(order?.total_paid || 0);
      setCashPart(balance);
      setTransferPart(0);
      setSelectedBankId(null);
      setTenderedAmount('');
      setReceiptFile(null);
      fetchBanks();
    }
  }, [isOpen, order]);

  const fetchBanks = async () => {
    try {
      const response = await api.get('/banks');
      setBanks(response.data);
    } catch (error) {
      console.error("Error fetching banks:", error);
    }
  };

  const handleSearchCustomer = async () => {
    if (!identification) return;
    setLoading(true);
    try {
      const response = await api.get(`/customers/lookup?identification=${identification}`);
      setCustomer(response.data);
      setShowNewCustomerForm(false);
    } catch (error) {
      setCustomer(null);
      setCustomerForm({ ...customerForm, identification: identification, name: '' });
      setShowNewCustomerForm(true);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCustomer = async () => {
    if (customerForm.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(customerForm.email)) {
        alert("Por favor ingrese un correo electrónico válido (ejemplo: usuario@correo.com).");
        return;
      }
    }

    setLoading(true);
    try {
      const response = await api.post('/customers', customerForm);
      setCustomer({ ...customerForm, id: response.data.id });
      setShowNewCustomerForm(false);
    } catch (error) {
      alert("Error al guardar cliente. Verifique los datos ingresados.");
    } finally {
      setLoading(false);
    }
  };

  const handleFinalCheckout = async () => {
    const balance = Number(order.total) - Number(order.total_paid || 0);
    const amountThisTime = paymentMethod === 'mixto'
      ? (Number(cashPart) + Number(transferPart))
      : (paymentMethod === 'efectivo' ? Number(cashPart) : Number(transferPart));

    if (amountThisTime > balance + 0.01) {
      alert("El monto ingresado excede el saldo pendiente: $" + balance.toFixed(2));
      return;
    }

    if (paymentMethod === 'efectivo' && tenderedAmount !== '' && Number(tenderedAmount) < balance) {
      alert("El monto recibido no cubre el total a cobrar.");
      return;
    }

    if (amountThisTime <= 0) {
      alert("El monto debe ser mayor a 0");
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('order_id', order.id);
      formData.append('status', 'cobrado');
      formData.append('payment_method', paymentMethod);
      formData.append('customer_id', customer?.id || '');
      formData.append('amount', amountThisTime);
      formData.append('cash_amount', paymentMethod === 'mixto' ? cashPart : (paymentMethod === 'efectivo' ? cashPart : 0));
      formData.append('transfer_amount', paymentMethod === 'mixto' ? transferPart : (paymentMethod === 'transferencia' ? transferPart : 0));
      formData.append('bank_account_id', (paymentMethod === 'transferencia' || paymentMethod === 'mixto') ? (selectedBankId || '') : '');

      if (receiptFile) {
        formData.append('receipt', receiptFile);
      }

      const response = await api.post('/orders/status', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setCheckoutResult(response.data);
      setStep(3);
      if (onCheckoutSuccess) onCheckoutSuccess();
    } catch (error) {
      alert("Error al procesar el cobro: " + (error.response?.data?.details || error.message));
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = async () => {
    await handleRemotePrint(order.id);
  };

  const getImageUrl = (path) => {
    if (!path) return null;
    if (path.startsWith('data:') || path.startsWith('http')) return path;
    return `${BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-primary-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">

        {/* Header */}
        <div className="px-8 py-6 border-b border-primary-100 flex justify-between items-center bg-primary-50/50">
          <div>
            <h2 className="text-2xl font-bold text-primary-800">Cerrar Orden #{order.id}</h2>
            <p className="text-primary-500 font-medium">Mesa {order.table_number} • Total: ${order.total}</p>
          </div>
          <button onClick={onClose} className="p-2 bg-white rounded-full shadow-sm text-primary-400 hover:text-primary-600 transition-all">
            <X size={24} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {/* Progress Bar */}
          <div className="flex items-center gap-4 mb-8">
            <div className={`flex-1 h-2 rounded-full transition-all duration-500 ${step >= 1 ? 'bg-brand-500' : 'bg-primary-100'}`} />
            <div className={`flex-1 h-2 rounded-full transition-all duration-500 ${step >= 2 ? 'bg-brand-500' : 'bg-primary-100'}`} />
            <div className={`flex-1 h-2 rounded-full transition-all duration-500 ${step >= 3 ? 'bg-success-500' : 'bg-primary-100'}`} />
          </div>

          {/* Step 1: Customer Data */}
          {step === 1 && (
            <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
              <div className="flex flex-col gap-2">
                <h3 className="text-lg font-bold text-primary-800 flex items-center gap-2">
                  <UserPlus className="text-brand-500" size={20} />
                  Datos del Cliente
                </h3>
                <p className="text-sm text-primary-500 font-medium">Busca por identificación o ingresa un consumidor final.</p>
              </div>

              {!showNewCustomerForm ? (
                <div className="space-y-4">
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-400" size={20} />
                      <input
                        type="text"
                        placeholder="Identificación (Cédula/RUC)"
                        value={identification}
                        onChange={e => setIdentification(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleSearchCustomer()}
                        className="w-full pl-12 pr-4 py-3.5 rounded-2xl border border-primary-200 focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 outline-none transition-all font-medium"
                      />
                    </div>
                    <button
                      onClick={handleSearchCustomer}
                      disabled={loading}
                      className="bg-primary-900 hover:bg-primary-800 text-white px-6 rounded-2xl font-bold transition-all disabled:opacity-50"
                    >
                      {loading ? '...' : 'Buscar'}
                    </button>
                  </div>

                  {customer && (
                    <div className="bg-brand-50 rounded-2xl p-5 border border-brand-100 flex items-center justify-between animate-in fade-in duration-300">
                      <div>
                        <p className="font-bold text-brand-900">{customer.name}</p>
                        <p className="text-sm text-brand-600 font-medium">{customer.email || 'Sin correo'}</p>
                      </div>
                      <button onClick={() => setStep(2)} className="bg-brand-500 text-white p-2 rounded-xl shadow-lg shadow-brand-200 hover:bg-brand-600 transition-all">
                        <ArrowRight size={20} />
                      </button>
                    </div>
                  )}

                  <div className="flex flex-col gap-3 pt-2">
                    <button
                      onClick={() => {
                        setCustomer({ id: null, name: 'CONSUMIDOR FINAL', identification: '9999999999999' });
                        setStep(2);
                      }}
                      className="w-full flex items-center justify-between p-4 rounded-2xl border border-primary-100 hover:bg-primary-50 transition-all text-primary-700 font-bold"
                    >
                      <span>Usar Consumidor Final</span>
                      <ChevronRight size={18} className="text-primary-400" />
                    </button>
                    <button
                      onClick={() => setShowNewCustomerForm(true)}
                      className="w-full flex items-center justify-between p-4 rounded-2xl border border-dashed border-primary-200 hover:bg-primary-50 transition-all text-brand-600 font-bold"
                    >
                      <span>Registrar Nuevo Cliente</span>
                      <Plus size={18} />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-300">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-primary-400 uppercase tracking-wider mb-1.5 ml-1">Nombre Completo</label>
                      <input
                        type="text"
                        value={customerForm.name}
                        onChange={e => setCustomerForm({...customerForm, name: e.target.value})}
                        className="w-full px-5 py-3 rounded-2xl border border-primary-200 focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 outline-none transition-all font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-primary-400 uppercase tracking-wider mb-1.5 ml-1">Email</label>
                      <input
                        type="email"
                        value={customerForm.email}
                        onChange={e => setCustomerForm({...customerForm, email: e.target.value})}
                        className="w-full px-5 py-3 rounded-2xl border border-primary-200 focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 outline-none transition-all font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-primary-400 uppercase tracking-wider mb-1.5 ml-1">Teléfono</label>
                      <input
                        type="text"
                        value={customerForm.phone}
                        onChange={e => setCustomerForm({...customerForm, phone: e.target.value})}
                        className="w-full px-5 py-3 rounded-2xl border border-primary-200 focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 outline-none transition-all font-medium"
                      />
                    </div>
                  </div>
                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={() => setShowNewCustomerForm(false)}
                      className="flex-1 py-3.5 rounded-2xl border border-primary-200 font-bold text-primary-500 hover:bg-primary-50 transition-all"
                    >
                      Volver
                    </button>
                    <button
                      onClick={handleSaveCustomer}
                      className="flex-1 bg-brand-500 hover:bg-brand-600 text-white py-3.5 rounded-2xl font-bold transition-all shadow-lg shadow-brand-100"
                    >
                      Continuar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 2: Payment Method */}
          {step === 2 && (
            <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
              <div className="flex flex-col gap-2">
                <h3 className="text-lg font-bold text-primary-800 flex items-center gap-2">
                  <CreditCard className="text-brand-500" size={20} />
                  Forma de Pago
                </h3>
                <p className="text-sm text-primary-500 font-medium">Selecciona cómo pagará el cliente.</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => {
                    setPaymentMethod('efectivo');
                    const balance = Number(order.total) - Number(order.total_paid || 0);
                    setCashPart(balance);
                    setTransferPart(0);
                  }}
                  className={`flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all ${
                    paymentMethod === 'efectivo'
                      ? 'border-brand-500 bg-brand-50/50 text-brand-600 shadow-xl shadow-brand-100'
                      : 'border-primary-100 hover:border-primary-200 text-primary-400'
                  }`}
                >
                  <div className={`p-3 rounded-xl ${paymentMethod === 'efectivo' ? 'bg-brand-500 text-white' : 'bg-primary-100'}`}>
                    <Banknote size={24} />
                  </div>
                  <span className="font-bold text-sm">Efectivo</span>
                </button>

                <button
                  onClick={() => {
                    setPaymentMethod('transferencia');
                    const balance = Number(order.total) - Number(order.total_paid || 0);
                    setTransferPart(balance);
                    setCashPart(0);
                  }}
                  className={`flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all ${
                    paymentMethod === 'transferencia'
                      ? 'border-brand-500 bg-brand-50/50 text-brand-600 shadow-xl shadow-brand-100'
                      : 'border-primary-100 hover:border-primary-200 text-primary-400'
                  }`}
                >
                  <div className={`p-3 rounded-xl ${paymentMethod === 'transferencia' ? 'bg-brand-500 text-white' : 'bg-primary-100'}`}>
                    <QrCode size={24} />
                  </div>
                  <span className="font-bold text-sm">Transferencia</span>
                </button>

                <button
                  onClick={() => {
                    setPaymentMethod('mixto');
                    const balance = Number(order.total) - Number(order.total_paid || 0);
                    setCashPart(balance / 2);
                    setTransferPart(balance / 2);
                  }}
                  className={`flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all ${
                    paymentMethod === 'mixto'
                      ? 'border-brand-500 bg-brand-50/50 text-brand-600 shadow-xl shadow-brand-100'
                      : 'border-primary-100 hover:border-primary-200 text-primary-400'
                  }`}
                >
                  <div className={`p-3 rounded-xl ${paymentMethod === 'mixto' ? 'bg-brand-500 text-white' : 'bg-primary-100'}`}>
                    <CreditCard size={24} />
                  </div>
                  <span className="font-bold text-sm">Mixto</span>
                </button>
              </div>

              {paymentMethod === 'efectivo' && (
                <div className="bg-primary-50 p-4 rounded-2xl border border-primary-200 animate-in slide-in-from-bottom-2 duration-200">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-xs font-bold text-primary-500 uppercase tracking-wider">Total a Cobrar</span>
                    <span className="text-xl font-black text-primary-800">${(Number(order.total) - Number(order.total_paid || 0)).toFixed(2)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-primary-400 uppercase tracking-wider mb-1 ml-1">Dinero Recibido</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-primary-400 font-bold">$</span>
                        <input
                          type="number"
                          value={tenderedAmount}
                          onChange={e => setTenderedAmount(e.target.value)}
                          placeholder={(Number(order.total) - Number(order.total_paid || 0)).toFixed(2)}
                          className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-primary-200 focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 outline-none transition-all font-bold text-lg text-primary-700 bg-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-primary-400 uppercase tracking-wider mb-1 ml-1">Vuelto / Cambio</label>
                      <div className="h-[46px] bg-white border border-primary-200 rounded-xl flex items-center px-3">
                        <span className={`font-black text-xl ${
                          (Number(tenderedAmount || (Number(order.total) - Number(order.total_paid || 0))) - (Number(order.total) - Number(order.total_paid || 0))) >= 0
                            ? 'text-success-500'
                            : 'text-red-500'
                        }`}>
                          ${Math.max(0, (Number(tenderedAmount || (Number(order.total) - Number(order.total_paid || 0))) - (Number(order.total) - Number(order.total_paid || 0)))).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {paymentMethod === 'mixto' && (
                <div className="grid grid-cols-2 gap-4 animate-in slide-in-from-bottom-2 duration-200">
                  <div>
                    <label className="block text-xs font-bold text-primary-400 uppercase tracking-wider mb-1.5 ml-1">Monto Efectivo</label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-400 font-bold">$</span>
                      <input
                        type="number"
                        value={cashPart}
                        onChange={e => setCashPart(e.target.value)}
                        className="w-full pl-8 pr-4 py-3 rounded-2xl border border-primary-200 focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 outline-none transition-all font-bold"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-primary-400 uppercase tracking-wider mb-1.5 ml-1">Monto Transferencia</label>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-400 font-bold">$</span>
                      <input
                        type="number"
                        value={transferPart}
                        onChange={e => setTransferPart(e.target.value)}
                        className="w-full pl-8 pr-4 py-3 rounded-2xl border border-primary-200 focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 outline-none transition-all font-bold"
                      />
                    </div>
                  </div>
                </div>
              )}

              {(paymentMethod === 'transferencia' || paymentMethod === 'mixto') && (
                <div className="space-y-3 animate-in slide-in-from-bottom-4 duration-300">
                  <p className="text-xs font-bold text-primary-400 uppercase tracking-widest ml-1">Cuenta de Destino</p>
                  <div className="grid grid-cols-1 gap-2 max-h-40 overflow-y-auto pr-1">
                    {banks.map(bank => (
                      <div
                        key={bank.id}
                        onClick={() => setSelectedBankId(bank.id)}
                        className={`p-4 rounded-2xl border cursor-pointer transition-all flex justify-between items-center ${
                          selectedBankId === bank.id ? 'border-brand-500 bg-brand-50/50' : 'border-primary-100 bg-primary-50/30'
                        }`}
                      >
                        <div>
                          <p className={`font-bold text-sm ${selectedBankId === bank.id ? 'text-brand-900' : 'text-primary-800'}`}>{bank.bank_name}</p>
                          <p className="text-xs text-primary-500 font-medium">{bank.account_type || 'Ahorros'} • {bank.account_number}</p>
                        </div>
                        {bank.qr_path && (
                          <div className="bg-white p-1 rounded-lg border border-primary-200 w-10 h-10 shrink-0">
                            <img src={getImageUrl(bank.qr_path)} alt="QR" className="w-full h-full object-contain" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Subida de Comprobante */}
              {(paymentMethod === 'transferencia' || paymentMethod === 'mixto') && (
                <div className="space-y-3 animate-in slide-in-from-bottom-4 duration-300">
                  <p className="text-xs font-bold text-primary-400 uppercase tracking-widest ml-1">Comprobante de Pago</p>
                  <div className="flex items-center gap-4">
                    {!receiptFile ? (
                      <label className="flex-1 flex flex-col items-center justify-center p-6 border-2 border-dashed border-primary-200 rounded-2xl bg-primary-50/50 hover:bg-primary-50 hover:border-brand-500 transition-all cursor-pointer group">
                        <ImageIcon className="text-primary-300 group-hover:text-brand-500 transition-colors mb-2" size={32} />
                        <span className="text-[10px] font-black uppercase text-primary-400 group-hover:text-brand-500 transition-colors">Adjuntar Imagen</span>
                        <input
                          type="file"
                          className="hidden"
                          accept="image/*"
                          onChange={(e) => setReceiptFile(e.target.files[0])}
                        />
                      </label>
                    ) : (
                      <div className="flex-1 relative rounded-2xl overflow-hidden border-2 border-brand-500 bg-primary-50 h-32">
                        <img
                          src={URL.createObjectURL(receiptFile)}
                          alt="Comprobante"
                          className="w-full h-full object-contain"
                        />
                        <button
                          onClick={() => setReceiptFile(null)}
                          className="absolute top-2 right-2 w-8 h-8 bg-red-500 text-white rounded-full flex items-center justify-center shadow-lg hover:bg-red-600 transition-all"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-6">
                <button
                  onClick={() => setStep(1)}
                  className="flex-1 py-4 rounded-2xl border border-primary-200 font-bold text-primary-500 hover:bg-primary-50 transition-all"
                >
                  Atrás
                </button>
                <button
                  onClick={handleFinalCheckout}
                  disabled={loading}
                  className="flex-1 bg-primary-900 hover:bg-primary-800 text-white py-4 rounded-2xl font-bold transition-all shadow-lg shadow-primary-200 disabled:opacity-50"
                >
                  {loading ? 'Procesando...' : 'Finalizar Cobro'}
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Success & Print */}
          {step === 3 && (
            <div className="py-12 flex flex-col items-center text-center space-y-6 animate-in zoom-in-95 duration-500">
              <div className="w-24 h-24 bg-success-100 text-success-600 rounded-full flex items-center justify-center shadow-lg shadow-success-100">
                <CheckCircle2 size={56} strokeWidth={2.5} />
              </div>
              <div className="space-y-2">
                <h3 className="text-3xl font-bold text-primary-800">¡Cobro Exitoso!</h3>
                <p className="text-primary-500 font-medium max-w-xs">La orden #{order.id} ha sido cancelada y la mesa está disponible.</p>
              </div>

              <div className="flex flex-col gap-3 w-full max-w-xs pt-6">
                <button
                  onClick={handlePrint}
                  className="flex items-center justify-center gap-3 bg-brand-500 hover:bg-brand-600 text-white py-4 rounded-2xl font-bold transition-all shadow-lg shadow-brand-200"
                >
                  <Printer size={20} />
                  Imprimir Comprobante
                </button>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => {
                      const orderNumber = order.daily_number || order.id;
                      const text = encodeURIComponent(`¡Hola! Aquí tienes tu nota de venta de La Playita 593 Marisquería: Orden #${orderNumber} - Total $${Number(order.total || 0).toFixed(2)}`);
                      window.open(`https://wa.me/?text=${text}`, '_blank');
                    }}
                    className="flex items-center justify-center gap-2 bg-success-500 hover:bg-success-600 text-white py-3 rounded-xl font-bold transition-all"
                  >
                    <MessageCircle size={18} />
                    WhatsApp
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        await downloadAuthenticatedFile(
                          `/orders/print?order_id=${order.id}&download=1`,
                          `orden_${order.daily_number || order.id}.pdf`
                        );
                      } catch (error) {
                        console.error('Error al descargar comprobante:', error);
                        alert('No se pudo descargar el comprobante.');
                      }
                    }}
                    className="flex items-center justify-center gap-2 bg-primary-100 hover:bg-primary-200 text-primary-700 py-3 rounded-xl font-bold transition-all"
                  >
                    <Download size={18} />
                    Descargar
                  </button>
                </div>

                <button
                  onClick={onClose}
                  className="py-4 rounded-2xl border border-primary-200 font-bold text-primary-600 hover:bg-primary-50 transition-all"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CheckoutModal;
