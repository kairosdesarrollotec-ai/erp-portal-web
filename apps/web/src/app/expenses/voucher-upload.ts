import { putVoucherToStorage, requestVoucherUploadUrl } from './expenses-client';
import { validateVoucherFile, type VoucherContentType } from './expense-domain';

export interface VoucherUploadResult {
  documentId: string;
  contentType: VoucherContentType;
}

/**
 * Pasos 1 y 2 del flujo del comprobante (el paso 3, POST /expenses, lo hace el formulario con el `documentId`):
 *  1. valida JPEG/PNG/PDF y 12 MB en el cliente; 2. pide la URL firmada; 3. PUT con los `headers` devueltos.
 * Lanza el error original para que la pantalla muestre el mensaje y ofrezca reintento (422 / 503).
 */
export async function uploadVoucher(
  idToken: string,
  context: { companyId: string; branchId: string },
  file: File,
): Promise<VoucherUploadResult> {
  const invalid = validateVoucherFile(file);
  if (invalid) throw new Error(invalid);
  const contentType = file.type as VoucherContentType;
  const session = await requestVoucherUploadUrl(idToken, {
    companyId: context.companyId,
    branchId: context.branchId,
    contentType,
    fileName: file.name,
    sizeBytes: file.size,
  });
  await putVoucherToStorage(session, file, contentType);
  return { documentId: session.documentId, contentType };
}
