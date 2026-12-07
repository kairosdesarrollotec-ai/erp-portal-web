import { ReservationHoldPanel } from './ReservationHoldPanel';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReservationDetail } from './useReservationDetail';
import { RESERVATION_STATUS_LABELS } from './reservation-status';
import { AppHeader } from '../shared/AppHeader';
import { useRolePermissions } from '../shared/useRolePermissions';
import {
  requestReservationDocumentUploadSession,
  uploadReservationFileToGcs,
  recordReservationDocument,
} from './reservations-client';
import { getFirebaseAuth } from '../providers/firebase';
import styles from './ReservationDetailScreen.module.css';
import { formatLimaDate, formatLimaDateTime, formatLimaDayMonth, limaToday, toLimaDateOnly } from '../shared/lima-time';
import { EntityTimeline } from '../shared/actors/EntityTimeline';
import { toReservationPaymentBody, type PaymentProofDraft } from '../shared/payment-proof';
import { VehicleDataWarnings } from '../shared/VehicleDataWarnings';
import { ReservationRequirementsChecklist } from './ReservationRequirementsChecklist';
import { ReservationConfirmedActions } from './ReservationConfirmedActions';

/**
 * RES-04/RES-05 consolidadas en una sola pantalla (misma URL, el
 * contenido cambia segun el estado de la reserva) - PANTALLAS-V3-B-RESERVA.md.
 * Prototipos aprobados: PROTO-RES-04-BORRADOR-NO-CONFIRMADA-RES-2291,
 * PROTO-RES-04-REQUISITOS-CONFIRMACION(-MOVIL), PROTO-RES-05-DETALLE-CONFIRMADA-*.
 */
export function ReservationDetailScreen() {
  const {
    state,
    reservation,
    context,
    savingRequirement,
    actionError,
    vehicleUnavailable,
    uploadPaymentVoucher,
    uploadDocuments,
    confirm,
    cancel,
    extendHold,
    registerReminder,
    requestAirportService,
    reload,
  } = useReservationDetail();
  const navigate = useNavigate();
  const { can } = useRolePermissions();

  const [uploadingVoucher, setUploadingVoucher] = useState(false);
  const [voucherUploadError, setVoucherUploadError] = useState<string | null>(null);
  const [uploadingContract, setUploadingContract] = useState(false);
  const [contractUploadError, setContractUploadError] = useState<string | null>(null);
  const [uploadingVideo360, setUploadingVideo360] = useState(false);
  const [video360UploadError, setVideo360UploadError] = useState<string | null>(null);
  const [uploadingSignedAcceptance, setUploadingSignedAcceptance] = useState(false);
  const [signedAcceptanceUploadError, setSignedAcceptanceUploadError] = useState<string | null>(null);

  /** Decision 22-oct #8: sube el comprobante y envia metodo, nº de operacion y pagador junto con el registro del pago. */
  async function handlePaymentProof(draft: PaymentProofDraft) {
    if (!reservation || !context || !draft.file) return false;
    const file = draft.file;
    let voucherDocumentId: string | undefined;
    setUploadingVoucher(true);
    setVoucherUploadError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();
      const session = await requestReservationDocumentUploadSession(
        idToken,
        reservation.id,
        context.companyId,
        context.branchId,
        'PAYMENT_VOUCHER',
        file.type as 'image/jpeg' | 'image/webp' | 'image/png' | 'application/pdf',
        file.size,
      );
      await uploadReservationFileToGcs(session.uploadUrl, file);
      const recorded = await recordReservationDocument(
        idToken,
        reservation.id,
        context.companyId,
        context.branchId,
        'PAYMENT_VOUCHER',
        session.objectUrl,
      );
      voucherDocumentId = recorded?.id;
    } catch {
      setVoucherUploadError('No pudimos subir el comprobante. Intenta de nuevo.');
      setUploadingVoucher(false);
      return false;
    }
    setUploadingVoucher(false);
    const updated = await uploadPaymentVoucher(
      toReservationPaymentBody(draft, reservation.customer.name, voucherDocumentId),
    );
    return Boolean(updated);
  }

  async function handleContractFile(file: File) {
    if (!reservation || !context) return;
    setUploadingContract(true);
    setContractUploadError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();
      const session = await requestReservationDocumentUploadSession(
        idToken,
        reservation.id,
        context.companyId,
        context.branchId,
        'OTHER',
        file.type as 'image/jpeg' | 'image/webp' | 'image/png' | 'application/pdf',
        file.size,
      );
      await uploadReservationFileToGcs(session.uploadUrl, file);
      await recordReservationDocument(
        idToken,
        reservation.id,
        context.companyId,
        context.branchId,
        'OTHER',
        session.objectUrl,
      );
      await uploadDocuments();
    } catch {
      setContractUploadError('No pudimos subir el documento. Intenta de nuevo.');
    } finally {
      setUploadingContract(false);
    }
  }

  async function handleVideo360File(file: File) {
    if (!reservation || !context) return;
    setUploadingVideo360(true);
    setVideo360UploadError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();
      const session = await requestReservationDocumentUploadSession(
        idToken,
        reservation.id,
        context.companyId,
        context.branchId,
        'VIDEO_360',
        file.type as 'image/jpeg' | 'image/webp' | 'image/png' | 'application/pdf',
        file.size,
      );
      await uploadReservationFileToGcs(session.uploadUrl, file);
      await recordReservationDocument(
        idToken,
        reservation.id,
        context.companyId,
        context.branchId,
        'VIDEO_360',
        session.objectUrl,
      );
      await reload();
    } catch {
      setVideo360UploadError('No pudimos subir el video 360°. Intenta de nuevo.');
    } finally {
      setUploadingVideo360(false);
    }
  }

  async function handleSignedAcceptanceFile(file: File) {
    if (!reservation || !context) return;
    setUploadingSignedAcceptance(true);
    setSignedAcceptanceUploadError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();
      const session = await requestReservationDocumentUploadSession(
        idToken,
        reservation.id,
        context.companyId,
        context.branchId,
        'SIGNED_ACCEPTANCE',
        file.type as 'image/jpeg' | 'image/webp' | 'image/png' | 'application/pdf',
        file.size,
      );
      await uploadReservationFileToGcs(session.uploadUrl, file);
      await recordReservationDocument(
        idToken,
        reservation.id,
        context.companyId,
        context.branchId,
        'SIGNED_ACCEPTANCE',
        session.objectUrl,
      );
      await reload();
    } catch {
      setSignedAcceptanceUploadError('No pudimos subir el documento de aceptación firmado. Intenta de nuevo.');
    } finally {
      setUploadingSignedAcceptance(false);
    }
  }

  if (state === 'LOADING') {
    return (
      <main className={styles.wrapper}>
        <p className={styles.statusText}>Cargando reserva…</p>
      </main>
    );
  }

  if (state === 'RECOVERABLE_ERROR' || !reservation) {
    return (
      <main className={styles.wrapper}>
        <p className={styles.statusText}>No pudimos cargar esta reserva. Vuelve a la bandeja e intenta de nuevo.</p>
        <button type="button" className={styles.linkButton} onClick={() => navigate('/reservas')}>
          Volver a la bandeja
        </button>
      </main>
    );
  }

  const isConfirmed = reservation.status === 'CONFIRMED';
  const isRemote = Boolean(
    reservation.requirements?.isRemote ||
      reservation.channelMode === 'VIRTUAL' ||
      reservation.customerLocation === 'FUERA_DE_AYACUCHO' ||
      reservation.canComeToOffice === false,
  );
  const paymentDone = Boolean(reservation.requirements.paymentValidatedAt);
  const documentsDone = Boolean(reservation.requirements.documentsCompletedAt);
  const video360Done = Boolean(reservation.requirements?.video360Uploaded);
  const signedAcceptanceDone = Boolean(reservation.requirements?.signedAcceptanceUploaded);
  const allRequirementsMet = isRemote
    ? paymentDone && documentsDone && video360Done && signedAcceptanceDone
    : paymentDone && documentsDone;
  // Decision 22-oct #3: Reserva -> Alquiler solo desde la fecha pactada (dia calendario en hora de Lima).
  const beforeAgreedDate = limaToday() < toLimaDateOnly(reservation.startAt);

  return (
    <main className={styles.wrapper}>
      <AppHeader
        actions={
          <button type="button" className={styles.linkButton} onClick={() => navigate('/reservas')}>
            Volver a la bandeja
          </button>
        }
      />

      <div className={styles.content}>
        {state === 'SYNC_CONFLICT' && (
          <div className={styles.conflictBanner}>
            Esta reserva cambió por otra operación mientras la veías.{' '}
            <button type="button" className={styles.linkButton} onClick={() => void reload()}>
              Recargar
            </button>
          </div>
        )}

        <div className={styles.summaryPanel}>
          <p className={styles.vehicleLabel}>{reservation.vehicle.label}</p>
          <VehicleDataWarnings warnings={reservation.vehicleWarnings} vehicleId={reservation.vehicle.id} context={context} />
          <dl className={styles.summaryList}>
            <div>
              <dt>Cliente</dt>
              <dd>{reservation.customer.name}</dd>
            </div>
            <div>
              <dt>Fechas</dt>
              <dd>
                {formatLimaDate(reservation.startAt)} –{' '}
                {formatLimaDate(reservation.endAt)}
              </dd>
            </div>
            <div>
              <dt>Modalidad</dt>
              <dd>
                {isRemote ? (
                  <>
                    <span>Remota </span>
                    <span className={styles.badgeRemote}>Modalidad Remota (BR-RES-005)</span>
                  </>
                ) : (
                  'Presencial'
                )}
              </dd>
            </div>
          </dl>
        </div>

        <div className={styles.mainPanel}>
          <span className={`${styles.badge} ${isConfirmed ? styles.badgeConfirmed : styles.badgeDraft}`}>
            {RESERVATION_STATUS_LABELS[reservation.status]}
          </span>

          {isRemote && !isConfirmed && reservation.status === 'DRAFT' && (
            <div className={styles.remoteNotice}>
              El vehículo permanece disponible para otros clientes hasta completar el pago y la aceptación firmada (SC-RES-004).
            </div>
          )}

          <ReservationHoldPanel
            reservation={reservation}
            canExtend={can('RESERVATION', 'CREATE')}
            busy={savingRequirement === 'EXTEND_HOLD'}
            onExtend={extendHold}
            onRetry={() => void reload()}
          />
          {reservation.status === 'DRAFT' && reservation.holdExpiredAt && (
            <div className={styles.remoteNotice} role="status" data-testid="hold-expired-notice">
              El bloqueo del vehículo venció el {formatLimaDateTime(reservation.holdExpiredAt)} (hora de Lima). El vehículo
              pudo liberarse: revisa su disponibilidad antes de continuar.
            </div>
          )}
          {reservation.status === 'DRAFT' && paymentDone && !reservation.holdExpiresAt && !reservation.holdExpiredAt && (
            <div className={styles.remoteNotice} role="status" data-testid="hold-released-notice">
              Pago de reserva registrado: el vehículo queda asegurado y ya no hay cuenta regresiva. Completa los documentos
              y confirma la reserva.
            </div>
          )}

          {actionError && <p className={styles.errorText}>{actionError}</p>}
          {vehicleUnavailable && (
            <>
              <p id="vehicle-unavailable-alert" role="alert" className={styles.unavailableAlert}>
                {vehicleUnavailable}
              </p>
              <button
                type="button"
                className={styles.linkButton}
                onClick={() =>
                  navigate(`/reservas/${reservation.id}/conflicto`, {
                    state: { ...context, conflictDetail: vehicleUnavailable },
                  })
                }
              >
                Ver alternativas
              </button>
            </>
          )}

          {reservation.status === 'PENDING_SALE_RESOLUTION' && (
            <>
              <p className={styles.helperText}>
                El vehículo fue vendido y la reserva está pendiente de resolver con el cliente.
              </p>
              {can('RESERVATION', 'RESOLVE_SALE') && (
                <button
                  type="button"
                  className={styles.confirmButton}
                  onClick={() => navigate(`/reservas/${reservation.id}/venta`, { state: context })}
                >
                  Resolver venta
                </button>
              )}
            </>
          )}

          {reservation.status === 'CANCELLED' && !reservation.saleResolution && (
            <p className={styles.helperText} data-testid="detail-lost-amount">
              Reserva cancelada: el cliente perdió el monto de reserva de S/ {reservation.requiredPayment.amount} (BR-RES-003).
            </p>
          )}

          {reservation.status === 'CANCELLED' && reservation.saleResolution?.refundStatus === 'PENDING_TRANSFER' && (
            <p className={styles.helperText}>
              Reembolso pendiente de transferencia: Gerencia debe devolver S/ {reservation.requiredPayment.amount} al cliente.{' '}
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => navigate(`/reservas/${reservation.id}/venta`, { state: context })}
              >
                Registrar transferencia de reembolso
              </button>
            </p>
          )}

          {reservation.status === 'CANCELLED' && reservation.saleResolution?.refundStatus === 'TRANSFERRED' && (
            <p className={styles.helperText} data-testid="detail-refund-transferred">
              Reembolso transferido. Comprobante: {reservation.saleResolution.transferVoucher ?? 'Registrado'}.
            </p>
          )}

          {!isConfirmed && reservation.status === 'DRAFT' && (
            <ReservationRequirementsChecklist
              reservation={reservation}
              isRemote={isRemote}
              paymentDone={paymentDone}
              documentsDone={documentsDone}
              video360Done={video360Done}
              signedAcceptanceDone={signedAcceptanceDone}
              allRequirementsMet={allRequirementsMet}
              savingRequirement={savingRequirement}
              vehicleUnavailable={vehicleUnavailable}
              uploadingVoucher={uploadingVoucher}
              uploadingContract={uploadingContract}
              uploadingVideo360={uploadingVideo360}
              uploadingSignedAcceptance={uploadingSignedAcceptance}
              voucherUploadError={voucherUploadError}
              contractUploadError={contractUploadError}
              video360UploadError={video360UploadError}
              signedAcceptanceUploadError={signedAcceptanceUploadError}
              actionError={actionError}
              can={can}
              confirm={confirm}
              onPaymentProof={handlePaymentProof}
              onContractFile={handleContractFile}
              onVideo360File={handleVideo360File}
              onSignedAcceptanceFile={handleSignedAcceptanceFile}
            />
          )}

          {isConfirmed && (
            <ReservationConfirmedActions
              reservation={reservation}
              context={context}
              savingRequirement={savingRequirement}
              beforeAgreedDate={beforeAgreedDate}
              can={can}
              navigate={navigate}
              cancel={cancel}
              registerReminder={registerReminder}
              requestAirportService={requestAirportService}
              formatLimaDate={formatLimaDate}
              formatLimaDayMonth={formatLimaDayMonth}
            />
          )}
          {context && <EntityTimeline entityType="reservation" entityId={reservation.id} companyId={context.companyId} branchId={context.branchId} />}
        </div>
      </div>
    </main>
  );
}
