import { useState } from 'react';
import { Button } from '../../design-system';
import { openPdfBlobInNewTab, openPendingPdfWindow } from '../rentals/rentals-contract-client';
import { describeReservationContractDocumentError, fetchReservationContractDocument } from './reservations-client';

interface PrintReservationContractButtonProps {
  reservationId: string;
  companyId: string;
  branchId: string;
  getIdToken: () => Promise<string>;
}

/**
 * Reunión 21-dic-2026 (urgente): imprime el contrato de reserva con los datos ya llenos.
 * Solo lectura: se puede pulsar varias veces; el contrato firmado se sigue subiendo como requisito de confirmación.
 */
export function PrintReservationContractButton({ reservationId, companyId, branchId, getIdToken }: PrintReservationContractButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setError(null);
    setLoading(true);
    // La pestaña se abre en el clic (antes de cualquier await) para que el navegador no la bloquee.
    const pendingWindow = openPendingPdfWindow();
    try {
      const idToken = await getIdToken();
      const blob = await fetchReservationContractDocument(idToken, reservationId, companyId, branchId);
      openPdfBlobInNewTab(blob, pendingWindow);
    } catch (err) {
      pendingWindow?.close();
      setError(describeReservationContractDocumentError(err).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div data-testid="print-reservation-contract">
      <Button variant="secondary" disabled={loading} onClick={() => void handleClick()}>
        {loading ? 'Generando contrato…' : 'Imprimir contrato de reserva'}
      </Button>
      {error && (
        <p role="alert" data-testid="print-reservation-contract-error">
          {error}
        </p>
      )}
    </div>
  );
}
