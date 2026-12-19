import React, { useEffect, useState } from 'react';
import { X, Printer } from 'lucide-react';
import { fetchAuthenticatedBlob } from '../../../infrastructure/api';
import { Button } from '../../components/Button';

export default function PrintModal({ open, onClose, sessionId }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !sessionId) return undefined;

    let cancelled = false;
    let objectUrl = null;
    setLoading(true);
    setError('');
    setBlobUrl(null);

    fetchAuthenticatedBlob(`/cash/session-print?id=${sessionId}&download=1`)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Error al cargar el resumen de caja:', err);
        setError('No se pudo cargar el resumen de caja.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, sessionId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl h-[90vh] flex flex-col">
        <div className="flex justify-between items-center p-6 border-b">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-brand/10 text-brand rounded-lg"><Printer size={20}/></div>
            <h3 className="text-lg font-bold">Resumen de Caja</h3>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-primary-100 rounded-full transition-colors"><X size={20}/></button>
        </div>
        <div className="flex-1 bg-primary-100 p-4 flex items-center justify-center">
          {loading && <p className="text-sm font-semibold text-primary-500">Cargando resumen...</p>}
          {error && <p className="text-sm font-semibold text-red-500">{error}</p>}
          {!loading && !error && blobUrl && (
            <iframe src={blobUrl} className="w-full h-full rounded-xl border shadow-inner bg-white" title="PDF Preview" />
          )}
        </div>
        <div className="p-4 border-t flex justify-end">
          <Button variant="brand" onClick={onClose}>Cerrar</Button>
        </div>
      </div>
    </div>
  );
}
