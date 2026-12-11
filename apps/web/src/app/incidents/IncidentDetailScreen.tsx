import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { AppHeader } from '../shared/AppHeader';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { getFirebaseAuth } from '../providers/firebase';
import { useIncidentDetail } from './useIncidentDetail';
import { useIncidentPermissions } from './incident-permissions';
import {
  INCIDENT_ACTION_LABELS,
  INCIDENT_TYPE_LABELS,
  MAX_TEXT_LENGTH,
  UNAUTHORIZED_DRIVER_NOTICE,
  describeDecisionOutcome,
  requiresManagementDecision,
  rentalLabel,
  shortUserId,
} from './incident-domain';
import { IncidentStatusBadge, SeverityBadge } from './IncidentBadges';
import { ReasonDialog } from './ReasonDialog';
import { LoadingState, Button } from '../../design-system';
import { ActorLabel } from '../shared/actors/ActorLabel';
import styles from './IncidentDetailScreen.module.css';
import { formatLimaDateTime } from '../shared/lima-time';

function formatDateTime(value: string): string {
  return formatLimaDateTime(value);
}

/**
 * INC-02 - Detalle de Incidencia / RIO. Fuente: UX/UI v3.1 §5.8 + incidents.yaml v0.1.0.
 * Historial append-only: ninguna entrada tiene boton de editar ni eliminar,
 * solo "Agregar". Foco inicial en "Agregar nueva acción". "Cerrar incidencia"
 * queda deshabilitado hasta tener resumen de resolucion. Estados READY / SAVING.
 * Timeline colapsable en movil.
 */
export function IncidentDetailScreen() {
  const {
    state,
    incident,
    rentalSummary,
    responsibleEmail,
    responsibleName,
    context,
    error,
    notice,
    addAction,
    close,
    referLegal,
  } = useIncidentDetail();
  const navigate = useNavigate();
  const { can: canBase } = useIncidentPermissions();
  const can = (action: Parameters<typeof canBase>[0]) => canBase(action, incident);
  const isMobile = useMediaQuery('(max-width: 640px)');

  const [actionText, setActionText] = useState('');
  const [summary, setSummary] = useState('');
  const [legalOpen, setLegalOpen] = useState(false);
  // DEC-ALQ-UNAUTH-DRIVER-003: resultado estructurado de la decision de Gerencia (UNAUTHORIZED_DRIVER).
  const [retainGuarantee, setRetainGuarantee] = useState(false);
  const [terminateContract, setTerminateContract] = useState(false);
  const [timelineExpanded, setTimelineExpanded] = useState<boolean | null>(null);
  const actionRef = useRef<HTMLTextAreaElement>(null);
  const focusedFor = useRef<string | null>(null);

  const saving = state === 'SAVING';
  const isOpen = incident?.status === 'ABIERTA';
  const timelineOpen = timelineExpanded ?? !isMobile;
  const currentUserId = getFirebaseAuth().currentUser?.uid;
  const managedDecision = incident ? requiresManagementDecision(incident.type) : false;
  const decisionOutcome = managedDecision ? { retainGuarantee, terminateContract } : undefined;

  // Foco inicial en "Agregar nueva acción" (una vez por incidencia cargada).
  // El formulario solo existe con el permiso ADD_ACTION (que puede llegar despues de la incidencia).
  const canAddAction = can('ADD_ACTION');
  useEffect(() => {
    if (incident && isOpen && focusedFor.current !== incident.id && actionRef.current) {
      focusedFor.current = incident.id;
      actionRef.current.focus();
    }
  }, [incident, isOpen, state, canAddAction]);

  function backToList() {
    navigate('/incidencias', { state: context ?? undefined });
  }

  async function submitAction(event: FormEvent) {
    event.preventDefault();
    const text = actionText.trim();
    if (!text || saving) return;
    if (await addAction(text)) {
      setActionText('');
      actionRef.current?.focus();
    }
  }

  async function submitClose() {
    const text = summary.trim();
    if (!text || saving) return;
    if (await close(text, decisionOutcome)) setSummary('');
  }

  async function confirmLegal(reason: string) {
    if (await referLegal(reason, decisionOutcome)) setLegalOpen(false);
  }

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Incidencia" />

      <div className={styles.content} aria-busy={saving}>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.backLink}
          onClick={backToList}
        >
          ← Volver a la bandeja
        </Button>

        {state === 'LOADING' && <LoadingState message="Cargando incidencia…" />}
        {state === 'NOT_FOUND' && (
          <p className={styles.statusText} role="alert">
            No encontramos esta incidencia en tu empresa y sede.
          </p>
        )}
        {state === 'RECOVERABLE_ERROR' && !incident && (
          <p className={styles.statusText} role="alert">
            No pudimos cargar la incidencia. Intenta de nuevo en unos segundos.
          </p>
        )}

        {incident && (
          <>
            <h1 className={styles.title}>
              Incidencia — {INCIDENT_TYPE_LABELS[incident.type]}
              <span className={styles.titleSub}> · {rentalSummary || rentalLabel(incident)}</span>
            </h1>

            <div aria-live="polite">
              {notice && (
                <p className={styles.notice} role="status">
                  {notice}
                </p>
              )}
            </div>
            {error && (
              <p className={styles.errorBanner} role="alert">
                {error}
              </p>
            )}

            <section aria-labelledby="inc-data-title" className={styles.card}>
              <h2 id="inc-data-title" className={styles.sectionTitle}>
                Datos de la incidencia
              </h2>
              <dl className={styles.dataGrid}>
                <div>
                  <dt>Severidad</dt>
                  <dd>
                    <SeverityBadge severity={incident.severity} />
                  </dd>
                </div>
                <div>
                  <dt>Estado</dt>
                  <dd>
                    <IncidentStatusBadge status={incident.status} />
                  </dd>
                </div>
                <div>
                  <dt>Expediente relacionado</dt>
                  <dd>
                    <div>{rentalSummary || rentalLabel(incident)}</div>
                    {incident.returnId && (
                      <div style={{ marginTop: '0.25rem' }}>
                        <Link
                          to={`/devoluciones/${incident.returnId}/cierre`}
                          state={context}
                          style={{ color: 'var(--color-primary, #1e40af)', textDecoration: 'underline' }}
                        >
                          Devolución {incident.returnId.slice(0, 8)}
                        </Link>
                      </div>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Responsable</dt>
                  <dd>
                    <ActorLabel
                      email={incident.responsibleUserEmail ?? responsibleEmail}
                      name={incident.responsibleUserName ?? responsibleName}
                      emptyLabel={shortUserId(incident.responsibleUserId, currentUserId)}
                    />
                  </dd>
                </div>
                <div>
                  <dt>Fecha de reporte</dt>
                  <dd>{formatDateTime(incident.reportedAt)}</dd>
                </div>
                <div className={styles.wide}>
                  <dt>Descripción de la observación</dt>
                  <dd>{incident.description}</dd>
                </div>
                {incident.suggestion && (
                  <div className={styles.wide}>
                    <dt>Sugerencia</dt>
                    <dd>{incident.suggestion}</dd>
                  </div>
                )}
                {incident.resolutionSummary && (
                  <div className={styles.wide}>
                    <dt>Resolución{incident.resolvedAt ? ` (${formatDateTime(incident.resolvedAt)})` : ''}</dt>
                    <dd>{incident.resolutionSummary}</dd>
                  </div>
                )}
              </dl>
            </section>

            <section aria-labelledby="inc-timeline-title" className={styles.card}>
              <div className={styles.timelineHeader}>
                <h2 id="inc-timeline-title" className={styles.sectionTitle}>
                  Acciones tomadas
                </h2>
                {isMobile && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={styles.toggleButton}
                    aria-expanded={timelineOpen}
                    aria-controls="inc-timeline"
                    onClick={() => setTimelineExpanded(!timelineOpen)}
                  >
                    {timelineOpen ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                    {timelineOpen ? 'Ocultar historial' : `Ver historial (${incident.actions.length})`}
                  </Button>
                )}
              </div>
              <ol id="inc-timeline" className={styles.timeline} hidden={!timelineOpen} aria-label="Historial de acciones">
                {incident.actions.map((entry) => {
                  // O-66: "Incidencia reportada" usa la misma hora que "Fecha de reporte" (reportedAt); el resto de acciones, su propio registro.
                  const entryTime = entry.kind === 'REPORTED' ? incident.reportedAt : entry.createdAt;
                  return (
                  <li key={entry.id} className={styles.entry}>
                    <p className={styles.entryMeta}>
                      <strong>{INCIDENT_ACTION_LABELS[entry.kind]}</strong>
                      {' · '}
                      <time dateTime={entryTime}>{formatDateTime(entryTime)}</time>
                      {' · '}
                      <ActorLabel
                        email={entry.authorEmail}
                        name={entry.authorName}
                        emptyLabel={shortUserId(entry.authorUserId, currentUserId)}
                      />
                    </p>
                    <p className={styles.entryText}>{entry.description}</p>
                  </li>
                  );
                })}
              </ol>

              {isOpen && can('ADD_ACTION') && (
                <form onSubmit={submitAction} className={styles.addForm} noValidate>
                  <label className={styles.fieldLabel} htmlFor="inc-new-action">
                    Agregar nueva acción
                  </label>
                  <textarea
                    id="inc-new-action"
                    ref={actionRef}
                    className={styles.input}
                    value={actionText}
                    maxLength={MAX_TEXT_LENGTH}
                    onChange={(e) => setActionText(e.target.value)}
                    disabled={saving}
                  />
                  <div className={styles.rowActions}>
                    <Button type="submit" variant="secondary" disabled={!actionText.trim() || saving}>
                      {saving ? 'Guardando…' : 'Agregar'}
                    </Button>
                  </div>
                </form>
              )}
            </section>

            {isOpen && requiresManagementDecision(incident.type) && (
              <p className={styles.hint} role="status" data-testid="unauthorized-driver-notice">
                {UNAUTHORIZED_DRIVER_NOTICE}
                {!(can('CLOSE') || can('REFER_LEGAL')) && ' Solo Gerencia puede resolver, cerrar o derivar esta incidencia.'}
              </p>
            )}

            {isOpen && (can('CLOSE') || can('REFER_LEGAL')) && (
              <section aria-labelledby="inc-close-title" className={styles.card}>
                <h2 id="inc-close-title" className={styles.sectionTitle}>
                  Resolución final
                </h2>
                {managedDecision && (
                  <fieldset className={styles.decisionFieldset} disabled={saving}>
                    <legend>Decisión de Gerencia</legend>
                    <label className={styles.checkboxRow}>
                      <input type="checkbox" checked={retainGuarantee} onChange={(e) => setRetainGuarantee(e.target.checked)} />
                      Retener la garantía del alquiler
                    </label>
                    <label className={styles.checkboxRow}>
                      <input type="checkbox" checked={terminateContract} onChange={(e) => setTerminateContract(e.target.checked)} />
                      Resolver el contrato
                    </label>
                    <p className={styles.hint} data-testid="decision-outcome-summary">
                      Se registrará: {describeDecisionOutcome({ retainGuarantee, terminateContract })}. Sin marcar ninguna, la
                      decisión queda sin consecuencias; el registro no ejecuta cobros ni acciones legales.
                    </p>
                  </fieldset>
                )}
                {can('CLOSE') && (
                  <>
                    <label className={styles.fieldLabel} htmlFor="inc-summary">
                      Resumen de resolución
                    </label>
                    <textarea
                      id="inc-summary"
                      className={styles.input}
                      value={summary}
                      maxLength={MAX_TEXT_LENGTH}
                      onChange={(e) => setSummary(e.target.value)}
                      disabled={saving}
                    />
                  </>
                )}
                <div className={styles.rowActions}>
                  {can('REFER_LEGAL') && (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={saving}
                      onClick={() => setLegalOpen(true)}
                    >
                      Derivar a vía legal
                    </Button>
                  )}
                  {can('CLOSE') && (
                    <Button
                      type="button"
                      variant="primary"
                      className={styles.closeButton}
                      disabled={!summary.trim() || saving}
                      loading={saving}
                      onClick={() => void submitClose()}
                    >
                      Cerrar incidencia
                    </Button>
                  )}
                </div>
                {can('CLOSE') && !summary.trim() && (
                  <p className={styles.hint}>Escribe el resumen de resolución para habilitar el cierre.</p>
                )}
              </section>
            )}

            {!isOpen && (
              <p className={styles.statusText}>
                Esta incidencia está {incident.status === 'CERRADA' ? 'cerrada' : 'derivada a vía legal'}: el historial es
                de solo lectura.
              </p>
            )}
          </>
        )}
      </div>

      {legalOpen && isOpen && (
        <ReasonDialog
          titleId="refer-legal-title"
          title="Derivar a vía legal"
          fieldLabel="Motivo de la derivación"
          confirmLabel="Confirmar derivación"
          busy={saving}
          error={error}
          onConfirm={(reason) => void confirmLegal(reason)}
          onCancel={() => setLegalOpen(false)}
        />
      )}
    </main>
  );
}
