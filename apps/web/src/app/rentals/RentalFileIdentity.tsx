/**
 * Expediente (EXP-01), sección 3: verificación de identidad del paso 3 (RENIEC sin notaría) y adjuntos del paso 3
 * (hoja del biométrico / constancia RENIEC). rentals.yaml 1.18.0.
 */
import { useEffect, useState } from 'react';
import { getFirebaseAuth } from '../providers/firebase';
import { formatLimaDateTime } from '../shared/lima-time';
import { ActorLabel } from '../shared/actors/ActorLabel';
import { listRentalEvidence, type RentalFileReniecExtras, type RentalFileResponse } from './rentals-client';
import { STEP3_ZONE_LABELS, step3Evidence, type Step3Zone } from './stage3-attachments';
import { IDENTITY_MODE_LABELS, RENIEC_RESULT_LABELS } from './stage3-reniec';
import styles from './RentalFileScreen.module.css';

type ReniecVerification = NonNullable<RentalFileResponse['verifications']['reniec']>;

const STATUS_LABELS: Record<string, string> = {
  VERIFIED: 'Verificado',
  EXCEPTION: 'Excepción de Gerencia',
  PENDING: 'Pendiente',
};

function show(val: string | null | undefined): string {
  return val ? val : 'No registrado';
}

/** Filas <dl> de la verificación RENIEC; con NOT_APPLICABLE (o sin dato) mantiene «No aplica». */
export function RentalFileReniecRows({ reniec }: { reniec: ReniecVerification | undefined }) {
  const status = reniec?.status;
  if (!reniec || status === 'NOT_APPLICABLE' || !status) {
    const mode = (reniec as RentalFileReniecExtras | undefined)?.identityMode;
    return (
      <>
        <div className={styles.dlItem}>
          <dt className={styles.dt}>Validación RENIEC</dt>
          <dd className={styles.dd}>
            <span className={styles.tagNotApplicable}>No aplica</span>
            {mode === 'NOTARY' ? ' (verificación con notaría)' : ' (fuera de MVP)'}
          </dd>
        </div>
      </>
    );
  }
  const x = reniec as ReniecVerification & RentalFileReniecExtras;
  return (
    <>
      <div className={styles.dlItem}>
        <dt className={styles.dt}>Validación RENIEC</dt>
        <dd className={styles.dd}>
          <span className={status === 'VERIFIED' ? styles.tagPresent : styles.tagNotApplicable}>
            {STATUS_LABELS[status] ?? status}
          </span>
        </dd>
      </div>
      <div className={styles.dlItem}>
        <dt className={styles.dt}>Modalidad de identidad</dt>
        <dd className={styles.dd} data-testid="file-identity-mode">
          {x.identityMode ? IDENTITY_MODE_LABELS[x.identityMode] : 'No registrado'}
        </dd>
      </div>
      <div className={styles.dlItem}>
        <dt className={styles.dt}>Fecha verificación RENIEC</dt>
        <dd className={styles.dd}>{x.verifiedAt ? formatLimaDateTime(x.verifiedAt) : 'No registrado'}</dd>
      </div>
      <div className={styles.dlItem}>
        <dt className={styles.dt}>Registrado por (RENIEC)</dt>
        <dd className={styles.dd} data-testid="file-reniec-registered-by">
          <ActorLabel
            email={x.verifiedByEmail}
            name={x.verifiedByName}
            fallback={x.verifiedBy}
            emptyLabel={x.verifiedBy ? 'Usuario no identificado' : 'No registrado'}
          />
        </dd>
      </div>
      <div className={styles.dlItem}>
        <dt className={styles.dt}>Verificador RENIEC</dt>
        <dd className={styles.dd} data-testid="file-reniec-verifier">{show(x.verifierName)}</dd>
      </div>
      <div className={styles.dlItem}>
        <dt className={styles.dt}>Resultado RENIEC</dt>
        <dd className={styles.dd}>{x.result ? RENIEC_RESULT_LABELS[x.result] : 'No registrado'}</dd>
      </div>
      <div className={styles.dlItem}>
        <dt className={styles.dt}>Antecedentes revisados</dt>
        <dd className={styles.dd}>
          {x.backgroundCheckReviewed === true ? 'Sí' : x.backgroundCheckReviewed === false ? 'No' : 'No registrado'}
        </dd>
      </div>
      {status === 'EXCEPTION' && (
        <div className={styles.dlItem}>
          <dt className={styles.dt}>Motivo de la excepción RENIEC</dt>
          <dd className={styles.dd}>{show(x.reason)}</dd>
        </div>
      )}
    </>
  );
}

interface AttachmentsProps {
  rentalId: string;
  companyId: string;
  branchId: string;
}

/** Lista los adjuntos del paso 3 registrados (best-effort: si la consulta falla o no hay permiso, no muestra nada). */
export function RentalFileStep3Attachments({ rentalId, companyId, branchId }: AttachmentsProps) {
  const [items, setItems] = useState<{ id: string; zone: Step3Zone; uploadedAt: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const user = getFirebaseAuth().currentUser;
        if (!user) return;
        const idToken = await user.getIdToken();
        const all = await listRentalEvidence(idToken, rentalId, companyId, branchId);
        if (!cancelled) setItems(step3Evidence(all).map((e) => ({ id: e.id, zone: e.zone as Step3Zone, uploadedAt: e.uploadedAt })));
      } catch {
        // Sin permiso o sin red: el expediente se sigue mostrando sin esta lista.
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [rentalId, companyId, branchId]);

  if (items.length === 0) return null;
  return (
    <div className={styles.dlItem} data-testid="file-step3-attachments">
      <dt className={styles.dt}>Adjuntos del paso 3</dt>
      <dd className={styles.dd}>
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              {STEP3_ZONE_LABELS[item.zone].label} - subido el {formatLimaDateTime(item.uploadedAt)}
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}
