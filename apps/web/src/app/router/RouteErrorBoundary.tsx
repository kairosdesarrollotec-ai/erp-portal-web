import { useEffect } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router-dom';

function isDynamicImportError(error: unknown) {
  return error instanceof TypeError && /dynamically imported module|importing a module script/i.test(error.message);
}

function retryKeyFor(error: unknown) {
  return `kairos:chunk-reload-attempted:${error instanceof Error ? error.message : 'unknown'}`;
}

/**
 * Recovers once when a deployment replaces a lazily loaded Vite bundle while a
 * browser is still running the previous application shell.
 */
export function RouteErrorBoundary() {
  const error = useRouteError();
  const retryKey = retryKeyFor(error);
  const shouldReload = isDynamicImportError(error) && sessionStorage.getItem(retryKey) !== 'true';

  useEffect(() => {
    if (!shouldReload) return;

    sessionStorage.setItem(retryKey, 'true');
    window.location.reload();
  }, [retryKey, shouldReload]);

  if (shouldReload) {
    return <main aria-live="polite">Actualizando la aplicación…</main>;
  }

  const is404 = isRouteErrorResponse(error) && (error.status === 404 || error.statusText === 'Not Found');
  const title = is404 ? 'Página no encontrada' : 'No pudimos cargar la pantalla';
  const message = is404
    ? 'La página que buscas no existe o fue movida.'
    : isRouteErrorResponse(error)
      ? (error.statusText === 'Not Found' ? 'Página no encontrada' : error.statusText)
      : 'No se pudo abrir esta pantalla. Actualiza la página e inténtalo nuevamente.';

  return (
    <main role="alert" style={{ margin: '4rem auto', maxWidth: '40rem', padding: '0 1.5rem', textAlign: is404 ? 'center' : 'left' }}>
      <h1>{title}</h1>
      <p style={{ marginTop: '0.75rem', marginBottom: '1.5rem', color: '#64748b' }}>{message}</p>
      {is404 ? (
        <a
          href="/tablero"
          style={{
            display: 'inline-block',
            padding: '0.625rem 1.25rem',
            background: 'var(--color-primary, #0284c7)',
            color: '#fff',
            borderRadius: '0.375rem',
            textDecoration: 'none',
            fontWeight: 600,
          }}
        >
          Ir al tablero
        </a>
      ) : (
        <button type="button" onClick={() => window.location.reload()}>Actualizar aplicación</button>
      )}
    </main>
  );
}
