import { useRef, useState } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { Button } from '../../design-system';
import { PaymentProofForm } from '../shared/PaymentProofForm';
import { type PaymentProofDraft } from '../shared/payment-proof';
import type { useRolePermissions } from '../shared/useRolePermissions';
import type { ReservationSummary } from './reservations-client';
import styles from './ReservationDetailScreen.module.css';

interface ReservationRequirementsChecklistProps {
  reservation: ReservationSummary;
  isRemote: boolean;
  paymentDone: boolean;
  documentsDone: boolean;
  video360Done: boolean;
  signedAcceptanceDone: boolean;
  allRequirementsMet: boolean;
  savingRequirement: string | null;
  vehicleUnavailable: string | null;
  uploadingVoucher: boolean;
  uploadingContract: boolean;
  uploadingVideo360: boolean;
  uploadingSignedAcceptance: boolean;
  voucherUploadError: string | null;
  contractUploadError: string | null;
  video360UploadError: string | null;
  signedAcceptanceUploadError: string | null;
  actionError: string | null;
  can: ReturnType<typeof useRolePermissions>['can'];
  confirm: () => Promise<ReservationSummary | null> | null;
  onPaymentProof: (draft: PaymentProofDraft) => Promise<boolean | void>;
  onContractFile: (file: File) => Promise<void>;
  onVideo360File: (file: File) => Promise<void>;
  onSignedAcceptanceFile: (file: File) => Promise<void>;
}

export function ReservationRequirementsChecklist({
  reservation,
  isRemote,
  paymentDone,
  documentsDone,
  video360Done,
  signedAcceptanceDone,
  allRequirementsMet,
  savingRequirement,
  vehicleUnavailable,
  uploadingVoucher,
  uploadingContract,
  uploadingVideo360,
  uploadingSignedAcceptance,
  voucherUploadError,
  contractUploadError,
  video360UploadError,
  signedAcceptanceUploadError,
  actionError,
  can,
  confirm,
  onPaymentProof,
  onContractFile,
  onVideo360File,
  onSignedAcceptanceFile,
}: ReservationRequirementsChecklistProps) {
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const contractFileRef = useRef<HTMLInputElement>(null);
  const video360FileRef = useRef<HTMLInputElement>(null);
  const signedAcceptanceFileRef = useRef<HTMLInputElement>(null);

  async function handlePaymentSubmit(draft: PaymentProofDraft) {
    const success = await onPaymentProof(draft);
    if (success !== false) {
      setShowPaymentForm(false);
    }
  }

  return (
    <>
      <ul className={styles.checklist}>
        <ChecklistItem
          label="Pago del monto de reserva vigente"
          detail={`S/ ${reservation.requiredPayment.amount}`}
          done={paymentDone}
          saving={uploadingVoucher || savingRequirement === 'PAYMENT_VALIDATION'}
          onUpload={() => setShowPaymentForm(true)}
          uploadLabel="Registrar pago"
        />
        {isRemote && (
          <>
            <ChecklistItem
              label="Video 360° del vehículo"
              detail="Video en 360° para validación del estado del vehículo (SC-RES-007)"
              done={video360Done}
              saving={uploadingVideo360}
              onUpload={() => video360FileRef.current?.click()}
              uploadLabel="Subir video"
            />
            <ChecklistItem
              label="Documento de aceptación firmado"
              detail="Documento de aceptación y términos firmado por el cliente (SC-RES-007)"
              done={signedAcceptanceDone}
              saving={uploadingSignedAcceptance}
              onUpload={() => signedAcceptanceFileRef.current?.click()}
              uploadLabel="Subir documento"
            />
          </>
        )}
        <ChecklistItem
          label="Documentos / contrato"
          detail={
            isRemote
              ? 'Documento de identidad / licencia de conducir'
              : undefined
          }
          done={documentsDone}
          saving={uploadingContract || savingRequirement === 'DOCUMENTS_COMPLETE'}
          onUpload={() => contractFileRef.current?.click()}
        />
      </ul>

      {showPaymentForm && !paymentDone && (
        <PaymentProofForm
          submitLabel="Enviar comprobante"
          requireAmount
          initialAmount={String(reservation.requiredPayment.amount)}
          hint={`Monto de reserva vigente: S/ ${reservation.requiredPayment.amount} (lo fija el sistema; no hay saldo a favor).`}
          busy={uploadingVoucher || savingRequirement === 'PAYMENT_VALIDATION'}
          error={actionError}
          onSubmit={handlePaymentSubmit}
          onCancel={() => setShowPaymentForm(false)}
        />
      )}

      <input
        ref={contractFileRef}
        type="file"
        accept="image/jpeg,image/webp,image/png,application/pdf"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onContractFile(file);
          e.target.value = '';
        }}
      />
      <input
        ref={video360FileRef}
        type="file"
        accept="video/mp4,video/webm,image/jpeg,image/png"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onVideo360File(file);
          e.target.value = '';
        }}
      />
      <input
        ref={signedAcceptanceFileRef}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onSignedAcceptanceFile(file);
          e.target.value = '';
        }}
      />

      {voucherUploadError && <p className={styles.errorText}>{voucherUploadError}</p>}
      {contractUploadError && <p className={styles.errorText}>{contractUploadError}</p>}
      {video360UploadError && <p className={styles.errorText}>{video360UploadError}</p>}
      {signedAcceptanceUploadError && <p className={styles.errorText}>{signedAcceptanceUploadError}</p>}

      {allRequirementsMet && can('RESERVATION', 'CONFIRM') ? (
        <Button
          type="button"
          variant="primary"
          className={styles.confirmButton}
          disabled={savingRequirement === 'CONFIRM' || Boolean(vehicleUnavailable)}
          aria-describedby={vehicleUnavailable ? 'vehicle-unavailable-alert' : undefined}
          onClick={() => void confirm?.()}
        >
          {savingRequirement === 'CONFIRM' ? 'Confirmando…' : 'Confirmar reserva'}
        </Button>
      ) : (
        <p className={styles.helperText}>
          {isRemote
            ? 'Para confirmar una reserva remota se requiere completar el pago, documentos, video 360° y documento de aceptación firmado (BR-RES-005).'
            : 'Al completar los requisitos se habilitará el botón para confirmar la reserva.'}
        </p>
      )}
    </>
  );
}

function ChecklistItem({
  label,
  detail,
  done,
  saving,
  onUpload,
  uploadLabel = 'Subir',
}: {
  label: string;
  detail?: string;
  done: boolean;
  saving: boolean;
  onUpload: () => void;
  uploadLabel?: string;
}) {
  return (
    <li className={styles.checklistItem}>
      {done ? <CheckCircle2 size={20} className={styles.checkDone} /> : <Circle size={20} className={styles.checkPending} />}
      <div className={styles.checklistText}>
        <span>{label}</span>
        {detail && <span className={styles.checklistDetail}>{detail}</span>}
      </div>
      {!done && (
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
      )}
    </li>
  );
}
