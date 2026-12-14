const DEFAULT_TICKET_PRICES = {
  VIP: 240,
  IMAX: 260,
  '4DX': 280,
  REGULAR: 180,
};

export function getTicketPrice(roomType = '') {
  const normalized = String(roomType)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  if (/4\s?D\s?X|4DX/.test(normalized)) return DEFAULT_TICKET_PRICES['4DX'];
  if (/\bIMAX\b/.test(normalized)) return DEFAULT_TICKET_PRICES.IMAX;
  if (/\bVIP\b/.test(normalized)) return DEFAULT_TICKET_PRICES.VIP;
  return DEFAULT_TICKET_PRICES.REGULAR;
}
