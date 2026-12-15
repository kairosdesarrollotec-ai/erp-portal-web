import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle } from 'lucide-react';
import type { RentalRequiredDocument } from './rentals-client';
import {
  SIDE_LABEL,
  documentHint,
  documentSides,
  isDataRequirement,
  isDocumentOptional,
  slotKey,
  type DocumentSide,
} from './stage1-documents';
import { UploadHint } from '../shared/UploadHint';
import { getUploadRule } from '../shared/upload-rules';
import styles from './RentalStageForms.module.css';

interface Props {
  docs: RentalRequiredDocument[];
  /** Claves de casillero ya subidas (ver `slotKey`). */
  uploaded: ReadonlySet<string>;
  /** Casillero que se esta subiendo ahora. */
  uploadingSlot: string | null;
  uploadError: string | null;
  customerId?: string | null;
  context?: { companyId: string; branchId: string } | null;
  onFile: (file: File, code: string, side?: DocumentSide) => void;
}

/** Pedido 2.2 (27-nov) + H-X1 (10-dic): requisitos unificados con el API; opcionales marcados explícitamente y datos con enlace a la ficha del cliente. */
export function Stage1DocumentsSection({ docs, uploaded, uploadingSlot, uploadError, customerId, context, onFile }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef<{ code: string; side?: DocumentSide } | null>(null);
  const hasOptionalDocs = docs.some((d) => !isDataRequirement(d) && isDocumentOptional(d));

  function pick(code: string, side?: DocumentSide) {
    pendingRef.current = { code, side };
    fileInputRef.current?.click();
  }

  return (
    <fieldset className={styles.fieldset}>
      <legend>Documentos requeridos</legend>
      <p className={styles.fieldHint} data-testid="documents-required-note">
        {hasOptionalDocs
          ? 'Los documentos marcados con * son obligatorios.'
          : 'Requisitos obligatorios: sube cada archivo para poder continuar.'}{' '}
        <UploadHint category="CUSTOMER_DOCUMENT" />
      </p>

      {uploadError && <p className={styles.evidenceError}>{uploadError}</p>}

      {docs.map((doc) => {
        if (isDataRequirement(doc)) {
          return (
            <p key={doc.code} className={styles.fieldHint} data-testid={`doc-data-${doc.code}`}>
              <strong>{doc.label} *:</strong> se toma de la ficha del cliente; debe estar registrada antes de validar.{' '}
              {customerId ? (
                <Link to={`/clientes/${customerId}`} state={context ?? undefined} data-testid={`complete-customer-link-${doc.code}`}>
                  Completar en la ficha del cliente
                </Link>
              ) : (
                'Completa el dato en la ficha del cliente.'
              )}
            </p>
          );
        }
        const optional = isDocumentOptional(doc);
        const sides = documentSides(doc.code);
        const hint = documentHint(doc.code);
        const suffix = optional ? ' (opcional)' : hasOptionalDocs ? ' *' : '';
        const slots: { side?: DocumentSide; label: string }[] =
          sides.length === 0
            ? [{ label: `${doc.label}${suffix}` }]
            : sides.map((side) => ({ side, label: `${doc.label} (${SIDE_LABEL[side]})${suffix}` }));
        return (
          <div key={doc.code} data-testid={`doc-group-${doc.code}`}>
            {slots.map(({ side, label }) => {
              const key = slotKey(doc.code, side);
              return (
                <DocumentUploadItem
                  key={key}
                  slotId={key}
                  label={label}
                  done={uploaded.has(key)}
                  saving={uploadingSlot === key}
                  onUpload={() => pick(doc.code, side)}
                />
              );
            })}
            {hint && <p className={styles.fieldHint}>{hint}</p>}
          </div>
        );
      })}
      <p className={styles.fieldHint}>
        {hasOptionalDocs
          ? 'Los documentos marcados con * son obligatorios (según la nacionalidad del cliente).'
          : 'Todos los documentos son obligatorios (según la nacionalidad del cliente).'}
      </p>
      <input
        ref={fileInputRef}
        type="file"
        data-testid="document-file-input"
        accept={getUploadRule('CUSTOMER_DOCUMENT').accept}
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          const pending = pendingRef.current;
          pendingRef.current = null;
          if (file && pending) onFile(file, pending.code, pending.side);
          e.target.value = '';
        }}
      />
    </fieldset>
  );
}

function DocumentUploadItem({
  slotId,
  label,
  done,
  saving,
  onUpload,
}: {
  slotId: string;
  label: string;
  done: boolean;
  saving: boolean;
  onUpload: () => void;
}) {
  return (
    <div className={styles.documentItem}>
      {done ? (
        <CheckCircle2 size={18} className={styles.checkDone} />
      ) : (
        <Circle size={18} className={styles.checkPending} />
      )}
      <span className={styles.documentLabel}>{label}</span>
      {done ? (
        <span className={styles.fieldHint} data-testid={`doc-status-${slotId}`}>
          Presente
        </span>
      ) : (
        <button type="button" className={styles.retryButton} disabled={saving} onClick={onUpload}>
          {saving ? 'Subiendo…' : 'Subir'}
        </button>
      )}
    </div>
  );
}
