import { sql } from '../db/pool.js';

export async function applyBestPromotion(transaction, tipoObjetivo, idReferencia, basePrice) {
  const request = new sql.Request(transaction);
  request.input('TipoObjetivo', sql.VarChar(20), tipoObjetivo);
  request.input('IdReferencia', sql.Int, Number(idReferencia));
  const result = await request.query(`
    SELECT TOP 1 p.IdPromocion AS idPromocion,p.NombrePromocion AS nombre,p.PorcentajeDescuento AS porcentaje
    FROM dbo.Promocion p
    WHERE GETDATE() BETWEEN p.FechaInicio AND p.FechaFin
      AND (NOT EXISTS(SELECT 1 FROM dbo.PromocionDetalle allTargets WHERE allTargets.IdPromocion=p.IdPromocion)
        OR EXISTS(SELECT 1 FROM dbo.PromocionDetalle target WHERE target.IdPromocion=p.IdPromocion
          AND target.TipoObjetivo=@TipoObjetivo AND target.IdReferencia=@IdReferencia))
    ORDER BY p.PorcentajeDescuento DESC,p.IdPromocion ASC
  `);
  const promotion = result.recordset?.[0];
  const original = Math.round(Number(basePrice || 0) * 100) / 100;
  if (!promotion) return { precioUnitario: original, idPromocion: null, nombrePromocion: null, descuento: 0 };
  const percent = Math.max(0, Math.min(100, Number(promotion.porcentaje || 0)));
  return {
    precioUnitario: Math.round(original * (1 - percent / 100) * 100) / 100,
    idPromocion: Number(promotion.idPromocion),
    nombrePromocion: promotion.nombre,
    descuento: percent,
  };
}
