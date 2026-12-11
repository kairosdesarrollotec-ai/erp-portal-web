import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ActorLabel } from './ActorLabel';
import { formatActorInline, isTechnicalActorId } from './actor-display';

describe('ActorLabel', () => {
  it('muestra solo el correo en una línea cuando la cuenta no tiene ficha vinculada', () => {
    render(<ActorLabel email="admin@veloxrent.pe" name={null} />);

    expect(screen.getByTestId('actor-label-primary')).toHaveTextContent('admin@veloxrent.pe');
    expect(screen.queryByTestId('actor-label-secondary')).not.toBeInTheDocument();
  });

  it('muestra el correo arriba y el nombre más tenue abajo cuando hay ficha vinculada con nombre distinto', () => {
    render(
      <ActorLabel
        actor={{ id: 'u-1', correo: 'ana.perez@veloxrent.pe', nombre: 'Ana Pérez' }}
      />,
    );

    expect(screen.getByTestId('actor-label-primary')).toHaveTextContent('ana.perez@veloxrent.pe');
    expect(screen.getByTestId('actor-label-secondary')).toHaveTextContent('Ana Pérez');
  });

  it('muestra solo el nombre cuando el API aún no envía correo', () => {
    render(<ActorLabel email={null} name="Carlos Soto" />);

    expect(screen.getByTestId('actor-label-primary')).toHaveTextContent('Carlos Soto');
    expect(screen.queryByTestId('actor-label-secondary')).not.toBeInTheDocument();
  });

  it('no duplica la segunda línea cuando el nombre es igual al correo', () => {
    render(<ActorLabel email="ops@veloxrent.pe" name="OPS@veloxrent.pe" />);

    expect(screen.getByTestId('actor-label-primary')).toHaveTextContent('ops@veloxrent.pe');
    expect(screen.queryByTestId('actor-label-secondary')).not.toBeInTheDocument();
  });

  it('rechaza UIDs técnicos y textos legados «Usuario xxxxxxxx» mostrando emptyLabel', () => {
    const technicalValues = [
      'aB3dEfGhIjKlMnOpQrStUvWxYz12',
      '11111111-2222-3333-4444-555555555555',
      'uid-abc12345',
      'firebase-uid-ab12cd34ef56gh78ij90',
      'Usuario a1b2c3d4',
    ];

    for (const value of technicalValues) {
      expect(isTechnicalActorId(value)).toBe(true);
      const { unmount } = render(<ActorLabel name={value} emptyLabel="Usuario no identificado" />);
      expect(screen.getByTestId('actor-label-empty')).toHaveTextContent('Usuario no identificado');
      expect(screen.queryByText(value)).not.toBeInTheDocument();
      unmount();
    }
  });
});

describe('formatActorInline', () => {
  it('formatea correo · nombre para opciones de filtro y tooltips', () => {
    expect(
      formatActorInline({ email: 'ana@veloxrent.pe', name: 'Ana Pérez' }),
    ).toBe('ana@veloxrent.pe · Ana Pérez');
    expect(
      formatActorInline({ actor: { id: 'u-1', correo: 'admin@veloxrent.pe', nombre: 'admin@veloxrent.pe' } }),
    ).toBe('admin@veloxrent.pe');
    expect(
      formatActorInline({ email: null, name: 'Luis Gómez' }),
    ).toBe('Luis Gómez');
    expect(
      formatActorInline({ name: 'Usuario 12ab34cd' }, 'Sin registro'),
    ).toBe('Sin registro');
  });
});
