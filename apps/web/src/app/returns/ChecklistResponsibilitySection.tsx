import { SignaturePad } from "./SignaturePad";
import type { ResponsibilityTemplateResult } from "./returns-client";
import type { ResponsibilityDocumentDraft } from "./return-session-draft";
import styles from "./ReturnForms.module.css";

interface ChecklistResponsibilitySectionProps {
  signedDoc?: {
    signerName: string;
    signerIsHolder: boolean;
    signerRelationToHolder?: string | null;
  } | null;
  doc: ResponsibilityDocumentDraft;
  docComplete: boolean;
  updateDoc: (patch: Partial<ResponsibilityDocumentDraft>) => void;
  template: ResponsibilityTemplateResult | null;
  templateError: string | null;
}

export function ChecklistResponsibilitySection({
  signedDoc,
  doc,
  docComplete,
  updateDoc,
  template,
  templateError,
}: ChecklistResponsibilitySectionProps) {
  return (
    <fieldset className={styles.fieldset}>
      <legend>Documento de responsabilidad</legend>
      <p className={styles.summaryLine}>
        El cliente declara no haber incurrido en infracciones durante el alquiler (respaldo ante la SAT). Si el titular no está presente, firma quien devuelve el vehículo.
      </p>
      {signedDoc ? (
        <p className={`${styles.banner} ${styles.banner_success}`} role="status">
          Documento firmado por {signedDoc.signerName} (
          {signedDoc.signerIsHolder
            ? "titular"
            : `no es el titular${signedDoc.signerRelationToHolder ? ` — ${signedDoc.signerRelationToHolder}` : ""}`}
          ).
        </p>
      ) : (
        <>
          {!docComplete && (
            <p className={`${styles.banner} ${styles.banner_info}`} role="status">
              Falta el documento de responsabilidad firmado para completar el checklist.
            </p>
          )}
          <label className={styles.fieldLabel}>
            Nombre de quien firma
            <input
              className={styles.input}
              value={doc.signerName}
              onChange={(e) => updateDoc({ signerName: e.target.value })}
              autoComplete="off"
            />
          </label>
          <fieldset className={styles.fieldset}>
            <legend>¿Quien firma es el titular?</legend>
            <div className={styles.radioRow}>
              <label className={styles.radioOption}>
                <input
                  type="radio"
                  name="signer-is-holder"
                  checked={doc.signerIsHolder === true}
                  onChange={() => updateDoc({ signerIsHolder: true, signerRelationToHolder: "" })}
                />
                Sí, es el titular
              </label>
              <label className={styles.radioOption}>
                <input
                  type="radio"
                  name="signer-is-holder"
                  checked={doc.signerIsHolder === false}
                  onChange={() => updateDoc({ signerIsHolder: false })}
                />
                No, es otra persona
              </label>
            </div>
          </fieldset>
          {doc.signerIsHolder === false && (
            <label className={styles.fieldLabel}>
              Relación con el titular
              <input
                className={styles.input}
                value={doc.signerRelationToHolder}
                onChange={(e) => updateDoc({ signerRelationToHolder: e.target.value })}
                autoComplete="off"
              />
            </label>
          )}
          {template && (
            <div className={styles.templateContent}>
              <p className={styles.templateTitle}>
                {template.name}
                {template.version !== undefined &&
                  template.version !== null &&
                  !template.name.toLowerCase().includes(`v${template.version}`) &&
                  !template.name.toLowerCase().includes(`v.${template.version}`) && (
                    <span> (v{template.version})</span>
                  )}
              </p>
              {template.documentUrl ? (
                <div>
                  <a
                    href={template.documentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.templateLink}
                  >
                    Abrir documento (PDF)
                  </a>
                </div>
              ) : template.content ? (
                <pre className={styles.templateText}>{template.content}</pre>
              ) : null}
            </div>
          )}
          {templateError && !template && (
            <p className={styles.evidenceError} role="alert">
              {templateError}
            </p>
          )}
          <p className={styles.summaryLine}>Firma (dibuja con el dedo o el mouse)</p>
          <SignaturePad
            label="Firma del documento de responsabilidad"
            value={doc.signatureData}
            onChange={(signatureData) => updateDoc({ signatureData })}
          />
        </>
      )}
    </fieldset>
  );
}
