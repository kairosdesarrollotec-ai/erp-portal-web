import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getFirebaseAuth } from '../providers/firebase';
import { getWorkContextAssignments } from '../auth/work-context-client';
import { recallWorkContext } from '../auth/work-context-memory';

export interface HeaderWorkContext {
  companyId: string | null;
  companyName?: string;
  branchId: string | null;
  branchName?: string;
}

interface NavState {
  companyId?: string;
  companyName?: string;
  branchId?: string;
  branchName?: string;
}

/**
 * O-64: empresa/sede que muestra el header y que usa la campana de notificaciones.
 * Prioridad: location.state (navegación normal) y, si no viene (recarga directa por URL o
 * tras iniciar sesión), la misma resolución que usan las pantallas: única asignación del
 * usuario o la sede recordada (work-context-memory). Con varias asignaciones y ninguna
 * recordada se queda sin contexto (la campana pide elegir sede).
 */
export function useHeaderWorkContext(): HeaderWorkContext {
  const location = useLocation();
  const nav = (location.state ?? {}) as NavState;
  const navCompanyId = nav.companyId ?? null;
  const navBranchId = nav.branchId ?? null;
  const [resolved, setResolved] = useState<HeaderWorkContext | null>(null);

  useEffect(() => {
    if (navCompanyId && navBranchId) return;
    let cancelled = false;
    void (async () => {
      try {
        const user = getFirebaseAuth().currentUser;
        if (!user) return;
        const idToken = await user.getIdToken();
        const assignments = await getWorkContextAssignments(idToken);
        if (cancelled) return;
        const found = assignments.length === 1 ? assignments[0] : recallWorkContext(assignments);
        if (!found) return;
        setResolved({
          companyId: found.companyId,
          companyName: found.companyName,
          branchId: found.branchId,
          branchName: found.branchName,
        });
      } catch {
        // sin red o sin sesión: el header queda sin contexto y la campana avisa que hay que elegir sede
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [navCompanyId, navBranchId]);

  if (navCompanyId && navBranchId) {
    return { companyId: navCompanyId, companyName: nav.companyName, branchId: navBranchId, branchName: nav.branchName };
  }
  if (resolved) return resolved;
  return { companyId: navCompanyId, companyName: nav.companyName, branchId: navBranchId, branchName: nav.branchName };
}
