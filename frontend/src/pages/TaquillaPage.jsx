import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fetchSeatsByFunction, fetchShowtimes, fetchCombos } from '../services/catalogService.js';
import { createCashierSale, fetchPaymentMethods, lookupReservation, scanTicket, settleReservation } from '../services/featureService.js';
import { formatCurrency, formatTime } from '../utils/formatters.js';

const field = 'w-full border border-[#333] bg-[#050505] px-4 py-3 text-sm text-white outline-none focus:border-[#C5A03A]';
const seatId = (seat) => Number(seat?.idAsiento ?? seat?.IdAsiento ?? seat);
const reservationFromQr = (value) => {
  const text = String(value || '').trim();
  try { return new URL(text).pathname.split('/').filter(Boolean).at(-1) || text; }
  catch { return text; }
};

export default function TaquillaPage() {
  const [section, setSection] = useState('reservas');
  const [code, setCode] = useState('');
  const [reservation, setReservation] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('Efectivo');
  const [scanValue, setScanValue] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const [showtimes, setShowtimes] = useState([]);
  const [functionId, setFunctionId] = useState('');
  const [seats, setSeats] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [products, setProducts] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [methods, setMethods] = useState([]);
  const [email, setEmail] = useState('');
  const [saleResult, setSaleResult] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [cameraMessage, setCameraMessage] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const chosenProducts = useMemo(() => products.filter((item) => Number(quantities[`${item.tipo}:${item.idReferencia}`] || 0) > 0), [products, quantities]);

  useEffect(() => {
    Promise.all([fetchShowtimes(), fetchCombos(), fetchPaymentMethods()]).then(([times, items, paymentRows]) => {
      setShowtimes(times); setProducts(items); setMethods(paymentRows);
      if (paymentRows.some((method) => method.nombre === 'Efectivo')) setPaymentMethod('Efectivo');
    }).catch((requestError) => setError(requestError.message));
    return () => stopCamera();
  }, []);

  useEffect(() => {
    if (!functionId) { setSeats([]); setSelectedSeats([]); return; }
    fetchSeatsByFunction(functionId).then(setSeats).catch((requestError) => setError(requestError.message));
    setSelectedSeats([]);
  }, [functionId]);

  function stopCamera() {
    if (scanTimerRef.current) window.clearTimeout(scanTimerRef.current);
    if (streamRef.current) streamRef.current.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  async function startCamera() {
    setCameraMessage('');
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
      setCameraMessage('Este navegador no tiene lector QR integrado. Usa el campo para ingresar el código manualmente.');
      return;
    }
    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) { videoRef.current.srcObject = streamRef.current; await videoRef.current.play(); }
      const tick = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes[0]?.rawValue) {
            stopCamera();
            const raw = reservationFromQr(codes[0].rawValue);
            setScanValue(raw);
            await runScan(raw);
            return;
          }
        } catch { /* vuelve a intentar mientras el video siga activo */ }
        scanTimerRef.current = window.setTimeout(tick, 350);
      };
      scanTimerRef.current = window.setTimeout(tick, 350);
    } catch (cameraError) { setCameraMessage(cameraError.message || 'No se pudo abrir la cámara.'); stopCamera(); }
  }

  async function runScan(value = scanValue) {
    setError(''); setMessage(''); setScanResult(null);
    try {
      const result = await scanTicket(reservationFromQr(value));
      setScanResult(result);
      setMessage('Boleto válido; el acceso quedó marcado como utilizado.');
    } catch (requestError) { setError(requestError.message); }
  }

  async function findReservation(event) {
    event.preventDefault(); setError(''); setMessage(''); setReservation(null);
    try { setReservation(await lookupReservation(code)); }
    catch (requestError) { setError(requestError.message); }
  }

  async function payReservation() {
    setError(''); setMessage('');
    try {
      await settleReservation(code, paymentMethod);
      setReservation({ ...reservation, estado: 'Pagada', boletos: (reservation.boletos || []).map((ticket) => ({ ...ticket, estado: ticket.estado === 'RESERVADO' ? 'VENDIDO' : ticket.estado })) });
      setMessage('Reserva cobrada y boletos habilitados.');
    } catch (requestError) { setError(requestError.message); }
  }

  function toggleSeat(id) {
    setSelectedSeats((current) => current.some((seat) => seatId(seat) === Number(id))
      ? current.filter((seat) => seatId(seat) !== Number(id))
      : [...current, seats.find((seat) => seatId(seat) === Number(id))]);
  }

  async function submitSale(event) {
    event.preventDefault(); setError(''); setMessage(''); setSaleResult(null);
    const candy = chosenProducts.map((item) => ({ idReferencia: Number(item.idReferencia), tipo: item.tipo, cantidad: Number(quantities[`${item.tipo}:${item.idReferencia}`]) }));
    if (!selectedSeats.length && !candy.length) { setError('Selecciona asientos o artículos de dulcería.'); return; }
    if (selectedSeats.length && !functionId) { setError('Selecciona una función para vender boletos.'); return; }
    try {
      const result = await createCashierSale({
        idFuncion: functionId ? Number(functionId) : null,
        asientos: selectedSeats.map((seat) => ({ idAsiento: seatId(seat) })),
        dulceria: candy,
        idMetodoPago: Number(methods.find((method) => method.nombre === paymentMethod)?.id),
        correo: email || null,
      });
      setSaleResult(result); setMessage(`Venta registrada: ${result.codigoReservaWeb}`);
      setSelectedSeats([]); setQuantities({}); setEmail('');
      if (functionId) fetchSeatsByFunction(functionId).then(setSeats);
    } catch (requestError) { setError(requestError.message); }
  }

  const tabs = [{ id: 'reservas', label: 'Cobrar reserva' }, { id: 'venta', label: 'Venta directa' }, { id: 'entrada', label: 'Validar QR' }];
  const printReceipt = () => window.print();

  return (
    <main className="min-h-screen bg-[#050505] px-5 py-16 text-white md:px-10">
      <style>{`@media print { body * { visibility:hidden !important; } #cinegold-print-receipt, #cinegold-print-receipt * { visibility:visible !important; } #cinegold-print-receipt { position:absolute; inset:0 auto auto 0; width:100%; padding:24px; background:white !important; color:black !important; } #cinegold-print-receipt img { max-width:180px; } }`}</style>
      <div className="mx-auto max-w-6xl">
        <p className="text-xs font-black uppercase tracking-[0.35em] text-[#C5A03A]">Operaciones</p>
        <h1 className="mt-3 text-5xl font-black uppercase tracking-tighter">Punto de taquilla</h1>
        <div className="mt-8 flex flex-wrap gap-2 border-b border-[#292929]">{tabs.map((tab) => <button key={tab.id} onClick={() => { setSection(tab.id); setError(''); setMessage(''); }} className={`px-5 py-4 text-xs font-black uppercase tracking-widest ${section === tab.id ? 'bg-[#C5A03A] text-black' : 'bg-[#111] text-gray-300'}`}>{tab.label}</button>)}</div>

        {section === 'reservas' ? <section className="mt-8 max-w-3xl border border-[#292929] bg-[#111] p-6 md:p-8">
          <h2 className="text-xl font-black uppercase tracking-widest">Buscar y cobrar</h2>
          <form onSubmit={findReservation} className="mt-5 flex flex-col gap-3 sm:flex-row"><input className={field} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código de reserva CG-…" required /><button className="shrink-0 bg-[#C5A03A] px-6 py-3 text-xs font-black uppercase tracking-widest text-black">Buscar</button></form>
          {reservation ? <div className="mt-6 border border-[#333] bg-black p-5"><div id="cinegold-print-receipt"><p className="text-xs font-black uppercase tracking-widest text-[#C5A03A]">{reservation.estado}</p><h3 className="mt-2 text-2xl font-black uppercase">{reservation.pelicula || 'Venta de dulcería'}</h3><p className="mt-2 text-sm text-gray-300">{reservation.cliente} {reservation.apellido} · {reservation.cantidadBoletos} boleto(s) · {reservation.fechaFuncion ? `${String(reservation.fechaFuncion).slice(0, 10)} ${formatTime(reservation.horaFuncion)}` : 'Sin función'}</p><p className="mt-3 text-lg font-black">{formatCurrency(reservation.total)}</p>
            {reservation.vence ? <p className="mt-1 text-xs text-amber-300">Vence: {new Date(reservation.vence).toLocaleString('es-NI')}</p> : null}
            {reservation.articulos?.length ? <ul className="mt-3 space-y-1 text-sm text-gray-300">{reservation.articulos.map((item, index) => <li key={`${item.nombre}-${index}`}>{item.nombre} × {item.cantidad}</li>)}</ul> : null}
            {reservation.boletos?.map((ticket) => <div key={ticket.idBoleto} className="mt-3 flex items-center gap-3 text-xs text-gray-400">{ticket.qrDataUrl ? <img className="h-20 w-20 bg-white p-1" src={ticket.qrDataUrl} alt={`QR del asiento ${ticket.fila}${ticket.asiento}`} /> : null}<span>Asiento {ticket.fila}{ticket.asiento} · {ticket.estado} · QR {ticket.codigoQR}</span></div>)}</div>
            {reservation.estado === 'Pagada' ? <button type="button" onClick={printReceipt} className="mt-4 border border-[#C5A03A] px-5 py-3 text-xs font-black uppercase tracking-widest text-[#C5A03A]">Imprimir comprobante</button> : null}
            {reservation.estado === 'Reservada' ? <div className="mt-5 flex flex-wrap gap-3"><select className={field} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>{methods.map((method) => <option key={method.id} value={method.nombre}>{method.nombre}</option>)}</select><button onClick={payReservation} className="bg-[#C5A03A] px-5 py-3 text-xs font-black uppercase tracking-widest text-black">Registrar cobro</button></div> : null}
          </div> : null}
        </section> : null}

        {section === 'venta' ? <form onSubmit={submitSale} className="mt-8 grid gap-6 border border-[#292929] bg-[#111] p-6 lg:grid-cols-2 md:p-8">
          <div className="lg:col-span-2"><h2 className="text-xl font-black uppercase tracking-widest">Venta directa</h2><p className="mt-2 text-sm text-gray-400">Selecciona boletos, dulcería o ambos. El inventario y la disponibilidad se validan dentro de la transacción.</p></div>
          <div><label className="text-xs font-black uppercase tracking-widest text-gray-400">Función (para boletos)</label><select className={`${field} mt-2`} value={functionId} onChange={(e) => setFunctionId(e.target.value)}><option value="">Solo dulcería</option>{showtimes.map((show) => <option key={show.idFuncion} value={show.idFuncion}>{show.pelicula || show.peliculaTitulo || show.titulo} · {String(show.fecha).slice(0, 10)} {String(show.hora).slice(0, 5)} · Sala {show.numeroSala || show.sala}</option>)}</select>
            {functionId ? <div className="mt-4 grid grid-cols-4 gap-2">{seats.map((seat) => <button type="button" key={seat.idAsiento} disabled={seat.estado !== 'disponible'} onClick={() => toggleSeat(seat.idAsiento)} className={`border px-2 py-3 text-xs font-black ${seat.estado !== 'disponible' ? 'border-red-900 bg-red-950/60 text-red-400' : selectedSeats.some((item) => seatId(item) === Number(seat.idAsiento)) ? 'border-[#C5A03A] bg-[#C5A03A] text-black' : 'border-[#333] bg-black text-white'}`}>{seat.fila}{seat.numero}</button>)}</div> : null}
          </div>
          <div><label className="text-xs font-black uppercase tracking-widest text-gray-400">Dulcería</label><div className="mt-2 max-h-72 space-y-2 overflow-y-auto">{products.map((item) => { const key = `${item.tipo}:${item.idReferencia}`; const price = Number(item.precioPromocional ?? item.precio ?? 0); return <label key={key} className="flex items-center justify-between gap-3 border border-[#292929] bg-black p-3 text-sm"><span>{item.nombre} · {formatCurrency(price)}{Number(item.porcentajeDescuento || 0) > 0 ? <small className="ml-2 text-emerald-300">-{item.porcentajeDescuento}%</small> : null}</span><input aria-label={`Cantidad ${item.nombre}`} className="w-20 border border-[#333] bg-[#111] px-2 py-2 text-center" type="number" min="0" value={quantities[key] || 0} onChange={(e) => setQuantities({ ...quantities, [key]: Math.max(0, Number(e.target.value)) })} /></label>; })}</div></div>
          <label className="text-xs font-black uppercase tracking-widest text-gray-400">Correo de recibo<input className={`${field} mt-2`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="opcional@correo.com" /></label>
          <label className="text-xs font-black uppercase tracking-widest text-gray-400">Método de pago<select className={`${field} mt-2`} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>{methods.map((method) => <option key={method.id} value={method.nombre}>{method.nombre}</option>)}</select></label>
          <button className="bg-[#C5A03A] px-6 py-4 text-xs font-black uppercase tracking-widest text-black lg:col-span-2">Confirmar venta y actualizar stock</button>
          {saleResult ? <div id="cinegold-print-receipt" className="border border-[#333] bg-black p-5 lg:col-span-2"><p className="text-xs font-black uppercase tracking-widest text-[#C5A03A]">Comprobante de venta Cinegold</p><p className="mt-2 font-bold">Reserva {saleResult.codigoReservaWeb} · {formatCurrency(saleResult.total)}</p>{saleResult.boletos?.map((ticket) => <div key={ticket.idBoleto} className="mt-4 flex items-center gap-4"><img className="h-28 w-28 bg-white p-1" src={ticket.qrDataUrl} alt="QR del boleto" /><span className="break-all text-xs text-gray-300">Boleto {ticket.codigoQR}</span></div>)}<button type="button" onClick={printReceipt} className="mt-5 border border-[#C5A03A] px-5 py-3 text-xs font-black uppercase tracking-widest text-[#C5A03A]">Imprimir comprobante</button></div> : null}
        </form> : null}

        {section === 'entrada' ? <section className="mt-8 max-w-3xl border border-[#292929] bg-[#111] p-6 md:p-8"><h2 className="text-xl font-black uppercase tracking-widest">Validar boleto en entrada</h2><p className="mt-2 text-sm text-gray-400">Escanea el QR con la cámara o escribe el código. Cada boleto solo se acepta una vez.</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row"><input className={field} value={scanValue} onChange={(e) => setScanValue(e.target.value)} placeholder="UUID o URL del QR" /><button onClick={() => runScan()} className="bg-[#C5A03A] px-6 py-3 text-xs font-black uppercase tracking-widest text-black">Validar</button><button onClick={startCamera} className="border border-[#C5A03A] px-6 py-3 text-xs font-black uppercase tracking-widest text-[#C5A03A]">Abrir cámara</button><button onClick={stopCamera} className="border border-[#444] px-5 py-3 text-xs font-black uppercase tracking-widest">Detener</button></div>
          <video ref={videoRef} className="mt-5 max-h-80 w-full bg-black" muted playsInline />
          {cameraMessage ? <p className="mt-3 text-sm text-amber-200">{cameraMessage}</p> : null}
          {scanResult ? <div className="mt-5 border border-emerald-500/40 bg-emerald-950/30 p-5"><p className="text-xs font-black uppercase tracking-widest text-emerald-300">Acceso válido</p><p className="mt-2 text-xl font-black uppercase">{scanResult.pelicula}</p><p className="mt-1 text-sm text-gray-300">Sala {scanResult.sala} · {scanResult.fila}{scanResult.asiento}</p></div> : null}
        </section> : null}
        {error ? <p role="alert" className="mt-6 border border-red-500/50 bg-red-900/20 p-4 text-sm text-red-200">{error}</p> : null}
        {message ? <p role="status" className="mt-6 border border-emerald-500/40 bg-emerald-950/20 p-4 text-sm text-emerald-200">{message}</p> : null}
      </div>
    </main>
  );
}
