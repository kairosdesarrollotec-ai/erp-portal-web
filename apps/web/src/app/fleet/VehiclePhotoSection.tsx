import { type RefObject, type ChangeEvent } from 'react';
import { Camera } from 'lucide-react';
import { Button } from '../../design-system';
import { UploadHint } from '../shared/UploadHint';
import { getUploadRule } from '../shared/upload-rules';
import styles from './NewVehicleModal.module.css';

interface VehiclePhotoSectionProps {
  photoPreviewUrl: string | null;
  existingPhotoUrl: string;
  isSubmitting: boolean;
  fileInputRef: RefObject<HTMLInputElement>;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onClearPhoto: () => void;
}

export function VehiclePhotoSection({
  photoPreviewUrl,
  existingPhotoUrl,
  isSubmitting,
  fileInputRef,
  onFileChange,
  onClearPhoto,
}: VehiclePhotoSectionProps) {
  const hasPhoto = Boolean(photoPreviewUrl || existingPhotoUrl);

  return (
    <div className={styles.photoSection}>
      <span className={styles.photoLabel}>Foto del Vehículo (opcional)</span>
      <div className={styles.photoContainer}>
        {hasPhoto && (
          <div className={styles.photoPreviewWrapper}>
            <img
              src={(photoPreviewUrl || existingPhotoUrl)!}
              alt="Vista previa del vehículo"
              className={styles.photoPreview}
            />
          </div>
        )}
        <div className={styles.photoActions}>
          <input
            type="file"
            ref={fileInputRef}
            accept={getUploadRule('VEHICLE_PHOTO').accept}
            style={{ display: 'none' }}
            onChange={onFileChange}
            disabled={isSubmitting}
            data-testid="vehicle-photo-file-input"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className={styles.attachPhotoButton}
            onClick={() => fileInputRef.current?.click()}
            disabled={isSubmitting}
          >
            <Camera size={16} />
            {hasPhoto ? 'Cambiar foto' : 'Adjuntar foto'}
          </Button>
          {hasPhoto && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={styles.removePhotoButton}
              onClick={onClearPhoto}
              disabled={isSubmitting}
            >
              Quitar foto
            </Button>
          )}
          <UploadHint category="VEHICLE_PHOTO" className={styles.photoHint} />
        </div>
      </div>
    </div>
  );
}
