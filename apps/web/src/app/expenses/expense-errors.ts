import { ExpenseApiError, ExpenseCommandError, VoucherStorageError } from './expenses-client';

/** Códigos de dominio de expenses.yaml 0.2.1 traducidos a lenguaje de negocio. */
const DOMAIN_MESSAGES: Record<string, string> = {
  EXPENSE_REQUIRED_VEHICLE_MISSING: 'Las categorías de mantenimiento de vehículos exigen elegir el vehículo.',
};

const STATUS_MESSAGES: Record<number, string> = {
  400: 'Revisa los datos ingresados: alguno no es válido.',
  403: 'No tienes permiso para realizar esta acción en esta empresa o sede.',
  404: 'No encontramos el gasto en tu empresa y sede.',
  409: 'Esta operación ya no es posible: el gasto cambió o ya fue anulado. Recargamos los datos.',
  412: 'Otra persona modificó este gasto. Recargamos los datos; revisa y vuelve a intentar.',
  422: 'El comprobante no es válido: usa una imagen JPEG, PNG o un PDF de hasta 12 MB.',
  428: 'No pudimos validar la versión del gasto. Recarga la pantalla.',
  503: 'El almacenamiento de comprobantes no está disponible por ahora. Intenta de nuevo en unos minutos.',
};

/** Errores de la subida del comprobante (pasos 1 y 2). */
const VOUCHER_STATUS_MESSAGES: Record<number, string> = {
  400: 'No pudimos preparar la subida del comprobante. Revisa el archivo e intenta de nuevo.',
  413: 'El comprobante supera el máximo de 12 MB.',
  422: 'El comprobante no es válido: usa una imagen JPEG, PNG o un PDF de hasta 12 MB.',
  503: 'El almacenamiento de comprobantes no está disponible por ahora. Intenta de nuevo en unos minutos.',
};

/** 422/503 durante la subida admiten reintento con el mismo archivo. */
export function isRetryableVoucherError(error: unknown): boolean {
  const status = error instanceof ExpenseCommandError || error instanceof VoucherStorageError ? error.status : 0;
  return status === 503 || status === 422 || status === 0 || status >= 500;
}

export function describeVoucherError(error: unknown): string {
  if (error instanceof ExpenseCommandError || error instanceof VoucherStorageError) {
    return VOUCHER_STATUS_MESSAGES[error.status] ?? 'No pudimos subir el comprobante. Intenta de nuevo.';
  }
  return 'No pudimos subir el comprobante. Revisa tu conexión e intenta de nuevo.';
}

export function describeExpenseError(error: unknown, fallback: string): string {
  if (error instanceof ExpenseCommandError) {
    const code = error.problem?.code;
    if (code && DOMAIN_MESSAGES[code]) return DOMAIN_MESSAGES[code];
    if (STATUS_MESSAGES[error.status]) return STATUS_MESSAGES[error.status];
  }
  if (error instanceof ExpenseApiError && STATUS_MESSAGES[error.status]) return STATUS_MESSAGES[error.status];
  return fallback;
}

/** 409/412/428: hay que recargar el gasto. */
export function isStaleExpenseError(error: unknown): boolean {
  return error instanceof ExpenseCommandError && (error.status === 409 || error.status === 412 || error.status === 428);
}

export function isForbiddenError(error: unknown): boolean {
  return (error instanceof ExpenseApiError || error instanceof ExpenseCommandError) && (error.status === 401 || error.status === 403);
}
