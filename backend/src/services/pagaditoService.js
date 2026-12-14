import { ApiError } from '../utils/ApiError.js';

const XML_ESCAPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const xmlEscape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => XML_ESCAPE[character]);
const xmlUnescape = (value) => String(value ?? '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&amp;/g, '&');

function decodeReturn(body) {
  const match = String(body || '').match(/<(?:[\w.-]+:)?return\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?return>/i);
  if (!match) throw new ApiError(502, 'Pagadito devolvió una respuesta no reconocida.');
  const decoded = xmlUnescape(match[1]);
  try { return JSON.parse(decoded); }
  catch { throw new ApiError(502, 'Pagadito devolvió una respuesta no válida.'); }
}

async function requestWspg(operation, parameters, sandbox) {
  const endpoint = sandbox
    ? 'https://sandbox.pagadito.com/comercios/wspg/charges.php'
    : 'https://comercios.pagadito.com/wspg/charges.php';
  const content = parameters.map(([name, value]) => `<${name} xsi:type="xsd:string">${xmlEscape(value)}</${name}>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:wspg="urn:wspg" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"><soapenv:Body><wspg:${operation} soapenv:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">${content}</wspg:${operation}></soapenv:Body></soapenv:Envelope>`;
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/xml; charset=utf-8', SOAPAction: `"urn:ws#${operation}"` },
      body: xml,
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ApiError(502, 'No se pudo conectar con Pagadito.');
  }
  const body = await response.text();
  if (!response.ok) throw new ApiError(502, 'Pagadito no está disponible en este momento.');
  const result = decodeReturn(body);
  if (!String(result?.code || '').startsWith('PG1')) {
    throw new ApiError(502, result?.message || 'Pagadito rechazó la solicitud.');
  }
  return result;
}

export const pagaditoService = {
  async createHostedPayment({ uid, wsk, sandbox, reference, amount, currency = 'NIO', description, productUrl }) {
    if (!uid || !wsk) throw new ApiError(503, 'Configura las credenciales de comercio de Pagadito.');
    const connection = await requestWspg('connect', [['uid', uid], ['wsk', wsk], ['format_return', 'json']], sandbox);
    if (connection.code !== 'PG1001' || !connection.value) throw new ApiError(502, connection.message || 'No se pudo validar la conexión con Pagadito.');
    const details = [{
      quantity: 1,
      description: String(description || `Reserva Cinegold ${reference}`).slice(0, 250),
      price: Number(amount).toFixed(2),
      url_product: String(productUrl || '').slice(0, 500),
    }];
    const result = await requestWspg('exec_trans', [
      ['token', connection.value], ['ern', reference], ['amount', Number(amount).toFixed(2)],
      ['details', JSON.stringify(details)], ['format_return', 'json'], ['currency', currency], ['custom_params', JSON.stringify({ codigoReserva: reference })],
    ], sandbox);
    if (result.code !== 'PG1002' || !result.value) throw new ApiError(502, result.message || 'No se pudo iniciar el pago en Pagadito.');
    let url;
    try { url = new URL(result.value); } catch { throw new ApiError(502, 'Pagadito devolvió un enlace de pago inválido.'); }
    if (url.protocol !== 'https:' || !(url.hostname === 'pagadito.com' || url.hostname.endsWith('.pagadito.com'))) throw new ApiError(502, 'Pagadito devolvió un destino de pago no confiable.');
    return { url: url.toString() };
  },
};
