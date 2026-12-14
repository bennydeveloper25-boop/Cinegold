import crypto from 'crypto';
import { poolPromise, sql } from '../db/pool.js';
import { ApiError } from '../utils/ApiError.js';
import { mapDatabaseError } from '../utils/dbErrors.js';
import { getTicketPrice } from '../utils/ticketPricing.js';
import { sendSmtpMail } from './mailerService.js';
import { LOW_STOCK_THRESHOLD } from '../config/inventory.js';
import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { applyBestPromotion } from './promotionPricing.js';
import { notifyAdministratorsOfLowStock } from './inventoryAlertService.js';

const IVA_RATE = 0.15;
function roundMoney(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

function normalizeSeatIds(payload) {
  const seatIds = new Set((payload.asientos || []).map((seat) => Number(seat.idAsiento)));
  if (payload.idAsiento) {
    seatIds.add(Number(payload.idAsiento));
  }
  return Array.from(seatIds).sort((left, right) => left - right);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function getFunctionContext(transaction, payload) {
  if (payload.idFuncion) {
    const request = new sql.Request(transaction);
    request.input('IdFuncion', sql.Int, payload.idFuncion);
    const result = await request.query(`
      SELECT TOP 1
        f.IdFuncion,
        f.IdPelicula,
        s.IdCine,
        s.TipoSala
      FROM Funciones f
      INNER JOIN Salas s ON s.IdSala = f.IdSala
      WHERE f.IdFuncion = @IdFuncion
    `);

    const record = result.recordset?.[0];
    if (!record) {
      throw new ApiError(404, 'La funcion seleccionada no existe.');
    }

    return {
      idFuncion: record.IdFuncion,
      idPelicula: record.IdPelicula,
      precioBoleto: roundMoney(getTicketPrice(record.TipoSala)),
      idCine: payload.idCine || record.IdCine,
    };
  }

  const request = new sql.Request(transaction);
  if (payload.idCine) {
    request.input('IdCine', sql.Int, payload.idCine);
  }

  const result = await request.query(`
    SELECT TOP 1 IdCine
    FROM Cines
    WHERE Estado = 1 ${payload.idCine ? 'AND IdCine = @IdCine' : ''}
    ORDER BY IdCine ASC
  `);
  const record = result.recordset?.[0];
  if (!record) {
    throw new ApiError(400, 'No hay cine activo para procesar la compra.');
  }

  return {
    idFuncion: null,
    precioBoleto: 0,
    idCine: record.IdCine,
  };
}

async function getDefaultCineId(transaction, requestedIdCine = null) {
  const request = new sql.Request(transaction);
  if (requestedIdCine) {
    request.input('IdCine', sql.Int, requestedIdCine);
  }

  const result = await request.query(`
    SELECT TOP 1 IdCine
    FROM Cines
    WHERE Estado = 1 ${requestedIdCine ? 'AND IdCine = @IdCine' : ''}
    ORDER BY IdCine ASC
  `);

  return result.recordset?.[0]?.IdCine || null;
}

async function loadCandyLine(transaction, item, index) {
  const idReferencia = Number(item?.idReferencia);
  const quantity = Number(item?.cantidad);
  if (
    !Number.isInteger(idReferencia) || idReferencia <= 0
    || !Number.isInteger(quantity) || quantity <= 0
    || !['producto', 'combo'].includes(item?.tipo)
  ) {
    throw new ApiError(400, 'Datos de dulceria invalidos.');
  }
  const request = new sql.Request(transaction);
  request.input(`IdReferencia${index}`, sql.Int, idReferencia);

  const result =
    item.tipo === 'producto'
      ? await request.query(`
          SELECT
            IdProducto AS idReferencia,
            NombreProducto AS nombre,
            PrecioActual AS precio,
            Stock AS stock
          FROM Producto WITH (UPDLOCK, ROWLOCK)
          WHERE IdProducto = @IdReferencia${index}
        `)
      : await request.query(`
          SELECT
            IdCombo AS idReferencia,
            NombreCombo AS nombre,
            PrecioFijo AS precio
          FROM Combo
          WHERE IdCombo = @IdReferencia${index} AND Estado = 1
        `);

  const record = result.recordset?.[0];
  if (!record) {
    throw new ApiError(404, `No se encontro el item de dulceria ${item.tipo}:${item.idReferencia}.`);
  }

  const promotion = await applyBestPromotion(transaction, item.tipo === 'producto' ? 'Producto' : 'Combo', idReferencia, record.precio);
  const unitPrice = roundMoney(promotion.precioUnitario);

  let componentes = [];
  if (item.tipo === 'combo') {
    const componentResult = await new sql.Request(transaction)
      .input('IdCombo', sql.Int, idReferencia)
      .query(`
        SELECT cd.IdProducto AS idProducto, cd.Cantidad AS cantidad,
          p.NombreProducto AS nombre, p.Stock AS stock
        FROM dbo.ComboDetalle cd INNER JOIN dbo.Producto p ON p.IdProducto=cd.IdProducto
        WHERE cd.IdCombo=@IdCombo
      `);
    componentes = componentResult.recordset || [];
    if (!componentes.length) {
      throw new ApiError(409, `Configura los productos que incluye el combo “${record.nombre}” antes de venderlo.`);
    }
  }

  return {
    ...item,
    nombre: record.nombre,
    precioUnitario: unitPrice,
    idPromocion: promotion.idPromocion,
    nombrePromocion: promotion.nombrePromocion,
    descuento: promotion.descuento,
    subtotalLinea: roundMoney(unitPrice * quantity),
    componentes,
  };
}

async function reserveCandyStock(transaction, candyLines) {
  const productQuantities = new Map();
  const addProduct = (idProducto, cantidad, nombre) => {
    const current = productQuantities.get(idProducto) || { cantidad: 0, nombre };
    current.cantidad += cantidad;
    productQuantities.set(idProducto, current);
  };
  for (const item of candyLines) {
    if (item.tipo === 'producto') addProduct(Number(item.idReferencia), Number(item.cantidad), item.nombre);
    for (const component of item.componentes || []) {
      addProduct(Number(component.idProducto), Number(component.cantidad) * Number(item.cantidad), component.nombre);
    }
  }

  const alerts = [];
  const movements = [];
  const thresholdResult = await new sql.Request(transaction).query(`
    SELECT COALESCE(TRY_CONVERT(int,Valor),${LOW_STOCK_THRESHOLD}) AS umbral
    FROM dbo.ConfiguracionSistema WHERE Clave='STOCK_ALERT_THRESHOLD'
  `).catch(() => ({ recordset: [] }));
  const threshold = Number(thresholdResult.recordset?.[0]?.umbral ?? LOW_STOCK_THRESHOLD);
  for (const [idProducto, item] of [...productQuantities.entries()].sort(([left], [right]) => left - right)) {
    const request = new sql.Request(transaction);
    request.input('IdProducto', sql.Int, idProducto);
    request.input('Cantidad', sql.Int, item.cantidad);
    const result = await request.query(`
      UPDATE Producto WITH (UPDLOCK, ROWLOCK)
      SET Stock = Stock - @Cantidad
      OUTPUT DELETED.Stock AS stockAnterior, INSERTED.Stock AS stockActual
      WHERE IdProducto = @IdProducto AND Stock >= @Cantidad
    `);

    const updated = result.recordset?.[0];
    if (!updated) {
      const stockRequest = new sql.Request(transaction);
      stockRequest.input('IdProducto', sql.Int, idProducto);
      const stockResult = await stockRequest.query(`SELECT Stock AS stock FROM Producto WHERE IdProducto = @IdProducto`);
      const available = stockResult.recordset?.[0]?.stock ?? 0;
      throw new ApiError(409, `Stock insuficiente para ${item.nombre}: disponibles ${available}, solicitados ${item.cantidad}.`);
    }

    movements.push({ idProducto, cantidad: item.cantidad, stockAnterior: updated.stockAnterior, stockNuevo: updated.stockActual });
    if (updated.stockAnterior > threshold && updated.stockActual <= threshold) {
      alerts.push({ nombre: item.nombre, stock: updated.stockActual });
    }
  }

  return { alerts, movements, threshold };
}

export const checkoutService = {
  async processTicketPurchase(payload) {
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);

    try {
      await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

      const seatIds = normalizeSeatIds(payload);
      const hasTickets = seatIds.length > 0 || Boolean(payload.idFuncion);
      const context = hasTickets
        ? await getFunctionContext(transaction, payload)
        : { idFuncion: null, precioBoleto: 0, idCine: await getDefaultCineId(transaction, payload.idCine) };

      if (hasTickets) {
        for (const [index, idAsiento] of seatIds.entries()) {
          const request = new sql.Request(transaction);
          request.input(`IdFuncion${index}`, sql.Int, context.idFuncion);
          request.input(`IdAsiento${index}`, sql.Int, idAsiento);
          const result = await request.query(`
            SELECT 1 AS ocupado
            FROM Boletos WITH (UPDLOCK, HOLDLOCK, ROWLOCK)
            WHERE IdFuncion = @IdFuncion${index} AND IdAsiento = @IdAsiento${index} AND EstadoBoleto <> 'EXPIRADO'
          `);

          if (result.recordset?.length) {
            throw new ApiError(409, 'Uno de los asientos seleccionados ya fue reservado.');
          }
        }
      }

      const candyLines = [];
      const candyItems = [...(payload.dulceria || [])].sort((left, right) => {
        if (left?.tipo !== right?.tipo) return left?.tipo === 'producto' ? -1 : 1;
        return Number(left?.idReferencia || 0) - Number(right?.idReferencia || 0);
      });
      for (const [index, item] of candyItems.entries()) {
        candyLines.push(await loadCandyLine(transaction, item, index));
      }
      const { alerts: lowStockAlerts, movements: stockMovements, threshold: stockThreshold } = await reserveCandyStock(transaction, candyLines);

      const ticketPromotion = seatIds.length
        ? await applyBestPromotion(transaction, 'Pelicula', context.idPelicula, context.precioBoleto)
        : { precioUnitario: 0, idPromocion: null };
      const subtotalBoletos = roundMoney(seatIds.length * ticketPromotion.precioUnitario);
      const subtotalDulceria = roundMoney(candyLines.reduce((sum, item) => sum + item.subtotalLinea, 0));
      const subtotal = roundMoney(subtotalBoletos + subtotalDulceria);
      const impuestos = roundMoney(subtotal * IVA_RATE);
      const total = roundMoney(subtotal + impuestos);
      const codigoReservaWeb = `CG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

      const invoiceRequest = new sql.Request(transaction);
      invoiceRequest.input('CodigoReservaWeb', sql.VarChar(100), codigoReservaWeb);
      invoiceRequest.input('IdCliente', sql.Int, payload.idCliente || null);
      invoiceRequest.input('IdUsuario', sql.Int, payload.idUsuario || null);
      invoiceRequest.input('IdCine', sql.Int, context.idCine || (await getDefaultCineId(transaction, payload.idCine)));
      invoiceRequest.input('IdMetodoPago', sql.Int, payload.idMetodoPago || 1);
      invoiceRequest.input('Subtotal', sql.Decimal(12, 2), subtotal);
      invoiceRequest.input('Impuestos', sql.Decimal(12, 2), impuestos);
      invoiceRequest.input('Total', sql.Decimal(12, 2), total);
      const invoice = await invoiceRequest.query(`
        INSERT INTO Factura
          (CodigoReservaWeb, IdCliente, IdUsuario, IdCine, IdMetodoPago, Subtotal, Impuestos, Total, Estado)
        OUTPUT INSERTED.IdFactura, INSERTED.CodigoReservaWeb, INSERTED.CodigoFacturaElectronica
        VALUES
          (@CodigoReservaWeb, @IdCliente, @IdUsuario, @IdCine, @IdMetodoPago, @Subtotal, @Impuestos, @Total, 'Pagada')
      `);

      const idFactura = invoice.recordset[0].IdFactura;
      const ticketCodes = [];

      if (hasTickets) {
        for (const [index, idAsiento] of seatIds.entries()) {
          const request = new sql.Request(transaction);
          request.input(`IdFuncion${index}`, sql.Int, context.idFuncion);
          request.input(`IdAsiento${index}`, sql.Int, idAsiento);
          request.input(`IdFactura${index}`, sql.Int, idFactura);
          request.input(`PrecioUnitario${index}`, sql.Decimal(10, 2), ticketPromotion.precioUnitario);
          request.input(`IdPromocion${index}`, sql.Int, ticketPromotion.idPromocion);
          const ticket = await request.query(`
            INSERT INTO Boletos (IdFuncion, IdAsiento, IdFactura, PrecioUnitario, IdPromocion)
            OUTPUT INSERTED.IdBoleto AS idBoleto, CONVERT(varchar(36), INSERTED.CodigoQR) AS codigoQR
            VALUES (@IdFuncion${index}, @IdAsiento${index}, @IdFactura${index}, @PrecioUnitario${index}, @IdPromocion${index})
          `);
          if (ticket.recordset?.[0]) ticketCodes.push(ticket.recordset[0]);
        }
      }

      for (const [index, item] of candyLines.entries()) {
        const request = new sql.Request(transaction);
        request.input(`IdFactura${index}`, sql.Int, idFactura);
        request.input(`IdProducto${index}`, sql.Int, item.tipo === 'producto' ? item.idReferencia : null);
        request.input(`IdCombo${index}`, sql.Int, item.tipo === 'combo' ? item.idReferencia : null);
        request.input(`Cantidad${index}`, sql.Int, item.cantidad);
        request.input(`PrecioUnitario${index}`, sql.Decimal(10, 2), item.precioUnitario);
        request.input(`SubtotalLinea${index}`, sql.Decimal(12, 2), item.subtotalLinea);
        request.input(`IdPromocion${index}`, sql.Int, item.idPromocion);
        await request.query(`
          INSERT INTO DetalleFactura
            (IdFactura, IdProducto, IdCombo, IdPromocion, Cantidad, PrecioUnitario, SubtotalLinea)
          VALUES
            (@IdFactura${index}, @IdProducto${index}, @IdCombo${index}, @IdPromocion${index}, @Cantidad${index}, @PrecioUnitario${index}, @SubtotalLinea${index})
        `);
      }

      for (const [index, movement] of stockMovements.entries()) {
        const request = new sql.Request(transaction);
        request.input(`Product${index}`, sql.Int, movement.idProducto);
        request.input(`Invoice${index}`, sql.Int, idFactura);
        request.input(`User${index}`, sql.Int, payload.idUsuario || null);
        request.input(`Quantity${index}`, sql.Int, movement.cantidad);
        request.input(`Before${index}`, sql.Int, movement.stockAnterior);
        request.input(`After${index}`, sql.Int, movement.stockNuevo);
        await request.query(`
          INSERT INTO dbo.MovimientoInventario(IdProducto,IdFactura,IdUsuario,Tipo,Cantidad,StockAnterior,StockNuevo)
          VALUES(@Product${index},@Invoice${index},@User${index},'VENTA',@Quantity${index},@Before${index},@After${index})
        `);
      }

      if (payload.idCliente) {
        const request = new sql.Request(transaction);
        request.input('IdCliente', sql.Int, payload.idCliente);
        request.input('Puntos', sql.Int, Math.max(10, Math.round(total)));
        await request.query(`
          UPDATE Cliente
          SET PuntosAcumulados = PuntosAcumulados + @Puntos
          WHERE IdCliente = @IdCliente
        `);
      }

      await transaction.commit();
      await notifyAdministratorsOfLowStock(pool, lowStockAlerts, stockThreshold);
      const ticketList = await Promise.all(ticketCodes.map(async (ticket) => ({
        ...ticket,
        qrDataUrl: await QRCode.toDataURL(`${env.clientOrigin.replace(/\/$/, '')}/boletos/${ticket.codigoQR}`, { margin: 1, width: 256 }),
      })));

      let correoEnviado = false;
      if (payload.correo) {
        try {
          const mailResult = await sendSmtpMail({
            to: payload.correo,
            subject: `Confirmacion Cinegold ${codigoReservaWeb}`,
            text: `Tu compra fue procesada. Reserva: ${codigoReservaWeb}. Total: C$ ${total.toFixed(2)}.`,
            html: `
              <div style="font-family:Arial,sans-serif;background:#050505;color:#ffffff;padding:24px">
                <h1 style="color:#d4af37;margin:0 0 16px">Cinegold</h1>
                <p>Tu compra fue procesada correctamente.</p>
                <p><strong>Reserva:</strong> ${escapeHtml(codigoReservaWeb)}</p>
                <p><strong>Factura:</strong> #${escapeHtml(idFactura)}</p>
                <p><strong>Total:</strong> C$ ${escapeHtml(total.toFixed(2))}</p>
                <p>Presenta este código QR en la entrada para validar tu compra.</p>
                ${ticketList.map((ticket) => `<img alt="Código QR de boleto" src="${ticket.qrDataUrl}" width="180" height="180" />`).join('')}
              </div>
            `,
          });
          correoEnviado = !mailResult.skipped;
        } catch {
          correoEnviado = false;
        }
      }

      return {
        processed: true,
        idFactura,
        codigoReservaWeb,
        subtotal,
        impuestos,
        total,
        boletos: ticketList,
        correoEnviado,
      };
    } catch (error) {
      if (transaction._aborted !== true) {
        try {
          await transaction.rollback();
        } catch {
          // The original error is more useful for the API response.
        }
      }

      throw error instanceof ApiError ? error : mapDatabaseError(error);
    }
  },
};

