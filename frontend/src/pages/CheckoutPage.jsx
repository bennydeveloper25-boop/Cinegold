import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchPaymentAvailability, startHostedPayment, reserveSeats } from '../services/featureService.js';
import { formatCurrency, formatTime } from '../utils/formatters.js';
import { clearOrderDraft, getOrderDraft } from '../utils/orderDraft.js';

function functionLabel(fn) {
  if (!fn) return 'Función sin seleccionar';
  return `${String(fn.fecha || '').slice(0, 10)} · ${formatTime(fn.hora)} · Sala ${fn.numeroSala || fn.sala || fn.idSala || '--'}`;
}

export default function CheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const localDraft = getOrderDraft();
  const draft = useMemo(() => ({ ...localDraft, ...(location.state || {}) }), [localDraft, location.state]);
  const [reservation, setReservation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [onlinePaymentAvailable, setOnlinePaymentAvailable] = useState(false);
  const seats = draft.seats || [];
  const candy = draft.candy || [];
  const ticketTotal = seats.reduce((sum, seat) => sum + Number(draft.function?.precioBoleto || 0), 0);
  const candyTotal = candy.reduce((sum, item) => sum + Number(item.precioUnitario || item.precio || 0) * Number(item.cantidad || 0), 0);
  const subtotal = ticketTotal + candyTotal;
  const total = Math.round(subtotal * 1.15 * 100) / 100;
  const hasTicketOrder = Boolean(draft.function?.idFuncion && seats.length);
  const hasOrder = hasTicketOrder || candy.length > 0;

  useEffect(() => {
    fetchPaymentAvailability().then(setOnlinePaymentAvailable).catch(() => setOnlinePaymentAvailable(false));
  }, []);

  async function createReservation() {
    if (!hasOrder) throw new Error('Agrega boletos o artículos de dulcería antes de continuar.');
    const result = await reserveSeats(draft.function?.idFuncion, seats, candy);
    setReservation(result);
    clearOrderDraft();
    return result;
  }

  async function reserveForCashier() {
    setBusy(true); setError(''); setMessage('');
    try { await createReservation(); setMessage('Pedido reservado. Paga en taquilla antes de la fecha de vencimiento indicada.'); }
    catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function payOnline() {
    setBusy(true); setError(''); setMessage('');
    try {
      const hold = reservation || await createReservation();
      const checkout = await startHostedPayment(hold.codigoReservaWeb);
      window.location.assign(checkout.url);
    } catch (requestError) { setError(requestError.message); setBusy(false); }
  }

  return (
    <main className="min-h-screen bg-[#050505] px-6 py-16 text-white md:px-12">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs font-black uppercase tracking-[0.35em] text-[#C5A03A]">{user?.nombre || 'Cliente'}</p>
        <h1 className="mt-3 text-5xl font-black uppercase tracking-tighter">Confirmar reserva</h1>
        <div className="mt-10 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <section className="border border-[#292929] bg-[#111] p-6 md:p-10">
            <h2 className="text-xl font-black uppercase tracking-widest text-[#C5A03A]">Tu selección</h2>
            <div className="mt-6 space-y-4 text-sm">
              <p><span className="text-gray-500">Película:</span> <strong className="ml-2 uppercase">{draft.movie?.title || 'Dulcería'}</strong></p>
              <p><span className="text-gray-500">Función:</span> <strong className="ml-2">{functionLabel(draft.function)}</strong></p>
              <p><span className="text-gray-500">Asientos:</span> <strong className="ml-2">{seats.map((seat) => `${seat.fila || ''}${seat.numero || seat.asiento || ''}`).join(', ') || 'Ninguno'}</strong></p>
            </div>
            {candy.length ? <div className="mt-8 border-t border-[#292929] pt-5"><h3 className="text-xs font-black uppercase tracking-widest text-[#C5A03A]">Dulcería seleccionada</h3><ul className="mt-3 space-y-2">{candy.map((item, index) => <li key={`${item.tipo}-${item.idReferencia}-${index}`} className="flex justify-between gap-4 text-sm"><span>{item.nombre || 'Artículo'} × {item.cantidad}</span><span>{formatCurrency(Number(item.precioUnitario || item.precio || 0) * Number(item.cantidad || 0))}</span></li>)}</ul></div> : null}
            {!hasTicketOrder && candy.length ? <div className="mt-8 border border-amber-500/40 bg-amber-950/20 p-4 text-sm text-amber-100">El inventario se retiene mientras el pedido está reservado y se libera automáticamente si vence.</div> : null}
            {reservation ? <div className="mt-8 border border-emerald-500/40 bg-emerald-950/20 p-5"><p className="text-xs font-black uppercase tracking-widest text-emerald-300">Reserva confirmada</p><p className="mt-2 text-2xl font-black">{reservation.codigoReservaWeb}</p><p className="mt-2 text-sm text-gray-300">Vence {new Date(reservation.fechaExpiracion).toLocaleString('es-NI')}. Presenta el código o boleto QR en taquilla.</p><div className="mt-4 flex flex-wrap gap-3">{reservation.boletos?.map((ticket) => <img key={ticket.idBoleto} className="h-28 w-28 bg-white p-1" src={ticket.qrDataUrl} alt="Código QR del boleto reservado" />)}</div><button onClick={() => navigate('/mis-boletos')} className="mt-5 border border-[#C5A03A] px-5 py-3 text-xs font-black uppercase tracking-widest text-[#C5A03A]">Ver mis boletos</button></div> : null}
          </section>
          <aside className="h-fit bg-[#C5A03A] p-7 text-black md:p-9">
            <h2 className="text-xl font-black uppercase tracking-widest">Resumen</h2>
            <div className="mt-7 space-y-4 text-sm font-bold uppercase"><div className="flex justify-between"><span>Boletos</span><span>{formatCurrency(ticketTotal)}</span></div><div className="flex justify-between"><span>Dulcería</span><span>{formatCurrency(candyTotal)}</span></div><div className="flex justify-between border-t border-black/20 pt-4"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div><div className="flex justify-between"><span>IVA (15%)</span><span>{formatCurrency(Math.round(subtotal * 0.15 * 100) / 100)}</span></div><div className="mt-6 bg-black p-5 text-white"><span className="block text-[10px] font-black uppercase tracking-widest text-[#C5A03A]">Total</span><span className="mt-2 block text-4xl font-black">{formatCurrency(total)}</span></div></div>
            {hasOrder && !reservation ? <div className="mt-7 space-y-3"><button disabled={busy} onClick={reserveForCashier} className="w-full bg-black px-5 py-4 text-xs font-black uppercase tracking-widest text-white">{busy ? 'Procesando…' : 'Reservar y pagar en taquilla'}</button>{onlinePaymentAvailable ? <button disabled={busy} onClick={payOnline} className="w-full border-2 border-black px-5 py-4 text-xs font-black uppercase tracking-widest text-black">Pagar en línea</button> : <p className="border border-black/20 bg-black/5 p-3 text-xs font-bold">El pago en línea no está configurado. Puedes reservar y pagar en taquilla.</p>}</div> : null}
            {hasTicketOrder && !reservation ? <button onClick={() => navigate('/DulceriaPage')} className="mt-3 w-full border border-black/40 px-5 py-3 text-xs font-black uppercase tracking-widest text-black">Agregar artículos de dulcería</button> : null}
            {reservation && onlinePaymentAvailable ? <button disabled={busy} onClick={payOnline} className="mt-6 w-full bg-black px-5 py-4 text-xs font-black uppercase tracking-widest text-white">Pagar esta reserva en línea</button> : null}
            {!hasOrder ? <button onClick={() => navigate('/DulceriaPage')} className="mt-7 w-full bg-black px-5 py-4 text-xs font-black uppercase tracking-widest text-white">Volver a dulcería</button> : null}
            <button onClick={() => navigate('/cartelera')} className="mt-3 w-full px-5 py-3 text-xs font-black uppercase tracking-widest text-black/70">Seguir explorando</button>
          </aside>
        </div>
        {error ? <p role="alert" className="mt-6 border border-red-500/50 bg-red-950/30 p-4 text-sm text-red-200">{error}</p> : null}
        {message ? <p role="status" className="mt-6 border border-emerald-500/40 bg-emerald-950/20 p-4 text-sm text-emerald-200">{message}</p> : null}
      </div>
    </main>
  );
}
