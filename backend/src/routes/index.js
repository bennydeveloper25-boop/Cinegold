import { Router } from 'express';
import { analyticsController } from '../controllers/analyticsController.js';
import { adminController } from '../controllers/adminController.js';
import { authController } from '../controllers/authController.js';
import { catalogController } from '../controllers/catalogController.js';
import { checkoutController } from '../controllers/checkoutController.js';
import { contactController } from '../controllers/contactController.js';
import { reservationController } from '../controllers/reservationController.js';
import { featureController } from '../controllers/featureController.js';
import { checkoutService } from '../services/checkoutService.js';
import { uploadController } from '../controllers/uploadController.js';
import { requireAuth, requirePermission, requireRole } from '../middlewares/authMiddleware.js';
import { convertUploadedImageToWebp, uploadImage } from '../middlewares/uploadWebp.js';
import { validate } from '../middlewares/validaotr.js';
import { cinegoldPlusActivationSchema } from '../validators/authSchemas.js';
import {
  comboUpsertSchema,
  functionUpsertSchema,
  movieUpsertSchema,
  productUpsertSchema,
  promotionUpsertSchema,
  roomSeatLayoutSchema,
  roomSeatParamsSchema,
} from '../validators/adminSchemas.js';
import { checkoutSchema } from '../validators/checkoutSchemas.js';
import { contactSchema } from '../validators/contactSchemas.js';
import {
  cashierPaymentSchema,
  draftSchema,
  paymentSessionSchema,
  reportSchema,
  reservationLookupSchema,
  reservationSchema,
  reviewSchema,
  scanTicketSchema,
  staffCreateSchema,
  staffRoleSchema,
  staffStatusSchema,
  stockThresholdSchema,
  comboComponentsSchema,
} from '../validators/featureSchemas.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const readDashboard = [requireAuth, requirePermission('Dashboard', 'Leer')];
const manageDashboard = [requireAuth, requirePermission('Dashboard', 'Gestionar')];
const reportDashboard = [requireAuth, requirePermission('Dashboard', 'Reportar')];
const createDashboard = [requireAuth, requirePermission('Dashboard', 'Crear')];
const updateDashboard = [requireAuth, requirePermission('Dashboard', 'Actualizar')];
const deleteDashboard = [requireAuth, requirePermission('Dashboard', 'Eliminar')];
const readTaquilla = [requireAuth, requirePermission('Taquilla', 'Leer')];
const createTaquilla = [requireAuth, requirePermission('Taquilla', 'Crear')];
const manageTaquilla = [requireAuth, requirePermission('Taquilla', 'Gestionar')];

router.get('/peliculas', catalogController.movies);
router.get('/peliculas/destacadas', catalogController.featuredMovies);
router.get('/peliculas/cartelera', catalogController.cartelera);
router.get('/peliculas/preventa', catalogController.upcomingMovies);
router.get('/peliculas/:idPelicula', catalogController.movie);
router.get('/funciones', catalogController.showtimes);
router.get('/peliculas/:idPelicula/funciones', catalogController.movieShowtimes);
router.get('/funciones/:idFuncion/asientos', catalogController.seats);
router.get('/peliculas/:idPelicula/resenas', featureController.reviews);
router.post('/peliculas/:idPelicula/resenas', requireAuth, validate(reviewSchema), featureController.createReview);
router.get('/promociones', catalogController.promotions);
router.get('/membresias', catalogController.memberships);
router.get('/generos', catalogController.genres);
router.get('/combos', catalogController.combos);
router.get('/informacion', catalogController.information);

router.post('/contacto', validate(contactSchema), contactController.create);
router.post('/cinegold-plus/activar', validate(cinegoldPlusActivationSchema), authController.activateCinegoldPlus);

router.get('/reservas', requireAuth, reservationController.history);
router.post('/reservas', requireAuth, validate(reservationSchema), featureController.createReservation);
router.get('/boletos/mis-boletos', requireAuth, featureController.myTickets);
router.get('/boletos/mis-pedidos', requireAuth, featureController.myOrders);
router.get('/boletos/:codigoQR', featureController.ticketByCode);
router.get('/carrito', requireAuth, featureController.getDraft);
router.put('/carrito', requireAuth, validate(draftSchema), featureController.saveDraft);
router.post('/pagos/checkout', requireAuth, validate(paymentSessionSchema), featureController.createPaymentSession);
router.get('/pagos/disponibilidad', featureController.paymentAvailability);
router.get('/pagos/sesion/:sessionId', requireAuth, featureController.paymentStatus);
router.get('/admin/reportes', ...reportDashboard, validate(reportSchema), featureController.report);
router.get('/admin/inventario/umbral', ...manageDashboard, requirePermission('Inventario','Leer'), featureController.stockThreshold);
router.put('/admin/inventario/umbral', ...updateDashboard, requirePermission('Inventario','Actualizar'), validate(stockThresholdSchema), featureController.setStockThreshold);
router.get('/admin/inventario/movimientos', ...manageDashboard, requirePermission('Inventario','Leer'), featureController.inventoryMovements);
router.get('/admin/combos/:idCombo/componentes', ...manageDashboard, requirePermission('Inventario','Leer'), featureController.comboComponents);
router.put('/admin/combos/:idCombo/componentes', ...updateDashboard, requirePermission('Inventario','Actualizar'), validate(comboComponentsSchema), featureController.saveComboComponents);
router.get('/admin/usuarios', ...manageDashboard, requirePermission('Usuarios','Leer'), featureController.users);
router.get('/admin/roles', ...manageDashboard, requirePermission('Usuarios','Leer'), featureController.roles);
router.post('/admin/usuarios', ...createDashboard, requirePermission('Usuarios','Crear'), validate(staffCreateSchema), featureController.createUser);
router.put('/admin/usuarios/:idUsuario/rol', ...updateDashboard, requirePermission('Usuarios','Actualizar'), validate(staffRoleSchema), featureController.assignRole);
router.put('/admin/usuarios/:idUsuario/estado', ...updateDashboard, requirePermission('Usuarios','Actualizar'), validate(staffStatusSchema), featureController.setUserActive);
router.post('/taquilla/reservas/buscar', ...readTaquilla, validate(reservationLookupSchema), featureController.lookupReservation);
router.post('/taquilla/reservas/:codigo/pagar', ...manageTaquilla, validate(cashierPaymentSchema), featureController.settleReservation);
router.post('/taquilla/boletos/escaneo', ...manageTaquilla, validate(scanTicketSchema), featureController.scanTicket);
router.post('/taquilla/ventas', ...createTaquilla, validate(checkoutSchema), asyncHandler(async (req, res) => {
  const sale = await checkoutService.processTicketPurchase({
    ...req.validated.body,
    idUsuario: Number(req.auth.id),
    idCliente: null,
  });
  res.status(201).json({ data: sale });
}));
router.get('/taquilla/metodos-pago', ...readTaquilla, featureController.paymentMethods);
router.get('/admin/dashboard/ventas-mensuales', ...reportDashboard, analyticsController.monthlySales);
router.get('/admin/metrics', ...reportDashboard, analyticsController.metrics);

router.get('/admin/peliculas', ...manageDashboard, adminController.movies);
router.post('/admin/peliculas', ...createDashboard, validate(movieUpsertSchema), adminController.createMovie);
router.put('/admin/peliculas/:idPelicula', ...updateDashboard, validate(movieUpsertSchema), adminController.updateMovie);
router.delete('/admin/peliculas/:idPelicula', ...deleteDashboard, adminController.deleteMovie);

router.get('/admin/productos', ...manageDashboard, adminController.products);
router.post('/admin/productos', ...createDashboard, validate(productUpsertSchema), adminController.createProduct);
router.put('/admin/productos/:idProducto', ...updateDashboard, validate(productUpsertSchema), adminController.updateProduct);
router.delete('/admin/productos/:idProducto', ...deleteDashboard, adminController.deleteProduct);

router.get('/admin/combos', ...manageDashboard, adminController.combos);
router.post('/admin/combos', ...createDashboard, validate(comboUpsertSchema), adminController.createCombo);
router.put('/admin/combos/:idCombo', ...updateDashboard, validate(comboUpsertSchema), adminController.updateCombo);
router.delete('/admin/combos/:idCombo', ...deleteDashboard, adminController.deleteCombo);

router.get('/admin/promociones', ...manageDashboard, adminController.promotions);
router.post('/admin/promociones', ...createDashboard, validate(promotionUpsertSchema), adminController.createPromotion);
router.put('/admin/promociones/:idPromocion', ...updateDashboard, validate(promotionUpsertSchema), adminController.updatePromotion);
router.delete('/admin/promociones/:idPromocion', ...deleteDashboard, adminController.deletePromotion);

router.get('/admin/funciones', ...manageDashboard, adminController.functions);
router.get('/admin/salas', ...manageDashboard, adminController.rooms);
router.get('/admin/salas/:idSala/asientos', requireAuth, requireRole('Administrador'), validate(roomSeatParamsSchema), adminController.roomSeatLayout);
router.put('/admin/salas/:idSala/asientos', requireAuth, requireRole('Administrador'), validate(roomSeatLayoutSchema), adminController.saveRoomSeatLayout);
router.post('/admin/funciones', ...createDashboard, validate(functionUpsertSchema), adminController.createFunction);
router.put('/admin/funciones/:idFuncion', ...updateDashboard, validate(functionUpsertSchema), adminController.updateFunction);
router.delete('/admin/funciones/:idFuncion', ...deleteDashboard, adminController.deleteFunction);

router.post(
  '/admin/uploads/imagenes',
  ...updateDashboard,
  uploadImage,
  convertUploadedImageToWebp,
  uploadController.image,
);

export default router;
