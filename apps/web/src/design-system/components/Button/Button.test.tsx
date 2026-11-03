import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button } from './Button';
import styles from './Button.module.css';

describe('Design System: Button', () => {
  it('renderiza con texto hijo correctamente', () => {
    render(<Button>Guardar Cambios</Button>);
    const btn = screen.getByRole('button', { name: /guardar cambios/i });
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveClass(styles.primary);
    expect(btn).toHaveClass(styles.md);
  });

  it('renderiza en estado loading deshabilitado y con aria-busy', () => {
    render(<Button loading>Procesando</Button>);
    const btn = screen.getByRole('button', { name: /procesando/i });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    // Lucide Loader rendered with aria-hidden
    const spinner = btn.querySelector('svg[aria-hidden="true"]');
    expect(spinner).toBeInTheDocument();
    expect(spinner).toHaveClass(styles.spinner);
  });

  it('soporta variantes acento, secundaria, destructiva, outline y ghost', () => {
    const { rerender } = render(<Button variant="accent">Acento</Button>);
    expect(screen.getByRole('button')).toHaveClass(styles.accent);

    rerender(<Button variant="secondary">Secundario</Button>);
    expect(screen.getByRole('button')).toHaveClass(styles.secondary);

    rerender(<Button variant="destructive">Destructivo</Button>);
    expect(screen.getByRole('button')).toHaveClass(styles.destructive);

    rerender(<Button variant="outline">Outline</Button>);
    expect(screen.getByRole('button')).toHaveClass(styles.outline);

    rerender(<Button variant="ghost">Ghost</Button>);
    expect(screen.getByRole('button')).toHaveClass(styles.ghost);
  });

  it('soporta tamaño sm para layouts compactos', () => {
    render(<Button size="sm">Compacto</Button>);
    expect(screen.getByRole('button')).toHaveClass(styles.sm);
  });
});
