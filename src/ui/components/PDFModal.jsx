import React, { useEffect, useState } from 'react';
import { X, Printer, Download } from 'lucide-react';
import { fetchAuthenticatedBlob } from '../../infrastructure/api';
import { Button } from './Button';

export default function PDFModal({ isOpen, onClose, title, pdfPath, downloadName = 'documento.pdf' }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !pdfPath) return undefined;

    let cancelled = false;
    let objectUrl = null;
    setLoading(true);
    setError('');
    setBlobUrl(null);

    fetchAuthenticatedBlob(pdfPath)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Error al cargar PDF:', err);
        setError('No se pudo cargar el documento.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isOpen, pdfPath]);

  if (!isOpen) return null;

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = downloadName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-primary-900/60 backdrop-blur-sm animate-in fade-in duration-300">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-300">
        <div className="px-6 py-4 border-b border-primary-100 flex items-center justify-between bg-primary-50/50">
          <div>
            <h3 className="text-lg font-black text-primary-900">{title || 'Vista Previa de Impresión'}</h3>
            <p className="text-xs text-primary-400 font-bold uppercase tracking-widest">Documento PDF Generado</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={Download}
              disabled={!blobUrl}
              onClick={handleDownload}
            >
              Descargar
            </Button>
            <button
              onClick={onClose}
              className="p-2 hover:bg-primary-100 rounded-xl transition-colors text-primary-400 hover:text-primary-600"
            >
              <X size={24} />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-primary-100 p-4 relative flex items-center justify-center">
          {loading && <p className="text-sm font-semibold text-primary-500">Cargando documento...</p>}
          {error && <p className="text-sm font-semibold text-danger">{error}</p>}
          {!loading && !error && blobUrl && (
            <iframe
              src={blobUrl}
              className="w-full h-full rounded-2xl border border-primary-200 shadow-inner bg-white"
              title="PDF Preview"
            />
          )}
        </div>

        <div className="p-4 bg-white border-t border-primary-100 flex justify-center">
          <Button
            variant="brand"
            icon={Printer}
            disabled={!blobUrl}
            className="px-10 py-3 rounded-2xl shadow-lg shadow-brand/20"
            onClick={() => window.open(blobUrl, '_blank')}
          >
            Imprimir Documento
          </Button>
        </div>
      </div>
    </div>
  );
}
