/**
 * Reunión 21-dic-2026 (urgente): fotos de evidencia tomadas con la cámara.
 * - Comprime y redimensiona en el dispositivo antes de subir (más rápido en datos móviles).
 * - Si la foto viene de la cámara, estampa fecha/hora (America/Lima) y ubicación en la imagen.
 * - Entrega los metadatos de captura que el API guarda en la evidencia (`capture`).
 * Todo es "mejor esfuerzo": ante cualquier fallo (sin canvas, sin permiso de ubicación) se sube la foto original.
 */
import { LIMA_TIME_ZONE } from './lima-time';

export type EvidenceCaptureSource = 'CAMERA' | 'GALLERY';

export interface EvidenceCapture {
  capturedAt?: string;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  source?: EvidenceCaptureSource;
}

export interface PreparedEvidencePhoto {
  file: File;
  capture: EvidenceCapture;
}

export const PHOTO_MAX_SIDE_PX = 1920;
export const PHOTO_JPEG_QUALITY = 0.8;
const GEOLOCATION_TIMEOUT_MS = 8000;

/** Ubicación del dispositivo; `null` si no hay permiso, no hay GPS o vence el tiempo. */
export async function getDevicePosition(): Promise<{ latitude: number; longitude: number; accuracyMeters: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy),
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: GEOLOCATION_TIMEOUT_MS, maximumAge: 30000 },
    );
  });
}

export function formatStampDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('es-PE', {
    timeZone: LIMA_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

export function buildStampLines(
  capturedAt: Date,
  position: { latitude: number; longitude: number; accuracyMeters: number } | null,
): string[] {
  const lines = [formatStampDateTime(capturedAt)];
  lines.push(
    position
      ? `Lat ${position.latitude.toFixed(5)}  Lng ${position.longitude.toFixed(5)}  ±${position.accuracyMeters} m`
      : 'Sin ubicación',
  );
  return lines;
}

async function loadBitmap(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  // Sin createImageBitmap (navegadores muy antiguos, jsdom) no se procesa: se sube la foto original.
  if (typeof createImageBitmap !== 'function') throw new Error('createImageBitmap-unavailable');
  const bitmap = await createImageBitmap(file);
  return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
}

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/jpeg', PHOTO_JPEG_QUALITY));
}

/** Contexto de una tanda de fotos: se resuelve una sola vez (hora y ubicación) para no esperar el GPS por cada foto. */
export interface CaptureBatchContext {
  source: EvidenceCaptureSource;
  capturedAt: Date;
  position: { latitude: number; longitude: number; accuracyMeters: number } | null;
}

export async function createCaptureBatchContext(source: EvidenceCaptureSource): Promise<CaptureBatchContext> {
  return {
    source,
    capturedAt: new Date(),
    position: source === 'CAMERA' ? await getDevicePosition() : null,
  };
}

export function captureFromContext(ctx: CaptureBatchContext): EvidenceCapture {
  return {
    source: ctx.source,
    capturedAt: ctx.capturedAt.toISOString(),
    ...(ctx.position
      ? { latitude: ctx.position.latitude, longitude: ctx.position.longitude, accuracyMeters: ctx.position.accuracyMeters }
      : {}),
  };
}

/**
 * Comprime (máx. 1920 px, JPEG 0.8) y, si es de cámara, estampa fecha/hora/ubicación.
 * Si algo falla devuelve la foto original con sus metadatos.
 */
export async function prepareEvidencePhoto(file: File, ctx: CaptureBatchContext): Promise<PreparedEvidencePhoto> {
  const capture = captureFromContext(ctx);
  if (!file.type.startsWith('image/') || typeof document === 'undefined') return { file, capture };
  try {
    const bitmap = await loadBitmap(file);
    try {
      const scale = Math.min(1, PHOTO_MAX_SIDE_PX / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const g = canvas.getContext('2d');
      if (!g) return { file, capture };
      g.drawImage(bitmap.source, 0, 0, width, height);
      if (ctx.source === 'CAMERA') {
        const lines = buildStampLines(ctx.capturedAt, ctx.position);
        const fontPx = Math.max(14, Math.round(width * 0.022));
        const pad = Math.round(fontPx * 0.6);
        const boxHeight = lines.length * fontPx * 1.3 + pad * 2;
        g.fillStyle = 'rgba(0,0,0,0.55)';
        g.fillRect(0, height - boxHeight, width, boxHeight);
        g.fillStyle = '#ffffff';
        g.font = `${fontPx}px sans-serif`;
        g.textBaseline = 'top';
        lines.forEach((line, i) => g.fillText(line, pad, height - boxHeight + pad + i * fontPx * 1.3));
      }
      const blob = await canvasToJpeg(canvas);
      if (!blob) return { file, capture };
      // Si no es de cámara y la compresión no reduce el peso, se conserva el original.
      if (ctx.source === 'GALLERY' && blob.size >= file.size) return { file, capture };
      const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
      return { file: new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified }), capture };
    } finally {
      bitmap.close();
    }
  } catch {
    return { file, capture };
  }
}

export function mapsLink(latitude: number, longitude: number): string {
  return `https://maps.google.com/?q=${latitude},${longitude}`;
}
