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
});
