import { NumericInput } from "../../../design-system";
import styles from "./OperationalFormats.module.css";

interface MantenimientoFormatFieldsProps {
  codigo: string;
  setCodigo: (val: string) => void;
  tipo: "PREVENTIVO" | "CORRECTIVO" | "OTRO";
  setTipo: (val: "PREVENTIVO" | "CORRECTIVO" | "OTRO") => void;
  taller: string;
  setTaller: (val: string) => void;
  celularTaller: string;
  setCelularTaller: (val: string) => void;
  encargado: string;
  setEncargado: (val: string) => void;
  fechaIngreso: string;
  setFechaIngreso: (val: string) => void;
  fechaSalida: string;
  setFechaSalida: (val: string) => void;
  manoObra: string;
  setManoObra: (val: string) => void;
  repuestos: string;
  setRepuestos: (val: string) => void;
  insumos: string;
  setInsumos: (val: string) => void;
  detalleTrabajos: string;
  setDetalleTrabajos: (val: string) => void;
}

export function MantenimientoFormatFields({
  codigo,
  setCodigo,
  tipo,
  setTipo,
  taller,
  setTaller,
  celularTaller,
  setCelularTaller,
  encargado,
  setEncargado,
  fechaIngreso,
  setFechaIngreso,
  fechaSalida,
  setFechaSalida,
  manoObra,
  setManoObra,
  repuestos,
  setRepuestos,
  insumos,
  setInsumos,
  detalleTrabajos,
  setDetalleTrabajos,
}: MantenimientoFormatFieldsProps) {
  return (
    <div>
      <h3 className={styles.fieldCategoryTitle}>Campos del Formato 09 — Reporte de Mantenimiento</h3>
      <div className={styles.formGrid}>
        <div className={styles.formGroup}>
          <label className={styles.label}>Código de Orden / Identificador</label>
          <input
            type="text"
            className={styles.input}
            placeholder="VR-GO-FRM-001"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
          />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Tipo de Mantenimiento</label>
          <select
            className={styles.select}
            value={tipo}
            onChange={(e) => setTipo(e.target.value as "PREVENTIVO" | "CORRECTIVO" | "OTRO")}
          >
            <option value="PREVENTIVO">P: Preventivo</option>
            <option value="CORRECTIVO">C: Correctivo</option>
            <option value="OTRO">O: Otro</option>
          </select>
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Nombre del Taller</label>
          <input
            type="text"
            className={styles.input}
            placeholder="Taller Autorizado..."
            value={taller}
            onChange={(e) => setTaller(e.target.value)}
          />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Celular del Taller</label>
          <input
            type="text"
            className={styles.input}
            placeholder="999888777"
            value={celularTaller}
            onChange={(e) => setCelularTaller(e.target.value)}
          />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Encargado del Mantenimiento</label>
          <input
            type="text"
            className={styles.input}
            placeholder="Mecánico o responsable"
            value={encargado}
            onChange={(e) => setEncargado(e.target.value)}
          />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Fecha de Ingreso</label>
          <input
            type="date"
            className={styles.input}
            value={fechaIngreso}
            onChange={(e) => setFechaIngreso(e.target.value)}
          />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Fecha de Salida</label>
          <input
            type="date"
            className={styles.input}
            value={fechaSalida}
            onChange={(e) => setFechaSalida(e.target.value)}
          />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Mano de Obra (S/.)</label>
          <NumericInput
            decimal
            min={0}
            className={styles.input}
            value={manoObra}
            onChange={(e) => setManoObra(e.target.value)}
          />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Repuestos (S/.)</label>
          <NumericInput
            decimal
            min={0}
            className={styles.input}
            value={repuestos}
            onChange={(e) => setRepuestos(e.target.value)}
          />
        </div>
        <div className={styles.formGroup}>
          <label className={styles.label}>Insumos (S/.)</label>
          <NumericInput
            decimal
            min={0}
            className={styles.input}
            value={insumos}
            onChange={(e) => setInsumos(e.target.value)}
          />
        </div>
        <div className={styles.formGroupFull}>
          <label className={styles.label}>Detalle de Trabajos Realizados</label>
          <textarea
            className={styles.textarea}
            placeholder="Cambio de aceite, filtro, pastillas de freno..."
            value={detalleTrabajos}
            onChange={(e) => setDetalleTrabajos(e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
