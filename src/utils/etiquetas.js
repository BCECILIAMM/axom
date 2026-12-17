// Etiquetas de los corredores (por ejemplo AXOM = atleta del programa ATP 360).
// El backend las guarda en MAYÚSCULAS; aquí usamos la misma regla para comparar.

// Quien tiene esta etiqueta aparece en Evaluaciones ATP 360.
export const ETIQUETA_AXOM = 'AXOM';

// "  axom " -> "AXOM"
export const normalizarEtiqueta = (texto) => (texto ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

export const tieneEtiqueta = (corredor, etiqueta) =>
  (corredor?.etiquetas ?? []).includes(normalizarEtiqueta(etiqueta));

// Quien entrena solo con ATP (no es del club actiVida): su app muestra únicamente ATP 360,
// sin rutinas, cuestionarios ni retos. Va junto con AXOM.
export const ETIQUETA_SOLO_ATP = 'SOLO ATP';

// Todas las etiquetas que ya se usan, para sugerirlas (AXOM y SOLO ATP siempre están).
export function etiquetasEnUso(corredores = []) {
  const todas = new Set([ETIQUETA_AXOM, ETIQUETA_SOLO_ATP]);
  for (const c of corredores) for (const e of c.etiquetas ?? []) todas.add(e);
  return [...todas];
}
