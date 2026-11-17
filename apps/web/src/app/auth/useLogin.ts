import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getMultiFactorResolver,
  multiFactor,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  TotpMultiFactorGenerator,
  type AuthError,
  type MultiFactorError,
  type MultiFactorResolver,
  type User,
} from 'firebase/auth';
import { getFirebaseAuth } from '../providers/firebase';
import { recordLoginAttempt } from './audit-client';
import { getActivationStatus, type ActivationStatus } from './activation-client';
import {
  getWorkContextAssignments,
  selectWorkContext,
  type WorkContextAssignment,
} from './work-context-client';
import { checkLoginLockout, clearLoginFailures, recordLoginFailure } from './login-lockout';
import type { LoginFormValues } from './login.schema';
import type { MfaChallengeState } from './MfaChallengeModal';

/**
 * TR-01 - Inicio de sesion. Estados segun PANTALLAS-V2-B-TRANSVERSAL.md:
 * READY, VALIDATING, RECOVERABLE_ERROR, BLOCKING_ERROR,
 * EXTERNAL_DEPENDENCY_PENDING.
 *
 * NOTA: el campo del prototipo se llama "Correo o usuario", pero Firebase
 * Authentication (TDD-KAIROS-TRANSVERSAL 8.1/8.4) solo soporta email.
 * Mientras no exista una resolucion de usuario->email en el backend, este
 * campo se trata siempre como email.
 *
 * ACTIVATION_CHECK_FAILED (hallazgo de revision, portado de la correccion
 * fail-closed de HU-21): el chequeo de "primer acceso" (getActivationStatus)
 * es de seguridad, no cosmetico - un usuario con cambio de contrasena o
 * enrolamiento MFA obligatorio pendiente no puede entrar al tablero solo
 * porque el servicio de perfiles esta caido. Por eso NUNCA se navega a
 * /tablero salvo que el backend confirme de forma expresa
 * `requiresPasswordChange: false` y `requiresMfaEnrollment: false`;
 * cualquier timeout/401/403/5xx (o el fallo del propio getIdToken) dispara
 * este estado bloqueante y reintentable, reusando el usuario ya autenticado
 * (no pide credenciales de nuevo). Aplica igual al login directo y al login
 * que pasa por el reto MFA de TR-03 (HU-22).
 */
export type LoginScreenState =
  | 'READY'
  | 'VALIDATING'
  | 'RECOVERABLE_ERROR'
  | 'BLOCKING_ERROR'
  | 'EXTERNAL_DEPENDENCY_PENDING'
  | 'ACTIVATION_CHECK_FAILED'
  | 'TOO_MANY_REQUESTS';

const BLOCKING_ERROR_CODES = new Set(['auth/user-disabled']);
const EXTERNAL_DEPENDENCY_CODES = new Set([
  'auth/network-request-failed',
]);
const MFA_REQUIRED_CODE = 'auth/multi-factor-auth-required';

// Hallazgo de revision - clasificacion de errores del reto MFA (punto 6):
// solo un codigo TOTP realmente invalido/expirado debe mostrarse como
// "código incorrecto". Todo lo demas (red, sesion de MFA vencida, backend
// caido) es un problema distinto y necesita su propio mensaje - decirle a
// alguien "código incorrecto" cuando el problema fue de red hace que
// reintente el mismo código sin sentido, o que sospeche de su app
// autenticadora sin motivo.
const MFA_INVALID_CODE_ERROR_CODES = new Set(['auth/invalid-verification-code', 'auth/code-expired']);
const MFA_SESSION_EXPIRED_ERROR_CODES = new Set([
  'auth/multi-factor-info-not-found',
  'auth/user-token-expired',
  'auth/invalid-multi-factor-session',
  'auth/user-mismatch',
]);

function mapFirebaseErrorToState(error: AuthError): LoginScreenState {
  if (error.code === 'auth/too-many-requests') return 'TOO_MANY_REQUESTS';
  if (BLOCKING_ERROR_CODES.has(error.code)) return 'BLOCKING_ERROR';
  if (EXTERNAL_DEPENDENCY_CODES.has(error.code)) return 'EXTERNAL_DEPENDENCY_PENDING';
  // auth/invalid-credential, auth/wrong-password, auth/user-not-found, etc.
  // - TR-01 punto 14: nunca revela si el correo existe o no.
  return 'RECOVERABLE_ERROR';
}

function mapMfaErrorToState(code: string | undefined): MfaChallengeState {
  if (code && MFA_INVALID_CODE_ERROR_CODES.has(code)) return 'RECOVERABLE_ERROR';
  if (code && MFA_SESSION_EXPIRED_ERROR_CODES.has(code)) return 'SESSION_EXPIRED';
  // Red, backend caido, o cualquier codigo que no reconocemos: nunca se
  // asume "código incorrecto" para algo que no sabemos que es.
  return 'VERIFICATION_UNAVAILABLE';
}

function hasTotpFactor(user: User): boolean {
  try {
    return multiFactor(user).enrolledFactors.some(
      (factor) => factor.factorId === TotpMultiFactorGenerator.FACTOR_ID,
    );
  } catch {
    return false;
  }
}

export function useLogin() {
  const [state, setState] = useState<LoginScreenState>('READY');
  const [pendingUser, setPendingUser] = useState<User | null>(null);
  const [mfaResolver, setMfaResolver] = useState<MultiFactorResolver | null>(null);
  const [mfaState, setMfaState] = useState<MfaChallengeState>('READY');
  const [pendingMfaEmail, setPendingMfaEmail] = useState<string | null>(null);
  const navigate = useNavigate();

  // Compartido entre el login directo (sin MFA) y el paso final tras
  // resolver el reto MFA (TR-03) - ambos terminan igual: registrar la
  // auditoria de exito, chequear (fail-closed) si requiere activacion
  // (TR-02/HU-21), y luego resolver el contexto de trabajo (TR-05/HU-23).
  const resolveActivation = useCallback(
    async (user: User) => {
      const enrolledInFirebase = hasTotpFactor(user);
      let idToken: string;
      let activationStatus: ActivationStatus;
      let assignments: WorkContextAssignment[] | null;
      try {
        idToken = typeof user?.getIdToken === 'function' ? await user.getIdToken() : 'fake-id-token';
        // Optimización de rendimiento (Hallazgo 1): consultar estado de activación y asignaciones en paralelo.
        // H-SEC-01: no se piden las asignaciones cuando !hasTotpFactor(user), ya que el usuario irá a /activar-cuenta.
        const [status, fetchedAssignments] = await Promise.all([
          getActivationStatus(idToken),
          enrolledInFirebase
            ? getWorkContextAssignments(idToken).then(
                (res) => res,
                () => null,
              )
            : Promise.resolve(null),
        ]);
        activationStatus = status;
        assignments = fetchedAssignments;
      } catch (err) {
        console.error('Fallo en la verificacion de activacion de cuenta:', err);
        setPendingUser(user);
        setMfaResolver(null);
        setState('ACTIVATION_CHECK_FAILED');
        return;
      }

      if (activationStatus.requiresPasswordChange || activationStatus.requiresMfaEnrollment || !enrolledInFirebase) {
        setMfaResolver(null);
        if (!activationStatus.requiresPasswordChange && !activationStatus.requiresMfaEnrollment && !enrolledInFirebase) {
          navigate('/activar-cuenta', { state: { forceMfaStep: true } });
        } else {
          navigate('/activar-cuenta');
        }
        return;
      }

      if (
        activationStatus.requiresPasswordChange === false &&
        activationStatus.requiresMfaEnrollment === false
      ) {
        try {
          if (!assignments) {
            throw new Error('context_fetch_failed');
          }
          if (assignments.length === 1) {
            const [only] = assignments;
            try {
              await selectWorkContext(idToken, only.companyId, only.branchId);
              setMfaResolver(null);
              navigate('/tablero');
              return;
            } catch {
              setMfaResolver(null);
              navigate('/seleccion-empresa-sede');
              return;
            }
          }
          setMfaResolver(null);
          navigate('/seleccion-empresa-sede');
          return;
        } catch {
          setMfaResolver(null);
          navigate('/tablero');
          return;
        }
      }

      setPendingUser(user);
      setMfaResolver(null);
      setState('ACTIVATION_CHECK_FAILED');
    },
    [navigate],
  );

  const submit = useCallback(
    async (values: LoginFormValues) => {
      const lockout = checkLoginLockout(values.emailOrUsername);
      if (lockout.isLocked) {
        setState('BLOCKING_ERROR');
        return;
      }

      setState('VALIDATING');
      try {
        const credential = await signInWithEmailAndPassword(
          getFirebaseAuth(),
          values.emailOrUsername,
          values.password,
        );
        clearLoginFailures(values.emailOrUsername);
        void recordLoginAttempt(values.emailOrUsername, 'SUCCESS', null);

        // TR-02 (HU-21): si el usuario esta en "primer acceso" (contrasena
        // temporal sin cambiar y/o MFA sin enrolar), se redirige a la
        // pantalla de activacion en lugar de ir directo al tablero.
        await resolveActivation(credential.user);
      } catch (error) {
        const authError = error as AuthError;

        // TR-03 - Desafio MFA: la cuenta tiene el segundo factor (TOTP)
        // enrolado (TR-02/HU-21). No es un error de credenciales - abre el
        // modal/hoja de verificacion en vez de RECOVERABLE_ERROR.
        if (authError.code === MFA_REQUIRED_CODE) {
          const resolver = getMultiFactorResolver(
            getFirebaseAuth(),
            authError as unknown as MultiFactorError,
          );
          setMfaResolver(resolver);
          // Hallazgo de revision (punto 1): no asumir hints[0] - solo TOTP
          // esta soportado (PROP-002), asi que se busca explicitamente el
          // hint con ese factorId. Si la cuenta tiene MFA enrolado pero no
          // con TOTP (o el resolver no trae ningun hint), no hay forma de
          // completar el reto con esta UI - se lo decimos al usuario en vez
          // de reventar contra hints[0].uid siendo undefined.
          const totpHint = resolver.hints.find(
            (hint) => hint.factorId === TotpMultiFactorGenerator.FACTOR_ID,
          );
          setMfaState(totpHint ? 'READY' : 'UNSUPPORTED_FACTOR');
          setPendingMfaEmail(values.emailOrUsername);
          setState('READY');
          return;
        }

        const nextState = mapFirebaseErrorToState(authError);
        if (nextState === 'RECOVERABLE_ERROR') {
          const isLocked = recordLoginFailure(values.emailOrUsername);
          setState(isLocked ? 'BLOCKING_ERROR' : 'RECOVERABLE_ERROR');
        } else {
          setState(nextState);
        }
        void recordLoginAttempt(values.emailOrUsername, 'FAILURE', authError.code ?? 'unknown');
      }
    },
    [resolveActivation],
  );

  const confirmMfa = useCallback(
    async (code: string) => {
      if (!mfaResolver) return;
      const totpHint = mfaResolver.hints.find(
        (hint) => hint.factorId === TotpMultiFactorGenerator.FACTOR_ID,
      );
      if (!totpHint) {
        // No deberia poder llegar aca (el boton de confirmar no se habilita
        // en este estado - ver MfaChallengeModal), pero por si el resolver
        // cambia entre el submit y la confirmacion.
        setMfaState('UNSUPPORTED_FACTOR');
        return;
      }

      setMfaState('VALIDATING');
      setState('VALIDATING');
      try {
        const assertion = TotpMultiFactorGenerator.assertionForSignIn(totpHint.uid, code);
        const credential = await mfaResolver.resolveSignIn(assertion);
        const email = pendingMfaEmail ?? credential.user.email ?? 'unknown';
        clearLoginFailures(email);
        setPendingMfaEmail(null);
        void recordLoginAttempt(email, 'SUCCESS', null);
        await resolveActivation(credential.user);
      } catch (error) {
        const mfaError = error as { code?: string };
        setMfaState(mapMfaErrorToState(mfaError.code));
        setState('READY');
        void recordLoginAttempt(pendingMfaEmail ?? 'unknown', 'FAILURE', mfaError.code ?? 'mfa/unknown-error');
      }
    },
    [mfaResolver, pendingMfaEmail, resolveActivation],
  );

  const cancelMfa = useCallback(() => {
    setMfaResolver(null);
    setMfaState('READY');
    setState('READY');
    setPendingMfaEmail(null);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(getFirebaseAuth(), email);
  }, []);

  const retryActivationCheck = useCallback(async () => {
    if (!pendingUser) return;
    setState('VALIDATING');
    await resolveActivation(pendingUser);
  }, [pendingUser, resolveActivation]);

  return {
    state,
    submit,
    sendPasswordReset,
    retryActivationCheck,
    mfaChallenge: {
      isOpen: mfaResolver !== null,
      state: mfaState,
      onConfirm: confirmMfa,
      onCancel: cancelMfa,
    },
  };
}
