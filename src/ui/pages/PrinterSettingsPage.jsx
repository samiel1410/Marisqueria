import React, { useState, useEffect } from 'react';
import { Printer, Bluetooth, Usb, CheckCircle2, RefreshCw, AlertCircle, Settings2 } from 'lucide-react';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { PageHeader } from '../components/PageHeader';
import { Badge } from '../components/Badge';

const PrinterSettingsPage = () => {
  const [mode, setMode] = useState(localStorage.getItem('printer_mode') || 'qz'); // 'qz', 'lan', or 'bluetooth'
  const [printers, setPrinters] = useState([]);
  const [selectedPrinter, setSelectedPrinter] = useState(localStorage.getItem('printer_name') || '');
  const [printerIp, setPrinterIp] = useState(localStorage.getItem('printer_ip') || '');
  const [qzStatus, setQzStatus] = useState('loading');
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (mode === 'qz' || mode === 'lan') {
      checkQzStatus();
    }
  }, [mode]);

  const handleModeChange = (newMode) => {
    setMode(newMode);
    localStorage.setItem('printer_mode', newMode);
    if (newMode === 'lan' && printerIp) {
      localStorage.setItem('printer_name', printerIp);
    }
  };

  const handleIpChange = (ip) => {
    setPrinterIp(ip);
    localStorage.setItem('printer_ip', ip);
    if (mode === 'lan') {
      localStorage.setItem('printer_name', ip);
    }
  };

  const checkQzStatus = async () => {
    setQzStatus('loading');
    setError(null);
    if (window.qz) {
      try {
        if (!window.qz.websocket.isActive()) {
          await window.qz.websocket.connect();
        }
        setQzStatus('connected');
        if (mode === 'qz') fetchPrinters();
      } catch (err) {
        setQzStatus('disconnected');
        setError("Servicio QZ Tray no detectado o bloqueado.");
      }
    } else {
      setQzStatus('disconnected');
    }
  };

  const fetchPrinters = async () => {
    if (!window.qz || !window.qz.websocket.isActive()) return;
    setIsScanning(true);
    try {
      const list = await window.qz.printers.find();
      setPrinters(list);
    } catch (err) {
      setError("Error al listar impresoras de QZ Tray");
    } finally {
      setIsScanning(false);
    }
  };

  const handleSelectPrinter = (name) => {
    setSelectedPrinter(name);
    localStorage.setItem('printer_name', name);
  };

  const handleTestPrint = async (printerNameOrIp) => {
    if (!window.qz || !window.qz.websocket.isActive()) {
      alert("QZ Tray no está conectado.");
      return;
    }
    try {
      const isIp = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(printerNameOrIp);
      const config = isIp
        ? window.qz.configs.create({ host: printerNameOrIp, port: 9100 })
        : window.qz.configs.create(printerNameOrIp);

      const printData = [{
        type: 'pixel',
        format: 'html',
        flavor: 'plain',
        data: `
          <div style="font-family: 'Courier New', Courier, monospace; width: 48mm; margin: 0; text-align: center; border: 1px dashed #ccc; padding: 5px 1mm 5px 3mm; box-sizing: border-box;">
            <h3 style="margin: 0; font-size: 16px;">LA PLAYITA 593</h3>
            <p style="margin: 2px 0; font-size: 11px; font-weight: bold;">MARISQUERÍA</p>
            <p style="margin: 5px 0; font-size: 12px; font-weight: bold;">PRUEBA DE CONEXIÓN</p>
            <div style="border-top: 1px dashed #000; margin: 10px 0;"></div>
            <p style="font-size: 11px; margin-bottom: 5px;">Impresora: ${printerNameOrIp}</p>
            <p style="font-size: 11px; margin-bottom: 5px;">Configurada vía QZ Tray (Red).</p>
            <p style="font-size: 11px; margin: 0;">${new Date().toLocaleString()}</p>
          </div>
        `
      }];
      await window.qz.print(config, printData);
    } catch (err) {
      alert("Error en la impresión: " + err.message);
    }
  };

  const scanBluetooth = async () => {
    if (!navigator.bluetooth) {
      alert("Tu navegador no soporta Bluetooth Web. Usa Chrome o Edge.");
      return;
    }
    try {
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true
      });
      alert(`Conectado a: ${device.name}. (Nota: La impresión Bluetooth Web requiere drivers específicos o QZ Tray para ESC/POS).`);
    } catch (err) {
      console.log("Bluetooth error:", err);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <PageHeader
        title="Configuración de Impresora"
        subtitle="Elige el método de conexión para tus tickets de venta."
        icon={Settings2}
      />

      {/* Mode Selection */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <button
          onClick={() => handleModeChange('qz')}
          className={`relative p-8 rounded-[2rem] border-2 transition-all flex items-center gap-6 ${
            mode === 'qz'
              ? 'border-brand-500 bg-brand-50/30 shadow-xl shadow-brand-100'
              : 'border-primary-100 bg-white hover:border-primary-200 text-primary-400'
          }`}
        >
          <div className={`p-5 rounded-2xl ${mode === 'qz' ? 'bg-brand-500 text-white' : 'bg-primary-100'}`}>
            <Usb size={32} />
          </div>
          <div className="text-left">
            <h3 className={`text-xl font-bold ${mode === 'qz' ? 'text-primary-800' : 'text-primary-500'}`}>QZ Tray</h3>
            <p className="text-sm font-medium text-primary-400">USB / Instalada</p>
          </div>
          {mode === 'qz' && <CheckCircle2 className="absolute top-6 right-6 text-brand-500" size={24} />}
        </button>

        <button
          onClick={() => handleModeChange('lan')}
          className={`relative p-8 rounded-[2rem] border-2 transition-all flex items-center gap-6 ${
            mode === 'lan'
              ? 'border-success-500 bg-success-50/30 shadow-xl shadow-success-100'
              : 'border-primary-100 bg-white hover:border-primary-200 text-primary-400'
          }`}
        >
          <div className={`p-5 rounded-2xl ${mode === 'lan' ? 'bg-success-500 text-white' : 'bg-primary-100'}`}>
            <Usb size={32} />
          </div>
          <div className="text-left">
            <h3 className={`text-xl font-bold ${mode === 'lan' ? 'text-primary-800' : 'text-primary-500'}`}>Red LAN</h3>
            <p className="text-sm font-medium text-primary-400">Directo por IP</p>
          </div>
          {mode === 'lan' && <CheckCircle2 className="absolute top-6 right-6 text-success-500" size={24} />}
        </button>

        <button
          onClick={() => handleModeChange('bluetooth')}
          className={`relative p-8 rounded-[2rem] border-2 transition-all flex items-center gap-6 ${
            mode === 'bluetooth'
              ? 'border-brand-500 bg-brand-50/30 shadow-xl shadow-brand-100'
              : 'border-primary-100 bg-white hover:border-primary-200 text-primary-400'
          }`}
        >
          <div className={`p-5 rounded-2xl ${mode === 'bluetooth' ? 'bg-brand-500 text-white' : 'bg-primary-100'}`}>
            <Bluetooth size={32} />
          </div>
          <div className="text-left">
            <h3 className={`text-xl font-bold ${mode === 'bluetooth' ? 'text-primary-800' : 'text-primary-500'}`}>Bluetooth</h3>
            <p className="text-sm font-medium text-primary-400">Inalámbrica Web</p>
          </div>
          {mode === 'bluetooth' && <CheckCircle2 className="absolute top-6 right-6 text-brand-500" size={24} />}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {(mode === 'qz' || mode === 'lan') ? (
          <>
            {/* QZ Tray Status Content */}
            <div className="lg:col-span-1">
              <Card className="p-6 h-full">
                <h4 className="font-bold text-primary-800 mb-6 flex items-center gap-2">
                  <RefreshCw size={18} className={qzStatus === 'loading' ? 'animate-spin' : ''} />
                  Estado de QZ Tray
                </h4>
                <div className={`p-4 rounded-2xl border flex items-center justify-between mb-4 ${
                  qzStatus === 'connected' ? 'bg-success-50 border-success-100' : 'bg-red-50 border-red-100'
                }`}>
                  <span className={`font-bold ${qzStatus === 'connected' ? 'text-success-700' : 'text-red-700'}`}>
                    {qzStatus === 'connected' ? 'Servicio Activo' : 'Servicio Inactivo'}
                  </span>
                  <div className={`w-3 h-3 rounded-full ${qzStatus === 'connected' ? 'bg-success-500 animate-pulse' : 'bg-red-500'}`} />
                </div>
                <Button variant="outline" className="w-full" onClick={checkQzStatus}>Reintentar Conexión</Button>

                <div className="mt-8 p-4 bg-accent-50 rounded-2xl border border-accent-100">
                  <p className="text-xs font-bold text-accent-800 uppercase tracking-widest mb-2">Importante</p>
                  <p className="text-xs text-accent-700 leading-relaxed mb-4">
                    Tanto para USB como para Red LAN, debes tener <b>QZ Tray</b> ejecutándose en tu computadora.
                  </p>
                  <a
                    href="/api/qz/download"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full py-3 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-sm font-bold transition-all shadow-lg shadow-brand-100 no-underline"
                  >
                    <CheckCircle2 size={16} />
                    Descargar Certificado QZ
                  </a>
                  <p className="text-[10px] text-accent-600 mt-2 text-center">
                    Instala este archivo en tu navegador si QZ Tray pide permisos.
                  </p>
                </div>
              </Card>
            </div>

            <div className="lg:col-span-2">
              <Card className="p-8">
                {mode === 'lan' ? (
                  <div className="space-y-6">
                    <h4 className="text-xl font-bold text-primary-800">Configurar IP de Red</h4>
                    <p className="text-sm text-primary-500">Imprime directamente a la IP de la impresora sin necesidad de instalar drivers en Windows.</p>
                    <div className="flex gap-4">
                      <input
                        type="text"
                        placeholder="Ej: 192.168.1.100"
                        value={printerIp}
                        onChange={(e) => handleIpChange(e.target.value)}
                        className="flex-1 h-12 px-6 rounded-2xl border-2 border-primary-100 outline-none focus:border-success-500 transition-all font-mono"
                      />
                      <Button className="bg-success-500 hover:bg-success-600 px-8" onClick={() => handleTestPrint(printerIp)}>PROBAR</Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h4 className="text-xl font-bold text-primary-800 mb-6">Selecciona tu Impresora Local</h4>
                    {printers.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {printers.map((printer, index) => (
                          <div
                            key={index}
                            onClick={() => handleSelectPrinter(printer)}
                            className={`flex items-center gap-4 p-5 rounded-3xl border-2 transition-all text-left cursor-pointer ${
                              selectedPrinter === printer ? 'border-brand-500 bg-brand-50/50' : 'border-primary-50 hover:bg-primary-50'
                            }`}
                          >
                            <Printer className={selectedPrinter === printer ? 'text-brand-500' : 'text-primary-300'} />
                            <span className={`flex-1 font-bold truncate ${selectedPrinter === printer ? 'text-brand-900' : 'text-primary-600'}`}>{printer}</span>
                            {selectedPrinter === printer && (
                              <Button size="sm" className="h-8 px-3 bg-brand-500 text-[10px]" onClick={(e) => { e.stopPropagation(); handleTestPrint(printer); }}>PRUEBA</Button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="py-12 text-center text-primary-400 font-medium">No se detectaron impresoras instaladas.</div>
                    )}
                  </>
                )}
              </Card>
            </div>
          </>
        ) : (
          /* Bluetooth Content */
          <div className="lg:col-span-3">
            <Card className="p-12 text-center max-w-2xl mx-auto">
              <div className="w-24 h-24 bg-brand-100 text-brand-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-xl shadow-brand-100">
                <Bluetooth size={48} />
              </div>
              <h3 className="text-2xl font-bold text-primary-800 mb-3">Impresión por Bluetooth</h3>
              <p className="text-primary-500 mb-8 max-w-md mx-auto">
                Utiliza la tecnología Bluetooth de tu navegador para conectar directamente con impresoras térmicas portátiles.
              </p>
              <Button
                size="lg"
                className="bg-brand-600 hover:bg-brand-700 px-12 rounded-2xl h-14 text-lg"
                onClick={scanBluetooth}
              >
                Buscar Dispositivos
              </Button>
              <div className="mt-12 flex items-center justify-center gap-8 border-t border-primary-100 pt-8 text-primary-400">
                <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest"><CheckCircle2 size={16}/> Chrome</div>
                <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest"><CheckCircle2 size={16}/> Edge</div>
                <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest"><CheckCircle2 size={16}/> Opera</div>
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
};

export default PrinterSettingsPage;
