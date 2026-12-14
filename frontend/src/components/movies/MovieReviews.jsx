import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { fetchReviews, submitReview } from '../../services/featureService.js';

export default function MovieReviews({ movieId }) {
  const { user } = useAuth();
  const [data, setData] = useState({ promedio: 0, cantidad: 0, comentarios: [] });
  const [calificacion, setCalificacion] = useState('5');
  const [comentario, setComentario] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const reload = () => fetchReviews(movieId).then(setData).catch((requestError) => setError(requestError.message));
  useEffect(() => { reload(); }, [movieId]);

  async function handleSubmit(event) {
    event.preventDefault(); setError(''); setMessage(''); setLoading(true);
    try {
      const next = await submitReview(movieId, { calificacion: Number(calificacion), comentario });
      setData(next); setComentario(''); setMessage('Tu reseña quedó publicada.');
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }

  return (
    <section className="mt-12 border border-[#292929] bg-[#111] p-6 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-black uppercase tracking-[0.3em] text-[#C5A03A]">Comunidad</p><h2 className="mt-2 text-3xl font-black uppercase">Reseñas y calificaciones</h2></div><p className="text-sm font-bold text-gray-300">★ {Number(data.promedio || 0).toFixed(1)} / 5 · {data.cantidad} opinión(es)</p></div>
      {user?.roles?.includes('Cliente') ? <form onSubmit={handleSubmit} className="mt-6 grid gap-3 md:grid-cols-[180px_1fr_auto]">
        <select className="border border-[#333] bg-black px-4 py-3 text-white" value={calificacion} onChange={(event) => setCalificacion(event.target.value)}>{[5,4,3,2,1].map((value) => <option key={value} value={value}>{value} estrella(s)</option>)}</select>
        <textarea className="min-h-12 border border-[#333] bg-black px-4 py-3 text-white" maxLength={2000} placeholder="Comparte tu experiencia" value={comentario} onChange={(event) => setComentario(event.target.value)} required />
        <button disabled={loading} className="bg-[#C5A03A] px-5 py-3 text-xs font-black uppercase tracking-widest text-black">{loading ? 'Publicando…' : 'Publicar'}</button>
      </form> : <p className="mt-5 text-sm text-gray-400">Inicia sesión como cliente para opinar. Solo se aceptan reseñas de boletos pagados para funciones ya finalizadas.</p>}
      {error ? <p role="alert" className="mt-4 text-sm text-red-300">{error}</p> : null}{message ? <p role="status" className="mt-4 text-sm text-emerald-300">{message}</p> : null}
      <div className="mt-8 space-y-4">{data.comentarios.map((review) => <article key={review.id} className="border-t border-[#292929] pt-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-black uppercase">{review.autor}</h3><span className="text-sm text-[#C5A03A]">{'★'.repeat(Number(review.calificacion))}{'☆'.repeat(5 - Number(review.calificacion))}</span></div><p className="mt-2 text-sm leading-relaxed text-gray-300">{review.comentario}</p><p className="mt-2 text-[10px] uppercase tracking-widest text-gray-500">{review.fecha ? new Date(review.fecha).toLocaleDateString('es-NI') : ''}</p></article>)}</div>
    </section>
  );
}
