import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { fetchSeatsByFunction } from '../services/catalogService.js';
import { moviePoster, movieTitle } from '../utils/catalogMappers.js';
import { getOrderDraft, mergeOrderDraft } from '../utils/orderDraft.js';

const Seat = ({ isSelected, state, onClick, label }) => {
  const baseClass = 'w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center text-[10px] font-black transition-all duration-300 border-none';
  let stateClass = '';
  if (state === 'ocupado') {
    stateClass = 'bg-[#991B1B] text-[#550000] cursor-not-allowed';
  } else if (state === 'reservado') {
    stateClass = 'bg-amber-700 text-amber-100 cursor-not-allowed';
  } else if (isSelected) {
    stateClass = 'bg-[#C5A03A] text-black hover:bg-[#D4AF37]';
  } else {
    stateClass = 'bg-[#1A1A1A] text-white hover:bg-[#333333] cursor-pointer';
  }

  return (
    <button onClick={onClick} disabled={state !== 'disponible'} className={`${baseClass} ${stateClass}`}>
      {label}
    </button>
  );
};

const Legend = () => (
  <div className="flex justify-center gap-8 border-y border-[#222] py-6 w-full">
    <div className="flex items-center gap-3"><div className="w-5 h-5 bg-[#1A1A1A]"></div><span className="text-[10px] uppercase font-bold text-white tracking-widest">Disponible</span></div>
    <div className="flex items-center gap-3"><div className="w-5 h-5 bg-[#C5A03A]"></div><span className="text-[10px] uppercase font-bold text-white tracking-widest">Seleccionado</span></div>
    <div className="flex items-center gap-3"><div className="w-5 h-5 bg-amber-700"></div><span className="text-[10px] uppercase font-bold text-white tracking-widest">Reservado</span></div>
    <div className="flex items-center gap-3"><div className="w-5 h-5 bg-[#991B1B]"></div><span className="text-[10px] uppercase font-bold text-white tracking-widest">Ocupado</span></div>
  </div>
);

const ScreenDisplay = () => (
  <div className="mx-auto mb-12 w-full max-w-2xl bg-[#151515] p-2 text-center border-t-2 border-[#C5A03A]">
    <p className="text-[9px] text-[#C5A03A] uppercase font-black tracking-[0.5em]">Pantalla</p>
  </div>
);

const BookingFooter = ({ selected, onProceed, totalLabel }) => (
  <div className="flex justify-between items-center bg-[#0A0A0A] p-6 border-t border-[#222]">
    <div className="flex flex-col gap-1">
      <span className="text-[9px] text-gray-500 uppercase tracking-widest font-bold">Butacas seleccionadas</span>
      <span className="text-sm font-black text-white tracking-wider">{selected.length > 0 ? selected.join(', ') : 'Ninguna seleccionada'}</span>
      <span className="text-xs font-bold text-[#C5A03A] uppercase tracking-widest mt-1">{totalLabel}</span>
    </div>

    <button
      disabled={selected.length === 0}
      onClick={onProceed}
      className={`px-10 py-4 text-[10px] font-black uppercase tracking-widest transition-all duration-300 ${selected.length > 0 ? 'bg-[#C5A03A] text-black hover:bg-[#D4AF37] hover:scale-[1.01]' : 'bg-[#1A1A1A] text-[#444] cursor-not-allowed'}`}
    >
      Proceder al Pago
    </button>
  </div>
);

export default function AsientosPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [selected, setSelected] = useState(() => getOrderDraft().seats || []);
  const [seats, setSeats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [availabilityNotice, setAvailabilityNotice] = useState('');
  const selectedRef = useRef(getOrderDraft().seats || []);

  const draft = getOrderDraft();
  const movie = location.state?.movie || draft.movie || null;
  const selectedFunction = location.state?.function || draft.function || null;
  const selectedFunctionId = selectedFunction?.idFuncion || selectedFunction?.IdFuncion || null;

  useEffect(() => {
    let active = true;
    let loadingRequest = false;

    async function load(showLoading = false) {
      if (!selectedFunctionId) {
        setLoadError('No encontramos la función elegida. Vuelve a la cartelera y selecciona un horario.');
        setLoading(false);
        return;
      }
      if (loadingRequest) return;
      loadingRequest = true;
      if (showLoading) setLoading(true);
      try {
        const seatData = await fetchSeatsByFunction(selectedFunctionId);
        if (active) {
          setSeats(seatData);
          setLoadError('');
          const availableIds = new Set(seatData.filter((seat) => seat.estado === 'disponible').map((seat) => seat.idAsiento));
          const next = selectedRef.current.filter((seat) => availableIds.has(seat.idAsiento));
          if (next.length !== selectedRef.current.length) setAvailabilityNotice('Un asiento seleccionado dejó de estar disponible y se retiró de tu selección.');
          selectedRef.current = next;
          setSelected(next);
          mergeOrderDraft({ seats: next });
        }
      } catch (error) {
        if (active) setLoadError(error.message || 'No se pudieron cargar los asientos.');
      } finally {
        loadingRequest = false;
        if (active && showLoading) setLoading(false);
      }
    }

    load(true);
    const refreshTimer = selectedFunctionId ? window.setInterval(() => load(), 10000) : null;
    return () => {
      active = false;
      if (refreshTimer) window.clearInterval(refreshTimer);
    };
  }, [selectedFunctionId]);

  const structure = useMemo(() => {
    const rows = {};
    for (const seat of seats) {
      const fila = String(seat.fila || 'A').trim() || 'A';
      if (!rows[fila]) rows[fila] = [];
      rows[fila].push(seat);
    }
    return rows;
  }, [seats]);

  const toggleAsiento = (seat) => {
    if (seat.estado !== 'disponible') return;
    const exists = selected.some((item) => item.idAsiento === seat.idAsiento);
    const next = exists
      ? selected.filter((item) => item.idAsiento !== seat.idAsiento)
      : [...selected, seat];
    selectedRef.current = next;
    setSelected(next);
    mergeOrderDraft({ seats: next });
  };

  const handleProceed = () => {
    if (!selectedFunctionId || selected.length === 0) return;
    mergeOrderDraft({
      movie: movie ? {
        id: movie.idPelicula,
        title: movieTitle(movie),
        poster: moviePoster(movie),
      } : null,
      function: selectedFunction,
      seats: selected,
    });
    navigate('/pago', { state: { movie, function: selectedFunction, seats: selected } });
  };

  const totalLabel = selectedFunction
    ? `Total: C$ ${(Number(selectedFunction.precioBoleto || 0) * selected.length).toFixed(2)}`
    : 'Selecciona una función';

  return (
    <div className="min-h-screen bg-black py-10 px-4 font-sans text-white">
      <div className="max-w-5xl mx-auto border border-[#222] bg-[#050505]">
        <div className="p-8 border-b border-[#222]">
          <h1 className="text-2xl font-black uppercase tracking-tighter">Selección de Asientos</h1>
          <p className="text-[10px] text-[#C5A03A] uppercase font-bold tracking-widest mt-1">
            {movie ? `${selectedFunction?.tipoSala || 'Sala'} • ${movieTitle(movie)}` : 'CineGold'}
          </p>
        </div>

        <div className="p-4 sm:p-8 md:p-10">
          {loading ? <p className="py-8 text-center font-bold text-gray-400">Cargando asientos...</p> : null}
          {!loading && loadError ? (
            <div className="py-8 text-center">
              <p className="font-bold text-red-300">{loadError}</p>
              <button onClick={() => navigate('/cartelera')} className="mt-6 bg-[#C5A03A] px-6 py-3 font-black uppercase text-black">Volver a cartelera</button>
            </div>
          ) : null}
          {!loading && !loadError && seats.length === 0 ? (
            <p className="py-8 text-center font-bold text-gray-400">Esta función no tiene asientos disponibles.</p>
          ) : null}
          {!loading && !loadError && seats.length > 0 ? <ScreenDisplay /> : null}
          {!loading && !loadError && seats.length > 0 ? <p className="mb-5 text-center text-[10px] font-bold uppercase tracking-widest text-gray-500">Disponibilidad actualizada cada 10 segundos.</p> : null}
          {availabilityNotice ? <p role="status" className="mb-5 text-center text-sm font-bold text-[#D4AF37]">{availabilityNotice}</p> : null}

          <div className="mb-12 w-full overflow-x-auto">
            <div className="mx-auto flex w-fit min-w-max flex-col items-center gap-3 px-2">
              {Object.keys(structure).sort().map((fila) => (
                <div key={fila} className="grid grid-cols-[1rem_auto_1rem] items-center gap-3 sm:gap-5">
                  <span className="text-center text-[10px] text-[#777] font-black">{fila}</span>
                  <div className="flex gap-2">
                    {structure[fila].map((seat, index) => (
                      <React.Fragment key={seat.idAsiento}>
                        {index === 3 ? <span className="w-3 shrink-0" aria-hidden="true" /> : null}
                        <Seat
                          label={seat.numero}
                          isSelected={selected.some((item) => item.idAsiento === seat.idAsiento)}
                          state={seat.estado}
                          onClick={() => toggleAsiento(seat)}
                        />
                      </React.Fragment>
                    ))}
                  </div>
                  <span className="text-center text-[10px] text-[#777] font-black">{fila}</span>
                </div>
              ))}
            </div>
          </div>

          {!loading && !loadError && seats.length > 0 ? <Legend /> : null}
        </div>

        <BookingFooter selected={selected.map((seat) => `${seat.fila}${seat.numero}`)} onProceed={handleProceed} totalLabel={totalLabel} />
      </div>
    </div>
  );
}
