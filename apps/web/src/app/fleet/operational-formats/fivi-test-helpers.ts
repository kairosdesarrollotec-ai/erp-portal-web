import { fireEvent, screen } from '@testing-library/react';
import { FIVI_KEYS_NUMBERS_FIELD, FIVI_KIT_ITEMS, FIVI_QUESTIONS, FIVI_VALUE_FIELDS } from './fivi-form';

/** Valores válidos para los campos escritos del FIVI. */
const FIVI_TEST_VALUES: Record<string, string> = {
  kilometrajeActual: '45210',
  presionDelanteraIzquierda: '35',
  presionDelanteraDerecha: '35',
  presionPosteriorIzquierda: '35',
  presionPosteriorDerecha: '35',
  nivelCombustible: 'Tres cuartos',
  fraccionTanque: '3/4',
};

/** Marca cada elemento del kit del FIVI; `missing` lista las etiquetas que se marcan en NO. */
export function markFiviKit(missing: string[] = []) {
  for (const item of FIVI_KIT_ITEMS) {
    fireEvent.click(screen.getByLabelText(`${item.label}: ${missing.includes(item.label) ? 'NO' : 'SI'}`));
  }
}

/** Responde las preguntas SI/NO con la respuesta «buena»; `bad` lista las claves que se marcan con la «mala». */
export function answerFiviQuestions(bad: string[] = []) {
  for (const q of FIVI_QUESTIONS) {
    const good = q.bad === 'SI' ? 'NO' : 'SI';
    fireEvent.click(screen.getByLabelText(`${q.label}: ${bad.includes(q.key) ? q.bad : good}`));
  }
}

/** Escribe los campos de valor obligatorios (kilometraje, presiones, combustible y números de llaves si aplica). */
export function fillFiviValues() {
  for (const field of FIVI_VALUE_FIELDS.filter((f) => f.required)) {
    fireEvent.change(screen.getByLabelText(field.label), { target: { value: FIVI_TEST_VALUES[field.key] } });
  }
  const keys = screen.queryByLabelText(FIVI_KEYS_NUMBERS_FIELD.label);
  if (keys) fireEvent.change(keys, { target: { value: '10, 11 y 12' } });
}

/** Completa todo el FIVI (kit, preguntas y valores) con respuestas «buenas». No incluye responsable ni fotos. */
export function completeFivi(opts: { kitMissing?: string[]; bad?: string[] } = {}) {
  markFiviKit(opts.kitMissing);
  answerFiviQuestions(opts.bad);
  fillFiviValues();
}

/** Responsable y fotos obligatorias del FIVI. */
export function fillFiviPhotosAndResponsible(responsible: string) {
  fireEvent.change(screen.getByLabelText(/Responsable \/ Verificador/i), { target: { value: responsible } });
  fireEvent.change(screen.getByLabelText(/Foto del odómetro/i), { target: { files: [new File(['x'], 'odo.jpg', { type: 'image/jpeg' })] } });
  fireEvent.change(screen.getByLabelText(/Foto del nivel de combustible/i), { target: { files: [new File(['x'], 'fuel.jpg', { type: 'image/jpeg' })] } });
}
