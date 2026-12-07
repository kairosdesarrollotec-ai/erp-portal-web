import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRentalWizard } from './useRentalWizard';
import { useWizardBack } from './useWizardBack';
import { RentalWizardShell } from './RentalWizardShell';
import { CancelRentalControl } from './CancelRentalControl';
import {
  registerAlcoholTest,
  requestEvidenceUploadSession,
  uploadEvidenceToGcs,
  recordEvidence,
  RentalCommandError,
  AlcoholTestResult,
  type RentalEvidenceContentType,
  type RentalEvidenceType,
  type RentalEvidenceZone,
} from './rentals-client';
import { describeRentalError } from './rental-errors';
import { measureOptionalVideoDuration } from '../shared/video-duration';
import styles from './RentalStageForms.module.css';

/** Mismo límite que la foto de DEV-03 (return-evidence.MAX_PHOTO_BYTES). */
const MAX_ALCOHOL_PHOTO_BYTES = 12 * 1024 * 1024;
const ALCOHOL_PHOTO_TYPES = ['image/jpeg', 'image/webp'];
/** Ola 2 (T3): el video de la prueba es obligatorio con cualquier resultado (API: ALCOHOL_TEST_VIDEO_REQUIRED, máx. 200 MB). */
const ALCOHOL_VIDEO_TYPES = ['video/mp4', 'video/webm'];
const MAX_ALCOHOL_VIDEO_BYTES = 200 * 1024 * 1024;
/** Ola 2 (T3): con resultado favorable es obligatorio adjuntar la consulta al MTC (zona MTC; mismo tope que una foto). */
const MTC_DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_MTC_DOCUMENT_BYTES = 12 * 1024 * 1024;

interface AttachmentRule {
  file: File | null;
  uploaded: boolean;
  allowedTypes: string[];
  maxBytes: number;
  missing: string;
  badType: string;
  tooBig: string;
}

/** Mensaje de validación del adjunto, o null si ya está subido o es válido. */
function attachmentProblem(rule: AttachmentRule): string | null {
  if (rule.uploaded) return null;
  if (!rule.file) return rule.missing;
  if (!rule.allowedTypes.includes(rule.file.type)) return rule.badType;
  if (rule.file.size > rule.maxBytes) return rule.tooBig;
  return null;
}

/**
 * ENTREGA-02 / ALQ-04 - Validaciones y alcoholímetro
 * (mapea a POST .../commands/register-alcohol-test).
 * Respuestas 2026-10-20 #10 (rentals.yaml 1.12.0): igual que DEV-03, con resultado DESFAVORABLE o RECHAZADO la FOTO de la prueba es
 * obligatoria (zona ALCOHOL_TEST, sin hora, no cuenta para las 35 fotos) y el alquiler queda cancelado.
 * Ola 2 (T3): el video de la prueba es obligatorio siempre y, con resultado favorable, también el documento de la consulta
 * al MTC. La verificación RENIEC (y su excepción de Gerencia) pasó a la evaluación notarial del paso 3.
 */
export function Stage2ValidationsScreen() {
  const { id, state, rental, context, getIdToken, setRental } = useRentalWizard();
  const navigate = useNavigate();
  const { onBack, onStepSelect } = useWizardBack(id, 2, context);

  const [result, setResult] = useState<AlcoholTestResult | null>(null);
  const [testDateTime, setTestDateTime] = useState('');
  const [notes, setNotes] = useState('');
  const [mtcConfirmed, setMtcConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savingProgress, setSavingProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUploaded, setPhotoUploaded] = useState(false);
  const [video, setVideo] = useState<File | null>(null);
  const [videoUploaded, setVideoUploaded] = useState(false);
  const [mtcDocument, setMtcDocument] = useState<File | null>(null);
  const [mtcDocumentUploaded, setMtcDocumentUploaded] = useState(false);

  const unfavorable = result === 'DESFAVORABLE' || result === 'RECHAZADO';
  const videoPresent = videoUploaded || video !== null;
  const mtcDocumentPresent = mtcDocumentUploaded || mtcDocument !== null;
  // Ola 2 (T3): la confirmación manual de MTC y su documento son obligatorios con resultado favorable; el video siempre.
  const canContinue =
    videoPresent &&
    ((result === 'FAVORABLE' && !!testDateTime && mtcConfirmed && mtcDocumentPresent) ||
      (unfavorable && (photoUploaded || photo !== null)));

  /** Sube un adjunto (sesión firmada -> GCS -> registro de la evidencia) y devuelve true cuando queda registrado. */
  async function uploadAttachment(
    idToken: string,
    companyId: string,
    branchId: string,
    type: RentalEvidenceType,
    zone: RentalEvidenceZone,
    file: File,
  ) {
    const durationSeconds = type === 'VIDEO' ? await measureOptionalVideoDuration(file) : undefined;
    const session = await requestEvidenceUploadSession(
      idToken, id, companyId, branchId, type, zone, file.type as RentalEvidenceContentType, file.size,
    );
    await uploadEvidenceToGcs(session.uploadUrl, file);
    if (durationSeconds !== undefined) {
      await recordEvidence(idToken, id, companyId, branchId, type, zone, session.objectUrl, undefined, durationSeconds);
    } else {
      await recordEvidence(idToken, id, companyId, branchId, type, zone, session.objectUrl);
    }
  }

  async function handleContinue() {
    if (!rental || !context || result === null) return;
    setBusy(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      const rules: AttachmentRule[] = [
        {
          file: video, uploaded: videoUploaded, allowedTypes: ALCOHOL_VIDEO_TYPES, maxBytes: MAX_ALCOHOL_VIDEO_BYTES,
          missing: 'Adjunta el video de la prueba del alcoholímetro (obligatorio).',
          badType: 'El video debe ser MP4 o WebM.',
          tooBig: 'El video supera el tamaño máximo de 200 MB.',
        },
        ...(unfavorable
          ? [{
              file: photo, uploaded: photoUploaded, allowedTypes: ALCOHOL_PHOTO_TYPES, maxBytes: MAX_ALCOHOL_PHOTO_BYTES,
              missing: 'Adjunta la foto de la prueba del alcoholímetro (obligatoria).',
              badType: 'Solo se admiten imágenes JPEG o WebP.',
              tooBig: 'La foto supera el tamaño máximo de 12 MB.',
            }]
          : [{
              file: mtcDocument, uploaded: mtcDocumentUploaded, allowedTypes: MTC_DOCUMENT_TYPES, maxBytes: MAX_MTC_DOCUMENT_BYTES,
              missing: 'Adjunta el documento de la consulta al MTC (obligatorio).',
              badType: 'El documento del MTC debe ser PDF, JPEG, PNG o WebP.',
              tooBig: 'El documento del MTC supera el tamaño máximo de 12 MB.',
            }]),
      ];
      const problem = rules.map(attachmentProblem).find((message) => message !== null);
      if (problem) {
        setError(problem);
        return;
      }
      // Cada adjunto se marca como subido apenas se registra: un reintento tras un fallo no lo duplica.
      if (!videoUploaded && video) {
        setSavingProgress('Subiendo video de la prueba del alcoholímetro…');
        await uploadAttachment(idToken, context.companyId, context.branchId, 'VIDEO', 'ALCOHOL_TEST', video);
        setVideoUploaded(true);
      }
      if (unfavorable && !photoUploaded && photo) {
        setSavingProgress('Subiendo foto de la prueba del alcoholímetro…');
        await uploadAttachment(idToken, context.companyId, context.branchId, 'PHOTO', 'ALCOHOL_TEST', photo);
        setPhotoUploaded(true);
      }
      if (!unfavorable && !mtcDocumentUploaded && mtcDocument) {
        setSavingProgress('Subiendo documento de la consulta al MTC…');
        await uploadAttachment(idToken, context.companyId, context.branchId, 'PHOTO', 'MTC', mtcDocument);
        setMtcDocumentUploaded(true);
      }
      setSavingProgress('Guardando validaciones…');
      const updated = await registerAlcoholTest(
        idToken,
        id,
        context.companyId,
        context.branchId,
        rental.version,
        result,
        unfavorable ? notes.trim() || undefined : `${notes ? `${notes} ` : ''}(fecha/hora: ${testDateTime})`,
        unfavorable ? undefined : { mtcVerified: mtcConfirmed },
      );
      setRental(updated);
      if (unfavorable) navigate('/alquileres', { state: context });
      else navigate(`/alquileres/${id}/entrega-03`, { state: context });
    } catch (err) {
      if (err instanceof RentalCommandError) setError(describeRentalError(err, err.message));
      else setError('No pudimos registrar la validación. Intenta de nuevo.');
    } finally {
      setBusy(false);
      setSavingProgress(null);
    }
  }

  if (state === 'LOADING') return <p className={styles.statusText}>Cargando expediente…</p>;
  if (state === 'RECOVERABLE_ERROR' || state === 'NOT_FOUND' || !rental) {
    return <p className={styles.statusText}>No pudimos cargar el expediente. Intenta de nuevo.</p>;
  }

  return (
    <RentalWizardShell
      stage={2}
      onBack={onBack}
      onStepSelect={onStepSelect}
      cancelControl={<CancelRentalControl rental={rental} context={context} getIdToken={getIdToken} />}
      title="Validaciones y alcoholímetro"
      onContinue={handleContinue}
      continueLabel={busy ? 'Guardando…' : (unfavorable ? 'Registrar y cancelar el alquiler' : 'Continuar')}
      continueDisabled={!canContinue}
      continueBusy={busy}
      errorMessage={error}
    >
      {busy && savingProgress && (
        <p className={styles.statusText} role="status" aria-live="polite" data-testid="stage2-saving-progress">
          {savingProgress}
        </p>
      )}
      <div className={styles.statusCards}>
        <div className={styles.statusCard}>
          <p className={styles.statusCardTitle}>MTC</p>
          <span className={`${styles.statusBadge} ${mtcConfirmed ? styles.statusBadge_verified : styles.statusBadge_pending}`}>
            {mtcConfirmed ? 'Verificado' : 'Pendiente de verificación'}
          </span>
          <label className={styles.checkboxRow} style={{ marginTop: '0.5rem', fontSize: '12px' }}>
            <input type="checkbox" checked={mtcConfirmed} onChange={(e) => setMtcConfirmed(e.target.checked)} />
            Confirmar verificación manual
          </label>
          {result === 'FAVORABLE' && (
            <label className={styles.fieldLabel} style={{ marginTop: '0.5rem', fontSize: '12px' }}>
              Documento de la consulta al MTC (obligatorio)
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  setMtcDocument(e.target.files?.[0] ?? null);
                  setMtcDocumentUploaded(false);
                }}
              />
              {mtcDocument && <span className={styles.fieldHint}>{mtcDocument.name}</span>}
              <span className={styles.fieldHint}>PDF o imagen (captura) de la consulta; máximo 12 MB.</span>
            </label>
          )}
        </div>
      </div>
      <p className={styles.fieldHint} data-testid="stage2-identity-step3-hint">
        La verificación de identidad (biométrico con notaría, o RENIEC sin notaría) se completa en el paso 3.
      </p>
      {result === 'FAVORABLE' && (!mtcConfirmed || !mtcDocumentPresent) && (
        <p className={styles.fieldHint} role="status" data-testid="validations-pending-hint">
          Para continuar confirma manualmente la verificación de MTC y adjunta el documento de la consulta (MTC no admite excepción). La
          identidad (biométrico con notaría, o RENIEC sin notaría) se completa en el paso 3.
        </p>
      )}

      <fieldset className={styles.fieldset}>
        <legend>Resultado del alcoholímetro</legend>
        <p className={styles.fieldHint} data-testid="alcohol-thresholds-hint">
          Favorable: menor o igual a 0,5 g/L. Desfavorable: mayor a 0,5 g/L. Se negó: el cliente no quiso hacer la prueba.
        </p>
        <div className={styles.radioRow}>
          {(['FAVORABLE', 'DESFAVORABLE', 'RECHAZADO'] as AlcoholTestResult[]).map((option) => (
            <label key={option} className={styles.radioOption}>
              <input
                type="radio"
                name="alcohol-result"
                checked={result === option}
                onChange={() => setResult(option)}
              />
              {option === 'FAVORABLE' ? 'Favorable' : option === 'DESFAVORABLE' ? 'Desfavorable' : 'Se negó'}
            </label>
          ))}
        </div>
        {result !== null && (
          <label className={styles.fieldLabel}>
            Video de la prueba del alcoholímetro (obligatorio)
            <input
              type="file"
              accept="video/mp4,video/webm"
              capture="environment"
              onChange={(e) => {
                setVideo(e.target.files?.[0] ?? null);
                setVideoUploaded(false);
              }}
            />
            {video && <span className={styles.fieldHint}>{video.name}</span>}
            <span className={styles.fieldHint}>MP4 o WebM, máximo 200 MB. Es obligatorio con cualquier resultado.</span>
          </label>
        )}
        {!unfavorable && (
          <label className={styles.fieldLabel}>
            Fecha y hora de la prueba
            <input type="datetime-local" className={styles.input} value={testDateTime} onChange={(e) => setTestDateTime(e.target.value)} />
          </label>
        )}
        {unfavorable && (
          <label className={styles.fieldLabel}>
            Foto de la prueba del alcoholímetro (obligatoria)
            <input
              type="file"
              accept="image/jpeg,image/webp"
              capture="environment"
              onChange={(e) => {
                setPhoto(e.target.files?.[0] ?? null);
                setPhotoUploaded(false);
              }}
            />
            {photo && <span className={styles.fieldHint}>{photo.name}</span>}
            <span className={styles.fieldHint}>No se registra hora ni otros datos; la foto queda como evidencia de la prueba.</span>
          </label>
        )}
        <label className={styles.fieldLabel}>
          Observaciones
          <textarea className={styles.textarea} value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </label>
        {unfavorable && (
          <p className={styles.blockedNotice} role="status">
            Con este resultado el alquiler no puede continuar: al registrarlo con el video y la foto, el alquiler queda cancelado.
          </p>
        )}
      </fieldset>
    </RentalWizardShell>
  );
}
