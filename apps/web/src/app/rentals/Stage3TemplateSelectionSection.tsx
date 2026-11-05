import type { ContractHolderType, ContractTemplateSelectionResponse } from './rentals-client';
import styles from './RentalStageForms.module.css';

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
      {templateState === 'READY' && templateSel?.template && (
        <p className={styles.summaryLine}>
          Plantilla: <strong>{templateSel.template.name}</strong>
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
