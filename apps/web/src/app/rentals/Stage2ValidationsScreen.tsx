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
} from './rentals-client';
import { describeRentalError } from './rental-errors';
import { usePermissions } from '../shared/usePermissions';
import styles from './RentalStageForms.module.css';

/** Mismo límite que la foto de DEV-03 (return-evidence.MAX_PHOTO_BYTES). */
const MAX_ALCOHOL_PHOTO_BYTES = 12 * 1024 * 1024;
const ALCOHOL_PHOTO_TYPES = ['image/jpeg', 'image/webp'];

/**
 * ENTREGA-02 / ALQ-04 - Validaciones y alcoholímetro
 * (mapea a POST .../commands/register-alcohol-test).
 * Respuestas 2026-10-20 #10 (rentals.yaml 1.12.0): igual que DEV-03, con resultado DESFAVORABLE o RECHAZADO la FOTO de la prueba es
 * obligatoria (zona ALCOHOL_TEST, sin hora, no cuenta para las 35 fotos) y el alquiler queda cancelado.
 * RENIEC y MTC se muestran como verificados estáticamente; la integración
 * con proveedores externos no está incluida en esta versión del MVP.
 */
export function Stage2ValidationsScreen() {
  const { id, state, rental, context, getIdToken, setRental } = useRentalWizard();
  const navigate = useNavigate();
  const { onBack, onStepSelect } = useWizardBack(id, 2, context);

  const [result, setResult] = useState<AlcoholTestResult | null>(null);
  const [testDateTime, setTestDateTime] = useState('');
  const [notes, setNotes] = useState('');
  const [reniecConfirmed, setReniecConfirmed] = useState(false);
  const [mtcConfirmed, setMtcConfirmed] = useState(false);
  const [reniecException, setReniecException] = useState(false);
  const [exceptionReason, setExceptionReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { can } = usePermissions();
  // Respuesta 29-oct #1: RENIEC admite excepción de Gerencia; MTC nunca.
  const canApproveException = can('RENTAL', 'APPROVE_NOTARY_EXCEPTION');

  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUploaded, setPhotoUploaded] = useState(false);

  const unfavorable = result === 'DESFAVORABLE' || result === 'RECHAZADO';
  // Respuesta 29-oct #1: la confirmación manual RENIEC + MTC es obligatoria para continuar
  // con una entrega (resultado favorable). RENIEC puede sustituirse por excepción de Gerencia.
  const reniecOk = reniecConfirmed || (reniecException && canApproveException && exceptionReason.trim().length >= 5);
  const validationsOk = reniecOk && mtcConfirmed;
  const canContinue =
    (result === 'FAVORABLE' && !!testDateTime && validationsOk) || (unfavorable && (photoUploaded || photo !== null));

  async function handleContinue() {
    if (!rental || !context || result === null) return;
    setBusy(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      if (unfavorable && !photoUploaded) {
        if (!photo) {
          setError('Adjunta la foto de la prueba del alcoholímetro (obligatoria).');
          return;
        }
        if (!ALCOHOL_PHOTO_TYPES.includes(photo.type)) {
          setError('Solo se admiten imágenes JPEG o WebP.');
          return;
        }
        if (photo.size > MAX_ALCOHOL_PHOTO_BYTES) {
          setError('La foto supera el tamaño máximo de 12 MB.');
          return;
        }
        const session = await requestEvidenceUploadSession(
          idToken, id, context.companyId, context.branchId, 'PHOTO', 'ALCOHOL_TEST',
          photo.type as RentalEvidenceContentType, photo.size,
        );
        await uploadEvidenceToGcs(session.uploadUrl, photo);
        await recordEvidence(idToken, id, context.companyId, context.branchId, 'PHOTO', 'ALCOHOL_TEST', session.objectUrl);
        setPhotoUploaded(true);
      }
      const updated = await registerAlcoholTest(
        idToken,
        id,
        context.companyId,
        context.branchId,
        rental.version,
        result,
        unfavorable
          ? notes.trim() || undefined
          : `${notes ? `${notes} ` : ''}(fecha/hora: ${testDateTime}${
              reniecException && !reniecConfirmed ? '; RENIEC: excepción de Gerencia' : ''
            })`,
        unfavorable
          ? undefined
          : {
              reniecVerified: reniecConfirmed,
              mtcVerified: mtcConfirmed,
              ...(reniecException && !reniecConfirmed ? { reniecExceptionReason: exceptionReason.trim() } : {}),
            },
      );
      setRental(updated);
      if (unfavorable) navigate('/alquileres', { state: context });
      else navigate(`/alquileres/${id}/entrega-03`, { state: context });
    } catch (err) {
      if (err instanceof RentalCommandError) setError(describeRentalError(err, err.message));
      else setError('No pudimos registrar la validación. Intenta de nuevo.');
    } finally {
      setBusy(false);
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
      continueLabel={unfavorable ? 'Registrar y cancelar el alquiler' : 'Continuar'}
      continueDisabled={!canContinue}
      continueBusy={busy}
      errorMessage={error}
    >
      <div className={styles.statusCards}>
        <div className={styles.statusCard}>
          <p className={styles.statusCardTitle}>Consulta RENIEC (datos del DNI)</p>
          <span className={`${styles.statusBadge} ${reniecConfirmed ? styles.statusBadge_verified : styles.statusBadge_pending}`}>
            {reniecConfirmed ? 'Verificado' : 'Pendiente de verificación'}
          </span>
          <label className={styles.checkboxRow} style={{ marginTop: '0.5rem', fontSize: '12px' }}>
            <input type="checkbox" checked={reniecConfirmed} onChange={(e) => setReniecConfirmed(e.target.checked)} />
            Confirmar verificación manual
          </label>
          {canApproveException && !reniecConfirmed && (
            <label className={styles.checkboxRow} style={{ marginTop: '0.5rem', fontSize: '12px' }}>
              <input type="checkbox" checked={reniecException} onChange={(e) => setReniecException(e.target.checked)} />
              Excepción de Gerencia (solo RENIEC)
            </label>
          )}
          {canApproveException && !reniecConfirmed && reniecException && (
            <label className={styles.fieldLabel}>
              Motivo de la excepción (mín. 5 caracteres)
              <input className={styles.input} value={exceptionReason} onChange={(e) => setExceptionReason(e.target.value)} />
            </label>
          )}
        </div>

        <div className={styles.statusCard}>
          <p className={styles.statusCardTitle}>MTC</p>
          <span className={`${styles.statusBadge} ${mtcConfirmed ? styles.statusBadge_verified : styles.statusBadge_pending}`}>
            {mtcConfirmed ? 'Verificado' : 'Pendiente de verificación'}
          </span>
          <label className={styles.checkboxRow} style={{ marginTop: '0.5rem', fontSize: '12px' }}>
            <input type="checkbox" checked={mtcConfirmed} onChange={(e) => setMtcConfirmed(e.target.checked)} />
            Confirmar verificación manual
          </label>
        </div>
      </div>
      {result === 'FAVORABLE' && !validationsOk && (
        <p className={styles.fieldHint} role="status" data-testid="validations-pending-hint">
          Para continuar confirma manualmente la verificación de RENIEC y MTC (RENIEC admite excepción de Gerencia; MTC no).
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
            Con este resultado el alquiler no puede continuar: al registrarlo con la foto, el alquiler queda cancelado.
          </p>
        )}
      </fieldset>
    </RentalWizardShell>
  );
}
