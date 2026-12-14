import { apiClient } from './apiClient.js';

export async function reserveSeats(idFuncion, asientos, dulceria = []) {
  const payload = await apiClient.post('/reservas', {
    idFuncion: idFuncion ? Number(idFuncion) : null,
    asientos: asientos.map((seat) => Number(seat.idAsiento ?? seat)),
    dulceria: dulceria.map((item) => ({ idReferencia: Number(item.idReferencia), tipo: item.tipo || 'producto', cantidad: Number(item.cantidad) })),
  });
  return payload?.data;
}
export async function fetchMyOrders() {
  const payload = await apiClient.get('/boletos/mis-pedidos');
  return payload?.data || [];
}
export async function fetchMyTickets() {
  const payload = await apiClient.get('/boletos/mis-boletos');
  return payload?.data || [];
}
export async function fetchTicketByCode(code) {
  const payload = await apiClient.get(`/boletos/${encodeURIComponent(code)}`);
  return payload?.data;
}
export async function fetchReviews(idPelicula) {
  const payload = await apiClient.get(`/peliculas/${idPelicula}/resenas`);
  return payload?.data || { promedio: 0, cantidad: 0, comentarios: [] };
}
export async function submitReview(idPelicula, body) {
  const payload = await apiClient.post(`/peliculas/${idPelicula}/resenas`, body);
  return payload?.data;
}
export async function fetchReport(desde, hasta) {
  const payload = await apiClient.get(`/admin/reportes?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`);
  return payload?.data;
}
export async function fetchUsers() {
  const payload = await apiClient.get('/admin/usuarios');
  return payload?.data || [];
}
export async function fetchRoles() {
  const payload = await apiClient.get('/admin/roles');
  return payload?.data || [];
}
export async function createStaff(body) {
  const payload = await apiClient.post('/admin/usuarios', body);
  return payload?.data;
}
export async function assignStaffRole(id, idRol) {
  const payload = await apiClient.put(`/admin/usuarios/${id}/rol`, { idRol: Number(idRol) });
  return payload?.data;
}
export async function setStaffActive(id, activo) {
  const payload = await apiClient.put(`/admin/usuarios/${id}/estado`, { activo: Boolean(activo) });
  return payload?.data;
}
export async function lookupReservation(codigo) {
  const payload = await apiClient.post('/taquilla/reservas/buscar', { codigo });
  return payload?.data;
}
export async function settleReservation(codigo, metodo) {
  const payload = await apiClient.post(`/taquilla/reservas/${encodeURIComponent(codigo)}/pagar`, { metodo });
  return payload?.data;
}
export async function scanTicket(codigoQR) {
  const payload = await apiClient.post('/taquilla/boletos/escaneo', { codigoQR });
  return payload?.data;
}
export async function startHostedPayment(codigoReserva) {
  const payload = await apiClient.post('/pagos/checkout', { codigoReserva });
  return payload?.data;
}
export async function fetchPaymentAvailability() {
  const payload = await apiClient.get('/pagos/disponibilidad');
  return Boolean(payload?.data?.disponible);
}
export async function fetchPaymentStatus(sessionId) {
  const payload = await apiClient.get(`/pagos/sesion/${encodeURIComponent(sessionId)}`);
  return payload?.data;
}
export async function fetchPaymentMethods() {
  const payload = await apiClient.get('/taquilla/metodos-pago');
  return payload?.data || [];
}
export async function fetchStockThreshold() {
  const payload = await apiClient.get('/admin/inventario/umbral');
  return Number(payload?.data?.umbral ?? 10);
}
export async function saveStockThreshold(umbral) {
  const payload = await apiClient.put('/admin/inventario/umbral', { umbral: Number(umbral) });
  return payload?.data;
}
export async function fetchInventoryMovements() {
  const payload = await apiClient.get('/admin/inventario/movimientos');
  return payload?.data || [];
}
export async function fetchComboComponents(idCombo) {
  const payload = await apiClient.get(`/admin/combos/${idCombo}/componentes`);
  return payload?.data || [];
}
export async function saveComboComponents(idCombo, componentes) {
  const payload = await apiClient.put(`/admin/combos/${idCombo}/componentes`, { componentes });
  return payload?.data;
}
export async function createCashierSale(body) {
  const payload = await apiClient.post('/taquilla/ventas', body);
  return payload?.data;
}
