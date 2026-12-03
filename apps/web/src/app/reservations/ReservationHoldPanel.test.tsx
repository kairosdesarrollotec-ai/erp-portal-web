import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ReservationHoldPanel, HoldCountdownBadge } from './ReservationHoldPanel';
import type { ReservationSummary } from './reservations-client-types';

const NOW = new Date('2026-12-02T15:00:00Z');
const iso = (minutes: number) => new Date(NOW.getTime() + minutes * 60000).toISOString();

function reservation(over: Partial<ReservationSummary> = {}): ReservationSummary {
  return { id: 'r1', status: 'DRAFT', channelMode: 'PRESENCIAL', version: 1, createdAt: NOW.toISOString(), holdChannel: 'PRESENCIAL', holdExpiresAt: iso(30), ...over } as ReservationSummary;
}

describe('ReservationHoldPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  it('muestra 30:00 y cuenta hacia atrás con color según urgencia', () => {
    render(<ReservationHoldPanel reservation={reservation()} canExtend busy={false} onExtend={vi.fn()} onRetry={vi.fn()} />);
    expect(screen.getByTestId('hold-badge')).toHaveTextContent('30:00 min');
    expect(screen.getByTestId('hold-badge')).toHaveAttribute('data-level', 'GREEN');
    act(() => { vi.advanceTimersByTime(21 * 60000); });
    expect(screen.getByTestId('hold-badge')).toHaveAttribute('data-level', 'AMBER');
    act(() => { vi.advanceTimersByTime(6 * 60000); });
    expect(screen.getByTestId('hold-badge')).toHaveAttribute('data-level', 'RED');
    act(() => { vi.advanceTimersByTime(3 * 60000); });
    expect(screen.getByTestId('hold-badge')).toHaveTextContent('Vencido');
  });

  it('al vencer avisa y deja reintentar sin perder lo capturado', () => {
    const onRetry = vi.fn();
    render(<ReservationHoldPanel reservation={reservation({ holdExpiresAt: iso(-1) })} canExtend busy={false} onExtend={vi.fn()} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/venció/);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar tomando el vehículo' }));
    expect(onRetry).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Ampliar tiempo' })).not.toBeInTheDocument();
  });

  it('amplía pidiendo motivo (≥ 5 caracteres) y solo con permiso de Front Office', () => {
    const onExtend = vi.fn().mockResolvedValue({ holdExpiresAt: iso(45) });
    const { rerender } = render(<ReservationHoldPanel reservation={reservation()} canExtend busy={false} onExtend={onExtend} onRetry={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar tiempo' }));
    const confirm = screen.getByRole('button', { name: 'Confirmar ampliación' });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Motivo de la ampliación/), { target: { value: 'Cliente en camino' } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(onExtend).toHaveBeenCalledWith('Cliente en camino');
    rerender(<ReservationHoldPanel reservation={reservation()} canExtend={false} busy={false} onExtend={onExtend} onRetry={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Ampliar tiempo' })).not.toBeInTheDocument();
  });

  it('con el tope de 60 min deshabilita ampliar y lo explica; el remoto no se amplía', () => {
    const { rerender } = render(<ReservationHoldPanel reservation={reservation({ holdExpiresAt: iso(10), createdAt: new Date(NOW.getTime() - 50 * 60000).toISOString() })} canExtend busy={false} onExtend={vi.fn()} onRetry={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Ampliar tiempo' })).toBeDisabled();
    expect(screen.getByText('Tope de 60 min alcanzado')).toBeInTheDocument();
    rerender(<ReservationHoldPanel reservation={reservation({ holdChannel: 'REMOTO', holdExpiresAt: iso(120) })} canExtend busy={false} onExtend={vi.fn()} onRetry={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Ampliar tiempo' })).not.toBeInTheDocument();
    expect(screen.getByTestId('hold-badge')).toHaveTextContent('2:00:00 min');
  });

  it('no muestra nada si la reserva no es borrador o no tiene bloqueo; la etiqueta de bandeja sí', () => {
    const { container, rerender } = render(<ReservationHoldPanel reservation={reservation({ status: 'CONFIRMED' })} canExtend busy={false} onExtend={vi.fn()} onRetry={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ReservationHoldPanel reservation={reservation({ holdExpiresAt: null })} canExtend busy={false} onExtend={vi.fn()} onRetry={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<HoldCountdownBadge reservation={reservation()} />);
    expect(screen.getByTestId('hold-badge')).toHaveTextContent('Reservado 30:00');
  });
});
