import { ApiError } from '../utils/ApiError.js';
import { verifyToken } from '../utils/token.js';
import { queryDatabase } from '../db/request.js';

export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const [, token] = header.split(' ');

  if (!token) {
    return next(new ApiError(401, 'Token JWT requerido.'));
  }

  try {
    req.auth = verifyToken(token);
    next();
  } catch {
    next(new ApiError(401, 'Token JWT inválido o expirado.'));
  }
}

export function requireRole(roleName) {
  return async (req, _res, next) => {
    if (req.auth?.tipoCuenta !== 'Usuario' || !req.auth?.id) {
      return next(new ApiError(403, 'Este recurso requiere una cuenta del personal.'));
    }

    try {
      const result = await queryDatabase(`
        SELECT TOP (1) 1 AS permitido
        FROM dbo.Usuario u
        INNER JOIN dbo.UsuarioRol ur ON ur.IdUsuario=u.IdUsuario
        INNER JOIN dbo.Rol r ON r.IdRol=ur.IdRol
        WHERE u.IdUsuario=@IdUsuario AND u.Estado=1 AND r.NombreRol=@Rol
      `, {
        IdUsuario: { type: 'int', value: Number(req.auth.id) },
        Rol: { type: 'varchar', length: 100, value: roleName },
      });
      if (!result.recordset?.length) return next(new ApiError(403, 'Esta acción requiere el rol de Administrador.'));
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export function requirePermission(screen, action) {
  return async (req, _res, next) => {
    if (req.auth?.tipoCuenta !== 'Usuario' || !req.auth?.id) {
      return next(new ApiError(403, 'Este recurso requiere una cuenta del personal.'));
    }

    try {
      const result = await queryDatabase(`
        SELECT TOP (1) 1 AS permitido
        FROM Usuario u
        INNER JOIN UsuarioRol ur ON ur.IdUsuario = u.IdUsuario
        INNER JOIN PermisoRol pr ON pr.IdRol = ur.IdRol
        INNER JOIN Pantalla p ON p.IdPantalla = pr.IdPantalla
        INNER JOIN Accion a ON a.IdAccion = pr.IdAccion
        WHERE u.IdUsuario = @IdUsuario
          AND u.Estado = 1
          AND p.NombrePantalla = @Pantalla
          AND a.NombreAccion = @Accion
      `, {
        IdUsuario: { type: 'int', value: Number(req.auth.id) },
        Pantalla: { type: 'varchar', length: 100, value: screen },
        Accion: { type: 'varchar', length: 50, value: action },
      });

      if (!result.recordset?.length) {
        return next(new ApiError(403, 'Tu rol no tiene permiso para esta acción.'));
      }
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
