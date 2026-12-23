import { useRef, type ChangeEvent } from "react";
import { Button } from "../../design-system";
import { RETURN_ZONES } from "./return-evidence";
import { UploadHint } from "../shared/UploadHint";
import { getUploadRule } from "../shared/upload-rules";
import { formatEvidenceActionLabel, formatEvidenceListLabel } from "../shared/evidence-labels";
import { ZONE_PHOTO_GUIDES } from "../shared/zone-photo-guides";
import { mapsLink } from "../shared/evidence-photo-capture";
import { RequestEvidenceDeletionButton } from "../evidence/RequestEvidenceDeletionButton";
import { useOpenEvidenceDeletions } from "../evidence/useOpenEvidenceDeletions";
import type { ReturnEvidenceResponse } from "./returns-client";
import styles from "./ReturnForms.module.css";

interface ChecklistEvidenceSectionProps {
  zone: string;
  onZoneChange: (zone: string) => void;
  photosCount: number;
  requiredPhotos: number;
  videosCount: number;
  requiredVideos: number;
  totalPending: number;
  photoPct: number;
  canCapture: boolean;
  uploading: boolean;
  onFiles: (kind: "PHOTO" | "VIDEO", e: ChangeEvent<HTMLInputElement>, source?: "CAMERA" | "GALLERY") => void;
  error?: string | null;
  queueError?: string | null;
  uploadNotice?: string | null;
  evidence: ReturnEvidenceResponse[];
  context?: { companyId: string; branchId: string } | null;
  id?: string;
  online: boolean;
  openDeletions: ReturnType<typeof useOpenEvidenceDeletions>;
}

export function ChecklistEvidenceSection({
  zone,
  onZoneChange,
  photosCount,
  requiredPhotos,
  videosCount,
  requiredVideos,
  totalPending,
  photoPct,
  canCapture,
  uploading,
  onFiles,
  error,
  queueError,
  uploadNotice,
  evidence,
  context,
  id,
  online,
  openDeletions,
}: ChecklistEvidenceSectionProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <label className={styles.fieldLabel}>
        Zona del vehículo
        <select className={styles.select} value={zone} onChange={(e) => onZoneChange(e.target.value)}>
          {RETURN_ZONES.map((z) => (
            <option key={z.value} value={z.value}>
              {z.label}
            </option>
          ))}
        </select>
      </label>

      {ZONE_PHOTO_GUIDES[zone] && (
        <p className={styles.summaryLine} data-testid="zone-photo-guide">
          <strong>Guía para esta zona:</strong> {ZONE_PHOTO_GUIDES[zone]}
        </p>
      )}

      <fieldset className={styles.fieldset}>
        <legend>
          Fotos ({photosCount}/{requiredPhotos}
          {totalPending > 0 ? ` + ${totalPending} en cola` : ""})
        </legend>
        <div
          className={styles.meter}
          role="progressbar"
          aria-label="Progreso de fotos"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={photoPct}
        >
          <div className={styles.meterFill} style={{ width: `${photoPct}%` }} />
        </div>
        <div className={styles.evidenceToolbar}>
          <Button
            variant="secondary"
            disabled={!canCapture || photosCount >= requiredPhotos}
            onClick={() => photoInputRef.current?.click()}
          >
            {uploading ? "Subiendo…" : "Agregar fotos"}
          </Button>
          <input
            ref={photoInputRef}
            type="file"
            accept={getUploadRule("RETURN_EVIDENCE_PHOTO").accept}
            capture="environment"
            multiple
            hidden
            aria-label="Seleccionar fotos"
            onChange={(e) => onFiles("PHOTO", e)}
          />
          <Button
            variant="secondary"
            disabled={!canCapture || photosCount >= requiredPhotos}
            onClick={() => galleryInputRef.current?.click()}
          >
            Elegir de galería
          </Button>
          <input
            ref={galleryInputRef}
            type="file"
            accept={getUploadRule("RETURN_EVIDENCE_PHOTO").accept}
            multiple
            hidden
            aria-label="Fotos de galería"
            onChange={(e) => onFiles("PHOTO", e, "GALLERY")}
          />
          <UploadHint category="RETURN_EVIDENCE_PHOTO" className={styles.summaryLine} />
        </div>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>
          Videos ({videosCount}/{requiredVideos})
        </legend>
        <div className={styles.evidenceToolbar}>
          <Button
            variant="secondary"
            disabled={!canCapture || videosCount >= requiredVideos}
            onClick={() => videoInputRef.current?.click()}
          >
            {uploading ? "Subiendo…" : "Agregar video"}
          </Button>
          <input
            ref={videoInputRef}
            type="file"
            accept={getUploadRule("RETURN_EVIDENCE_VIDEO").accept}
            capture="environment"
            hidden
            aria-label="Seleccionar video"
            onChange={(e) => onFiles("VIDEO", e)}
          />
          <UploadHint category="RETURN_EVIDENCE_VIDEO" className={styles.summaryLine} />
        </div>
      </fieldset>

      {uploadNotice && (
        <p className={styles.summaryLine} role="status" data-testid="upload-cap-notice">
          {uploadNotice}
        </p>
      )}
      {(error ?? queueError) && (
        <p className={styles.evidenceError} role="alert">
          {error ?? queueError}
        </p>
      )}

      <fieldset className={styles.fieldset}>
        <legend>Progreso por zona</legend>
        <ul className={styles.evidenceList}>
          {RETURN_ZONES.map((z) => {
            const photos = evidence.filter((e) => e.zone === z.value && e.type === "PHOTO").length;
            const videos = evidence.filter((e) => e.zone === z.value && e.type === "VIDEO").length;
            return (
              <li key={z.value} className={styles.evidenceListItem}>
                <span>{z.label}</span>
                <span>
                  {photos} fotos · {videos} videos
                </span>
              </li>
            );
          })}
        </ul>
      </fieldset>

      {evidence.length > 0 && (
        <fieldset className={styles.fieldset}>
          <legend>Archivos subidos</legend>
          <ul className={styles.evidenceList}>
            {evidence.map((item) => {
              const etiqueta = (item as ReturnEvidenceResponse & { etiqueta?: string | null }).etiqueta;
              return (
                <li key={item.id} className={styles.evidenceListItem}>
                  <span>{formatEvidenceListLabel({ type: item.type, zone: item.zone, etiqueta })}</span>
                  {item.capture?.source && (
                    <span data-testid="evidence-capture-badge">
                      {item.capture.source === "CAMERA" ? "Cámara" : "Galería"}
                      {item.capture.latitude != null && item.capture.longitude != null && (
                        <>
                          {" · "}
                          <a href={mapsLink(item.capture.latitude, item.capture.longitude)} target="_blank" rel="noreferrer">
                            Ubicación
                          </a>
                        </>
                      )}
                    </span>
                  )}
                  {context && id && (
                    <RequestEvidenceDeletionButton
                      companyId={context.companyId}
                      branchId={context.branchId}
                      targetKind="RETURN"
                      targetId={id}
                      evidenceId={item.id}
                      label={formatEvidenceActionLabel({ type: item.type, zone: item.zone, etiqueta })}
                      openRequest={openDeletions.byEvidence[item.id] as never}
                      disabled={!online}
                      onRequested={openDeletions.track}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
    </>
  );
}
