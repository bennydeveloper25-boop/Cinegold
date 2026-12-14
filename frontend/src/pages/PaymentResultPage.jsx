import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchPaymentStatus } from '../services/featureService.js';
import { formatCurrency } from '../utils/formatters.js';

export default function PaymentResultPage() {
  const [params] = useSearchParams();
  const sessionId = params.get('session_id');
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let attempts = 0;
    let timer;
    const refresh = async () => {
      try {
        const result = await fetchPaymentStatus(sessionId);
        if (!active) return;
        setPayment(result);
        if (['PENDIENTE', 'VERIFICANDO'].includes(result.estadoPago) && attempts++ < 40) timer = window.setTimeout(refresh, 2500);
      } catch (requestError) { if (active) setError(requestError.message); }
    };
    if (sessionId) refresh(); else setError('Falta el identificador de la sesión de pago.');
    return () => { active = false; if (timer) window.clearTimeout(timer); };
  }, [sessionId]);

  const paid = payment?.estadoPago === 'PAGADO';
  const refund = payment?.estadoPago === 'REQUIERE_REEMBOLSO';
  const failed = ['FALLIDO', 'VENCIDO', 'CANCELADO'].includes(payment?.estadoPago);
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[#050505] px-6 py-20 text-white">
      <section className="w-full max-w-2xl border border-[#292929] bg-[#111] p-8 text-center md:p-12">
        <p className={`text-xs font-black uppercase tracking-[0.35em] ${paid ? 'text-emerald-300' : refund || failed ? 'text-red-300' : 'text-[#C5A03A]'}`}>{paid ? 'Pago confirmado' : refund || failed ? 'Pago requiere atención' : 'Confirmando pago'}</p>
        <h1 className="mt-4 text-4xl font-black uppercase tracking-tighter">{paid ? 'Reserva pagada' : refund ? 'Contacta a taquilla' : failed ? 'Pago no completado' : 'Estamos verificando'}</h1>
        <p className="mt-5 text-sm text-gray-300">{paid ? `Código de reserva ${payment.codigoReserva} · ${formatCurrency(payment.importe)}` : refund ? 'El proveedor confirmó el cobro después del vencimiento de la reserva. Contacta al cine para gestionar el reembolso.' : failed ? 'No se registró un pago. Puedes consultar el pedido y volver a intentarlo mientras siga vigente.' : 'La confirmación llega desde el proveedor de pago. No cierres esta página.'}</p>
        {error ? <p role="alert" className="mt-5 text-sm text-red-300">{error}</p> : null}
        <Link to="/mis-boletos" className="mt-8 inline-block bg-[#C5A03A] px-7 py-4 text-xs font-black uppercase tracking-widest text-black">Ir a mis boletos</Link>
      </section>
    </main>
  );
}
