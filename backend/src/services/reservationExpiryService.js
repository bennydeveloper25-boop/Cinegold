import { queryDatabase } from '../db/request.js';

export async function expireReservations() {
  await queryDatabase(`
    SET XACT_ABORT ON;
    IF EXISTS(SELECT 1 FROM dbo.Factura WHERE Estado IN ('Reservada','PendientePago') AND FechaExpiracionReserva<=GETDATE())
    BEGIN
    BEGIN TRANSACTION;
    DECLARE @Expiradas TABLE(IdFactura int PRIMARY KEY);
    UPDATE dbo.Factura WITH (UPDLOCK,READPAST)
    SET Estado='Cancelada'
    OUTPUT INSERTED.IdFactura INTO @Expiradas(IdFactura)
    WHERE Estado IN ('Reservada','PendientePago') AND FechaExpiracionReserva IS NOT NULL
      AND FechaExpiracionReserva<=GETDATE();
    UPDATE dbo.Boletos
    SET EstadoBoleto = 'EXPIRADO'
    WHERE EstadoBoleto='RESERVADO' AND (FechaExpiracionReserva<=GETDATE()
      OR IdFactura IN (SELECT IdFactura FROM @Expiradas));
    DECLARE @Reponer TABLE(IdProducto int PRIMARY KEY,Cantidad int NOT NULL);
    INSERT INTO @Reponer(IdProducto,Cantidad)
    SELECT detalle.IdProducto,SUM(detalle.Cantidad) FROM (
      SELECT df.IdProducto,df.Cantidad FROM dbo.DetalleFactura df INNER JOIN @Expiradas x ON x.IdFactura=df.IdFactura WHERE df.IdProducto IS NOT NULL
      UNION ALL
      SELECT cd.IdProducto,df.Cantidad*cd.Cantidad FROM dbo.DetalleFactura df INNER JOIN @Expiradas x ON x.IdFactura=df.IdFactura
        INNER JOIN dbo.ComboDetalle cd ON cd.IdCombo=df.IdCombo WHERE df.IdCombo IS NOT NULL
    ) detalle GROUP BY detalle.IdProducto;
    DECLARE @Cambios TABLE(IdProducto int,Cantidad int,StockAnterior int,StockNuevo int);
    UPDATE p SET Stock=p.Stock+r.Cantidad
    OUTPUT INSERTED.IdProducto,r.Cantidad,DELETED.Stock,INSERTED.Stock INTO @Cambios(IdProducto,Cantidad,StockAnterior,StockNuevo)
    FROM dbo.Producto p INNER JOIN @Reponer r ON r.IdProducto=p.IdProducto;
    INSERT INTO dbo.MovimientoInventario(IdProducto,Tipo,Cantidad,StockAnterior,StockNuevo)
    SELECT IdProducto,'LIBERACION',Cantidad,StockAnterior,StockNuevo FROM @Cambios;
    COMMIT TRANSACTION;
    END;
  `);
}
