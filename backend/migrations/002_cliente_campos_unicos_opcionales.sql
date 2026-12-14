SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;

IF OBJECT_ID('dbo.Cliente', 'U') IS NULL
  THROW 50001, 'No existe dbo.Cliente; no se aplicaron los índices opcionales.', 1;

BEGIN TRY
  BEGIN TRANSACTION;

  DECLARE @dropConstraints nvarchar(max);
  SELECT @dropConstraints = STRING_AGG(
    N'ALTER TABLE dbo.Cliente DROP CONSTRAINT ' + QUOTENAME(kc.name) + N';',
    CHAR(10)
  )
  FROM sys.key_constraints AS kc
  INNER JOIN sys.index_columns AS keyColumn
    ON keyColumn.object_id = kc.parent_object_id
    AND keyColumn.index_id = kc.unique_index_id
    AND keyColumn.key_ordinal > 0
  INNER JOIN sys.columns AS columnInfo
    ON columnInfo.object_id = keyColumn.object_id
    AND columnInfo.column_id = keyColumn.column_id
  WHERE kc.parent_object_id = OBJECT_ID('dbo.Cliente')
    AND kc.type = 'UQ'
    AND columnInfo.name IN ('NumeroTarjetaPlus', 'Identificacion', 'Nickname')
    AND (
      SELECT COUNT(*)
      FROM sys.index_columns AS allKeyColumns
      WHERE allKeyColumns.object_id = kc.parent_object_id
        AND allKeyColumns.index_id = kc.unique_index_id
        AND allKeyColumns.key_ordinal > 0
    ) = 1;

  IF @dropConstraints IS NOT NULL EXEC sys.sp_executesql @dropConstraints;

  IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Cliente') AND name = 'UX_Cliente_NumeroTarjetaPlus')
    CREATE UNIQUE NONCLUSTERED INDEX UX_Cliente_NumeroTarjetaPlus
      ON dbo.Cliente(NumeroTarjetaPlus)
      WHERE NumeroTarjetaPlus IS NOT NULL;

  IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Cliente') AND name = 'UX_Cliente_Identificacion')
    CREATE UNIQUE NONCLUSTERED INDEX UX_Cliente_Identificacion
      ON dbo.Cliente(Identificacion)
      WHERE Identificacion IS NOT NULL;

  IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Cliente') AND name = 'UX_Cliente_Nickname')
    CREATE UNIQUE NONCLUSTERED INDEX UX_Cliente_Nickname
      ON dbo.Cliente(Nickname)
      WHERE Nickname IS NOT NULL;

  COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
