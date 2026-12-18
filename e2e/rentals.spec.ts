import { test, expect } from '@playwright/test';
import { loginViaUI, interceptRentals, makeEvidenceFixture, RENTAL_FIXTURE, SINGLE_ASSIGNMENT } from './helpers/routes';

// ── helpers ────────────────────────────────────────────────────────────────

async function setupTest(
  page: Parameters<typeof loginViaUI>[0],
  rentalOptions: Parameters<typeof interceptRentals>[1] = {},
) {
  await interceptRentals(page, rentalOptions);
  await loginViaUI(page, { assignments: [SINGLE_ASSIGNMENT] });
  await page.waitForURL('**/tablero', { timeout: 10_000 });
}

async function uploadRequiredDocument(
  page: Parameters<typeof loginViaUI>[0],
  label: string,
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  const documentItem = page.getByText(label, { exact: true }).locator('..');
  await documentItem.getByRole('button', { name: 'Subir' }).click();
  await page.getByTestId('document-file-input').setInputFiles(file);
  await expect(documentItem.getByRole('button', { name: 'Subir' })).toHaveCount(0);
}

/** Ola 2 (T3): el video de la prueba y, con resultado favorable, el documento MTC son obligatorios en el paso 2. */
async function attachStage2Evidence(page: Parameters<typeof loginViaUI>[0]) {
  await page.getByLabel(/Documento de la consulta al MTC/).setInputFiles({
    name: 'consulta-mtc.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('fake'),
  });
  await page.getByLabel(/Video de la prueba del alcoholímetro/).setInputFiles({
    name: 'prueba.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.from('fake'),
  });
}

async function attachGuaranteePaymentProof(
  page: Parameters<typeof loginViaUI>[0],
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  const guarantee = page.getByTestId('payment-proof-form');
  await guarantee.getByLabel(/Nº de operación/).fill('E2E-TRANSFER-001');
  await guarantee.getByLabel('Comprobante de pago').setInputFiles(file);
}

/** Ola 2 + W0: el alquiler se cobra en el mismo paso que la garantia (monto y comprobante; sin cuenta destino). */
async function attachRentPaymentAndAccounts(
  page: Parameters<typeof loginViaUI>[0],
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  const rent = page.getByTestId('rent-payment-proof-form');
  await rent.getByLabel(/Monto pagado/).fill('450');
  await rent.getByLabel(/Nº de operación/).fill('E2E-RENT-001');
  await rent.getByLabel('Comprobante de pago').setInputFiles(file);
  await expect(page.getByLabel(/Cuenta destino/)).toHaveCount(0);
}

async function evaluateNotary(
  page: Parameters<typeof loginViaUI>[0],
) {
  // Paso 3 (1-dic): con notaría (modalidad por defecto) se adjunta la hoja del biométrico y se marca la biometría.
  await page.getByLabel('Hoja del biométrico').setInputFiles({
    name: 'hoja-biometrico.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 fake'),
  });
  await expect(page.getByTestId('stage3-attachment-status-BIOMETRIC_SHEET')).toContainText('Adjunta');
  await page.getByLabel('Verificación biométrica favorable').check();
  await page.getByRole('button', { name: 'Evaluar notaría' }).click();
  await expect(page.getByText('Notaría obligatoria', { exact: true })).toBeVisible();
}

// ── ALQ-01 Bandeja ─────────────────────────────────────────────────────────

test.describe('ALQ-01 Bandeja de alquileres', () => {
  test('muestra la lista de expedientes', async ({ page }) => {
    await setupTest(page);
    await page.goto('/alquileres');

    await expect(page.getByText('Carlos López')).toBeVisible();
    await expect(page.getByText('ABC-123')).toBeVisible();
  });

  test('no existe el enlace Nuevo alquiler (todo alquiler nace de una consulta)', async ({ page }) => {
    await setupTest(page);
    await page.goto('/alquileres');

    await expect(page.getByText('Carlos López')).toBeVisible();
    await expect(page.getByRole('link', { name: /nuevo alquiler/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /nuevo alquiler/i })).toHaveCount(0);
  });
});

// ── ENTREGA-01 Stage 1 ─────────────────────────────────────────────────────

test.describe('ENTREGA-01 Cliente y documentos', () => {
  test('muestra resumen del cliente y los items de documentos', async ({ page }) => {
    await setupTest(page);
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-01`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByText('Carlos López')).toBeVisible();
    await expect(page.getByText('ABC-123')).toBeVisible();
    await expect(page.getByText('Licencia de conducir vigente (anverso)', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  });

  test('Continuar se habilita al subir licencia e identificación', async ({ page }) => {
    await setupTest(page);
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-01`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByText('Licencia de conducir vigente (anverso)', { exact: true })).toBeVisible();

    // El selector de archivo es compartido: primero se indica el documento a subir.
    const fakeFile = { name: 'doc.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('fake') };
    await uploadRequiredDocument(page, 'Licencia de conducir vigente (anverso)', fakeFile);
    await uploadRequiredDocument(page, 'Licencia de conducir vigente (reverso)', fakeFile);
    await uploadRequiredDocument(page, 'DNI (anverso)', fakeFile);
    await uploadRequiredDocument(page, 'DNI (reverso)', fakeFile);
    await uploadRequiredDocument(page, 'Recibo de servicio: agua, luz o gas', fakeFile);

    await expect(page.getByRole('button', { name: 'Continuar' })).toBeEnabled({ timeout: 10_000 });
  });
});

// ── ENTREGA-02 Stage 2 ─────────────────────────────────────────────────────

test.describe('ENTREGA-02 Validaciones y alcoholímetro', () => {
  test('muestra MTC con verificación manual por checkbox y sin RENIEC (pasó al paso 3)', async ({ page }) => {
    await setupTest(page);
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-02`);

    await expect(page.getByText('MTC', { exact: true })).toBeVisible();
    await expect(page.getByText(/Consulta RENIEC/)).toHaveCount(0);
    // Inicia como "Pendiente de verificación"; al marcar cambia a "Verificado"
    await expect(page.getByText('Pendiente de verificación')).toHaveCount(1);
    await page.getByLabel(/Aprobación del análisis de información de verificación manual/).check();
    await expect(page.getByText('Verificado', { exact: true })).toHaveCount(1);
  });

  test('Continuar se habilita con resultado Favorable, hora, MTC confirmado, documento MTC y video', async ({ page }) => {
    await setupTest(page);
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-02`);

    await expect(page.getByRole('radio', { name: 'Favorable', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();

    await page.getByRole('radio', { name: 'Favorable', exact: true }).check();
    await page.getByLabel(/Fecha y hora de la prueba/i).fill('2026-10-05T10:30');
    await page.getByLabel(/Aprobación del análisis de información de verificación manual/).check();
    // Sin el documento MTC ni el video todavía no se puede continuar.
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();

    await attachStage2Evidence(page);
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeEnabled();
  });
});

// ── ENTREGA-03 Stage 3 ─────────────────────────────────────────────────────

test.describe('ENTREGA-03 Garantía y contrato', () => {
  test('muestra sección de evaluación notarial y pago de garantía', async ({ page }) => {
    await setupTest(page);
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-03`);

    await expect(page.getByText('Evaluación notarial', { exact: true })).toBeVisible();
    await expect(page.getByText(/Pago de garantía/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Formalizar/i })).toBeDisabled();
  });

  test('con Hilux la modalidad sin notaría (RENIEC) no está disponible', async ({ page }) => {
    await setupTest(page, { detail: { ...RENTAL_FIXTURE, status: 'NOTARY_EVALUATION' } });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-03`);

    await expect(page.getByLabel(/Sin notaría/)).toBeDisabled();
    await expect(page.getByTestId('reniec-mode-unavailable')).toBeVisible();
  });

  test('sin notaría: exige la constancia RENIEC y envía identityMode RENIEC', async ({ page }) => {
    await setupTest(page, { detail: { ...RENTAL_FIXTURE, vehicleModel: 'Corolla', status: 'NOTARY_EVALUATION' } });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-03`);

    await page.getByLabel(/Sin notaría/).check();
    await page.getByLabel(/Consulta aplicación RENIEC verificada/).check();
    // Sin la constancia (captura de la app RENIEC) no se puede evaluar.
    await expect(page.getByRole('button', { name: 'Evaluar notaría' })).toBeDisabled();
    await page.getByLabel('Constancia RENIEC').setInputFiles({
      name: 'constancia-reniec.png',
      mimeType: 'image/png',
      buffer: Buffer.from('fake'),
    });
    await expect(page.getByTestId('stage3-attachment-status-RENIEC_RECORD')).toContainText('Adjunta');

    const requestPromise = page.waitForRequest((req) => /\/commands\/evaluate-notary/.test(req.url()));
    await page.getByRole('button', { name: 'Evaluar notaría' }).click();
    const body = (await requestPromise).postDataJSON();
    expect(body).toMatchObject({ identityMode: 'RENIEC', reniecVerified: true });
    expect(body).not.toHaveProperty('biometricVerified');
  });

  test('Formalizar se habilita tras evaluación, monto y huella (sin firma digital)', async ({ page }) => {
    await setupTest(page, { detail: { ...RENTAL_FIXTURE, status: 'NOTARY_EVALUATION' } });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-03`);

    await evaluateNotary(page);

    await page.getByLabel(/Garantía total/i).fill('500');
    await attachGuaranteePaymentProof(page, { name: 'transferencia.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('fake') });
    await attachRentPaymentAndAccounts(page, { name: 'alquiler.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('fake') });
    // La huella digital del cliente en el contrato es obligatoria para formalizar.
    await page.getByTestId('fingerprint-taken-checkbox').check();

    // Decisión 2026-12-01: el paso 3 ya no captura firma digital.
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Formalizar y continuar/i })).toBeEnabled();
  });

  test('C2: con conductor de la empresa (sin garantía) no muestra «Doble depósito de garantía» en el bloque de notaría', async ({ page }) => {
    await setupTest(page, {
      detail: {
        ...RENTAL_FIXTURE,
        status: 'CONTRACTING',
        depositRequired: false,
        notaryEvaluation: {
          result: 'DOUBLE_DEPOSIT',
          reason: 'Cliente nuevo: se requiere doble depósito de garantía.',
          biometricVerified: true,
        },
        companyDriverCharge: { configured: true, dailyRate: '80.00', days: 2, total: '160.00', currency: 'PEN' },
      },
    });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-03`);

    await expect(page.getByText('Sin garantía (conductor de la empresa)')).toBeVisible();
    await expect(page.getByText(/Doble depósito de garantía/i)).toHaveCount(0);
  });
});

// ── ENTREGA-04 Stage 4 ─────────────────────────────────────────────────────

const STAGE4_RENTAL = { ...RENTAL_FIXTURE, status: 'PENDING_DELIVERY' as const, alcoholTestResult: 'FAVORABLE' as const };

test.describe('ENTREGA-04 Checklist y evidencias', () => {
  test('H-F1: entrar directo a entrega-04 con alquiler en DRAFT redirige a etapa 1 con aviso', async ({ page }) => {
    await setupTest(page);
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-04`);

    await page.waitForURL(`**/alquileres/${RENTAL_FIXTURE.id}/entrega-01`);
    await expect(page.getByRole('status')).toContainText('Completa primero esta etapa antes de pasar al checklist y evidencias.');
  });

  test('muestra contadores de fotos y videos', async ({ page }) => {
    await setupTest(page, { detail: STAGE4_RENTAL });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-04`);

    await expect(page.getByText(/Fotos \(/)).toBeVisible();
    await expect(page.getByText(/Videos \(/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  });

  test('Continuar se habilita con checklist completo (evidencia real pre-cargada)', async ({ page }) => {
    await page.addInitScript((rentalId: string) => {
      try {
        sessionStorage.setItem(
          `kairos.alquiler.${rentalId}.checklist`,
          JSON.stringify({ rnc_kilometraje: 15000, rnc_nivel_combustible_lineas: 8, technicalMinutes: 30, documentaryMinutes: 15, exceptionReason: '', notes: '' }),
        );
      } catch {
        // sessionStorage may not be available in some contexts
      }
    }, RENTAL_FIXTURE.id);

    await setupTest(page, { detail: STAGE4_RENTAL, evidence: makeEvidenceFixture() });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-04`);

    await expect(page.getByRole('button', { name: 'Continuar' })).toBeEnabled();
  });

  test('W3: subida múltiple con 30 fotos subidas sube solo 5 de 10 y avisa el tope de 35', async ({ page }) => {
    await setupTest(page, { detail: STAGE4_RENTAL, evidence: makeEvidenceFixture(RENTAL_FIXTURE.id, 30, 0, true) });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-04`);

    await expect(page.getByText('Fotos (30/35)')).toBeVisible();
    let postCount = 0;
    page.on('request', (req) => {
      if (req.method() === 'POST' && /\/rentals\/[^/]+\/evidence$/.test(req.url())) {
        postCount++;
      }
    });

    const files = Array.from({ length: 10 }, (_, i) => ({
      name: `foto-${i}.jpg`,
      mimeType: 'image/jpeg',
      buffer: Buffer.from(`fake-img-${i}`),
    }));
    await page.locator('input[accept="image/jpeg,image/png,image/webp"][multiple]').setInputFiles(files);

    await expect(page.getByTestId('upload-cap-notice')).toContainText('Se subieron 5 de 10: el tope es 35.');
    await expect(page.getByText('Fotos (35/35)')).toBeVisible();
    expect(postCount).toBe(5);
  });

  test('W5: marcar M sin observación bloquea Continuar y muestra aviso RIO; con texto >= 5 caracteres habilita', async ({ page }) => {
    await page.addInitScript((rentalId: string) => {
      try {
        sessionStorage.setItem(
          `kairos.alquiler.${rentalId}.checklist`,
          JSON.stringify({ rnc_kilometraje: 15000, rnc_nivel_combustible_lineas: 8, technicalMinutes: 30, documentaryMinutes: 15, exceptionReason: '', notes: '' }),
        );
      } catch {
        // no-op
      }
    }, RENTAL_FIXTURE.id);

    await setupTest(page, { detail: STAGE4_RENTAL, evidence: makeEvidenceFixture() });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-04`);

    await expect(page.getByRole('button', { name: 'Continuar' })).toBeEnabled();
    await page.getByRole('radiogroup', { name: /Extintor de incendios/i }).getByRole('button', { name: 'M', exact: true }).click();

    await expect(page.getByTestId('mal-rio-warning-fcke_extintor')).toContainText(/observación RIO/);
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();

    await page.getByLabel(/^Observación: Extintor de incendios/).fill('Extintor vencido en marzo');
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeEnabled();
  });
});

// ── ENTREGA-05 Stage 5 ─────────────────────────────────────────────────────

test.describe('ENTREGA-05 Confirmación de entrega', () => {
  test('muestra el resumen de las 4 etapas anteriores', async ({ page }) => {
    await setupTest(page, { detail: { ...RENTAL_FIXTURE, status: 'PENDING_DELIVERY', alcoholTestResult: 'FAVORABLE' } });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-05`);

    await expect(page.locator('p').filter({ hasText: 'Cliente y documentos' })).toBeVisible();
    await expect(page.getByText(/Validaciones y alcoholímetro/i)).toBeVisible();
    await expect(page.locator('p').filter({ hasText: 'Garantía y contrato' })).toBeVisible();
    await expect(page.getByText(/Checklist y evidencias/i)).toBeVisible();
  });

  test('C1 + C2: Paso 5 con conductor de la empresa muestra las dos líneas (total S/ 460.00) y oculta «Doble depósito de garantía»', async ({ page }) => {
    await setupTest(page, {
      detail: {
        ...RENTAL_FIXTURE,
        status: 'PENDING_DELIVERY',
        alcoholTestResult: 'FAVORABLE',
        depositRequired: false,
        deposit: null,
        notaryEvaluation: {
          result: 'DOUBLE_DEPOSIT',
          reason: 'Cliente nuevo: doble depósito.',
          biometricVerified: true,
        },
        companyDriverCharge: { configured: true, dailyRate: '80.00', days: 2, total: '160.00', currency: 'PEN' },
        chargeBreakdown: {
          currency: 'PEN',
          rentalSubtotal: 300,
          driverSubtotal: 160,
          reservationCreditApplied: 0,
          total: 460,
          lines: [
            { concepto: 'ALQUILER', label: 'Alquiler', dailyRate: 150, days: 2, subtotal: 300, currency: 'PEN' },
            { concepto: 'SERVICIO_CONDUCTOR', label: 'Servicio de conductor', dailyRate: 80, days: 2, subtotal: 160, currency: 'PEN' },
          ],
          summaryText: 'Alquiler S/ 300.00 · Servicio de conductor S/ 160.00 (S/ 80.00 × 2 días) · Total S/ 460.00',
        },
      },
    });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-05`);

    await expect(page.getByTestId('stage5-charge-breakdown')).toContainText(
      'Alquiler S/ 300.00 · Servicio de conductor S/ 160.00 (S/ 80.00 × 2 días) · Total S/ 460.00',
    );
    await expect(page.getByText(/Doble depósito de garantía/i)).toHaveCount(0);
  });

  test('Confirmar entrega abre modal y navega al confirmar', async ({ page }) => {
    await setupTest(page, { detail: { ...RENTAL_FIXTURE, status: 'PENDING_DELIVERY', alcoholTestResult: 'FAVORABLE' } });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-05`);

    await page.getByRole('button', { name: /Confirmar entrega/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText(/Esta acción es irreversible/i)).toBeVisible();

    // Confirmar en el modal
    await page.getByRole('dialog').getByRole('button', { name: /Confirmar entrega/i }).click();

    await expect(page).toHaveURL(/\/alquileres$/);
  });

  test('WT1: ver documento sin subir contador, imprimir (1ra vez) y reimprimir contrato en paso 5', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __openedPdfUrls?: string[] }).__openedPdfUrls = [];
      window.open = ((url?: string | URL) => {
        (window as unknown as { __openedPdfUrls?: string[] }).__openedPdfUrls?.push(String(url ?? ''));
        return null;
      }) as typeof window.open;
    });

    await setupTest(page, {
      detail: {
        ...RENTAL_FIXTURE,
        status: 'PENDING_DELIVERY',
        alcoholTestResult: 'FAVORABLE',
        contract: { id: 'ct-1', templateVersionId: 'tv-1', documentRef: 'CONTRATO-rent-e2e', status: 'DRAFT', signedAt: null, createdAt: '2026-10-01T09:00:00Z' },
      },
    });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-05`);

    let printCalls = 0;
    let docCalls = 0;
    page.on('request', (req) => {
      if (req.method() === 'POST' && /\/contract\/print/.test(req.url())) printCalls++;
      if (req.method() === 'GET' && /\/contract\/document/.test(req.url())) docCalls++;
    });

    // 1. Ver documento: abre PDF sin llamar a /contract/print
    await expect(page.getByTestId('contract-status-badge')).toHaveText('Borrador');
    await page.getByTestId('contract-view-document').click();
    await expect.poll(() => docCalls).toBe(1);
    expect(printCalls).toBe(0);

    // 2. Imprimir contrato (primera vez): confirma -> llama /contract/print y abre PDF -> contador = 1
    await page.getByTestId('contract-print-definitive').click();
    await page.getByTestId('contract-print-confirm').click();
    await expect(page.getByTestId('contract-number-value')).toHaveText('LIM-000001');
    await expect(page.getByTestId('contract-print-count')).toContainText('impreso 1 vez');
    await expect(page.getByTestId('contract-status-badge')).toHaveText('Emitido');
    expect(printCalls).toBe(1);
    await expect.poll(() => docCalls).toBe(2);

    // 3. Reimpresión: llama /contract/print y abre PDF -> contador = 2
    await expect(page.getByTestId('contract-print-definitive')).toHaveText('Reimpresión');
    await page.getByTestId('contract-print-definitive').click();
    await expect(page.getByTestId('contract-print-count')).toContainText('impreso 2 veces');
    expect(printCalls).toBe(2);
    await expect.poll(() => docCalls).toBe(3);

    const openedUrls = await page.evaluate(() => (window as unknown as { __openedPdfUrls?: string[] }).__openedPdfUrls ?? []);
    expect(openedUrls.filter((u) => u.startsWith('blob:'))).toHaveLength(3);
  });
});

// ── Flujo completo ENTREGA-01 → ENTREGA-05 ────────────────────────────────

test.describe('Flujo completo asistente de entrega', () => {
  test('completa las 5 etapas y navega de vuelta a la bandeja', async ({ page }) => {
    await page.addInitScript((rentalId: string) => {
      try {
        sessionStorage.setItem(
          `kairos.alquiler.${rentalId}.checklist`,
          JSON.stringify({ rnc_kilometraje: 15000, rnc_nivel_combustible_lineas: 8, technicalMinutes: 30, documentaryMinutes: 15, exceptionReason: '', notes: '' }),
        );
      } catch {
        // no-op
      }
    }, RENTAL_FIXTURE.id);

    await setupTest(page, { evidence: makeEvidenceFixture() });
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-01`);
    await page.waitForLoadState('networkidle');

    // — Stage 1 —
    await expect(page.getByText('Carlos López')).toBeVisible();
    const fakeFile = { name: 'doc.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('fake') };
    await uploadRequiredDocument(page, 'Licencia de conducir vigente (anverso)', fakeFile);
    await uploadRequiredDocument(page, 'Licencia de conducir vigente (reverso)', fakeFile);
    await uploadRequiredDocument(page, 'DNI (anverso)', fakeFile);
    await uploadRequiredDocument(page, 'DNI (reverso)', fakeFile);
    await uploadRequiredDocument(page, 'Recibo de servicio: agua, luz o gas', fakeFile);
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeEnabled({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Continuar' }).click();

    // — Stage 2 —
    await expect(page).toHaveURL(/entrega-02/);
    await expect(page.getByRole('radio', { name: 'Favorable', exact: true })).toBeVisible();
    await page.getByRole('radio', { name: 'Favorable', exact: true }).check();
    await page.getByLabel(/Fecha y hora de la prueba/i).fill('2026-10-05T09:15');
    await page.getByLabel(/Aprobación del análisis de información de verificación manual/).check();
    await attachStage2Evidence(page);
    await page.getByRole('button', { name: 'Continuar' }).click();

    // — Stage 3 —
    await expect(page).toHaveURL(/entrega-03/);
    await evaluateNotary(page);
    await page.getByLabel(/Garantía total/i).fill('500');
    await attachGuaranteePaymentProof(page, { name: 'transferencia.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('fake') });
    await attachRentPaymentAndAccounts(page, { name: 'alquiler.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('fake') });
    // La huella digital del cliente en el contrato es obligatoria para formalizar.
    await page.getByTestId('fingerprint-taken-checkbox').check();

    await page.getByRole('button', { name: /Formalizar y continuar/i }).click();
    // Modal de confirmación
    await page.getByRole('dialog').getByRole('button', { name: /Formalizar/i }).click();

    // — Stage 4 —
    await expect(page).toHaveURL(/entrega-04/);
    // sessionStorage pre-loaded, Continuar debería estar habilitado
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeEnabled();
    await page.getByRole('button', { name: 'Continuar' }).click();

    // — Stage 5 —
    await expect(page).toHaveURL(/entrega-05/);
    await expect(page.getByText(/Confirmar entrega/i)).toBeVisible();
    await page.getByRole('button', { name: /Confirmar entrega/i }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Confirmar entrega/i }).click();

    // Vuelta a la bandeja
    await expect(page).toHaveURL(/\/alquileres$/);
  });

  test('C1 Ronda 4: flujo Paso 3 -> Paso 5 con conductor de empresa muestra «Servicio de conductor S/ 160.00» y «Total cobrado S/ 460.00»', async ({ page }) => {
    const startAt = '2026-12-11T10:00:00Z';
    const expectedEndAt = '2026-12-13T10:00:00Z';
    let rentalState: Record<string, unknown> = {
      ...RENTAL_FIXTURE,
      status: 'CONTRACTING',
      startAt,
      expectedEndAt,
      alcoholTestResult: 'FAVORABLE',
      notaryEvaluation: { result: 'STANDARD', reason: 'Sin observaciones.', biometricVerified: true },
      companyDriverDailyRate: null,
      depositRequired: true,
      deposit: null,
      contract: null,
      chargeBreakdown: {
        currency: 'PEN',
        rentalSubtotal: 300,
        companyDriverSubtotal: 0,
        reservationCreditApplied: 0,
        totalExpected: 300,
        lines: [{ concepto: 'ALQUILER', label: 'Alquiler (S/ 150.00 × 2 días)', dailyRate: 150, days: 2, subtotal: 300, currency: 'PEN' }],
        summaryText: 'Alquiler S/ 300.00 · Total cobrado S/ 300.00',
      },
    };

    await setupTest(page, {
      detail: rentalState,
      evidence: makeEvidenceFixture(35, 3),
    });

    // Override GET /rentals/:id y POST formalize-contract para reflejar el estado real post-formalización con conductor (300 + 160 = 460)
    await page.route(new RegExp(`/rentals/${RENTAL_FIXTURE.id}(\\?|$)`), (route) => {
      if (route.request().method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rentalState) });
      }
      return route.continue();
    });
    await page.route(new RegExp(`/rentals/${RENTAL_FIXTURE.id}/commands/formalize-contract`), (route) => {
      rentalState = {
        ...rentalState,
        status: 'PENDING_DELIVERY',
        version: 4,
        depositRequired: false,
        deposit: null,
        companyDriverDailyRate: '80.00',
        companyDriverCharge: { configured: true, source: 'MANUAL', dailyRate: '80.00', days: 2, total: '160.00', currency: 'PEN' },
        contract: {
          id: 'ct-r4',
          templateVersionId: 'tv-1',
          documentRef: 'CONTRATO-r4',
          contractVariant: 'NATURAL_WITH_DRIVER',
          depositRequired: false,
          status: 'SIGNED',
          contractNumber: 'CASA-000012',
          contractStatus: 'ISSUED',
          contractPrintCount: 1,
          signedAt: '2026-12-11T10:15:00Z',
          createdAt: '2026-12-11T10:15:00Z',
        },
        chargeBreakdown: {
          currency: 'PEN',
          rentalSubtotal: 300,
          companyDriverSubtotal: 160,
          reservationCreditApplied: 0,
          totalExpected: 460,
          lines: [
            { concepto: 'ALQUILER', label: 'Alquiler (S/ 150.00 × 2 días)', dailyRate: 150, days: 2, subtotal: 300, currency: 'PEN' },
            { concepto: 'SERVICIO_CONDUCTOR', label: 'Servicio de conductor (S/ 80.00 × 2 días)', dailyRate: 80, days: 2, subtotal: 160, currency: 'PEN' },
          ],
          summaryText: 'Alquiler S/ 300.00 · Servicio de conductor S/ 160.00 (S/ 80.00 × 2 días) · Total cobrado S/ 460.00',
        },
      };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rentalState) });
    });

    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-03`);
    await page.getByLabel(/Con conductor de la empresa/i).check();
    await page.getByLabel(/Tarifa diaria del conductor/i).fill('80');

    const rentSection = page.getByTestId('rent-payment-proof-form');
    await rentSection.getByLabel(/Monto pagado/i).fill('460');
    await rentSection.getByLabel(/Nº de operación/i).fill('OP-R4-460');
    await rentSection.getByLabel('Comprobante de pago').setInputFiles({
      name: 'voucher-460.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from('fake-voucher'),
    });
    await page.getByTestId('fingerprint-taken-checkbox').check();

    await page.getByRole('button', { name: /Formalizar y continuar/i }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Formalizar/i }).click();

    await expect(page).toHaveURL(/entrega-04/);

    // Avanzar al Paso 5 y verificar el desglose completo con conductor (S/ 300 + S/ 160 = S/ 460)
    await page.goto(`/alquileres/${RENTAL_FIXTURE.id}/entrega-05`);
    const breakdown = page.getByTestId('stage5-charge-breakdown');
    await expect(breakdown).toContainText('Alquiler S/ 300.00');
    await expect(breakdown).toContainText('Servicio de conductor S/ 160.00 (S/ 80.00 × 2 días)');
    await expect(breakdown).toContainText('Total cobrado S/ 460.00');
  });
});
