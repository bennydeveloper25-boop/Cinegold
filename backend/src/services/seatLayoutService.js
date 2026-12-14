import { poolPromise, sql } from '../db/pool.js';
import { ApiError } from '../utils/ApiError.js';

function normalizeLayout(rows = []) {
  const normalizedRows = rows.map((row) => ({
    fila: String(row?.fila || '').trim().toUpperCase(),
    cantidad: Number(row?.cantidad),
  }));
  const labels = normalizedRows.map((row) => row.fila);
  if (normalizedRows.length < 1 || normalizedRows.length > 50) {
    throw new ApiError(400, 'La distribución debe tener entre 1 y 50 filas.');
  }
  if (new Set(labels).size !== labels.length) throw new ApiError(400, 'No repitas la etiqueta de una fila.');
  if (normalizedRows.some(({ fila, cantidad }) => !/^[A-Z0-9]{1,2}$/.test(fila) || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > 60)) {
    throw new ApiError(400, 'Cada fila debe tener una etiqueta de 1 o 2 caracteres y entre 1 y 60 asientos.');
  }
  const total = normalizedRows.reduce((sum, row) => sum + row.cantidad, 0);
  if (total > 1500) throw new ApiError(400, 'La sala no puede superar los 1500 asientos.');
  return normalizedRows.flatMap(({ fila, cantidad }) => Array.from({ length: cantidad }, (_, index) => ({ fila, numero: index + 1 })));
}

export const seatLayoutService = {
  async getRoomLayout(idSala) {
    const roomResult = await (await poolPromise).request()
      .input('IdSala', sql.Int, Number(idSala))
      .query(`
        SELECT s.IdSala AS idSala,s.NumeroSala AS numeroSala,s.TipoSala AS tipoSala,
          c.NombreCine AS nombreCine,COUNT(a.IdAsiento) AS totalAsientos
        FROM dbo.Salas s
        LEFT JOIN dbo.Cines c ON c.IdCine=s.IdCine
        LEFT JOIN dbo.Asientos a ON a.IdSala=s.IdSala
        WHERE s.IdSala=@IdSala
        GROUP BY s.IdSala,s.NumeroSala,s.TipoSala,c.NombreCine;
      `);
    const room = roomResult.recordset?.[0];
    if (!room) throw new ApiError(404, 'No se encontró la sala.');

    const seatsResult = await (await poolPromise).request()
      .input('IdSala', sql.Int, Number(idSala))
      .query(`
        SELECT LTRIM(RTRIM(a.Fila)) AS fila,a.Numero AS numero,
          CASE WHEN EXISTS(SELECT 1 FROM dbo.Boletos b WHERE b.IdAsiento=a.IdAsiento) THEN CAST(1 AS bit) ELSE CAST(0 AS bit) END AS protegido
        FROM dbo.Asientos a
        WHERE a.IdSala=@IdSala
        ORDER BY a.Fila,a.Numero;
      `);
    const seats = seatsResult.recordset || [];
    const groupedRows = new Map();
    for (const seat of seats) {
      const fila = String(seat.fila || '').trim();
      if (!groupedRows.has(fila)) groupedRows.set(fila, { fila, numeros: [], protegidos: 0 });
      const row = groupedRows.get(fila);
      row.numeros.push(Number(seat.numero));
      if (seat.protegido) row.protegidos += 1;
    }

    const filas = [...groupedRows.values()].map((row) => ({
      fila: row.fila,
      cantidad: Math.max(...row.numeros),
      asientosProtegidos: row.protegidos,
      numerosActuales: row.numeros,
    }));
    return {
      sala: room,
      filas,
      asientos: seats.map((seat) => ({ fila: String(seat.fila).trim(), numero: Number(seat.numero), protegido: Boolean(seat.protegido) })),
    };
  },

  async saveRoomLayout(idSala, rows) {
    const desiredSeats = normalizeLayout(rows);
    const desiredJson = JSON.stringify(desiredSeats);
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const request = new sql.Request(transaction);
      request.input('IdSala', sql.Int, Number(idSala));
      request.input('LayoutJson', sql.NVarChar(sql.MAX), desiredJson);
      const result = await request.query(`
        IF NOT EXISTS(SELECT 1 FROM dbo.Salas WITH (UPDLOCK,HOLDLOCK) WHERE IdSala=@IdSala)
          THROW 51221, 'No se encontró la sala.', 1;

        DECLARE @Deseados TABLE(Fila char(2) NOT NULL,Numero int NOT NULL,PRIMARY KEY(Fila,Numero));
        INSERT INTO @Deseados(Fila,Numero)
        SELECT UPPER(LTRIM(RTRIM(Fila))),Numero
        FROM OPENJSON(@LayoutJson) WITH (Fila varchar(2) '$.fila',Numero int '$.numero');

        IF EXISTS(
          SELECT 1
          FROM dbo.Asientos a WITH (UPDLOCK,HOLDLOCK)
          INNER JOIN dbo.Boletos b WITH (UPDLOCK,HOLDLOCK) ON b.IdAsiento=a.IdAsiento
          WHERE a.IdSala=@IdSala
            AND NOT EXISTS(SELECT 1 FROM @Deseados d WHERE d.Fila=a.Fila AND d.Numero=a.Numero)
        )
          THROW 51220, 'No puedes quitar asientos vinculados a boletos o reservas. Conserva su fila y número.', 1;

        DECLARE @Eliminados int=0,@Insertados int=0;
        DELETE a
        FROM dbo.Asientos a
        WHERE a.IdSala=@IdSala
          AND NOT EXISTS(SELECT 1 FROM @Deseados d WHERE d.Fila=a.Fila AND d.Numero=a.Numero);
        SET @Eliminados=@@ROWCOUNT;

        INSERT INTO dbo.Asientos(IdSala,Fila,Numero)
        SELECT @IdSala,d.Fila,d.Numero
        FROM @Deseados d
        WHERE NOT EXISTS(SELECT 1 FROM dbo.Asientos a WITH (UPDLOCK,HOLDLOCK)
          WHERE a.IdSala=@IdSala AND a.Fila=d.Fila AND a.Numero=d.Numero);
        SET @Insertados=@@ROWCOUNT;

        SELECT @Insertados AS insertados,@Eliminados AS eliminados,
          (SELECT COUNT(*) FROM dbo.Asientos WHERE IdSala=@IdSala) AS totalAsientos;
      `);
      await transaction.commit();
      return result.recordset?.[0] || { insertados: 0, eliminados: 0, totalAsientos: desiredSeats.length };
    } catch (error) {
      try { await transaction.rollback(); } catch { /* preserve the original error */ }
      if (error.number === 51220) throw new ApiError(409, error.message);
      if (error.number === 51221) throw new ApiError(404, error.message);
      if (error.number === 2627 || error.number === 2601) throw new ApiError(409, 'La distribución contiene un asiento duplicado.');
      throw error;
    }
  },
};
