import { useState, useEffect, useRef } from "react";
import { X } from "lucide-react";
import { Button, NumericInput } from "../../../design-system";
import { getFirebaseAuth } from "../../providers/firebase";
import { getVehicle, recordVehicleOperationalFormat, requestPhotoUploadSession, uploadPhotoToGcs } from "../fleet-client";
import { limaToday } from "../../shared/lima-time";
import { FITVM_CATEGORIES } from "./operational-format-types";
import { MantenimientoFormatFields } from "./MantenimientoFormatFields";
import { FiviFormatFields } from "./FiviFormatFields";
import { buildFiviData, emptyFiviForm, validateFiviForm, type FiviForm } from "./fivi-form";
import styles from "./OperationalFormats.module.css";
interface VehicleOperationalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
  vehicleId: string;
  vehiclePlate: string;
  companyId: string;
  branchId: string;
  idToken?: string;
  defaultFormat?: string;
}
const DEFAULT_FUEL_MAX_LINES = 16;

export function VehicleOperationalModal({ isOpen, onClose, onSuccess, vehicleId, vehiclePlate, companyId, branchId, idToken: initialIdToken, defaultFormat = "FORMATO_05_RIO" }: VehicleOperationalModalProps) {
  const [selectedFormat, setSelectedFormat] = useState<string>(defaultFormat);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [performedBy, setPerformedBy] = useState("");
  const [odometerKm, setOdometerKm] = useState<string>("");
  // Nivel de combustible: NO se asume (queda «sin registrar» hasta elegirlo) y el máximo sale de la ficha del vehículo en Flota.
  const [fuelLevelLines, setFuelLevelLines] = useState<number | null>(null);
  const [vehicleFuelMaxLines, setVehicleFuelMaxLines] = useState<number | null>(null);
  const [fuelMaxIsDefault, setFuelMaxIsDefault] = useState(false);
  const [observations, setObservations] = useState("");
  const [rioFechaReporte, setRioFechaReporte] = useState(limaToday());
  const [rioDescripcion, setRioDescripcion] = useState("");
  const [rioSugerencia, setRioSugerencia] = useState("");
  const [rioReportado, setRioReportado] = useState<"SI" | "NO">("SI");
  const [rlvFecha, setRlvFecha] = useState(limaToday());
  const [rlvTipo, setRlvTipo] = useState<"Básica" | "Completa" | "Lavado de salón" | "Detallado">("Básica");
  const [rlvCosto, setRlvCosto] = useState<string>("30");
  const [mantenimientoCodigo, setMantenimientoCodigo] = useState("");
  const [mantenimientoFechaIngreso, setMantenimientoFechaIngreso] = useState(limaToday());
  const [mantenimientoFechaSalida, setMantenimientoFechaSalida] = useState("");
  const [mantenimientoTaller, setMantenimientoTaller] = useState("");
  const [mantenimientoCelularTaller, setMantenimientoCelularTaller] = useState("");
  const [mantenimientoTipo, setMantenimientoTipo] = useState<"PREVENTIVO" | "CORRECTIVO" | "OTRO">("PREVENTIVO");
  const [mantenimientoEncargado, setMantenimientoEncargado] = useState("");
  const [mantenimientoMotivo] = useState("");
  const [mantenimientoManoObra, setMantenimientoManoObra] = useState<string>("0");
  const [mantenimientoRepuestos, setMantenimientoRepuestos] = useState<string>("0");
  const [mantenimientoInsumos, setMantenimientoInsumos] = useState<string>("0");
  const [mantenimientoDetalle, setMantenimientoDetalle] = useState("");
  const [fivi, setFivi] = useState<FiviForm>(emptyFiviForm);
  const fiviStartedAtRef = useRef<Date>(new Date());
  const [fiviOdometerPhoto, setFiviOdometerPhoto] = useState<File | null>(null);
  const [fiviFuelPhoto, setFiviFuelPhoto] = useState<File | null>(null);
  const [techGrid, setTechGrid] = useState<Record<string, "B" | "M" | "NA">>(() => {
    const init: Record<string, "B" | "M" | "NA"> = {};
    for (const cat of FITVM_CATEGORIES) {
      for (const it of cat.items) {
        init[it.key] = "B";
      }
    }
    return init;
  });
  useEffect(() => {
    if (isOpen) {
      setSelectedFormat(defaultFormat);
      setIsSubmitting(false);
      setErrorMessage(null);
      setPerformedBy("");
      setOdometerKm("");
      setFuelLevelLines(null);
      setObservations("");
      setRioFechaReporte(limaToday());
      setRioDescripcion("");
      setRioSugerencia("");
      setRioReportado("SI");
      setRlvFecha(limaToday());
      setRlvTipo("Básica");
      setRlvCosto("30");
      setMantenimientoCodigo("");
      setMantenimientoFechaIngreso(limaToday());
      setMantenimientoFechaSalida("");
      setMantenimientoTaller("");
      setMantenimientoCelularTaller("");
      setMantenimientoTipo("PREVENTIVO");
      setMantenimientoEncargado("");
      setMantenimientoManoObra("0");
      setMantenimientoRepuestos("0");
      setMantenimientoInsumos("0");
      setMantenimientoDetalle("");
      setFivi(emptyFiviForm());
      setFiviOdometerPhoto(null);
      setFiviFuelPhoto(null);
      const init: Record<string, "B" | "M" | "NA"> = {};
      for (const cat of FITVM_CATEGORIES) {
        for (const it of cat.items) {
          init[it.key] = "B";
        }
      }
      setTechGrid(init);
    }
  }, [isOpen, defaultFormat]);

  // La hora de inicio del FIVI se toma sola al abrir el formulario (o al elegir el FIVI).
  useEffect(() => {
    if (isOpen && selectedFormat === "FORMATO_01_FIVI") {
      fiviStartedAtRef.current = new Date();
    }
  }, [isOpen, selectedFormat]);

  // Datos del vehículo desde Flota (fuente única): máximo de líneas del medidor y precio de lavado.
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setVehicleFuelMaxLines(null);
    setFuelMaxIsDefault(false);
    void (async () => {
      try {
        let token = initialIdToken;
        if (!token) {
          const user = getFirebaseAuth().currentUser;
          if (user) token = await user.getIdToken();
        }
        const vehicle = await getVehicle(token || "", vehicleId, companyId, branchId);
        if (cancelled) return;
        // Si la ficha aun no tiene el maximo de lineas se usa la escala estandar del RNC (0-16), para no bloquear el registro.
        setVehicleFuelMaxLines(vehicle.fuelMaxLines ?? DEFAULT_FUEL_MAX_LINES);
        setFuelMaxIsDefault(vehicle.fuelMaxLines == null);
        const wash = vehicle.washPrice;
        if (typeof wash === "number") setRlvCosto(String(wash));
      } catch {
        // Sin datos del vehículo: el selector de combustible queda bloqueado con el aviso y el costo de lavado se escribe a mano.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, vehicleId, companyId, branchId, initialIdToken]);

  if (!isOpen) return null;
  // En el FIVI el kilometraje se pide una sola vez (sección Motor) y es el que alimenta el odómetro del registro.
  const effectiveOdometerKm = selectedFormat === "FORMATO_01_FIVI" ? (fivi.values.kilometrajeActual ?? "") : odometerKm;
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!performedBy.trim()) {
      setErrorMessage("El nombre del responsable que registra es obligatorio.");
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    let specificData: Record<string, unknown> = {};
    let fiviOdometerUrl = "";
    let fiviFuelUrl = "";
    if (selectedFormat === "FORMATO_01_FIVI") {
      if (!fiviOdometerPhoto || !fiviFuelPhoto) {
        setErrorMessage("En el FIVI son obligatorias la foto del odómetro y la foto del nivel de combustible.");
        setIsSubmitting(false);
        return;
      }
      const fiviError = validateFiviForm(fivi);
      if (fiviError) {
        setErrorMessage(fiviError);
        setIsSubmitting(false);
        return;
      }
      try {
        let uploadToken = initialIdToken;
        if (!uploadToken) {
          const user = getFirebaseAuth().currentUser;
          if (user) uploadToken = await user.getIdToken();
        }
        const upload = async (file: File): Promise<string> => {
          if (file.type !== "image/jpeg" && file.type !== "image/webp") {
            throw new Error("Las fotos deben ser JPG o WEBP.");
          }
          const session = await requestPhotoUploadSession(uploadToken || "", {
            companyId,
            branchId,
            contentType: file.type,
            contentLength: file.size,
          });
          await uploadPhotoToGcs(session.uploadUrl, file);
          return session.objectUrl;
        };
        fiviOdometerUrl = await upload(fiviOdometerPhoto);
        fiviFuelUrl = await upload(fiviFuelPhoto);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "No se pudieron subir las fotos del FIVI.");
        setIsSubmitting(false);
        return;
      }
    }
    if (selectedFormat === "FORMATO_05_RIO") {
      if (!rioDescripcion.trim()) {
        setErrorMessage("La descripción de la observación o incidencia es obligatoria en RIO.");
        setIsSubmitting(false);
        return;
      }
      specificData = {
        fechaReporte: rioFechaReporte,
        responsable: performedBy,
        descripcion: rioDescripcion,
        sugerencia: rioSugerencia,
        reportado: rioReportado,
        firma: performedBy,
      };
    } else if (selectedFormat === "FORMATO_07_RLV") {
      specificData = {
        fechaLimpieza: rlvFecha,
        responsable: performedBy,
        tipoLimpieza: rlvTipo,
        costo: Number(rlvCosto) || 0,
        observaciones: observations,
      };
    } else if (selectedFormat === "FORMATO_09_MANTENIMIENTO") {
      const manoObra = Number(mantenimientoManoObra) || 0;
      const repuestos = Number(mantenimientoRepuestos) || 0;
      const insumos = Number(mantenimientoInsumos) || 0;
      specificData = {
        codigo: mantenimientoCodigo,
        fechaIngreso: mantenimientoFechaIngreso,
        fechaSalida: mantenimientoFechaSalida || null,
        nombreTaller: mantenimientoTaller,
        celularTaller: mantenimientoCelularTaller,
        tipoMantenimiento: mantenimientoTipo,
        encargado: mantenimientoEncargado || performedBy,
        motivoIngreso: mantenimientoMotivo,
        costoManoObra: manoObra,
        costoRepuestos: repuestos,
        costoInsumos: insumos,
        costoTotal: manoObra + repuestos + insumos,
        detalleRepuestos: mantenimientoDetalle,
      };
    } else if (selectedFormat === "FORMATO_01_FIVI") {
      specificData = buildFiviData({
        form: fivi,
        performedBy,
        startedAt: fiviStartedAtRef.current,
        endedAt: new Date(),
        odometerPhotoUrl: fiviOdometerUrl,
        fuelPhotoUrl: fiviFuelUrl,
      });
    } else if (selectedFormat === "FORMATO_03_FITVM" || selectedFormat === "FORMATO_04_FIVUN") {
      specificData = {
        verificador: performedBy,
        inspeccionItems: techGrid,
        observaciones: observations,
      };
    }
    try {
      let token = initialIdToken;
      if (!token) {
        const user = getFirebaseAuth().currentUser;
        if (user) token = await user.getIdToken();
      }
      await recordVehicleOperationalFormat(
        token || "",
        vehicleId,
        {
          companyId,
          branchId,
          formatType: selectedFormat,
          odometerKm: effectiveOdometerKm ? Number(effectiveOdometerKm) : undefined,
          fuelLevelLines: selectedFormat === "FORMATO_01_FIVI" ? undefined : (fuelLevelLines ?? undefined),
          data: specificData,
          observations: selectedFormat === "FORMATO_05_RIO" ? rioDescripcion.trim() : (observations || undefined),
          performedBy: performedBy.trim(),
        },
        `op-format-${vehicleId}-${selectedFormat}-${Date.now()}`,
      );
      await onSuccess();
      setIsSubmitting(false);
      onClose();
    } catch (err: unknown) {
      setIsSubmitting(false);
      setErrorMessage(err instanceof Error ? err.message : "Error al guardar el formato operativo.");
    }
  }
  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className={styles.modalContent}>
        <div className={styles.modalHeader}>
          <div>
            <h2 id="modal-title" className={styles.sectionTitle}>
              Registrar Formato Operativo — {vehiclePlate}
            </h2>
            <p className={styles.sectionSubtitle}>Ficha digital y formatos oficiales KAIROS / VeloxRent</p>
          </div>
          <button type="button" className={styles.secondaryButton} onClick={onClose} aria-label="Cerrar modal">
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: "contents" }}>
          <div className={styles.modalBody}>
            {errorMessage && (
              <div className={styles.errorBanner} role="alert">
                {errorMessage}
              </div>
            )}
            <div className={styles.formGrid}>
              <div className={styles.formGroup}>
                <label htmlFor="format-select" className={styles.label}>
                  Seleccionar Formato Operativo
                </label>
                <select id="format-select" className={styles.select} value={selectedFormat} onChange={(e) => setSelectedFormat(e.target.value)}>
                  <option value="FORMATO_05_RIO">Formato 05: Registro de Incidencias y Observaciones (RIO)</option>
                  <option value="FORMATO_07_RLV">Formato 07: Registro de Limpieza Vehicular (RLV)</option>
                  <option value="FORMATO_09_MANTENIMIENTO">Formato 09: Reporte de Mantenimiento</option>
                  <option value="FORMATO_01_FIVI">Formato 01: Inspección Vehicular Interdiaria (FIVI)</option>
                  <option value="FORMATO_03_FITVM">Formato 03: Inspección Técnica Vehicular Mensual (FITVM)</option>
                  <option value="FORMATO_04_FIVUN">Formato 04: Inspección Técnica de Unidad Nueva (FIVUN)</option>
                </select>
              </div>
              <div className={styles.formGroup}>
                <label htmlFor="performedBy-input" className={styles.label}>
                  Responsable / Verificador *
                </label>
                <input id="performedBy-input" className={styles.input} type="text" required placeholder="Ej. Cecilia Chumpitaz / Mecánico" value={performedBy} onChange={(e) => setPerformedBy(e.target.value)} />
              </div>
              {selectedFormat !== "FORMATO_01_FIVI" && (
                <div className={styles.formGroup}>
                  <label htmlFor="odometer-input" className={styles.label}>
                    Odómetro actual (KM)
                  </label>
                  <NumericInput id="odometer-input" className={styles.input} min={0} placeholder="Ej. 45200" value={odometerKm} onChange={(e) => setOdometerKm(e.target.value)} />
                </div>
              )}
              {/* En el FIVI el combustible se responde solo en la sección «Nivel de combustible» del formato (fracción y nivel actual). */}
              {selectedFormat !== "FORMATO_01_FIVI" && (
                <div className={styles.formGroup}>
                  <label htmlFor="fuel-input" className={styles.label}>
                    {vehicleFuelMaxLines !== null ? `Nivel de Combustible (Líneas 0 - ${vehicleFuelMaxLines})` : "Nivel de Combustible (Líneas)"}
                  </label>
                  <select
                    id="fuel-input"
                    className={styles.select}
                    value={fuelLevelLines ?? ""}
                    disabled={vehicleFuelMaxLines === null}
                    onChange={(e) => setFuelLevelLines(e.target.value === "" ? null : Number(e.target.value))}
                  >
                    <option value="">Sin registrar</option>
                    {vehicleFuelMaxLines !== null &&
                      Array.from({ length: vehicleFuelMaxLines + 1 }, (_, n) => (
                        <option key={n} value={n}>
                          {`${n} / ${vehicleFuelMaxLines}${n === 0 ? " (Vacío)" : n === vehicleFuelMaxLines ? " (Tanque lleno)" : ""}`}
                        </option>
                      ))}
                  </select>
                  {fuelMaxIsDefault && (
                    <p className={styles.sectionSubtitle}>
                      La ficha del vehículo no tiene el máximo de líneas; se usa la escala estándar de 16. Complétalo en Flota → Editar vehículo.
                    </p>
                  )}
                </div>
              )}
            </div>
            {selectedFormat === "FORMATO_05_RIO" && (
              <div>
                <h3 className={styles.fieldCategoryTitle}>Campos del Formato 05 — RIO</h3>
                <div className={styles.formGrid}>
                  <div className={styles.formGroup}>
                    <label className={styles.label}>Fecha de Reporte</label>
                    <input type="date" className={styles.input} value={rioFechaReporte} onChange={(e) => setRioFechaReporte(e.target.value)} />
                  </div>
                  <div className={styles.formGroup}>
                    <label className={styles.label}>¿Reporte formal?</label>
                    <select className={styles.select} value={rioReportado} onChange={(e) => setRioReportado(e.target.value as "SI" | "NO")}>
                      <option value="SI">SI</option>
                      <option value="NO">NO</option>
                    </select>
                  </div>
                  <div className={styles.formGroupFull}>
                    <label className={styles.label}>Descripción de la Observación / Incidencia *</label>
                    <textarea className={styles.textarea} required placeholder="Detalle de la falla, ruido o daño observado en el vehículo..." value={rioDescripcion} onChange={(e) => setRioDescripcion(e.target.value)} />
                  </div>
                  <div className={styles.formGroupFull}>
                    <label className={styles.label}>Sugerencia</label>
                    <input type="text" className={styles.input} placeholder="Sugerencia de reparación, reemplazo o prueba técnica" value={rioSugerencia} onChange={(e) => setRioSugerencia(e.target.value)} />
                  </div>
                </div>
              </div>
            )}
            {selectedFormat === "FORMATO_07_RLV" && (
              <div>
                <h3 className={styles.fieldCategoryTitle}>Campos del Formato 07 — RLV (Limpieza Vehicular)</h3>
                <div className={styles.formGrid}>
                  <div className={styles.formGroup}>
                    <label className={styles.label}>Fecha de Limpieza</label>
                    <input type="date" className={styles.input} value={rlvFecha} onChange={(e) => setRlvFecha(e.target.value)} />
                  </div>
                  <div className={styles.formGroup}>
                    <label className={styles.label}>Tipo de Limpieza</label>
                    <select className={styles.select} value={rlvTipo} onChange={(e) => setRlvTipo(e.target.value as typeof rlvTipo)}>
                      <option value="Básica">Básica (Carrocería y alfombrillas)</option>
                      <option value="Completa">Completa (Exterior, interior y maletera)</option>
                      <option value="Lavado de salón">Lavado de salón (Tapicería profunda)</option>
                      <option value="Detallado">Detallado / Pulido</option>
                    </select>
                  </div>
                  <div className={styles.formGroup}>
                    <label className={styles.label}>Costo (S/.)</label>
                    <NumericInput decimal min={0} className={styles.input} value={rlvCosto} onChange={(e) => setRlvCosto(e.target.value)} />
                  </div>
                </div>
              </div>
            )}
            {selectedFormat === "FORMATO_09_MANTENIMIENTO" && (
              <MantenimientoFormatFields
                codigo={mantenimientoCodigo}
                setCodigo={setMantenimientoCodigo}
                tipo={mantenimientoTipo}
                setTipo={setMantenimientoTipo}
                taller={mantenimientoTaller}
                setTaller={setMantenimientoTaller}
                celularTaller={mantenimientoCelularTaller}
                setCelularTaller={setMantenimientoCelularTaller}
                encargado={mantenimientoEncargado}
                setEncargado={setMantenimientoEncargado}
                fechaIngreso={mantenimientoFechaIngreso}
                setFechaIngreso={setMantenimientoFechaIngreso}
                fechaSalida={mantenimientoFechaSalida}
                setFechaSalida={setMantenimientoFechaSalida}
                manoObra={mantenimientoManoObra}
                setManoObra={setMantenimientoManoObra}
                repuestos={mantenimientoRepuestos}
                setRepuestos={setMantenimientoRepuestos}
                insumos={mantenimientoInsumos}
                setInsumos={setMantenimientoInsumos}
                detalleTrabajos={mantenimientoDetalle}
                setDetalleTrabajos={setMantenimientoDetalle}
              />
            )}
            {selectedFormat === "FORMATO_01_FIVI" && (
              <FiviFormatFields form={fivi} onChange={setFivi} onOdometerPhoto={setFiviOdometerPhoto} onFuelPhoto={setFiviFuelPhoto} />
            )}
            {(selectedFormat === "FORMATO_03_FITVM" || selectedFormat === "FORMATO_04_FIVUN") && (
              <div>
                <h3 className={styles.fieldCategoryTitle}>Grilla de Inspección Técnica — {selectedFormat === "FORMATO_03_FITVM" ? "FITVM (Mensual)" : "FIVUN (Unidad Nueva)"}</h3>
                <p style={{ fontSize: "12px", color: "#6b7280", marginBottom: "1rem" }}>
                  Estado de cada ítem técnico: <strong>B</strong> (Buen estado) | <strong>M</strong> (Mal estado) | <strong>NA</strong> (No aplica).
                </p>
                {FITVM_CATEGORIES.map((cat) => (
                  <div key={cat.category} style={{ marginBottom: "1.25rem" }}>
                    <h4 style={{ fontSize: "13px", fontWeight: 600, color: "#374151", marginBottom: "0.5rem" }}>{cat.category}</h4>
                    <div className={styles.checkGrid}>
                      {cat.items.map((item) => (
                        <div key={item.key} className={styles.checkCard}>
                          <span className={styles.checkCardLabel}>{item.label}</span>
                          <span className={styles.checkCardSpec}>{item.spec}</span>
                          <div className={styles.radioGroup}>
                            <label className={styles.radioLabel}>
                              <input type="radio" name={`fitvm_${item.key}`} value="B" checked={techGrid[item.key] === "B"} onChange={() => setTechGrid((prev) => ({ ...prev, [item.key]: "B" }))} />B
                            </label>
                            <label className={styles.radioLabel}>
                              <input type="radio" name={`fitvm_${item.key}`} value="M" checked={techGrid[item.key] === "M"} onChange={() => setTechGrid((prev) => ({ ...prev, [item.key]: "M" }))} />M
                            </label>
                            <label className={styles.radioLabel}>
                              <input type="radio" name={`fitvm_${item.key}`} value="NA" checked={techGrid[item.key] === "NA"} onChange={() => setTechGrid((prev) => ({ ...prev, [item.key]: "NA" }))} />
                              NA
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {selectedFormat !== "FORMATO_01_FIVI" && (
              <div className={styles.formGroupFull} style={{ marginTop: "1rem" }}>
                <label htmlFor="obs-input" className={styles.label}>
                  Observaciones generales
                </label>
                <textarea id="obs-input" className={styles.textarea} placeholder="Notas adicionales o firmas requeridas..." value={observations} onChange={(e) => setObservations(e.target.value)} />
                <small data-testid="observation-hint" style={{ display: 'block', color: '#6b7280', fontSize: '12px', marginTop: '-0.25rem', marginBottom: '0.75rem' }}>(Llenar solo si ocurrió un incidente u observación; si todo está bien, dejar vacío.)</small>
              </div>
            )}
          </div>
          <div className={styles.modalFooter}>
            <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button variant="primary" disabled={isSubmitting}>
              {isSubmitting ? "Guardando..." : "Guardar Formato"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
