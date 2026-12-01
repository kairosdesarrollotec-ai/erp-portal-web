import {
  recordRentalDocument,
  requestRentalDocumentUploadSession,
  uploadFileToGcs,
} from './rentals-client';

type VoucherContentType = 'image/jpeg' | 'image/webp' | 'image/png' | 'application/pdf';

/**
 * Sube un comprobante de pago con el mecanismo de documentos del alquiler (PAYMENT_VOUCHER) y devuelve el id del
 * documento para enviarlo en `voucherDocumentId`. El paso 3 sube un comprobante por cada cobro (garantia y alquiler).
 */
export async function uploadPaymentVoucher(args: {
  idToken: string;
  rentalId: string;
  companyId: string;
  branchId: string;
  file: File;
}): Promise<string | undefined> {
  const { idToken, rentalId, companyId, branchId, file } = args;
  const session = await requestRentalDocumentUploadSession(
    idToken, rentalId, companyId, branchId, 'PAYMENT_VOUCHER', file.type as VoucherContentType, file.size,
  );
  await uploadFileToGcs(session.uploadUrl, file);
  const recorded = await recordRentalDocument(idToken, rentalId, companyId, branchId, 'PAYMENT_VOUCHER', session.objectUrl);
  return recorded?.id;
}
