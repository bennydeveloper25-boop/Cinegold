import bcrypt from 'bcryptjs';
import { queryDatabase } from '../db/request.js';
import { mapDatabaseError } from '../utils/dbErrors.js';
import { signToken } from '../utils/token.js';
import { ApiError } from '../utils/ApiError.js';

function normalizeRoles(record) {
  if (record.roles) {
    return String(record.roles)
      .split(',')
      .map((role) => role.trim())
      .filter(Boolean);
  }

  if (record.tipoCuenta === 'Cliente') return ['Cliente'];
  return [];
}

export const authService = {
  async registerClient(payload) {
    try {
      const correo = String(payload.correo || '').trim().toLowerCase();
      const staffAccount = await queryDatabase(`
        SELECT TOP 1 IdUsuario AS idUsuario
        FROM dbo.Usuario
        WHERE LOWER(LTRIM(RTRIM(Correo))) = @Correo
      `, { Correo: { type: 'varchar', length: 100, value: correo } });
      if (staffAccount.recordset?.length) {
        throw new ApiError(409, 'Ese correo ya pertenece a una cuenta del personal. Inicia sesión con ella o usa otro correo para tu cuenta de cliente.');
      }

      const regularType = await queryDatabase(`
        SELECT TOP 1 IdTipoCliente AS idTipoCliente
        FROM dbo.TipoCliente
        WHERE NombreTipo = 'Regular'
      `);
      const idTipoCliente = regularType.recordset?.[0]?.idTipoCliente;
      if (!idTipoCliente) throw new ApiError(500, 'Falta configurar el tipo de cliente Regular.');

      const clientPayload = {
        ...payload,
        correo,
        identificacion: String(payload.identificacion || '').trim() || null,
        nickname: String(payload.nickname || '').trim() || null,
        apellido: String(payload.apellido || '').trim() || null,
        telefono: String(payload.telefono || '').trim() || null,
      };
      const passwordHash = await bcrypt.hash(payload.password, 12);
      const result = await queryDatabase(
        `
          INSERT INTO Cliente
            (Identificacion, Nombre, Apellido, Nickname, Correo, Telefono, PasswordHash, IdTipoCliente)
          OUTPUT INSERTED.IdCliente AS idCliente
          VALUES
            (@Identificacion, @Nombre, @Apellido, @Nickname, @Correo, @Telefono, @PasswordHash, @IdTipoCliente)
        `,
        {
          Identificacion: { type: 'varchar', length: 50, value: clientPayload.identificacion },
          Nombre: { type: 'varchar', length: 100, value: String(clientPayload.nombre || '').trim() },
          Apellido: { type: 'varchar', length: 100, value: clientPayload.apellido },
          Nickname: { type: 'varchar', length: 150, value: clientPayload.nickname },
          Correo: { type: 'varchar', length: 100, value: clientPayload.correo },
          Telefono: { type: 'varchar', length: 20, value: clientPayload.telefono },
          PasswordHash: { type: 'varchar', length: 256, value: passwordHash },
          IdTipoCliente: { type: 'int', value: idTipoCliente },
        },
      );

      return {
        idCliente: result.recordset?.[0]?.idCliente,
      };
    } catch (error) {
      throw error instanceof ApiError ? error : mapDatabaseError(error);
    }
  },

  async activateCinegoldPlus(payload) {
    throw new ApiError(
      503,
      'La activación automática de Cinegold Plus todavía no valida compras ni códigos de recibo. Tu contraseña y categoría no fueron modificadas. Puedes usar una cuenta Cliente para reservar y pagar normalmente.',
    );
  },

  async login(payload) {
    try {
      const correoNormalizado = String(payload.correo || '').trim().toLowerCase();
      const lock = await queryDatabase(
        `SELECT BloqueadoHasta FROM dbo.IntentoAutenticacion WHERE CorreoNormalizado = @Correo AND BloqueadoHasta > SYSUTCDATETIME()`,
        { Correo: { type: 'varchar', length: 100, value: correoNormalizado } },
      );
      const bloqueadoHasta = lock.recordset?.[0]?.BloqueadoHasta;
      if (bloqueadoHasta) {
        const minutos = Math.max(1, Math.ceil((new Date(bloqueadoHasta).getTime() - Date.now()) / 60000));
        throw new ApiError(423, `Cuenta bloqueada temporalmente. Intenta de nuevo en ${minutos} minuto(s).`);
      }

      const result = await queryDatabase(
        `
          SELECT TOP (1) cuenta.tipoCuenta, cuenta.id, cuenta.nombre, cuenta.correo, cuenta.passwordHash, cuenta.roles
          FROM (
            SELECT
              'Usuario' AS tipoCuenta,
              u.IdUsuario AS id,
              u.NombreUsuario AS nombre,
              u.Correo AS correo,
              u.PasswordHash AS passwordHash,
              STRING_AGG(r.NombreRol, ',') AS roles,
              0 AS prioridad
            FROM Usuario u
            LEFT JOIN UsuarioRol ur ON ur.IdUsuario = u.IdUsuario
            LEFT JOIN Rol r ON r.IdRol = ur.IdRol
            WHERE LOWER(LTRIM(RTRIM(u.Correo))) = @Correo AND u.Estado = 1
            GROUP BY u.IdUsuario, u.NombreUsuario, u.Correo, u.PasswordHash
            UNION ALL
            SELECT
              'Cliente' AS tipoCuenta,
              c.IdCliente AS id,
              CONCAT(c.Nombre, ' ', COALESCE(c.Apellido, '')) AS nombre,
              c.Correo AS correo,
              c.PasswordHash AS passwordHash,
              'Cliente' AS roles,
              1 AS prioridad
            FROM Cliente c
            WHERE LOWER(LTRIM(RTRIM(c.Correo))) = @Correo AND c.PasswordHash IS NOT NULL
          ) AS cuenta
          ORDER BY cuenta.prioridad ASC
        `,
        {
          Correo: { type: 'varchar', length: 100, value: correoNormalizado },
        },
      );

      const account = result.recordset?.[0];
      if (!account) {
        await this.registerFailedLogin(correoNormalizado);
        return null;
      }

      const passwordOk = await bcrypt.compare(payload.password, account.passwordHash);
      if (!passwordOk) {
        const failure = await this.registerFailedLogin(correoNormalizado);
        if (failure?.BloqueadoHasta) {
          throw new ApiError(423, 'Cuenta bloqueada durante 15 minutos después de tres intentos fallidos.');
        }
        return null;
      }

      await queryDatabase('DELETE FROM dbo.IntentoAutenticacion WHERE CorreoNormalizado = @Correo', {
        Correo: { type: 'varchar', length: 100, value: correoNormalizado },
      });

      const roles = normalizeRoles(account);
      const user = {
        id: account.id,
        nombre: account.nombre,
        correo: account.correo,
        tipoCuenta: account.tipoCuenta,
        roles,
      };
      const token = signToken({
        id: user.id,
        correo: user.correo,
        tipoCuenta: user.tipoCuenta,
        roles,
      });

      return { token, user };
    } catch (error) {
      throw error instanceof ApiError ? error : mapDatabaseError(error);
    }
  },

  async registerFailedLogin(correoNormalizado) {
    const result = await queryDatabase(`
      DECLARE @Ahora datetime2(0) = SYSUTCDATETIME();
      MERGE dbo.IntentoAutenticacion WITH (HOLDLOCK) AS destino
      USING (SELECT @Correo AS CorreoNormalizado) AS origen
        ON destino.CorreoNormalizado = origen.CorreoNormalizado
      WHEN MATCHED THEN UPDATE SET
        IntentosFallidos = CASE WHEN destino.BloqueadoHasta IS NOT NULL AND destino.BloqueadoHasta <= @Ahora THEN 1 ELSE destino.IntentosFallidos + 1 END,
        BloqueadoHasta = CASE
          WHEN (CASE WHEN destino.BloqueadoHasta IS NOT NULL AND destino.BloqueadoHasta <= @Ahora THEN 1 ELSE destino.IntentosFallidos + 1 END) >= 3
            THEN DATEADD(MINUTE, 15, @Ahora)
          ELSE NULL
        END,
        FechaActualizacion = @Ahora
      WHEN NOT MATCHED THEN INSERT(CorreoNormalizado, IntentosFallidos, BloqueadoHasta, FechaActualizacion)
        VALUES(origen.CorreoNormalizado, 1, NULL, @Ahora)
      OUTPUT inserted.BloqueadoHasta;
    `, {
      Correo: { type: 'varchar', length: 100, value: correoNormalizado },
    });
    return result.recordset?.[0] || null;
  },
};
