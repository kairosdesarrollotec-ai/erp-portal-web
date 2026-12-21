import { isNetworkFailure, NETWORK_ERROR_MESSAGE } from '../shared/errors/api-error-message';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  listReturnEvidence,
  deleteReturnEvidence,
  recordReturnEvidence,
  requestReturnEvidenceUploadSession,
  uploadReturnEvidenceToGcs,
  ReturnEvidenceContentType,
  ReturnEvidenceResponse,
  ReturnEvidenceType,
} from './returns-client';
import { measureChecklistVideoDuration, MIN_CHECKLIST_VIDEO_SECONDS } from '../shared/video-duration';
import { formatVideoTooShortError, getUploadRule, validateFileAgainstRule } from '../shared/upload-rules';
import { describeReturnError } from './return-errors';
import {
  createCaptureBatchContext,
  prepareEvidencePhoto,
  type EvidenceCapture,
  type EvidenceCaptureSource,
} from '../shared/evidence-photo-capture';
import type { ReturnsWorkContext } from './useWorkContextForReturns';

/** Fotos del checklist que se suben a la vez (igual que el checklist de la entrega). */
const PHOTO_UPLOAD_CONCURRENCY = 3;

/**
 * Evidencia real de retorno (DEV-04, TR-08 online-only como ALQ-09): pide URL
 * firmada -> PUT directo a GCS -> registra en backend. Un fallo de lectura no
 * bloquea la pantalla (deja el progreso en 0 hasta el proximo reintento).
 * "SYNCED" solo lo determina el servidor: los contadores salen del listado
 * persistido, nunca de lo que se subio localmente.
 */
export function useReturnEvidence(
  id: string,
  context: ReturnsWorkContext | null,
  getIdToken: () => Promise<string>,
) {
  const [evidence, setEvidence] = useState<ReturnEvidenceResponse[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * O-67: archivos que ya se subieron a GCS pero cuyo registro en backend no se confirmo (clave por archivo -> objectUrl).
   * Un reintento con el mismo archivo no pide otra URL firmada: repite solo el registro con la misma Idempotency-Key,
   * asi el servidor no guarda dos veces la misma evidencia.
   */
  const uploadedRef = useRef(new Map<string, string>());
  const [sessionNonce] = useState(
    () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`,
  );

  const reload = useCallback(async () => {
    if (!context || !id) return;
    try {
      const idToken = await getIdToken();
      setEvidence(await listReturnEvidence(idToken, id, context.companyId, context.branchId));
    } catch {
      // ver nota de la funcion
    } finally {
      setLoaded(true);
    }
  }, [context, id, getIdToken]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  const upload = useCallback(
    async (type: ReturnEvidenceType, zone: string, originalFiles: File[], source: EvidenceCaptureSource = 'GALLERY') => {
      if (!context || !id || originalFiles.length === 0) return;
      setError(null);
      setUploading(true);
      try {
        // Reunión 21-dic: las fotos se comprimen (y se sellan si son de cámara) antes de subir; hora/ubicación se resuelven una vez por tanda.
        let files = originalFiles;
        const captures = new Map<File, EvidenceCapture>();
        if (type === 'PHOTO') {
          const batchCtx = await createCaptureBatchContext(source);
          const prepared: File[] = [];
          for (let i = 0; i < originalFiles.length; i += PHOTO_UPLOAD_CONCURRENCY) {
            const chunk = await Promise.all(
              originalFiles.slice(i, i + PHOTO_UPLOAD_CONCURRENCY).map((f) => prepareEvidencePhoto(f, batchCtx)),
            );
            for (const p of chunk) {
              captures.set(p.file, p.capture);
              prepared.push(p.file);
            }
          }
          files = prepared;
        }
        // Velocidad: las fotos pasan primero por la URL firmada y el PUT a GCS en paralelo (hasta
        // PHOTO_UPLOAD_CONCURRENCY a la vez). El registro en el backend sigue siendo en orden, uno por uno.
        if (type === 'PHOTO') {
          const pending = files.filter(
            (file) =>
              !validateFileAgainstRule(file, 'RETURN_EVIDENCE_PHOTO') &&
              !uploadedRef.current.has(`${id}|${type}|${zone}|${file.name}|${file.size}|${file.lastModified}`),
          );
          const queue = [...pending];
          const workers = Array.from({ length: Math.min(PHOTO_UPLOAD_CONCURRENCY, queue.length) }, async () => {
            for (let file = queue.shift(); file; file = queue.shift()) {
              try {
                const idToken = await getIdToken();
                const session = await requestReturnEvidenceUploadSession(
                  idToken,
                  id,
                  context.companyId,
                  context.branchId,
                  type,
                  zone,
                  file.type as ReturnEvidenceContentType,
                  file.size,
                );
                await uploadReturnEvidenceToGcs(session.uploadUrl, file);
                uploadedRef.current.set(`${id}|${type}|${zone}|${file.name}|${file.size}|${file.lastModified}`, session.objectUrl);
              } catch {
                // Si falla aqui, el bucle de registro de abajo lo reintenta y reporta el error de ese archivo.
              }
            }
          });
          await Promise.all(workers);
        }
        for (const file of files) {
          const category = type === 'PHOTO' ? 'RETURN_EVIDENCE_PHOTO' : 'RETURN_EVIDENCE_VIDEO';
          const validationError = validateFileAgainstRule(file, category);
          if (validationError) {
            setError(validationError);
            continue;
          }
          // Decision 1-dic / W7: los videos del checklist duran 5 min como minimo y envian durationSeconds al registrar.
          let durationSeconds: number | undefined;
          if (type === 'VIDEO') {
            const measured = await measureChecklistVideoDuration(file);
            if (measured.error) {
              const minSeconds = getUploadRule('RETURN_EVIDENCE_VIDEO').minDurationSeconds ?? MIN_CHECKLIST_VIDEO_SECONDS;
              const match = measured.error.match(/(\d+):(\d{2})/);
              setError(
                match
                  ? formatVideoTooShortError(Number(match[1]) * 60 + Number(match[2]), minSeconds)
                  : measured.error,
              );
              continue;
            }
            durationSeconds = measured.durationSeconds;
          }
          try {
            const idToken = await getIdToken();
            const fileKey = `${id}|${type}|${zone}|${file.name}|${file.size}|${file.lastModified}`;
            let objectUrl = uploadedRef.current.get(fileKey);
            if (!objectUrl) {
              const session = await requestReturnEvidenceUploadSession(
                idToken,
                id,
                context.companyId,
                context.branchId,
                type,
                zone,
                file.type as ReturnEvidenceContentType,
                file.size,
              );
              await uploadReturnEvidenceToGcs(session.uploadUrl, file);
              objectUrl = session.objectUrl;
              uploadedRef.current.set(fileKey, objectUrl);
            }
            const idempotencyKey = `ev-${sessionNonce}-${fileKey}`.replace(/[^A-Za-z0-9._-]/g, '_');
            const recorded =
              durationSeconds !== undefined
                ? await recordReturnEvidence(
                    idToken,
                    id,
                    context.companyId,
                    context.branchId,
                    type,
                    zone,
                    objectUrl,
                    idempotencyKey,
                    durationSeconds,
                    captures.get(file),
                  )
                : await recordReturnEvidence(
                    idToken,
                    id,
                    context.companyId,
                    context.branchId,
                    type,
                    zone,
                    objectUrl,
                    idempotencyKey,
                    undefined,
                    captures.get(file),
                  );
            uploadedRef.current.delete(fileKey);
            // El contador sale de lo que confirmo el servidor: se agrega lo registrado (sin duplicar por id) sin esperar al final del lote.
            if (recorded?.id) setEvidence((prev) => (prev.some((e) => e.id === recorded.id) ? prev : [...prev, recorded]));
          } catch (err) {
            setError(
              isNetworkFailure(err)
                ? `No pudimos subir el archivo: ${NETWORK_ERROR_MESSAGE}`
                : describeReturnError(err, 'No pudimos subir el archivo. Intenta de nuevo; si persiste, avisa a soporte.'),
            );
            break;
          }
        }
        await reload();
      } finally {
        setUploading(false);
      }
    },
    [context, id, getIdToken, reload, sessionNonce],
  );

  /** Elimina una evidencia ya registrada (solo mientras la devolucion admite evidencia). */
  const remove = useCallback(
    async (evidenceId: string) => {
      if (!context || !id) return;
      setError(null);
      try {
        const idToken = await getIdToken();
        await deleteReturnEvidence(idToken, id, evidenceId, context.companyId, context.branchId);
      } catch (err) {
        const status = (err as { status?: number }).status;
        setError(
          status === 409
            ? 'La devolución ya no admite cambios en la evidencia.'
            : status === 404
              ? 'Ese archivo ya no existe. Actualizamos la lista.'
              : 'No pudimos eliminar el archivo. Intenta de nuevo.',
        );
      }
      await reload();
    },
    [context, id, getIdToken, reload],
  );

  return { evidence, loaded, uploading, error, upload, remove, reload };
}
