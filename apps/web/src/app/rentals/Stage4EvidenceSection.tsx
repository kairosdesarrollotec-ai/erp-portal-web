import { useRef, type ChangeEvent } from "react";
import { Button } from "../../design-system";
import { RequestEvidenceDeletionButton } from "../evidence/RequestEvidenceDeletionButton";
import type { useOpenEvidenceDeletions } from "../evidence/useOpenEvidenceDeletions";
import { ZONE_PHOTO_GUIDES } from "../shared/zone-photo-guides";
import { UploadHint } from "../shared/UploadHint";
import { getUploadRule } from "../shared/upload-rules";
import { formatEvidenceActionLabel, formatEvidenceListLabel } from "../shared/evidence-labels";
import { formatLimaTime } from "../shared/lima-time";
import { mapsLink, type EvidenceCaptureSource } from "../shared/evidence-photo-capture";
import type { RentalEvidenceResponse, RentalEvidenceZone, RentalEvidenceType } from "./rentals-client";
import styles from "./RentalStageForms.module.css";

const ZONES: { value: RentalEvidenceZone; label: string }[] = [
  { value: "FRONTAL", label: "Frontal" },
  { value: "LATERAL_IZQUIERDO", label: "Lateral izquierdo" },
  { value: "LATERAL_DERECHO", label: "Lateral derecho" },
  { value: "POSTERIOR", label: "Posterior" },
  { value: "INTERIOR", label: "Interior" },
];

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
  onFilesSelected: (type: RentalEvidenceType, files: File[], source?: EvidenceCaptureSource) => void;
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
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const missingPhotos = Math.max(0, requiredPhotos - photosCount);
  const missingVideos = Math.max(0, requiredVideos - videosCount);

  function onPhotoInputChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length > 0) void onFilesSelected("PHOTO", files, "CAMERA");
  }

  function onGalleryInputChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length > 0) void onFilesSelected("PHOTO", files, "GALLERY");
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
            {uploadingPhoto ? (uploadProgress?.type === "PHOTO" ? `Subiendo ${uploadProgress.done} de ${uploadProgress.total}…` : "Subiendo…") : "Tomar foto"}
          </Button>
          <Button
            variant="secondary"
            disabled={uploadingPhoto || photosCount >= requiredPhotos}
            onClick={() => galleryInputRef.current?.click()}
          >
            Elegir de galería
          </Button>
          <UploadHint category="RENTAL_EVIDENCE_PHOTO" className={styles.fieldHint} />
          <input
            ref={photoInputRef}
            type="file"
            accept={getUploadRule("RENTAL_EVIDENCE_PHOTO").accept}
            multiple
            capture="environment"
            aria-label="Seleccionar fotos"
            style={{ display: "none" }}
            onChange={onPhotoInputChange}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept={getUploadRule("RENTAL_EVIDENCE_PHOTO").accept}
            multiple
            aria-label="Fotos de galería"
            style={{ display: "none" }}
            onChange={onGalleryInputChange}
          />
        </div>
        <p className={styles.fieldHint} data-testid="missing-photos-counter">
          {missingPhotos > 0
            ? `Faltan ${missingPhotos} foto${missingPhotos === 1 ? "" : "s"} obligatoria${missingPhotos === 1 ? "" : "s"} (de ${requiredPhotos}).`
            : `Completo (${requiredPhotos}/${requiredPhotos} fotos).`}
        </p>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Fotos registradas por zona (35 fotos obligatorias en total)</legend>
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
          <UploadHint category="RENTAL_EVIDENCE_VIDEO" className={styles.fieldHint} />
          <input
            ref={videoInputRef}
            type="file"
            accept={getUploadRule("RENTAL_EVIDENCE_VIDEO").accept}
            aria-label="Seleccionar video"
            style={{ display: "none" }}
            onChange={onVideoInputChange}
          />
        </div>
        <p className={styles.fieldHint} data-testid="missing-videos-counter">
          {missingVideos > 0
            ? `Faltan ${missingVideos} video${missingVideos === 1 ? "" : "s"} obligatorio${missingVideos === 1 ? "" : "s"} (de ${requiredVideos}).`
            : `Completo (${requiredVideos}/${requiredVideos} videos).`}
        </p>
      </fieldset>

      {uploadNotice && (
        <p className={styles.summaryLine} role="status" data-testid="upload-cap-notice">
          {uploadNotice}
        </p>
      )}
      {uploadError && <p className={styles.evidenceError} role="alert">{uploadError}</p>}

      {evidence.length > 0 && (
        <ul className={styles.evidenceList}>
          {evidence.map((item) => {
            const etiqueta = (item as RentalEvidenceResponse & { etiqueta?: string | null }).etiqueta;
            return (
              <li key={item.id} className={styles.evidenceListItem}>
                <span>{formatEvidenceListLabel({ type: item.type, zone: item.zone, etiqueta })}</span>
                <span>{formatLimaTime(item.uploadedAt)}</span>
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
                    targetKind="RENTAL"
                    targetId={id}
                    evidenceId={item.id}
                    label={formatEvidenceActionLabel({ type: item.type, zone: item.zone, etiqueta })}
                    openRequest={openDeletions.byEvidence[item.id] as never}
                    disabled={!isOnline}
                    onRequested={openDeletions.track}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
