import { test, expect } from '@playwright/test';
import { loginViaUI, waitForPermissionsReady } from './helpers/routes';
import {
  interceptHrAdministration,
  EMPLOYEE_FIXTURE,
  FIELD_TRIP_FIXTURE,
  LEAVE_FIXTURE,
  VACATION_FIXTURE,
} from './helpers/hr-administration-routes';

const HR_ALL_PERMISSIONS = [
  'HR_ADMINISTRATION.VIEW_EMPLOYEES',
  'HR_ADMINISTRATION.MANAGE_EMPLOYEES',
  'HR_ADMINISTRATION.LOG_ATTENDANCE',
  'HR_ADMINISTRATION.AUTHORIZE_LEAVE',
  'HR_ADMINISTRATION.SCHEDULE_VACATION',
  'HR_ADMINISTRATION.REQUEST_FIELD_TRIP',
  'HR_ADMINISTRATION.AUTHORIZE_FIELD_TRIP',
  'HR_ADMINISTRATION.EVALUATE_FIELD_TRIP_RETURN',
  'HR_ADMINISTRATION.TERMINATE_EMPLOYMENT',
  'HR_ADMINISTRATION.VIEW_OWN_TASKS',
  'HR_ADMINISTRATION.CREATE_OWN_TASK',
  'HR_ADMINISTRATION.COMPLETE_OWN_TASK_STEP',
  'HR_ADMINISTRATION.VIEW_TEAM_TASKS',
  'HR_ADMINISTRATION.MANAGE_TASKS',
];

const HR_RRHH_ROLE = {
  name: 'RR. HH.',
  key: 'RRHH',
  permissions: HR_ALL_PERMISSIONS,
};

test.describe('ADP-01 — Bandeja de personal', () => {
  test('muestra la lista de empleados con datos', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/personal');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: /Personal/i }).first()).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Carlos Pérez', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Operaciones', exact: true })).toBeVisible();
  });

  test('muestra estado vacío cuando no hay empleados', async ({ page }) => {
    await interceptHrAdministration(page, { employees: [] });
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/personal');
    await page.waitForLoadState('networkidle');

    await expect(page.getByText(/Todavía no hay personal registrado/i)).toBeVisible();
  });

  test('usuario sin VIEW_EMPLOYEES no accede al listado de personal', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: { name: 'Sin acceso HR', permissions: [] } });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/personal');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByText(/No tienes acceso/i)).toBeVisible();
  });

  test('navega a la ficha del empleado al hacer "Abrir ficha"', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/personal');
    await page.waitForLoadState('networkidle');

    await page.getByRole('button', { name: `Abrir ficha de ${EMPLOYEE_FIXTURE.fullName}` }).click();
    await page.waitForURL(`**/personal/${EMPLOYEE_FIXTURE.id}`, { timeout: 8_000 });

    await expect(page.getByText(EMPLOYEE_FIXTURE.fullName)).toBeVisible();
  });
});

test.describe('ADP-01 — Ficha del empleado', () => {
  test('muestra datos del empleado y resumen de asistencia', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto(`/personal/${EMPLOYEE_FIXTURE.id}`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByText('Carlos Pérez')).toBeVisible();
    await expect(page.getByText('DNI')).toBeVisible();
  });
});

test.describe('ADP-02/03 — Asistencia', () => {
  test('muestra el resumen mensual del equipo', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/personal/asistencia');
    await page.waitForLoadState('networkidle');

    await expect(page.getByText('Carlos Pérez')).toBeVisible();
  });

  test('muestra el registro de asistencia del empleado', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto(`/personal/${EMPLOYEE_FIXTURE.id}/asistencia`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByText('Carlos Pérez')).toBeVisible();
  });
});

test.describe('ADP-04 — Permisos', () => {
  test('muestra el listado de permisos del empleado', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto(`/personal/${EMPLOYEE_FIXTURE.id}/permisos`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByText('Trámite personal')).toBeVisible();
  });

  test('muestra estado vacío cuando no hay permisos', async ({ page }) => {
    await interceptHrAdministration(page, { leaves: [] });
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto(`/personal/${EMPLOYEE_FIXTURE.id}/permisos`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByText(/Todavía no hay solicitudes de permiso/i)).toBeVisible();
  });
});

test.describe('ADP-05 — Vacaciones', () => {
  test('muestra las vacaciones programadas del empleado', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto(`/personal/${EMPLOYEE_FIXTURE.id}/vacaciones`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByText(/programada/i)).toBeVisible();
  });
});

test.describe('ADP-06/07/08 — Salidas a campo', () => {
  test('muestra el listado de salidas a campo', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/personal/campo');
    await page.waitForLoadState('networkidle');

    await expect(page.getByText('Carlos Pérez')).toBeVisible();
    await expect(page.getByText('Taller Central')).toBeVisible();
  });

  test('muestra estado vacío cuando no hay salidas', async ({ page }) => {
    await interceptHrAdministration(page, { fieldTrips: [] });
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/personal/campo');
    await page.waitForLoadState('networkidle');

    await expect(page.getByText(/Todavía no hay solicitudes de salida a campo/i)).toBeVisible();
  });

  test('muestra la pantalla de solicitud de salida a campo', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto(`/personal/${EMPLOYEE_FIXTURE.id}/salida-a-campo`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Solicitar salida a campo' })).toBeVisible();
  });

  test('muestra la pantalla de autorización de salida', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto(`/personal/campo/${FIELD_TRIP_FIXTURE.id}/autorizacion`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByText('Taller Central')).toBeVisible();
  });
});

test.describe('ADP-09 — Término de relación laboral', () => {
  test('muestra la pantalla de término de contrato', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto(`/personal/${EMPLOYEE_FIXTURE.id}/termino`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByText('Carlos Pérez')).toBeVisible();
  });
});

test.describe('ADP — Visibilidad del módulo Personal según permisos', () => {
  test('un usuario con HR_ADMINISTRATION.VIEW_EMPLOYEES ve el módulo Personal en el hub', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: { name: 'Solo HR view', permissions: ['HR_ADMINISTRATION.VIEW_EMPLOYEES'] } });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/modulos');
    await page.waitForLoadState('networkidle');
    await waitForPermissionsReady(page);

    await expect(page.getByRole('link', { name: /Personal/i }).first()).toBeVisible();
  });

  test('un usuario sin permisos HR_ADMINISTRATION no ve el módulo Personal en el hub', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: 'AUDITORIA' });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/modulos');
    await page.waitForLoadState('networkidle');
    await waitForPermissionsReady(page);

    await expect(page.getByRole('link', { name: /^Personal$/, exact: true })).toHaveCount(0);
  });

  test('REQ-VR-14: Gerencia edita las funciones permanentes de un área y se ven como referencia en la ficha de personal', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, {
      role: {
        name: 'Gerencia General',
        key: 'GERENCIA',
        permissions: [
          ...HR_ALL_PERMISSIONS,
          'HR_ADMINISTRATION.MANAGE_AREAS',
          'HR_ADMINISTRATION.MANAGE_AREA_FUNCTIONS',
        ],
      },
    });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/personal/areas');
    await page.waitForLoadState('networkidle');

    await expect(page.getByTestId('area-functions-OPERACIONES')).toContainText('Supervisar entregas y flota de la sede.');
    await page.getByRole('button', { name: 'Editar funciones del área Operaciones' }).click();
    await page.getByLabel('Funciones permanentes de Operaciones').fill('Coordinar despacho de unidades y control de choferes.');
    await page.getByRole('button', { name: 'Guardar funciones' }).click();

    await expect(page.getByText('Funciones permanentes del área «Operaciones» actualizadas.')).toBeVisible();
    await expect(page.getByTestId('area-functions-OPERACIONES')).toContainText('Coordinar despacho de unidades y control de choferes.');

    await page.goto(`/personal/${EMPLOYEE_FIXTURE.id}`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('employee-area-functions')).toContainText('Coordinar despacho de unidades y control de choferes.');
  });
});

test.describe('ADP-PROP-01 — Pendientes con checklist', () => {
  test('muestra la bandeja de pendientes del equipo con VIEW_TEAM_TASKS y el detalle por ruta', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, { role: HR_RRHH_ROLE });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/personal/pendientes');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Pendientes del equipo' })).toBeVisible();
    await expect(page.getByText('Revisar kit de seguridad')).toBeVisible();
    await expect(page.getByText('0 de 2')).toBeVisible();

    await page.goto('/personal/pendientes/task-e2e-1');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Revisar kit de seguridad', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Verificar botiquín')).toBeVisible();
  });

  test('restringe el acceso a /personal/pendientes cuando falta VIEW_TEAM_TASKS', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, {
      role: { name: 'Colaborador', permissions: ['HR_ADMINISTRATION.VIEW_OWN_TASKS'] },
    });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/personal/pendientes');
    await page.waitForLoadState('networkidle');

    await expect(page.getByTestId('team-tasks-access-denied')).toBeVisible();
  });

  test('colaborador sin VIEW_EMPLOYEES abre /personal/mis-pendientes y gestiona sus pendientes (H-1)', async ({ page }) => {
    await interceptHrAdministration(page);
    await loginViaUI(page, {
      role: {
        name: 'Colaborador',
        permissions: [
          'HR_ADMINISTRATION.VIEW_OWN_TASKS',
          'HR_ADMINISTRATION.CREATE_OWN_TASK',
          'HR_ADMINISTRATION.COMPLETE_OWN_TASK_STEP',
        ],
      },
    });
    await page.waitForURL('**/tablero', { timeout: 10_000 });

    await page.goto('/personal/mis-pendientes');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Mis pendientes', level: 1 })).toBeVisible();
    await expect(page.getByText('Revisar kit de seguridad')).toBeVisible();
    await expect(page.getByTestId('open-create-task-btn')).toBeVisible();

    await page.getByLabel('Verificar botiquín').click();
    await expect(page.getByTestId('task-progress-task-e2e-1')).toHaveText('1 de 2');
  });
});
