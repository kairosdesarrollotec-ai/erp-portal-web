import { describe, it, expect, vi, afterEach } from "vitest";
import {
  MIN_CHECKLIST_VIDEO_SECONDS,
  formatVideoDuration,
  measureChecklistVideoDuration,
  measureOptionalVideoDuration,
  normalizeDurationSeconds,
  readVideoDuration,
  validateChecklistVideoDuration,
} from "./video-duration";

const file = new File(["x"], "v.mp4", { type: "video/mp4" });

/** Video falso: dispara el evento indicado al asignar src. */
function fakeVideo(behavior: { duration?: number; event?: "loadedmetadata" | "error" | "none" }) {
  const video = {
    preload: "",
    muted: false,
    duration: behavior.duration ?? NaN,
    currentTime: 0,
    onloadedmetadata: null as null | (() => void),
    ondurationchange: null as null | (() => void),
    onerror: null as null | (() => void),
    removeAttribute: vi.fn(),
    load: vi.fn(),
    set src(_v: string) {
      if (behavior.event === "error") queueMicrotask(() => video.onerror?.());
      else if (behavior.event !== "none") queueMicrotask(() => video.onloadedmetadata?.());
    },
  };
  return video as unknown as HTMLVideoElement;
}

describe("video-duration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("el mínimo del checklist es 300 s", () => {
    expect(MIN_CHECKLIST_VIDEO_SECONDS).toBe(300);
  });

  it("formatea m:ss", () => {
    expect(formatVideoDuration(130)).toBe("2:10");
    expect(formatVideoDuration(300)).toBe("5:00");
    expect(formatVideoDuration(59.9)).toBe("0:59");
  });

  describe("validateChecklistVideoDuration", () => {
    it("acepta exactamente 300 s y más", async () => {
      expect(await validateChecklistVideoDuration(file, async () => 300)).toBeNull();
      expect(await validateChecklistVideoDuration(file, async () => 360)).toBeNull();
    });
    it("rechaza menos de 300 s con mensaje en español", async () => {
      expect(await validateChecklistVideoDuration(file, async () => 130)).toBe("El video dura 2:10; el mínimo es 5:00. Grábalo de nuevo.");
      expect(await validateChecklistVideoDuration(file, async () => 299)).toContain("el mínimo es 5:00");
    });
    it("rechaza si no se pudo leer la duración", async () => {
      expect(await validateChecklistVideoDuration(file, async () => null)).toMatch(/No pudimos leer la duración/);
      expect(await validateChecklistVideoDuration(file, async () => Number.NaN)).toMatch(/No pudimos leer la duración/);
    });
  });

  describe("measureChecklistVideoDuration / measureOptionalVideoDuration (W7)", () => {
    it("redondea a entero >= 0 y descarta valores inválidos o negativos", () => {
      expect(normalizeDurationSeconds(299.6)).toBe(300);
      expect(normalizeDurationSeconds(300.4)).toBe(300);
      expect(normalizeDurationSeconds(0)).toBe(0);
      expect(normalizeDurationSeconds(-5)).toBeUndefined();
      expect(normalizeDurationSeconds(Number.NaN)).toBeUndefined();
      expect(normalizeDurationSeconds(null)).toBeUndefined();
    });

    it("devuelve durationSeconds redondeado cuando el video del checklist cumple >= 5:00", async () => {
      expect(await measureChecklistVideoDuration(file, async () => 300.4)).toEqual({
        error: null,
        durationSeconds: 300,
      });
      expect(await measureChecklistVideoDuration(file, async () => 361.8)).toEqual({
        error: null,
        durationSeconds: 362,
      });
    });

    it("rechaza videos de checklist menores a 5:00 sin devolver durationSeconds", async () => {
      const res = await measureChecklistVideoDuration(file, async () => 120);
      expect(res.error).toContain("el mínimo es 5:00");
      expect(res.durationSeconds).toBeUndefined();
    });

    it("measureOptionalVideoDuration permite videos cortos (ej. alcoholímetro de 30 s) y no falla si es ilegible", async () => {
      expect(await measureOptionalVideoDuration(file, async () => 29.7)).toBe(30);
      expect(await measureOptionalVideoDuration(file, async () => null)).toBeUndefined();
    });
  });

  describe("readVideoDuration", () => {
    function mockUrl() {
      const create = vi.fn(() => "blob:fake");
      const revoke = vi.fn();
      vi.stubGlobal("URL", { createObjectURL: create, revokeObjectURL: revoke });
      return { create, revoke };
    }

    it("devuelve la duración al cargar metadatos y libera el objeto", async () => {
      const { revoke } = mockUrl();
      const seconds = await readVideoDuration(file, { createVideo: () => fakeVideo({ duration: 321, event: "loadedmetadata" }) });
      expect(seconds).toBe(321);
      expect(revoke).toHaveBeenCalledWith("blob:fake");
    });

    it("devuelve null si el navegador no puede leer el archivo", async () => {
      const { revoke } = mockUrl();
      expect(await readVideoDuration(file, { createVideo: () => fakeVideo({ event: "error" }) })).toBeNull();
      expect(revoke).toHaveBeenCalledWith("blob:fake");
    });

    it("devuelve null si la duración no es finita (NaN)", async () => {
      mockUrl();
      expect(await readVideoDuration(file, { createVideo: () => fakeVideo({ duration: NaN, event: "loadedmetadata" }) })).toBeNull();
    });

    it("devuelve null al agotarse el tiempo de espera y libera el objeto", async () => {
      vi.useFakeTimers();
      try {
        const { revoke } = mockUrl();
        const pending = readVideoDuration(file, { timeoutMs: 50, createVideo: () => fakeVideo({ event: "none" }) });
        await vi.advanceTimersByTimeAsync(60);
        expect(await pending).toBeNull();
        expect(revoke).toHaveBeenCalledWith("blob:fake");
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
