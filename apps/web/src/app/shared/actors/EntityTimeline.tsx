import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../../design-system';
import { getFirebaseAuth } from '../../providers/firebase';
import { formatLimaDateTime } from '../lima-time';
import { ActorLabel } from './ActorLabel';
import { getEntityTimeline, TimelineApiError, type AuditEntityType, type EntityTimeline as Timeline } from './audit-timeline-client';
import { useCanViewActors } from './useCanViewActors';
import styles from './EntityTimeline.module.css';

interface Props {
  entityType: AuditEntityType;
  entityId: string;
  companyId: string;
  branchId: string;
  /** Cuando cambia (p. ej. `version` de la entidad tras editar o registrar un pago/documento), refresca la línea de tiempo. */
  refreshKey?: string | number;
}

function formatDuration(minutes: number | null): string | null {
  if (minutes == null) return null;
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/**
 * Línea de tiempo de una consulta, reserva, alquiler o devolución: quién hizo cada acción y a qué hora (Lima), con la
 * duración total. Solo se ofrece con AUDIT.VIEW_ACTORS; los datos se piden al abrirla.
 */
export function EntityTimeline({ entityType, entityId, companyId, branchId, refreshKey }: Props) {
  const canView = useCanViewActors();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const prevRefreshKey = useRef(refreshKey);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible');
      const idToken = await user.getIdToken();
      setTimeline(await getEntityTimeline(idToken, entityType, entityId, companyId, branchId));
    } catch (err) {
      setError(
        err instanceof TimelineApiError && err.status === 403
          ? 'No tienes permiso para ver la línea de tiempo.'
          : 'No pudimos cargar la línea de tiempo. Intenta de nuevo.',
      );
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId, companyId, branchId]);

  useEffect(() => {
    if (prevRefreshKey.current === refreshKey) return;
    prevRefreshKey.current = refreshKey;
    if (open) {
      void load();
    } else {
      setTimeline(null);
    }
  }, [refreshKey, open, load]);

  if (!canView) return null;

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !timeline && !loading) void load();
  }

  const duration = timeline ? formatDuration(timeline.durationMinutes) : null;

  return (
    <section className={styles.section} data-testid="entity-timeline">
      <Button type="button" variant="secondary" size="sm" onClick={toggle} aria-expanded={open}>
        {open ? 'Ocultar línea de tiempo' : 'Ver línea de tiempo'}
      </Button>
      {open && (
        <div className={styles.body}>
          {loading && <p role="status">Cargando línea de tiempo…</p>}
          {error && (
            <p role="alert" className={styles.error}>
              {error}{' '}
              <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
                Reintentar
              </Button>
            </p>
          )}
          {timeline && timeline.items.length === 0 && <p>Aún no hay acciones registradas.</p>}
          {timeline && timeline.items.length > 0 && (
            <>
              {duration && (
                <p className={styles.summary} data-testid="timeline-duration">
                  Duración total: {duration}
                </p>
              )}
              <ol className={styles.list}>
                {timeline.items.map((item) => (
                  <li key={item.id} className={styles.item}>
                    <span className={styles.time}>{formatLimaDateTime(item.occurredAt)}</span>
                    <span className={styles.action}>{item.action}</span>
                    <span className={styles.actor}>
                      <ActorLabel email={item.actorEmail} name={item.actorName} strong emptyLabel="Sin registro" />
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      )}
    </section>
  );
}
