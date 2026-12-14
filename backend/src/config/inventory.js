const rawThreshold = String(process.env.CINEGOLD_STOCK_ALERT_THRESHOLD || '').trim();
const configuredThreshold = rawThreshold ? Number(rawThreshold) : Number.NaN;

export const LOW_STOCK_THRESHOLD = Number.isInteger(configuredThreshold) && configuredThreshold >= 0
  ? configuredThreshold
  : 10;
