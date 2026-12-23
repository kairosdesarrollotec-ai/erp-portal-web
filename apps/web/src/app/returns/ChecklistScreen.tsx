import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ReturnFlowShell } from "./ReturnFlowShell";
import { returnFlowGuard } from "./ReturnGuards";
import { useReturnFlow } from "./useReturnFlow";
import { useReturnEvidence } from "./useReturnEvidence";
import { isResponsibilityDocumentComplete, loadReturnChecklist, saveReturnChecklist, type ReturnChecklistDraft, type ResponsibilityDocumentDraft } from "./return-session-draft";
import { countReturnChecklistPhotos, countReturnChecklistVideos, REQUIRED_PHOTOS, REQUIRED_VIDEOS, RETURN_ZONES } from "./return-evidence";
import { useReturnPermissions } from "./return-permissions";
import { getResponsibilityTemplate, type ResponsibilityTemplateResult } from "./returns-client";
import { addEvidenceToQueue } from "../../offline/queue/evidence-upload-queue";
import { useSyncManager } from "../../offline/synchronization/use-sync-manager";
import { measureChecklistVideoDuration, MIN_CHECKLIST_VIDEO_SECONDS } from "../shared/video-duration";
import { formatVideoTooShortError, getUploadRule, validateFileAgainstRule } from "../shared/upload-rules";
import { useOnlineStatus } from "../shared/useOnlineStatus";
import { useOpenEvidenceDeletions } from "../evidence/useOpenEvidenceDeletions";
import { deriveEvidenceSyncState, type EvidenceSyncInput } from "../shared/evidence-sync-state";
import { usePermissions } from "../shared/usePermissions";
import { saveFieldEdit } from "../../offline/queue/sync-draft-store";
import { SyncConflictPanel } from "../sync/SyncConflictPanel";
import { useChecklistSyncStatus } from "../sync/useChecklistSyncStatus";
import { canSyncAction } from "../sync/sync-permissions";
import { VehicleChecklistForm } from "../shared/VehicleChecklistForm";
import {
  REQUIRE_OBSERVATION_ON_MAL,
  describeMissingMalObservations,
  findMissingMalObservations,
} from "../shared/checklist-observations";
import { Stage4RncPhotosSection } from "../rentals/Stage4RncPhotosSection";
import { describeMissingRncPhotos, missingRncPhotoZones, type RncPhotoZone } from "../rentals/rnc-photos";
import { ChecklistEvidenceSection } from "./ChecklistEvidenceSection";
import { ChecklistResponsibilitySection } from "./ChecklistResponsibilitySection";
import { loadReturnOperationalFormats, persistReturnOperationalFormats } from "./return-checklist-formats";
import { partitionFilesByMimeType, planCappedUpload } from "../shared/checklist-upload-cap";
import styles from "./ReturnForms.module.css";

export function ChecklistScreen() {
  const { id, state, ret, context, getIdToken } = useReturnFlow();
  const navigate = useNavigate();
  const { can } = useReturnPermissions();
  const online = useOnlineStatus();
  const { can: canPermission } = usePermissions();
  const { evidence, loaded, uploading, error, upload, reload } = useReturnEvidence(id, context, getIdToken);
  const openDeletions = useOpenEvidenceDeletions(context, "RETURN", id);
  const [zone, setZone] = useState(RETURN_ZONES[0].value);
  const [draft, setDraft] = useState<ReturnChecklistDraft>(() => loadReturnChecklist(id));
  const [template, setTemplate] = useState<ResponsibilityTemplateResult | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [formatsError, setFormatsError] = useState<string | null>(null);
  const [uploadingRncZone, setUploadingRncZone] = useState<RncPhotoZone | null>(null);
  // Decisión 28-oct #1: lectura del RNC de la ENTREGA, para compararla con la de devolución.
  const [deliveryRnc, setDeliveryRnc] = useState<{ lines: number | null; km: number | null } | null>(null);
  const serverSync = useChecklistSyncStatus({
    checklistType: "RECEPCION",
    sourceId: id,
    companyId: context?.companyId,
    branchId: context?.branchId,
    getIdToken,
    enabled: !!context && online,
  });
  const {
    syncing: syncerSyncing,
    pendingCount: syncerPending,
    failedCount: syncerFailed,
    triggerSync,
    refreshCounts,
    syncError,
  } = useSyncManager({
    returnId: id,
    companyId: context?.companyId ?? "",
    branchId: context?.branchId ?? "",
    getIdToken,
    onSyncComplete: () => {
      void reload();
      void serverSync.reload();
    },
  });
  const triggeredOnMount = useRef(false);
  useEffect(() => {
    if (online && !triggeredOnMount.current) {
      triggeredOnMount.current = true;
      triggerSync();
    }
  }, [online, triggerSync]);
  useEffect(() => {
    if (!id || !context || !context.companyId || !context.branchId) return;
    const { companyId, branchId } = context;
    let cancelled = false;
    getIdToken()
      .then((token) => getResponsibilityTemplate(token, id, companyId, branchId))
      .then((tpl) => {
        if (!cancelled) setTemplate(tpl);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const apiMsg = err instanceof Error && err.message ? err.message : null;
          setTemplateError(apiMsg || "No se pudo cargar el documento de responsabilidad.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, context, getIdToken]);
  useEffect(() => {
    if (!context || !id || !ret?.vehicleId || !online) return;
    let cancelled = false;
    getIdToken()
      .then((token) => loadReturnOperationalFormats(token, id, ret, context))
      .then(({ deliveryRnc: loadedDeliveryRnc, draftPatch }) => {
        if (cancelled) return;
        if (loadedDeliveryRnc) setDeliveryRnc(loadedDeliveryRnc);
        setDraft((prev) => {
          const next = { ...draftPatch, ...prev };
          if (!prev.notes && draftPatch.notes) next.notes = draftPatch.notes as string;
          return next as ReturnChecklistDraft;
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [id, context, ret, online, getIdToken]);
  const guard = returnFlowGuard({ state, hasReturn: Boolean(ret) });
  if (guard || !ret) return guard;
  // W1 / BR-DEV-009: ALCOHOL_TEST, FUEL_LEVEL y ODOMETER son aparte y no cuentan dentro de las 35 fotos ni los 3 videos.
  const photosCount = countReturnChecklistPhotos(evidence);
  const videosCount = countReturnChecklistVideos(evidence);
  const syncInput: EvidenceSyncInput = {
    isOnline: online,
    syncing: syncerSyncing || uploading,
    serverLoaded: loaded,
    photosCount,
    videosCount,
    pendingCount: syncerPending,
    serverSync: {
      loaded: serverSync.loaded,
      status: serverSync.data?.status,
      serverConfirmedAt: serverSync.data?.serverConfirmedAt ?? null,
    },
  };
  const conflictState = deriveEvidenceSyncState({ ...syncInput, syncing: false }) === "SYNC_CONFLICT";
  const synced = !conflictState && deriveEvidenceSyncState({ ...syncInput, syncing: false, pendingCount: 0 }) === "SYNCED";
  const signedDoc = ret.responsibilityDocument;
  const doc = draft.responsibilityDocument;
  // H-D4 (10-dic-2026): si devuelve el titular es opcional (según responsabilidadRequerida del API); para tercero sigue siendo obligatorio.
  const responsibilityRequired =
    ret.responsabilidadRequerida ??
    (ret.customerPresent === false || ret.identityVerification?.matchesHolder === false);
  const effectiveResponsibilityRequired = responsibilityRequired || doc.signerIsHolder === false;
  const docComplete = !effectiveResponsibilityRequired || Boolean(signedDoc) || isResponsibilityDocumentComplete(doc);
  const wrongState = ret.status !== "INSPECCION" && ret.status !== "SIN_DANOS" && ret.status !== "CON_DANOS";
  const totalPending = syncerPending;
  const hasPending = totalPending > 0;
  const canCapture = can("UPLOAD_EVIDENCE") && !uploading && !wrongState;
  // H-06 (28-oct): el RNC (combustible y kilometraje) es obligatorio al devolver: se compara con el de la entrega.
  const fuelMaxLines = ret.fuelMaxLines ?? null;
  // Decisión 04-dic-2026: el RNC es la única lectura de combustible y odómetro; el rango lo fija el máximo de líneas del vehículo
  // y el kilometraje no puede ser menor al de la entrega (el API responde RETURN_ODOMETER_BELOW_DELIVERY).
  const deliveryOdometerKm = ret.deliveryOdometerKm ?? deliveryRnc?.km ?? null;
  const returnOdometer = draft.odometerKm ?? draft.rnc_kilometraje;
  const odometerBelowDelivery =
    deliveryOdometerKm !== null && typeof returnOdometer === "number" && returnOdometer < deliveryOdometerKm;
  const rncComplete =
    fuelMaxLines !== null &&
    typeof draft.rnc_nivel_combustible_lineas === "number" &&
    draft.rnc_nivel_combustible_lineas >= 0 &&
    draft.rnc_nivel_combustible_lineas <= fuelMaxLines &&
    typeof returnOdometer === "number" &&
    !odometerBelowDelivery;
  // W1: el API exige FUEL_AND_ODOMETER_PHOTOS_REQUIRED para registrar el RNC de devolución.
  const missingRncPhotos = loaded ? missingRncPhotoZones(evidence) : [];
  const rncPhotosMissingText = describeMissingRncPhotos(missingRncPhotos);
  // W5: observación obligatoria (mínimo 5 caracteres) al marcar algún ítem FIV/FCKE en «M».
  const malObservationsText = REQUIRE_OBSERVATION_ON_MAL
    ? describeMissingMalObservations(findMissingMalObservations(draft))
    : null;
  const continueDisabled =
    !online ||
    syncerSyncing ||
    hasPending ||
    !synced ||
    !docComplete ||
    !rncComplete ||
    Boolean(rncPhotosMissingText) ||
    Boolean(malObservationsText);
  // «Continuar» deshabilitado: el motivo ya lo muestran los avisos de la pantalla (sin conexión, sincronización,
  // RNC, documento); aquí solo se explican las fotos/videos faltantes y las observaciones sin completar.
  const continueHint =
    online && !syncerSyncing && !hasPending && synced && rncComplete
      ? (rncPhotosMissingText ?? malObservationsText)
      : null;
  function update(patch: Partial<ReturnChecklistDraft>) {
    if (id && !online) {
      for (const [key, value] of Object.entries(patch)) {
        if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
          void saveFieldEdit("RECEPCION", id, { key, value }).catch(() => undefined);
        }
      }
    }
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      saveReturnChecklist(id, next);
      return next;
    });
  }
  function updateDoc(patch: Partial<ResponsibilityDocumentDraft>) {
    update({ responsibilityDocument: { ...draft.responsibilityDocument, ...patch } });
  }
  async function enqueueFiles(type: "PHOTO" | "VIDEO", files: File[], targetZone = zone): Promise<void> {
    setQueueError(null);
    let added = 0;
    const category = type === "PHOTO" ? "RETURN_EVIDENCE_PHOTO" : "RETURN_EVIDENCE_VIDEO";
    for (const file of files) {
      const validationError = validateFileAgainstRule(file, category);
      if (validationError) {
        setQueueError(validationError);
        continue;
      }
      let durationSeconds: number | undefined;
      if (type === "VIDEO") {
        const measured = await measureChecklistVideoDuration(file);
        if (measured.error) {
          const minSeconds = getUploadRule("RETURN_EVIDENCE_VIDEO").minDurationSeconds ?? MIN_CHECKLIST_VIDEO_SECONDS;
          const match = measured.error.match(/(\d+):(\d{2})/);
          setQueueError(
            match
              ? formatVideoTooShortError(Number(match[1]) * 60 + Number(match[2]), minSeconds)
              : measured.error,
          );
          continue;
        }
        durationSeconds = measured.durationSeconds;
      }
      try {
        await addEvidenceToQueue({
          returnId: id,
          rentalId: null,
          type,
          zone: targetZone,
          mimeType: file.type,
          blob: file,
          ...(durationSeconds !== undefined ? { durationSeconds } : {}),
        });
        added++;
      } catch {
        setQueueError("No se pudo guardar el archivo en el dispositivo. Verifica el espacio disponible.");
        break;
      }
    }
    if (added > 0) await refreshCounts();
  }
  function onFiles(type: "PHOTO" | "VIDEO", event: ChangeEvent<HTMLInputElement>, source: "CAMERA" | "GALLERY" = "CAMERA") {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    // H-N20 (10-dic-2026): validar tipo de archivo ANTES de evaluar el tope de cantidad.
    const category = type === "PHOTO" ? "RETURN_EVIDENCE_PHOTO" : "RETURN_EVIDENCE_VIDEO";
    const rule = getUploadRule(category);
    const firstInvalid = files.find((f) => validateFileAgainstRule(f, category) !== null);
    const invalidTypeMsg =
      (firstInvalid ? validateFileAgainstRule(firstInvalid, category) : null) ??
      (type === "PHOTO"
        ? "Formato no admitido; se permiten JPG, PNG o WebP."
        : "Formato no admitido; se permiten MP4 o WebM.");
    const { validFiles, typeError } = partitionFilesByMimeType(files, [...rule.mimeTypes], invalidTypeMsg);
    if (validFiles.length === 0) {
      setUploadNotice(null);
      setQueueError(typeError);
      return;
    }
    setQueueError(typeError);
    const currentCount = type === "PHOTO" ? photosCount : videosCount;
    const maxCount = type === "PHOTO" ? REQUIRED_PHOTOS : REQUIRED_VIDEOS;
    const { accepted, capNotice } = planCappedUpload({
      zone,
      files: validFiles,
      currentChecklistCount: currentCount,
      max: maxCount,
    });
    setUploadNotice(capNotice);
    if (accepted.length === 0) return;
    if (!online) {
      void enqueueFiles(type, accepted);
      return;
    }
    void upload(type, zone, accepted, source);
  }
  async function handleRncPhotoSelected(rncZone: RncPhotoZone, file: File) {
    setFormatsError(null);
    if (!online) {
      await enqueueFiles("PHOTO", [file], rncZone);
      return;
    }
    setUploadingRncZone(rncZone);
    try {
      await upload("PHOTO", rncZone, [file], "CAMERA");
    } finally {
      setUploadingRncZone(null);
    }
  }
  const photoPct = Math.min(100, Math.round((photosCount / REQUIRED_PHOTOS) * 100));
  async function handleContinue() {
    setFormatsError(null);
    const missingPhotosMsg = describeMissingRncPhotos(missingRncPhotoZones(evidence));
    if (missingPhotosMsg) {
      setFormatsError(missingPhotosMsg);
      return;
    }
    const missingObsMsg = REQUIRE_OBSERVATION_ON_MAL
      ? describeMissingMalObservations(findMissingMalObservations(draft))
      : null;
    if (missingObsMsg) {
      setFormatsError(missingObsMsg);
      return;
    }
    if (context && id && ret?.vehicleId) {
      const saveError = await persistReturnOperationalFormats(getIdToken, id, ret, context, draft);
      if (saveError) {
        setFormatsError(saveError);
        return;
      }
    }
    navigate(`/devoluciones/${id}/resultado`, { state: context });
  }
  return (
    <ReturnFlowShell
      step={3}
      title="Checklist de recepción"
      onContinue={handleContinue}
      continueLabel="Continuar a Resultado"
      continueDisabled={continueDisabled}
      continueHint={continueHint}
      lateness={ret.lateness}
      latenessCharge={ret.latenessCharge}
    >
      <h1 className={styles.pageHeading}>Recepción — {ret.vehiclePlate ?? "Vehículo"}</h1>
      <p className={styles.pageSubtitle}>35 fotos, 3 videos, FIV y FCKE del vehículo devuelto.</p>
      {!online && (
        <p className={`${styles.banner} ${styles.banner_warning}`} role="status">
          Sin conexión — tu trabajo se guarda en este dispositivo
          {totalPending > 0 && ` ${totalPending} archivo${totalPending !== 1 ? "s" : ""} pendiente${totalPending !== 1 ? "s" : ""} de sincronizar.`}
        </p>
      )}
      {online && syncerSyncing && (
        <p className={`${styles.banner} ${styles.banner_info}`} role="status">
          Sincronizando {totalPending > 0 ? `${totalPending} archivo${totalPending !== 1 ? "s" : ""}` : "archivos"}…
        </p>
      )}
      {online && !syncerSyncing && uploading && (
        <p className={`${styles.banner} ${styles.banner_info}`} role="status">
          Sincronizando archivos con el servidor…
        </p>
      )}
      {conflictState && (
        <p className={`${styles.banner} ${styles.banner_error}`} role="alert">
          Hay conflictos de sincronización. «Continuar a Resultado» queda deshabilitado hasta que un supervisor los resuelva.
        </p>
      )}
      {serverSync.data && context && (
        <SyncConflictPanel
          checklistType="RECEPCION"
          companyId={context.companyId}
          branchId={context.branchId}
          getIdToken={getIdToken}
          conflicts={serverSync.data.openConflicts}
          canResolve={canSyncAction(canPermission, "RECEPCION", "RESOLVE")}
          onChanged={async () => {
            await serverSync.reload();
            await reload();
          }}
        />
      )}
      {online && !serverSync.loaded && serverSync.error && (
        <p className={`${styles.banner} ${styles.banner_warning}`} role="alert">
          {serverSync.error} «Continuar a Resultado» se habilita cuando el servidor confirme la sincronización.
        </p>
      )}
      {syncError && (
        <p className={`${styles.banner} ${styles.banner_warning}`} role="alert">
          {syncError}
        </p>
      )}
      {online && !syncerSyncing && !uploading && synced && !hasPending && (
        <p className={`${styles.banner} ${styles.banner_success}`} role="status">
          Confirmado por el servidor — recepción completa
        </p>
      )}
      {online && !syncerSyncing && !uploading && !synced && loaded && !hasPending && (REQUIRED_PHOTOS > photosCount || REQUIRED_VIDEOS > videosCount) && (
        <p className={`${styles.banner} ${styles.banner_info}`} role="status">
          Faltan {Math.max(0, REQUIRED_PHOTOS - photosCount)} fotos y {Math.max(0, REQUIRED_VIDEOS - videosCount)} videos para completar la recepción.
        </p>
      )}
      {online && !syncerSyncing && hasPending && !uploading && syncerFailed === 0 && (
        <p className={`${styles.banner} ${styles.banner_info}`} role="status">
          {totalPending} archivo{totalPending !== 1 ? "s" : ""} pendiente{totalPending !== 1 ? "s" : ""} de sincronizar.
        </p>
      )}
      {online && !syncerSyncing && syncerFailed > 0 && !uploading && (
        <div className={`${styles.banner} ${styles.banner_warning}`} role="alert">
          {syncerFailed} archivo{syncerFailed !== 1 ? "s" : ""} no pudo sincronizarse. Verifica tu conexión.{" "}
          <button type="button" className={styles.textLink} onClick={triggerSync}>
            Reintentar sincronización
          </button>
        </div>
      )}
      <ChecklistEvidenceSection
        zone={zone}
        onZoneChange={setZone}
        photosCount={photosCount}
        requiredPhotos={REQUIRED_PHOTOS}
        videosCount={videosCount}
        requiredVideos={REQUIRED_VIDEOS}
        totalPending={totalPending}
        photoPct={photoPct}
        canCapture={canCapture}
        uploading={uploading}
        onFiles={onFiles}
        error={error}
        queueError={queueError}
        uploadNotice={uploadNotice}
        evidence={evidence}
        context={context}
        id={id}
        online={online}
        openDeletions={openDeletions}
      />
      {deliveryRnc && (
        <p className={styles.summaryLine} data-testid="delivery-rnc-reading">
          Lectura de la entrega (RNC): {deliveryRnc.lines ?? "—"} líneas · {deliveryRnc.km ?? "—"} km. La multa de combustible se calcula con las líneas faltantes frente a este nivel.
        </p>
      )}
      {formatsError && (
        <p className={`${styles.banner} ${styles.banner_error}`} role="alert">
          {formatsError}
        </p>
      )}
      <Stage4RncPhotosSection
        evidence={evidence}
        uploadingZone={uploadingRncZone}
        onPhotoSelected={handleRncPhotoSelected}
        disabled={!canCapture}
      />
      {!rncComplete && (
        <p className={`${styles.banner} ${styles.banner_error}`} role="status" data-testid="rnc-required-banner">
          Registra el nivel de combustible y el kilometraje (RNC) en los campos de abajo para continuar.
        </p>
      )}
      <VehicleChecklistForm
        values={draft}
        onChange={(k, v) => update({ [k]: v, fivDone: true, fckeDone: true })}
        disabled={wrongState}
        showObservations
        fuelMaxLines={fuelMaxLines}
        minOdometerKm={deliveryOdometerKm}
      />
      <ChecklistResponsibilitySection
        signedDoc={signedDoc}
        holderName={ret.customerName}
        required={responsibilityRequired}
        doc={doc}
        docComplete={docComplete}
        updateDoc={updateDoc}
        template={template}
        templateError={templateError}
      />
      <label className={styles.fieldLabel}>
        Notas
        <textarea className={styles.textarea} rows={3} value={draft.notes} onChange={(e) => update({ notes: e.target.value })} />
      </label>
      <small data-testid="observation-hint" style={{ display: 'block', color: '#6b7280', fontSize: '12px', marginTop: '-0.25rem', marginBottom: '0.75rem' }}>(Llenar solo si ocurrió un incidente u observación; si todo está bien, dejar vacío.)</small>
    </ReturnFlowShell>
  );
}
