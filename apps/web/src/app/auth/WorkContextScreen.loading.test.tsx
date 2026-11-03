import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { WorkContextScreen } from './WorkContextScreen';

const getWorkContextAssignmentsMock = vi.fn();
const selectWorkContextMock = vi.fn();
const signOutMock = vi.fn();

vi.mock('firebase/auth', () => ({
  signOut: (...args: unknown[]) => signOutMock(...args),
}));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: {
      email: 'user@veloxrent.pe',
      getIdToken: vi.fn().mockResolvedValue('fake-id-token'),
    },
  }),
}));

vi.mock('./work-context-client', () => ({
  getWorkContextAssignments: (...args: unknown[]) => getWorkContextAssignmentsMock(...args),
  selectWorkContext: (...args: unknown[]) => selectWorkContextMock(...args),
}));

const assignments = [
  { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Ayacucho — Sede Central' },
  { companyId: 'c2', companyName: 'Casa del Auto', branchId: 'b2', branchName: 'Huamanga — Taller' },
];

describe('WorkContextScreen Loading Feedback (Hallazgo 2)', () => {
  beforeEach(() => {
    getWorkContextAssignmentsMock.mockReset();
    selectWorkContextMock.mockReset();
    signOutMock.mockReset().mockResolvedValue(undefined);
  });

  it('muestra el banner accesible de carga y el estado "Ingresando..." en la tarjeta seleccionada', async () => {
    let resolveSelect: () => void = () => {};
    const selectPromise = new Promise<void>((resolve) => {
      resolveSelect = resolve;
    });
    selectWorkContextMock.mockReturnValue(selectPromise);
    getWorkContextAssignmentsMock.mockResolvedValue(assignments);

    render(
      <MemoryRouter>
        <WorkContextScreen />
      </MemoryRouter>,
    );

    expect(await screen.findByText('¿Dónde vas a trabajar hoy?')).toBeInTheDocument();

    const veloxCard = screen.getByRole('button', { name: /Ingresar a VeloxRent/ });
    const casaCard = screen.getByRole('button', { name: /Ingresar a Casa del Auto/ });

    fireEvent.click(veloxCard);

    // Banner informativo accesible con role="status"
    const statusBanner = await screen.findByRole('status');
    expect(statusBanner).toHaveTextContent('Ingresando a VeloxRent — Ayacucho — Sede Central...');

    // Ambas tarjetas deben estar deshabilitadas durante la petición
    expect(veloxCard).toBeDisabled();
    expect(casaCard).toBeDisabled();

    // La tarjeta seleccionada indica "Ingresando..."
    expect(screen.getByText('Ingresando...')).toBeInTheDocument();

    // Completar la selección
    resolveSelect();
    await waitFor(() => {
      expect(selectWorkContextMock).toHaveBeenCalledWith('fake-id-token', 'c1', 'b1');
    });
  });
});
