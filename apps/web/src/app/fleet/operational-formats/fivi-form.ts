/**
 * FIVI — Formato de Inspección Vehicular Interdiaria (VR-GO-FIVI-VS.07, 21/12/2026).
 * Preguntas, validación y armado del payload. Nada viene marcado de fábrica: cada respuesta la da el personal.
 */

export type YesNo = "" | "SI" | "NO";

/** Elementos del kit de emergencia (VS.07, 9 ítems): lo marca el personal (SI/NO), sin valor por defecto. */
export const FIVI_KIT_ITEMS = [
  { key: "botiquin", label: "Botiquín" },
  { key: "gata", label: "Gata hidráulica" },
  { key: "triangulo", label: "Triángulo" },
  { key: "extintor", label: "Extintor" },
  { key: "cableBateria", label: "Cable de batería" },
  { key: "llavesBasicas", label: "Llaves básicas" },
  { key: "llaveRueda", label: "Llave de rueda" },
  { key: "soga", label: "Soga" },
  { key: "llantaRepuesto", label: "Llanta de repuesto" },
] as const;

export type FiviKitKey = (typeof FIVI_KIT_ITEMS)[number]["key"];

/** Secciones en el orden del formato VS.07. */
export const FIVI_KIT_SECTION = "Kit de emergencia";
export const FIVI_SECTIONS = [
  "Funcionamiento",
  "Motor",
  "Refrigerante",
  "Limpiaparabrisas",
  "Batería",
  "Limpieza",
  "Interior del vehículo",
  FIVI_KIT_SECTION,
  "Presión de los neumáticos",
  "Nivel de combustible",
  "Resumen",
  "Documentos",
] as const;

/** Pregunta SI/NO del formato. `bad` es la respuesta que exige una observación del componente. */
export interface FiviQuestion {
  key: string;
  section: string;
  label: string;
  short: string;
  bad: "SI" | "NO";
  /** Texto de la observación cuando la respuesta es `bad`. */
  detailHint: string;
}

const q = (key: string, section: string, label: string, short: string, bad: "SI" | "NO", detailHint: string): FiviQuestion => ({ key, section, label, short, bad, detailHint });

export const FIVI_QUESTIONS: readonly FiviQuestion[] = [
  q("motorEnciende", "Funcionamiento", "¿El motor enciende correctamente al primer intento?", "motor", "NO", "¿Qué ocurrió al encender?"),
  q("luzAdvertenciaEncendida", "Funcionamiento", "¿Hay alguna luz de advertencia encendida en el tablero?", "luz de advertencia", "SI", "¿Cuál luz está encendida?"),
  q("aceiteAdecuado", "Motor", "¿El nivel de aceite es el adecuado?", "nivel de aceite", "NO", "¿Qué se observa?"),
  q("fugaFluidos", "Motor", "¿Hay alguna fuga de fluidos? ¿Se evidencia el origen?", "fuga de fluidos", "SI", "¿Cuál es el origen de la fuga?"),
  q("motorLimpio", "Motor", "¿El motor se encuentra limpio?", "motor limpio", "NO", "¿Qué se observa?"),
  q("refrigeranteAdecuado", "Refrigerante", "¿El nivel de refrigerante es el adecuado?", "nivel de refrigerante", "NO", "¿Qué se observa?"),
  q("radiadorFugas", "Refrigerante", "¿El radiador evidencia fugas?", "radiador", "SI", "¿Dónde se evidencia la fuga?"),
  q("limpiaparabrisasAgua", "Limpiaparabrisas", "¿El nivel de agua del limpiaparabrisas es el adecuado?", "agua del limpiaparabrisas", "NO", "¿Qué se observa?"),
  q("bateriaSujeta", "Batería", "¿La batería se encuentra correctamente sujeta en su soporte?", "sujeción de la batería", "NO", "¿Qué se observa?"),
  q("bornesFirmes", "Batería", "¿Los bornes de la batería están firmes y bien ajustados?", "bornes de la batería", "NO", "¿Qué se observa?"),
  q("bateriaSinAnomalias", "Batería", "¿No se perciben chispas, recalentamiento u olor extraño en la batería?", "chispas u olor en la batería", "NO", "¿Qué se percibe?"),
  q("limpiezaExterior", "Limpieza", "¿El vehículo se encuentra limpio externamente (carrocería, vidrios, llantas)?", "limpieza exterior", "NO", "¿Qué falta limpiar?"),
  q("limpiezaInterior", "Limpieza", "¿El interior del vehículo está limpio (superficies, tablero y alfombrillas)?", "limpieza interior", "NO", "¿Qué falta limpiar?"),
  q("maleteraLimpia", "Limpieza", "¿La maletera del vehículo está limpia?", "maletera", "NO", "¿Qué falta limpiar?"),
  q("cinturonesFuncionan", "Interior del vehículo", "¿Funcionan correctamente todos los cinturones de seguridad?", "cinturones de seguridad", "NO", "¿Cuáles no funcionan?"),
  q("vidriosAsientosElectricos", "Interior del vehículo", "¿Funcionan correctamente los vidrios y asientos eléctricos (si aplica)?", "vidrios y asientos eléctricos", "NO", "¿Qué no funciona?"),
  q("requiereCombustible", "Nivel de combustible", "¿Requiere aumento de combustible?", "aumento de combustible", "SI", "¿Cuánto se requiere?"),
  q("tapaCombustibleAsegurada", "Nivel de combustible", "¿La tapa de combustible está correctamente asegurada y sin daños visibles?", "tapa de combustible", "NO", "¿Qué se observa?"),
  q("disponibleAlquilar", "Resumen", "Disponibilidad para alquilar", "disponibilidad para alquilar", "NO", "¿Por qué no está disponible?"),
  q("soatVigente", "Documentos", "¿Se encuentra el SOAT vigente en la guantera de la unidad?", "SOAT", "NO", "¿Qué se observa?"),
  q("revisionTecnicaVigente", "Documentos", "¿Se encuentra la revisión técnica vigente en la guantera de la unidad?", "revisión técnica", "NO", "¿Qué se observa?"),
  q("tarjetaPropiedad", "Documentos", "¿Se encuentra la tarjeta de propiedad en la guantera de la unidad?", "tarjeta de propiedad", "NO", "¿Qué se observa?"),
  q("adendas10", "Documentos", "¿Se encuentran las 10 copias de adenda de alquiler en la guantera de la unidad?", "copias de adenda", "NO", "¿Cuántas copias hay?"),
];

/** Campos de valor (texto o número) del formato. */
export interface FiviValueField {
  key: string;
  section: string;
  label: string;
  required: boolean;
  kind: "number" | "text" | "fraction";
  short: string;
}

export const FIVI_FRACTIONS = ["Reserva", "1/4", "1/2", "3/4", "Lleno"] as const;

export const FIVI_VALUE_FIELDS: readonly FiviValueField[] = [
  { key: "kilometrajeActual", section: "Motor", label: "¿Cuál es el nivel de kilometraje actual de la unidad?", required: true, kind: "number", short: "kilometraje" },
  { key: "presionDelanteraIzquierda", section: "Presión de los neumáticos", label: "Presión de la llanta delantera izquierda (PSI)", required: true, kind: "number", short: "presión delantera izquierda" },
  { key: "presionDelanteraDerecha", section: "Presión de los neumáticos", label: "Presión de la llanta delantera derecha (PSI)", required: true, kind: "number", short: "presión delantera derecha" },
  { key: "presionPosteriorIzquierda", section: "Presión de los neumáticos", label: "Presión de la llanta trasera izquierda (PSI)", required: true, kind: "number", short: "presión trasera izquierda" },
  { key: "presionPosteriorDerecha", section: "Presión de los neumáticos", label: "Presión de la llanta trasera derecha (PSI)", required: true, kind: "number", short: "presión trasera derecha" },
  { key: "otraObservacionLlanta", section: "Presión de los neumáticos", label: "Reportar si hay otra observación en la llanta", required: false, kind: "text", short: "observación de llanta" },
  { key: "nivelCombustible", section: "Nivel de combustible", label: "¿Cuál es el nivel actual de combustible del vehículo?", required: true, kind: "text", short: "nivel de combustible" },
  { key: "fraccionTanque", section: "Nivel de combustible", label: "¿Qué fracción del tanque de combustible tiene el vehículo?", required: true, kind: "fraction", short: "fracción del tanque" },
];

/** Números de las llaves básicas: se piden solo cuando el vehículo SI cuenta con el juego. */
export const FIVI_KEYS_NUMBERS_FIELD = { key: "llavesBasicasNumeros", label: "Especificar con qué números de llaves básicas cuenta" } as const;

export const MIN_FIVI_NOTE_LENGTH = 5;
export const MAX_FIVI_FAULTS = 20;

export interface FiviForm {
  answers: Record<string, YesNo>;
  kit: Record<FiviKitKey, YesNo>;
  /** Observación por componente: solo se pide cuando la respuesta es la «mala». */
  notes: Record<string, string>;
  /** Valores escritos (kilometraje, presiones, combustible, números de llaves, administrador…). */
  values: Record<string, string>;
  /** Fallas a reportar, una por una: cada una genera su propio RIO. */
  fallas: string[];
  otrasObservaciones: string;
}

export function emptyFiviForm(): FiviForm {
  return {
    answers: Object.fromEntries(FIVI_QUESTIONS.map((x) => [x.key, ""])) as Record<string, YesNo>,
    kit: Object.fromEntries(FIVI_KIT_ITEMS.map((i) => [i.key, ""])) as Record<FiviKitKey, YesNo>,
    notes: {},
    values: {},
    fallas: [""],
    otrasObservaciones: "",
  };
}

/** Hora (HH:mm) de Lima; Lima es UTC-5 todo el año. */
export function limaClock(date: Date): string {
  const shifted = new Date(date.getTime() - 5 * 60 * 60 * 1000);
  return `${String(shifted.getUTCHours()).padStart(2, "0")}:${String(shifted.getUTCMinutes()).padStart(2, "0")}`;
}

const val = (form: FiviForm, key: string) => (form.values[key] ?? "").trim();

/** Primer mensaje de error del formulario FIVI (sin contar las fotos), o null si está completo. */
export function validateFiviForm(form: FiviForm): string | null {
  if (FIVI_KIT_ITEMS.some((item) => form.kit[item.key] === "")) {
    return "En el FIVI marca cada elemento del kit de emergencia como SI o NO.";
  }
  if (FIVI_QUESTIONS.some((x) => form.answers[x.key] === "")) {
    return "En el FIVI responde cada pregunta con SI o NO.";
  }
  const missingValues = FIVI_VALUE_FIELDS.filter((f) => f.required && val(form, f.key) === "").map((f) => f.short);
  if (form.kit.llavesBasicas === "SI" && val(form, FIVI_KEYS_NUMBERS_FIELD.key) === "") missingValues.push("números de llaves básicas");
  if (missingValues.length > 0) {
    return `En el FIVI completa: ${missingValues.join(", ")}.`;
  }
  const badNumber = FIVI_VALUE_FIELDS.filter((f) => f.kind === "number" && !(Number(val(form, f.key)) >= 0)).map((f) => f.short);
  if (badNumber.length > 0) {
    return `En el FIVI escribe un número válido en: ${badNumber.join(", ")}.`;
  }
  const missingNote = FIVI_QUESTIONS.filter(
    (x) => form.answers[x.key] === x.bad && (form.notes[x.key] ?? "").trim().length < MIN_FIVI_NOTE_LENGTH,
  );
  if (missingNote.length > 0) {
    return `En el FIVI describe la observación de: ${missingNote.map((x) => x.short).join(", ")} (mínimo ${MIN_FIVI_NOTE_LENGTH} caracteres).`;
  }
  const faults = form.fallas.map((f) => f.trim()).filter(Boolean);
  if (faults.some((f) => f.length < MIN_FIVI_NOTE_LENGTH)) {
    return `Cada falla a reportar necesita al menos ${MIN_FIVI_NOTE_LENGTH} caracteres.`;
  }
  if (faults.length > MAX_FIVI_FAULTS) {
    return `Reporta como máximo ${MAX_FIVI_FAULTS} fallas por inspección.`;
  }
  return null;
}

export interface FiviPayloadInput {
  form: FiviForm;
  performedBy: string;
  startedAt: Date;
  endedAt: Date;
  odometerPhotoUrl: string;
  fuelPhotoUrl: string;
}

/** Datos del FIVI para el API. La fecha y la hora de inicio y fin las pone el sistema, no el personal. */
export function buildFiviData({ form, performedBy, startedAt, endedAt, odometerPhotoUrl, fuelPhotoUrl }: FiviPayloadInput): Record<string, unknown> {
  const missingKit = FIVI_KIT_ITEMS.filter((item) => form.kit[item.key] === "NO").map((item) => item.label.toLowerCase());
  const fallasLista = form.fallas.map((f) => f.trim()).filter(Boolean);
  if (missingKit.length > 0) fallasLista.push(`Kit incompleto: ${missingKit.join(", ")}`);
  const observacionesComponentes = Object.fromEntries(
    FIVI_QUESTIONS.filter((x) => form.answers[x.key] === x.bad)
      .map((x) => [x.key, (form.notes[x.key] ?? "").trim()] as const)
      .filter(([, text]) => text.length > 0),
  );
  const valores: Record<string, string | number> = {};
  for (const f of FIVI_VALUE_FIELDS) {
    const text = val(form, f.key);
    if (text !== "") valores[f.key] = f.kind === "number" ? Number(text) : text;
  }
  if (form.kit.llavesBasicas === "SI") valores[FIVI_KEYS_NUMBERS_FIELD.key] = val(form, FIVI_KEYS_NUMBERS_FIELD.key);
  const administrador = val(form, "nombreAdministrador");
  if (administrador !== "") valores.nombreAdministrador = administrador;
  const durationMinutes = Math.max(0, Math.round((endedAt.getTime() - startedAt.getTime()) / 60000));
  return {
    responsable: performedBy,
    horaInicioInspeccion: limaClock(startedAt),
    horaFinInspeccion: limaClock(endedAt),
    duracionMinutos: durationMinutes,
    ...form.answers,
    ...form.kit,
    ...valores,
    observacionesComponentes,
    // Una lista (cada falla es un RIO) y, por compatibilidad con el API anterior, el mismo texto unido.
    fallasLista,
    fallasReportar: fallasLista.join(". "),
    otrasObservaciones: form.otrasObservaciones.trim(),
    odometerPhotoUrl,
    fuelPhotoUrl,
  };
}
