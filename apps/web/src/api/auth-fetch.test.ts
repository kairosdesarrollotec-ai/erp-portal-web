import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { authenticatedFetch } from './auth-fetch';
import * as sessionExpiredModule from '../app/shared/session-expired';
import * as firebaseModule from '../app/providers/firebase';

describe('authenticatedFetch (O-56, Hallazgo 5: Refresco silencioso ante 401)', () => {
  const originalFetch = globalThis.fetch;
  let handleSessionExpiredSpy: ReturnType<typeof vi.spyOn>;
  let getFirebaseAuthSpy: ReturnType<typeof vi.spyOn>;
  let mockGetIdToken: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    handleSessionExpiredSpy = vi.spyOn(sessionExpiredModule, 'handleSessionExpired').mockImplementation(() => {});
    mockGetIdToken = vi.fn().mockResolvedValue('fresh-refreshed-token');
    getFirebaseAuthSpy = vi.spyOn(firebaseModule, 'getFirebaseAuth').mockReturnValue({
      currentUser: {
        getIdToken: mockGetIdToken,
      },
    } as unknown as ReturnType<typeof firebaseModule.getFirebaseAuth>);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('no llama a handleSessionExpired en respuestas exitosas (200)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(res.status).toBe(200);
    expect(handleSessionExpiredSpy).not.toHaveBeenCalled();
    expect(mockGetIdToken).not.toHaveBeenCalled();
  });

  it('ante un 401 por token expirado, intenta refresco silencioso (getIdToken(true)) y reintenta con nuevo header', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Token de autenticacion invalido o expirado.' }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }));
    globalThis.fetch = fetchMock;

    const res = await authenticatedFetch('/api/some-endpoint', {
      headers: { Authorization: 'Bearer old-expired-token' },
    });

    expect(mockGetIdToken).toHaveBeenCalledWith(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // En el segundo llamado, el header Authorization debe contener el nuevo token refrescado
    const secondCallInit = fetchMock.mock.calls[1][1] as RequestInit;
    const headers = new Headers(secondCallInit.headers);
    expect(headers.get('Authorization')).toBe('Bearer fresh-refreshed-token');

    // Al ser exitoso el reintento, no se cierra la sesión
    expect(res.status).toBe(200);
    expect(handleSessionExpiredSpy).not.toHaveBeenCalled();
  });

  it('si el reintento con token refrescado también da 401, redirige a sesión expirada (máximo 1 reintento)', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Token de autenticacion invalido o expirado.' }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 }));
    globalThis.fetch = fetchMock;

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(mockGetIdToken).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.status).toBe(401);
    expect(handleSessionExpiredSpy).toHaveBeenCalledTimes(1);
  });

  it('llama a handleSessionExpired si no hay usuario autenticado en Firebase', async () => {
    getFirebaseAuthSpy.mockReturnValue({ currentUser: null } as unknown as ReturnType<typeof firebaseModule.getFirebaseAuth>);
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(res.status).toBe(401);
    expect(handleSessionExpiredSpy).toHaveBeenCalledTimes(1);
    expect(mockGetIdToken).not.toHaveBeenCalled();
  });

  it('llama a handleSessionExpired si el refresco silencioso lanza una excepción', async () => {
    mockGetIdToken.mockRejectedValue(new Error('Firebase auth token refresh error'));
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(res.status).toBe(401);
    expect(handleSessionExpiredSpy).toHaveBeenCalledTimes(1);
  });

  it('si el 401 es por MFA (código MFA_REQUIRED o similar), NO cierra sesión ni entra en bucle', async () => {
    const mfaBody = JSON.stringify({ code: 'MFA_REQUIRED', detail: 'Segundo factor requerido' });
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(mfaBody, { status: 401 }));

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(res.status).toBe(401);
    expect(handleSessionExpiredSpy).not.toHaveBeenCalled();
    expect(mockGetIdToken).not.toHaveBeenCalled();
  });

  it('si el 401 es por MFA_RECENT_REQUIRED, NO cierra sesión', async () => {
    const mfaBody = JSON.stringify({ code: 'MFA_RECENT_REQUIRED', detail: 'Reautenticación MFA requerida' });
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(mfaBody, { status: 401 }));

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(res.status).toBe(401);
    expect(handleSessionExpiredSpy).not.toHaveBeenCalled();
    expect(mockGetIdToken).not.toHaveBeenCalled();
  });

  it('ante 401 real de backend por falta de token ("Falta el token de autenticacion.") intenta refresco y expira si persiste', async () => {
    const body = JSON.stringify({ statusCode: 401, message: 'Falta el token de autenticacion.', error: 'Unauthorized' });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(body, { status: 401 }))
      .mockResolvedValueOnce(new Response(body, { status: 401 }));
    globalThis.fetch = fetchMock;

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(res.status).toBe(401);
    expect(mockGetIdToken).toHaveBeenCalledTimes(1);
    expect(handleSessionExpiredSpy).toHaveBeenCalledTimes(1);
  });

  it('ante 401 real de backend por falta de token ("Falta el token de autenticacion."), renueva token silenciosamente y el reintento exitoso no expira sesión', async () => {
    const body = JSON.stringify({ statusCode: 401, message: 'Falta el token de autenticacion.', error: 'Unauthorized' });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(body, { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }));
    globalThis.fetch = fetchMock;

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(mockGetIdToken).toHaveBeenCalledWith(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.status).toBe(200);
    expect(handleSessionExpiredSpy).not.toHaveBeenCalled();
  });

  it('ante 401 real de backend por token inválido o expirado ("Token de autenticacion invalido o expirado."), renueva token silenciosamente y si persiste expira sesión', async () => {
    const body = JSON.stringify({ statusCode: 401, message: 'Token de autenticacion invalido o expirado.', error: 'Unauthorized' });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(body, { status: 401 }))
      .mockResolvedValueOnce(new Response(body, { status: 401 }));
    globalThis.fetch = fetchMock;

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(mockGetIdToken).toHaveBeenCalledWith(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.status).toBe(401);
    expect(handleSessionExpiredSpy).toHaveBeenCalledTimes(1);
  });

  it('cualquier 401 que no sea MFA intenta renovación silenciosa y reintento en vez de cortocircuitar a sesión expirada', async () => {
    const body = JSON.stringify({ message: 'Sesión cerrada por inactividad' });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(body, { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    globalThis.fetch = fetchMock;

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(mockGetIdToken).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(200);
    expect(handleSessionExpiredSpy).not.toHaveBeenCalled();
  });
});
