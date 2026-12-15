import { useRef, useState } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { Button } from '../../design-system';
import { PaymentProofForm } from '../shared/PaymentProofForm';
import { type PaymentProofDraft } from '../shared/payment-proof';
import { UploadHint } from '../shared/UploadHint';
import { getUploadRule, type UploadRuleCategory } from '../shared/upload-rules';
import type { useRolePermissions } from '../shared/useRolePermissions';
import type { ReservationDocumentType, ReservationSummary } from './reservations-client';
import type { ReservationRequirementItem } from './reservation-requirements';
import styles from './ReservationDetailScreen.module.css';

interface ReservationRequirementsChecklistProps {
  reservation: ReservationSummary;
  isRemote: boolean;
  items: ReservationRequirementItem[];
  paymentDone: boolean;
  allRequirementsMet: boolean;
  savingRequirement: string | null;
  vehicleUnavailable: string | null;
  uploadingKey: string | null;
  voucherUploadError: string | null;
  documentUploadError: string | null;
  video360UploadError: string | null;
  signedAcceptanceUploadError: string | null;
  actionError: string | null;
  can: ReturnType<typeof useRolePermissions>['can'];
  confirm: () => Promise<ReservationSummary | null> | null;
  onPaymentProof: (draft: PaymentProofDraft) => Promise<boolean | void>;
  onDocumentFile: (itemKey: string, docType: ReservationDocumentType, file: File) => Promise<void>;
  onVideo360File: (file: File) => Promise<void>;
  onSignedAcceptanceFile: (file: File) => Promise<void>;
}

export function ReservationRequirementsChecklist({
  reservation,
  isRemote,
  items,
  paymentDone,
  allRequirementsMet,
  savingRequirement,
  vehicleUnavailable,
  uploadingKey,
  voucherUploadError,
  documentUploadError,
  video360UploadError,
  signedAcceptanceUploadError,
  actionError,
  can,
  confirm,
  onPaymentProof,
  onDocumentFile,
  onVideo360File,
  onSignedAcceptanceFile,
}: ReservationRequirementsChecklistProps) {
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const pendingDocUploadRef = useRef<{ itemKey: string; docType: ReservationDocumentType } | null>(null);
  const pendingRemoteUploadRef = useRef<'VIDEO_360' | 'SIGNED_ACCEPTANCE' | null>(null);
  const docFileRef = useRef<HTMLInputElement>(null);
  const video360FileRef = useRef<HTMLInputElement>(null);
  const signedAcceptanceFileRef = useRef<HTMLInputElement>(null);

  const canConfirm = can('RESERVATION', 'CONFIRM');
  const missingLabels =
    reservation.missingRequirementLabels && reservation.missingRequirementLabels.length > 0
      ? reservation.missingRequirementLabels
      : items.filter((item) => !item.optional && !item.present).map((item) => item.label);

  const confirmDescribedBy = vehicleUnavailable
    ? 'vehicle-unavailable-alert'
    : !canConfirm
      ? 'confirm-permission-hint'
      : !allRequirementsMet
        ? 'confirm-missing-requirements'
        : undefined;

  async function handlePaymentSubmit(draft: PaymentProofDraft) {
    const success = await onPaymentProof(draft);
    if (success !== false) {
      setShowPaymentForm(false);
    }
  }

  function triggerDocumentUpload(itemKey: string, docType: ReservationDocumentType) {
    pendingRemoteUploadRef.current = null;
    pendingDocUploadRef.current = { itemKey, docType };
    docFileRef.current?.click();
  }

  function triggerRemoteUpload(kind: 'VIDEO_360' | 'SIGNED_ACCEPTANCE') {
    if (!isRemote) return;
    pendingDocUploadRef.current = null;
    pendingRemoteUploadRef.current = kind;
    if (kind === 'VIDEO_360') {
      video360FileRef.current?.click();
    } else {
      signedAcceptanceFileRef.current?.click();
    }
  }

  return (
    <>
      <p className={styles.helperText} style={{ marginTop: 0, marginBottom: '0.75rem' }}>
        Documentos del cliente <UploadHint category="CUSTOMER_DOCUMENT" />
      </p>

      <ul className={styles.checklist} data-testid="reservation-requirements-checklist">
        {items.map((item) => {
          const isPayment = item.kind === 'PAYMENT';
          const isVideo = item.kind === 'VIDEO_360';
          const isAcceptance = item.kind === 'SIGNED_ACCEPTANCE';
          const saving = isPayment
            ? uploadingKey === 'PAYMENT_VALIDATION' || savingRequirement === 'PAYMENT_VALIDATION'
            : isVideo
              ? uploadingKey === 'VIDEO_360'
              : isAcceptance
                ? uploadingKey === 'SIGNED_ACCEPTANCE'
                : uploadingKey === item.key || savingRequirement === 'DOCUMENTS_COMPLETE';

          const uploadLabel = isPayment
            ? 'Registrar pago'
            : isVideo
              ? 'Subir video'
              : isAcceptance
                ? 'Subir documento'
                : item.alternativeUploadDocType
                  ? 'Subir pasaporte'
                  : 'Subir';

          const hintCategory: UploadRuleCategory | undefined = isVideo
            ? 'RESERVATION_VIDEO_360'
            : isAcceptance
              ? 'RESERVATION_SIGNED_ACCEPTANCE'
              : undefined;

          const handleUpload = () => {
            if (isPayment) {
              setShowPaymentForm(true);
            } else if (isVideo) {
              triggerRemoteUpload('VIDEO_360');
            } else if (isAcceptance) {
              triggerRemoteUpload('SIGNED_ACCEPTANCE');
            } else if (item.uploadDocType) {
              triggerDocumentUpload(item.key, item.uploadDocType);
            }
          };

          return (
            <ChecklistItem
              key={item.key}
              itemKey={item.key}
              label={item.label}
              detail={item.detail}
              hintCategory={hintCategory}
              done={item.present}
              optional={item.optional}
              saving={saving}
              onUpload={handleUpload}
              uploadLabel={uploadLabel}
              alternativeAction={
                !item.present && item.alternativeUploadDocType
                  ? {
                      label: item.alternativeUploadDocType.label,
                      onClick: () => triggerDocumentUpload(item.key, item.alternativeUploadDocType!.type),
                    }
                  : undefined
              }
            />
          );
        })}
      </ul>

      {showPaymentForm && !paymentDone && (
        <PaymentProofForm
          submitLabel="Enviar comprobante"
          requireAmount
          initialAmount={String(reservation.requiredPayment.amount)}
          hint={`Monto de reserva vigente: S/ ${reservation.requiredPayment.amount} (lo fija el sistema; no hay saldo a favor).`}
          busy={uploadingKey === 'PAYMENT_VALIDATION' || savingRequirement === 'PAYMENT_VALIDATION'}
          error={actionError}
          onSubmit={handlePaymentSubmit}
          onCancel={() => setShowPaymentForm(false)}
        />
      )}

      <input
        ref={docFileRef}
        type="file"
        data-testid="reservation-doc-file-input"
        accept={getUploadRule('CUSTOMER_DOCUMENT').accept}
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          const pending = pendingDocUploadRef.current;
          pendingDocUploadRef.current = null;
          if (file && pending) {
            void onDocumentFile(pending.itemKey, pending.docType, file);
          }
          e.target.value = '';
        }}
      />
      {isRemote && (
        <>
          <input
            ref={video360FileRef}
            type="file"
            data-testid="reservation-video360-file-input"
            accept={getUploadRule('RESERVATION_VIDEO_360').accept}
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              const expected = pendingRemoteUploadRef.current;
              pendingRemoteUploadRef.current = null;
              if (file && expected === 'VIDEO_360') {
                void onVideo360File(file);
              }
              e.target.value = '';
            }}
          />
          <input
            ref={signedAcceptanceFileRef}
            type="file"
            data-testid="reservation-acceptance-file-input"
            accept={getUploadRule('RESERVATION_SIGNED_ACCEPTANCE').accept}
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              const expected = pendingRemoteUploadRef.current;
              pendingRemoteUploadRef.current = null;
              if (file && expected === 'SIGNED_ACCEPTANCE') {
                void onSignedAcceptanceFile(file);
              }
              e.target.value = '';
            }}
          />
        </>
      )}

      {voucherUploadError && <p className={styles.errorText}>{voucherUploadError}</p>}
      {documentUploadError && <p className={styles.errorText}>{documentUploadError}</p>}
      {video360UploadError && <p className={styles.errorText}>{video360UploadError}</p>}
      {signedAcceptanceUploadError && <p className={styles.errorText}>{signedAcceptanceUploadError}</p>}

      <Button
        type="button"
        variant="primary"
        className={styles.confirmButton}
        disabled={!canConfirm || !allRequirementsMet || savingRequirement === 'CONFIRM' || Boolean(vehicleUnavailable)}
        aria-describedby={confirmDescribedBy}
        onClick={() => void confirm?.()}
      >
        {savingRequirement === 'CONFIRM' ? 'Confirmando…' : 'Confirmar reserva'}
      </Button>
      {!canConfirm && (
        <p id="confirm-permission-hint" className={styles.helperText} data-testid="confirm-permission-hint">
          Tu rol no tiene permiso para confirmar reservas.
        </p>
      )}
      {!allRequirementsMet && (
        <div id="confirm-missing-requirements" className={styles.helperText} data-testid="confirm-missing-requirements">
          <p style={{ margin: 0 }}>
            {isRemote
              ? 'Para confirmar una reserva remota se requiere completar el pago, documentos, video 360° y documento de aceptación firmado (BR-RES-005).'
              : 'Al completar los requisitos se habilitará el botón para confirmar la reserva.'}
          </p>
          {missingLabels.length > 0 && (
            <p style={{ margin: '0.25rem 0 0' }} data-testid="confirm-missing-list">
              Falta completar: {missingLabels.join(', ')}.
            </p>
          )}
        </div>
      )}
    </>
  );
}

function ChecklistItem({
  itemKey,
  label,
  detail,
  hintCategory,
  done,
  optional,
  saving,
  onUpload,
  uploadLabel = 'Subir',
  alternativeAction,
}: {
  itemKey: string;
  label: string;
  detail?: string;
  hintCategory?: UploadRuleCategory;
  done: boolean;
  optional?: boolean;
  saving: boolean;
  onUpload: () => void;
  uploadLabel?: string;
  alternativeAction?: { label: string; onClick: () => void };
}) {
  return (
    <li className={styles.checklistItem} data-testid={`requirement-item-${itemKey}`}>
      {done ? <CheckCircle2 size={20} className={styles.checkDone} /> : <Circle size={20} className={styles.checkPending} />}
      <div className={styles.checklistText}>
        <span>
          {label}{' '}
          <strong data-testid={`requirement-status-${itemKey}`}>
            ({done ? 'Presente' : optional ? 'Opcional' : 'Falta'})
          </strong>
        </span>
        {(detail || hintCategory) && (
          <span className={styles.checklistDetail}>
            {detail}
            {detail && hintCategory ? ' ' : ''}
            {hintCategory && <UploadHint category={hintCategory} />}
          </span>
        )}
      </div>
      {!done && (
        <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className={styles.uploadButton}
            disabled={saving}
            onClick={onUpload}
          >
            {saving ? 'Subiendo…' : uploadLabel}
          </Button>
          {alternativeAction && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className={styles.uploadButton}
              disabled={saving}
              onClick={alternativeAction.onClick}
            >
              {saving ? 'Subiendo…' : alternativeAction.label}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
