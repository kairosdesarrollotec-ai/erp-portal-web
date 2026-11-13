import { useRegisterSW } from 'virtual:pwa-register/react';
import styles from './UpdateAvailableBanner.module.css';

/**
 * O-60: aviso de nueva versión de la web. El service worker nuevo queda "en espera" y NO se
 * activa ni se recarga la página automáticamente (podría interrumpir un formulario o una subida
 * de evidencia). Solo al pulsar "Actualizar" se activa el SW en espera y se recarga.
 */
export function UpdateAvailableBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div className={styles.banner} role="status">
      <span>Hay una versión nueva disponible</span>
      <button type="button" className={styles.button} onClick={() => void updateServiceWorker(true)}>
        Actualizar
      </button>
    </div>
  );
}
