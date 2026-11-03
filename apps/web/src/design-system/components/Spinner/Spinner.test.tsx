import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Spinner } from './Spinner';
import { LoadingState } from './LoadingState';

describe('Design System: Spinner & LoadingState', () => {
  it('Spinner renderiza con role="status" y texto accesible oculto', () => {
    render(<Spinner label="Verificando sesión..." />);
    const status = screen.getByRole('status');
    expect(status).toBeInTheDocument();
    expect(status).toHaveTextContent('Verificando sesión...');
  });

  it('LoadingState renderiza spinner y mensaje visible con aria-live', () => {
    render(<LoadingState message="Cargando catálogo vehicular..." />);
    const status = screen.getByRole('status');
    expect(status).toBeInTheDocument();
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('Cargando catálogo vehicular...')).toBeInTheDocument();
  });

  it('permite variantes y tamaños personalizados', () => {
    const { container } = render(
      <Spinner size="lg" variant="accent" className="custom-class" />,
    );
    const element = container.querySelector('span[role="status"]');
    expect(element).toHaveClass('custom-class');
  });
});
