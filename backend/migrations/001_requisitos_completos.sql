SET XACT_ABORT ON;

IF COL_LENGTH('dbo.Boletos', 'EstadoBoleto') IS NULL
  ALTER TABLE dbo.Boletos ADD EstadoBoleto varchar(20) NOT NULL CONSTRAINT DF_Boletos_EstadoBoleto DEFAULT 'VENDIDO' WITH VALUES;
IF COL_LENGTH('dbo.Boletos', 'FechaExpiracionReserva') IS NULL
  ALTER TABLE dbo.Boletos ADD FechaExpiracionReserva datetime2(0) NULL;
IF COL_LENGTH('dbo.Boletos', 'CodigoQR') IS NULL
  ALTER TABLE dbo.Boletos ADD CodigoQR uniqueidentifier NOT NULL CONSTRAINT DF_Boletos_CodigoQR DEFAULT NEWID() WITH VALUES;
IF COL_LENGTH('dbo.Boletos', 'FechaEscaneo') IS NULL
  ALTER TABLE dbo.Boletos ADD FechaEscaneo datetime2(0) NULL;
IF COL_LENGTH('dbo.Factura', 'FechaExpiracionReserva') IS NULL
  ALTER TABLE dbo.Factura ADD FechaExpiracionReserva datetime2(0) NULL;
IF COL_LENGTH('dbo.Boletos', 'IdPromocion') IS NULL
  ALTER TABLE dbo.Boletos ADD IdPromocion int NULL;
GO

IF COL_LENGTH('dbo.Boletos', 'IdPromocion') IS NOT NULL
   AND NOT EXISTS(SELECT 1 FROM sys.foreign_keys WHERE name='FK_Boletos_Promocion' AND parent_object_id=OBJECT_ID('dbo.Boletos'))
  ALTER TABLE dbo.Boletos ADD CONSTRAINT FK_Boletos_Promocion FOREIGN KEY(IdPromocion) REFERENCES dbo.Promocion(IdPromocion);
GO

IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID('dbo.Boletos') AND name = 'UQ_Boleto_AntiDoubleBooking')
  ALTER TABLE dbo.Boletos DROP CONSTRAINT UQ_Boleto_AntiDoubleBooking;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Boletos') AND name = 'UX_Boletos_FuncionAsiento_Activo')
  CREATE UNIQUE INDEX UX_Boletos_FuncionAsiento_Activo
    ON dbo.Boletos(IdFuncion, IdAsiento)
    WHERE EstadoBoleto <> 'EXPIRADO';
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Boletos') AND name = 'UX_Boletos_CodigoQR')
  CREATE UNIQUE INDEX UX_Boletos_CodigoQR ON dbo.Boletos(CodigoQR);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Boletos') AND name = 'IX_Boletos_Expiracion')
  CREATE INDEX IX_Boletos_Expiracion ON dbo.Boletos(EstadoBoleto,FechaExpiracionReserva) INCLUDE(IdFactura,IdFuncion,IdAsiento);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Boletos') AND name = 'IX_Boletos_FacturaEstado')
  CREATE INDEX IX_Boletos_FacturaEstado ON dbo.Boletos(IdFactura,EstadoBoleto) INCLUDE(IdFuncion,IdAsiento,CodigoQR);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Factura') AND name = 'IX_Factura_Expiracion')
  CREATE INDEX IX_Factura_Expiracion ON dbo.Factura(Estado,FechaExpiracionReserva) INCLUDE(IdFactura,Total,CodigoReservaWeb);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.DetalleFactura') AND name = 'IX_DetalleFactura_Factura')
  CREATE INDEX IX_DetalleFactura_Factura ON dbo.DetalleFactura(IdFactura) INCLUDE(IdProducto,IdCombo,Cantidad,PrecioUnitario,SubtotalLinea);
GO

IF OBJECT_ID('dbo.Comentarios_Valoraciones', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.Comentarios_Valoraciones(
    IdComentario int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Comentarios_Valoraciones PRIMARY KEY,
    IdPelicula int NOT NULL,
    IdCliente int NOT NULL,
    AutorNombre varchar(150) NOT NULL,
    TextoComentario varchar(max) NOT NULL,
    CalificacionEstrellas int NOT NULL,
    FechaRegistro datetime2(0) NOT NULL CONSTRAINT DF_Comentarios_Fecha DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_Comentarios_Pelicula FOREIGN KEY(IdPelicula) REFERENCES dbo.Peliculas(IdPelicula),
    CONSTRAINT FK_Comentarios_Cliente FOREIGN KEY(IdCliente) REFERENCES dbo.Cliente(IdCliente),
    CONSTRAINT CK_Comentarios_Calificacion CHECK(CalificacionEstrellas BETWEEN 1 AND 5)
  );
END;
GO
IF COL_LENGTH('dbo.Comentarios_Valoraciones', 'FechaRegistro') IS NULL
  ALTER TABLE dbo.Comentarios_Valoraciones ADD FechaRegistro datetime2(0) NOT NULL CONSTRAINT DF_Comentarios_Fecha DEFAULT SYSUTCDATETIME() WITH VALUES;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Comentarios_Valoraciones') AND name = 'IX_Comentarios_PeliculaFecha')
  CREATE INDEX IX_Comentarios_PeliculaFecha ON dbo.Comentarios_Valoraciones(IdPelicula,FechaRegistro DESC) INCLUDE(IdComentario,AutorNombre,CalificacionEstrellas);
IF COL_LENGTH('dbo.Comentarios_Valoraciones', 'IdCliente') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Comentarios_Cliente' AND parent_object_id = OBJECT_ID('dbo.Comentarios_Valoraciones'))
   AND EXISTS (SELECT 1 FROM dbo.Comentarios_Valoraciones WHERE IdCliente IS NOT NULL)
  ALTER TABLE dbo.Comentarios_Valoraciones WITH NOCHECK ADD CONSTRAINT FK_Comentarios_Cliente FOREIGN KEY(IdCliente) REFERENCES dbo.Cliente(IdCliente);
GO

IF OBJECT_ID('dbo.ComboDetalle', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ComboDetalle(
    IdCombo int NOT NULL,
    IdProducto int NOT NULL,
    Cantidad int NOT NULL,
    CONSTRAINT PK_ComboDetalle PRIMARY KEY(IdCombo, IdProducto),
    CONSTRAINT FK_ComboDetalle_Combo FOREIGN KEY(IdCombo) REFERENCES dbo.Combo(IdCombo),
    CONSTRAINT FK_ComboDetalle_Producto FOREIGN KEY(IdProducto) REFERENCES dbo.Producto(IdProducto),
    CONSTRAINT CK_ComboDetalle_Cantidad CHECK(Cantidad > 0)
  );
END;

IF OBJECT_ID('dbo.CarritoCliente', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.CarritoCliente(
    IdCliente int NOT NULL CONSTRAINT PK_CarritoCliente PRIMARY KEY,
    Borrador nvarchar(max) NOT NULL,
    FechaActualizacion datetime2(0) NOT NULL CONSTRAINT DF_CarritoCliente_Fecha DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_CarritoCliente_Cliente FOREIGN KEY(IdCliente) REFERENCES dbo.Cliente(IdCliente),
    CONSTRAINT CK_CarritoCliente_JSON CHECK(ISJSON(Borrador) = 1)
  );
END;

IF OBJECT_ID('dbo.IntentoAutenticacion', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.IntentoAutenticacion(
    CorreoNormalizado varchar(100) NOT NULL CONSTRAINT PK_IntentoAutenticacion PRIMARY KEY,
    IntentosFallidos int NOT NULL CONSTRAINT DF_Intentos_Fallidos DEFAULT 0,
    BloqueadoHasta datetime2(0) NULL,
    FechaActualizacion datetime2(0) NOT NULL CONSTRAINT DF_Intentos_Fecha DEFAULT SYSUTCDATETIME()
  );
END;

IF OBJECT_ID('dbo.TransaccionPago', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.TransaccionPago(
    IdTransaccionPago int IDENTITY(1,1) NOT NULL CONSTRAINT PK_TransaccionPago PRIMARY KEY,
    IdFactura int NOT NULL,
    Proveedor varchar(40) NOT NULL,
    ReferenciaProveedor varchar(180) NULL,
    Estado varchar(24) NOT NULL,
    Importe decimal(12,2) NOT NULL,
    Moneda char(3) NOT NULL,
    FechaCreacion datetime2(0) NOT NULL CONSTRAINT DF_TransaccionPago_Fecha DEFAULT SYSUTCDATETIME(),
    FechaConfirmacion datetime2(0) NULL,
    CONSTRAINT FK_TransaccionPago_Factura FOREIGN KEY(IdFactura) REFERENCES dbo.Factura(IdFactura),
    CONSTRAINT CK_TransaccionPago_Importe CHECK(Importe >= 0)
  );
  CREATE UNIQUE INDEX UX_TransaccionPago_Referencia ON dbo.TransaccionPago(Proveedor, ReferenciaProveedor) WHERE ReferenciaProveedor IS NOT NULL;
END;

IF OBJECT_ID('dbo.MovimientoInventario', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.MovimientoInventario(
    IdMovimiento int IDENTITY(1,1) NOT NULL CONSTRAINT PK_MovimientoInventario PRIMARY KEY,
    IdProducto int NOT NULL,
    IdFactura int NULL,
    IdUsuario int NULL,
    Tipo varchar(20) NOT NULL,
    Cantidad int NOT NULL,
    StockAnterior int NOT NULL,
    StockNuevo int NOT NULL,
    FechaMovimiento datetime2(0) NOT NULL CONSTRAINT DF_MovimientoInventario_Fecha DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_MovimientoInventario_Producto FOREIGN KEY(IdProducto) REFERENCES dbo.Producto(IdProducto),
    CONSTRAINT FK_MovimientoInventario_Factura FOREIGN KEY(IdFactura) REFERENCES dbo.Factura(IdFactura),
    CONSTRAINT FK_MovimientoInventario_Usuario FOREIGN KEY(IdUsuario) REFERENCES dbo.Usuario(IdUsuario),
    CONSTRAINT CK_MovimientoInventario_Cantidad CHECK(Cantidad > 0)
  );
END;

IF OBJECT_ID('dbo.ConfiguracionSistema', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.ConfiguracionSistema(
    Clave varchar(80) NOT NULL CONSTRAINT PK_ConfiguracionSistema PRIMARY KEY,
    Valor varchar(255) NOT NULL,
    FechaActualizacion datetime2(0) NOT NULL CONSTRAINT DF_ConfiguracionSistema_Fecha DEFAULT SYSUTCDATETIME()
  );
END;
IF NOT EXISTS(SELECT 1 FROM dbo.ConfiguracionSistema WHERE Clave = 'STOCK_ALERT_THRESHOLD')
  INSERT INTO dbo.ConfiguracionSistema(Clave, Valor) VALUES('STOCK_ALERT_THRESHOLD', '10');
IF NOT EXISTS(SELECT 1 FROM dbo.MetodoPago WHERE NombreMetodo = 'Pendiente')
  INSERT INTO dbo.MetodoPago(NombreMetodo) VALUES('Pendiente');

IF NOT EXISTS(SELECT 1 FROM dbo.Rol WHERE NombreRol = 'Taquillero')
  INSERT INTO dbo.Rol(NombreRol, Descripcion, Estado) VALUES('Taquillero', 'Personal autorizado para reservas, venta presencial y validación de boletos.', 1);
IF NOT EXISTS(SELECT 1 FROM dbo.Pantalla WHERE NombrePantalla = 'Taquilla')
  INSERT INTO dbo.Pantalla(NombrePantalla, RutaFrontEnd) VALUES('Taquilla', '/taquilla');
IF NOT EXISTS(SELECT 1 FROM dbo.Pantalla WHERE NombrePantalla = 'Resenas')
  INSERT INTO dbo.Pantalla(NombrePantalla, RutaFrontEnd) VALUES('Resenas', '/peliculas');
IF NOT EXISTS(SELECT 1 FROM dbo.Pantalla WHERE NombrePantalla = 'Usuarios')
  INSERT INTO dbo.Pantalla(NombrePantalla, RutaFrontEnd) VALUES('Usuarios', '/dashboard');
IF NOT EXISTS(SELECT 1 FROM dbo.Pantalla WHERE NombrePantalla = 'Inventario')
  INSERT INTO dbo.Pantalla(NombrePantalla, RutaFrontEnd) VALUES('Inventario', '/dashboard');

INSERT INTO dbo.PermisoRol(IdRol, IdPantalla, IdAccion)
SELECT r.IdRol, p.IdPantalla, a.IdAccion
FROM dbo.Rol r CROSS JOIN dbo.Pantalla p CROSS JOIN dbo.Accion a
WHERE r.NombreRol = 'Administrador'
  AND p.NombrePantalla IN ('Cartelera','Dashboard','Inicio','Promociones','Taquilla','Resenas','Usuarios','Inventario')
  AND NOT EXISTS(SELECT 1 FROM dbo.PermisoRol pr WHERE pr.IdRol=r.IdRol AND pr.IdPantalla=p.IdPantalla AND pr.IdAccion=a.IdAccion);
INSERT INTO dbo.PermisoRol(IdRol, IdPantalla, IdAccion)
SELECT r.IdRol, p.IdPantalla, a.IdAccion
FROM dbo.Rol r CROSS JOIN dbo.Pantalla p CROSS JOIN dbo.Accion a
WHERE r.NombreRol = 'Taquillero'
  AND ((p.NombrePantalla='Taquilla' AND a.NombreAccion IN ('Leer','Crear','Actualizar','Gestionar'))
    OR (p.NombrePantalla='Inventario' AND a.NombreAccion='Leer'))
  AND NOT EXISTS(SELECT 1 FROM dbo.PermisoRol pr WHERE pr.IdRol=r.IdRol AND pr.IdPantalla=p.IdPantalla AND pr.IdAccion=a.IdAccion);

