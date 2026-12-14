import crypto from 'node:crypto';
import { ApiError } from '../utils/ApiError.js';

let cachedCertificate = null;
let cachedCertificateUrl = '';
let certificateExpiresAt = 0;

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function getCertificate(url) {
  const now = Date.now();
  if (cachedCertificate && cachedCertificateUrl === url && certificateExpiresAt > now) return cachedCertificate;
  let response;
  try { response = await fetch(url, { signal: AbortSignal.timeout(10000) }); }
  catch { throw new ApiError(502, 'No se pudo obtener el certificado de firma de Pagadito.'); }
  let finalUrl;
  try { finalUrl = new URL(response.url || url); } catch { throw new ApiError(502, 'No se pudo validar el certificado de firma de Pagadito.'); }
  if (!response.ok || finalUrl.protocol !== 'https:' || !(finalUrl.hostname === 'pagadito.com' || finalUrl.hostname.endsWith('.pagadito.com'))) {
    throw new ApiError(502, 'No se pudo validar el certificado de firma de Pagadito.');
  }
  const certificate = new crypto.X509Certificate(await response.text());
  cachedCertificate = certificate.publicKey;
  cachedCertificateUrl = url;
  certificateExpiresAt = now + 6 * 60 * 60 * 1000;
  return cachedCertificate;
}

export async function verifyPagaditoWebhook(rawBody, headers, wsk) {
  if (!wsk || !Buffer.isBuffer(rawBody)) throw new ApiError(400, 'Notificación de pago incompleta.');
  const signature = String(headers['pagadito-signature'] || '');
  const algorithm = String(headers['pagadito-auth-algo'] || '').toLowerCase();
  const certUrl = String(headers['pagadito-cert-url'] || '');
  const notificationId = String(headers['pagadito-notification-id'] || '');
  const timestamp = String(headers['pagadito-notification-timestamp'] || '');
  if (!signature || !algorithm.includes('sha256') || !notificationId || !timestamp) throw new ApiError(400, 'Firma de notificación Pagadito incompleta.');
  let parsedCertificateUrl;
  try { parsedCertificateUrl = new URL(certUrl); } catch { throw new ApiError(400, 'Certificado de firma no válido.'); }
  if (parsedCertificateUrl.protocol !== 'https:' || !(parsedCertificateUrl.hostname === 'pagadito.com' || parsedCertificateUrl.hostname.endsWith('.pagadito.com'))) {
    throw new ApiError(400, 'Certificado de firma no confiable.');
  }
  const timestampMs = Date.parse(timestamp);
  if (!Number.isFinite(timestampMs) || Math.abs(Date.now() - timestampMs) > 15 * 60 * 1000) throw new ApiError(400, 'La fecha de la notificación Pagadito no es válida o expiró.');
  let event;
  try { event = JSON.parse(rawBody.toString('utf8')); } catch { throw new ApiError(400, 'El evento Pagadito no contiene JSON válido.'); }
  if (!event?.id || !event?.resource?.ern) throw new ApiError(400, 'El evento Pagadito no contiene una transacción.');
  const signed = `${notificationId}|${timestamp}|${event.id}|${crc32(rawBody)}|${wsk}`;
  const decodedSignature = Buffer.from(signature, 'base64');
  if (!decodedSignature.length || decodedSignature.toString('base64').replace(/=+$/, '') !== signature.replace(/=+$/, '')) {
    throw new ApiError(400, 'Firma Pagadito inválida.');
  }
  const publicKey = await getCertificate(parsedCertificateUrl.toString());
  if (!crypto.verify('sha256', Buffer.from(signed), publicKey, decodedSignature)) throw new ApiError(400, 'Firma Pagadito inválida.');
  return event;
}
