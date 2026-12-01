import { useRef } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import type { RentalRequiredDocument } from './rentals-client';
import { SIDE_LABEL, documentHint, documentSides, slotKey, type DocumentSide } from './stage1-documents';
import styles from './RentalStageForms.module.css';

interface Props {
  docs: RentalRequiredDocument[];
  /** Claves de casillero ya subidas (ver `slotKey`). */
  uploaded: ReadonlySet<string>;
  /** Casillero que se esta subiendo ahora. */
  uploadingSlot: string | null;
  uploadError: string | null;
  onFile: (file: File, code: string, side?: DocumentSide) => void;
}

/** Pedido 2.2 (27-nov): requisitos obligatorios agrupados; cada documento (y cada lado) se sube, no solo se marca. */
export function Stage1DocumentsSection({ docs, uploaded, uploadingSlot, uploadError, onFile }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef<{ code: string; side?: DocumentSide } | null>(null);

  function pick(code: string, side?: DocumentSide) {
    pendingRef.current = { code, side };
    fileInputRef.current?.click();
  }

  return (
    <fieldset className={styles.fieldset}>
      <legend>Documentos requeridos</legend>
      <p className={styles.fieldHint} data-testid="documents-required-note">
        Requisitos obligatorios: sube cada archivo para poder continuar.
      </p>

      {uploadError && <p className={styles.evidenceError}>{uploadError}</p>}

      {docs.map((doc) => {
        if (doc.kind === 'DATA') {
          return (
            <p key={doc.code} className={styles.fieldHint} data-testid={`doc-data-${doc.code}`}>
              <strong>{doc.label}:</strong> se toma de la ficha del cliente; debe estar registrada antes de validar. Si falta,
              completa el dato en Clientes.
            </p>
          );
        }
        const sides = documentSides(doc.code);
        const hint = documentHint(doc.code);
        const slots: { side?: DocumentSide; label: string }[] =
          sides.length === 0
            ? [{ label: doc.label }]
            : sides.map((side) => ({ side, label: `${doc.label} (${SIDE_LABEL[side]})` }));
        return (
          <div key={doc.code} data-testid={`doc-group-${doc.code}`}>
            {slots.map(({ side, label }) => {
              const key = slotKey(doc.code, side);
              return (
                <DocumentUploadItem
                  key={key}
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
      <p className={styles.fieldHint}>Todos los documentos son obligatorios (según la nacionalidad del cliente).</p>
      <input
        ref={fileInputRef}
        type="file"
        data-testid="document-file-input"
        accept="image/jpeg,image/webp,image/png,application/pdf"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          const pending = pendingRef.current;
          if (file && pending) onFile(file, pending.code, pending.side);
          e.target.value = '';
        }}
      />
    </fieldset>
  );
}

function DocumentUploadItem({
  label,
  done,
  saving,
  onUpload,
}: {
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
      {!done && (
        <button type="button" className={styles.retryButton} disabled={saving} onClick={onUpload}>
          {saving ? 'Subiendo…' : 'Subir'}
        </button>
      )}
    </div>
  );
}
