import { FIVI_FRACTIONS, FIVI_KEYS_NUMBERS_FIELD, FIVI_KIT_ITEMS, FIVI_KIT_SECTION, FIVI_QUESTIONS, FIVI_SECTIONS, FIVI_VALUE_FIELDS, MAX_FIVI_FAULTS, type FiviForm, type FiviValueField, type YesNo } from "./fivi-form";
import styles from "./OperationalFormats.module.css";

interface FiviFormatFieldsProps {
  form: FiviForm;
  onChange: (next: FiviForm) => void;
  onOdometerPhoto: (file: File | null) => void;
  onFuelPhoto: (file: File | null) => void;
}

function YesNoRadios({ name, label, value, onPick }: { name: string; label: string; value: YesNo; onPick: (v: "SI" | "NO") => void }) {
  return (
    <span style={{ display: "inline-flex", gap: "0.75rem" }}>
      {(["SI", "NO"] as const).map((option) => (
        <label key={option} className={styles.radioLabel}>
          <input type="radio" name={name} value={option} checked={value === option} onChange={() => onPick(option)} aria-label={`${label}: ${option}`} />
          {option}
        </label>
      ))}
    </span>
  );
}

/** Campos del FIVI interdiario (formato vigente VS.07): preguntas SI/NO, valores, kit, observación por componente y fallas una por una. */
export function FiviFormatFields({ form, onChange, onOdometerPhoto, onFuelPhoto }: FiviFormatFieldsProps) {
  const setAnswer = (key: string, value: "SI" | "NO") => onChange({ ...form, answers: { ...form.answers, [key]: value } });
  const setNote = (key: string, value: string) => onChange({ ...form, notes: { ...form.notes, [key]: value } });
  const setValue = (key: string, value: string) => onChange({ ...form, values: { ...form.values, [key]: value } });
  const setFalla = (index: number, value: string) => onChange({ ...form, fallas: form.fallas.map((f, i) => (i === index ? value : f)) });

  const renderValue = (field: FiviValueField) => (
    <div key={field.key} style={{ marginBottom: "0.5rem", display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
      <span>{field.label}{field.required ? " *" : ""}</span>
      {field.kind === "fraction" ? (
        <select className={styles.input} aria-label={field.label} value={form.values[field.key] ?? ""} onChange={(e) => setValue(field.key, e.target.value)}>
          <option value="">Seleccionar…</option>
          {FIVI_FRACTIONS.map((fraction) => (
            <option key={fraction} value={fraction}>{fraction}</option>
          ))}
        </select>
      ) : (
        <input type="text" inputMode={field.kind === "number" ? "decimal" : undefined} className={styles.input} aria-label={field.label} value={form.values[field.key] ?? ""} onChange={(e) => setValue(field.key, e.target.value)} />
      )}
    </div>
  );

  return (
    <div>
      <h3 className={styles.fieldCategoryTitle}>Campos del Formato 01 — FIVI (Inspección Interdiaria)</h3>
      <p className={styles.sectionSubtitle}>La fecha y la hora de inicio y fin de la inspección las registra el sistema.</p>
      <div className={styles.formGrid}>
        <div className={styles.formGroup}>
          <label className={styles.label} htmlFor="fivi-foto-odometro">Foto del odómetro *</label>
          <input id="fivi-foto-odometro" type="file" accept="image/jpeg,image/webp" capture="environment" className={styles.input} onChange={(e) => onOdometerPhoto(e.target.files?.[0] ?? null)} />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label} htmlFor="fivi-foto-combustible">Foto del nivel de combustible *</label>
          <input id="fivi-foto-combustible" type="file" accept="image/jpeg,image/webp" capture="environment" className={styles.input} onChange={(e) => onFuelPhoto(e.target.files?.[0] ?? null)} />
        </div>
        {FIVI_SECTIONS.map((section) => (
          <div key={section} className={styles.formGroupFull}>
            <h4 className={styles.label}>{section}</h4>
            {section === FIVI_KIT_SECTION ? (
              <div role="group" aria-label="Kit de emergencia: ¿el vehículo cuenta con cada elemento?" style={{ display: "flex", gap: "0.75rem 1.5rem", flexWrap: "wrap" }}>
                {FIVI_KIT_ITEMS.map((item, index) => (
                  <div key={item.key} style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                    <span>{index + 1}. {item.label}:</span>
                    <YesNoRadios name={`fivi_kit_${item.key}`} label={item.label} value={form.kit[item.key]} onPick={(v) => onChange({ ...form, kit: { ...form.kit, [item.key]: v } })} />
                    {item.key === "llavesBasicas" && form.kit.llavesBasicas === "SI" && (
                      <input type="text" className={styles.input} aria-label={FIVI_KEYS_NUMBERS_FIELD.label} placeholder="Ej.: 10, 11 y 12" value={form.values[FIVI_KEYS_NUMBERS_FIELD.key] ?? ""} onChange={(e) => setValue(FIVI_KEYS_NUMBERS_FIELD.key, e.target.value)} />
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <>
                {FIVI_VALUE_FIELDS.filter((f) => f.section === section && f.kind !== "text").map(renderValue)}
                {FIVI_QUESTIONS.filter((x) => x.section === section).map((x) => (
                  <div key={x.key} style={{ marginBottom: "0.5rem" }}>
                    <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
                      <span>{x.label}</span>
                      <YesNoRadios name={`fivi_${x.key}`} label={x.label} value={form.answers[x.key] ?? ""} onPick={(v) => setAnswer(x.key, v)} />
                    </div>
                    {form.answers[x.key] === x.bad && (
                      <input type="text" className={styles.input} aria-label={`Observación: ${x.short}`} placeholder={x.detailHint} value={form.notes[x.key] ?? ""} onChange={(e) => setNote(x.key, e.target.value)} />
                    )}
                  </div>
                ))}
                {FIVI_VALUE_FIELDS.filter((f) => f.section === section && f.kind === "text").map(renderValue)}
              </>
            )}
          </div>
        ))}
        <div className={styles.formGroupFull}>
          <label className={styles.label}>Fallas del vehículo a reportar, una por una (cada una se registra en el RIO)</label>
          {form.fallas.map((falla, index) => (
            <div key={index} style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem" }}>
              <input type="text" className={styles.input} aria-label={`Falla ${index + 1}`} placeholder="Detalles interdiarios observados..." value={falla} onChange={(e) => setFalla(index, e.target.value)} />
              {form.fallas.length > 1 && (
                <button type="button" className={styles.secondaryButton} onClick={() => onChange({ ...form, fallas: form.fallas.filter((_, i) => i !== index) })}>
                  Quitar falla {index + 1}
                </button>
              )}
            </div>
          ))}
          {form.fallas.length < MAX_FIVI_FAULTS && (
            <button type="button" className={styles.secondaryButton} onClick={() => onChange({ ...form, fallas: [...form.fallas, ""] })}>
              Agregar otra falla
            </button>
          )}
        </div>
        <div className={styles.formGroupFull}>
          <label className={styles.label} htmlFor="fivi-otras-observaciones">Otras observaciones a reportar</label>
          <textarea id="fivi-otras-observaciones" className={styles.textarea} value={form.otrasObservaciones} onChange={(e) => onChange({ ...form, otrasObservaciones: e.target.value })} />
        </div>
        <div className={styles.formGroupFull}>
          <label className={styles.label} htmlFor="fivi-administrador">Nombre del administrador (opcional)</label>
          <input id="fivi-administrador" type="text" className={styles.input} value={form.values.nombreAdministrador ?? ""} onChange={(e) => setValue("nombreAdministrador", e.target.value)} />
        </div>
      </div>
    </div>
  );
}
