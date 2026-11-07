import { Link } from 'react-router-dom';
import { Button } from '../../design-system';

export function NotFoundScreen() {
  return (
    <main
      role="alert"
      style={{
        margin: '5rem auto',
        maxWidth: '36rem',
        padding: '0 1.5rem',
        textAlign: 'center',
      }}
    >
      <h1 style={{ fontSize: '2rem', fontWeight: 700, marginBottom: '0.75rem', color: 'var(--color-text-primary, #0f172a)' }}>
        Página no encontrada
      </h1>
      <p style={{ color: 'var(--color-text-secondary, #64748b)', marginBottom: '1.75rem', fontSize: '1rem', lineHeight: 1.5 }}>
        La ruta a la que intentas acceder no existe, no está disponible o fue movida.
      </p>
      <Link to="/tablero" style={{ textDecoration: 'none' }}>
        <Button variant="primary">Ir al tablero</Button>
      </Link>
    </main>
  );
}
