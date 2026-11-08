import { useNavigate } from 'react-router-dom';
import { Button } from '../../design-system';
import { AppHeader } from './AppHeader';
import styles from './NotFoundScreen.module.css';

export function NotFoundScreen() {
  const navigate = useNavigate();

  return (
    <>
      <AppHeader pageTitle="Página no encontrada" />
      <main className={styles.wrapper}>
        <div className={styles.card}>
          <p className={styles.errorCode}>404</p>
          <h1 className={styles.title}>Página no encontrada</h1>
          <p className={styles.description}>
            La dirección a la que intentas acceder no existe, ha sido movida o no tienes permisos para verla.
          </p>
          <Button type="button" variant="primary" onClick={() => navigate('/tablero')}>
            Volver al inicio
          </Button>
        </div>
      </main>
    </>
  );
}
