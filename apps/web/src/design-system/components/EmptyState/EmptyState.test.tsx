import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('renderiza el título y la descripción correctamente', () => {
    render(
      <EmptyState
        title="No hay clientes registrados"
        description="Registra tu primer cliente para emitir reservas."
      />,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'No hay clientes registrados' })).toBeInTheDocument();
    expect(screen.getByText('Registra tu primer cliente para emitir reservas.')).toBeInTheDocument();
  });

  it('renderiza las acciones cuando se proporcionan', () => {
    render(
      <EmptyState
        title="Sin incidencias"
        action={<button type="button">Registrar incidencia</button>}
      />,
    );

    expect(screen.getByRole('button', { name: 'Registrar incidencia' })).toBeInTheDocument();
  });

  it('renderiza el contenedor de icono si se proporciona', () => {
    render(
      <EmptyState
        icon={<span data-testid="custom-icon">Icono</span>}
        title="Sin resultados"
      />,
    );

    expect(screen.getByTestId('custom-icon')).toBeInTheDocument();
  });
});
