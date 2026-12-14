import { asyncHandler } from '../utils/asyncHandler.js';
import { featureService } from '../services/featureService.js';
import { staffService } from '../services/staffService.js';

export const featureController = {
  createReservation: asyncHandler(async (req, res) => res.status(201).json({ data: await featureService.createReservation(req.auth, req.validated.body) })),
  myTickets: asyncHandler(async (req, res) => res.json({ data: await featureService.myTickets(req.auth) })),
  myOrders: asyncHandler(async (req, res) => res.json({ data: await featureService.myOrders(req.auth) })),
  ticketByCode: asyncHandler(async (req, res) => res.json({ data: await featureService.ticketByCode(req.params.codigoQR) })),
  lookupReservation: asyncHandler(async (req, res) => res.json({ data: await featureService.lookupReservation(req.auth, req.validated.body.codigo) })),
  settleReservation: asyncHandler(async (req, res) => res.json({ data: await featureService.settleReservation(req.auth, req.params.codigo, req.validated.body) })),
  scanTicket: asyncHandler(async (req, res) => res.json({ data: await featureService.scanTicket(req.auth, req.validated.body.codigoQR) })),
  reviews: asyncHandler(async (req, res) => res.json({ data: await featureService.listReviews(req.params.idPelicula) })),
  createReview: asyncHandler(async (req, res) => res.status(201).json({ data: await featureService.createReview(req.auth, req.params.idPelicula, req.validated.body) })),
  getDraft: asyncHandler(async (req, res) => res.json({ data: await featureService.getDraft(req.auth) })),
  saveDraft: asyncHandler(async (req, res) => res.json({ data: await featureService.saveDraft(req.auth, req.validated.body) })),
  report: asyncHandler(async (req, res) => res.json({ data: await featureService.report(req.validated.query.desde, req.validated.query.hasta) })),
  createPaymentSession: asyncHandler(async (req, res) => res.json({ data: await featureService.createPaymentSession(req.auth, req.validated.body.codigoReserva) })),
  paymentStatus: asyncHandler(async (req, res) => res.json({ data: await featureService.paymentStatus(req.auth, req.params.sessionId) })),
  paymentWebhook: asyncHandler(async (req, res) => res.json(await featureService.processStripeWebhook(req.body, req.headers['stripe-signature']))),
  pagaditoWebhook: asyncHandler(async (req, res) => res.json(await featureService.processPagaditoWebhook(req.body, req.headers))),
  users: asyncHandler(async (_req, res) => res.json({ data: await staffService.listUsers() })),
  roles: asyncHandler(async (_req, res) => res.json({ data: await staffService.listRoles() })),
  createUser: asyncHandler(async (req, res) => res.status(201).json({ data: await staffService.createUser(req.validated.body) })),
  assignRole: asyncHandler(async (req, res) => res.json({ data: await staffService.assignRole(req.params.idUsuario, req.validated.body.idRol) })),
  setUserActive: asyncHandler(async (req, res) => res.json({ data: await staffService.setActive(req.params.idUsuario, req.validated.body.activo) })),
  paymentMethods: asyncHandler(async (_req, res) => res.json({ data: await featureService.paymentMethods() })),
  paymentAvailability: asyncHandler(async (_req, res) => res.json({ data: { disponible: featureService.paymentAvailability() } })),
  stockThreshold: asyncHandler(async (_req, res) => res.json({ data: { umbral: await featureService.stockThreshold() } })),
  setStockThreshold: asyncHandler(async (req, res) => res.json({ data: await featureService.setStockThreshold(req.auth, req.validated.body.umbral) })),
  inventoryMovements: asyncHandler(async (_req, res) => res.json({ data: await featureService.inventoryMovements() })),
  comboComponents: asyncHandler(async (req, res) => res.json({ data: await featureService.comboComponents(req.params.idCombo) })),
  saveComboComponents: asyncHandler(async (req, res) => res.json({ data: await featureService.replaceComboComponents(req.params.idCombo, req.validated.body.componentes) })),
};
