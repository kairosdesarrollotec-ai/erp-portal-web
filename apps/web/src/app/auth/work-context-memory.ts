import type { WorkContextAssignment } from './work-context-client';

const KEY = 'kairos-erp:work-context';

interface RememberedContext {
  companyId: string;
  branchId: string;
}

/** Recuerda la empresa/sede elegida para que recargar o abrir una URL directa no pierda el contexto. Usa localStorage con fallback a sessionStorage. */
export function rememberWorkContext(ctx: RememberedContext): void {
  const val = JSON.stringify({ companyId: ctx.companyId, branchId: ctx.branchId });
  try {
    localStorage.setItem(KEY, val);
  } catch {
    // localStorage no disponible
  }
  try {
    sessionStorage.setItem(KEY, val);
  } catch {
    // sessionStorage no disponible
  }
}

export function forgetWorkContext(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // sin efecto
  }
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // sin efecto
  }
}

/** Devuelve la asignación recordada solo si el usuario actual sigue teniéndola; si no, null. */
export function recallWorkContext(assignments: WorkContextAssignment[]): WorkContextAssignment | null {
  try {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch {
      // ignore storage errors
    }
    if (!raw) {
      try {
        raw = sessionStorage.getItem(KEY);
      } catch {
        // ignore storage errors
      }
    }
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<RememberedContext>;
    return assignments.find((a) => a.companyId === saved.companyId && a.branchId === saved.branchId) ?? null;
  } catch {
    return null;
  }
}
