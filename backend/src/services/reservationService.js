import { queryDatabase } from '../db/request.js';
import { mapDatabaseError } from '../utils/dbErrors.js';

export const reservationService = {
  async history(auth) {
    try {
      const result = await queryDatabase(
        `
          SELECT TOP 50
            f.IdFactura AS idFactura,
            f.CodigoReservaWeb AS codigoReservaWeb,
            f.FechaEmision AS fechaEmision,
            f.Total AS total,
            showtime.pelicula,
            showtime.fechaFuncion,
            showtime.horaFuncion,
            showtime.sala,
            showtime.tipoSala
          FROM Factura f
          OUTER APPLY (
            SELECT TOP (1)
              p.Titulo AS pelicula,
              fn.Fecha AS fechaFuncion,
              fn.Hora AS horaFuncion,
              s.NumeroSala AS sala,
              s.TipoSala AS tipoSala
            FROM Boletos b
            INNER JOIN Funciones fn ON fn.IdFuncion = b.IdFuncion
            INNER JOIN Peliculas p ON p.IdPelicula = fn.IdPelicula
            INNER JOIN Salas s ON s.IdSala = fn.IdSala
            WHERE b.IdFactura = f.IdFactura
            ORDER BY b.IdBoleto ASC
          ) showtime
          WHERE (@TipoCuenta = 'Cliente' AND f.IdCliente = @Id)
             OR (@TipoCuenta <> 'Cliente' AND f.IdUsuario = @Id)
          ORDER BY f.FechaEmision DESC
        `,
        {
          TipoCuenta: { type: 'varchar', length: 20, value: auth.tipoCuenta || '' },
          Id: { type: 'int', value: auth.id },
        },
      );
      return result.recordset || [];
    } catch (error) {
      throw mapDatabaseError(error);
    }
  },
};
