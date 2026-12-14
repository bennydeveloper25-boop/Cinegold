import React, { useEffect, useState } from 'react';
import { fetchMyOrders, fetchMyTickets } from '../services/featureService.js';
import { formatTime } from '../utils/formatters.js';

function formatDate(value) {
  if (!value) return 'Función sin fecha';
  const dateParts = String(value instanceof Date ? value.toISOString() : value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!dateParts) return String(value).slice(0, 10);
  const date = new Date(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]));
  return date.toLocaleDateString('es-NI', { dateStyle: 'long' });
}

export default function MisBoletosPage() {
  const [tickets, setTickets] = useState([]);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([fetchMyTickets(), fetchMyOrders()]).then(([ticketRows, orderRows]) => { setTickets(ticketRows); setOrders(orderRows); })
      .catch((requestError) => setError(requestError.message)).finally(() => setLoading(false));
  }, []);

  return (
    <section className="min-h-screen bg-[#050505] px-6 py-20 text-white md:px-12">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs font-black uppercase tracking-[0.35em] text-[#C5A03A]">Cuenta del cliente</p>
        <h1 className="mt-3 text-5xl font-black uppercase tracking-tighter">Mis boletos</h1>
        {loading ? <p className="mt-10 text-gray-400">Cargando tus reservas y boletos…</p> : null}
        {error ? <p role="alert" className="mt-8 border border-red-500/60 bg-red-900/20 p-4 text-red-200">{error}</p> : null}
        {!loading && !error && !tickets.length && !orders.length ? <div className="mt-10 border border-[#2a2a2a] bg-[#111] p-8 text-gray-400">Todavía no tienes pedidos, reservas ni boletos.</div> : null}
        {orders.length ? <section className="mt-10"><h2 className="text-2xl font-black uppercase tracking-widest text-[#C5A03A]">Pedidos de dulcería</h2><div className="mt-4 grid gap-4 md:grid-cols-2">{orders.map((order) => <article key={order.idFactura} className="border border-[#292929] bg-[#111] p-6"><p className="text-[10px] font-black uppercase tracking-widest text-[#C5A03A]">{order.estado}</p><h3 className="mt-2 text-xl font-black">{order.codigoReserva}</h3><p className="mt-2 text-sm text-gray-300">{order.articulos}</p><p className="mt-2 text-sm font-bold">Total: {new Intl.NumberFormat('es-NI',{style:'currency',currency:'NIO'}).format(Number(order.total || 0))}</p>{order.vence && order.estado === 'Reservada' ? <p className="mt-2 text-xs uppercase text-amber-300">Pagar antes de {new Date(order.vence).toLocaleString('es-NI')}</p> : null}</article>)}</div></section> : null}
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {tickets.map((ticket) => (
            <article key={ticket.idBoleto} className="flex flex-col gap-6 border border-[#292929] bg-[#111] p-6 sm:flex-row sm:items-center">
              {ticket.qrDataUrl ? <img className="h-36 w-36 border-4 border-white bg-white p-2" src={ticket.qrDataUrl} alt={`Código QR ${ticket.codigoReserva}`} /> : null}
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-black uppercase tracking-[0.25em] text-[#C5A03A]">{ticket.estadoCompra}</p>
                <h2 className="mt-2 text-2xl font-black uppercase">{ticket.pelicula}</h2>
                <p className="mt-2 text-sm text-gray-300">{formatDate(ticket.fechaFuncion)} · {formatTime(ticket.horaFuncion)} · Sala {ticket.sala}</p>
                <p className="mt-1 text-sm text-gray-400">Asiento {ticket.fila}{ticket.asiento}</p>
                <p className="mt-4 break-all text-xs font-bold tracking-wider text-gray-500">Reserva {ticket.codigoReserva} · Boleto {ticket.estado}</p>
                {ticket.vence && ticket.estado === 'RESERVADO' ? <p className="mt-2 text-xs font-bold uppercase text-amber-300">Paga en taquilla antes del {new Date(ticket.vence).toLocaleString('es-NI')}</p> : null}
                {ticket.estado === 'EXPIRADO' ? <p className="mt-2 text-xs font-bold uppercase text-red-300">Reserva vencida; el asiento fue liberado.</p> : null}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
