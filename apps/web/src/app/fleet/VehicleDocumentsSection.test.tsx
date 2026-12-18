import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { VehicleDocumentsSection } from './VehicleDocumentsSection';

const listMock = vi.fn();

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: { getIdToken: vi.fn().mockResolvedValue('tok') } }),
}));
vi.mock('./vehicle-documents-client', async () => {
  const actual = await vi.importActual<typeof import('./vehicle-documents-client')>('./vehicle-documents-client');
  return { ...actual, listVehicleDocuments: (...args: unknown[]) => listMock(...args) };
});
vi.mock('./VehicleDocumentUploadModal', () => ({
  VehicleDocumentUploadModal: ({ type, replacing }: { type: string; replacing: boolean }) => (
    <div data-testid="upload-modal">{`${type}:${replacing}`}</div>
  ),
}));

const doc = (type: string, over: Record<string, unknown> = {}) => ({
  type, status: 'FALTANTE', expiresAt: null, daysToExpire: null, fileUrl: null, contentType: null, fileName: null,
  updatedAt: null, updatedByEmail: null, ...over,
});

function renderSection(canEdit: boolean) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <VehicleDocumentsSection vehicleId="veh-1" companyId="co-1" branchId="br-1" canEdit={canEdit} />
    </QueryClientProvider>,
  );
}

describe('VehicleDocumentsSection', () => {
  beforeEach(() => {
    listMock.mockReset().mockResolvedValue({
      items: [
        doc('PROPERTY_CARD', { status: 'VIGENTE', fileUrl: 'https://gcs/tarjeta.pdf' }),
        doc('SOAT', { status: 'VENCIDO', expiresAt: '2026-12-01', daysToExpire: -17, fileUrl: 'https://gcs/soat.pdf' }),
        doc('TECHNICAL_REVIEW'),
      ],
    });
  });

  it('muestra nombre, chip de estado, vencimiento en formato Lima y enlace', async () => {
    renderSection(true);
    expect(await screen.findByTestId('vehicle-doc-row-SOAT')).toBeInTheDocument();
    expect(screen.getByTestId('vehicle-doc-status-SOAT')).toHaveTextContent('Vencido');
    expect(screen.getByTestId('vehicle-doc-status-PROPERTY_CARD')).toHaveTextContent('Vigente');
    expect(screen.getByTestId('vehicle-doc-status-TECHNICAL_REVIEW')).toHaveTextContent('Sin cargar');
    expect(screen.getByTestId('vehicle-doc-expiry-SOAT')).toHaveTextContent('01/12/2026');
    expect(screen.getAllByRole('link', { name: 'Ver archivo' })).toHaveLength(2);
  });

  it('con permiso: «Subir» o «Reemplazar» según haya archivo, y abre el modal', async () => {
    renderSection(true);
    await screen.findByTestId('vehicle-doc-row-SOAT');
    expect(screen.getByTestId('vehicle-doc-upload-SOAT')).toHaveTextContent('Reemplazar');
    expect(screen.getByTestId('vehicle-doc-upload-TECHNICAL_REVIEW')).toHaveTextContent('Subir');
    fireEvent.click(screen.getByTestId('vehicle-doc-upload-TECHNICAL_REVIEW'));
    expect(screen.getByTestId('upload-modal')).toHaveTextContent('TECHNICAL_REVIEW:false');
  });

  it('sin permiso: solo ve, sin botones de subir', async () => {
    renderSection(false);
    await screen.findByTestId('vehicle-doc-row-SOAT');
    expect(screen.queryByTestId('vehicle-doc-upload-SOAT')).not.toBeInTheDocument();
    expect(screen.getByText('Solo Gerencia puede subir o reemplazar documentos.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Ver archivo' })).toHaveLength(2);
  });

  it('si el API falla, muestra el error', async () => {
    listMock.mockRejectedValue(new Error('Tu rol no tiene permiso para esta acción sobre los documentos del vehículo.'));
    renderSection(true);
    expect(await screen.findByRole('alert')).toHaveTextContent('permiso');
  });
});
