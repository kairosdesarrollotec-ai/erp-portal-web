import { hrAdministrationApiClient } from '../../api/hr-administration-api-client';
import type { components } from '../../api/hr-administration.generated';
import { HrApiError, HrCommandError, type HrScope } from './hr-client';

export type EmployeeTaskStep = components['schemas']['EmployeeTaskStepResponse'] & {
  doneByEmail?: string | null;
  doneByName?: string | null;
};
export type EmployeeTask = Omit<components['schemas']['EmployeeTaskResponse'], 'steps'> & {
  steps: EmployeeTaskStep[];
};
export type EmployeeTaskStatus = components['schemas']['EmployeeTaskStatus'];
export type CreateEmployeeTaskInput = components['schemas']['CreateEmployeeTaskRequest'];
export type UpdateEmployeeTaskInput = components['schemas']['UpdateEmployeeTaskRequest'];
export type CompleteTaskStepInput = components['schemas']['CompleteTaskStepRequest'];

const authHeaders = (idToken: string) => ({ Authorization: `Bearer ${idToken}` });

function toCommandError(error: unknown, status: number): HrCommandError {
  const problem = (error as { code?: string; detail?: string } | null | undefined) ?? null;
  return new HrCommandError(status, problem && typeof problem === 'object' ? problem : null);
}

/** Normaliza la versión o el ETag leído al formato `"<version>"` requerido por `If-Match`. */
export function formatTaskEtag(versionOrEtag: number | string): string {
  const raw = String(versionOrEtag).trim();
  if (!raw) return '"1"';
  return raw.startsWith('"') || raw.startsWith('W/"') ? raw : `"${raw}"`;
}

function applyResponseEtag(task: EmployeeTask, response?: Response): EmployeeTask {
  const etag = response?.headers?.get?.('etag') ?? response?.headers?.get?.('ETag');
  if (!etag) return task;
  const parsed = Number(etag.replace(/^W\//i, '').replace(/"/g, '').trim());
  if (Number.isInteger(parsed) && parsed > 0 && parsed !== task.version) {
    return { ...task, version: parsed };
  }
  return task;
}

export interface ListEmployeeTasksFilters {
  status?: EmployeeTaskStatus;
  overdue?: boolean;
}

export interface ListTeamTasksFilters extends ListEmployeeTasksFilters {
  employeeId?: string;
}

/** GET /employees/{id}/tasks — Lista los pendientes de un colaborador (propios o vista de Gerencia). */
export async function listEmployeeTasks(
  idToken: string,
  employeeId: string,
  scope: HrScope,
  filters: ListEmployeeTasksFilters = {},
  signal?: AbortSignal,
): Promise<EmployeeTask[]> {
  const { data, error, response } = await hrAdministrationApiClient.GET('/employees/{id}/tasks', {
    params: {
      path: { id: employeeId },
      query: {
        ...scope,
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.overdue !== undefined ? { overdue: filters.overdue } : {}),
      },
    },
    headers: authHeaders(idToken),
    signal,
  });
  if (error || !data) throw new HrApiError(response.status);
  return data;
}

/** GET /tasks — Bandeja de pendientes del equipo con filtros (ADP-PROP-01, requiere VIEW_TEAM_TASKS). */
export async function listTeamTasks(
  idToken: string,
  scope: HrScope,
  filters: ListTeamTasksFilters = {},
  signal?: AbortSignal,
): Promise<EmployeeTask[]> {
  const { data, error, response } = await hrAdministrationApiClient.GET('/tasks', {
    params: {
      query: {
        ...scope,
        ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.overdue !== undefined ? { overdue: filters.overdue } : {}),
      },
    },
    headers: authHeaders(idToken),
    signal,
  });
  if (error || !data) throw new HrApiError(response.status);
  return data;
}

/** GET /tasks/{id} — Obtiene el detalle y checklist de un pendiente (devuelve ETag). */
export async function getEmployeeTask(
  idToken: string,
  taskId: string,
  scope: HrScope,
  signal?: AbortSignal,
): Promise<EmployeeTask> {
  const { data, error, response } = await hrAdministrationApiClient.GET('/tasks/{id}', {
    params: { path: { id: taskId }, query: scope },
    headers: authHeaders(idToken),
    signal,
  });
  if (error || !data) throw new HrApiError(response.status);
  return applyResponseEtag(data, response);
}

/** POST /employees/{id}/tasks — Crea un pendiente con checklist (envía Idempotency-Key y devuelve ETag). */
export async function createEmployeeTask(
  idToken: string,
  employeeId: string,
  input: CreateEmployeeTaskInput,
  idempotencyKey: string = crypto.randomUUID(),
): Promise<EmployeeTask> {
  const { data, error, response } = await hrAdministrationApiClient.POST('/employees/{id}/tasks', {
    params: {
      path: { id: employeeId },
      header: { 'Idempotency-Key': idempotencyKey },
    },
    headers: authHeaders(idToken),
    body: input,
  });
  if (error || !data) throw toCommandError(error, response.status);
  return applyResponseEtag(data, response);
}

/** POST /tasks/{id}/steps/{stepId}/commands/complete — Marca o desmarca un paso (envía Idempotency-Key e If-Match opcional). */
export async function completeTaskStep(
  idToken: string,
  taskId: string,
  stepId: string,
  input: CompleteTaskStepInput,
  options: { ifMatch?: number | string; idempotencyKey?: string } = {},
): Promise<EmployeeTask> {
  const idempotencyKey = options.idempotencyKey ?? crypto.randomUUID();
  const { data, error, response } = await hrAdministrationApiClient.POST(
    '/tasks/{id}/steps/{stepId}/commands/complete',
    {
      params: {
        path: { id: taskId, stepId },
        header: {
          'Idempotency-Key': idempotencyKey,
          ...(options.ifMatch !== undefined ? { 'If-Match': formatTaskEtag(options.ifMatch) } : {}),
        },
      },
      headers: authHeaders(idToken),
      body: input,
    },
  );
  if (error || !data) throw toCommandError(error, response.status);
  return applyResponseEtag(data, response);
}

/** PATCH /tasks/{id} — Edita un pendiente con If-Match obligatorio (solo Gerencia). */
export async function updateEmployeeTask(
  idToken: string,
  taskId: string,
  input: UpdateEmployeeTaskInput,
  ifMatch: number | string,
): Promise<EmployeeTask> {
  const { data, error, response } = await hrAdministrationApiClient.PATCH('/tasks/{id}', {
    params: {
      path: { id: taskId },
      header: { 'If-Match': formatTaskEtag(ifMatch) },
    },
    headers: authHeaders(idToken),
    body: input,
  });
  if (error || !data) throw toCommandError(error, response.status);
  return applyResponseEtag(data, response);
}

/** DELETE /tasks/{id} — Elimina un pendiente y sus pasos en cascada (204, solo Gerencia). */
export async function deleteEmployeeTask(
  idToken: string,
  taskId: string,
  scope: HrScope,
  ifMatch?: number | string,
): Promise<void> {
  const { error, response } = await hrAdministrationApiClient.DELETE('/tasks/{id}', {
    params: {
      path: { id: taskId },
      query: scope,
      ...(ifMatch !== undefined ? { header: { 'If-Match': formatTaskEtag(ifMatch) } } : {}),
    },
    headers: authHeaders(idToken),
  });
  if (error || (response.status !== 204 && !response.ok)) {
    throw toCommandError(error, response.status);
  }
}
