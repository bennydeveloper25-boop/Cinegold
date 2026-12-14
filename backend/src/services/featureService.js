import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { poolPromise, sql } from '../db/pool.js';
import { queryDatabase } from '../db/request.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { getTicketPrice } from '../utils/ticketPricing.js';
import { sendSmtpMail } from './mailerService.js';
import { applyBestPromotion } from './promotionPricing.js';
import { expireReservations } from './reservationExpiryService.js';
import { notifyAdministratorsOfLowStock } from './inventoryAlertService.js';
import { pagaditoService } from './pagaditoService.js';
import { verifyPagaditoWebhook } from './pagaditoWebhook.js';

const asDate = (value) => (value instanceof Date ? value : new Date(value));
const ticketUrl = (code) => `${env.clientOrigin.replace(/\/$/, '')}/boletos/${encodeURIComponent(code)}`;

function ensureCustomer(auth) {
  if (auth?.tipoCuenta !== 'Cliente' || !Number(auth.id)) {
    throw new ApiError(403, 'Inicia sesión con una cuenta de cliente para continuar.');
  }
}

function ensureStaff(auth) {
  if (auth?.tipoCuenta !== 'Usuario' || !Number(auth.id)) {
    throw new ApiError(403, 'Esta acción requiere una cuenta de taquilla.');
  }
}

async function qrData(code) {
  return QRCode.toDataURL(ticketUrl(code), { errorCorrectionLevel: 'M', margin: 1, width: 256 });
}

async function resolveCandyLines(transaction, items = []) {
  const lines = [];
  for (const [index, item] of items.entries()) {
    const id = Number(item?.idReferencia);
    const quantity = Number(item?.cantidad);
    const type = String(item?.tipo || 'producto');
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(quantity) || quantity <= 0 || !['producto', 'combo'].includes(type)) {
      throw new ApiError(400, 'Los productos de dulcería no son válidos.');
    }
    const request = new sql.Request(transaction);
    request.input(`Id${index}`, sql.Int, id);
    const itemResult = type === 'producto'
      ? await request.query(`SELECT IdProducto AS id,NombreProducto AS nombre,PrecioActual AS precio FROM dbo.Producto WITH (UPDLOCK,HOLDLOCK) WHERE IdProducto=@Id${index}`)
      : await request.query(`SELECT IdCombo AS id,NombreCombo AS nombre,PrecioFijo AS precio FROM dbo.Combo WITH (UPDLOCK,HOLDLOCK) WHERE IdCombo=@Id${index} AND Estado=1`);
    const record = itemResult.recordset?.[0];
    if (!record) throw new ApiError(404, `No se encontró el artículo ${type}:${id}.`);
    let componentes = [];
    if (type === 'combo') {
      const componentResult = await new sql.Request(transaction).input('IdCombo', sql.Int, id).query(`
        SELECT cd.IdProducto AS idProducto,cd.Cantidad AS cantidad,p.NombreProducto AS nombre
        FROM dbo.ComboDetalle cd WITH (HOLDLOCK) INNER JOIN dbo.Producto p WITH (UPDLOCK,HOLDLOCK) ON p.IdProducto=cd.IdProducto
        WHERE cd.IdCombo=@IdCombo
      `);
      componentes = componentResult.recordset || [];
      if (!componentes.length) throw new ApiError(409, `Configura los productos que incluye el combo “${record.nombre}” antes de venderlo.`);
    }
    const promotion = await applyBestPromotion(transaction, type === 'producto' ? 'Producto' : 'Combo', id, record.precio);
    lines.push({ idReferencia: id, tipo: type, cantidad: quantity, nombre: record.nombre,
      precioUnitario: promotion.precioUnitario, idPromocion: promotion.idPromocion, nombrePromocion: promotion.nombrePromocion,
      descuento: promotion.descuento, subtotalLinea: Math.round(promotion.precioUnitario * quantity * 100) / 100, componentes });
  }
  return lines;
}

async function holdCandyStock(transaction, lines, idFactura) {
  const required = new Map();
  const add = (idProducto, cantidad, nombre) => {
    const current = required.get(Number(idProducto)) || { cantidad: 0, nombre };
    current.cantidad += Number(cantidad);
    required.set(Number(idProducto), current);
  };
  for (const line of lines) {
    if (line.tipo === 'producto') add(line.idReferencia, line.cantidad, line.nombre);
    for (const part of line.componentes) add(part.idProducto, line.cantidad * part.cantidad, part.nombre);
  }
  const thresholdResult = await new sql.Request(transaction).query(`SELECT COALESCE(TRY_CONVERT(int,Valor),10) AS umbral FROM dbo.ConfiguracionSistema WHERE Clave='STOCK_ALERT_THRESHOLD'`).catch(() => ({ recordset: [] }));
  const threshold = Number(thresholdResult.recordset?.[0]?.umbral ?? 10);
  const alerts = [];
  for (const [index, [idProducto, item]] of [...required.entries()].sort(([left], [right]) => left - right).entries()) {
    const request = new sql.Request(transaction);
    request.input(`Producto${index}`, sql.Int, idProducto);
    request.input(`Cantidad${index}`, sql.Int, item.cantidad);
    request.input(`Factura${index}`, sql.Int, Number(idFactura));
    const result = await request.query(`
      UPDATE dbo.Producto WITH (UPDLOCK,ROWLOCK)
      SET Stock=Stock-@Cantidad
      OUTPUT DELETED.Stock AS stockAnterior,INSERTED.Stock AS stockNuevo
      WHERE IdProducto=@Producto${index} AND Stock>=@Cantidad;
    `);
    const changed = result.recordset?.[0];
    if (!changed) throw new ApiError(409, `Existencias insuficientes de ${item.nombre}. Actualiza el carrito o consulta en taquilla.`);
    if (changed.stockAnterior > threshold && changed.stockNuevo <= threshold) alerts.push({ nombre: item.nombre, stock: changed.stockNuevo });
    await new sql.Request(transaction)
      .input('Producto', sql.Int, idProducto).input('Factura', sql.Int, Number(idFactura))
      .input('Cantidad', sql.Int, item.cantidad).input('Anterior', sql.Int, changed.stockAnterior)
      .input('Nuevo', sql.Int, changed.stockNuevo)
      .query(`INSERT INTO dbo.MovimientoInventario(IdProducto,IdFactura,Tipo,Cantidad,StockAnterior,StockNuevo) VALUES(@Producto,@Factura,'RESERVA',@Cantidad,@Anterior,@Nuevo)`);
  }
  return { alerts, threshold };
}

export const featureService = {
  async expireReservations() {
    await expireReservations();
  },

  async createReservation(auth, payload) {
    ensureCustomer(auth);
    const seatIds = [...new Set((payload.asientos || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))].sort((a, b) => a - b);
    const candyItems = payload.dulceria || [];
    if ((!seatIds.length && !candyItems.length) || (seatIds.length && !Number(payload.idFuncion))) throw new ApiError(400, 'Selecciona boletos o al menos un artículo de dulcería.');
    await this.expireReservations();

    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      let show;
      if (seatIds.length) {
        const showRequest = new sql.Request(transaction);
        showRequest.input('IdFuncion', sql.Int, Number(payload.idFuncion));
        show = (await showRequest.query(`
        SELECT f.IdFuncion, f.IdPelicula, f.Fecha, f.Hora, s.IdCine, s.TipoSala,
          DATEADD(MINUTE, -15, DATEADD(SECOND, DATEDIFF(SECOND, CAST('00:00:00' AS time), f.Hora), CAST(f.Fecha AS datetime2(0)))) AS FechaExpiracion
        FROM dbo.Funciones f INNER JOIN dbo.Salas s ON s.IdSala=f.IdSala
        WHERE f.IdFuncion=@IdFuncion AND DATEADD(SECOND, DATEDIFF(SECOND, CAST('00:00:00' AS time), f.Hora), CAST(f.Fecha AS datetime2(0))) > GETDATE()
        `)).recordset?.[0];
        if (!show) throw new ApiError(404, 'La función no existe o ya comenzó.');
        if (asDate(show.FechaExpiracion) <= new Date()) throw new ApiError(409, 'La reserva ya no puede hacerse: faltan menos de 15 minutos para la función.');
      } else {
        show = (await new sql.Request(transaction).query(`
          SELECT TOP 1 IdCine,DATEADD(HOUR,2,GETDATE()) AS FechaExpiracion
          FROM dbo.Cines WHERE Estado=1 ORDER BY IdCine
        `)).recordset?.[0];
        if (!show) throw new ApiError(400, 'No hay un cine activo para crear la reserva.');
      }

      if (seatIds.length) {
        const check = new sql.Request(transaction);
        check.input('IdFuncion', sql.Int, show.IdFuncion);
        seatIds.forEach((id, index) => check.input(`IdAsiento${index}`, sql.Int, id));
        const seatList = seatIds.map((_, index) => `@IdAsiento${index}`).join(',');
        const conflicts = await check.query(`
        SELECT IdAsiento FROM dbo.Boletos WITH (UPDLOCK,HOLDLOCK,ROWLOCK)
        WHERE IdFuncion=@IdFuncion AND EstadoBoleto <> 'EXPIRADO' AND IdAsiento IN (${seatList})
        `);
        if (conflicts.recordset?.length) throw new ApiError(409, 'Uno o más asientos fueron reservados por otra persona. Actualiza el mapa.');
      }

      const candyLines = await resolveCandyLines(transaction, candyItems);

      const method = await new sql.Request(transaction).query(`SELECT TOP 1 IdMetodoPago FROM dbo.MetodoPago WHERE NombreMetodo='Pendiente'`);
      const idMetodoPago = method.recordset?.[0]?.IdMetodoPago;
      if (!idMetodoPago) throw new ApiError(500, 'Falta configurar el método de pago Pendiente.');
      const basePrice = seatIds.length ? Number(getTicketPrice(show.TipoSala)) : 0;
      const ticketPromotion = seatIds.length ? await applyBestPromotion(transaction, 'Pelicula', show.IdPelicula, basePrice)
        : { precioUnitario: 0, idPromocion: null, nombrePromocion: null, descuento: 0 };
      const price = ticketPromotion.precioUnitario;
      const subtotal = Math.round((price * seatIds.length + candyLines.reduce((sum, line) => sum + line.subtotalLinea, 0)) * 100) / 100;
      const iva = Math.round(subtotal * 0.15 * 100) / 100;
      const total = subtotal + iva;
      const code = `CG-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const invoiceRequest = new sql.Request(transaction);
      invoiceRequest.input('Code', sql.VarChar(100), code);
      invoiceRequest.input('Client', sql.Int, Number(auth.id));
      invoiceRequest.input('Cinema', sql.Int, show.IdCine);
      invoiceRequest.input('Method', sql.Int, idMetodoPago);
      invoiceRequest.input('Subtotal', sql.Decimal(12, 2), subtotal);
      invoiceRequest.input('Tax', sql.Decimal(12, 2), iva);
      invoiceRequest.input('Total', sql.Decimal(12, 2), total);
      invoiceRequest.input('Expires', sql.DateTime2(0), show.FechaExpiracion);
      const invoice = (await invoiceRequest.query(`
        INSERT INTO dbo.Factura(CodigoReservaWeb,FechaEmision,FechaExpiracionReserva,IdCliente,IdCine,IdMetodoPago,Subtotal,Impuestos,Total,Estado)
        OUTPUT INSERTED.IdFactura AS idFactura
        VALUES(@Code,GETDATE(),@Expires,@Client,@Cinema,@Method,@Subtotal,@Tax,@Total,'Reservada')
      `)).recordset?.[0];

      const tickets = [];
      for (const seatId of seatIds) {
        const add = new sql.Request(transaction);
        add.input('Function', sql.Int, show.IdFuncion);
        add.input('Seat', sql.Int, seatId);
        add.input('Invoice', sql.Int, invoice.idFactura);
        add.input('Price', sql.Decimal(10, 2), price);
        add.input('Promotion', sql.Int, ticketPromotion.idPromocion);
        add.input('Expires', sql.DateTime2(0), show.FechaExpiracion);
        const inserted = (await add.query(`
          INSERT INTO dbo.Boletos(IdFuncion,IdAsiento,IdFactura,PrecioUnitario,IdPromocion,EstadoBoleto,FechaExpiracionReserva)
          OUTPUT INSERTED.IdBoleto AS idBoleto, CONVERT(varchar(36), INSERTED.CodigoQR) AS codigoQR
          VALUES(@Function,@Seat,@Invoice,@Price,@Promotion,'RESERVADO',@Expires)
        `)).recordset?.[0];
        tickets.push({ ...inserted, idAsiento: seatId });
      }
      for (const [index, line] of candyLines.entries()) {
        const detail = new sql.Request(transaction);
        detail.input(`Factura${index}`, sql.Int, invoice.idFactura);
        detail.input(`Producto${index}`, sql.Int, line.tipo === 'producto' ? line.idReferencia : null);
        detail.input(`Combo${index}`, sql.Int, line.tipo === 'combo' ? line.idReferencia : null);
        detail.input(`Cantidad${index}`, sql.Int, line.cantidad);
        detail.input(`Precio${index}`, sql.Decimal(10, 2), line.precioUnitario);
        detail.input(`Subtotal${index}`, sql.Decimal(12, 2), line.subtotalLinea);
        detail.input(`Promotion${index}`, sql.Int, line.idPromocion);
        await detail.query(`INSERT INTO dbo.DetalleFactura(IdFactura,IdProducto,IdCombo,IdPromocion,Cantidad,PrecioUnitario,SubtotalLinea) VALUES(@Factura${index},@Producto${index},@Combo${index},@Promotion${index},@Cantidad${index},@Precio${index},@Subtotal${index})`);
      }
      const inventoryAlert = await holdCandyStock(transaction, candyLines, invoice.idFactura);
      await transaction.commit();
      await notifyAdministratorsOfLowStock(pool, inventoryAlert.alerts, inventoryAlert.threshold);

      const customer = await queryDatabase('SELECT Correo, CONCAT(Nombre,\' \',COALESCE(Apellido,\'\')) AS Nombre FROM dbo.Cliente WHERE IdCliente=@Id', {
        Id: { type: 'int', value: Number(auth.id) },
      });
      if (customer.recordset?.[0]?.Correo) {
        const ticketCodes = tickets.map((ticket) => `<li>${ticket.codigoQR}</li>`).join('');
        await sendSmtpMail({
          to: customer.recordset[0].Correo,
          subject: `Reserva Cinegold ${code}`,
          text: `Tu pedido ${code} vence el ${asDate(show.FechaExpiracion).toLocaleString('es-NI')}. Puedes pagarlo en línea o en taquilla.`,
          html: `<p>Tu pedido <strong>${code}</strong> está reservado hasta ${asDate(show.FechaExpiracion).toLocaleString('es-NI')}.</p>${ticketCodes ? `<p>Códigos de boleto:</p><ul>${ticketCodes}</ul>` : ''}`,
        }).catch((error) => console.error('[reservations:email]', error?.message || error));
      }

      return {
        idFactura: invoice.idFactura,
        codigoReservaWeb: code,
        estado: 'Reservada',
        fechaExpiracion: show.FechaExpiracion,
        total,
        boletos: await Promise.all(tickets.map(async (ticket) => ({ ...ticket, qrDataUrl: await qrData(ticket.codigoQR) }))),
      };
    } catch (error) {
      try { await transaction.rollback(); } catch { /* preserve the original error if the transaction already ended */ }
      throw error;
    }
  },

  async myTickets(auth) {
    ensureCustomer(auth);
    await this.expireReservations();
    const result = await queryDatabase(`
      SELECT b.IdBoleto AS idBoleto, CONVERT(varchar(36),b.CodigoQR) AS codigoQR,
        b.EstadoBoleto AS estado, b.FechaExpiracionReserva AS vence,
        f.CodigoReservaWeb AS codigoReserva, f.Estado AS estadoCompra,
        f.Total AS total, fn.Fecha AS fechaFuncion, fn.Hora AS horaFuncion,
        p.Titulo AS pelicula, s.NumeroSala AS sala, a.Fila AS fila, a.Numero AS asiento
      FROM dbo.Boletos b
      INNER JOIN dbo.Factura f ON f.IdFactura=b.IdFactura
      INNER JOIN dbo.Funciones fn ON fn.IdFuncion=b.IdFuncion
      INNER JOIN dbo.Peliculas p ON p.IdPelicula=fn.IdPelicula
      INNER JOIN dbo.Salas s ON s.IdSala=fn.IdSala
      INNER JOIN dbo.Asientos a ON a.IdAsiento=b.IdAsiento
      WHERE f.IdCliente=@IdCliente
      ORDER BY fn.Fecha DESC, fn.Hora DESC, b.IdBoleto DESC
    `, { IdCliente: { type: 'int', value: Number(auth.id) } });
    return Promise.all((result.recordset || []).map(async (ticket) => ({ ...ticket, qrDataUrl: await qrData(ticket.codigoQR) })));
  },

  async myOrders(auth) {
    ensureCustomer(auth);
    await this.expireReservations();
    const result = await queryDatabase(`
      SELECT f.IdFactura AS idFactura,f.CodigoReservaWeb AS codigoReserva,f.Estado AS estado,
        f.Total AS total,f.FechaEmision AS fecha,f.FechaExpiracionReserva AS vence,
        STRING_AGG(CONCAT(COALESCE(p.NombreProducto,c.NombreCombo),' × ',df.Cantidad),', ') AS articulos
      FROM dbo.Factura f INNER JOIN dbo.DetalleFactura df ON df.IdFactura=f.IdFactura
      LEFT JOIN dbo.Producto p ON p.IdProducto=df.IdProducto LEFT JOIN dbo.Combo c ON c.IdCombo=df.IdCombo
      WHERE f.IdCliente=@IdCliente
      GROUP BY f.IdFactura,f.CodigoReservaWeb,f.Estado,f.Total,f.FechaEmision,f.FechaExpiracionReserva
      ORDER BY f.FechaEmision DESC,f.IdFactura DESC
    `, { IdCliente: { type: 'int', value: Number(auth.id) } });
    return result.recordset || [];
  },

  async ticketByCode(rawCode) {
    const code = String(rawCode || '').trim();
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(code)) throw new ApiError(400, 'El código QR no tiene un formato válido.');
    const result = await queryDatabase(`
      SELECT CONVERT(varchar(36),b.CodigoQR) AS codigoQR,b.EstadoBoleto AS estado,
        f.Estado AS estadoCompra,f.CodigoReservaWeb AS codigoReserva,
        p.Titulo AS pelicula,fn.Fecha AS fechaFuncion,fn.Hora AS horaFuncion,
        s.NumeroSala AS sala,a.Fila AS fila,a.Numero AS asiento
      FROM dbo.Boletos b
      INNER JOIN dbo.Factura f ON f.IdFactura=b.IdFactura
      INNER JOIN dbo.Funciones fn ON fn.IdFuncion=b.IdFuncion
      INNER JOIN dbo.Peliculas p ON p.IdPelicula=fn.IdPelicula
      INNER JOIN dbo.Salas s ON s.IdSala=fn.IdSala
      INNER JOIN dbo.Asientos a ON a.IdAsiento=b.IdAsiento
      WHERE b.CodigoQR=TRY_CONVERT(uniqueidentifier,@Codigo)
    `, { Codigo: { type: 'varchar', length: 50, value: code } });
    const ticket = result.recordset?.[0];
    if (!ticket) throw new ApiError(404, 'El boleto no existe.');
    return ticket;
  },

  async lookupReservation(auth, code) {
    ensureStaff(auth);
    await this.expireReservations();
    const result = await queryDatabase(`
      SELECT f.IdFactura AS idFactura, f.CodigoReservaWeb AS codigoReserva,
        f.Estado AS estado, f.Total AS total, f.FechaEmision AS fecha,
        c.Nombre AS cliente, c.Apellido AS apellido, c.Correo AS correo,
        p.Titulo AS pelicula, fn.Fecha AS fechaFuncion, fn.Hora AS horaFuncion,
        s.NumeroSala AS sala, COUNT(b.IdBoleto) AS cantidadBoletos,
        COALESCE(MIN(b.FechaExpiracionReserva),f.FechaExpiracionReserva) AS vence
      FROM dbo.Factura f
      LEFT JOIN dbo.Cliente c ON c.IdCliente=f.IdCliente
      LEFT JOIN dbo.Boletos b ON b.IdFactura=f.IdFactura
      LEFT JOIN dbo.Funciones fn ON fn.IdFuncion=b.IdFuncion
      LEFT JOIN dbo.Peliculas p ON p.IdPelicula=fn.IdPelicula
      LEFT JOIN dbo.Salas s ON s.IdSala=fn.IdSala
      WHERE f.CodigoReservaWeb=@Code
      GROUP BY f.IdFactura,f.CodigoReservaWeb,f.Estado,f.Total,f.FechaEmision,f.FechaExpiracionReserva,c.Nombre,c.Apellido,c.Correo,p.Titulo,fn.Fecha,fn.Hora,s.NumeroSala
    `, { Code: { type: 'varchar', length: 100, value: String(code).trim() } });
    const reservation = result.recordset?.[0];
    if (!reservation) throw new ApiError(404, 'No se encontró la reserva.');
    const lineItems = await queryDatabase(`
      SELECT COALESCE(p.NombreProducto,c.NombreCombo) AS nombre,df.Cantidad AS cantidad
      FROM dbo.DetalleFactura df LEFT JOIN dbo.Producto p ON p.IdProducto=df.IdProducto
      LEFT JOIN dbo.Combo c ON c.IdCombo=df.IdCombo WHERE df.IdFactura=@IdFactura ORDER BY df.IdDetalle
    `, { IdFactura: { type: 'int', value: reservation.idFactura } });
    const tickets = await queryDatabase(`
      SELECT b.IdBoleto AS idBoleto, CONVERT(varchar(36),b.CodigoQR) AS codigoQR,
        b.EstadoBoleto AS estado, a.Fila AS fila, a.Numero AS asiento
      FROM dbo.Boletos b INNER JOIN dbo.Asientos a ON a.IdAsiento=b.IdAsiento
      WHERE b.IdFactura=@IdFactura ORDER BY a.Fila,a.Numero
    `, { IdFactura: { type: 'int', value: reservation.idFactura } });
    return {
      ...reservation,
      articulos: lineItems.recordset || [],
      boletos: await Promise.all((tickets.recordset || []).map(async (ticket) => ({ ...ticket, qrDataUrl: await qrData(ticket.codigoQR) }))),
    };
  },

  async settleReservation(auth, code, payload) {
    ensureStaff(auth);
    await this.expireReservations();
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const request = new sql.Request(transaction);
      request.input('Code', sql.VarChar(100), String(code).trim());
      request.input('User', sql.Int, Number(auth.id));
      request.input('MethodName', sql.VarChar(50), payload.metodo || 'Efectivo');
      const result = await request.query(`
        DECLARE @Method int = (SELECT TOP 1 IdMetodoPago FROM dbo.MetodoPago WHERE NombreMetodo=@MethodName);
        IF @Method IS NULL THROW 51000, 'Método de pago no configurado.', 1;
        UPDATE dbo.Factura WITH (UPDLOCK,HOLDLOCK)
        SET Estado='Pagada', IdUsuario=@User, IdMetodoPago=@Method
        WHERE CodigoReservaWeb=@Code AND Estado='Reservada'
          AND (FechaExpiracionReserva IS NULL OR FechaExpiracionReserva>GETDATE())
          AND NOT EXISTS(SELECT 1 FROM dbo.Boletos b WHERE b.IdFactura=Factura.IdFactura AND b.EstadoBoleto='EXPIRADO');
        IF @@ROWCOUNT = 0 THROW 51001, 'Reserva vencida, cancelada o ya pagada.', 1;
        UPDATE dbo.Boletos SET EstadoBoleto='VENDIDO', FechaExpiracionReserva=NULL
        WHERE IdFactura=(SELECT IdFactura FROM dbo.Factura WHERE CodigoReservaWeb=@Code) AND EstadoBoleto='RESERVADO';
        SELECT IdFactura AS idFactura, Total AS total, CodigoReservaWeb AS codigoReserva
        FROM dbo.Factura WHERE CodigoReservaWeb=@Code;
      `);
      await transaction.commit();
      return result.recordset?.[0] || { codigoReserva: code };
    } catch (error) {
      await transaction.rollback();
      if (error.number === 51000 || error.number === 51001) throw new ApiError(409, error.message);
      throw error;
    }
  },

  async scanTicket(auth, code) {
    ensureStaff(auth);
    let normalized = String(code || '').trim();
    if (/^https?:\/\//i.test(normalized)) {
      try { normalized = decodeURIComponent(new URL(normalized).pathname.split('/').filter(Boolean).at(-1) || ''); } catch { /* validated below */ }
    }
    normalized = normalized.replace(/^CINEGOLD:/i, '').trim();
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const request = new sql.Request(transaction);
      request.input('CodigoQR', sql.VarChar(50), normalized);
      const result = await request.query(`
        SELECT TOP 1 b.IdBoleto AS idBoleto,b.EstadoBoleto AS estado,
          f.Estado AS estadoCompra,
          p.Titulo AS pelicula,fn.Fecha AS fechaFuncion,fn.Hora AS horaFuncion,
          s.NumeroSala AS sala,a.Fila AS fila,a.Numero AS asiento
        FROM dbo.Boletos b WITH (UPDLOCK,HOLDLOCK)
        INNER JOIN dbo.Factura f ON f.IdFactura=b.IdFactura
        INNER JOIN dbo.Funciones fn ON fn.IdFuncion=b.IdFuncion
        INNER JOIN dbo.Peliculas p ON p.IdPelicula=fn.IdPelicula
        INNER JOIN dbo.Salas s ON s.IdSala=fn.IdSala
        INNER JOIN dbo.Asientos a ON a.IdAsiento=b.IdAsiento
        WHERE b.CodigoQR=TRY_CONVERT(uniqueidentifier,@CodigoQR)
      `);
      const ticket = result.recordset?.[0];
      if (!ticket) throw new ApiError(404, 'Código QR no reconocido.');
      if (ticket.estado !== 'VENDIDO' || !['Pagada','Emitida'].includes(ticket.estadoCompra)) throw new ApiError(409, ticket.estado === 'UTILIZADO' ? 'Este boleto ya fue utilizado.' : 'El boleto no está pagado o venció.');
      await new sql.Request(transaction).input('IdBoleto', sql.Int, ticket.idBoleto).query(`
        UPDATE dbo.Boletos SET EstadoBoleto='UTILIZADO',FechaEscaneo=GETDATE() WHERE IdBoleto=@IdBoleto;
      `);
      await transaction.commit();
      return { ...ticket, estado: 'UTILIZADO', fechaEscaneo: new Date() };
    } catch (error) {
      try { await transaction.rollback(); } catch { /* preserve the original error */ }
      throw error;
    }
  },

  async listReviews(idPelicula) {
    const result = await queryDatabase(`
      SELECT AVG(CAST(CalificacionEstrellas AS decimal(5,2))) AS promedio, COUNT(*) AS cantidad
      FROM dbo.Comentarios_Valoraciones WHERE IdPelicula=@IdPelicula;
      SELECT TOP 20 IdComentario AS id, AutorNombre AS autor, TextoComentario AS comentario,
        CalificacionEstrellas AS calificacion, FechaRegistro AS fecha
      FROM dbo.Comentarios_Valoraciones WHERE IdPelicula=@IdPelicula ORDER BY FechaRegistro DESC,IdComentario DESC;
    `, { IdPelicula: { type: 'int', value: Number(idPelicula) } });
    return { promedio: Number(result.recordsets?.[0]?.[0]?.promedio || 0), cantidad: result.recordsets?.[0]?.[0]?.cantidad || 0, comentarios: result.recordsets?.[1] || [] };
  },

  async createReview(auth, idPelicula, payload) {
    ensureCustomer(auth);
    const eligibility = await queryDatabase(`
      SELECT TOP 1 1 AS elegible
      FROM dbo.Boletos b INNER JOIN dbo.Factura f ON f.IdFactura=b.IdFactura
      INNER JOIN dbo.Funciones fn ON fn.IdFuncion=b.IdFuncion
      WHERE f.IdCliente=@IdCliente AND fn.IdPelicula=@IdPelicula
        AND b.EstadoBoleto IN ('VENDIDO','UTILIZADO') AND f.Estado IN ('Pagada','Emitida')
        AND DATEADD(SECOND,DATEDIFF(SECOND,CAST('00:00:00' AS time),fn.Hora),CAST(fn.Fecha AS datetime2(0))) <= GETDATE()
    `, {
      IdCliente: { type: 'int', value: Number(auth.id) },
      IdPelicula: { type: 'int', value: Number(idPelicula) },
    });
    if (!eligibility.recordset?.length) throw new ApiError(403, 'Solo pueden opinar clientes con un boleto pagado para una función finalizada.');
    const author = String(auth.nombre || 'Cliente').slice(0, 150);
    await queryDatabase(`
      INSERT INTO dbo.Comentarios_Valoraciones(IdPelicula,IdCliente,AutorNombre,TextoComentario,CalificacionEstrellas,FechaRegistro)
      VALUES(@IdPelicula,@IdCliente,@Autor,@Texto,@Calificacion,SYSUTCDATETIME())
    `, {
      IdPelicula: { type: 'int', value: Number(idPelicula) },
      IdCliente: { type: 'int', value: Number(auth.id) },
      Autor: { type: 'varchar', length: 150, value: author },
      Texto: { type: 'varchar', value: String(payload.comentario).trim() },
      Calificacion: { type: 'int', value: Number(payload.calificacion) },
    });
    return this.listReviews(idPelicula);
  },

  async saveDraft(auth, draft) {
    ensureCustomer(auth);
    const json = JSON.stringify(draft);
    if (json.length > 20000) throw new ApiError(413, 'El carrito excede el tamaño permitido.');
    await queryDatabase(`
      MERGE dbo.CarritoCliente WITH (HOLDLOCK) AS destino
      USING (SELECT @IdCliente AS IdCliente) AS origen ON destino.IdCliente=origen.IdCliente
      WHEN MATCHED THEN UPDATE SET Borrador=@Borrador, FechaActualizacion=SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT(IdCliente,Borrador,FechaActualizacion) VALUES(@IdCliente,@Borrador,SYSUTCDATETIME());
    `, {
      IdCliente: { type: 'int', value: Number(auth.id) },
      Borrador: { type: 'nvarchar', length: sql.MAX, value: json },
    });
    return { guardado: true };
  },

  async getDraft(auth) {
    ensureCustomer(auth);
    const result = await queryDatabase('SELECT Borrador FROM dbo.CarritoCliente WHERE IdCliente=@IdCliente', {
      IdCliente: { type: 'int', value: Number(auth.id) },
    });
    try { return result.recordset?.[0]?.Borrador ? JSON.parse(result.recordset[0].Borrador) : null; }
    catch { return null; }
  },

  async report(from, to) {
    const result = await queryDatabase(`
      SELECT COUNT(DISTINCT f.IdFactura) AS ventas, COALESCE(SUM(f.Total),0) AS totalVentas
      FROM dbo.Factura f WHERE f.Estado IN ('Pagada','Emitida')
        AND CAST(f.FechaEmision AS date) BETWEEN @Desde AND @Hasta;
      SELECT TOP 1 p.Titulo AS pelicula, COUNT(*) AS boletosVendidos
      FROM dbo.Boletos b INNER JOIN dbo.Factura f ON f.IdFactura=b.IdFactura
      INNER JOIN dbo.Funciones fn ON fn.IdFuncion=b.IdFuncion INNER JOIN dbo.Peliculas p ON p.IdPelicula=fn.IdPelicula
      WHERE f.Estado IN ('Pagada','Emitida') AND CAST(f.FechaEmision AS date) BETWEEN @Desde AND @Hasta
      GROUP BY p.Titulo ORDER BY COUNT(*) DESC;
      SELECT s.NumeroSala AS sala, COUNT(a.IdAsiento) AS capacidad,
        SUM(CASE WHEN b.EstadoBoleto IN ('VENDIDO','UTILIZADO') AND f.Estado IN ('Pagada','Emitida') THEN 1 ELSE 0 END) AS ocupados,
        CAST(100.0*SUM(CASE WHEN b.EstadoBoleto IN ('VENDIDO','UTILIZADO') AND f.Estado IN ('Pagada','Emitida') THEN 1 ELSE 0 END)/NULLIF(COUNT(a.IdAsiento),0) AS decimal(6,2)) AS porcentajeOcupacion
      FROM dbo.Funciones fn INNER JOIN dbo.Salas s ON s.IdSala=fn.IdSala
      INNER JOIN dbo.Asientos a ON a.IdSala=s.IdSala
      LEFT JOIN dbo.Boletos b ON b.IdFuncion=fn.IdFuncion AND b.IdAsiento=a.IdAsiento
      LEFT JOIN dbo.Factura f ON f.IdFactura=b.IdFactura
      WHERE CAST(fn.Fecha AS date) BETWEEN @Desde AND @Hasta
      GROUP BY s.NumeroSala ORDER BY s.NumeroSala;
    `, { Desde: { type: 'date', value: from }, Hasta: { type: 'date', value: to } });
    return { resumen: result.recordsets?.[0]?.[0] || { ventas: 0, totalVentas: 0 }, peliculaMasVendida: result.recordsets?.[1]?.[0] || null, ocupacion: result.recordsets?.[2] || [] };
  },

  async paymentMethods() {
    const result = await queryDatabase(`SELECT IdMetodoPago AS id,NombreMetodo AS nombre FROM dbo.MetodoPago WHERE NombreMetodo<>'Pendiente' ORDER BY NombreMetodo`);
    return result.recordset || [];
  },

  paymentAvailability() {
    if (env.payment?.provider === 'pagadito') return Boolean(env.payment.pagaditoUid && env.payment.pagaditoWsk && env.payment.pagaditoWebhookEnabled);
    if (env.payment?.provider === 'stripe') return Boolean(env.payment?.stripeSecretKey && env.payment?.stripeWebhookSecret);
    return false;
  },

  async stockThreshold() {
    const result = await queryDatabase(`SELECT COALESCE(TRY_CONVERT(int,Valor),10) AS umbral FROM dbo.ConfiguracionSistema WHERE Clave='STOCK_ALERT_THRESHOLD'`);
    return Number(result.recordset?.[0]?.umbral ?? 10);
  },

  async setStockThreshold(auth, value) {
    ensureStaff(auth);
    const threshold = Number(value);
    if (!Number.isInteger(threshold) || threshold < 0 || threshold > 100000) throw new ApiError(400, 'El umbral debe ser un entero entre 0 y 100000.');
    await queryDatabase(`
      MERGE dbo.ConfiguracionSistema WITH (HOLDLOCK) AS destino
      USING (SELECT 'STOCK_ALERT_THRESHOLD' AS Clave) AS origen ON destino.Clave=origen.Clave
      WHEN MATCHED THEN UPDATE SET Valor=@Valor,FechaActualizacion=SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT(Clave,Valor) VALUES('STOCK_ALERT_THRESHOLD',@Valor);
    `, { Valor: { type: 'varchar', length: 255, value: String(threshold) } });
    return { umbral: threshold };
  },

  async inventoryMovements() {
    const result = await queryDatabase(`
      SELECT TOP 100 m.IdMovimiento AS id, p.NombreProducto AS producto, m.Tipo AS tipo,
        m.Cantidad AS cantidad, m.StockAnterior AS stockAnterior, m.StockNuevo AS stockNuevo,
        m.FechaMovimiento AS fecha, u.NombreUsuario AS usuario, m.IdFactura AS idFactura
      FROM dbo.MovimientoInventario m INNER JOIN dbo.Producto p ON p.IdProducto=m.IdProducto
      LEFT JOIN dbo.Usuario u ON u.IdUsuario=m.IdUsuario
      ORDER BY m.FechaMovimiento DESC,m.IdMovimiento DESC
    `);
    return result.recordset || [];
  },

  async comboComponents(idCombo) {
    const result = await queryDatabase(`
      SELECT p.IdProducto AS idProducto,p.NombreProducto AS nombre,p.Stock AS stock,ISNULL(cd.Cantidad,0) AS cantidad
      FROM dbo.Producto p LEFT JOIN dbo.ComboDetalle cd ON cd.IdProducto=p.IdProducto AND cd.IdCombo=@IdCombo
      ORDER BY p.NombreProducto
    `, { IdCombo: { type: 'int', value: Number(idCombo) } });
    return result.recordset || [];
  },

  async replaceComboComponents(idCombo, components) {
    const normalized = [...new Map((components || []).map((item) => [Number(item.idProducto), Number(item.cantidad)]))]
      .filter(([id, quantity]) => Number.isInteger(id) && id > 0 && Number.isInteger(quantity) && quantity > 0);
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const request = new sql.Request(transaction);
      request.input('IdCombo', sql.Int, Number(idCombo));
      const combo = await request.query('SELECT 1 FROM dbo.Combo WITH (UPDLOCK,HOLDLOCK) WHERE IdCombo=@IdCombo');
      if (!combo.recordset?.length) throw new ApiError(404, 'Combo no encontrado.');
      await new sql.Request(transaction).input('IdCombo', sql.Int, Number(idCombo)).query('DELETE FROM dbo.ComboDetalle WHERE IdCombo=@IdCombo');
      for (const [idProducto, cantidad] of normalized) {
        const insert = new sql.Request(transaction);
        insert.input('IdCombo', sql.Int, Number(idCombo));
        insert.input('IdProducto', sql.Int, idProducto);
        insert.input('Cantidad', sql.Int, cantidad);
        await insert.query('INSERT INTO dbo.ComboDetalle(IdCombo,IdProducto,Cantidad) VALUES(@IdCombo,@IdProducto,@Cantidad)');
      }
      await transaction.commit();
      return { idCombo: Number(idCombo), componentes: normalized.map(([idProducto,cantidad]) => ({ idProducto,cantidad })) };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async createPaymentSession(auth, code) {
    ensureCustomer(auth);
    const reservation = await queryDatabase(`
      SELECT f.IdFactura, f.Total, f.CodigoReservaWeb, c.Correo,f.FechaExpiracionReserva
      FROM dbo.Factura f INNER JOIN dbo.Cliente c ON c.IdCliente=f.IdCliente
      WHERE f.CodigoReservaWeb=@Code AND f.IdCliente=@IdCliente AND f.Estado='Reservada'
    `, {
      Code: { type: 'varchar', length: 100, value: String(code).trim() },
      IdCliente: { type: 'int', value: Number(auth.id) },
    });
    const invoice = reservation.recordset?.[0];
    if (!invoice) throw new ApiError(404, 'No se encontró una reserva pendiente de pago.');
    const remainingSeconds = Math.floor((new Date(invoice.FechaExpiracionReserva).getTime() - Date.now()) / 1000);
    if (env.payment?.provider === 'pagadito') {
      if (!env.payment.pagaditoUid || !env.payment.pagaditoWsk || !env.payment.pagaditoWebhookEnabled) {
        throw new ApiError(503, 'El pago en línea requiere credenciales Pagadito y su webhook configurado. Puedes reservar y pagar en taquilla.');
      }
      if (!Number.isFinite(remainingSeconds) || remainingSeconds < 12 * 60) throw new ApiError(409, 'Esta reserva vence en menos de 12 minutos. Completa el pago en taquilla para evitar que se libere.');
      const currency = String(env.payment.currency || 'NIO').toUpperCase();
      if (!['USD', 'GTQ', 'HNL', 'NIO', 'CRC', 'PAB', 'DOP'].includes(currency)) throw new ApiError(500, 'La moneda configurada no es compatible con Pagadito.');
      const reference = `${invoice.CodigoReservaWeb}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      await queryDatabase(`
        INSERT INTO dbo.TransaccionPago(IdFactura,Proveedor,ReferenciaProveedor,Estado,Importe,Moneda)
        VALUES(@Factura,'Pagadito',@Referencia,'PENDIENTE',@Importe,@Moneda)
      `, {
        Factura: { type: 'int', value: invoice.IdFactura },
        Referencia: { type: 'varchar', length: 180, value: reference },
        Importe: { type: 'decimal', precision: 12, scale: 2, value: Number(invoice.Total) },
        Moneda: { type: 'varchar', length: 3, value: currency },
      });
      try {
        return await pagaditoService.createHostedPayment({
          uid: env.payment.pagaditoUid,
          wsk: env.payment.pagaditoWsk,
          sandbox: env.payment.pagaditoSandbox,
          reference,
          amount: Number(invoice.Total),
          currency,
          description: `Reserva Cinegold ${invoice.CodigoReservaWeb}`,
          productUrl: `${env.clientOrigin}/mis-boletos`,
        });
      } catch (error) {
        await queryDatabase(`UPDATE dbo.TransaccionPago SET Estado='FALLIDO' WHERE Proveedor='Pagadito' AND ReferenciaProveedor=@Referencia AND Estado='PENDIENTE'`, {
          Referencia: { type: 'varchar', length: 180, value: reference },
        }).catch(() => {});
        throw error;
      }
    }
    const stripeKey = env.payment?.stripeSecretKey;
    if (!stripeKey) throw new ApiError(503, 'El pago en línea requiere configurar un proveedor y sus credenciales de comercio. Puedes completar la reserva y pagar en taquilla.');
    if (!Number.isFinite(remainingSeconds) || remainingSeconds < 1800) throw new ApiError(409, 'Esta reserva vence en menos de 30 minutos. Completa el pago en taquilla para evitar que se libere.');
    const currency = String(env.payment.currency || 'nio').toLowerCase();
    const params = new URLSearchParams();
    params.set('mode', 'payment');
    params.set('success_url', `${env.clientOrigin}/pago/resultado?session_id={CHECKOUT_SESSION_ID}`);
    params.set('cancel_url', `${env.clientOrigin}/mis-boletos?cancelado=1`);
    params.set('customer_email', invoice.Correo);
    params.set('client_reference_id', String(invoice.IdFactura));
    const sessionExpiry = Math.min(new Date(invoice.FechaExpiracionReserva).getTime(), Date.now() + 24 * 60 * 60 * 1000);
    params.set('expires_at', String(Math.floor(sessionExpiry / 1000)));
    params.set('metadata[idFactura]', String(invoice.IdFactura));
    params.set('metadata[codigoReserva]', invoice.CodigoReservaWeb);
    params.set('line_items[0][price_data][currency]', currency);
    params.set('line_items[0][price_data][unit_amount]', String(Math.round(Number(invoice.Total) * 100)));
    params.set('line_items[0][price_data][product_data][name]', `Reserva Cinegold ${invoice.CodigoReservaWeb}`);
    params.set('line_items[0][quantity]', '1');
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params,
      signal: AbortSignal.timeout(15000),
    });
    const session = await response.json();
    if (!response.ok) throw new ApiError(502, session?.error?.message || 'El proveedor de pagos rechazó la sesión.');
    await queryDatabase(`
      INSERT INTO dbo.TransaccionPago(IdFactura,Proveedor,ReferenciaProveedor,Estado,Importe,Moneda)
      VALUES(@Factura,'Stripe',@Referencia,'PENDIENTE',@Importe,@Moneda)
    `, {
      Factura: { type: 'int', value: invoice.IdFactura },
      Referencia: { type: 'varchar', length: 180, value: session.id },
      Importe: { type: 'decimal', precision: 12, scale: 2, value: Number(invoice.Total) },
      Moneda: { type: 'varchar', length: 3, value: currency.toUpperCase() },
    });
    return { url: session.url };
  },

  async paymentStatus(auth, sessionId) {
    ensureCustomer(auth);
    const result = await queryDatabase(`
      SELECT tp.Estado AS estadoPago,tp.Importe AS importe,tp.Moneda AS moneda,
        f.Estado AS estadoFactura,f.CodigoReservaWeb AS codigoReserva
      FROM dbo.TransaccionPago tp INNER JOIN dbo.Factura f ON f.IdFactura=tp.IdFactura
      WHERE tp.Proveedor IN ('Stripe','Pagadito') AND tp.ReferenciaProveedor=@Session AND f.IdCliente=@IdCliente
    `, {
      Session: { type: 'varchar', length: 180, value: String(sessionId) },
      IdCliente: { type: 'int', value: Number(auth.id) },
    });
    if (!result.recordset?.[0]) throw new ApiError(404, 'No se encontró la sesión de pago.');
    return result.recordset[0];
  },

  async processStripeWebhook(rawBody, signature) {
    const secret = env.payment?.stripeWebhookSecret;
    if (!secret) throw new ApiError(503, 'Webhook de pago no configurado.');
    const parts = String(signature || '').split(',').map((part) => part.split('='));
    const timestamp = parts.find(([key]) => key === 't')?.[1];
    const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value);
    if (!timestamp || !signatures.length || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) throw new ApiError(400, 'Firma de pago inválida.');
    const digest = crypto.createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
    const valid = signatures.some((candidate) => {
      const left = Buffer.from(candidate, 'hex');
      const right = Buffer.from(digest, 'hex');
      return left.length === right.length && crypto.timingSafeEqual(left, right);
    });
    if (!valid) throw new ApiError(400, 'Firma de pago inválida.');
    const event = JSON.parse(rawBody.toString('utf8'));
    const session = event.data?.object;
    if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
      await queryDatabase(`UPDATE dbo.TransaccionPago SET Estado=@Estado WHERE Proveedor='Stripe' AND ReferenciaProveedor=@Session AND Estado='PENDIENTE'`, {
        Estado: { type: 'varchar', length: 24, value: event.type === 'checkout.session.expired' ? 'VENCIDO' : 'FALLIDO' },
        Session: { type: 'varchar', length: 180, value: String(session?.id || '') },
      });
      return { received: true, updated: true };
    }
    if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) return { received: true, ignored: true };
    if (session?.payment_status !== 'paid') return { received: true, ignored: true };
    const amount = Number(session.amount_total);
    const currency = String(session.currency || '').toLowerCase();
    const invoiceId = Number(session.metadata?.idFactura || session.client_reference_id);
    if (!Number.isSafeInteger(amount) || !currency || !Number.isInteger(invoiceId) || invoiceId <= 0) throw new ApiError(400, 'El proveedor envió un pago sin importe, moneda o factura válidos.');
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const request = new sql.Request(transaction);
      request.input('Session', sql.VarChar(180), session.id);
      request.input('Intent', sql.VarChar(180), session.payment_intent || session.id);
      request.input('Amount', sql.BigInt, amount);
      request.input('Currency', sql.VarChar(3), currency);
      request.input('InvoiceMetadata', sql.Int, invoiceId);
      const updated = await request.query(`
        DECLARE @Factura int,@ImporteEsperado bigint,@Moneda char(3),@EstadoFactura varchar(30),@EstadoPago varchar(24),@Vence datetime2(0);
        SELECT @Factura=tp.IdFactura,@ImporteEsperado=CONVERT(bigint,ROUND(tp.Importe*100,0)),@Moneda=LOWER(tp.Moneda),
          @EstadoFactura=f.Estado,@EstadoPago=tp.Estado,@Vence=f.FechaExpiracionReserva
        FROM dbo.TransaccionPago tp WITH (UPDLOCK,HOLDLOCK) INNER JOIN dbo.Factura f ON f.IdFactura=tp.IdFactura
        WHERE tp.Proveedor='Stripe' AND tp.ReferenciaProveedor=@Session;
        IF @Factura IS NULL THROW 51010, 'Transacción de pago no registrada.', 1;
        IF @Factura<>@InvoiceMetadata OR @ImporteEsperado<>@Amount OR @Moneda<>@Currency
          THROW 51011, 'El importe o la factura del pago no coinciden.', 1;
        IF @EstadoPago='PAGADO'
        BEGIN
          SELECT @Factura AS idFactura,'PAGADO' AS estado;
          RETURN;
        END;
        IF @EstadoFactura NOT IN ('Reservada','PendientePago') OR (@Vence IS NOT NULL AND @Vence<=GETDATE())
          OR EXISTS(SELECT 1 FROM dbo.Boletos WHERE IdFactura=@Factura AND EstadoBoleto='EXPIRADO')
        BEGIN
          UPDATE dbo.TransaccionPago SET Estado='REQUIERE_REEMBOLSO',FechaConfirmacion=SYSUTCDATETIME()
          WHERE ReferenciaProveedor=@Session AND Estado<>'REQUIERE_REEMBOLSO';
          SELECT 'REQUIERE_REEMBOLSO' AS estado;
          RETURN;
        END;
        UPDATE dbo.TransaccionPago SET Estado='PAGADO',FechaConfirmacion=SYSUTCDATETIME()
        WHERE ReferenciaProveedor=@Session AND Estado<>'PAGADO';
        UPDATE dbo.Factura SET Estado='Pagada' WHERE IdFactura=@Factura AND Estado IN ('Reservada','PendientePago');
        UPDATE dbo.Boletos SET EstadoBoleto='VENDIDO',FechaExpiracionReserva=NULL
        WHERE IdFactura=@Factura AND EstadoBoleto='RESERVADO';
        SELECT IdFactura AS idFactura,'PAGADO' AS estado FROM dbo.TransaccionPago WHERE ReferenciaProveedor=@Session;
      `);
      await transaction.commit();
      return { received: true, invoice: updated.recordset?.[0]?.idFactura, estado: updated.recordset?.[0]?.estado };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async processPagaditoWebhook(rawBody, headers) {
    const event = await verifyPagaditoWebhook(rawBody, headers || {}, env.payment?.pagaditoWsk);
    if (event.event_type !== 'TRANSACTION.STATUS.CHANGE') return { received: true, ignored: true };
    const resource = event.resource || {};
    const status = String(resource.status || '').toUpperCase();
    const reference = String(resource.ern || '').trim();
    const amount = Number(resource.amount?.total);
    const currency = String(resource.amount?.currency || '').toUpperCase();
    if (!reference || !Number.isFinite(amount) || !currency) throw new ApiError(400, 'Pagadito envió una notificación sin referencia o importe.');
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const request = new sql.Request(transaction);
      request.input('Reference', sql.VarChar(180), reference);
      request.input('Amount', sql.Decimal(12, 2), amount);
      request.input('Currency', sql.VarChar(3), currency);
      request.input('Status', sql.VarChar(20), status);
      const result = await request.query(`
        DECLARE @Factura int,@Importe decimal(12,2),@Moneda char(3),@EstadoFactura varchar(30),@EstadoPago varchar(24),@Vence datetime2(0);
        SELECT @Factura=tp.IdFactura,@Importe=tp.Importe,@Moneda=tp.Moneda,@EstadoFactura=f.Estado,
          @EstadoPago=tp.Estado,@Vence=f.FechaExpiracionReserva
        FROM dbo.TransaccionPago tp WITH (UPDLOCK,HOLDLOCK)
        INNER JOIN dbo.Factura f WITH (UPDLOCK,HOLDLOCK) ON f.IdFactura=tp.IdFactura
        WHERE tp.Proveedor='Pagadito' AND tp.ReferenciaProveedor=@Reference;
        IF @Factura IS NULL THROW 51020, 'Transacción Pagadito no registrada.', 1;
        IF ROUND(@Importe,2)<>ROUND(@Amount,2) OR UPPER(@Moneda)<>@Currency
          THROW 51021, 'El importe o la moneda de Pagadito no coinciden.', 1;
        IF @EstadoPago='REQUIERE_REEMBOLSO'
        BEGIN SELECT @Factura AS idFactura,'REQUIERE_REEMBOLSO' AS estado; RETURN; END;
        IF @EstadoPago='PAGADO' AND @Status<>'REVOKED'
        BEGIN SELECT @Factura AS idFactura,'PAGADO' AS estado; RETURN; END;
        IF @EstadoPago IN ('FALLIDO','CANCELADO','VENCIDO') AND @Status NOT IN ('COMPLETED','REVOKED')
        BEGIN SELECT @Factura AS idFactura,@EstadoPago AS estado; RETURN; END;
        IF @Status='COMPLETED'
        BEGIN
          IF @EstadoFactura NOT IN ('Reservada','PendientePago') OR (@Vence IS NOT NULL AND @Vence<=GETDATE())
            OR EXISTS(SELECT 1 FROM dbo.Boletos WHERE IdFactura=@Factura AND EstadoBoleto='EXPIRADO')
          BEGIN
            UPDATE dbo.TransaccionPago SET Estado='REQUIERE_REEMBOLSO',FechaConfirmacion=SYSUTCDATETIME()
            WHERE Proveedor='Pagadito' AND ReferenciaProveedor=@Reference;
            SELECT @Factura AS idFactura,'REQUIERE_REEMBOLSO' AS estado; RETURN;
          END;
          UPDATE dbo.TransaccionPago SET Estado='PAGADO',FechaConfirmacion=SYSUTCDATETIME()
          WHERE Proveedor='Pagadito' AND ReferenciaProveedor=@Reference;
          UPDATE dbo.Factura SET Estado='Pagada' WHERE IdFactura=@Factura AND Estado IN ('Reservada','PendientePago');
          UPDATE dbo.Boletos SET EstadoBoleto='VENDIDO',FechaExpiracionReserva=NULL
          WHERE IdFactura=@Factura AND EstadoBoleto='RESERVADO';
          SELECT @Factura AS idFactura,'PAGADO' AS estado; RETURN;
        END;
        IF @Status='VERIFYING'
        BEGIN
          UPDATE dbo.TransaccionPago SET Estado='VERIFICANDO' WHERE Proveedor='Pagadito' AND ReferenciaProveedor=@Reference;
          SELECT @Factura AS idFactura,'VERIFICANDO' AS estado; RETURN;
        END;
        IF @Status IN ('FAILED','CANCELED','EXPIRED','REVOKED')
        BEGIN
          IF @EstadoFactura='Pagada' AND @Status='REVOKED'
          BEGIN
            UPDATE dbo.TransaccionPago SET Estado='REQUIERE_REEMBOLSO',FechaConfirmacion=SYSUTCDATETIME()
            WHERE Proveedor='Pagadito' AND ReferenciaProveedor=@Reference;
            UPDATE dbo.Factura SET Estado='Cancelada' WHERE IdFactura=@Factura;
            UPDATE dbo.Boletos SET EstadoBoleto='EXPIRADO' WHERE IdFactura=@Factura;
            DECLARE @ReponerRevocacion TABLE(IdProducto int PRIMARY KEY,Cantidad int NOT NULL);
            INSERT INTO @ReponerRevocacion(IdProducto,Cantidad)
            SELECT detalle.IdProducto,SUM(detalle.Cantidad) FROM (
              SELECT IdProducto,Cantidad FROM dbo.DetalleFactura WHERE IdFactura=@Factura AND IdProducto IS NOT NULL
              UNION ALL
              SELECT cd.IdProducto,df.Cantidad*cd.Cantidad FROM dbo.DetalleFactura df
                INNER JOIN dbo.ComboDetalle cd ON cd.IdCombo=df.IdCombo
                WHERE df.IdFactura=@Factura AND df.IdCombo IS NOT NULL
            ) detalle GROUP BY detalle.IdProducto;
            DECLARE @CambiosRevocacion TABLE(IdProducto int,Cantidad int,StockAnterior int,StockNuevo int);
            UPDATE p SET Stock=p.Stock+r.Cantidad
            OUTPUT INSERTED.IdProducto,r.Cantidad,DELETED.Stock,INSERTED.Stock INTO @CambiosRevocacion(IdProducto,Cantidad,StockAnterior,StockNuevo)
            FROM dbo.Producto p INNER JOIN @ReponerRevocacion r ON r.IdProducto=p.IdProducto;
            INSERT INTO dbo.MovimientoInventario(IdProducto,IdFactura,Tipo,Cantidad,StockAnterior,StockNuevo)
            SELECT IdProducto,@Factura,'REVERSO',Cantidad,StockAnterior,StockNuevo FROM @CambiosRevocacion;
          END
          ELSE
          BEGIN
            UPDATE dbo.TransaccionPago SET Estado=CASE @Status WHEN 'EXPIRED' THEN 'VENCIDO' WHEN 'CANCELED' THEN 'CANCELADO' ELSE 'FALLIDO' END
            WHERE Proveedor='Pagadito' AND ReferenciaProveedor=@Reference;
            IF @EstadoFactura IN ('Reservada','PendientePago')
            BEGIN
              UPDATE dbo.Factura SET FechaExpiracionReserva=GETDATE() WHERE IdFactura=@Factura;
            END;
          END;
          SELECT @Factura AS idFactura,@Status AS estado; RETURN;
        END;
        SELECT @Factura AS idFactura,'PENDIENTE' AS estado;
      `);
      await transaction.commit();
      if (['FAILED','CANCELED','EXPIRED','REVOKED'].includes(status)) await this.expireReservations();
      return { received: true, invoice: result.recordset?.[0]?.idFactura, estado: result.recordset?.[0]?.estado };
    } catch (error) {
      try { await transaction.rollback(); } catch { /* preserve the original error */ }
      if (error.number === 51020 || error.number === 51021) throw new ApiError(409, error.message);
      throw error;
    }
  },
};
