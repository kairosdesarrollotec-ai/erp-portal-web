import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ActorStamp } from './ActorStamp';

describe('ActorStamp', () => {
  it('muestra el nombre y la hora de Lima', () => {
    render(<ActorStamp name="Ana Pérez" at="2026-11-30T19:55:00Z" />);
    expect(screen.getByText('Ana Pérez')).toBeInTheDocument();
    expect(screen.getByText('30/11/2026 14:55')).toBeInTheDocument();
  });

  it('muestra correo arriba y nombre debajo cuando llegan ambos', () => {
    render(
      <ActorStamp
        actor={{ id: 'u1', correo: 'ana@veloxrent.pe', nombre: 'Ana Pérez' }}
        at="2026-11-30T19:55:00Z"
      />,
    );
    expect(screen.getByTestId('actor-label-primary')).toHaveTextContent('ana@veloxrent.pe');
    expect(screen.getByTestId('actor-label-secondary')).toHaveTextContent('Ana Pérez');
    expect(screen.getByText('30/11/2026 14:55')).toBeInTheDocument();
  });

  it('H-N21: sin nombre muestra «—» (no «Sin registro») y conserva la hora', () => {
    render(<ActorStamp name={null} at="2026-11-30T19:55:00Z" />);
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText('Sin registro')).not.toBeInTheDocument();
    expect(screen.getByText('30/11/2026 14:55')).toBeInTheDocument();
  });
});
