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

function cleanText(raw: unknown): string | undefined {
  if (Array.isArray(raw)) {
    const joined = raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).join('. ').trim();
    return joined.length > 0 && !GENERIC_HTTP_MESSAGES.has(joined) ? joined : undefined;
  }
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || GENERIC_HTTP_MESSAGES.has(trimmed)) return undefined;
  return trimmed;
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
