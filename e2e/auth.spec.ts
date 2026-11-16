import { test, expect } from '@playwright/test';
import {
  interceptFirebaseAuth,
  interceptBackendAuth,
  MULTI_ASSIGNMENTS,
} from './helpers/routes';

/**
 * TR-01 / TR-02 / TR-05 — flujos de autenticacion y seleccion de contexto.
 *
 * Firebase Auth y backend interceptados via page.route().
 * No se realizan llamadas reales a Firebase ni al backend.
 */

test.describe('Login', () => {
  test('credenciales validas con una asignacion → navega directo al tablero', async ({ page }) => {
    await interceptFirebaseAuth(page);
    await interceptBackendAuth(page);

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Ingresa a tu cuenta' })).toBeVisible();

    await page.getByLabel('Correo o usuario').fill('agente@veloxrent.pe');
    await page.getByLabel('Contraseña', { exact: true }).fill('Velox2026!');
    await page.getByRole('button', { name: 'Ingresar' }).click();

    // Con una sola asignacion, useLogin auto-selecciona el contexto y navega al tablero.
    await page.waitForURL('**/tablero', { timeout: 10_000 });
    expect(page.url()).toContain('/tablero');
  });

  test('credenciales validas con multiples asignaciones → muestra pantalla de seleccion', async ({ page }) => {
    await interceptFirebaseAuth(page);
    await interceptBackendAuth(page, { assignments: MULTI_ASSIGNMENTS });

    await page.goto('/');
    await page.getByLabel('Correo o usuario').fill('agente@veloxrent.pe');
    await page.getByLabel('Contraseña', { exact: true }).fill('Velox2026!');
    await page.getByRole('button', { name: 'Ingresar' }).click();

    await page.waitForURL('**/seleccion-empresa-sede', { timeout: 10_000 });
    await expect(page.getByRole('heading', { name: '¿Dónde vas a trabajar hoy?' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Sede Miraflores/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Sede San Isidro/ })).toBeVisible();
  });

  test('credenciales invalidas → muestra mensaje de error (TR-01 punto 14)', async ({ page }) => {
    // Firebase retorna 400 para credenciales incorrectas
    await page.route('**/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword**', (route) =>
      route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 400, message: 'INVALID_PASSWORD', status: 'INVALID_ARGUMENT' } }),
      }),
    );
    await page.route('**/audit/login-attempts', (route) =>
      route.fulfill({ status: 201, contentType: 'application/json', body: '{}' }),
    );

    await page.goto('/');
    await page.getByLabel('Correo o usuario').fill('malo@veloxrent.pe');
    await page.getByLabel('Contraseña', { exact: true }).fill('wrong');
    await page.getByRole('button', { name: 'Ingresar' }).click();

    await expect(page.getByRole('alert')).toContainText('Correo o contraseña incorrectos');
    expect(page.url()).not.toContain('/tablero');
  });

  test('seleccion de empresa/sede → muestra indicador de carga y deshabilita botones durante la transicion', async ({ page }) => {
    await interceptFirebaseAuth(page);
    await interceptBackendAuth(page, { assignments: MULTI_ASSIGNMENTS });

    // Delay controlado para observar el feedback visual de carga solicitado en Hallazgo 2
    await page.route('**/users/me/work-context', async (route) => {
      await new Promise((r) => setTimeout(r, 500));
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    await page.goto('/');
    await page.getByLabel('Correo o usuario').fill('agente@veloxrent.pe');
    await page.getByLabel('Contraseña', { exact: true }).fill('Velox2026!');
    await page.getByRole('button', { name: 'Ingresar' }).click();

    await page.waitForURL('**/seleccion-empresa-sede', { timeout: 10_000 });
    const cardMiraflores = page.getByRole('button', { name: /Sede Miraflores/ });
    const cardSanIsidro = page.getByRole('button', { name: /Sede San Isidro/ });

    await cardMiraflores.click();

    // Feedback visual y accesible de carga
    const statusBanner = page.getByRole('status');
    await expect(statusBanner).toBeVisible();
    await expect(statusBanner).toContainText('Ingresando a');
    await expect(cardMiraflores).toBeDisabled();
    await expect(cardSanIsidro).toBeDisabled();

    await page.waitForURL('**/tablero', { timeout: 10_000 });
    expect(page.url()).toContain('/tablero');
  });

  test('REQ-VR-03 (login sin factor TOTP en Firebase): redirige a /activar-cuenta directo al paso de MFA sin permitir entrar al tablero', async ({ page }) => {
    await interceptFirebaseAuth(page, 'agente@veloxrent.pe', { hasTotpFactor: false });
    await interceptBackendAuth(page);

    await page.goto('/');
    await page.getByLabel('Correo o usuario').fill('agente@veloxrent.pe');
    await page.getByLabel('Contraseña', { exact: true }).fill('Velox2026!');
    await page.getByRole('button', { name: 'Ingresar' }).click();

    await page.waitForURL('**/activar-cuenta', { timeout: 10_000 });
    await expect(page.getByText('Protege tu cuenta')).toBeVisible();
    await expect(page.getByText(/Escanea este código/)).toBeVisible();
    await expect(page.getByLabel('Nueva contraseña')).toHaveCount(0);
    expect(page.url()).not.toContain('/tablero');
  });

  test('H-SEC-01 (activación con enrolamiento TOTP y reinicio de autenticador): enrola segundo factor, completa activación y entra al tablero cuando el token emitido incluye sign_in_second_factor', async ({ page }) => {
    let mfaEnrolledInBackend = false;
    await interceptFirebaseAuth(page, 'agente@veloxrent.pe', {
      hasTotpFactor: false,
      enrollEmitsSecondFactor: true,
    });
    await interceptBackendAuth(page);
    await page.route('**/users/me/activation-status', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          requiresPasswordChange: false,
          requiresMfaEnrollment: !mfaEnrolledInBackend,
        }),
      }),
    );
    await page.route('**/users/me/complete-activation', (route) => {
      mfaEnrolledInBackend = true;
      return route.fulfill({ status: 204, body: '' });
    });

    await page.goto('/');
    await page.getByLabel('Correo o usuario').fill('agente@veloxrent.pe');
    await page.getByLabel('Contraseña', { exact: true }).fill('Velox2026!');
    await page.getByRole('button', { name: 'Ingresar' }).click();

    await page.waitForURL('**/activar-cuenta', { timeout: 10_000 });
    await expect(page.getByText('Protege tu cuenta')).toBeVisible();

    const digitInputs = page.getByRole('group', { name: 'Código de 6 dígitos' }).getByRole('textbox');
    for (let i = 0; i < 6; i++) {
      await digitInputs.nth(i).fill(String(i + 1));
    }
    await page.getByRole('button', { name: 'Activar cuenta' }).click();

    await page.waitForURL('**/tablero', { timeout: 10_000 });
    expect(page.url()).toContain('/tablero');
  });

  test('H-SEC-01 (salvaguarda post-enrolamiento): si tras enrolar el token no incluye sign_in_second_factor, cierra sesión y redirige al login con aviso en español', async ({ page }) => {
    await interceptFirebaseAuth(page, 'agente@veloxrent.pe', {
      hasTotpFactor: false,
      enrollEmitsSecondFactor: false,
    });
    await interceptBackendAuth(page);
    await page.route('**/users/me/activation-status', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ requiresPasswordChange: false, requiresMfaEnrollment: true }),
      }),
    );

    await page.goto('/');
    await page.getByLabel('Correo o usuario').fill('agente@veloxrent.pe');
    await page.getByLabel('Contraseña', { exact: true }).fill('Velox2026!');
    await page.getByRole('button', { name: 'Ingresar' }).click();

    await page.waitForURL('**/activar-cuenta', { timeout: 10_000 });
    await expect(page.getByText('Protege tu cuenta')).toBeVisible();

    const digitInputs = page.getByRole('group', { name: 'Código de 6 dígitos' }).getByRole('textbox');
    for (let i = 0; i < 6; i++) {
      await digitInputs.nth(i).fill(String(i + 1));
    }
    await page.getByRole('button', { name: 'Activar cuenta' }).click();

    await page.waitForURL('**/?motivo=mfa-configurado', { timeout: 10_000 });
    await expect(page.getByRole('status')).toContainText(
      'Autenticador configurado. Vuelve a iniciar sesión.',
    );
  });
});
