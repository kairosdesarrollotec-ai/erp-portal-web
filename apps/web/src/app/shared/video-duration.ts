/**
 * Duración mínima de los videos del checklist de fotos y videos del vehículo.
 *
 * Decisión de negocio (1-dic-2026): ningún video del checklist puede durar menos de 5 minutos, tanto en la
 * ENTREGA del alquiler (paso 4) como en la DEVOLUCIÓN (checklist de recepción), porque la devolución se verifica
 * con el mismo estándar (35 fotos + 3 videos). NO aplica al video de la prueba de alcoholímetro (paso 2, ~30 s) ni a fotos.
 *
 * Hoy el API solo cuenta videos (3 como máximo); la duración se valida únicamente aquí, en el navegador.
 */
export const MIN_CHECKLIST_VIDEO_SECONDS = 300;

/** Tiempo máximo de espera para que el navegador lea los metadatos del archivo antes de darlo por ilegible. */
export const VIDEO_METADATA_TIMEOUT_MS = 10_000;

/** Lector de duración inyectable (en pruebas se reemplaza: jsdom no carga metadatos de video). null = no se pudo leer. */
export type VideoDurationReader = (file: File) => Promise<number | null>;

export interface ReadVideoDurationOptions {
  timeoutMs?: number;
  /** Para pruebas: fábrica del elemento <video> en memoria. */
  createVideo?: () => HTMLVideoElement;
}

/**
 * Lee la duración real (en segundos) de un archivo de video con un <video> en memoria + URL.createObjectURL,
 * esperando `loadedmetadata`. Devuelve null si el archivo no se puede leer, no trae una duración finita
 * o se excede el tiempo de espera. Siempre libera el objeto con URL.revokeObjectURL.
 */
export function readVideoDuration(file: File, options: ReadVideoDurationOptions = {}): Promise<number | null> {
  const { timeoutMs = VIDEO_METADATA_TIMEOUT_MS, createVideo = () => document.createElement("video") } = options;
  return new Promise<number | null>((resolve) => {
    let url: string | null = null;
    let video: HTMLVideoElement | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;

    const finish = (value: number | null) => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
      if (video) {
        video.onloadedmetadata = null;
        video.ondurationchange = null;
        video.onerror = null;
        video.removeAttribute("src");
        video.load();
      }
      if (url) URL.revokeObjectURL(url);
      resolve(value);
    };

    try {
      video = createVideo();
      video.preload = "metadata";
      video.muted = true;
      url = URL.createObjectURL(file);
      timer = setTimeout(() => finish(null), timeoutMs);
      const current = video;
      const readDuration = () => {
        const seconds = current.duration;
        if (Number.isFinite(seconds) && seconds > 0) finish(seconds);
        else if (seconds === Infinity) {
          // Algunos WebM grabados con MediaRecorder no declaran duración: forzar al navegador a calcularla.
          current.ondurationchange = () => {
            if (Number.isFinite(current.duration) && current.duration > 0) finish(current.duration);
          };
          current.currentTime = 1e101;
        } else finish(null);
      };
      video.onloadedmetadata = readDuration;
      video.onerror = () => finish(null);
      video.src = url;
    } catch {
      finish(null);
    }
  });
}

/** Formatea segundos como m:ss (ej. 130 → "2:10"; 300 → "5:00"). */
export function formatVideoDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

/** Redondea una duración en segundos a entero >= 0 para enviarla al API (`durationSeconds`). */
export function normalizeDurationSeconds(seconds: number | null | undefined): number | undefined {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return undefined;
  return Math.round(seconds);
}

export interface ChecklistVideoDurationResult {
  error: string | null;
  durationSeconds?: number;
}

/**
 * Mide y valida que el video del checklist dure al menos MIN_CHECKLIST_VIDEO_SECONDS.
 * Devuelve `{ error: null, durationSeconds }` si es válido, o `{ error }` en español si falla.
 */
export async function measureChecklistVideoDuration(
  file: File,
  read: VideoDurationReader = readVideoDuration,
): Promise<ChecklistVideoDurationResult> {
  const seconds = await read(file);
  if (seconds === null || !Number.isFinite(seconds)) {
    return {
      error: "No pudimos leer la duración del video. Verifica que el archivo sea un MP4 o WebM válido e inténtalo de nuevo.",
    };
  }
  if (seconds < MIN_CHECKLIST_VIDEO_SECONDS) {
    return {
      error: `El video dura ${formatVideoDuration(seconds)}; el mínimo es ${formatVideoDuration(MIN_CHECKLIST_VIDEO_SECONDS)}. Grábalo de nuevo.`,
    };
  }
  return { error: null, durationSeconds: normalizeDurationSeconds(seconds) };
}

/**
 * Mide la duración (entero >= 0) de un video exento del mínimo de 5 min (p. ej. alcoholímetro).
 * Nunca bloquea si el navegador no puede leer los metadatos.
 */
export async function measureOptionalVideoDuration(
  file: File,
  read: VideoDurationReader = (f) => readVideoDuration(f, { timeoutMs: 2_000 }),
): Promise<number | undefined> {
  try {
    return normalizeDurationSeconds(await read(file));
  } catch {
    return undefined;
  }
}

/**
 * Valida que el video del checklist dure al menos MIN_CHECKLIST_VIDEO_SECONDS.
 * Devuelve null si es válido, o el mensaje en español para mostrar al usuario (también si no se pudo leer la duración).
 */
export async function validateChecklistVideoDuration(file: File, read: VideoDurationReader = readVideoDuration): Promise<string | null> {
  const { error } = await measureChecklistVideoDuration(file, read);
  return error;
}
