import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchShowtimes, fetchUpcomingMovies } from '../services/catalogService.js';
import { movieId, moviePoster, movieTitle } from '../utils/catalogMappers.js';
import { formatCurrency } from '../utils/formatters.js';

const FlatBlockButton = ({ rightContent, onClick, fullWidth, disabled }) => (
  <button disabled={disabled} onClick={onClick} className={`flex h-12 transition-all duration-300 ease-out shrink-0 ${fullWidth ? 'w-full' : ''} ${disabled ? 'bg-[#252525] text-gray-500 cursor-not-allowed' : 'cursor-pointer bg-[#C5A03A] hover:bg-[#b08d2f] active:scale-95'}`}>
    <div className={`px-4 h-full flex items-center justify-center font-black text-xs md:text-sm uppercase tracking-widest flex-1 ${disabled ? 'text-gray-400' : 'text-black'}`}>{rightContent}</div>
  </button>
);

export default function PreventaPage() {
  const navigate = useNavigate();
  const [preventas, setPreventas] = useState([]);
  const [funciones, setFunciones] = useState([]);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [movies, showtimes] = await Promise.all([fetchUpcomingMovies(), fetchShowtimes()]);
        if (active) {
          setPreventas(movies);
          setFunciones(showtimes);
        }
      } catch (error) {
        if (active) setLoadError(error.message || 'No se pudieron cargar las preventas.');
      }
    }
    load();
    return () => { active = false; };
  }, []);

  return (
    <div className="min-h-screen bg-black text-white py-10 px-4 font-sans">
      <div className="max-w-7xl mx-auto">
        <div className="bg-[#0a0a0a] p-6 mb-8">
          <h1 className="text-4xl font-black uppercase m-0 text-white">Preventas</h1>
          <p className="text-[#C5A03A] mt-1 uppercase text-sm font-black tracking-widest">Acceso Anticipado</p>
        </div>

        {loadError ? <div className="mb-8 border border-red-800 bg-red-950/50 p-5 font-bold text-red-200">{loadError}</div> : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {preventas.map((p) => {
            const movieShowtimes = funciones.filter((showtime) => Number(showtime.idPelicula) === Number(movieId(p)));
            const startingPrice = movieShowtimes.length
              ? Math.min(...movieShowtimes.map((showtime) => Number(showtime.precioBoleto || 0)))
              : null;
            return (
            <div key={movieId(p)} className="bg-[#111111] flex flex-col transition-all duration-500 hover:-translate-y-2 group">
              <div className="relative overflow-hidden w-full h-80 bg-black shrink-0">
                <img src={moviePoster(p)} alt={movieTitle(p)} className="w-full h-full object-cover grayscale-[15%] contrast-110 transition-all duration-700 group-hover:scale-105 group-hover:grayscale-0" />
                <div className="absolute top-0 right-0 bg-[#C5A03A] text-black font-black text-[10px] uppercase px-3 py-1">
                  Exclusivo
                </div>
              </div>

              <div className="p-6 flex flex-col flex-1 justify-between gap-6">
                <div>
                  <h3 className="font-black text-xl uppercase text-white truncate">{movieTitle(p)}</h3>
                  <p className="text-xs text-[#C5A03A] font-bold uppercase mt-2 tracking-wider">
                    {movieShowtimes.length ? `${movieShowtimes.length} funciones disponibles` : 'Horarios próximamente'}
                  </p>
                  {startingPrice !== null ? <p className="text-white font-black text-sm mt-3">Desde {formatCurrency(startingPrice)}</p> : null}
                </div>

                <FlatBlockButton
                  fullWidth
                  disabled={movieShowtimes.length === 0}
                  rightContent={movieShowtimes.length ? 'Ver funciones' : 'Sin horarios'}
                  onClick={() => navigate(`/funciones/${movieId(p)}`)}
                />
              </div>
            </div>
            );
          })}
          {!loadError && preventas.length === 0 ? (
            <p className="col-span-full bg-[#111] p-8 text-center font-bold text-gray-400">No hay películas en preventa en este momento.</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
