/**
 * Utilidad compartida para resolver y formatear un actor (correo + nombre) en toda la web.
 * Regla (11-dic-2026):
 * - Cuenta sin ficha de Personal vinculada -> muestra el correo.
 * - Cuenta con ficha vinculada -> muestra el correo (línea 1) y, debajo, el nombre (línea 2),
 *   solo si el nombre existe y es distinto del correo.
 * - Si el API aún no envía correo -> muestra el nombre.
 * - Nunca muestra fragmentos de UID ni el texto legado «Usuario <8 chars>».
 */

export interface ActorLike {
  id?: string | null;
  correo?: string | null;
  email?: string | null;
  nombre?: string | null;
  name?: string | null;
}

export interface ResolvedActorLines {
  /** Línea principal: correo si existe; si no, el nombre; si no, null. */
  primary: string | null;
  /** Línea secundaria más tenue: nombre cuando hay correo y el nombre es distinto del correo. */
  secondary: string | null;
  email: string | null;
  name: string | null;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UID_PREFIX_PATTERN = /^uid[-_][A-Za-z0-9_-]+$/i;
const FIREBASE_PREFIX_PATTERN = /^firebase[-_][A-Za-z0-9_-]+$/i;
const LEGACY_UID_LABEL_PATTERN = /^usuario\s+[a-z0-9_-]{6,12}$/i;

/**
 * Detecta cadenas que son identificadores técnicos (UID de Firebase, UUID o «Usuario <prefijo>»)
 * para jamás mostrarlos como nombre legible de persona.
 */
export function isTechnicalActorId(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.includes('@')) return false;
  if (UUID_PATTERN.test(trimmed)) return true;
  if (UID_PREFIX_PATTERN.test(trimmed)) return true;
  if (FIREBASE_PREFIX_PATTERN.test(trimmed)) return true;
  if (LEGACY_UID_LABEL_PATTERN.test(trimmed)) return true;
  // Firebase UIDs: 20–36 caracteres alfanuméricos sin espacios ni guiones con al menos un dígito o mezcla mayús/minús.
  if (trimmed.length >= 20 && trimmed.length <= 36 && /^[A-Za-z0-9]+$/.test(trimmed)) {
    const hasDigit = /\d/.test(trimmed);
    const hasUpper = /[A-Z]/.test(trimmed);
    const hasLower = /[a-z]/.test(trimmed);
    if ((hasDigit && (hasUpper || hasLower)) || (hasUpper && hasLower)) {
      return true;
    }
  }
  return false;
}

function cleanEmail(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.includes('@') ? trimmed : null;
}

function cleanHumanName(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || isTechnicalActorId(trimmed)) return null;
  return trimmed;
}

/**
 * Resuelve línea principal y línea secundaria a partir de correo, nombre y/o objeto actor.
 * Si en `name` o `fallback` llega un correo (compatibilidad hacia atrás), se promueve a correo.
 */
export function resolveActorLines(input: {
  actor?: ActorLike | null;
  email?: string | null;
  name?: string | null;
  fallback?: string | null;
}): ResolvedActorLines {
  const candidateEmails = [
    input.actor?.correo,
    input.actor?.email,
    input.email,
    cleanEmail(input.actor?.nombre),
    cleanEmail(input.actor?.name),
    cleanEmail(input.name),
    cleanEmail(input.fallback),
  ];
  let email: string | null = null;
  for (const c of candidateEmails) {
    const cleaned = cleanEmail(c);
    if (cleaned) {
      email = cleaned;
      break;
    }
  }

  const candidateNames = [
    input.actor?.nombre,
    input.actor?.name,
    input.name,
    input.fallback,
  ];
  let name: string | null = null;
  for (const c of candidateNames) {
    const cleaned = cleanHumanName(c);
    if (!cleaned) continue;
    // Si el único "nombre" es el mismo correo, no duplicarlo como nombre de persona.
    if (email && cleaned.toLowerCase() === email.toLowerCase()) continue;
    if (cleaned.includes('@')) continue;
    name = cleaned;
    break;
  }

  if (email) {
    return {
      primary: email,
      secondary: name && name.toLowerCase() !== email.toLowerCase() ? name : null,
      email,
      name,
    };
  }
  if (name) {
    return { primary: name, secondary: null, email: null, name };
  }
  return { primary: null, secondary: null, email: null, name: null };
}

/**
 * Formato en una sola línea (para `<option>`, tooltips o cadenas planas):
 * - correo + nombre distinto -> `correo · nombre`
 * - solo correo -> `correo`
 * - solo nombre -> `nombre`
 * - ninguno -> `emptyLabel`
 */
export function formatActorInline(
  input: {
    actor?: ActorLike | null;
    email?: string | null;
    name?: string | null;
    fallback?: string | null;
  },
  emptyLabel = 'Usuario no identificado',
): string {
  const { primary, secondary } = resolveActorLines(input);
  if (!primary) return emptyLabel;
  return secondary ? `${primary} · ${secondary}` : primary;
}
