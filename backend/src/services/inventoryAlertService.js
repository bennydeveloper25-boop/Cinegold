import { sendSmtpMail } from './mailerService.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export async function notifyAdministratorsOfLowStock(pool, alerts, threshold = 10) {
  if (!alerts.length) return;
  try {
    const result = await pool.request().query(`
      SELECT DISTINCT u.Correo AS correo
      FROM Usuario u
      INNER JOIN UsuarioRol ur ON ur.IdUsuario = u.IdUsuario
      INNER JOIN Rol r ON r.IdRol = ur.IdRol
      WHERE u.Estado = 1 AND ISNULL(r.Estado, 1) = 1
        AND r.NombreRol = 'Administrador'
        AND NULLIF(LTRIM(RTRIM(u.Correo)), '') IS NOT NULL
    `);
    const recipients = result.recordset?.map((row) => row.correo).filter(Boolean) || [];
    if (!recipients.length) return;
    const items = alerts.map((item) => `• ${item.nombre}: ${item.stock} unidades`).join('\n');
    await Promise.allSettled(recipients.map((to) => sendSmtpMail({
      to,
      subject: 'Cinegold: alerta de inventario de dulcería',
      text: `Los siguientes productos alcanzaron el umbral de ${threshold} unidades o menos:\n${items}`,
      html: `<div style="font-family:Arial,sans-serif"><h2>Alerta de inventario Cinegold</h2><p>Productos con ${threshold} unidades o menos:</p><ul>${alerts.map((item) => `<li>${escapeHtml(item.nombre)}: ${item.stock} unidades</li>`).join('')}</ul></div>`,
    })));
  } catch (error) {
    console.error('[inventory:low-stock-alert]', error?.message || error);
  }
}
