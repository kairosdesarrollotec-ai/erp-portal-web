import { useState } from 'react';
import { UserPlus, Users } from 'lucide-react';
import { useAdminUsers } from './useAdminUsers';
import { getFirebaseAuth } from '../providers/firebase';
import { usePermissions } from '../shared/usePermissions';
import { useWorkSession } from '../shared/useWorkSession';
import type { OrganizationUserAssignment } from './admin-users-client';
import { AppHeader } from '../shared/AppHeader';
import { formatLimaDateTime } from '../shared/lima-time';
import { MfaChallengeModal } from '../auth/MfaChallengeModal';
import { Button, LoadingState, StatusBadge, EmptyState } from '../../design-system';
import styles from './AdminUsersScreen.module.css';

/**
 * ADM-01 - Usuarios y asignaciones. Fuente: PANTALLAS-V2-B-SOPORTE.md.
 * Los roles son dinamicos (ADM-02): el selector se alimenta de GET /admin/roles
 * (solo activos) y se asigna por `targetRoleId`; la tabla muestra `role.name`.
 * Estados: READY, LOADING, EMPTY (contrato punto 9). Reutiliza
 * user_company_assignments (misma tabla de TR-05) via GET /admin/users.
 *
 * El administrador define una contraseña inicial al crear el usuario.
 * Al primer login, TR-02 redirige al usuario a /activar-cuenta donde debe
 * cambiar la contraseña obligatoriamente y enrolar MFA.
 */
export function AdminUsersScreen() {
  const {
    state,
    users,
    context,
    companies,
    roles,
    rolesError,
    assigning,
    assignError,
    deactivatingId,
    actionError,
    changingRole,
    changeRoleError,
    clearChangeRoleError,
    resettingMfa,
    resetMfaError,
    clearResetMfaError,
    mfaChallenge,
    assign,
    deactivate,
    changeRole,
    resetMfa,
  } = useAdminUsers();
  const { can } = usePermissions();
  const canViewActors = can('AUDIT', 'VIEW_ACTORS');
  const actorRoleKey = useWorkSession((s) => s.role?.key ?? null);
  const [roleChangeTarget, setRoleChangeTarget] = useState<OrganizationUserAssignment | null>(null);
  const [newRoleId, setNewRoleId] = useState('');
  const [mfaResetTarget, setMfaResetTarget] = useState<OrganizationUserAssignment | null>(null);
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [targetEmail, setTargetEmail] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [initialPassword, setInitialPassword] = useState('');

  // Empresa/sede seleccionable: usa la lista del grupo cuando ya cargo, y
  // mientras tanto (o si falla) se degrada al contexto de trabajo actual
  // del admin, como hacia antes esta pantalla.
  const selectableCompanies =
    companies.length > 0
      ? companies
      : context
        ? [{ companyId: context.companyId, companyName: context.companyName, branches: [{ branchId: context.branchId, branchName: context.branchName }] }]
        : [];

  const [selectedKeys, setSelectedKeys] = useState<string[]>(() => {
    return context ? [`${context.companyId}::${context.branchId}`] : [];
  });

  function handleOpenAssignForm() {
    if (context && selectedKeys.length === 0) {
      setSelectedKeys([`${context.companyId}::${context.branchId}`]);
    }
    setShowAssignForm(true);
  }

  function toggleBranch(companyId: string, branchId: string) {
    const key = `${companyId}::${branchId}`;
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }

  function toggleAllCompanyBranches(company: (typeof selectableCompanies)[0]) {
    const branchKeys = company.branches.map((b) => `${company.companyId}::${b.branchId}`);
    const allSelected = branchKeys.length > 0 && branchKeys.every((k) => selectedKeys.includes(k));
    setSelectedKeys((prev) => {
      if (allSelected) {
        return prev.filter((k) => !branchKeys.includes(k));
      } else {
        const toAdd = branchKeys.filter((k) => !prev.includes(k));
        return [...prev, ...toAdd];
      }
    });
  }

  async function handleAssign() {
    if (selectedKeys.length === 0 || !context) return;
    const targets = selectedKeys.map((k) => {
      const [targetCompanyId, targetBranchId] = k.split('::');
      return { targetCompanyId, targetBranchId };
    });
    const ok = await assign({
      targetEmail,
      targets,
      targetRoleId: targetRole,
      initialPassword: initialPassword.length > 0 ? initialPassword : undefined,
    });
    if (ok) {
      setTargetEmail('');
      setTargetRole('');
      setInitialPassword('');
      if (context) {
        setSelectedKeys([`${context.companyId}::${context.branchId}`]);
      }
      setShowAssignForm(false);
    }
  }

  const actorUid = getFirebaseAuth().currentUser?.uid ?? null;
  const actorIsPlatformAdmin = actorRoleKey === 'PLATFORM_ADMIN';
  const actorScopeKeys = new Set<string>(
    users.filter((u) => u.active && actorUid !== null && u.firebaseUid === actorUid).map((u) => `${u.companyId}::${u.branchId}`),
  );
  if (context) actorScopeKeys.add(`${context.companyId}::${context.branchId}`);

  /** UX: oculta "Cambiar rol" donde el servidor lo rechazaria (el servidor es quien decide de verdad). */
  function canChangeRoleOf(user: OrganizationUserAssignment): boolean {
    if (!user.active || !can('ADMIN', 'CHANGE_USER_ROLE')) return false;
    if (actorUid !== null && user.firebaseUid === actorUid) return false;
    if (actorIsPlatformAdmin) return true;
    if (user.role.key === 'PLATFORM_ADMIN') return false;
    // Gerencia: todas las sedes donde ella misma tiene una asignacion activa (mas la del contexto de trabajo).
    return actorScopeKeys.has(`${user.companyId}::${user.branchId}`);
  }

  /** UX (BR-ADM-PROP-01 / 05): muestra "Reiniciar autenticador" solo con ADMIN.RESET_USER_MFA, nunca en el propio usuario y dentro del alcance de sedes. */
  function canResetMfaOf(user: OrganizationUserAssignment): boolean {
    if (!user.active || !can('ADMIN', 'RESET_USER_MFA')) return false;
    if (actorUid !== null && user.firebaseUid === actorUid) return false;
    if (actorIsPlatformAdmin) return true;
    return actorScopeKeys.has(`${user.companyId}::${user.branchId}`);
  }

  const assignableRolesForChange = roleChangeTarget
    ? roles.filter(
        (role) => role.id !== roleChangeTarget.role.id && (actorIsPlatformAdmin || role.key !== 'PLATFORM_ADMIN'),
      )
    : [];

  function openRoleChange(user: OrganizationUserAssignment) {
    clearChangeRoleError();
    setNewRoleId('');
    setRoleChangeTarget(user);
  }

  function closeRoleChange() {
    clearChangeRoleError();
    setRoleChangeTarget(null);
    setNewRoleId('');
  }

  async function handleConfirmRoleChange() {
    if (!roleChangeTarget || !newRoleId) return;
    const ok = await changeRole(roleChangeTarget.id, newRoleId);
    if (ok) closeRoleChange();
  }

  function openResetMfa(user: OrganizationUserAssignment) {
    clearResetMfaError();
    setMfaResetTarget(user);
  }

  function closeResetMfa() {
    clearResetMfaError();
    setMfaResetTarget(null);
  }

  async function handleConfirmResetMfa() {
    if (!mfaResetTarget) return;
    const ok = await resetMfa(mfaResetTarget.id);
    if (ok) closeResetMfa();
  }

  async function handleDeactivate(assignmentId: string) {
    await deactivate(assignmentId);
    setConfirmingId(null);
  }

  return (
    <main className={styles.wrapper}>
      <AppHeader
        pageTitle="Usuarios y asignaciones"
        actions={
          context && !showAssignForm ? (
            <Button type="button" variant="primary" onClick={handleOpenAssignForm}>
              <UserPlus size={16} aria-hidden="true" />
              Agregar usuario
            </Button>
          ) : undefined
        }
      />

      <div className={styles.content}>
        {showAssignForm && (
          <section className={styles.assignForm}>
            <p className={styles.helperNote}>
              Se enviará un correo al usuario con estas credenciales. Al primer ingreso, el sistema lo obligará a cambiar la contraseña y enrolar su MFA.
            </p>
            {assignError && <p className={styles.errorText}>{assignError}</p>}
            <label className={styles.field}>
              <span>Correo del usuario</span>
              <input
                className={styles.input}
                type="email"
                value={targetEmail}
                onChange={(event) => setTargetEmail(event.target.value)}
                placeholder="usuario@veloxrent.pe"
              />
            </label>
            <div className={styles.field}>
              <span className={styles.selectorLabel}>Empresas y sedes asignadas (selecciona una o más)</span>
              <div className={styles.companiesSelector}>
                {selectableCompanies.map((company) => {
                  const branchKeys = company.branches.map((b) => `${company.companyId}::${b.branchId}`);
                  const allSelected = branchKeys.length > 0 && branchKeys.every((k) => selectedKeys.includes(k));
                  const someSelected = branchKeys.some((k) => selectedKeys.includes(k));

                  return (
                    <div key={company.companyId} className={styles.companyCard}>
                      <label className={styles.companyHeaderLabel}>
                        <input
                          type="checkbox"
                          checked={allSelected}
                          ref={(el) => {
                            if (el) el.indeterminate = someSelected && !allSelected;
                          }}
                          onChange={() => toggleAllCompanyBranches(company)}
                          aria-label={`Seleccionar todas las sedes de ${company.companyName}`}
                        />
                        <span>{company.companyName}</span>
                      </label>
                      <div className={styles.branchesList}>
                        {company.branches.map((branch) => {
                          const key = `${company.companyId}::${branch.branchId}`;
                          const isChecked = selectedKeys.includes(key);
                          return (
                            <label key={branch.branchId} className={styles.branchLabel}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleBranch(company.companyId, branch.branchId)}
                                aria-label={`${company.companyName} - ${branch.branchName}`}
                              />
                              <span>{branch.branchName}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <label className={styles.field}>
              <span>Contraseña inicial (solo si el correo es nuevo, mínimo 8 caracteres)</span>
              <input
                className={styles.input}
                type="password"
                value={initialPassword}
                onChange={(event) => setInitialPassword(event.target.value)}
                placeholder="Mínimo 8 caracteres"
                autoComplete="new-password"
              />
            </label>
            <label className={styles.field}>
              <span>Rol</span>
              <select
                className={styles.input}
                value={targetRole}
                onChange={(event) => setTargetRole(event.target.value)}
              >
                <option value="">Selecciona un rol</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </label>
            {rolesError && (
              <p className={styles.errorText}>No pudimos cargar los roles disponibles. Recarga la pantalla para intentar de nuevo.</p>
            )}
            <p className={styles.helperNote}>
              Deja la contraseña en blanco si el correo ya tiene una cuenta en KAIROS: se reutilizara y solo se le
              agregara la nueva empresa/sede/rol.
            </p>
            <div className={styles.formActions}>
              <Button
                type="button"
                variant="primary"
                loading={assigning}
                disabled={
                  assigning ||
                  !targetEmail ||
                  !targetRole ||
                  selectedKeys.length === 0 ||
                  (initialPassword.length > 0 && initialPassword.length < 8)
                }
                onClick={() => void handleAssign()}
              >
                Agregar usuario
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setShowAssignForm(false)}
              >
                Cancelar
              </Button>
            </div>
          </section>
        )}

        {actionError && <p className={styles.errorText}>{actionError}</p>}

        {state === 'LOADING' && <LoadingState message="Cargando usuarios…" />}

        {state === 'RECOVERABLE_ERROR' && (
          <p className={styles.statusText}>No pudimos cargar la bandeja de usuarios. Intenta de nuevo en unos segundos.</p>
        )}

        {state === 'EMPTY' && (
          <EmptyState
            icon={<Users size={28} />}
            title="Sin usuarios asignados"
            description="Todavía no hay usuarios asignados a esta organización."
          />
        )}

        {state === 'READY' && (
          <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Correo</th>
                <th>Empresa/Sede</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>MFA</th>
                {canViewActors && <th>Último ingreso</th>}
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className={styles.row}>
                  <td data-label="Correo">{user.email ?? user.firebaseUid}</td>
                  <td data-label="Empresa/Sede">
                    {user.companyName} — {user.branchName}
                  </td>
                  <td data-label="Rol">{user.role.name}</td>
                  <td data-label="Estado">
                    <StatusBadge
                      status={user.active ? 'success' : 'neutral'}
                      label={user.active ? 'Activo' : 'Inactivo'}
                    />
                  </td>
                  <td data-label="MFA">{user.mfaEnrolled ? '✓' : '—'}</td>
                  {canViewActors && (
                    <td data-label="Último ingreso">{user.lastLoginAt ? formatLimaDateTime(user.lastLoginAt) : <em>Sin registro</em>}</td>
                  )}
                  <td data-label="Acciones">
                    {canChangeRoleOf(user) && (
                      <Button type="button" variant="secondary" size="sm" onClick={() => openRoleChange(user)}>
                        Cambiar rol
                      </Button>
                    )}{' '}
                    {canResetMfaOf(user) && (
                      <Button type="button" variant="secondary" size="sm" onClick={() => openResetMfa(user)}>
                        Reiniciar autenticador
                      </Button>
                    )}{' '}
                    {user.active &&
                      (confirmingId === user.id ? (
                        <span className={styles.confirmGroup}>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            loading={deactivatingId === user.id}
                            disabled={deactivatingId === user.id}
                            onClick={() => void handleDeactivate(user.id)}
                          >
                            {deactivatingId === user.id ? 'Dando de baja…' : 'Confirmar baja'}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmingId(null)}
                          >
                            Volver
                          </Button>
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => setConfirmingId(user.id)}
                        >
                          Dar de baja
                        </Button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>

      {roleChangeTarget && (
        <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="change-role-title">
          <div className={styles.modalCard}>
            <p id="change-role-title" className={styles.modalTitle}>
              Cambiar rol de {roleChangeTarget.email ?? roleChangeTarget.firebaseUid}
            </p>
            <p className={styles.helperNote}>
              Rol actual: <strong>{roleChangeTarget.role.name}</strong> ({roleChangeTarget.companyName} — {roleChangeTarget.branchName})
            </p>
            <label className={styles.field}>
              <span>Nuevo rol</span>
              <select
                className={styles.input}
                value={newRoleId}
                onChange={(event) => setNewRoleId(event.target.value)}
                disabled={changingRole}
              >
                <option value="">Selecciona un rol</option>
                {assignableRolesForChange.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </label>
            <p className={styles.helperNote} role="note">
              Al confirmar, se cerrará la sesión de este usuario y tendrá que volver a iniciar sesión con su nuevo rol.
            </p>
            {changeRoleError && (
              <p className={styles.errorText} role="alert">
                {changeRoleError}
              </p>
            )}
            <div className={styles.formActions}>
              <Button type="button" variant="ghost" onClick={closeRoleChange} disabled={changingRole}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={changingRole}
                disabled={changingRole || !newRoleId}
                onClick={() => void handleConfirmRoleChange()}
              >
                Confirmar cambio de rol
              </Button>
            </div>
          </div>
        </div>
      )}

      {mfaResetTarget && (
        <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="reset-mfa-title">
          <div className={styles.modalCard}>
            <p id="reset-mfa-title" className={styles.modalTitle}>
              Reiniciar autenticador de {mfaResetTarget.email ?? mfaResetTarget.firebaseUid}
            </p>
            <p className={styles.helperNote}>
              Rol: <strong>{mfaResetTarget.role.name}</strong> ({mfaResetTarget.companyName} — {mfaResetTarget.branchName})
            </p>
            <p className={styles.helperNote} role="note">
              Al confirmar, se eliminará el segundo factor actual, se cerrará la sesión abierta de este usuario y en su próximo ingreso con contraseña deberá configurar un nuevo autenticador antes de acceder a cualquier módulo.
            </p>
            {resetMfaError && (
              <p className={styles.errorText} role="alert">
                {resetMfaError}
              </p>
            )}
            <div className={styles.formActions}>
              <Button type="button" variant="ghost" onClick={closeResetMfa} disabled={resettingMfa}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={resettingMfa}
                disabled={resettingMfa}
                onClick={() => void handleConfirmResetMfa()}
              >
                Confirmar reinicio
              </Button>
            </div>
          </div>
        </div>
      )}

      <MfaChallengeModal {...mfaChallenge} />
    </main>
  );
}
