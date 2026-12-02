import { formatOtherEvidenceBreakdown, summarizeEvidence, type EvidenceLikeItem } from '../shared/evidence-summary';
import styles from './RentalFileScreen.module.css';

interface InspectionEvidenceData {
  photoCount?: number | null;
  videoCount?: number | null;
  checklistPhotoCount?: number | null;
  checklistVideoCount?: number | null;
  otherEvidenceCount?: number | null;
  otherEvidenceByZone?: Record<string, number> | null;
  evidenceUrls?: string[] | null;
}

interface RentalFileInspectionEvidenceProps {
  inspection: InspectionEvidenceData;
  /** Lista de evidencias cargada en cliente (opcional; permite separar por zona si el API aún no entrega checklist*Count). */
  evidenceItems?: readonly (EvidenceLikeItem & { id?: string; objectUrl?: string })[] | null;
  testIdPrefix: string;
}

function isSafeHttpUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url);
}

/**
 * W4 · Resumen de evidencias de inspección en el Expediente digital:
 * muestra el conteo del checklist (de 35 y 3), «Recepción completa» solo al cumplir ambos,
 * y aparte «Otras evidencias» agrupadas por tipo.
 */
export function RentalFileInspectionEvidence({
  inspection,
  evidenceItems,
  testIdPrefix,
}: RentalFileInspectionEvidenceProps) {
  const summary = summarizeEvidence({
    evidence: evidenceItems,
    checklistPhotoCount: inspection.checklistPhotoCount,
    checklistVideoCount: inspection.checklistVideoCount,
    otherEvidenceCount: inspection.otherEvidenceCount,
    otherEvidenceByZone: inspection.otherEvidenceByZone,
    fallbackPhotoCount: inspection.photoCount,
    fallbackVideoCount: inspection.videoCount,
  });

  const safeUrls = (inspection.evidenceUrls ?? []).filter(isSafeHttpUrl);
  const otherBreakdown = formatOtherEvidenceBreakdown(summary.otherByType);

  return (
    <>
      <div className={styles.dlItem} data-testid={`${testIdPrefix}-checklist-evidence`}>
        <dt className={styles.dt}>Evidencias del checklist</dt>
        <dd className={styles.dd}>
          {summary.checklistPhotoCount} fotos · {summary.checklistVideoCount} videos (de 35 y 3)
          {summary.isComplete && (
            <>
              {' '}
              <span className={styles.tagPresent} data-testid={`${testIdPrefix}-complete-badge`}>
                Recepción completa
              </span>
            </>
          )}
        </dd>
      </div>
      {summary.otherEvidenceCount > 0 && (
        <div className={styles.dlItem} data-testid={`${testIdPrefix}-other-evidence`}>
          <dt className={styles.dt}>Otras evidencias</dt>
          <dd className={styles.dd}>
            {summary.otherEvidenceCount} {summary.otherEvidenceCount === 1 ? 'evidencia' : 'evidencias'}
            {otherBreakdown ? `: ${otherBreakdown}` : ''}
          </dd>
        </div>
      )}
      {safeUrls.length > 0 && (
        <div className={styles.dlItem}>
          <dt className={styles.dt}>Enlaces a evidencias seguras ({safeUrls.length})</dt>
          <dd className={styles.dd}>
            <div className={styles.evidenceLinks}>
              {safeUrls.map((url, i) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={styles.evidencePill}
                >
                  Evidencia #{i + 1}
                </a>
              ))}
            </div>
          </dd>
        </div>
      )}
    </>
  );
}
