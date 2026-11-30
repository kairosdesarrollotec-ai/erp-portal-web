import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

interface WorkContext {
  companyId: string;
  branchId: string;
}

/**
 * T9: navegacion hacia pasos anteriores del asistente sin perder lo cargado (cada paso conserva su borrador y los datos
 * ya guardados en el expediente). Solo aplica a las etapas 1 a 3, donde el API deja re-guardar; con el contrato
 * formalizado (etapa 4) se vuelve unicamente con «Reabrir contratacion» de Gerencia.
 */
export function useWizardBack(id: string, stage: 2 | 3, context: WorkContext | null) {
  const navigate = useNavigate();
  const goTo = useCallback(
    (step: number) => navigate(`/alquileres/${id}/entrega-0${step}`, { state: context ?? undefined }),
    [navigate, id, context],
  );
  const onBack = useCallback(() => goTo(stage - 1), [goTo, stage]);
  const onStepSelect = useCallback((step: 1 | 2 | 3 | 4 | 5) => goTo(step), [goTo]);
  return { onBack, onStepSelect };
}
