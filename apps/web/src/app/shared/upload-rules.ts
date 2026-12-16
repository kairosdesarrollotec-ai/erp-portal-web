import { authenticatedFetch } from '../../api/auth-fetch';

/**
 * Fuente única en la web de reglas de subida (Bloque B · 15-dic-2026).
 * Sincroniza con `GET /upload-rules` del API y conserva un respaldo local idéntico
 * para render inmediato y entornos offline/pruebas sin parpadeo ni contradicciones.
 */

export type UploadRuleCategory =
  | 'CUSTOMER_DOCUMENT'
  | 'PAYMENT_VOUCHER'
  | 'RENTAL_EVIDENCE_PHOTO'
  | 'RENTAL_EVIDENCE_VIDEO'
  | 'ALCOHOL_TEST_VIDEO'
  | 'MTC_DOCUMENT'
  | 'STEP3_ATTACHMENT'
  | 'RETURN_EVIDENCE_PHOTO'
  | 'RETURN_EVIDENCE_VIDEO'
  | 'RESERVATION_VIDEO_360'
  | 'RESERVATION_SIGNED_ACCEPTANCE'
  | 'VEHICLE_PHOTO'
  | 'EXPENSE_VOUCHER'
  | 'TEMPLATE_DOCUMENT'
  | 'CANDIDATE_CV'
  | 'HR_LEAVE_EVIDENCE'
  | 'HR_ATTENDANCE_PHOTO';

export interface UploadRuleDefinition {
  category: UploadRuleCategory;
  label: string;
  mimeTypes: readonly string[];
  formatLabels: readonly string[];
  accept: string;
  maxBytes: number;
  maxMb: number;
  minDurationSeconds: number | null;
  maxDurationSeconds: number | null;
  maxCount: number | null;
  hint: string;
}

const MB = 1024 * 1024;

export const FALLBACK_UPLOAD_RULES: Record<UploadRuleCategory, UploadRuleDefinition> = {
  CUSTOMER_DOCUMENT: {
    category: 'CUSTOMER_DOCUMENT',
    label: 'Documento del cliente',
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    formatLabels: ['PDF', 'JPG', 'PNG', 'WebP'],
    accept: 'application/pdf,image/jpeg,image/png,image/webp',
    maxBytes: 20 * MB,
    maxMb: 20,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(PDF, JPG, PNG o WebP · máx. 20 MB)',
  },
  PAYMENT_VOUCHER: {
    category: 'PAYMENT_VOUCHER',
    label: 'Comprobante de pago',
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    formatLabels: ['PDF', 'JPG', 'PNG', 'WebP'],
    accept: 'application/pdf,image/jpeg,image/png,image/webp',
    maxBytes: 20 * MB,
    maxMb: 20,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(PDF, JPG, PNG o WebP · máx. 20 MB)',
  },
  RENTAL_EVIDENCE_PHOTO: {
    category: 'RENTAL_EVIDENCE_PHOTO',
    label: 'Foto de evidencia de entrega',
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    formatLabels: ['JPG', 'PNG', 'WebP'],
    accept: 'image/jpeg,image/png,image/webp',
    maxBytes: 12 * MB,
    maxMb: 12,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: 35,
    hint: '(JPG, PNG o WebP · máx. 12 MB)',
  },
  RENTAL_EVIDENCE_VIDEO: {
    category: 'RENTAL_EVIDENCE_VIDEO',
    label: 'Video de evidencia de entrega',
    mimeTypes: ['video/mp4', 'video/webm'],
    formatLabels: ['MP4', 'WebM'],
    accept: 'video/mp4,video/webm',
    maxBytes: 200 * MB,
    maxMb: 200,
    minDurationSeconds: 300,
    maxDurationSeconds: null,
    maxCount: 3,
    hint: '(MP4 o WebM · máx. 200 MB · mínimo 5 min)',
  },
  ALCOHOL_TEST_VIDEO: {
    category: 'ALCOHOL_TEST_VIDEO',
    label: 'Video de prueba de alcoholemia',
    mimeTypes: ['video/mp4', 'video/webm'],
    formatLabels: ['MP4', 'WebM'],
    accept: 'video/mp4,video/webm',
    maxBytes: 200 * MB,
    maxMb: 200,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(MP4 o WebM · máx. 200 MB)',
  },
  MTC_DOCUMENT: {
    category: 'MTC_DOCUMENT',
    label: 'Consulta MTC',
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    formatLabels: ['PDF', 'JPG', 'PNG', 'WebP'],
    accept: 'application/pdf,image/jpeg,image/png,image/webp',
    maxBytes: 12 * MB,
    maxMb: 12,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(PDF, JPG, PNG o WebP · máx. 12 MB)',
  },
  STEP3_ATTACHMENT: {
    category: 'STEP3_ATTACHMENT',
    label: 'Biométrico / RENIEC',
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    formatLabels: ['PDF', 'JPG', 'PNG', 'WebP'],
    accept: 'application/pdf,image/jpeg,image/png,image/webp',
    maxBytes: 12 * MB,
    maxMb: 12,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(PDF, JPG, PNG o WebP · máx. 12 MB)',
  },
  RETURN_EVIDENCE_PHOTO: {
    category: 'RETURN_EVIDENCE_PHOTO',
    label: 'Foto de evidencia de devolución',
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    formatLabels: ['JPG', 'PNG', 'WebP'],
    accept: 'image/jpeg,image/png,image/webp',
    maxBytes: 12 * MB,
    maxMb: 12,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: 35,
    hint: '(JPG, PNG o WebP · máx. 12 MB)',
  },
  RETURN_EVIDENCE_VIDEO: {
    category: 'RETURN_EVIDENCE_VIDEO',
    label: 'Video de evidencia de devolución',
    mimeTypes: ['video/mp4', 'video/webm'],
    formatLabels: ['MP4', 'WebM'],
    accept: 'video/mp4,video/webm',
    maxBytes: 200 * MB,
    maxMb: 200,
    minDurationSeconds: 300,
    maxDurationSeconds: null,
    maxCount: 3,
    hint: '(MP4 o WebM · máx. 200 MB · mínimo 5 min)',
  },
  RESERVATION_VIDEO_360: {
    category: 'RESERVATION_VIDEO_360',
    label: 'Video 360° (reserva remota)',
    mimeTypes: ['video/mp4', 'video/webm'],
    formatLabels: ['MP4', 'WebM'],
    accept: 'video/mp4,video/webm',
    maxBytes: 20 * MB,
    maxMb: 20,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(MP4 o WebM · máx. 20 MB)',
  },
  RESERVATION_SIGNED_ACCEPTANCE: {
    category: 'RESERVATION_SIGNED_ACCEPTANCE',
    label: 'Documento de aceptación firmado',
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    formatLabels: ['PDF', 'JPG', 'PNG', 'WebP'],
    accept: 'application/pdf,image/jpeg,image/png,image/webp',
    maxBytes: 20 * MB,
    maxMb: 20,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(PDF, JPG, PNG o WebP · máx. 20 MB)',
  },
  VEHICLE_PHOTO: {
    category: 'VEHICLE_PHOTO',
    label: 'Foto del vehículo (Flota)',
    mimeTypes: ['image/jpeg', 'image/webp'],
    formatLabels: ['JPG', 'WebP'],
    accept: 'image/jpeg,image/webp',
    maxBytes: 12 * MB,
    maxMb: 12,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(JPG o WebP · máx. 12 MB)',
  },
  EXPENSE_VOUCHER: {
    category: 'EXPENSE_VOUCHER',
    label: 'Comprobante de gasto',
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    formatLabels: ['PDF', 'JPG', 'PNG'],
    accept: 'application/pdf,image/jpeg,image/png',
    maxBytes: 12 * MB,
    maxMb: 12,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(PDF, JPG o PNG · máx. 12 MB)',
  },
  TEMPLATE_DOCUMENT: {
    category: 'TEMPLATE_DOCUMENT',
    label: 'Plantilla documental',
    mimeTypes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    formatLabels: ['PDF', 'DOCX'],
    accept: '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    maxBytes: 20 * MB,
    maxMb: 20,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(PDF o DOCX · máx. 20 MB)',
  },
  CANDIDATE_CV: {
    category: 'CANDIDATE_CV',
    label: 'CV de postulante',
    mimeTypes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/png',
    ],
    formatLabels: ['PDF', 'DOCX', 'JPG', 'PNG'],
    accept: '.pdf,.docx,.jpg,.jpeg,.png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png',
    maxBytes: 10 * MB,
    maxMb: 10,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(PDF, DOCX, JPG o PNG · máx. 10 MB)',
  },
  HR_LEAVE_EVIDENCE: {
    category: 'HR_LEAVE_EVIDENCE',
    label: 'Sustento de permiso',
    mimeTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    formatLabels: ['PDF', 'JPG', 'PNG', 'WebP'],
    accept: 'application/pdf,image/jpeg,image/png,image/webp',
    maxBytes: 10 * MB,
    maxMb: 10,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: 5,
    hint: '(PDF, JPG, PNG o WebP · máx. 10 MB)',
  },
  HR_ATTENDANCE_PHOTO: {
    category: 'HR_ATTENDANCE_PHOTO',
    label: 'Foto de asistencia',
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    formatLabels: ['JPG', 'PNG', 'WebP'],
    accept: 'image/jpeg,image/png,image/webp',
    maxBytes: 12 * MB,
    maxMb: 12,
    minDurationSeconds: null,
    maxDurationSeconds: null,
    maxCount: null,
    hint: '(JPG, PNG o WebP · máx. 12 MB)',
  },
};

let cachedRules: Record<UploadRuleCategory, UploadRuleDefinition> = FALLBACK_UPLOAD_RULES;
let fetchStarted = false;

export function getUploadRule(category: UploadRuleCategory): UploadRuleDefinition {
  return cachedRules[category] ?? FALLBACK_UPLOAD_RULES[category];
}

export async function preloadUploadRules(idToken?: string): Promise<Record<UploadRuleCategory, UploadRuleDefinition>> {
  if (fetchStarted) return cachedRules;
  fetchStarted = true;
  try {
    const baseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';
    const res = await authenticatedFetch(`${baseUrl}/upload-rules`, {
      method: 'GET',
      headers: idToken ? { Authorization: `Bearer ${idToken}` } : undefined,
    });
    if (res.ok) {
      const json = (await res.json()) as { rules?: Partial<Record<UploadRuleCategory, UploadRuleDefinition>> };
      if (json.rules) {
        cachedRules = { ...FALLBACK_UPLOAD_RULES, ...json.rules };
      }
    }
  } catch {
    // Silencioso: el respaldo local es idéntico al contrato del API.
  }
  return cachedRules;
}

export function formatBytesMb(bytes: number): string {
  const mb = bytes / MB;
  return Number.isInteger(mb) ? `${mb} MB` : `${mb.toFixed(1)} MB`;
}

export function formatDurationMmSs(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatVideoTooShortError(durationSeconds: number, minSeconds: number): string {
  return `El video duró ${formatDurationMmSs(durationSeconds)}; el mínimo es ${formatDurationMmSs(minSeconds)}.`;
}

export function formatFileTooLargeError(fileSizeBytes: number, maxBytes: number): string {
  return `Pesa ${formatBytesMb(fileSizeBytes)}; el máximo es ${formatBytesMb(maxBytes)}.`;
}

/** Valida formato y tamaño de un archivo según su categoría de `upload-rules`. Devuelve `null` si es válido. */
export function validateFileAgainstRule(file: Pick<File, 'type' | 'size'>, category: UploadRuleCategory): string | null {
  const rule = getUploadRule(category);
  if (file.type && !rule.mimeTypes.includes(file.type)) {
    const formats =
      rule.formatLabels.length > 1
        ? `${rule.formatLabels.slice(0, -1).join(', ')} o ${rule.formatLabels[rule.formatLabels.length - 1]}`
        : rule.formatLabels[0];
    return `Formato no admitido (${file.type}); se permiten ${formats}.`;
  }
  if (file.size > rule.maxBytes) {
    return formatFileTooLargeError(file.size, rule.maxBytes);
  }
  return null;
}
