import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ReopenContractingControl } from './ReopenContractingControl';
import { RentalCommandError } from './rentals-client';

const reopenMock = vi.fn();
const canMock = vi.fn();

vi.mock('./rentals-reopen-client', async () => {
  const actual = await vi.importActual<typeof import('./rentals-reopen-client')>('./rentals-reopen-client');
  return { ...actual, reopenContracting: (...a: unknown[]) => reopenMock(...a) };
});
vi.mock('../shared/usePermissions', () => ({ usePermissions: () => ({ can: canMock }) }));

const ctx = { companyId: 'c1', branchId: 'b1' };
type R = React.ComponentProps<typeof ReopenContractingControl>['rental'];
const rental = { id: 'r1', status: 'PENDING_DELIVERY', version: 7 } as R;

function renderControl(r = rental) {
  return render(
    <MemoryRouter initialEntries={['/alquileres/r1/entrega-04']}>
      <Routes>
        <Route
          path="/alquileres/r1/entrega-04"
          element={<ReopenContractingControl rental={r} context={ctx} getIdToken={async () => 'tok'} />}
        />
        <Route path="/alquileres/:id/entrega-03" element={<div>etapa 3</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ReopenContractingControl (T9)', () => {
  beforeEach(() => {
    reopenMock.mockReset();
    canMock.mockReset();
    canMock.mockReturnValue(true);
  });

  it('solo se muestra a Gerencia (APPROVE_NOTARY_EXCEPTION) y con el contrato formalizado', () => {
    canMock.mockReturnValue(false);
    const { unmount } = renderControl();
    expect(screen.queryByTestId('reopen-contracting-btn')).not.toBeInTheDocument();
    unmount();
    canMock.mockReturnValue(true);
    const second = renderControl({ ...rental, status: 'CONTRACTING' } as R);
    expect(screen.queryByTestId('reopen-contracting-btn')).not.toBeInTheDocument();
    second.unmount();
    renderControl({ ...rental, status: 'ACTIVE' } as R);
    expect(screen.queryByTestId('reopen-contracting-btn')).not.toBeInTheDocument();
    expect(canMock).toHaveBeenCalledWith('RENTAL', 'APPROVE_NOTARY_EXCEPTION');
  });

  it('exige motivo de 5 caracteres, envia el comando con la version y vuelve a la etapa 3', async () => {
    reopenMock.mockResolvedValue({ ...rental, status: 'CONTRACTING' });
    renderControl();
    fireEvent.click(screen.getByTestId('reopen-contracting-btn'));
    const confirm = screen.getByTestId('reopen-confirm');
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByTestId('reopen-reason'), { target: { value: 'abc' } });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByTestId('reopen-reason'), { target: { value: 'Cambio de conductor' } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.getByText('etapa 3')).toBeInTheDocument());
    expect(reopenMock).toHaveBeenCalledWith('tok', 'r1', 'c1', 'b1', 7, 'Cambio de conductor');
  });

  it('muestra el mensaje del negocio si el alquiler ya esta activo y no navega', async () => {
    reopenMock.mockRejectedValue(new RentalCommandError(422, { code: 'RENTAL_ALREADY_ACTIVE' }));
    renderControl();
    fireEvent.click(screen.getByTestId('reopen-contracting-btn'));
    fireEvent.change(screen.getByTestId('reopen-reason'), { target: { value: 'Motivo valido' } });
    fireEvent.click(screen.getByTestId('reopen-confirm'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/ya fue entregado/);
    expect(screen.queryByText('etapa 3')).not.toBeInTheDocument();
  });
});
