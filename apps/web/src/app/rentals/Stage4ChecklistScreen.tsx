import { isNetworkFailure, NETWORK_ERROR_MESSAGE } from '../shared/errors/api-error-message';
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { NumericInput } from "../../design-system";
import { useRentalWizard } from "./useRentalWizard";
import { RentalWizardShell } from "./RentalWizardShell";
import { rentalStageForStatus, rentalWizardPathForStatus } from "./rental-status";
import { ReopenContractingControl } from "./ReopenContractingControl";
import { CancelRentalControl } from "./CancelRentalControl";
import { loadChecklistDraft, saveChecklistDraft, RentalChecklistDraft } from "./rental-checklist-draft";
import { createCaptureBatchContext, prepareEvidencePhoto, type EvidenceCaptureSource } from "../shared/evidence-photo-capture";
import { listRentalEvidence, recordEvidence, requestEvidenceUploadSession, uploadEvidenceToGcs, RentalEvidenceType, RentalEvidenceZone } from "./rentals-client";
import { recordVehicleOperationalFormat, listVehicleOperationalRecords } from "../fleet/fleet-client";
import { FIV_ITEMS, FCKE_ITEMS } from "../shared/vehicle-checklist-items";
import { useOpenEvidenceDeletions } from "../evidence/useOpenEvidenceDeletions";
import { addEvidenceToQueue } from "../../offline/queue/evidence-upload-queue";
import { useSyncManager } from "../../offline/synchronization/use-sync-manager";
import { saveFieldEdit } from "../../offline/queue/sync-draft-store";
import { SyncConflictPanel } from "../sync/SyncConflictPanel";
import { useChecklistSyncStatus } from "../sync/useChecklistSyncStatus";
import { canSyncAction } from "../sync/sync-permissions";
import { usePermissions } from "../shared/usePermissions";
import styles from "./RentalStageForms.module.css";
import { useOnlineStatus } from "../shared/useOnlineStatus";
import { measureChecklistVideoDuration } from "../shared/video-duration";
import { formatVideoTooShortError, getUploadRule, validateFileAgainstRule } from "../shared/upload-rules";
import { REQUIRED_EVIDENCE_PHOTOS, REQUIRED_EVIDENCE_VIDEOS, deriveEvidenceSyncState, type EvidenceSyncInput } from "../shared/evidence-sync-state";
import { VehicleChecklistForm } from "../shared/VehicleChecklistForm";
import { Stage4EvidenceSection } from "./Stage4EvidenceSection";
import { countChecklistPhotos, countChecklistVideos } from "./evidence-zones";
import { partitionFilesByMimeType, planCappedUpload } from "../shared/checklist-upload-cap";
import { Stage4RncPhotosSection } from "./Stage4RncPhotosSection";
import { describeMissingRncPhotos, missingRncPhotoZones, type RncPhotoZone } from "./rnc-photos";
import {
  REQUIRE_OBSERVATION_ON_MAL,
  buildFckeObservations,
  buildFivObservations,
  describeMissingMalObservations,
  findMissingMalObservations,
  restoreObservationDraft,
} from "../shared/checklist-observations";
import { Stage4ExceptionModal } from "./Stage4ExceptionModal";
import { describeFormatsSaveError } from "./stage4-formats-error";
import { describeRentalError } from "./rental-errors";
import { getFirebaseAuth } from "../providers/firebase";
import type { OperationalRecordItem } from "../fleet/operational-formats/operational-format-types";

/** F5: fotos que se suben en paralelo (los videos se suben de uno en uno). */
const CHECKLIST_UPLOAD_CONCURRENCY = 3;
const REQUIRED_PHOTOS = REQUIRED_EVIDENCE_PHOTOS;
const REQUIRED_VIDEOS = REQUIRED_EVIDENCE_VIDEOS;
const MIN_TECHNICAL_MINUTES = 30;
const MIN_DOCUMENTARY_MINUTES = 15;
/**
 * ENTREGA-04 / ALQ-09 - Checklist y evidencias.
 *
 * Soporta captura de fotos/videos en modo OFFLINE mediante cola Dexie
 * (ADR-KAI-004: complete-delivery solo online; Continuar deshabilitado
 * mientras haya items pendientes de sincronización).
 *
 * Online: sube directamente a GCS (mismo patrón de 2 pasos que Fleet).
 * Offline: guarda Blob en Dexie vía evidence-upload-queue.
 * Sincronizando: useSyncManager detecta `online` y sube items pendientes.
 * Sincronizado: query listRentalEvidence reporta ≥35 fotos y ≥3 videos.
 */
export function Stage4ChecklistScreen() {
  const { id, state, rental, context, getIdToken } = useRentalWizard();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<RentalChecklistDraft>(() => loadChecklistDraft(id));
  const [techMinutesInput, setTechMinutesInput] = useState<string>(() => {
    const initial = loadChecklistDraft(id).technicalMinutes;
    return initial > 0 ? String(initial) : "";
  });
  const [docMinutesInput, setDocMinutesInput] = useState<string>(() => {
    const initial = loadChecklistDraft(id).documentaryMinutes;
    return initial > 0 ? String(initial) : "";
  });
  const [showExceptionModal, setShowExceptionModal] = useState(false);
  const [formatsError, setFormatsError] = useState<string | null>(null);
  const [zone, setZone] = useState<RentalEvidenceZone>("FRONTAL");
  const queryClient = useQueryClient();
  const isOnline = useOnlineStatus();
  const { can } = usePermissions();
  // sync.yaml: el estado SYNCED/SYNC_CONFLICT lo confirma el SERVIDOR (GET /sync/checklists/ENTREGA/{id}).
  const serverSync = useChecklistSyncStatus({
    checklistType: "ENTREGA",
    sourceId: id,
    companyId: context?.companyId,
    branchId: context?.branchId,
    getIdToken,
    enabled: !!context && isOnline,
  });
  const { data: evidence = [], isSuccess: evidenceLoaded } = useQuery({
    queryKey: ["rental", id, "evidence"] as const,
    queryFn: async () => {
      const idToken = await getIdToken();
      return listRentalEvidence(idToken, id, context!.companyId, context!.branchId);
    },
    enabled: !!context && isOnline,
  });
  const { syncing, pendingCount, failedCount, refreshCounts, syncError } = useSyncManager({
    rentalId: id ?? null,
    getIdToken,
    companyId: context?.companyId ?? "",
    branchId: context?.branchId ?? "",
    onSyncComplete: () => {
      void queryClient.invalidateQueries({ queryKey: ["rental", id, "evidence"] });
      void serverSync.reload();
    },
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number; type: "PHOTO" | "VIDEO" } | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [uploadingRncZone, setUploadingRncZone] = useState<RncPhotoZone | null>(null);
  // H-F1 (10-dic-2026): impedir acceso directo por URL a entrega-04 si el alquiler no alcanzó esa etapa.
  const currentStage = rental ? rentalStageForStatus(rental.status) : null;
  const stageBlocked = currentStage !== null && currentStage < 4;
  useEffect(() => {
    if (!rental || !stageBlocked) return;
    navigate(rentalWizardPathForStatus(id, rental.status), {
      replace: true,
      state: {
        ...(context ?? {}),
        stageRedirectNotice: 'Completa primero esta etapa antes de pasar al checklist y evidencias.',
      },
    });
  }, [rental, stageBlocked, id, context, navigate]);
  // Eliminar evidencia = SOLICITUD con doble aprobacion (DEC-EVID-DELETE-002); el borrado directo ya no se usa aqui.
  const openDeletions = useOpenEvidenceDeletions(context, "RENTAL", id);
  function update(patch: Partial<RentalChecklistDraft>) {
    // Sin conexion cada campo editado tambien queda en el borrador Dexie (con su revision base) para /sync.
    if (id && !isOnline) {
      for (const [key, value] of Object.entries(patch)) {
        if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
          void saveFieldEdit("ENTREGA", id, { key, value }).catch(() => undefined);
        }
      }
    }
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      if (id) saveChecklistDraft(id, next);
      return next;
    });
  }
  // Las zonas de los pasos 2 y 3 (ALCOHOL_TEST, MTC, BIOMETRIC_SHEET, RENIEC_RECORD) NO cuentan para las 35 fotos ni los 3 videos (rentals.yaml 1.18.0).
  const photosCount = countChecklistPhotos(evidence);
  const videosCount = countChecklistVideos(evidence);
  // El checklist está completo solo cuando el servidor confirma las evidencias
  // y no hay items locales pendientes de sincronización (ADR-KAI-004).
  const syncInput: EvidenceSyncInput = {
    isOnline,
    syncing,
    serverLoaded: evidenceLoaded,
    photosCount,
    videosCount,
    pendingCount,
    serverSync: {
      loaded: serverSync.loaded,
      status: serverSync.data?.status,
      serverConfirmedAt: serverSync.data?.serverConfirmedAt ?? null,
    },
  };
  const syncState = deriveEvidenceSyncState(syncInput);
  const checklistComplete = syncState === "SYNCED";
  const timeBelowMinimum = draft.technicalMinutes < MIN_TECHNICAL_MINUTES || draft.documentaryMinutes < MIN_DOCUMENTARY_MINUTES;
  async function handleFilesSelected(
    type: RentalEvidenceType,
    files: File[],
    zoneOverride?: RentalEvidenceZone,
    source: EvidenceCaptureSource = "GALLERY",
  ) {
    const targetZone = zoneOverride ?? zone;
    if (!context || !id || files.length === 0) return;

    const category = type === "PHOTO" ? "RENTAL_EVIDENCE_PHOTO" : "RENTAL_EVIDENCE_VIDEO";
    const rule = getUploadRule(category);
    const allowedTypes = [...rule.mimeTypes];
    const minVideoSeconds = rule.minDurationSeconds ?? 300;
    const formatVideoDurationError = (measured: { error: string | null; durationSeconds?: number }): string | null => {
      if (measured.durationSeconds !== undefined && measured.durationSeconds < minVideoSeconds) {
        return formatVideoTooShortError(measured.durationSeconds, minVideoSeconds);
      }
      if (!measured.error) return null;
      const match = /^El video dur[aó]\s+(\d+):(\d+)/.exec(measured.error);
      if (match) {
        return formatVideoTooShortError(Number(match[1]) * 60 + Number(match[2]), minVideoSeconds);
      }
      return measured.error;
    };

    // H-N20 (10-dic-2026): validar tipo de archivo ANTES de evaluar el tope de cantidad.
    const firstInvalidTypeFile = files.find((f) => !allowedTypes.includes(f.type));
    const invalidTypeMsg = firstInvalidTypeFile
      ? (validateFileAgainstRule({ type: firstInvalidTypeFile.type, size: 0 }, category) ??
          (type === "PHOTO"
            ? "Formato no admitido; se permiten JPG, PNG o WebP."
            : "Formato no admitido; se permiten MP4 o WebM."))
      : "";
    const { validFiles, typeError } = partitionFilesByMimeType(files, allowedTypes, invalidTypeMsg);
    if (validFiles.length === 0) {
      setUploadNotice(null);
      setUploadError(typeError);
      return;
    }

    const currentCount = type === "PHOTO" ? photosCount : videosCount;
    const maxCount = type === "PHOTO" ? REQUIRED_PHOTOS : REQUIRED_VIDEOS;
    const { accepted, capNotice } = planCappedUpload({
      zone: targetZone,
      files: validFiles,
      currentChecklistCount: currentCount,
      max: maxCount,
    });
    setUploadNotice(capNotice);
    setUploadError(typeError);
    if (accepted.length === 0) return;

    if (!isOnline) {
      let queued = 0;
      for (const file of accepted) {
        const ruleError = validateFileAgainstRule(file, category);
        if (ruleError) {
          setUploadError(ruleError);
          continue;
        }
        let durationSeconds: number | undefined;
        if (type === "VIDEO") {
          setUploadingVideo(true);
          const measured = await measureChecklistVideoDuration(file);
          setUploadingVideo(false);
          const durationError = formatVideoDurationError(measured);
          if (durationError) {
            setUploadError(durationError);
            continue;
          }
          durationSeconds = measured.durationSeconds;
        }
        try {
          await addEvidenceToQueue({
            rentalId: id,
            returnId: null,
            type,
            zone: targetZone,
            mimeType: file.type,
            blob: file,
            ...(durationSeconds !== undefined ? { durationSeconds } : {}),
          });
          queued++;
        } catch {
          setUploadError("No pudimos guardar el archivo localmente. Intenta de nuevo.");
          break;
        }
      }
      if (queued > 0) await refreshCounts();
      return;
    }

    const setUploading = type === "PHOTO" ? setUploadingPhoto : setUploadingVideo;
    setUploading(true);
    setUploadProgress({ done: 0, total: accepted.length, type });
    let uploadedAny = false;
    let firstError: string | null = null;
    let finished = 0;
    const reportError = (message: string) => {
      if (firstError === null) firstError = message;
    };
    const describeUploadFailure = (err: unknown) =>
      isNetworkFailure(err)
        ? `No pudimos subir el archivo: ${NETWORK_ERROR_MESSAGE}`
        : describeRentalError(err, "No pudimos subir el archivo. Intenta de nuevo; si persiste, avisa a soporte.");

    // F5: un archivo fallido no cancela el lote; los demas siguen y el error se informa al final.
    const ctx = context;
    // Reunión 21-dic: hora y ubicación se resuelven una vez por tanda; cada foto se comprime (y se sella si es de cámara).
    const batchCtx = type === "PHOTO" ? await createCaptureBatchContext(source) : null;
    async function uploadOne(originalFile: File): Promise<void> {
      try {
        const prepared = batchCtx && originalFile.type.startsWith("image/") ? await prepareEvidencePhoto(originalFile, batchCtx) : null;
        const file = prepared?.file ?? originalFile;
        const capture = prepared?.capture;
        const ruleError = validateFileAgainstRule(file, category);
        if (ruleError) {
          reportError(ruleError);
          return;
        }
        let durationSeconds: number | undefined;
        if (type === "VIDEO") {
          const measured = await measureChecklistVideoDuration(file);
          const durationError = formatVideoDurationError(measured);
          if (durationError) {
            reportError(durationError);
            return;
          }
          durationSeconds = measured.durationSeconds;
        }
        const idToken = await getIdToken();
        const session = await requestEvidenceUploadSession(idToken, id, ctx.companyId, ctx.branchId, type, targetZone, file.type as never, file.size);
        await uploadEvidenceToGcs(session.uploadUrl, file);
        if (durationSeconds !== undefined) {
          await recordEvidence(idToken, id, ctx.companyId, ctx.branchId, type, targetZone, session.objectUrl, undefined, durationSeconds);
        } else {
          await recordEvidence(idToken, id, ctx.companyId, ctx.branchId, type, targetZone, session.objectUrl, undefined, undefined, capture);
        }
        uploadedAny = true;
      } catch (err) {
        reportError(describeUploadFailure(err));
      } finally {
        finished += 1;
        setUploadProgress({ done: finished, total: accepted.length, type });
      }
    }

    try {
      // Fotos: hasta CHECKLIST_UPLOAD_CONCURRENCY a la vez; videos de uno en uno (pesan mas).
      const concurrency = type === "PHOTO" ? CHECKLIST_UPLOAD_CONCURRENCY : 1;
      const queue = [...accepted];
      const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
        for (let file = queue.shift(); file; file = queue.shift()) {
          await uploadOne(file);
        }
      });
      await Promise.all(workers);
      if (firstError !== null) setUploadError(firstError);
    } finally {
      if (uploadedAny) {
        await queryClient.invalidateQueries({ queryKey: ["rental", id, "evidence"] });
      }
      setUploadProgress(null);
      setUploading(false);
    }
  }
  async function handleRncPhotoSelected(rncZone: RncPhotoZone, file: File) {
    setUploadingRncZone(rncZone);
    try {
      await handleFilesSelected("PHOTO", [file], rncZone, "CAMERA");
    } finally {
      setUploadingRncZone(null);
    }
  }
  // Cargar datos previos de formatos FIV, FCKE y RNC guardados (C2)
  useEffect(() => {
    if (!context || !id || !rental?.vehicleId || !isOnline) return;
    let cancelled = false;
    getIdToken()
      .then((token) =>
        listVehicleOperationalRecords(token, rental.vehicleId, {
          companyId: context.companyId,
          branchId: context.branchId,
        }),
      )
      .then((res) => {
        if (cancelled || !res?.items?.length) return;
        const rentalRecords = (res.items as unknown as OperationalRecordItem[]).filter((r) => r.processType === "RENTAL" && r.processId === id);
        if (!rentalRecords.length) return;
        const patch: Record<string, unknown> = {};
        for (const rec of rentalRecords) {
          if (rec.odometerKm !== null && rec.odometerKm !== undefined) {
            patch.odometerKm = rec.odometerKm;
            patch.rnc_kilometraje = rec.odometerKm;
          }
          if (rec.fuelLevelLines !== null && rec.fuelLevelLines !== undefined) {
            patch.rnc_nivel_combustible_lineas = rec.fuelLevelLines;
          }
          if (rec.data && typeof rec.data === "object") {
            Object.assign(patch, rec.data, restoreObservationDraft(rec.data));
            const dataObj = rec.data as Record<string, unknown>;
            if (typeof dataObj.technicalMinutes === "number") patch.technicalMinutes = dataObj.technicalMinutes;
            if (typeof dataObj.documentaryMinutes === "number") patch.documentaryMinutes = dataObj.documentaryMinutes;
            if (typeof dataObj.exceptionReason === "string") patch.exceptionReason = dataObj.exceptionReason;
          }
          if (rec.observations) {
            patch.notes = rec.observations;
          }
        }
        setDraft((prev) => {
          const next = { ...patch, ...prev };
          if (!prev.notes && patch.notes) next.notes = patch.notes as string;
          if (prev.technicalMinutes === 0 && typeof patch.technicalMinutes === "number" && patch.technicalMinutes > 0) {
            next.technicalMinutes = patch.technicalMinutes;
            setTechMinutesInput(String(patch.technicalMinutes));
          }
          if (prev.documentaryMinutes === 0 && typeof patch.documentaryMinutes === "number" && patch.documentaryMinutes > 0) {
            next.documentaryMinutes = patch.documentaryMinutes;
            setDocMinutesInput(String(patch.documentaryMinutes));
          }
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [id, context, rental?.vehicleId, isOnline, getIdToken]);
  /** Devuelve null si se guardó; si no, el motivo en lenguaje de negocio (permiso, sesión, conexión...). */
  async function persistChecklistFormats(): Promise<string | null> {
    if (!context || !id || !rental?.vehicleId) return null; // nada que persistir sin vehículo/contexto
    try {
      const idToken = await getIdToken();
      const vehicleId = rental.vehicleId;
      const companyId = context.companyId;
      const branchId = context.branchId;
      const fivData: Record<string, unknown> = {
        technicalMinutes: Number(draft.technicalMinutes || 0),
        documentaryMinutes: Number(draft.documentaryMinutes || 0),
        exceptionReason: draft.exceptionReason?.trim() || null,
      };
      for (const item of FIV_ITEMS) {
        // Decisión 28-oct #7: FIV completo; lo que se ve marcado "B" por defecto se guarda explícito.
        fivData[item.key] = draft[item.key] ?? "B";
      }
      const fckeData: Record<string, unknown> = {};
      for (const item of FCKE_ITEMS) {
        fckeData[item.key] = draft[item.key] ?? "B";
      }
      const fuelLines = typeof draft.rnc_nivel_combustible_lineas === "number" ? Number(draft.rnc_nivel_combustible_lineas) : undefined;
      const rawOdometer = draft.odometerKm ?? draft.rnc_kilometraje;
      const odometer = typeof rawOdometer === "number" ? Number(rawOdometer) : undefined;
      const performedBy = getFirebaseAuth().currentUser?.displayName ?? "operador";
      await Promise.all([
        recordVehicleOperationalFormat(
          idToken,
          vehicleId,
          {
            companyId,
            branchId,
            formatType: "FORMATO_02_FIV",
            processType: "RENTAL",
            processId: id,
            odometerKm: odometer,
            fuelLevelLines: fuelLines,
            data: { ...fivData, ...buildFivObservations(draft) },
            observations: draft.notes || undefined,
            performedBy,
          },
          `rental-${id}-fiv`,
        ),
        recordVehicleOperationalFormat(
          idToken,
          vehicleId,
          {
            companyId,
            branchId,
            formatType: "FORMATO_08_FCKE",
            processType: "RENTAL",
            processId: id,
            data: { ...fckeData, ...buildFckeObservations(draft) },
            observations: draft.notes || undefined,
            performedBy,
          },
          `rental-${id}-fcke`,
        ),
        recordVehicleOperationalFormat(
          idToken,
          vehicleId,
          {
            companyId,
            branchId,
            formatType: "FORMATO_06_RNC",
            processType: "RENTAL",
            processId: id,
            odometerKm: odometer,
            fuelLevelLines: fuelLines,
            data: {
              responsable: performedBy,
              unidad: {
                code: rental.vehiclePlate || rental.vehicleId,
                plate: rental.vehiclePlate || "",
                model: rental.vehicleModel || "",
              },
              fuelLevelLines: fuelLines,
              sugerencia: draft.rnc_sugerencia ?? null,
              firmaConfirmada: true,
            },
            observations: draft.notes || undefined,
            performedBy,
          },
          `rental-${id}-rnc`,
        ),
      ]);
      return null;
    } catch (error) {
      return describeFormatsSaveError(error);
    }
  }
  async function handleContinue() {
    if (malObservationsText) {
      setFormatsError(malObservationsText);
      return;
    }
    if (timeBelowMinimum && !draft.exceptionReason.trim()) {
      setShowExceptionModal(true);
      return;
    }
    setFormatsError(null);
    const saveError = await persistChecklistFormats();
    if (saveError) {
      setFormatsError(saveError);
      return;
    }
    navigate(`/alquileres/${id}/entrega-05`, { state: context ?? undefined });
  }
  if (state === "LOADING") return <p className={styles.statusText}>Cargando expediente…</p>;
  if (state === "RECOVERABLE_ERROR" || state === "NOT_FOUND" || !rental) {
    return <p className={styles.statusText}>No pudimos cargar el expediente. Intenta de nuevo.</p>;
  }
  if (stageBlocked) return <p className={styles.statusText}>Redirigiendo a la etapa actual…</p>;
  if (!context?.branchId) {
    return (
      <div className={styles.statusText} style={{ textAlign: "center", padding: "2rem" }}>
        <p>No se identificó la sede activa. Selecciona tu sede para continuar.</p>
        <button
          type="button"
          className={styles.retryButton}
          onClick={() => navigate("/seleccion-empresa-sede")}
          style={{ marginTop: "1rem" }}
        >
          Seleccionar sede
        </button>
      </div>
    );
  }
  // Bloqueo por SOAT o Revisión Técnica marcados en 'M' (A3)
  const legalDocsBlocked = draft.fiv_soat_vigente === "M" || draft.fiv_revision_tecnica_vigente === "M";
  // El botón Continuar se deshabilita si: el checklist no está completo,
  // o estamos offline, o hay sincronización en progreso, o hay items pendientes
  // (ADR-KAI-004: complete-delivery solo online), o documentación legal en 'M'.
  // Decisión 28-oct #7 (H-20): RNC (combustible y km) obligatorio para continuar; tiempos 30+15 o excepción con motivo.
  const rawKm = draft.odometerKm ?? draft.rnc_kilometraje;
  const fuelMaxLines = rental?.fuelMaxLines ?? null;
  const vehicleEditHref = rental?.vehicleId ? `/flota/${rental.vehicleId}` : undefined;
  const rncComplete =
    fuelMaxLines !== null &&
    typeof draft.rnc_nivel_combustible_lineas === "number" &&
    draft.rnc_nivel_combustible_lineas >= 0 &&
    draft.rnc_nivel_combustible_lineas <= fuelMaxLines &&
    typeof rawKm === "number";
  // Fotos obligatorias del RNC (nivel de combustible y odómetro): el API responde FUEL_AND_ODOMETER_PHOTOS_REQUIRED sin ellas.
  const missingRncPhotos = evidenceLoaded ? missingRncPhotoZones(evidence) : [];
  const rncPhotosMissingText = describeMissingRncPhotos(missingRncPhotos);
  // Regla preparada y desactivada: observación obligatoria cuando un ítem está en M (REQUIRE_OBSERVATION_ON_MAL).
  const malObservationsText = REQUIRE_OBSERVATION_ON_MAL ? describeMissingMalObservations(findMissingMalObservations(draft)) : null;
  const continueDisabled =
    !checklistComplete || !isOnline || syncing || pendingCount > 0 || legalDocsBlocked || !rncComplete || !!rncPhotosMissingText || !!malObservationsText;

  // A5: lista completa de TODOS los requisitos faltantes (sin cadena excluyente if/else if)
  // y sin emitir "Faltan evidencias obligatorias: ." cuando ya hay >=35 fotos y >=3 videos pero falta sincronizar.
  const missingReasons: string[] = [];
  if (legalDocsBlocked) {
    missingReasons.push("SOAT o Revisión Técnica marcada en mal estado (M): no se puede entregar el vehículo.");
  }
  if (!isOnline) {
    missingReasons.push("Se requiere conexión a internet para finalizar la entrega.");
  }
  if (syncing) {
    missingReasons.push("Sincronizando evidencias locales con el servidor…");
  }
  if (pendingCount > 0) {
    missingReasons.push(`Hay ${pendingCount} archivo(s) pendiente(s) de sincronizar.`);
  }
  if (syncState === "SYNC_CONFLICT") {
    missingReasons.push("Hay conflictos de sincronización pendientes de resolver.");
  }
  if (!rncComplete) {
    if (fuelMaxLines === null) {
      missingReasons.push(
        "Al vehículo le falta «Máximo de líneas del medidor de combustible» (complétalo en Flota → Editar vehículo).",
      );
    } else {
      missingReasons.push("Falta el registro RNC: indica el nivel de combustible (líneas) y el kilometraje.");
    }
  }
  if (rncPhotosMissingText) {
    missingReasons.push(rncPhotosMissingText);
  }
  if (malObservationsText) {
    missingReasons.push(malObservationsText);
  }
  const missingPhotos = Math.max(0, REQUIRED_PHOTOS - photosCount);
  const missingVideos = Math.max(0, REQUIRED_VIDEOS - videosCount);
  if (missingPhotos > 0 || missingVideos > 0) {
    const parts = [
      missingPhotos > 0 ? `${missingPhotos} foto(s)` : null,
      missingVideos > 0 ? `${missingVideos} video(s)` : null,
    ].filter(Boolean);
    missingReasons.push(`Faltan evidencias obligatorias: ${parts.join(" y ")}.`);
  } else if (!checklistComplete && isOnline && !syncing && pendingCount === 0 && syncState !== "SYNC_CONFLICT") {
    missingReasons.push("Falta confirmación de sincronización del servidor.");
  }
  if (continueDisabled && timeBelowMinimum && !draft.exceptionReason.trim()) {
    missingReasons.push(
      `Temporizador por debajo del mínimo (${MIN_TECHNICAL_MINUTES} min técnico / ${MIN_DOCUMENTARY_MINUTES} min documentario sin motivo de excepción).`,
    );
  }

  const disabledReason = missingReasons.length > 0 ? missingReasons.join(" · ") : null;

  return (
    <RentalWizardShell
      stage={4}
      title="Checklist y evidencias"
      cancelControl={
        <>
          <ReopenContractingControl rental={rental} context={context} getIdToken={getIdToken} />
          <CancelRentalControl rental={rental} context={context} getIdToken={getIdToken} />
        </>
      }
      onContinue={handleContinue}
      continueDisabled={continueDisabled}
      continueHint={continueDisabled ? disabledReason : null}
    >
      {!rncComplete && (
        <p className={styles.statusText} role="alert" data-testid="rnc-required-notice">
          {fuelMaxLines === null ? (
            <>
              A este vehículo le falta registrar «Máximo de líneas del medidor de combustible». Complétalo para poder
              registrar el RNC y continuar.
              {vehicleEditHref && (
                <>
                  {" "}
                  <Link
                    to={vehicleEditHref}
                    state={{ ...(context ?? {}), openEdit: true }}
                    data-testid="rnc-required-edit-link"
                  >
                    Ir a Flota → Editar vehículo (Máximo de líneas del medidor de combustible)
                  </Link>
                </>
              )}
            </>
          ) : (
            "Falta el registro RNC: indica el nivel de combustible (líneas) y el kilometraje para poder continuar."
          )}
        </p>
      )}
      {formatsError && (
        <p className={styles.statusText} role="alert" data-testid="formats-error">
          {formatsError}
        </p>
      )}
      {legalDocsBlocked && (
        <div className={`${styles.offlineBanner} ${styles.offlineBannerError}`} role="alert">
          <span>
            Bloqueo de entrega: SOAT o Revisión Técnica marcados en Mal Estado ('M'). No se puede continuar con la entrega del vehículo.
          </span>
        </div>
      )}
      {/* ── Banner de estado de conectividad ── */}
      {syncState === "OFFLINE" && (
        <div className={styles.offlineBanner} role="status" aria-live="polite">
          {/* Ícono wifi-off per prototipo PROTO-ALQ-09-CHECKLIST-SIN-CONEXION-MOVIL */}
          <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 3l18 18M9.88 9.88A3 3 0 1014.12 14.12M6.1 7.2A7 7 0 004 12a5 5 0 005 5h8a4.97 4.97 0 002.5-.68M19.83 15.13A5 5 0 0018 10h-1.26A8 8 0 009.17 4.67" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>
            Sin conexión — tu trabajo se guarda en este dispositivo y se sube cuando vuelvas a tener señal
            {pendingCount > 0 && (
              <span className={styles.offlinePendingBadge} style={{ marginLeft: "0.5rem" }}>
                {pendingCount} {pendingCount === 1 ? "archivo pendiente" : "archivos pendientes"}
              </span>
            )}
          </span>
        </div>
      )}
      {syncState === "SYNC_CONFLICT" && (
        <div className={styles.offlineBanner} role="alert">
          <span>Hay conflictos de sincronización. «Continuar» queda deshabilitado hasta que un supervisor los resuelva.</span>
        </div>
      )}
      {serverSync.data && context && (
        <SyncConflictPanel
          checklistType="ENTREGA"
          companyId={context.companyId}
          branchId={context.branchId}
          getIdToken={getIdToken}
          conflicts={serverSync.data.openConflicts}
          canResolve={canSyncAction(can, "ENTREGA", "RESOLVE")}
          onChanged={async () => {
            await serverSync.reload();
            await queryClient.invalidateQueries({ queryKey: ["rental", id, "evidence"] });
          }}
        />
      )}
      {isOnline && !serverSync.loaded && serverSync.error && (
        <p className={styles.evidenceError} role="alert">
          {serverSync.error} «Continuar» se habilita cuando el servidor confirme la sincronización.
        </p>
      )}
      {syncError && (
        <p className={styles.evidenceError} role="alert">
          {syncError}
        </p>
      )}
      {syncState === "SYNCING" && (
        <div className={styles.syncingBanner} role="status" aria-live="polite">
          {/* Spinner animado */}
          <svg className={styles.spinnerIcon} width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeOpacity="0.2" />
            <path d="M12 3a9 9 0 019 9" strokeLinecap="round" />
          </svg>
          <span>Sincronizando {pendingCount > 0 ? `${pendingCount} ${pendingCount === 1 ? "archivo" : "archivos"}` : "archivos"}…</span>
        </div>
      )}
      {syncState === "SYNCED" && (
        <div className={styles.syncedBanner} role="status" aria-live="polite">
          {/* Ícono check per prototipo PROTO-ALQ-09-CHECKLIST-CONFIRMADO-POR-SERVIDOR-MOVIL */}
          <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>
            Confirmado por servidor
            <span className={styles.syncedBadge} style={{ marginLeft: "0.5rem" }}>
              {photosCount} fotos · {videosCount} videos
            </span>
          </span>
        </div>
      )}
      {failedCount > 0 && (
        <p className={styles.evidenceError} role="alert">
          {failedCount} {failedCount === 1 ? "archivo no pudo sincronizarse" : "archivos no pudieron sincronizarse"}. Vuelve a tener conexión para reintentar.
        </p>
      )}
      <Stage4EvidenceSection
        zone={zone}
        onZoneChange={setZone}
        photosCount={photosCount}
        requiredPhotos={REQUIRED_PHOTOS}
        pendingCount={pendingCount}
        videosCount={videosCount}
        requiredVideos={REQUIRED_VIDEOS}
        uploadingPhoto={uploadingPhoto}
        uploadProgress={uploadProgress}
        uploadingVideo={uploadingVideo}
        onFilesSelected={(t, f, s) => handleFilesSelected(t, f, undefined, s)}
        uploadError={uploadError}
        uploadNotice={uploadNotice}
        evidence={evidence}
        context={context}
        id={id}
        isOnline={isOnline}
        openDeletions={openDeletions}
      />
      <Stage4RncPhotosSection evidence={evidence} uploadingZone={uploadingRncZone} onPhotoSelected={handleRncPhotoSelected} />
      <fieldset className={styles.fieldset}>
        <legend>Temporizador (mínimo 30 min técnico + 15 min documentario)</legend>
        <p className={styles.summaryLine} data-testid="timer-exception-help">
          Si el tiempo real queda por debajo del mínimo, puedes continuar registrando un motivo de excepción.
        </p>
        <label className={styles.fieldLabel}>
          Minutos técnicos
          <NumericInput
            min={0}
            className={styles.input}
            placeholder="0"
            value={techMinutesInput}
            onValueChange={(val) => {
              setTechMinutesInput(val);
              update({ technicalMinutes: val === "" ? 0 : Number(val) });
            }}
          />
        </label>
        <label className={styles.fieldLabel}>
          Minutos documentarios
          <NumericInput
            min={0}
            className={styles.input}
            placeholder="0"
            value={docMinutesInput}
            onValueChange={(val) => {
              setDocMinutesInput(val);
              update({ documentaryMinutes: val === "" ? 0 : Number(val) });
            }}
          />
        </label>
      </fieldset>
      <VehicleChecklistForm
        values={draft}
        onChange={(k, v) => update({ [k]: v })}
        showObservations
        fuelMaxLines={fuelMaxLines}
        vehicleEditHref={vehicleEditHref}
      />
      <label className={styles.fieldLabel}>
        Notas (FIV / FCKE)
        <textarea className={styles.textarea} rows={3} value={draft.notes} onChange={(e) => update({ notes: e.target.value })} />
      </label>
      <small data-testid="observation-hint" style={{ display: 'block', color: '#6b7280', fontSize: '12px', marginTop: '-0.25rem', marginBottom: '0.75rem' }}>(Llenar solo si ocurrió un incidente u observación; si todo está bien, dejar vacío.)</small>
      {fuelMaxLines === null && vehicleEditHref && (
        <p className={styles.statusText} data-testid="continue-fuel-max-edit-notice">
          Falta «Máximo de líneas del medidor de combustible» en el vehículo:{" "}
          <Link
            to={vehicleEditHref}
            state={{ ...(context ?? {}), openEdit: true }}
            data-testid="continue-fuel-max-edit-link"
          >
            Ir a Flota → Editar vehículo
          </Link>
        </p>
      )}
      <Stage4ExceptionModal
        open={showExceptionModal}
        exceptionReason={draft.exceptionReason}
        onReasonChange={(reason) => update({ exceptionReason: reason })}
        onClose={() => setShowExceptionModal(false)}
        onConfirm={async () => {
          setShowExceptionModal(false);
          setFormatsError(null);
          const saveError = await persistChecklistFormats();
          if (saveError) {
            setFormatsError(saveError);
            return;
          }
          navigate(`/alquileres/${id}/entrega-05`, { state: context ?? undefined });
        }}
      />
    </RentalWizardShell>
  );
}
