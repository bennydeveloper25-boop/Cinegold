import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchTicketByCode } from '../services/featureService.js';
import { formatTime } from '../utils/formatters.js';

export default function TicketLookupPage() {
  const { codigoQR } = useParams();
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    fetchTicketByCode(codigoQR).then((data) => { if (active) setTicket(data); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [codigoQR]);

  const usable = ticket?.estado === 'VENDIDO' && ['Pagada', 'Emitida'].includes(ticket?.estadoCompra);
  const used = ticket?.estado === 'UTILIZADO';
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[#050505] px-6 py-20 text-white">
      <section className="w-full max-w-2xl border border-[#292929] bg-[#111] p-8 md:p-12">
        <p className="text-xs font-black uppercase tracking-[0.35em] text-[#C5A03A]">Boleto Cinegold</p>
        {error ? <><h1 className="mt-4 text-3xl font-black uppercase">No se encontró el boleto</h1><p role="alert" className="mt-4 text-sm text-red-300">{error}</p></> : null}
        {!ticket && !error ? <p className="mt-5 text-gray-400">Consultando el estado del boleto…</p> : null}
        {ticket ? <>
          <h1 className="mt-4 text-4xl font-black uppercase tracking-tight">{ticket.pelicula}</h1>
          <p className={`mt-5 inline-block px-4 py-2 text-xs font-black uppercase tracking-widest ${usable ? 'bg-emerald-300 text-black' : used ? 'bg-amber-300 text-black' : 'bg-red-400 text-black'}`}>
            {usable ? 'Válido · pendiente de escaneo' : used ? 'Ya fue utilizado' : ticket.estado === 'RESERVADO' ? 'Reserva pendiente de pago' : 'No válido o vencido'}
          </p>
          <dl className="mt-7 grid gap-4 border-t border-[#292929] pt-6 sm:grid-cols-2">
            <div><dt className="text-[10px] font-black uppercase tracking-widest text-gray-500">Función</dt><dd className="mt-1 font-bold">{String(ticket.fechaFuncion).slice(0, 10)} · {formatTime(ticket.horaFuncion)}</dd></div>
            <div><dt className="text-[10px] font-black uppercase tracking-widest text-gray-500">Sala / asiento</dt><dd className="mt-1 font-bold">Sala {ticket.sala} · {ticket.fila}{ticket.asiento}</dd></div>
            <div className="sm:col-span-2"><dt className="text-[10px] font-black uppercase tracking-widest text-gray-500">Código de reserva</dt><dd className="mt-1 break-all font-bold">{ticket.codigoReserva}</dd></div>
          </dl>
        </> : null}
        <Link to="/cartelera" className="mt-8 inline-block border border-[#C5A03A] px-6 py-3 text-xs font-black uppercase tracking-widest text-[#C5A03A]">Volver a cartelera</Link>
      </section>
    </main>
  );
}
