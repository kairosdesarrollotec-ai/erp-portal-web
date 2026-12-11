import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Lock, WifiOff } from 'lucide-react';
import styles from './GuardScreens.module.css';

/**
 * Pantallas compartidas por los guards de ruta (RequireAuthenticatedUser,
 * RequireCompletedActivation). No tienen prototipo propio: son estados
 * intermedios/tecnicos (verificando sesion, backend no disponible) que no
 * deberian ser visibles en el uso normal, pero deben existir para no dejar
 * a un usuario viendo una pantalla en blanco o, peor, colada hacia una
 * ruta protegida mientras la verificacion esta pendiente o fallo.
 */
/** F4: tras este tiempo sin respuesta se ofrece reintentar en vez de dejar el spinner indefinido. */
export const GUARD_LOADING_TIMEOUT_MS = 15_000;

export function GuardLoadingScreen() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), GUARD_LOADING_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <main className={styles.wrapper}>
      <div className={styles.card}>
        <p className={styles.brand}>Kairos Corporation</p>
        <div className={styles.notice} role="status" aria-live="polite">
          <Loader2 className={styles.noticeIcon} size={32} aria-hidden="true" />
          <p className={styles.noticeSubtitle}>Verificando tu sesión…</p>
          {slow && (
            <>
              <p className={styles.noticeSubtitle} data-testid="guard-loading-slow">
                Está tardando más de lo normal. Puedes volver a intentarlo.
              </p>
              <button type="button" className={styles.noticeAction} onClick={() => window.location.reload()}>
                Reintentar
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

export function GuardBlockingScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <main className={styles.wrapper}>
      <div className={styles.card}>
        <p className={styles.brand}>Kairos Corporation</p>
        <div className={styles.notice} role="alert">
          <WifiOff className={styles.noticeIcon} size={40} aria-hidden="true" />
          <h1 className={styles.noticeTitle}>No pudimos verificar tu cuenta</h1>
          <p className={styles.noticeSubtitle}>
            Intenta de nuevo en unos minutos. Si el problema continúa, contacta a tu
            administrador.
          </p>
          <button type="button" className={styles.noticeAction} onClick={onRetry}>
            Reintentar
          </button>
        </div>
      </div>
    </main>
  );
}

/**
 * V-27 · SDD-KAIROS-TRANSVERSAL §17.1: sin conexión solo funcionan los checklists de entrega y de recepción de devolución
 * (y Sincronización). Cualquier otra sección exige conexión.
 */
export function OfflineRestrictedScreen() {
  return (
    <main className={styles.wrapper}>
      <div className={styles.card}>
        <p className={styles.brand}>Kairos Corporation</p>
        <div className={styles.notice} role="alert">
          <WifiOff className={styles.noticeIcon} size={40} aria-hidden="true" />
          <h1 className={styles.noticeTitle}>Esta sección requiere conexión</h1>
          <p className={styles.noticeSubtitle}>
            Sin conexión solo puedes seguir capturando el checklist de entrega o de recepción de devolución. Lo que ya
            capturaste se guarda en este dispositivo y se envía cuando vuelva la señal.
          </p>
        </div>
      </div>
    </main>
  );
}

/**
 * TR-10 variante FORBIDDEN (PANTALLAS-V2-B-TRANSVERSAL): el motivo se explica en términos generales, sin revelar qué
 * información específica no se puede ver. Acción primaria: «Volver al inicio».
 */
export function AccessDeniedScreen() {
  return (
    <main className={styles.wrapper}>
      <div className={styles.card}>
        <p className={styles.brand}>Kairos Corporation</p>
        <div className={styles.notice} role="alert">
          <Lock className={styles.noticeIcon} size={40} aria-hidden="true" />
          <h1 className={styles.noticeTitle}>No tienes acceso a esta sección</h1>
          <p className={styles.noticeSubtitle}>Si crees que esto es un error, contacta a tu administrador.</p>
          <Link to="/tablero" className={styles.noticeAction}>
            Volver al inicio
          </Link>
        </div>
      </div>
    </main>
  );
}
