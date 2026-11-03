import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBadge } from './StatusBadge';
import styles from './StatusBadge.module.css';

describe('Design System: StatusBadge', () => {
  it('renderiza con etiqueta y rol status', () => {
    render(<StatusBadge status="available" label="Disponible" />);
    const badge = screen.getByRole('status');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent('Disponible');
    expect(badge).toHaveClass(styles.available);
  });

  it('soporta estados semanticos genericos', () => {
    const { rerender } = render(<StatusBadge status="success" label="Completado" />);
    expect(screen.getByRole('status')).toHaveClass(styles.success);

    rerender(<StatusBadge status="info" label="En Proceso" />);
    expect(screen.getByRole('status')).toHaveClass(styles.info);

    rerender(<StatusBadge status="warning" label="Pendiente" />);
    expect(screen.getByRole('status')).toHaveClass(styles.warning);

    rerender(<StatusBadge status="error" label="Rechazado" />);
    expect(screen.getByRole('status')).toHaveClass(styles.error);

    rerender(<StatusBadge status="neutral" label="Borrador" />);
    expect(screen.getByRole('status')).toHaveClass(styles.neutral);
  });
});
