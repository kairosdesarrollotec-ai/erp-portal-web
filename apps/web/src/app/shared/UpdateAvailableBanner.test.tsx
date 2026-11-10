import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const updateServiceWorker = vi.fn();
let needRefresh = false;

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [needRefresh, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker,
  }),
}));

import { UpdateAvailableBanner } from './UpdateAvailableBanner';

describe('UpdateAvailableBanner (O-60)', () => {
  beforeEach(() => {
    updateServiceWorker.mockReset();
    needRefresh = false;
  });

  it('no muestra nada si no hay versión nueva', () => {
    render(<UpdateAvailableBanner />);
    expect(screen.queryByText('Hay una versión nueva disponible')).not.toBeInTheDocument();
    expect(updateServiceWorker).not.toHaveBeenCalled();
  });

  it('muestra el aviso y no recarga sola', () => {
    needRefresh = true;
    render(<UpdateAvailableBanner />);
    expect(screen.getByText('Hay una versión nueva disponible')).toBeInTheDocument();
    expect(updateServiceWorker).not.toHaveBeenCalled();
  });

  it('al pulsar Actualizar activa el SW en espera y recarga', () => {
    needRefresh = true;
    render(<UpdateAvailableBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(updateServiceWorker).toHaveBeenCalledWith(true);
  });
});
