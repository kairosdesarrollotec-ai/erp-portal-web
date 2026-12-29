import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DepositReturnDocsPanel } from './DepositReturnDocsPanel';
import { makeReturn } from './test-utils';
import { setPermissions as setPermissionsBase } from '../../test/permissions';
import { usePermissionsStore } from '../shared/usePermissions';

const listMock = vi.fn();
const sessionMock = vi.fn();
const uploadMock = vi.fn();
const recordMock = vi.fn();

vi.mock('../rentals/rentals-client', () => ({
  listRentalDocuments: (...a: unknown[]) => listMock(...a),
  requestRentalDocumentUploadSession: (...a: unknown[]) => sessionMock(...a),
  uploadFileToGcs: (...a: unknown[]) => uploadMock(...a),
  recordRentalDocument: (...a: unknown[]) => recordMock(...a),
}));

const context = { companyId: 'c1', companyName: 'C', branchId: 'b1', branchName: 'B' };
const getIdToken = async () => 'tok';

function setup(permissions: readonly string[]) {
  setPermissionsBase(permissions);
  usePermissionsStore.setState({ contextKey: 'c1:b1' });
  return render(<DepositReturnDocsPanel ret={makeReturn()} context={context} getIdToken={getIdToken} />);
}

describe('DepositReturnDocsPanel', () => {
  beforeEach(() => {
    [listMock, sessionMock, uploadMock, recordMock].forEach((m) => m.mockReset());
    listMock.mockResolvedValue([]);
  });

  it('marca el voucher como pendiente obligatorio y el acta de deslinde como opcional', async () => {
    setup(['RETURN.READ', 'RETURN.CLOSE_FINANCIAL']);
    expect(await screen.findByTestId('return-doc-status-DEPOSIT_RETURN_VOUCHER')).toHaveTextContent('Pendiente (obligatorio)');
    expect(screen.getByTestId('return-doc-status-DISCLAIMER_ACT')).toHaveTextContent('Sin cargar');
  });

  it('muestra como cargado lo que ya existe en el expediente', async () => {
    listMock.mockResolvedValue([{ id: 'd1', rentalId: 'rent-1', documentType: 'DEPOSIT_RETURN_VOUCHER', objectUrl: 'x', createdAt: '' }]);
    setup(['RETURN.READ', 'RETURN.CLOSE_FINANCIAL']);
    await waitFor(() => expect(screen.getByTestId('return-doc-status-DEPOSIT_RETURN_VOUCHER')).toHaveTextContent('Cargado'));
  });

  it('sube el voucher escaneado: sesión, GCS y registro en el expediente', async () => {
    sessionMock.mockResolvedValue({ uploadUrl: 'https://gcs/u', objectUrl: 'https://gcs/o' });
    uploadMock.mockResolvedValue(undefined);
    recordMock.mockResolvedValue({});
    setup(['RETURN.READ', 'RETURN.CLOSE_FINANCIAL']);
    const input = await screen.findByLabelText('Subir Voucher de devolución firmado');
    fireEvent.change(input, { target: { files: [new File(['x'], 'v.pdf', { type: 'application/pdf' })] } });
    await waitFor(() => expect(recordMock).toHaveBeenCalled());
    expect(sessionMock.mock.calls[0][4]).toBe('DEPOSIT_RETURN_VOUCHER');
    expect(recordMock.mock.calls[0][4]).toBe('DEPOSIT_RETURN_VOUCHER');
    await waitFor(() => expect(screen.getByTestId('return-doc-status-DEPOSIT_RETURN_VOUCHER')).toHaveTextContent('Cargado'));
  });

  it('rechaza archivos que no son PDF ni imagen', async () => {
    setup(['RETURN.READ', 'RETURN.CLOSE_FINANCIAL']);
    const input = await screen.findByLabelText('Subir Voucher de devolución firmado');
    fireEvent.change(input, { target: { files: [new File(['x'], 'v.txt', { type: 'text/plain' })] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('PDF o una imagen');
    expect(sessionMock).not.toHaveBeenCalled();
  });

  it('sin permiso de cierre financiero no muestra controles de carga', async () => {
    setup(['RETURN.READ']);
    await screen.findByTestId('return-doc-status-DEPOSIT_RETURN_VOUCHER');
    expect(screen.queryByLabelText('Subir Voucher de devolución firmado')).toBeNull();
  });
});
