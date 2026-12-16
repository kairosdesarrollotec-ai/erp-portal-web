/**
 * Helper compartido (W2) para extraer y presentar el motivo real (`detail` / `message`)
 * de los errores del API en español, con traducciones claras para los códigos conocidos.
 *
 * Reutilizable por cualquier módulo (Entrega, Devolución, Reservas, Flota, Consultas)
 * independientemente de la clase de error (`RentalCommandError`, `ReturnCommandError`,
 * `FleetCommandError`, etc.).
 */

export interface ApiErrorProblem {
  code?: string;
  detail?: string;
  /** El API indica si reintentar la misma solicitud puede funcionar (errores transitorios). */
  retryable?: boolean;
  message?: string | string[];
  missingZones?: string[];
  items?: string[];
  vehicle?: { id?: string; plate?: string; brand?: string; model?: string };
  pendingItems?: Array<{ id?: string; item?: string; description?: string; observation?: string }>;
  [key: string]: unknown;
}

export interface ExtractedApiError {
  code?: string;
  detail?: string;
  status?: number;
  problem?: ApiErrorProblem;
  retryable?: boolean;
}

const GENERIC_HTTP_MESSAGES = new Set([
  'Bad Request',
  'Unauthorized',
  'Forbidden',
  'Not Found',
  'Conflict',
  'Conflict Exception',
  'Unprocessable Entity',
  'Internal Server Error',
  'Bad Gateway',
  'Service Unavailable',
]);

const ZONE_LABELS: Record<string, string> = {
  FUEL_LEVEL: 'nivel de combustible',
  ODOMETER: 'odómetro',
};

interface ValidationFieldSpec {
  label: string;
  plural?: boolean;
  feminine?: boolean;
}

const VALIDATION_FIELD_LABELS: Record<string, ValidationFieldSpec> = {
  destination: { label: 'El destino' },
  estimatedDays: { label: 'Los días estimados', plural: true },
  travelDays: { label: 'Los días de viaje', plural: true },
  travelStartDate: { label: 'La fecha de viaje', feminine: true },
  startAt: { label: 'La fecha de inicio', feminine: true },
  endAt: { label: 'La fecha de fin', feminine: true },
  partySize: { label: 'El número de personas' },
  vehicleId: { label: 'El vehículo' },
  customerId: { label: 'El cliente' },
  companyId: { label: 'La empresa', feminine: true },
  branchId: { label: 'La sede', feminine: true },
  plan: { label: 'El plan' },
  planCode: { label: 'El plan' },
  channel: { label: 'El canal' },
  channelMode: { label: 'La modalidad', feminine: true },
  touristUse: { label: 'El uso turístico' },
  isDirtRoad: { label: 'La indicación de trocha', feminine: true },
  reason: { label: 'El motivo' },
  note: { label: 'La nota', feminine: true },
  notes: { label: 'Las notas', plural: true, feminine: true },
  contactPhone: { label: 'El teléfono de contacto' },
  contactName: { label: 'El nombre de contacto' },
  inquiryDetails: { label: 'El detalle de la consulta' },
  amount: { label: 'El monto' },
  method: { label: 'El medio de pago' },
  operationNumber: { label: 'El número de operación' },
};

const RAW_ENGLISH_VALIDATION_RE =
  /\b(should not be empty|must be a string|must be a uuid|must be an integer|must be a number|must be a positive|must be positive|must not be less than|must not be greater than|must be a valid iso 8601|must be a boolean|must be one of the following values|should not exist)\b/i;

function fieldLabelFor(field: string): ValidationFieldSpec {
  const known = VALIDATION_FIELD_LABELS[field];
  if (known) return known;
  return { label: `El campo «${field}»` };
}

function translateSingleValidationMessage(raw: string): { text: string; field?: string; kind?: 'required' | 'type' | 'other' } | null {
  const msg = raw.trim();
  if (!msg) return null;

  const notEmpty = msg.match(/^([a-zA-Z0-9_.]+)\s+should not be empty$/i);
  if (notEmpty) {
    const spec = fieldLabelFor(notEmpty[1]);
    const adj = spec.plural
      ? (spec.feminine ? 'son obligatorias' : 'son obligatorios')
      : (spec.feminine ? 'es obligatoria' : 'es obligatorio');
    return { text: `${spec.label} ${adj}`, field: notEmpty[1], kind: 'required' };
  }

  const mustBeString = msg.match(/^([a-zA-Z0-9_.]+)\s+must be a string$/i);
  if (mustBeString) {
    const spec = fieldLabelFor(mustBeString[1]);
    const verb = spec.plural ? 'deben ser un texto válido' : 'debe ser un texto válido';
    return { text: `${spec.label} ${verb}`, field: mustBeString[1], kind: 'type' };
  }

  const mustBeUuid = msg.match(/^([a-zA-Z0-9_.]+)\s+must be a UUID$/i);
  if (mustBeUuid) {
    const spec = fieldLabelFor(mustBeUuid[1]);
    const adj = spec.plural
      ? (spec.feminine ? 'no son válidas' : 'no son válidos')
      : (spec.feminine ? 'no es válida' : 'no es válido');
    return { text: `${spec.label} ${adj}`, field: mustBeUuid[1], kind: 'type' };
  }

  const mustBePositive = msg.match(/^([a-zA-Z0-9_.]+)\s+must be (?:a )?positive(?:\s+number)?$/i);
  if (mustBePositive) {
    const spec = fieldLabelFor(mustBePositive[1]);
    const phrase = spec.plural ? 'deben ser mayores a cero' : 'debe ser mayor a cero';
    return { text: `${spec.label} ${phrase}`, field: mustBePositive[1], kind: 'other' };
  }

  const minVal = msg.match(/^([a-zA-Z0-9_.]+)\s+must not be less than\s+(\d+(?:\.\d+)?)$/i);
  if (minVal) {
    const spec = fieldLabelFor(minVal[1]);
    const verb = spec.plural ? 'deben ser al menos' : 'debe ser al menos';
    return { text: `${spec.label} ${verb} ${minVal[2]}`, field: minVal[1], kind: 'other' };
  }

  const maxVal = msg.match(/^([a-zA-Z0-9_.]+)\s+must not be greater than\s+(\d+(?:\.\d+)?)$/i);
  if (maxVal) {
    const spec = fieldLabelFor(maxVal[1]);
    const verb = spec.plural ? 'no pueden superar' : 'no puede superar';
    return { text: `${spec.label} ${verb} ${maxVal[2]}`, field: maxVal[1], kind: 'other' };
  }

  const mustBeIntOrNum = msg.match(/^([a-zA-Z0-9_.]+)\s+must be (?:an integer number|a number\b.*)$/i);
  if (mustBeIntOrNum) {
    const spec = fieldLabelFor(mustBeIntOrNum[1]);
    const phrase = spec.plural ? 'deben ser un número válido' : 'debe ser un número válido';
    return { text: `${spec.label} ${phrase}`, field: mustBeIntOrNum[1], kind: 'type' };
  }

  const mustBeDate = msg.match(/^([a-zA-Z0-9_.]+)\s+must be a valid ISO 8601 date string$/i);
  if (mustBeDate) {
    const spec = fieldLabelFor(mustBeDate[1]);
    const phrase = spec.plural ? 'deben tener una fecha válida' : 'debe tener una fecha válida';
    return { text: `${spec.label} ${phrase}`, field: mustBeDate[1], kind: 'type' };
  }

  const mustBeBool = msg.match(/^([a-zA-Z0-9_.]+)\s+must be a boolean value$/i);
  if (mustBeBool) {
    const spec = fieldLabelFor(mustBeBool[1]);
    const phrase = spec.plural ? 'deben ser verdadero o falso' : 'debe ser verdadero o falso';
    return { text: `${spec.label} ${phrase}`, field: mustBeBool[1], kind: 'type' };
  }

  const mustBeEnum = msg.match(/^([a-zA-Z0-9_.]+)\s+must be one of the following values:/i);
  if (mustBeEnum) {
    const spec = fieldLabelFor(mustBeEnum[1]);
    const phrase = spec.plural ? 'tienen un valor no permitido' : 'tiene un valor no permitido';
    return { text: `${spec.label} ${phrase}`, field: mustBeEnum[1], kind: 'other' };
  }

  const forbiddenProp = msg.match(/^property\s+([a-zA-Z0-9_.]+)\s+should not exist$/i);
  if (forbiddenProp) {
    return { text: `El campo «${forbiddenProp[1]}» no está permitido`, field: forbiddenProp[1], kind: 'other' };
  }

  if (RAW_ENGLISH_VALIDATION_RE.test(msg)) {
    return { text: 'Revisa los datos ingresados: falta información obligatoria o tiene un formato inválido.', kind: 'other' };
  }

  return { text: msg };
}

/**
 * Traduce mensajes de validación técnicos de NestJS / class-validator en inglés
 * (p. ej. `destination should not be empty`, `destination must be a string`) a español claro.
 * Deduplica errores de tipo cuando para el mismo campo ya se reportó que es obligatorio.
 * Los mensajes que ya vienen en español se conservan tal cual.
 */
export function translateValidationMessages(raw: unknown): string | undefined {
  const parts: string[] = Array.isArray(raw)
    ? raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    : typeof raw === 'string' && raw.trim().length > 0
      ? RAW_ENGLISH_VALIDATION_RE.test(raw)
        ? raw.split(/[.;]\s+/).map((s) => s.trim()).filter(Boolean)
        : [raw.trim()]
      : [];

  if (parts.length === 0) return undefined;

  const parsed = parts
    .map((part) => translateSingleValidationMessage(part))
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (parsed.length === 0) return undefined;

  const requiredFields = new Set(
    parsed.filter((item) => item.kind === 'required' && item.field).map((item) => item.field!),
  );

  const uniqueTexts: string[] = [];
  for (const item of parsed) {
    if (item.kind === 'type' && item.field && requiredFields.has(item.field)) continue;
    if (!uniqueTexts.includes(item.text)) uniqueTexts.push(item.text);
  }

  const joined = uniqueTexts.join('. ').trim();
  return joined.length > 0 && !GENERIC_HTTP_MESSAGES.has(joined) ? joined : undefined;
}

function cleanText(raw: unknown): string | undefined {
  return translateValidationMessages(raw);
}

export function extractApiErrorInfo(error: unknown): ExtractedApiError {
  if (!error || typeof error !== 'object') return {};
  const candidate = error as {
    status?: unknown;
    statusCode?: unknown;
    code?: unknown;
    detail?: unknown;
    message?: unknown;
    problem?: ApiErrorProblem;
  };
  const problem = candidate.problem && typeof candidate.problem === 'object' ? candidate.problem : undefined;
  const code =
    (typeof problem?.code === 'string' && problem.code) ||
    (typeof candidate.code === 'string' && candidate.code) ||
    undefined;
  const status =
    typeof candidate.status === 'number'
      ? candidate.status
      : typeof candidate.statusCode === 'number'
        ? candidate.statusCode
        : undefined;
  // Solo extraemos `detail`/`message` de errores estructurados del API (con `problem`, `status`/`statusCode`, `code` o `detail`).
  // Así nunca filtramos errores técnicos de red/JS como "Failed to fetch" o "Network" al usuario.
  const isStructuredApiError = Boolean(problem || code || status !== undefined || typeof candidate.detail === 'string');
  if (!isStructuredApiError) return {};
  // Las clases *CommandError usan `problem` (puede ser null) y rellenan `Error.message` con un texto sintético
  // ("La operacion no se pudo completar (NNN)"): si existe la propiedad `problem`, solo leemos detail/message de `problem`.
  const hasProblemField = 'problem' in candidate;
  const detail =
    cleanText(problem?.detail) ??
    cleanText(problem?.message) ??
    cleanText(candidate.detail) ??
    (hasProblemField ? undefined : cleanText(candidate.message));
  const retryable = typeof problem?.retryable === 'boolean' ? problem.retryable : undefined;
  return { code, detail, status, problem, retryable };
}

/**
 * Traduce códigos de error conocidos compartidos del API a mensajes en español.
 * Cuando el API ya envía un `detail` específico (p. ej. qué foto falta o qué ítems RIO
 * están pendientes), se conserva ese `detail` real en vez de ocultarlo.
 */
export function describeKnownApiErrorCode(info: ExtractedApiError): string | null {
  const { code, detail, problem } = info;
  if (!code) return null;

  switch (code) {
    case 'INVALID_SPLIT_PAYMENT':
      return 'El pago dividido no es válido: el segundo monto debe ser mayor que 0 y menor que el total, y cada medio de pago debe tener su propio número de operación.';
    case 'OPERATION_NUMBER_ALREADY_USED':
      return 'Ese número de operación ya fue registrado en otro pago. Verifica el voucher e ingresa el número correcto.';
    case 'NOTARY_EVALUATION_PERSISTENCE_ERROR':
      return 'No se pudo guardar la evaluación de la notaría por un problema del sistema. Intenta de nuevo; si persiste, avisa a soporte.';
    case 'ALCOHOL_TEST_VIDEO_REQUIRED':
      return 'Falta el video de la prueba del alcoholímetro. Es obligatorio con cualquier resultado: adjúntalo y vuelve a intentar.';
    case 'FUEL_AND_ODOMETER_PHOTOS_REQUIRED': {
      const missing = Array.isArray(problem?.missingZones)
        ? problem.missingZones.map((z) => ZONE_LABELS[z] ?? z)
        : [];
      if (missing.length === 1) {
        return (
          detail ??
          `El registro de combustible (RNC) exige la foto faltante de ${missing[0]}. Súbela en la sección «Fotos obligatorias del RNC» y vuelve a continuar.`
        );
      }
      return 'El registro de combustible (RNC) exige la foto del nivel de combustible y la foto del odómetro. Súbelas en la sección «Fotos obligatorias del RNC» y vuelve a continuar.';
    }
    case 'EVIDENCE_VIDEO_TOO_SHORT':
      return detail ?? 'El video del checklist debe durar al menos 5 minutos (300 segundos).';
    case 'RIO_PENDING_RESOLUTION':
    case 'VEHICLE_BLOCKED_BY_PENDING_ISSUES': {
      if (detail) {
        const pendingList = Array.isArray(problem?.pendingItems)
          ? problem.pendingItems
              .map((p) => p.observation || p.description || p.item)
              .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          : [];
        if (pendingList.length > 0 && !detail.includes(pendingList[0])) {
          return `${detail} Pendientes: ${pendingList.join('; ')}.`;
        }
        return detail;
      }
      return 'El vehículo tiene una observación RIO pendiente de subsanación que bloquea la entrega.';
    }
    case 'CHECKLIST_PHOTO_LIMIT_EXCEEDED':
      return (
        detail ??
        'El checklist ya alcanzó el máximo permitido de 35 fotos (las zonas de documentos y controles no cuentan).'
      );
    case 'CHECKLIST_VIDEO_LIMIT_EXCEEDED':
    case 'EVIDENCE_VIDEO_LIMIT_REACHED':
      return detail ?? 'El checklist ya alcanzó el máximo permitido de 3 videos (el video del alcoholímetro no cuenta).';
    case 'CHECKLIST_ITEM_OBSERVATION_REQUIRED': {
      if (detail) return detail;
      if (Array.isArray(problem?.items) && problem.items.length > 0) {
        return `Cada ítem marcado como «M» requiere una observación (mínimo 5 caracteres). Faltan observaciones en: ${problem.items.join(', ')}.`;
      }
      return 'Cada ítem marcado como «M» requiere una observación escrita de al menos 5 caracteres.';
    }
    case 'NO_ACTIVE_CONTRACT_TEMPLATE':
      return 'No hay plantilla de contrato activa para esta empresa.';
    case 'CONTRACT_TEMPLATE_FORMAT_UNSUPPORTED':
      return 'La plantilla activa está en formato DOCX; por ahora solo se genera desde plantillas PDF.';
    case 'CONTRACT_VOIDED':
      return detail ?? 'Este contrato fue anulado y ya no se puede visualizar ni imprimir.';
    case 'CONTRACT_TEMPLATE_STORAGE_ERROR':
      return detail ?? 'No pudimos descargar la plantilla del contrato desde el almacenamiento. Intenta de nuevo.';
    default:
      return null;
  }
}

/**
 * Devuelve el motivo real de un error del API en español.
 * 1. Si el código está en el catálogo compartido de códigos conocidos, usa su traducción (preservando `detail` específico).
 * 2. Si el error trae `detail` o `message` no genérico del servidor, lo muestra tal cual.
 * 3. Si no hubo respuesta o no hay detalle útil, usa `fallback`.
 */
export function describeApiError(error: unknown, fallback: string): string {
  const info = extractApiErrorInfo(error);
  const known = describeKnownApiErrorCode(info);
  if (known) return known;
  if (info.detail) return info.detail;
  return fallback;
}

export const NETWORK_ERROR_MESSAGE = 'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.';

/**
 * F2 · true cuando el fallo es de red/transporte (sin respuesta del servidor): `TypeError: Failed to fetch`,
 * `NetworkError`, `Load failed` (Safari), etc. Los errores estructurados del API nunca cuentan como red.
 */
export function isNetworkFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const info = extractApiErrorInfo(error);
  if (info.code || info.status !== undefined || info.problem) return false;
  return (
    error instanceof TypeError ||
    /failed to fetch|networkerror|network request failed|load failed|network error/i.test(error.message)
  );
}

/** F2 · Mensaje en español para cualquier error: red → texto de conexión; error técnico en inglés → `fallback`. */
export function describeErrorMessageSafe(error: unknown, fallback: string): string {
  if (isNetworkFailure(error)) return NETWORK_ERROR_MESSAGE;
  const info = extractApiErrorInfo(error);
  if (info.detail) return info.detail;
  // Errores simples con mensaje propio (ya en español) se conservan; solo se oculta lo de red.
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}
