import React, { useEffect, useMemo, useState } from 'react';
import { adminService } from '../services/adminService.js';
import { fetchComboComponents, fetchInventoryMovements, fetchStockThreshold, saveComboComponents, saveStockThreshold } from '../services/featureService.js';

const field = 'border border-[#333] bg-[#050505] px-4 py-3 text-sm text-white outline-none focus:border-[#C5A03A]';

export default function OperacionesPage() {
  const [threshold, setThreshold] = useState('10');
  const [products, setProducts] = useState([]);
  const [combos, setCombos] = useState([]);
  const [comboId, setComboId] = useState('');
  const [components, setComponents] = useState([]);
  const [movements, setMovements] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const [thresholdValue, movementRows, comboResponse, productResponse] = await Promise.all([
      fetchStockThreshold(), fetchInventoryMovements(), adminService.fetchCombos(), adminService.fetchProducts(),
    ]);
    setThreshold(String(thresholdValue));
    setMovements(movementRows);
    setCombos(comboResponse?.data || []);
    setProducts(productResponse?.data || []);
    setComboId((current) => current || String(comboResponse?.data?.[0]?.idCombo || ''));
  };
  useEffect(() => { load().catch((requestError) => setError(requestError.message)).finally(() => setLoading(false)); }, []);
  useEffect(() => {
    if (!comboId) return;
    fetchComboComponents(comboId).then(setComponents).catch((requestError) => setError(requestError.message));
  }, [comboId]);

  const selectedCount = useMemo(() => components.filter((item) => Number(item.cantidad) > 0).length, [components]);
  const changeComponent = (idProducto, cantidad) => setComponents((current) => current.map((item) => item.idProducto === idProducto ? { ...item, cantidad: Math.max(0, Number(cantidad) || 0) } : item));
  const saveThreshold = async (event) => {
    event.preventDefault(); setError(''); setMessage('');
    try { await saveStockThreshold(Number(threshold)); setMessage('Umbral de alertas guardado.'); await load(); }
    catch (requestError) { setError(requestError.message); }
  };
  const saveRecipe = async () => {
    setError(''); setMessage('');
    try { await saveComboComponents(comboId, components.filter((item) => Number(item.cantidad) > 0).map((item) => ({ idProducto: item.idProducto, cantidad: Number(item.cantidad) }))); setMessage('Componentes del combo guardados.'); await load(); }
    catch (requestError) { setError(requestError.message); }
  };

  return (
    <main className="min-h-screen bg-[#050505] px-6 py-20 text-white md:px-12">
      <div className="mx-auto max-w-7xl">
        <p className="text-xs font-black uppercase tracking-[0.35em] text-[#C5A03A]">Administración</p>
        <h1 className="mt-3 text-5xl font-black uppercase tracking-tighter">Inventario y combos</h1>
        <p className="mt-4 max-w-3xl text-sm text-gray-400">Configura el nivel que activa alertas de stock, los productos que componen cada combo y consulta el historial de movimientos.</p>
        {loading ? <p className="mt-8 text-gray-400">Cargando configuración…</p> : null}
        <div className="mt-9 grid gap-6 lg:grid-cols-2">
          <form onSubmit={saveThreshold} className="border border-[#292929] bg-[#111] p-6 md:p-8">
            <h2 className="text-xl font-black uppercase tracking-widest text-[#C5A03A]">Alerta de existencias</h2>
            <p className="mt-2 text-sm text-gray-400">Se avisa al administrador cuando una venta reduce el producto al umbral o menos.</p>
            <div className="mt-6 flex flex-wrap items-end gap-3"><label className="text-xs font-black uppercase tracking-widest text-gray-400">Unidades<input className={`${field} mt-2 block w-40`} type="number" min="0" max="100000" step="1" required value={threshold} onChange={(event) => setThreshold(event.target.value)} /></label><button className="bg-[#C5A03A] px-6 py-3 text-xs font-black uppercase tracking-widest text-black">Guardar umbral</button></div>
          </form>
          <section className="border border-[#292929] bg-[#111] p-6 md:p-8">
            <h2 className="text-xl font-black uppercase tracking-widest text-[#C5A03A]">Componentes de combo</h2>
            <div className="mt-5 flex flex-wrap items-end gap-3"><label className="text-xs font-black uppercase tracking-widest text-gray-400">Combo<select className={`${field} mt-2 block min-w-64`} value={comboId} onChange={(event) => setComboId(event.target.value)}><option value="">Seleccionar combo</option>{combos.map((item) => <option key={item.idCombo} value={item.idCombo}>{item.nombreCombo || item.nombre}</option>)}</select></label><button type="button" disabled={!comboId} onClick={saveRecipe} className="bg-[#C5A03A] px-6 py-3 text-xs font-black uppercase tracking-widest text-black disabled:opacity-40">Guardar receta</button></div>
            <p className="mt-3 text-xs text-gray-500">Cantidad cero excluye el producto del combo. {selectedCount} producto(s) seleccionados.</p>
            <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">{components.map((item) => <label key={item.idProducto} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 border border-[#292929] bg-black p-3 text-sm"><span>{item.nombre}<small className="ml-2 text-gray-500">Stock: {item.stock}</small></span><span className="text-xs uppercase text-gray-500">Unid.</span><input aria-label={`Cantidad de ${item.nombre} en el combo`} className={`${field} w-24 text-center`} type="number" min="0" max="1000" value={item.cantidad || 0} onChange={(event) => changeComponent(item.idProducto, event.target.value)} /></label>)}</div>
            {!components.length ? <p className="mt-5 text-sm text-gray-500">Selecciona un combo para definir su contenido.</p> : null}
          </section>
        </div>
        {error ? <p role="alert" className="mt-5 border border-red-500/50 bg-red-950/30 p-4 text-sm text-red-200">{error}</p> : null}
        {message ? <p role="status" className="mt-5 border border-emerald-500/40 bg-emerald-950/20 p-4 text-sm text-emerald-200">{message}</p> : null}
        <section className="mt-8 overflow-x-auto border border-[#292929]">
          <div className="flex items-end justify-between gap-4 bg-[#111] p-5"><div><p className="text-xs font-black uppercase tracking-[0.3em] text-[#C5A03A]">Auditoría de stock</p><h2 className="mt-1 text-2xl font-black uppercase">Movimientos recientes</h2></div><span className="text-xs text-gray-400">Últimos 100 movimientos · {products.length} producto(s) configurados</span></div>
          <table className="w-full min-w-[820px] border-collapse text-left text-sm"><thead className="bg-[#C5A03A] text-black"><tr>{['Fecha','Producto','Tipo','Cantidad','Stock anterior','Stock nuevo','Usuario','Factura'].map((label) => <th key={label} className="p-4">{label}</th>)}</tr></thead><tbody>{movements.map((row) => <tr key={row.id} className="border-t border-[#292929] bg-[#111]"><td className="p-4">{row.fecha ? new Date(row.fecha).toLocaleString('es-NI') : '—'}</td><td className="p-4 font-bold">{row.producto}</td><td className="p-4 uppercase text-[#C5A03A]">{row.tipo}</td><td className="p-4">{row.cantidad}</td><td className="p-4">{row.stockAnterior}</td><td className="p-4">{row.stockNuevo}</td><td className="p-4">{row.usuario || 'Sistema'}</td><td className="p-4">{row.idFactura || '—'}</td></tr>)}</tbody></table>
          {!movements.length ? <p className="p-6 text-sm text-gray-500">Aún no hay movimientos registrados.</p> : null}
        </section>
      </div>
    </main>
  );
}
