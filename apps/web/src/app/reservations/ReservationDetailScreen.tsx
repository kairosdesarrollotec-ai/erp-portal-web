import { ReservationHoldPanel } from './ReservationHoldPanel';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReservationDetail } from './useReservationDetail';
import { RESERVATION_STATUS_LABELS } from './reservation-status';
import { AppHeader } from '../shared/AppHeader';
import { useRolePermissions } from '../shared/useRolePermissions';
import {
  describeReservationError,
  requestReservationDocumentUploadSession,
  uploadReservationFileToGcs,
  recordReservationDocument,
  ReservationCommandError,
  type ReservationDocumentType,
} from './reservations-client';
import { describeApiError } from '../shared/errors/api-error-message';
import { buildReservationChecklist, buildReservationHistory } from './reservation-requirements';
import { getFirebaseAuth } from '../providers/firebase';
import styles from './ReservationDetailScreen.module.css';
import { formatLimaDate, formatLimaDateTime, formatLimaDayMonth, limaToday, toLimaDateOnly } from '../shared/lima-time';
import { EntityTimeline } from '../shared/actors/EntityTimeline';
import { ActorLabel } from '../shared/actors/ActorLabel';
import {
  PAYMENT_METHOD_LABELS,
  toReservationPaymentBody,
  type PaymentMethod,
  type PaymentProofDraft,
} from '../shared/payment-proof';
import { VehicleDataWarnings } from '../shared/VehicleDataWarnings';
import { validateFileAgainstRule } from '../shared/upload-rules';
import { ReservationRequirementsChecklist } from './ReservationRequirementsChecklist';
import { ReservationConfirmedActions } from './ReservationConfirmedActions';
import { PrintReservationContractButton } from './PrintReservationContractButton';
import { ReservationDocumentsPanel } from './ReservationDocumentsPanel';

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
    documents,
    setDocuments,
    customerNationality,
    isLegalEntity,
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
    refreshInPlace,
  } = useReservationDetail();
  const navigate = useNavigate();
  const { can } = useRolePermissions();

  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [localUploadedKeys, setLocalUploadedKeys] = useState<Set<string>>(() => new Set());
  const [voucherUploadError, setVoucherUploadError] = useState<string | null>(null);
  const [documentUploadError, setDocumentUploadError] = useState<string | null>(null);
  const [video360UploadError, setVideo360UploadError] = useState<string | null>(null);
  const [signedAcceptanceUploadError, setSignedAcceptanceUploadError] = useState<string | null>(null);

  /** Decision 22-oct #8: sube el comprobante y envia metodo, nº de operacion y pagador junto con el registro del pago. */
  async function handlePaymentProof(draft: PaymentProofDraft) {
    if (!reservation || !context || !draft.file) return false;
    const file = draft.file;
    const validationError = validateFileAgainstRule(file, 'PAYMENT_VOUCHER');
    if (validationError) {
      setVoucherUploadError(validationError);
      return false;
    }
    let voucherDocumentId: string | undefined;
    setUploadingKey('PAYMENT_VALIDATION');
    setVoucherUploadError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();
      const uploadVoucherFile = async (voucherFile: File): Promise<string | undefined> => {
        const session = await requestReservationDocumentUploadSession(
          idToken,
          reservation.id,
          context.companyId,
          context.branchId,
          'PAYMENT_VOUCHER',
          voucherFile.type as 'image/jpeg' | 'image/webp' | 'image/png' | 'application/pdf',
          voucherFile.size,
        );
        await uploadReservationFileToGcs(session.uploadUrl, voucherFile);
        const recorded = await recordReservationDocument(
          idToken,
          reservation.id,
          context.companyId,
          context.branchId,
          'PAYMENT_VOUCHER',
          session.objectUrl,
        );
        if (recorded) {
          setDocuments((prev) => [...prev, recorded]);
        }
        return recorded?.id;
      };
      voucherDocumentId = await uploadVoucherFile(file);
      let secondaryVoucherId: string | undefined;
      if (draft.secondary?.file) {
        const secondaryError = validateFileAgainstRule(draft.secondary.file, 'PAYMENT_VOUCHER');
        if (secondaryError) {
          setVoucherUploadError(secondaryError);
          return false;
        }
        secondaryVoucherId = await uploadVoucherFile(draft.secondary.file);
      }
      const updated = await uploadPaymentVoucher(
        toReservationPaymentBody(draft, reservation.customer.name, voucherDocumentId, secondaryVoucherId),
      );
      if (updated) {
        await refreshInPlace();
      }
      return Boolean(updated);
    } catch (err) {
      setVoucherUploadError(describeApiError(err, 'No pudimos subir el comprobante. Intenta de nuevo.'));
      return false;
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleDocumentFile(itemKey: string, docType: ReservationDocumentType, file: File) {
    if (!reservation || !context) return;
    const validationError = validateFileAgainstRule(file, 'CUSTOMER_DOCUMENT');
    if (validationError) {
      setDocumentUploadError(validationError);
      return;
    }
    setUploadingKey(itemKey);
    setDocumentUploadError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();
      const contentType = file.type as 'image/jpeg' | 'image/webp' | 'image/png' | 'application/pdf';
      const session = await requestReservationDocumentUploadSession(
        idToken,
        reservation.id,
        context.companyId,
        context.branchId,
        docType,
        contentType,
        file.size,
      );
      await uploadReservationFileToGcs(session.uploadUrl, file);
      const recorded = await recordReservationDocument(
        idToken,
        reservation.id,
        context.companyId,
        context.branchId,
        docType,
        session.objectUrl,
      );
      const nextDocs = recorded ? [...documents, recorded] : documents;
      const nextKeys = new Set(localUploadedKeys);
      nextKeys.add(itemKey);
      setDocuments(nextDocs);
      setLocalUploadedKeys(nextKeys);

      // W6 + A1: solo marcamos documentos completos cuando están todos los exigidos para el tipo de cliente (nunca con 1 solo archivo).
      const nextIsLegalEntity = isLegalEntity || String(reservation.customer?.documentType ?? '').toUpperCase() === 'RUC';
      const nextChecklist = buildReservationChecklist({
        reservation,
        nationality: customerNationality,
        isLegalEntity: nextIsLegalEntity,
        documents: nextDocs,
        localUploadedKeys: nextKeys,
        isRemote: Boolean(
          reservation.requirements?.isRemote ||
            reservation.channelMode === 'VIRTUAL' ||
            reservation.customerLocation === 'FUERA_DE_AYACUCHO' ||
            reservation.canComeToOffice === false,
        ),
      });
      if (nextChecklist.customerDocumentsComplete && !reservation.requirements.documentsCompletedAt) {
        await uploadDocuments();
      }
      await refreshInPlace();
    } catch (err) {
      if (err instanceof ReservationCommandError) {
        setDocumentUploadError(describeApiError(err, describeReservationError(err)));
      } else {
        setDocumentUploadError('No pudimos subir el documento. Intenta de nuevo.');
      }
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleVideo360File(file: File) {
    if (!reservation || !context) return;
    const validationError = validateFileAgainstRule(file, 'RESERVATION_VIDEO_360');
    if (validationError) {
      setVideo360UploadError(validationError);
      return;
    }
    setUploadingKey('VIDEO_360');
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
        file.type as 'video/mp4' | 'video/webm',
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
      await refreshInPlace();
    } catch (err) {
      setVideo360UploadError(describeApiError(err, 'No pudimos subir el video 360°. Intenta de nuevo.'));
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleSignedAcceptanceFile(file: File) {
    if (!reservation || !context) return;
    const validationError = validateFileAgainstRule(file, 'RESERVATION_SIGNED_ACCEPTANCE');
    if (validationError) {
      setSignedAcceptanceUploadError(validationError);
      return;
    }
    setUploadingKey('SIGNED_ACCEPTANCE');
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
      await refreshInPlace();
    } catch (err) {
      setSignedAcceptanceUploadError(
        describeApiError(err, 'No pudimos subir el documento de aceptación firmado. Intenta de nuevo.'),
      );
    } finally {
      setUploadingKey(null);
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
  const effectiveIsLegalEntity = isLegalEntity || String(reservation.customer?.documentType ?? '').toUpperCase() === 'RUC';
  const checklist = buildReservationChecklist({
    reservation,
    nationality: customerNationality,
    isLegalEntity: effectiveIsLegalEntity,
    documents,
    localUploadedKeys,
    isRemote,
  });
  const historyEvents = buildReservationHistory(reservation, documents);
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
          {reservation.status === 'DRAFT' && !reservation.holdExpiresAt && (
            <div className={styles.remoteNotice} role="status" data-testid="hold-released-notice">
              Sin bloqueo temporal: el vehículo sigue disponible para otros clientes hasta que la reserva se confirme.
              Completa el pago, los documentos y los requisitos para confirmarla.
            </div>
          )}

          {reservation.payment?.split && (
            <p className={styles.remoteNotice} role="status" data-testid="reservation-payment-split">
              Pago dividido: S/ {reservation.payment.split.amount} con{' '}
              {PAYMENT_METHOD_LABELS[reservation.payment.split.method as PaymentMethod] ?? reservation.payment.split.method}
              {reservation.payment.split.operationNumber ? ` (operación ${reservation.payment.split.operationNumber})` : ''}
              {' '}y el resto con{' '}
              {reservation.payment.method
                ? (PAYMENT_METHOD_LABELS[reservation.payment.method as PaymentMethod] ?? reservation.payment.method)
                : 'el primer medio de pago'}
              {reservation.payment.operationNumber ? ` (operación ${reservation.payment.operationNumber})` : ''}.
            </p>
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

          {!isConfirmed && reservation.status === 'DRAFT' && context && can('RESERVATION', 'READ_DETAIL') && (
            <PrintReservationContractButton
              reservationId={reservation.id}
              companyId={context.companyId}
              branchId={context.branchId}
              getIdToken={async () => {
                const user = getFirebaseAuth().currentUser;
                if (!user) throw new Error('Sesión no disponible.');
                return user.getIdToken();
              }}
            />
          )}

          {!isConfirmed && reservation.status === 'DRAFT' && (
            <ReservationRequirementsChecklist
              reservation={reservation}
              isRemote={isRemote}
              items={checklist.items}
              paymentDone={paymentDone}
              allRequirementsMet={checklist.allRequirementsMet}
              savingRequirement={savingRequirement}
              vehicleUnavailable={vehicleUnavailable}
              uploadingKey={uploadingKey}
              voucherUploadError={voucherUploadError}
              documentUploadError={documentUploadError}
              video360UploadError={video360UploadError}
              signedAcceptanceUploadError={signedAcceptanceUploadError}
              actionError={actionError}
              can={can}
              confirm={confirm}
              onPaymentProof={handlePaymentProof}
              onDocumentFile={handleDocumentFile}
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

          <ReservationDocumentsPanel documents={documents} />

          {historyEvents.length > 0 && (
            <section aria-labelledby="reservation-history-title" data-testid="reservation-history" style={{ marginTop: '1.5rem' }}>
              <h3 id="reservation-history-title" style={{ fontSize: '0.95rem', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Historial de la reserva
              </h3>
              <ol style={{ margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '0.35rem', fontSize: '0.875rem' }}>
                {historyEvents.map((event) => (
                  <li key={event.id}>
                    <strong>{formatLimaDateTime(event.at)}</strong> — {event.label}
                    {event.detail ? ` (${event.detail})` : ''}
                    {(event.actorEmail || event.actorName) && (
                      <>
                        {' · '}
                        <ActorLabel email={event.actorEmail} name={event.actorName} emptyLabel="" />
                      </>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {context && (
            <EntityTimeline
              entityType="reservation"
              entityId={reservation.id}
              companyId={context.companyId}
              branchId={context.branchId}
              refreshKey={`${reservation.version}-${documents.length}`}
            />
          )}
        </div>
      </div>
    </main>
  );
}
