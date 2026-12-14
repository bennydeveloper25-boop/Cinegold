import bcrypt from 'bcryptjs';
import { queryDatabase } from '../db/request.js';
import { ApiError } from '../utils/ApiError.js';
import { mapDatabaseError } from '../utils/dbErrors.js';

export const staffService = {
  async listUsers() {
    const result = await queryDatabase(`
      SELECT u.IdUsuario AS idUsuario,u.NombreUsuario AS nombreUsuario,u.Correo AS correo,
        u.Estado AS activo,STRING_AGG(r.NombreRol,', ') AS roles
      FROM dbo.Usuario u LEFT JOIN dbo.UsuarioRol ur ON ur.IdUsuario=u.IdUsuario
      LEFT JOIN dbo.Rol r ON r.IdRol=ur.IdRol
      GROUP BY u.IdUsuario,u.NombreUsuario,u.Correo,u.Estado
      ORDER BY u.NombreUsuario
    `);
    return result.recordset || [];
  },

  async listRoles() {
    const result = await queryDatabase(`SELECT IdRol AS idRol,NombreRol AS nombre,Descripcion AS descripcion FROM dbo.Rol WHERE ISNULL(Estado,1)=1 ORDER BY NombreRol`);
    return result.recordset || [];
  },

  async createUser(payload) {
    const hash = await bcrypt.hash(payload.password, 12);
    try {
      const result = await queryDatabase(`
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        DECLARE @IdRol int=@Rol;
        IF NOT EXISTS(SELECT 1 FROM dbo.Rol WHERE IdRol=@IdRol AND ISNULL(Estado,1)=1) THROW 51100,'Rol no válido.',1;
        INSERT INTO dbo.Usuario(NombreUsuario,PasswordHash,Correo,FechaCreacion,Estado)
          VALUES(@Nombre,@Hash,@Correo,SYSUTCDATETIME(),1);
        DECLARE @IdUsuario int=SCOPE_IDENTITY();
        INSERT INTO dbo.UsuarioRol(IdUsuario,IdRol) VALUES(@IdUsuario,@IdRol);
        SELECT @IdUsuario AS idUsuario;
        COMMIT TRANSACTION;
      `, {
        Nombre: { type: 'varchar', length: 50, value: payload.nombreUsuario.trim() },
        Hash: { type: 'varchar', length: 256, value: hash },
        Correo: { type: 'varchar', length: 100, value: payload.correo.trim().toLowerCase() },
        Rol: { type: 'int', value: Number(payload.idRol) },
      });
      return result.recordset?.[0] || {};
    } catch (error) {
      if (error.number === 51100) throw new ApiError(400, error.message);
      throw mapDatabaseError(error);
    }
  },

  async assignRole(idUsuario, idRol) {
    try {
      const result = await queryDatabase(`
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        IF NOT EXISTS(SELECT 1 FROM dbo.Usuario WHERE IdUsuario=@Usuario) THROW 51101,'Usuario no encontrado.',1;
        IF NOT EXISTS(SELECT 1 FROM dbo.Rol WHERE IdRol=@Rol AND ISNULL(Estado,1)=1) THROW 51100,'Rol no válido.',1;
        DELETE FROM dbo.UsuarioRol WHERE IdUsuario=@Usuario;
        INSERT INTO dbo.UsuarioRol(IdUsuario,IdRol) VALUES(@Usuario,@Rol);
        SELECT @Usuario AS idUsuario,@Rol AS idRol;
        COMMIT TRANSACTION;
      `, {
        Usuario: { type: 'int', value: Number(idUsuario) },
        Rol: { type: 'int', value: Number(idRol) },
      });
      return result.recordset?.[0] || {};
    } catch (error) {
      if (error.number === 51100 || error.number === 51101) throw new ApiError(error.number === 51101 ? 404 : 400, error.message);
      throw mapDatabaseError(error);
    }
  },

  async setActive(idUsuario, activo) {
    const result = await queryDatabase(`UPDATE dbo.Usuario SET Estado=@Activo WHERE IdUsuario=@Usuario; SELECT @@ROWCOUNT AS filas;`, {
      Usuario: { type: 'int', value: Number(idUsuario) },
      Activo: { type: 'bit', value: activo ? 1 : 0 },
    });
    if (!result.recordset?.[0]?.filas) throw new ApiError(404, 'Usuario no encontrado.');
    return { idUsuario: Number(idUsuario), activo: Boolean(activo) };
  },
};
