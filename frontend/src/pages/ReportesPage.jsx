import React, { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { fetchReport } from '../services/featureService.js';
import { formatCurrency } from '../utils/formatters.js';

const today = new Date();
const isoDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export default function ReportesPage() {
  const [desde, setDesde] = useState(isoDate(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [hasta, setHasta] = useState(isoDate(today));
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const rows = useMemo(() => report?.ocupacion || [], [report]);

  const generate = async (event) => {
    event?.preventDefault(); setLoading(true); setError('');
    try { setReport(await fetchReport(desde, hasta)); }
    catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  };

  const exportExcel = () => {
    if (!report) return;
    const summary = [
      ['Informe de ventas y ocupación Cinegold'], ['Desde', desde], ['Hasta', hasta],
      ['Ventas', report.resumen?.ventas || 0], ['Total recaudado', Number(report.resumen?.totalVentas || 0)],
      ['Película más vendida', report.peliculaMasVendida?.pelicula || 'Sin datos'],
      ['Boletos vendidos', report.peliculaMasVendida?.boletosVendidos || 0], [],
    ];
    const occupancy = [['Sala', 'Capacidad', 'Ocupados', 'Ocupación %'], ...rows.map((row) => [row.sala, row.capacidad, row.ocupados, Number(row.porcentajeOcupacion || 0)])];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(summary), 'Resumen');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(occupancy), 'Ocupacion');
    XLSX.writeFile(workbook, `Cinegold_reporte_${desde}_${hasta}.xlsx`);
  };

  const exportPdf = () => {
    if (!report) return;
    const pdf = new jsPDF();
    pdf.setFontSize(18); pdf.text('CINEGOLD · INFORME DE VENTAS', 14, 18);
    pdf.setFontSize(10); pdf.text(`Periodo: ${desde} a ${hasta}`, 14, 27);
    autoTable(pdf, { startY: 34, head: [['Indicador', 'Resultado']], body: [
      ['Ventas', String(report.resumen?.ventas || 0)],
      ['Total recaudado', formatCurrency(report.resumen?.totalVentas || 0)],
      ['Película más vendida', report.peliculaMasVendida?.pelicula || 'Sin datos'],
      ['Boletos vendidos', String(report.peliculaMasVendida?.boletosVendidos || 0)],
    ], theme: 'grid', headStyles: { fillColor: [197, 160, 58], textColor: [0, 0, 0] } });
    autoTable(pdf, { startY: pdf.lastAutoTable.finalY + 8, head: [['Sala', 'Capacidad', 'Ocupados', 'Ocupación %']], body: rows.map((row) => [row.sala, row.capacidad, row.ocupados, `${Number(row.porcentajeOcupacion || 0).toFixed(2)}%`]), theme: 'grid', headStyles: { fillColor: [197, 160, 58], textColor: [0, 0, 0] } });
    pdf.save(`Cinegold_reporte_${desde}_${hasta}.pdf`);
  };

  return (
    <main className="min-h-screen bg-[#050505] px-6 py-20 text-white md:px-12">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs font-black uppercase tracking-[0.35em] text-[#C5A03A]">Administración</p>
        <h1 className="mt-3 text-5xl font-black uppercase tracking-tighter">Ventas y ocupación</h1>
        <form onSubmit={generate} className="mt-10 flex flex-wrap items-end gap-4 border border-[#292929] bg-[#111] p-6">
          <label className="text-xs font-black uppercase tracking-widest text-gray-400">Desde<input className="mt-2 block border border-[#333] bg-black px-4 py-3 text-white" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} required /></label>
          <label className="text-xs font-black uppercase tracking-widest text-gray-400">Hasta<input className="mt-2 block border border-[#333] bg-black px-4 py-3 text-white" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} required /></label>
          <button disabled={loading} className="bg-[#C5A03A] px-6 py-3 text-xs font-black uppercase tracking-widest text-black">{loading ? 'Generando…' : 'Generar reporte'}</button>
          {report ? <><button type="button" onClick={exportPdf} className="border border-white px-6 py-3 text-xs font-black uppercase tracking-widest">Exportar PDF</button><button type="button" onClick={exportExcel} className="border border-[#C5A03A] px-6 py-3 text-xs font-black uppercase tracking-widest text-[#C5A03A]">Exportar Excel</button></> : null}
        </form>
        {error ? <p role="alert" className="mt-5 text-sm text-red-300">{error}</p> : null}
        {report ? <>
          <section className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="bg-[#C5A03A] p-6 text-black"><p className="text-xs font-black uppercase tracking-widest">Ventas</p><p className="mt-2 text-4xl font-black">{report.resumen?.ventas || 0}</p></div>
            <div className="border border-[#292929] bg-[#111] p-6"><p className="text-xs font-black uppercase tracking-widest text-gray-400">Total recaudado</p><p className="mt-2 text-3xl font-black">{formatCurrency(report.resumen?.totalVentas || 0)}</p></div>
            <div className="border border-[#292929] bg-[#111] p-6"><p className="text-xs font-black uppercase tracking-widest text-gray-400">Película más vendida</p><p className="mt-2 text-xl font-black uppercase">{report.peliculaMasVendida?.pelicula || 'Sin datos'}</p></div>
          </section>
          <div className="mt-8 overflow-x-auto border border-[#292929]">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm"><thead className="bg-[#C5A03A] text-black"><tr><th className="p-4">Sala</th><th className="p-4">Capacidad</th><th className="p-4">Ocupados</th><th className="p-4">Ocupación</th></tr></thead><tbody>{rows.map((row) => <tr key={row.sala} className="border-t border-[#292929] bg-[#111]"><td className="p-4">{row.sala}</td><td className="p-4">{row.capacidad}</td><td className="p-4">{row.ocupados}</td><td className="p-4">{Number(row.porcentajeOcupacion || 0).toFixed(2)}%</td></tr>)}</tbody></table>
          </div>
        </> : null}
      </div>
    </main>
  );
}
