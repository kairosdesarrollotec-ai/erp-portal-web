/**
 * D3: Guía de toma fotográfica por zona del vehículo (orientación al operador en checklists).
 * Aplica tanto a la entrega (Stage4ChecklistScreen) como a la devolución (ChecklistScreen).
 */
export const ZONE_PHOTO_GUIDES: Record<string, string> = {
  FRONTAL:
    'Parachoques delantero, capó, faros principales y neblineros, parabrisas, placa y toma a 45° de esquinas delanteras.',
  LATERAL_IZQUIERDO:
    'Puertas izquierdas, manijas, espejos laterales, aros y llantas delantera/trasera izquierdas, guardafangos y estribos.',
  LATERAL_DERECHO:
    'Puertas derechas, manijas, espejos laterales, aros y llantas delantera/trasera derechas, guardafangos y estribos.',
  POSTERIOR:
    'Parachoques posterior, compuerta/maletera, faros posteriores, placa, llanta de repuesto y kit de emergencia.',
  INTERIOR:
    'Salón completo, tapicería de asientos, tablero con odómetro e indicadores encendidos, timón, climatizador y techo.',
};

/**
 * Mínimo de fotos obligatorias por zona para completar las 35 fotos del checklist.
 * Aplica en Entrega y Devolución (Frontal: 5, Laterales: 8 c/u, Posterior: 6, Interior: 8 = 35 total).
 */
export const ZONE_PHOTO_MINIMUMS: Record<string, number> = {
  FRONTAL: 5,
  LATERAL_IZQUIERDO: 8,
  LATERAL_DERECHO: 8,
  POSTERIOR: 6,
  INTERIOR: 8,
};
