import React, { useEffect, useMemo, useState } from 'react';
import { Armchair, Plus, Save, ShieldAlert, Trash2 } from 'lucide-react';
import { adminService } from '../../services/adminService.js';

const inputClass = 'w-full border border-black/15 bg-white px-3 py-3 font-bold text-black outline-none focus:border-[#C5A03A]';

function nextRowLabel(rows) {
  const used = new Set(rows.map((row) => String(row.fila || '').trim().toUpperCase()));
  for (const label of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(label)) return label;
  for (let index = 1; index <= 99; index += 1) {
    const label = `A${index}`;
    if (!used.has(label)) return label;
  }
  return '';
}

function makeSeatKey(row, number) {
  return `${String(row).trim().toUpperCase()}:${Number(number)}`;
}

export default function SeatLayoutsSection() {
  const [rooms, setRooms] = useState([]);
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [rows, setRows] = useState([]);
  const [currentSeats, setCurrentSeats] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadingLayout, setLoadingLayout] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    adminService.fetchRooms()
      .then((result) => {
        if (active) setRooms(result?.data || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'No se pudieron cargar las salas.');
      })
      .finally(() => {
        if (active) setLoadingRooms(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedRoomId) {
      setRows([]);
      setCurrentSeats([]);
      return undefined;
    }
    let active = true;
    setLoadingLayout(true);
    setError('');
    setMessage('');
    adminService.fetchRoomSeatLayout(selectedRoomId)
      .then((result) => {
        if (!active) return;
        const data = result?.data;
        setCurrentSeats(data?.asientos || []);
        setRows((data?.filas || []).map((row) => ({ fila: row.fila, cantidad: Number(row.cantidad) })));
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'No se pudo cargar la distribución de la sala.');
      })
      .finally(() => {
        if (active) setLoadingLayout(false);
      });
    return () => { active = false; };
  }, [selectedRoomId]);

  const totalAsientos = useMemo(() => rows.reduce((total, row) => total + (Number(row.cantidad) || 0), 0), [rows]);
  const duplicateLabels = useMemo(() => {
    const labels = rows.map((row) => String(row.fila || '').trim().toUpperCase()).filter(Boolean);
    return new Set(labels).size !== labels.length;
  }, [rows]);
  const desiredKeys = useMemo(() => new Set(rows.flatMap((row) => {
    const count = Number(row.cantidad);
    if (!Number.isInteger(count) || count < 1 || count > 60) return [];
    return Array.from({ length: count }, (_, index) => makeSeatKey(row.fila, index + 1));
  })), [rows]);
  const removedSeats = useMemo(() => currentSeats.filter((seat) => !desiredKeys.has(makeSeatKey(seat.fila, seat.numero))), [currentSeats, desiredKeys]);
  const protectedSeatsRemoved = removedSeats.filter((seat) => seat.protegido).length;
  const selectedRoom = rooms.find((room) => String(room.idSala) === String(selectedRoomId));
  const layoutIsValid = rows.length > 0
    && rows.length <= 50
    && !duplicateLabels
    && totalAsientos > 0
    && totalAsientos <= 1500
    && rows.every((row) => /^[A-Z0-9]{1,2}$/.test(String(row.fila || '').trim().toUpperCase())
      && Number.isInteger(Number(row.cantidad))
      && Number(row.cantidad) >= 1
      && Number(row.cantidad) <= 60);

  function updateRow(index, field, value) {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index
      ? { ...row, [field]: field === 'fila' ? value.toUpperCase().slice(0, 2) : value }
      : row));
  }

  function addRow() {
    const fila = nextRowLabel(rows);
    if (!fila || rows.length >= 50) return;
    setRows((current) => [...current, { fila, cantidad: 10 }]);
    setError('');
    setMessage('');
  }

  async function saveLayout(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!layoutIsValid) {
      setError('Revisa las etiquetas y cantidades. Debe haber filas únicas y entre 1 y 1500 asientos en total.');
      return;
    }
    if (protectedSeatsRemoved > 0) {
      setError(`${protectedSeatsRemoved} asiento(s) tienen boletos o reservas asociados. Conserva su fila y número para proteger esas referencias.`);
      return;
    }
    if (removedSeats.length > 0 && !window.confirm(`Se quitarán ${removedSeats.length} asiento(s) sin boletos asociados. ¿Guardar esta distribución?`)) return;

    setSaving(true);
    try {
      const result = await adminService.saveRoomSeatLayout(selectedRoomId, rows.map((row) => ({
        fila: String(row.fila).trim().toUpperCase(),
        cantidad: Number(row.cantidad),
      })));
      const saved = result?.data || {};
      const latest = await adminService.fetchRoomSeatLayout(selectedRoomId);
      setCurrentSeats(latest?.data?.asientos || []);
      setRows((latest?.data?.filas || []).map((row) => ({ fila: row.fila, cantidad: Number(row.cantidad) })));
      setRooms((current) => current.map((room) => String(room.idSala) === String(selectedRoomId)
        ? { ...room, totalAsientos: Number(saved.totalAsientos ?? totalAsientos) }
        : room));
      setMessage(`Distribución guardada: ${saved.totalAsientos ?? totalAsientos} asientos en ${rows.length} filas.`);
    } catch (requestError) {
      setError(requestError.message || 'No se pudo guardar la distribución.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-8">
      <header className="border border-[#C5A03A]/40 bg-[#111] p-6 md:p-8">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center bg-[#C5A03A] text-black"><Armchair size={24} /></div>
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-[#C5A03A]">Configuración física</p>
            <h2 className="mt-2 text-3xl font-black uppercase tracking-tight md:text-4xl">Salas y asientos</h2>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-gray-300">Configura una distribución por sala. Todas sus funciones reutilizan los mismos asientos; no hace falta recrearlos al programar horarios.</p>
          </div>
        </div>
      </header>

      {error ? <div role="alert" className="border border-red-700 bg-red-950/40 p-4 font-bold text-red-200">{error}</div> : null}
      {message ? <div role="status" className="border border-emerald-700 bg-emerald-950/30 p-4 font-bold text-emerald-200">{message}</div> : null}

      <div className="grid gap-8 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
        <div className="space-y-6">
          <div className="border border-[#292929] bg-[#111] p-6">
            <label htmlFor="seat-layout-room" className="mb-2 block text-xs font-black uppercase tracking-[0.25em] text-[#C5A03A]">Selecciona una sala</label>
            <select id="seat-layout-room" className={inputClass} value={selectedRoomId} onChange={(event) => setSelectedRoomId(event.target.value)} disabled={loadingRooms || loadingLayout}>
              <option value="">{loadingRooms ? 'Cargando salas…' : 'Elige una sala'}</option>
              {rooms.map((room) => (
                <option key={room.idSala} value={room.idSala}>
                  {room.nombreCine ? `${room.nombreCine} · ` : ''}Sala {room.numeroSala} · {room.tipoSala || 'Sala'} · {Number(room.totalAsientos || 0)} asientos
                </option>
              ))}
            </select>
            {selectedRoom ? <p className="mt-3 text-xs font-bold uppercase tracking-wider text-gray-400">Sala #{selectedRoom.idSala} · {selectedRoom.tipoSala} · {selectedRoom.nombreCine}</p> : null}
          </div>

          <div className="border border-[#292929] bg-[#111] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-black uppercase tracking-wide">Filas y capacidad</h3>
                <p className="mt-1 text-xs text-gray-400">Cada fila se numera desde 1.</p>
              </div>
              <button type="button" onClick={addRow} disabled={!selectedRoomId || rows.length >= 50 || loadingLayout} className="flex items-center gap-2 bg-[#C5A03A] px-4 py-3 text-xs font-black uppercase tracking-wider text-black disabled:cursor-not-allowed disabled:opacity-40"><Plus size={16} /> Añadir fila</button>
            </div>

            {loadingLayout ? <p className="py-8 text-center font-bold text-gray-400">Cargando distribución…</p> : null}
            {!loadingLayout && !selectedRoomId ? <p className="py-8 text-center font-bold text-gray-500">Selecciona una sala para ver o configurar sus asientos.</p> : null}
            {!loadingLayout && selectedRoomId && rows.length === 0 ? <p className="py-8 text-center font-bold text-gray-400">Esta sala todavía no tiene filas. Añade la primera para crear su distribución.</p> : null}

            {rows.length > 0 ? <div className="mt-5 space-y-3">
              {rows.map((row, index) => {
                const existingRow = (selectedRoom && currentSeats.length)
                  ? currentSeats.filter((seat) => String(seat.fila).trim().toUpperCase() === String(row.fila).trim().toUpperCase())
                  : [];
                const protectedInRow = existingRow.filter((seat) => seat.protegido).length;
                return (
                  <div key={`${index}-${row.fila}`} className="grid grid-cols-[minmax(80px,0.65fr)_minmax(110px,1fr)_auto] items-end gap-3 border border-white/10 bg-black/40 p-3">
                    <label className="block">
                      <span className="mb-2 block text-[10px] font-black uppercase tracking-wider text-gray-400">Fila</span>
                      <input className={inputClass} aria-label={`Etiqueta de fila ${index + 1}`} maxLength={2} value={row.fila} onChange={(event) => updateRow(index, 'fila', event.target.value)} />
                    </label>
                    <label className="block">
                      <span className="mb-2 block text-[10px] font-black uppercase tracking-wider text-gray-400">Asientos</span>
                      <input className={inputClass} aria-label={`Cantidad de asientos en fila ${row.fila}`} type="number" min="1" max="60" value={row.cantidad} onChange={(event) => updateRow(index, 'cantidad', event.target.value === '' ? '' : Number(event.target.value))} />
                    </label>
                    <button type="button" aria-label={`Quitar fila ${row.fila}`} onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} className="grid h-12 w-12 place-items-center border border-red-700/50 text-red-300 hover:bg-red-950/50"><Trash2 size={17} /></button>
                    {protectedInRow > 0 ? <p className="col-span-3 text-[11px] font-bold text-amber-200">{protectedInRow} asiento(s) de esta fila están asociados a boletos o reservas y deben conservar su etiqueta y número.</p> : null}
                  </div>
                );
              })}
            </div> : null}

            <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-xs font-black uppercase tracking-wider">
              <span className="text-gray-400">Total de la distribución</span>
              <span className={totalAsientos > 1500 ? 'text-red-300' : 'text-[#C5A03A]'}>{totalAsientos} asientos · {rows.length} filas</span>
            </div>
            <button type="button" onClick={saveLayout} disabled={!selectedRoomId || !layoutIsValid || protectedSeatsRemoved > 0 || saving || loadingLayout} className="mt-5 flex w-full items-center justify-center gap-2 bg-[#C5A03A] px-5 py-4 text-xs font-black uppercase tracking-[0.2em] text-black disabled:cursor-not-allowed disabled:opacity-40">
              <Save size={17} /> {saving ? 'Guardando…' : 'Guardar distribución'}
            </button>
          </div>
        </div>

        <div className="space-y-6">
          <div className="border border-[#292929] bg-[#111] p-6 md:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.3em] text-[#C5A03A]">Vista previa</p>
                <h3 className="mt-2 text-2xl font-black uppercase">{selectedRoom ? `Sala ${selectedRoom.numeroSala} · ${selectedRoom.tipoSala}` : 'Mapa de sala'}</h3>
              </div>
              <span className="bg-white px-3 py-2 text-[10px] font-black uppercase tracking-widest text-black">Frente / pantalla</span>
            </div>
            <div className="mt-8 overflow-x-auto border-y border-white/10 py-8">
              <div className="mx-auto min-w-max space-y-4">
                {rows.map((row, index) => {
                  const count = Number(row.cantidad);
                  return (
                    <div key={`preview-${index}-${row.fila}`} className="flex items-center gap-4">
                      <span className="w-8 text-right text-xs font-black text-[#C5A03A]">{String(row.fila || '—').toUpperCase()}</span>
                      <div className="flex gap-2">
                        {Number.isInteger(count) && count > 0 && count <= 60
                          ? Array.from({ length: count }, (_, seatIndex) => <span key={seatIndex} title={`Fila ${row.fila}, asiento ${seatIndex + 1}`} className="grid h-7 w-7 place-items-center border border-[#C5A03A]/60 bg-[#C5A03A]/10 text-[9px] font-bold text-gray-200">{seatIndex + 1}</span>)
                          : <span className="text-xs text-red-300">Cantidad entre 1 y 60</span>}
                      </div>
                    </div>
                  );
                })}
                {!rows.length ? <p className="text-center text-sm font-bold text-gray-500">La vista previa aparecerá al añadir filas.</p> : null}
              </div>
            </div>
            <p className="mt-5 text-xs text-gray-400">Las filas y los números se aplican a todas las funciones futuras de esta sala.</p>
          </div>

          <div className="flex gap-3 border border-amber-600/40 bg-amber-950/20 p-5 text-sm leading-6 text-amber-100">
            <ShieldAlert size={21} className="mt-0.5 shrink-0 text-amber-300" />
            <p>Los asientos vinculados a boletos o reservas no se pueden quitar ni renumerar. El servidor valida esta regla al guardar, aunque alguien modifique la solicitud fuera de esta pantalla.</p>
          </div>

          {removedSeats.length > 0 ? (
            <div className={`border p-4 text-xs font-bold ${protectedSeatsRemoved ? 'border-red-700/50 bg-red-950/30 text-red-200' : 'border-amber-700/50 bg-amber-950/20 text-amber-100'}`}>
              {protectedSeatsRemoved
                ? `${protectedSeatsRemoved} de los ${removedSeats.length} asientos que cambiarían tienen referencias y deben mantenerse.`
                : `Al guardar, se quitarán ${removedSeats.length} asiento(s) sin boletos asociados.`}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
