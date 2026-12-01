import type { RoleRef } from '../shared/role-ref';
import { adminApiClient } from '../../api/admin-api-client';

export interface OrganizationUserAssignment {
  id: string;
  firebaseUid: string;
  email: string | null;
  companyId: string;
  companyName: string;
  branchId: string;
  branchName: string;
  role: RoleRef;
  active: boolean;
  mfaEnrolled: boolean;
  /** Último ingreso; null si no consta o si quien consulta no tiene AUDIT.VIEW_ACTORS. */
  lastLoginAt?: string | null;
}

/**
 * Cuerpo `problem+json` que el backend devuelve en 400/404
 * (assign-user-to-company.handler.ts / deactivate-assignment.handler.ts).
 */
export class AdminCommandError extends Error {
  readonly code: string | null;

  constructor(
    public readonly status: number,
    public readonly problem: { code?: string; detail?: string } | null,
  ) {
    super(AdminCommandError.friendlyMessage(problem) ?? `La operacion no se pudo completar (${status})`);
    this.code = problem?.code ?? null;
  }

  private static friendlyMessage(problem: { code?: string; detail?: string } | null): string | null {
    if (!problem) return null;
    if (problem.code === 'USER_ALREADY_EXISTS_IN_IDENTITY_PROVIDER') {
      return 'Ya existe una cuenta con ese correo en el proveedor de identidad.';
    }
    if (problem.code === 'COMPANY_BRANCH_NOT_IN_ORGANIZATION') {
      return 'La empresa/sede indicada no pertenece a tu organización.';
    }
    if (problem.code === 'INITIAL_PASSWORD_REQUIRED') {
      return 'Este correo es nuevo: ingresa una contraseña inicial de al menos 8 caracteres.';
    }
    if (problem.code === 'ROLE_NOT_FOUND' || problem.code === 'ROLE_INACTIVE') {
      return 'El rol elegido ya no está disponible. Recarga la lista de roles.';
    }
    const roleChangeMessages: Record<string, string> = {
      CANNOT_CHANGE_OWN_ROLE: 'No puedes cambiar tu propio rol. Pide a otra persona autorizada que lo haga.',
      ROLE_CHANGE_OUT_OF_SCOPE: 'Solo puedes cambiar el rol de usuarios de las sedes donde tienes una asignación activa.',
      MFA_RECENT_REQUIRED:
        'No se pudo confirmar tu identidad con un segundo factor reciente (últimos 5 minutos). Intenta de nuevo.',
      PLATFORM_ADMIN_ROLE_RESTRICTED:
        'Solo un Administrador de Plataforma puede asignar o quitar el rol de Administrador de Plataforma.',
      ASSIGNMENT_NOT_FOUND: 'La asignación del usuario ya no existe. Recarga la lista.',
      ASSIGNMENT_INACTIVE: 'La asignación está dada de baja. Reactívala antes de cambiar su rol.',
      ROLE_UNCHANGED: 'El usuario ya tiene ese rol.',
      ROLE_NOT_ASSIGNABLE: 'El rol elegido ya no está disponible. Recarga la lista de roles.',
      LAST_PLATFORM_ADMIN: 'No se puede cambiar el rol: es el último Administrador de Plataforma de la organización.',
      LAST_ADMINISTRATOR_ROLE:
        'No se puede cambiar el rol: la organización se quedaría sin nadie que pueda gestionar usuarios y permisos.',
      CANNOT_RESET_OWN_MFA: 'No puedes reiniciar tu propio autenticador. Pide a otra persona autorizada que lo haga.',
      MFA_RESET_OUT_OF_SCOPE:
        'Solo puedes reiniciar el autenticador de usuarios de las sedes donde tienes una asignación activa.',
      MFA_RESET_IDENTITY_PROVIDER_FAILED:
        'No se pudo reiniciar el autenticador en el proveedor de identidad. Vuelve a intentarlo en unos segundos.',
      MFA_RESET_PERSISTENCE_FAILED:
        'Se limpió el autenticador en el proveedor de identidad, pero no se pudo completar el registro en el sistema. Vuelve a intentarlo para finalizar el reinicio.',
    };
    if (problem.code && roleChangeMessages[problem.code]) return roleChangeMessages[problem.code];
    return problem.detail ?? null;
  }
}

/** ADM-01 - bandeja de usuarios y asignaciones (GET /admin/users). */
export async function listOrganizationUsers(
  idToken: string,
  companyId: string,
  branchId: string,
): Promise<OrganizationUserAssignment[]> {
  const { data, error, response } = await adminApiClient.GET('/admin/users', {
    params: { query: { companyId, branchId } },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (error || !data) {
    throw new Error(`No se pudo obtener la bandeja de usuarios (${response.status})`);
  }
  return data.users as unknown as OrganizationUserAssignment[];
}

export interface AssignUserInput {
  companyId: string;
  branchId: string;
  targetEmail: string;
  targetCompanyId: string;
  targetBranchId: string;
  /** Rol activo de la organizacion (GET /admin/roles). */
  targetRoleId: string;
  /**
   * Solo obligatoria si el correo es nuevo (el backend responde 400
   * INITIAL_PASSWORD_REQUIRED en ese caso, ver AdminCommandError). Si el
   * correo ya existe, se ignora aunque se envie.
   */
  initialPassword?: string;
}

export interface OrganizationBranch {
  branchId: string;
  branchName: string;
}

export interface OrganizationCompany {
  companyId: string;
  companyName: string;
  branches: OrganizationBranch[];
}

/** ADM-01 - empresas/sedes del grupo, para el selector de "Agregar usuario" (GET /admin/companies). */
export async function getOrganizationCompanies(
  idToken: string,
  companyId: string,
  branchId: string,
): Promise<OrganizationCompany[]> {
  const { data, error, response } = await adminApiClient.GET('/admin/companies', {
    params: { query: { companyId, branchId } },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (error || !data) {
    throw new Error(`No se pudo obtener la lista de empresas (${response.status})`);
  }
  return data.companies as unknown as OrganizationCompany[];
}

/** ADM-01 - accion primaria "Agregar usuario" (POST /admin/assignments). */
export async function assignUserToCompany(
  idToken: string,
  input: AssignUserInput,
): Promise<{ id: string }> {
  const { data, error, response } = await adminApiClient.POST('/admin/assignments', {
    headers: { Authorization: `Bearer ${idToken}` },
    body: input,
  });
  if (error || !data) {
    const problem = (error as unknown as { code?: string; detail?: string } | null) ?? null;
    throw new AdminCommandError(response.status, problem);
  }
  return data as { id: string };
}

/** ADM-01 - "Dar de baja" (POST /admin/assignments/:id/deactivate). */
export async function deactivateAssignment(
  idToken: string,
  assignmentId: string,
  companyId: string,
  branchId: string,
): Promise<void> {
  const { error, response } = await adminApiClient.POST('/admin/assignments/{id}/deactivate', {
    params: { path: { id: assignmentId } },
    headers: { Authorization: `Bearer ${idToken}` },
    body: { companyId, branchId },
  });
  if (error) {
    const problem = (error as unknown as { code?: string; detail?: string } | null) ?? null;
    throw new AdminCommandError(response.status, problem);
  }
}

/** ADM-01 - "Cambiar rol" (POST /admin/assignments/:id/change-role). Cierra la sesión del usuario afectado. */
export async function changeUserRole(
  idToken: string,
  assignmentId: string,
  companyId: string,
  branchId: string,
  roleId: string,
): Promise<void> {
  const { error, response } = await adminApiClient.POST('/admin/assignments/{id}/change-role', {
    params: { path: { id: assignmentId } },
    headers: { Authorization: `Bearer ${idToken}` },
    body: { companyId, branchId, roleId },
  });
  if (error) {
    const problem = (error as unknown as { code?: string; detail?: string } | null) ?? null;
    throw new AdminCommandError(response.status, problem);
  }
}

/** ADM-01 / REQ-VR-03 - "Reiniciar autenticador" (POST /admin/assignments/:id/reset-mfa). Limpia MFA, cierra sesión y exige nuevo enrolamiento. */
export async function resetUserMfa(
  idToken: string,
  assignmentId: string,
  companyId: string,
  branchId: string,
): Promise<void> {
  const { error, response } = await adminApiClient.POST('/admin/assignments/{id}/reset-mfa', {
    params: { path: { id: assignmentId } },
    headers: { Authorization: `Bearer ${idToken}` },
    body: { companyId, branchId },
  });
  if (error) {
    const problem = (error as unknown as { code?: string; detail?: string } | null) ?? null;
    throw new AdminCommandError(response.status, problem);
  }
}
