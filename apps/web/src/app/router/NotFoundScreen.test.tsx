import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NotFoundScreen } from './NotFoundScreen';

describe('NotFoundScreen (O-57 / O-23)', () => {
  it('muestra el encabezado en español y el botón para volver al tablero', () => {
    render(
      <MemoryRouter>
        <NotFoundScreen />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeInTheDocument();
    expect(
      screen.getByText('La ruta a la que intentas acceder no existe, no está disponible o fue movida.'),
    ).toBeInTheDocument();

    const link = screen.getByRole('link', { name: 'Ir al tablero' });
    expect(link).toHaveAttribute('href', '/tablero');
  });
});
