import { z } from 'zod';

const empty = z.object({});
export const reservationSchema = z.object({
  body: z.object({
    idFuncion: z.coerce.number().int().positive().nullable().optional(),
    asientos: z.array(z.coerce.number().int().positive()).max(12).default([]),
    dulceria: z.array(z.object({
      idReferencia: z.coerce.number().int().positive(),
      tipo: z.enum(['producto','combo']).default('producto'),
      cantidad: z.coerce.number().int().positive(),
    })).max(50).default([]),
  }).refine((value) => value.asientos.length > 0 || value.dulceria.length > 0, 'Selecciona boletos o productos de dulcería.')
    .refine((value) => value.asientos.length === 0 || Boolean(value.idFuncion), 'Selecciona la función de los boletos.'),
  params: empty, query: empty,
});
export const reviewSchema = z.object({
  body: z.object({ calificacion: z.coerce.number().int().min(1).max(5), comentario: z.string().trim().min(2).max(2000) }),
  params: empty, query: empty,
});
export const reservationLookupSchema = z.object({
  body: z.object({ codigo: z.string().trim().min(5).max(100) }), params: empty, query: empty,
});
export const cashierPaymentSchema = z.object({
  body: z.object({ metodo: z.enum(['Efectivo', 'Tarjeta', 'Transferencia']) }), params: empty, query: empty,
});
export const scanTicketSchema = z.object({
  body: z.object({ codigoQR: z.string().trim().min(8).max(50) }), params: empty, query: empty,
});
export const draftSchema = z.object({
  body: z.object({ movie: z.any().nullable().optional(), function: z.any().nullable().optional(), seats: z.array(z.any()).max(12).optional(), candy: z.array(z.any()).max(50).optional() }),
  params: empty, query: empty,
});
export const reportSchema = z.object({
  body: empty, params: empty,
  query: z.object({ desde: z.string().date(), hasta: z.string().date() }).refine((value) => value.desde <= value.hasta, 'La fecha inicial debe ser anterior a la fecha final.'),
});
export const paymentSessionSchema = z.object({
  body: z.object({ codigoReserva: z.string().trim().min(5).max(100) }), params: empty, query: empty,
});
export const staffCreateSchema = z.object({
  body: z.object({ nombreUsuario: z.string().trim().min(2).max(50), correo: z.string().email().max(100), password: z.string().min(10).max(128), idRol: z.coerce.number().int().positive() }),
  params: empty, query: empty,
});
export const staffRoleSchema = z.object({
  body: z.object({ idRol: z.coerce.number().int().positive() }), params: empty, query: empty,
});
export const staffStatusSchema = z.object({
  body: z.object({ activo: z.boolean() }), params: empty, query: empty,
});
export const stockThresholdSchema = z.object({
  body: z.object({ umbral: z.coerce.number().int().min(0).max(100000) }), params: empty, query: empty,
});
export const comboComponentsSchema = z.object({
  body: z.object({ componentes: z.array(z.object({ idProducto: z.coerce.number().int().positive(), cantidad: z.coerce.number().int().positive() })).max(100) }),
  params: empty, query: empty,
});
