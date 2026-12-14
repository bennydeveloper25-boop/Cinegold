import { ApiError } from './ApiError.js';

export function mapDatabaseError(error) {
  const message = error?.message || 'Error de base de datos.';
  const errorNumber = Number(error?.number || error?.originalError?.info?.number || error?.precedingErrors?.[0]?.number);

  const isDuplicateKeyError = [2601, 2627].includes(errorNumber)
    || /duplicate key|unique(?:\s+key)? constraint|cannot insert duplicate/i.test(message);
  const isClienteUniqueViolation = /dbo\.cliente|uq__cliente|ux_cliente_/i.test(message);

  if (isDuplicateKeyError && isClienteUniqueViolation) {
    return new ApiError(409, 'El correo, la identificación, el nombre de usuario o la tarjeta ya están asociados a otra cuenta.');
  }

  if (message.includes('Could not find stored procedure')) {
    return new ApiError(501, 'Falta un procedimiento almacenado requerido por la arquitectura.', {
      databaseMessage: message,
    });
  }

  if (message.includes('ya ha sido reservado')) {
    return new ApiError(409, message);
  }

  if (message.includes('UQ_Boleto_AntiDoubleBooking')) {
    return new ApiError(409, 'Uno de los asientos seleccionados ya fue reservado. Elige otro asiento.');
  }

  return new ApiError(500, message);
}
