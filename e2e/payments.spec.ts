import { test, expect } from '@playwright/test';
import { loginViaUI } from './helpers/routes';

const FINANZAS_ROLE = {
  name: 'Finanzas',
  key: 'FINANZAS',
  permissions: ['PAYMENT.READ_LIST', 'RESERVATION.READ_DETAIL', 'RENTAL.READ'],
};

const MOVEMENTS_FIXTURE = [
  {
    id: 'mov-res-1',
    source: 'RESERVATION',
    amount: 300,
    currency: 'PEN',
    method: 'YAPE',
    operationNumber: 'OP-RES-100',
    payerName: 'Maria Quispe',
    payerDocumentNumber: null,
    voucherUrl: 'https://storage.googleapis.com/kairos-qa/v-res.png',
    registeredAt: '2026-12-07T15:30:00Z',
    registeredBy: 'op-1',
    reservationId: 'res-e2e-1',
    rentalId: null,
    clientName: 'Maria Quispe',
    vehiclePlate: 'D0Y-704',
  },
  {
    id: 'mov-rent-1',
    source: 'RENT',
    amount: 600,
    currency: 'PEN',
    method: 'TRANSFERENCIA',
    operationNumber: 'OP-RENT-200',
    payerName: 'Carlos Vega',
    payerDocumentNumber: null,
    voucherUrl: null,
    registeredAt: '2026-12-07T17:00:00Z',
    registeredBy: 'op-1',
    reservationId: null,
    rentalId: 'rent-e2e-1',
    clientName: 'Carlos Vega',
    vehiclePlate: 'ABC-123',
  },
];

test.describe('Finanzas — Pagos y Garantías (PAG-01 + Pagos recibidos)', () => {
  test('muestra la pestaña Pagos recibidos, filtra por origen y distingue Ver voucher / Sin voucher', async ({ page }) => {
    await page.route(/\/payments\/deposits\/summary/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          held: 1,
          returned: 0,
          retained: 0,
          partiallyRetained: 0,
          heldAmount: 800,
          totalAmount: 800,
          returnedAmount: 0,
          retainedAmount: 0,
          fullyRetainedAmount: 0,
        }),
      }),
    );
    await page.route(/\/payments\/deposits(\?|$)/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [], meta: { hasMore: false } }),
      }),
    );
    await page.route(/\/payments\/movements/, (route) => {
      const url = new URL(route.request().url());
      const source = url.searchParams.get('source');
      const filtered = source ? MOVEMENTS_FIXTURE.filter((m) => m.source === source) : MOVEMENTS_FIXTURE;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: filtered, meta: { total: filtered.length, limit: 20, offset: 0 } }),
      });
    });

    await loginViaUI(page, { role: FINANZAS_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });
    await page.goto('/pagos/garantias');

    await expect(page.getByRole('tab', { name: 'Garantías' })).toBeVisible();
    await page.getByRole('tab', { name: 'Pagos recibidos' }).click();

    await expect(page.getByTestId('payment-movements-panel')).toBeVisible();
    await expect(page.getByText('OP-RES-100')).toBeVisible();
    await expect(page.getByText('OP-RENT-200')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver voucher' })).toHaveAttribute(
      'href',
      'https://storage.googleapis.com/kairos-qa/v-res.png',
    );
    await expect(page.getByText('Sin voucher')).toBeVisible();

    await page.getByLabel('Origen').selectOption('RENT');
    await expect(page.getByText('OP-RENT-200')).toBeVisible();
    await expect(page.getByText('OP-RES-100')).toHaveCount(0);
  });

  test('C5 Ronda 4: pestaña Cargos pendientes permite registrar cobro con voucher obligatorio y aparece en Pagos recibidos', async ({ page }) => {
    const GERENCIA_ROLE = {
      name: 'Gerencia',
      key: 'GERENCIA',
      permissions: ['PAYMENT.READ_LIST', 'PAYMENT.REGISTER_ADJUSTMENT', 'PAYMENT.APPROVE_REFUND', 'AUDIT.VIEW_ACTORS', 'RENTAL.READ'],
    };
    const chargeId = '11111111-1111-4111-8111-111111111111';
    const rentalId = '22222222-2222-4222-8222-222222222222';
    let charges = [
      {
        id: chargeId,
        returnId: '33333333-3333-4333-8333-333333333333',
        rentalId,
        customerId: '44444444-4444-4444-8444-444444444444',
        clientName: 'QA Cliente Cargo E2E',
        vehiclePlate: 'QAB-401',
        concepto: 'MULTA_COMBUSTIBLE',
        conceptoLabel: 'Multa de combustible',
        descripcion: 'Multa de combustible S/ 70 + daño S/ 200',
        monto: 270,
        montoPagado: 0,
        saldoPendiente: 270,
        moneda: 'PEN',
        estado: 'PENDING',
        createdAt: '2026-12-11T10:00:00Z',
        registradoPor: { id: 'uid-gerencia', nombre: 'QA Persona Prueba' },
        registradoEn: '2026-12-11T10:00:00Z',
      },
    ];
    const movements = [...MOVEMENTS_FIXTURE];

    await page.route(/\/payments\/deposits\/summary/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          held: 0, returned: 0, retained: 0, partiallyRetained: 0,
          heldAmount: 0, totalAmount: 0, returnedAmount: 0, retainedAmount: 0, fullyRetainedAmount: 0,
        }),
      }),
    );
    await page.route(/\/payments\/deposits(\?|$)/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], meta: { hasMore: false } }) }),
    );
    await page.route(/\/payments\/pending-charges(\?|$)/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: charges, meta: { total: charges.length, limit: 20, offset: 0 } }),
      }),
    );
    await page.route(/\/rentals\/.*\/documents\/upload-url/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ uploadUrl: 'https://storage.googleapis.com/upload-qa', objectUrl: 'https://storage.googleapis.com/kairos-qa/v-c5.png' }),
      }),
    );
    await page.route('https://storage.googleapis.com/upload-qa', (route) => route.fulfill({ status: 200, body: '' }));
    await page.route(/\/rentals\/.*\/documents(\?|$)/, (route) =>
      route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ id: '55555555-5555-4555-8555-555555555555', objectUrl: 'https://storage.googleapis.com/kairos-qa/v-c5.png' }),
      }),
    );
    await page.route(new RegExp(`/payments/pending-charges/${chargeId}/collect`), (route) => {
      const updated = {
        ...charges[0],
        estado: 'PAID',
        montoPagado: 270,
        saldoPendiente: 0,
        paymentMethod: 'TRANSFERENCIA',
        operationNumber: 'OP-E2E-270',
        voucherUrl: 'https://storage.googleapis.com/kairos-qa/v-c5.png',
        paidAt: '2026-12-11T12:00:00Z',
        cobradoPor: { id: 'uid-gerencia', nombre: 'QA Persona Prueba' },
        cobradoEn: '2026-12-11T12:00:00Z',
      };
      charges = [updated];
      movements.unshift({
        id: chargeId,
        source: 'PENDING_CHARGE',
        amount: 270,
        currency: 'PEN',
        method: 'TRANSFERENCIA',
        operationNumber: 'OP-E2E-270',
        payerName: 'QA Cliente Cargo E2E',
        payerDocumentNumber: null,
        voucherUrl: 'https://storage.googleapis.com/kairos-qa/v-c5.png',
        registeredAt: '2026-12-11T12:00:00Z',
        registeredBy: 'uid-gerencia',
        reservationId: null,
        rentalId,
        clientName: 'QA Cliente Cargo E2E',
        vehiclePlate: 'QAB-401',
      });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(updated) });
    });
    await page.route(/\/payments\/movements/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: movements, meta: { total: movements.length, limit: 20, offset: 0 } }),
      }),
    );

    await loginViaUI(page, { role: GERENCIA_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });
    await page.goto('/pagos/garantias');

    await page.getByRole('tab', { name: 'Cargos pendientes' }).click();
    await expect(page.getByTestId('pending-charges-panel')).toBeVisible();
    await expect(page.getByText('QA Cliente Cargo E2E')).toBeVisible();
    await expect(page.getByText('Multa de combustible', { exact: true })).toBeVisible();

    await page.getByTestId(`collect-charge-btn-${chargeId}`).click();
    const modal = page.getByTestId('collect-pending-charge-modal');
    await expect(modal).toBeVisible();
    await modal.getByLabel(/Nº de operación/i).fill('OP-E2E-270');
    await modal.getByTestId('collect-voucher-input').setInputFiles({
      name: 'voucher-270.png',
      mimeType: 'image/png',
      buffer: Buffer.from('fake-png'),
    });
    await modal.getByTestId('collect-confirm-btn').click();

    await expect(page.getByTestId('pending-charge-collected-notice')).toContainText('Pagos recibidos');
    await expect(page.getByTestId(`pending-charge-status-${chargeId}`)).toHaveText('Cobrado');

    // Cambiar a Pagos recibidos y verificar que el cargo cobrado aparece ahí
    await page.getByRole('tab', { name: 'Pagos recibidos' }).click();
    await expect(page.getByText('OP-E2E-270')).toBeVisible();
    await expect(
      page.getByRole('table', { name: 'Listado de pagos recibidos' }).getByText('Cargo pendiente', { exact: true }),
    ).toBeVisible();
  });
});
