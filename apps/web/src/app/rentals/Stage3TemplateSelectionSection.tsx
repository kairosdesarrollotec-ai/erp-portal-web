import type { ContractHolderType, ContractTemplateSelectionResponse } from './rentals-client';
import styles from './RentalStageForms.module.css';

type TemplateInfo = NonNullable<ContractTemplateSelectionResponse['template']>;

const TEMPLATE_TYPE_LABELS: Record<string, string> = {
  RENTAL_CONTRACT_NATURAL: 'Contrato de alquiler — persona natural',
  RENTAL_CONTRACT_NATURAL_DRIVER: 'Contrato de alquiler — persona natural con conductor',
  RENTAL_CONTRACT_LEGAL: 'Contrato de alquiler — persona jurídica',
  RENTAL_CONTRACT_LEGAL_DRIVER: 'Contrato de alquiler — persona jurídica con conductor',
  RENTAL_CONTRACT: 'Contrato de alquiler — general',
};

/**
 * W2: la plantilla de contrato es la misma para todos los vehículos; en BD/API puede venir con nombres
 * de prueba que incluyen marca/modelo (p. ej. «… Cherry Q22 v13 (prueba develop)»). Presentamos siempre
 * un nombre genérico por tipo de titular (y versión si viene en `versionNumber` o en el nombre).
 */
export function formatContractTemplateDisplayName(
  template: TemplateInfo,
  holderType: ContractHolderType,
  withCompanyDriver: boolean,
): string {
  const fallbackBase =
    `Contrato de alquiler — ${holderType === 'LEGAL' ? 'persona jurídica' : 'persona natural'}` +
    (withCompanyDriver ? ' con conductor' : '');
  const base = TEMPLATE_TYPE_LABELS[template.type] ?? fallbackBase;
  const versionFromField =
    typeof template.versionNumber === 'number' && Number.isFinite(template.versionNumber) && template.versionNumber > 0
      ? template.versionNumber
      : null;
  const versionMatch = versionFromField == null ? template.name.match(/\bv(\d+)\b/i) : null;
  const versionNum = versionFromField ?? (versionMatch ? Number(versionMatch[1]) : null);
  return versionNum != null ? `${base} (v${versionNum})` : base;
}

interface Stage3TemplateSelectionSectionProps {
  holderType: ContractHolderType;
  setHolderType: (val: ContractHolderType) => void;
  withCompanyDriver: boolean;
  setWithCompanyDriver: (val: boolean) => void;
  templateState: 'LOADING' | 'READY' | 'ERROR';
  templateSel: ContractTemplateSelectionResponse | null;
}

export function Stage3TemplateSelectionSection({
  holderType,
  setHolderType,
  withCompanyDriver,
  setWithCompanyDriver,
  templateState,
  templateSel,
}: Stage3TemplateSelectionSectionProps) {
  const displayName = templateSel?.template
    ? formatContractTemplateDisplayName(templateSel.template, holderType, withCompanyDriver)
    : null;

  return (
    <fieldset className={styles.fieldset}>
      <legend>Plantilla del contrato</legend>
      <div className={styles.chipRow} role="group" aria-label="Tipo de titular">
        <button
          type="button"
          aria-pressed={holderType === 'NATURAL'}
          className={`${styles.chip} ${holderType === 'NATURAL' ? styles.chipActive : ''}`}
          onClick={() => setHolderType('NATURAL')}
        >
          Persona natural
        </button>
        <button
          type="button"
          aria-pressed={holderType === 'LEGAL'}
          className={`${styles.chip} ${holderType === 'LEGAL' ? styles.chipActive : ''}`}
          onClick={() => setHolderType('LEGAL')}
        >
          Persona jurídica
        </button>
      </div>
      <label className={styles.checkboxRow}>
        <input type="checkbox" checked={withCompanyDriver} onChange={(e) => setWithCompanyDriver(e.target.checked)} />
        {' '}Con conductor de la empresa
      </label>
      {templateState === 'LOADING' && <p className={styles.statusText}>Buscando plantilla…</p>}
      {templateState === 'ERROR' && (
        <p className={styles.blockedNotice} role="alert">
          No pudimos consultar la plantilla del contrato. Intenta de nuevo.
        </p>
      )}
      {templateState === 'READY' && displayName && (
        <p className={styles.summaryLine} data-testid="contract-template-name">
          Plantilla: <strong>{displayName}</strong>
        </p>
      )}
      {templateState === 'READY' && templateSel?.template && templateSel.fallbackUsed && (
        <p className={styles.fieldHint} role="status">
          Aún no hay plantilla específica para esta combinación; se usará la plantilla general de alquiler.
        </p>
      )}
      {templateState === 'READY' && !templateSel?.template && (
        <p className={styles.blockedNotice} role="alert">
          No hay plantilla de contrato vigente para esta combinación. Pide a Administración que cargue una antes de formalizar.
        </p>
      )}
    </fieldset>
  );
}
