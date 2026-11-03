import { test, expect, Page } from '@playwright/test';
import {
  loginViaUI,
  interceptFirebaseAuth,
  interceptBackendAuth,
  interceptReservations,
  interceptInquiries,
  interceptFleet,
  interceptCustomers,
  interceptRentals,
  MULTI_ASSIGNMENTS,
} from './helpers/routes';
import { interceptReturns } from './helpers/returns';

const MOBILE_SE_VIEWPORT = { width: 375, height: 667 };
const MOBILE_VIEWPORT = { width: 390, height: 844 };
const TABLET_VIEWPORT = { width: 768, height: 1024 };
const DESKTOP_VIEWPORT = { width: 1280, height: 800 };

/**
 * Valida que el documento no tenga desbordamiento horizontal en el viewport
 * (scrollWidth <= innerWidth + 1px de tolerancia por sub-pixel rendering).
 */
async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const docWidth = document.documentElement.scrollWidth;
    const winWidth = window.innerWidth;
    const overflowingElements: string[] = [];
    if (docWidth > winWidth + 1) {
      document.querySelectorAll('*').forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.right > winWidth + 1) {
          overflowingElements.push(`${el.tagName}.${el.className} [right=${rect.right}, width=${rect.width}]`);
        }
      });
    }
    return {
      docWidth,
      winWidth,
      hasOverflow: docWidth > winWidth + 1,
      overflowingElements: overflowingElements.slice(0, 5),
    };
  });
  if (overflow.hasOverflow) {
    console.log('OVERFLOW DETECTED:', overflow);
  }
  expect(overflow.hasOverflow).toBe(false);
}

test.describe('Responsive Navigation & Shell (Clarity Royal)', () => {
  test('Mobile: el sidebar se oculta como drawer y el botón de menú lo abre/cierra limpiamente', async ({ page }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await interceptReservations(page);
    await loginViaUI(page);
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    // Botón de menú hamburguesa debe ser visible en móvil
    const menuBtn = page.getByRole('button', { name: 'Abrir menú de módulos' });
    await expect(menuBtn).toBeVisible();

    // Sin desbordamiento horizontal en el viewport
    await assertNoHorizontalOverflow(page);

    // Abrir drawer
    await menuBtn.click();
    const nav = page.getByRole('navigation', { name: 'Módulos del sistema' });
    await expect(nav).toBeVisible();

    // Botón de cerrar drawer
    const closeBtn = page.getByRole('button', { name: 'Cerrar menú' });
    await expect(closeBtn).toBeVisible();
    await closeBtn.click();

    // Menú cerrado
    await expect(menuBtn).toBeVisible();
  });

  test('Desktop: el sidebar permanece fijo y el botón de menú hamburguesa está oculto', async ({ page }) => {
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await interceptReservations(page);
    await loginViaUI(page);
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    const menuBtn = page.getByRole('button', { name: 'Abrir menú de módulos' });
    await expect(menuBtn).toBeHidden();

    const nav = page.getByRole('navigation', { name: 'Módulos del sistema' });
    await expect(nav).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });
});

test.describe('Responsive Screens Audit across Viewports', () => {
  test('Login: responsivo en Mobile SE (375px), Mobile (390px), Tablet (768px) y Desktop (1280px)', async ({ page }) => {
    for (const viewport of [MOBILE_SE_VIEWPORT, MOBILE_VIEWPORT, TABLET_VIEWPORT, DESKTOP_VIEWPORT]) {
      await page.setViewportSize(viewport);
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Ingresa a tu cuenta' })).toBeVisible();
      await assertNoHorizontalOverflow(page);
    }
  });

  test('Accesibilidad táctil móvil: touch targets mínimos de interacción en navegación móvil', async ({ page }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await interceptReservations(page);
    await loginViaUI(page);
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    const menuBtn = page.getByRole('button', { name: 'Abrir menú de módulos' });
    const box = await menuBtn.boundingBox();
    expect(box).not.toBeNull();
    // Bounding box táctil debe cumplir al menos 40x40 px (estándar táctil WCAG AAA/AA)
    expect(box!.width).toBeGreaterThanOrEqual(40);
    expect(box!.height).toBeGreaterThanOrEqual(40);
  });

  test('Selección de sede (WorkContext): responsivo en Mobile y Desktop', async ({ page }) => {
    await interceptFirebaseAuth(page);
    await interceptBackendAuth(page, { assignments: MULTI_ASSIGNMENTS });

    // Mobile
    await page.setViewportSize(MOBILE_VIEWPORT);
    await page.goto('/');
    await page.getByLabel('Correo o usuario').fill('agente@veloxrent.pe');
    await page.getByLabel('Contraseña', { exact: true }).fill('Velox2026!');
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await page.waitForURL('**/seleccion-empresa-sede', { timeout: 10_000 });
    await expect(page.getByRole('heading', { name: '¿Dónde vas a trabajar hoy?' })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Desktop
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await assertNoHorizontalOverflow(page);
  });

  test('Reservas y Flota: responsivo en móvil sin desbordamiento horizontal y con etiquetas de contexto', async ({ page }) => {
    await interceptReservations(page);
    await interceptFleet(page);
    await loginViaUI(page);
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    for (const vp of [MOBILE_SE_VIEWPORT, MOBILE_VIEWPORT]) {
      await page.setViewportSize(vp);

      // Reservas
      await page.goto('/reservas');
      await expect(page.getByRole('heading', { name: 'Reservas' })).toBeVisible({ timeout: 8_000 });
      await assertNoHorizontalOverflow(page);

      // Flota
      await page.goto('/flota');
      await expect(page.getByRole('heading', { name: 'Flota' })).toBeVisible({ timeout: 8_000 });
      await assertNoHorizontalOverflow(page);

      // Validar que en vista móvil las celdas de Flota tienen etiquetas data-label (F-01)
      const plateCell = page.locator('td[data-label="Placa"]').first();
      await expect(plateCell).toBeVisible();
    }
  });

  test('Operaciones (Alquileres y Devoluciones): responsivo en móvil', async ({ page }) => {
    await page.setViewportSize(MOBILE_VIEWPORT);
    await interceptRentals(page);
    await interceptReturns(page);
    await loginViaUI(page);
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    // Alquileres
    await page.goto('/alquileres');
    await expect(page.getByRole('heading', { name: 'Alquileres' })).toBeVisible({ timeout: 8_000 });
    await assertNoHorizontalOverflow(page);

    // Devoluciones
    await page.goto('/devoluciones');
    await expect(page.getByRole('heading', { name: 'Devoluciones' })).toBeVisible({ timeout: 8_000 });
    await assertNoHorizontalOverflow(page);
  });

  test('Clientes y Consultas: responsivo en móvil y tablet', async ({ page }) => {
    await interceptCustomers(page);
    await interceptInquiries(page);

    for (const viewport of [MOBILE_VIEWPORT, TABLET_VIEWPORT]) {
      await page.setViewportSize(viewport);
      await loginViaUI(page);
      await page.waitForURL('**/tablero', { timeout: 10_000 });

      // Clientes
      await page.goto('/clientes');
      await expect(page.getByRole('heading', { name: 'Clientes' })).toBeVisible({ timeout: 8_000 });
      await assertNoHorizontalOverflow(page);

      // Consultas
      await page.goto('/consultas');
      await expect(page.getByRole('heading', { name: 'Consultas' })).toBeVisible({ timeout: 8_000 });
      await assertNoHorizontalOverflow(page);
    }
  });

  test('Centro de Módulos (Hub): tarjetas en grid adaptativo fluido', async ({ page }) => {
    await interceptReservations(page);

    for (const viewport of [MOBILE_VIEWPORT, TABLET_VIEWPORT, DESKTOP_VIEWPORT]) {
      await page.setViewportSize(viewport);
      await loginViaUI(page);
      await page.waitForURL('**/tablero', { timeout: 10_000 });

      await page.goto('/modulos');
      await expect(page.getByRole('heading', { name: 'Módulos del Sistema' })).toBeVisible({ timeout: 8_000 });
      await assertNoHorizontalOverflow(page);
    }
  });
});
