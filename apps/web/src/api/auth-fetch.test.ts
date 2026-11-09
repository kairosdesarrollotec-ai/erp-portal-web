import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { authenticatedFetch } from './auth-fetch';
import * as sessionExpiredModule from '../app/shared/session-expired';

describe('authenticatedFetch (O-56)', () => {
  const originalFetch = globalThis.fetch;
  let handleSessionExpiredSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    handleSessionExpiredSpy = vi.spyOn(sessionExpiredModule, 'handleSessionExpired').mockImplementation(() => {});
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('llama a handleSessionExpired cuando la respuesta es 401', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(res.status).toBe(401);
    expect(handleSessionExpiredSpy).toHaveBeenCalledTimes(1);
  });

  it('no llama a handleSessionExpired en respuestas exitosas o distintos errores', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));

    const res = await authenticatedFetch('/api/some-endpoint');

    expect(res.status).toBe(200);
    expect(handleSessionExpiredSpy).not.toHaveBeenCalled();
  });
});
