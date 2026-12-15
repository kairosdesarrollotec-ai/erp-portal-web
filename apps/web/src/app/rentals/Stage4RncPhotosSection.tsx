import { useRef, type ChangeEvent } from "react";
import { Button } from "../../design-system";
import { UploadHint } from "../shared/UploadHint";
import { getUploadRule } from "../shared/upload-rules";
import { RNC_PHOTO_SLOTS, countRncPhotos, type RncEvidenceLike, type RncPhotoZone } from "./rnc-photos";
import styles from "./RentalStageForms.module.css";

interface Stage4RncPhotosSectionProps {
  evidence: readonly RncEvidenceLike[];
  uploadingZone: RncPhotoZone | null;
  onPhotoSelected: (zone: RncPhotoZone, file: File) => void;
  disabled?: boolean;
}

/** Fotos obligatorias del RNC (Formato 06): nivel de combustible y odómetro. */
export function Stage4RncPhotosSection({ evidence, uploadingZone, onPhotoSelected, disabled = false }: Stage4RncPhotosSectionProps) {
  const inputs = useRef<Partial<Record<RncPhotoZone, HTMLInputElement | null>>>({});

  function onChange(zone: RncPhotoZone, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onPhotoSelected(zone, file);
  }

  return (
    <fieldset className={styles.fieldset} data-testid="rnc-photos">
      <legend>Fotos obligatorias del RNC (combustible y odómetro)</legend>
      <p className={styles.fieldHint}>
        <UploadHint category="RENTAL_EVIDENCE_PHOTO" />
      </p>
      <ul className={styles.evidenceList}>
        {RNC_PHOTO_SLOTS.map((slot) => {
          const count = countRncPhotos(evidence, slot.zone);
          const uploading = uploadingZone === slot.zone;
          return (
            <li key={slot.zone} className={styles.evidenceListItem}>
              <span>
                {slot.label} *
                <br />
                <small>{slot.guide}</small>
              </span>
              <span>
                <span data-testid={`rnc-photo-status-${slot.zone}`}>{count > 0 ? `Registrada (${count})` : "Pendiente"}</span>{" "}
                <Button variant="secondary" disabled={disabled || uploading} onClick={() => inputs.current[slot.zone]?.click()}>
                  {uploading ? "Subiendo…" : count > 0 ? "Agregar otra foto" : "Subir foto"}
                </Button>
                <input
                  ref={(el) => {
                    inputs.current[slot.zone] = el;
                  }}
                  type="file"
                  accept={getUploadRule("RENTAL_EVIDENCE_PHOTO").accept}
                  capture="environment"
                  aria-label={slot.label}
                  data-testid={`rnc-photo-input-${slot.zone}`}
                  style={{ display: "none" }}
                  onChange={(e) => onChange(slot.zone, e)}
                />
              </span>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
