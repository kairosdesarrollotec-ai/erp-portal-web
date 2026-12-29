import { describe, it, expect } from 'vitest';
import {
  FIVI_KIT_ITEMS,
  FIVI_QUESTIONS,
  FIVI_VALUE_FIELDS,
  FIVI_KEYS_NUMBERS_FIELD,
  buildFiviData,
  emptyFiviForm,
  limaClock,
  validateFiviForm,
  type FiviForm,
} from './fivi-form';

function completeForm(): FiviForm {
  const form = emptyFiviForm();
  for (const x of FIVI_QUESTIONS) form.answers[x.key] = x.bad === 'SI' ? 'NO' : 'SI';
  for (const item of FIVI_KIT_ITEMS) form.kit[item.key] = 'SI';
  form.values = {
    kilometrajeActual: '45210',
    presionDelanteraIzquierda: '35',
    presionDelanteraDerecha: '35',
    presionPosteriorIzquierda: '34',
    presionPosteriorDerecha: '34',
    nivelCombustible: 'Tres cuartos',
    fraccionTanque: '3/4',
    [FIVI_KEYS_NUMBERS_FIELD.key]: '10, 11 y 12',
  };
  return form;
}

describe('FIVI VS.07 — estructura', () => {
  it('tiene 9 elementos de kit y 23 preguntas SI/NO', () => {
    expect(FIVI_KIT_ITEMS).toHaveLength(9);
    expect(FIVI_QUESTIONS).toHaveLength(23);
  });

  it('no reintroduce la lectura genérica de líneas de combustible', () => {
    expect(FIVI_VALUE_FIELDS.some((f) => /lineas|líneas/i.test(f.key + f.label))).toBe(false);
  });

  it('el formulario vacío no trae nada marcado', () => {
    const form = emptyFiviForm();
    expect(Object.values(form.answers).every((a) => a === '')).toBe(true);
    expect(Object.values(form.kit).every((a) => a === '')).toBe(true);
  });
});

describe('validateFiviForm', () => {
  it('acepta un formulario completo con respuestas buenas', () => {
    expect(validateFiviForm(completeForm())).toBeNull();
  });

  it('exige el kilometraje', () => {
    const form = completeForm();
    form.values.kilometrajeActual = '';
    expect(validateFiviForm(form)).toContain('kilometraje');
  });

  it('exige los números de llaves básicas solo si hay juego', () => {
    const form = completeForm();
    form.values[FIVI_KEYS_NUMBERS_FIELD.key] = '';
    expect(validateFiviForm(form)).toContain('números de llaves básicas');
    form.kit.llavesBasicas = 'NO';
    expect(validateFiviForm(form)).toBeNull();
  });

  it('exige observación cuando la respuesta es la mala', () => {
    const form = completeForm();
    form.answers.fugaFluidos = 'SI';
    expect(validateFiviForm(form)).toContain('fuga de fluidos');
    form.notes.fugaFluidos = 'Gotea aceite del cárter';
    expect(validateFiviForm(form)).toBeNull();
  });

  it('rechaza una presión que no es número', () => {
    const form = completeForm();
    form.values.presionDelanteraIzquierda = 'abc';
    expect(validateFiviForm(form)).toContain('número válido');
  });
});

describe('buildFiviData', () => {
  const startedAt = new Date('2026-12-28T15:00:00Z');
  const endedAt = new Date('2026-12-28T15:12:00Z');

  it('registra hora de inicio y fin (Lima) sin fecha escrita a mano', () => {
    const data = buildFiviData({ form: completeForm(), performedBy: 'PRUEBA Operador', startedAt, endedAt, odometerPhotoUrl: 'o.jpg', fuelPhotoUrl: 'f.jpg' });
    expect(data.horaInicioInspeccion).toBe('10:00');
    expect(data.horaFinInspeccion).toBe('10:12');
    expect(data.duracionMinutos).toBe(12);
    expect(data.responsable).toBe('PRUEBA Operador');
    expect(data.odometerPhotoUrl).toBe('o.jpg');
    expect(data).not.toHaveProperty('fechaInspeccion');
  });

  it('convierte kilometraje y presiones a número y guarda las observaciones por componente', () => {
    const form = completeForm();
    form.answers.aceiteAdecuado = 'NO';
    form.notes.aceiteAdecuado = 'Nivel bajo el mínimo';
    const data = buildFiviData({ form, performedBy: 'PRUEBA', startedAt, endedAt, odometerPhotoUrl: 'o', fuelPhotoUrl: 'f' });
    expect(data.kilometrajeActual).toBe(45210);
    expect(data.presionPosteriorDerecha).toBe(34);
    expect(data.observacionesComponentes).toEqual({ aceiteAdecuado: 'Nivel bajo el mínimo' });
  });

  it('un kit incompleto se agrega a las fallas para pasar al RIO', () => {
    const form = completeForm();
    form.kit.soga = 'NO';
    form.fallas = ['Rayón en puerta trasera', ''];
    const data = buildFiviData({ form, performedBy: 'PRUEBA', startedAt, endedAt, odometerPhotoUrl: 'o', fuelPhotoUrl: 'f' });
    expect(data.fallasLista).toEqual(['Rayón en puerta trasera', 'Kit incompleto: soga']);
  });
});

describe('limaClock', () => {
  it('usa UTC-5', () => {
    expect(limaClock(new Date('2026-12-28T03:30:00Z'))).toBe('22:30');
  });
});
