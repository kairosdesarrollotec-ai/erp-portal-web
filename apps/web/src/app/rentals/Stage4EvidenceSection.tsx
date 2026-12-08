import { useRef, type ChangeEvent } from "react";
import { Button } from "../../design-system";
import { RequestEvidenceDeletionButton } from "../evidence/RequestEvidenceDeletionButton";
import type { useOpenEvidenceDeletions } from "../evidence/useOpenEvidenceDeletions";
import { ZONE_PHOTO_GUIDES } from "../shared/zone-photo-guides";
import { formatLimaTime } from "../shared/lima-time";
import type { RentalEvidenceResponse, RentalEvidenceZone, RentalEvidenceType } from "./rentals-client";
import styles from "./RentalStageForms.module.css";

const ZONES: { value: RentalEvidenceZone; label: string }[] = [
  { value: "FRONTAL", label: "Frontal" },
  { value: "LATERAL_IZQUIERDO", label: "Lateral izquierdo" },
  { value: "LATERAL_DERECHO", label: "Lateral derecho" },
  { value: "POSTERIOR", label: "Posterior" },
  { value: "INTERIOR", label: "Interior" },
];

/** N1: zonas de los pasos 2 y 3 que también aparecen en la lista; se muestran en español, nunca el código. */
const OTHER_ZONE_LABELS: Record<string, string> = {
  ALCOHOL_TEST: "Prueba de alcoholemia",
  MTC: "Consulta MTC",
  BIOMETRIC_SHEET: "Hoja biométrica",
  RENIEC_RECORD: "Verificación RENIEC",
};

function zoneLabel(zone: string): string {
  return ZONES.find((z) => z.value === zone)?.label ?? OTHER_ZONE_LABELS[zone] ?? zone;
}

interface Stage4EvidenceSectionProps {
  zone: RentalEvidenceZone;
  onZoneChange: (zone: RentalEvidenceZone) => void;
  photosCount: number;
  requiredPhotos: number;
  pendingCount: number;
  videosCount: number;
  requiredVideos: number;
  uploadingPhoto: boolean;
  /** F5: avance del lote en curso (archivos terminados de total). */
  uploadProgress?: { done: number; total: number; type: "PHOTO" | "VIDEO" } | null;
  uploadingVideo: boolean;
  onFilesSelected: (type: RentalEvidenceType, files: File[]) => void;
  uploadError: string | null;
  uploadNotice?: string | null;
  evidence: RentalEvidenceResponse[];
  context?: { companyId: string; branchId: string } | null;
  id?: string;
  isOnline: boolean;
  openDeletions: ReturnType<typeof useOpenEvidenceDeletions>;
}

export function Stage4EvidenceSection({
  zone,
  onZoneChange,
  photosCount,
  requiredPhotos,
  pendingCount,
  videosCount,
  requiredVideos,
  uploadingPhoto,
  uploadProgress,
  uploadingVideo,
  onFilesSelected,
  uploadError,
  uploadNotice,
  evidence,
  context,
  id,
  isOnline,
  openDeletions,
}: Stage4EvidenceSectionProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  function onPhotoInputChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length > 0) void onFilesSelected("PHOTO", files);
  }

  function onVideoInputChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length > 0) void onFilesSelected("VIDEO", files);
  }

  return (
    <>
      <label className={styles.fieldLabel}>
        Zona del vehículo
        <select
          className={styles.select}
          value={zone}
          onChange={(e) => onZoneChange(e.target.value as RentalEvidenceZone)}
        >
          {ZONES.map((z) => (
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
          {pendingCount > 0 && ` + ${pendingCount} local`})
        </legend>
        <div className={styles.evidenceToolbar}>
          <Button
            variant="secondary"
            disabled={uploadingPhoto || photosCount >= requiredPhotos}
            onClick={() => photoInputRef.current?.click()}
          >
            {uploadingPhoto ? (uploadProgress?.type === "PHOTO" ? `Subiendo ${uploadProgress.done} de ${uploadProgress.total}…` : "Subiendo…") : "Agregar fotos"}
          </Button>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/webp"
            multiple
            capture="environment"
            style={{ display: "none" }}
            onChange={onPhotoInputChange}
          />
        </div>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Fotos registradas por zona (informativo · 35 fotos en total)</legend>
        <ul className={styles.evidenceList}>
          {ZONES.map((z) => {
            const count = evidence.filter((e) => e.zone === z.value && e.type === "PHOTO").length;
            return (
              <li key={z.value} className={styles.evidenceListItem}>
                <span>{z.label}</span>
                <span>
                  {count} foto{count !== 1 ? "s" : ""}
                </span>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>
          Videos ({videosCount}/{requiredVideos})
        </legend>
        <div className={styles.evidenceToolbar}>
          <Button
            variant="secondary"
            disabled={uploadingVideo || videosCount >= requiredVideos}
            onClick={() => videoInputRef.current?.click()}
          >
            {uploadingVideo ? (uploadProgress?.type === "VIDEO" ? `Subiendo ${uploadProgress.done} de ${uploadProgress.total}…` : "Subiendo…") : videosCount >= requiredVideos ? "Tope alcanzado (3 videos)" : "Agregar video"}
          </Button>
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm"
            style={{ display: "none" }}
            onChange={onVideoInputChange}
          />
        </div>
      </fieldset>

      {uploadNotice && (
        <p className={styles.summaryLine} role="status" data-testid="upload-cap-notice">
          {uploadNotice}
        </p>
      )}
      {uploadError && <p className={styles.evidenceError} role="alert">{uploadError}</p>}

      {evidence.length > 0 && (
        <ul className={styles.evidenceList}>
          {evidence.map((item) => (
            <li key={item.id} className={styles.evidenceListItem}>
              <span>
                {item.type === "PHOTO" ? "Foto" : "Video"} ·{" "}
                {zoneLabel(item.zone)}
              </span>
              <span>{formatLimaTime(item.uploadedAt)}</span>
              {context && id && (
                <RequestEvidenceDeletionButton
                  companyId={context.companyId}
                  branchId={context.branchId}
                  targetKind="RENTAL"
                  targetId={id}
                  evidenceId={item.id}
                  label={`${item.type === "PHOTO" ? "foto" : "video"} ${zoneLabel(item.zone)}`}
                  openRequest={openDeletions.byEvidence[item.id] as never}
                  disabled={!isOnline}
                  onRequested={openDeletions.track}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
