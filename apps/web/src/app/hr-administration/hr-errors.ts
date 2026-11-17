import { HrCommandError } from './hr-client';

/** Codigos de dominio del backend de Administracion de Personal, traducidos a lenguaje de negocio. */
export const VACATION_CONFLICT_MESSAGE =
  'Ya hay una persona de tu área de vacaciones en esas fechas — máximo 1 por área a la vez (BR-ADP-002), tiene prioridad quien solicitó primero';

export const TASK_STEP_CONFLICT_MESSAGE =
  'Este pendiente cambió mientras lo marcabas. Recargamos los datos actuales.';

const DOMAIN_MESSAGES: Record<string, string> = {
  // 404
  EMPLOYEE_NOT_FOUND: 'No encontramos a esta persona en tu empresa y sede.',
  LEAVE_NOT_FOUND: 'No encontramos esa solicitud de permiso.',
  FIELD_TRIP_NOT_FOUND: 'No encontramos esa salida a campo.',
  ATTENDANCE_NOT_FOUND: 'No encontramos ese registro de asistencia.',
  EMPLOYEE_NOT_LINKED: 'Tu usuario todavía no está vinculado a una ficha de colaborador. Pide a Personal que registre tu correo de acceso en tu ficha.',
  TASK_NOT_FOUND: 'No encontramos ese pendiente en tu empresa y sede.',
  TASK_STEP_NOT_FOUND: 'No encontramos ese paso dentro del pendiente.',
  // 409
  TASK_VERSION_CONFLICT: 'Este pendiente fue modificado por otra persona mientras lo editabas. Recargamos los datos actuales.',
  HR_AREA_ALREADY_EXISTS: 'Ya existe un área con ese nombre en la empresa (activa o desactivada). Si está desactivada, reactívala desde la lista.',
  HR_AREA_IN_USE: 'No se puede desactivar el área: todavía tiene personal activo asignado. Reasigna a esas personas primero.',
  CANDIDATE_ALREADY_EMPLOYEE: 'Este candidato ya fue registrado como personal.',
  DUPLICATE_EMPLOYEE_DOCUMENT: 'Ya existe una persona registrada con ese documento en esta empresa.',
  EMPLOYEE_TERMINATED: 'La relación laboral de esta persona ya terminó: no se pueden registrar nuevos movimientos.',
  EMPLOYMENT_ALREADY_TERMINATED: 'La relación laboral de esta persona ya fue terminada y no se puede registrar de nuevo.',
  ATTENDANCE_ALREADY_LOGGED: 'Ya existe un registro de asistencia de esa persona en esa fecha.',
  LEAVE_ALREADY_RESOLVED: 'Este permiso ya fue resuelto por otra persona. Recargamos los datos.',
  VACATION_OVERLAP: VACATION_CONFLICT_MESSAGE,
  ATTENDANCE_MARK_ALREADY_LOGGED: 'Ya marcaste esa acción hoy. Recargamos tu asistencia.',
  ATTENDANCE_CHECK_IN_REQUIRED: 'Primero debes marcar tu entrada para poder marcar la salida.',
  ATTENDANCE_LOCATION_REQUIRED: 'Necesitamos tu ubicación para marcar. Activa la ubicación del navegador e intenta de nuevo.',
  ATTENDANCE_CAPTURE_TOO_OLD: 'La marca tiene más de 24 horas de antigüedad y ya no se puede enviar.',
  ATTENDANCE_SELF_STATUS_NOT_ALLOWED: 'Desde tu cuenta solo puedes marcar presente o tardanza.',
  ATTENDANCE_NOT_PENDING_REVIEW: 'Esta marca ya fue revisada por otra persona. Recargamos la lista.',
  INVALID_ATTENDANCE_REVIEW: 'Para corregir una marca indica la nota, el estado y, si es tardanza, los minutos de tardanza.',
  ATTENDANCE_REASON_REQUIRED: 'Indica el motivo del registro a nombre de la persona (al menos 3 caracteres).',
  INVALID_GEOFENCE: 'La geocerca no es válida: revisa la latitud (-90 a 90), la longitud (-180 a 180) y el radio (10 a 5000 metros).',
  VACATION_NOT_FOUND: 'No encontramos esas vacaciones.',
  VACATION_NOT_MODIFIABLE: 'Estas vacaciones ya no se pueden modificar (están canceladas o completadas). Recargamos los datos.',
  VACATION_CHANGE_REASON_REQUIRED: 'Indica el motivo (al menos 3 caracteres).',
  VACATION_RESCHEDULE_UNCHANGED: 'Las fechas nuevas son iguales a las actuales. Elige otras fechas libres.',
  VACATION_DATE_IN_PAST: 'La fecha de inicio no puede ser anterior a hoy.',
  FIELD_TRIP_NOT_PENDING: 'Esta solicitud ya no está esperando autorización. Recargamos los datos.',
  FIELD_TRIP_NOT_AUTHORIZED: 'Solo se puede registrar el regreso de una salida que fue autorizada.',
  FIELD_TRIP_TIMEOUT_NOT_ELAPSED: 'Todavía no vencen los 5 minutos de este nivel. Volveremos a intentarlo.',
  NO_AUTHORIZATION_AVAILABLE: 'Nadie autorizó esta salida. La persona no sale; cualquier otra gestión es manual, fuera del sistema.',
  ATTENDANCE_NOT_RECLASSIFIABLE: 'Esta falta ya no se puede reclasificar (su descuento ya se aplicó o cambió). Recargamos los datos.',
  LEAVE_EVIDENCE_NOT_ALLOWED: 'Solo se puede adjuntar sustento a un permiso que aún no fue resuelto.',
  // 422
  FIELD_TRIP_REJECTION_REASON_REQUIRED: 'Indica el motivo del rechazo (al menos unas palabras).',
  INVALID_ATTENDANCE_RECLASSIFICATION: 'Indica si la falta es justificada o injustificada y escribe la justificación.',
  TRAINING_ATTENDEES_INVALID: 'Hay asistentes que no pertenecen a esta empresa o ya no tienen relación laboral vigente.',
  INVALID_TRAINING: 'Revisa el taller: indica el tema, una fecha que no sea futura y una duración válida.',
  EMPLOYEE_STATUS_TRANSITION_NOT_ALLOWED: 'Ese cambio de relación laboral no está permitido. El término se registra con renuncia o despido.',
  INVALID_TERMINATION_NOTICE: 'El aviso no es válido: una renuncia sin previo aviso es 0 días y un despido por reincidencia es de 15 días.',
  TERMINATION_NOTES_REQUIRED: 'Indica el motivo del despido (al menos unas palabras).',
  FINAL_SETTLEMENT_REQUIRED: 'Para registrar una renuncia debe estar pagada la quincena pendiente.',
  INVALID_ATTENDANCE_EVIDENCE:
    'La evidencia no es válida: indica el enlace o la referencia de la foto y la fecha y hora en que se tomó (no puede ser futura).',
  ATTENDANCE_EVIDENCE_REQUIRED: 'La foto de evidencia es obligatoria para registrar una asistencia (presente o tardanza).',
  EMPLOYEE_EMAIL_REQUIRED: 'La ficha no tiene correo registrado: agrégalo antes de vincular la cuenta.',
  USER_ACCOUNT_NOT_FOUND: 'No existe una cuenta de usuario con el correo de esta ficha.',
  HR_AREA_NAME_INVALID: 'El nombre del área no es válido: usa letras o números (por ejemplo, «Logística»).',
  HR_AREA_NOT_FOUND: 'Esa área no existe en el catálogo de la empresa.',
  HR_AREA_FUNCTIONS_TOO_LONG: 'Las funciones permanentes del área no pueden superar los 2000 caracteres.',
  EMPLOYEE_ACCOUNT_ALREADY_LINKED: 'Este correo ya está vinculado a otra ficha de personal.',
  // 412 (If-Match): la ficha cambio desde que se abrio la edicion.
  EMPLOYEE_VERSION_CONFLICT: 'Otra persona modificó esta ficha mientras la editabas. No se guardó ningún cambio.',
  INVALID_ATTENDANCE_RECORD: 'El registro de asistencia no es válido: una tardanza necesita los minutos de tardanza.',
  DEDUCTIONS_BEFORE_MONTH_END: 'Los descuentos se aplican al cerrar el mes: todavía no se puede aplicar.',
  // 403
  MFA_RECENT_REQUIRED: 'Para esta operación debes verificar tu identidad con MFA (válida por 5 minutos). Pulsa «Verificar MFA» y se reintentará.',
  EMPLOYEE_SALARY_GERENCIA_ONLY: 'El sueldo base solo lo cambia Gerencia. No se guardó ningún cambio de la ficha.',
  TASK_DUE_DATE_GERENCIA_ONLY: 'Solo Gerencia puede fijar o cambiar la fecha límite de un pendiente.',
  TASK_CANNOT_ACCESS_OTHERS: 'No tienes permiso para ver o modificar los pendientes de otra persona.',
  TASK_UNCOMPLETE_STEP_GERENCIA_ONLY: 'Solo Gerencia puede desmarcar un paso que ya estaba completado.',
  TASK_CANNOT_EDIT_OR_DELETE: 'Solo Gerencia puede editar o eliminar pendientes.',
  FORBIDDEN_SCOPE: 'No tienes permiso para realizar esta acción en esta empresa o sede.',
  // 400
  TASK_TITLE_REQUIRED: 'El título del pendiente es obligatorio.',
  TASK_STEPS_REQUIRED: 'Todo pendiente debe tener al menos un paso en su checklist.',
  TASK_STEP_TEXT_REQUIRED: 'El texto de cada paso del checklist es obligatorio.',
  TASK_DUE_DATE_INVALID: 'La fecha límite no es válida: usa el formato AAAA-MM-DD.',
  INVALID_DATE_RANGE: 'La fecha de inicio debe ser anterior o igual a la fecha de término.',
  INVALID_LEAVE_STATUS: 'La resolución del permiso no es válida: solo se aprueba o se deniega.',
  INVALID_FIELD_TRIP_DATES: 'La hora de retorno debe ser posterior a la hora de salida.',
  INVALID_AUTHORIZATION_LEVEL: 'Nivel de autorización no válido: la cascada tiene exactamente 3 niveles.',
  AUTHORIZATION_LEVEL_NOT_REACHED: 'Esta solicitud todavía no llegó a ese nivel. Recargamos los datos.',
  INVALID_PAYROLL_MONTH: 'El mes indicado no es válido.',
  INVALID_LEAVE_EVIDENCE: 'El archivo no es válido: adjunta una imagen (JPG, PNG, WEBP) o un PDF de hasta 10 MB, con un máximo de 5 archivos por permiso.',
  EVIDENCE_STORAGE_UNAVAILABLE: 'No se pueden subir archivos por ahora. Intenta más tarde.',
};

const STATUS_MESSAGES: Record<number, string> = {
  400: 'Revisa los datos ingresados: alguno no es válido.',
  403: 'No tienes permiso para realizar esta acción en esta empresa o sede.',
  404: 'No encontramos el registro en tu empresa y sede.',
  412: 'Este registro cambió mientras lo editabas. No se guardó ningún cambio; recarga los datos y vuelve a intentar.',
  409: 'Este registro cambió mientras lo editabas. Recargamos los datos; revisa y vuelve a intentar.',
  422: 'La operación no cumple las reglas de negocio vigentes.',
};

/** Un 409 significa que el estado cambio en el servidor: hay que recargar antes de reintentar. */
export function isStaleHrError(error: unknown): boolean {
  return error instanceof HrCommandError && error.status === 409;
}

export function hrErrorCode(error: unknown): string | undefined {
  return error instanceof HrCommandError ? error.problem?.code : undefined;
}

export function describeHrError(error: unknown, fallback: string): string {
  if (error instanceof HrCommandError) {
    const code = error.problem?.code;
    if (code && DOMAIN_MESSAGES[code]) return DOMAIN_MESSAGES[code];
    if (STATUS_MESSAGES[error.status]) return STATUS_MESSAGES[error.status];
  }
  return fallback;
}

/** 412 EMPLOYEE_VERSION_CONFLICT o 409 TASK_VERSION_CONFLICT (If-Match): el registro cambio en el servidor; hay que recargarlo. */
export function isVersionConflict(error: unknown): boolean {
  return (
    error instanceof HrCommandError &&
    (error.status === 412 || (error.status === 409 && error.problem?.code === 'TASK_VERSION_CONFLICT'))
  );
}
