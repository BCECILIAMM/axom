// Comparar dos evaluaciones AXOM del mismo atleta: qué mejoró, qué empeoró y qué siguió igual.
//
// ESTE ARCHIVO ES IDÉNTICO en la app y en el Monitor:
//   app-corredores/src/comparar.js
//   administracion/src/components/evaluaciones/comparar.js
// Si cambias uno, copia el otro. Las pruebas de fuerza se reciben como parámetro
// porque cada proyecto tiene su propio catálogo.

// Las 4 cualidades que se califican con estrellas (0 a 5): más es mejor.
export const CUALIDADES = [
  { clave: 'base_aerobica', titulo: 'Base aeróbica' },
  { clave: 'tolerancia', titulo: 'Tolerancia al lactato' },
  { clave: 'vo2max', titulo: 'VO₂máx' },
  { clave: 'hyrox', titulo: 'Adaptación para HYROX' },
];

// En la fuerza casi siempre más es mejor. Menos es mejor en los tiempos (llegar antes
// a la fuerza pico) y en la asimetría entre lados.
const menosEsMejor = (campo) => campo.startsWith('tiempo') || campo === 'asimetria';

const esNumero = (n) => typeof n === 'number' && Number.isFinite(n);
const redondear = (n) => Math.round(n * 100) / 100;

// 'mejor' | 'peor' | 'igual', o null si falta alguno de los dos datos.
function tendencia(antes, ahora, menos = false) {
  if (!esNumero(antes) || !esNumero(ahora)) return null;
  const d = redondear(ahora - antes);
  if (d === 0) return 'igual';
  return (d < 0) === menos ? 'mejor' : 'peor';
}

// La evaluación anterior a `actual` (por fecha y, si es el mismo día, por número). null si es la primera.
export function anteriorDe(evaluaciones, actual) {
  const antes = (e) => e.fecha < actual.fecha || (e.fecha === actual.fecha && e.id < actual.id);
  return evaluaciones
    .filter((e) => e.id !== actual.id && antes(e))
    .sort((a, b) => (a.fecha === b.fecha ? b.id - a.id : a.fecha < b.fecha ? 1 : -1))[0] ?? null;
}

// Qué tan lejos queda un valor de su rango ideal (0 = dentro).
function fueraDelIdeal(valor, min, max) {
  if (esNumero(min) && valor < min) return min - valor;
  if (esNumero(max) && valor > max) return valor - max;
  return 0;
}

// Compara `antes` con `ahora`. Solo devuelve los datos que están en las dos.
export function compararEvaluaciones(antes, ahora, pruebasFuerza = []) {
  const items = [];

  // Umbral en segundos por km: menos segundos = más rápido = mejor.
  const ua = antes.lactato?.umbral_seg;
  const uh = ahora.lactato?.umbral_seg;
  const umbral = esNumero(ua) && esNumero(uh)
    ? { antes: ua, ahora: uh, segundos: Math.round(ua - uh), tendencia: tendencia(ua, uh, true) }
    : null;
  if (umbral) items.push(umbral);

  const ra = antes.resultado ?? {};
  const rh = ahora.resultado ?? {};
  const cualidades = CUALIDADES
    .map((c) => ({ ...c, antes: ra[c.clave], ahora: rh[c.clave], tendencia: tendencia(ra[c.clave], rh[c.clave]) }))
    .filter((c) => c.tendencia);
  items.push(...cualidades);

  const nivel = ra.nivel_general && rh.nivel_general ? { antes: ra.nivel_general, ahora: rh.nivel_general } : null;

  const fuerza = pruebasFuerza.map((p) => {
    const va = antes.fuerza?.[p.clave]?.valores ?? {};
    const vh = ahora.fuerza?.[p.clave]?.valores ?? {};
    const datos = p.campos
      .map((c) => {
        const t = tendencia(va[c.clave], vh[c.clave], menosEsMejor(c.clave));
        if (!t) return null;
        const diferencia = redondear(vh[c.clave] - va[c.clave]);
        // El % solo tiene sentido si antes no era 0 (y no en la asimetría, que ya es un %).
        const porcentaje = va[c.clave] && c.clave !== 'asimetria' ? Math.round((diferencia / Math.abs(va[c.clave])) * 100) : null;
        return { clave: c.clave, etiqueta: c.etiqueta, unidad: c.unidad, antes: va[c.clave], ahora: vh[c.clave], diferencia, porcentaje, tendencia: t };
      })
      .filter(Boolean);
    return { clave: p.clave, titulo: p.titulo, datos };
  }).filter((p) => p.datos.length);
  items.push(...fuerza.flatMap((p) => p.datos));

  // Técnica: mejora si quedó más cerca de su rango ideal. Se emparejan por nombre de la variable.
  const tecnica = (ahora.tecnica ?? [])
    .map((th) => {
      const ta = (antes.tecnica ?? []).find((t) => t.variable === th.variable);
      if (!ta || !esNumero(ta.valor) || !esNumero(th.valor)) return null;
      const min = th.ideal_min ?? ta.ideal_min;
      const max = th.ideal_max ?? ta.ideal_max;
      const conIdeal = esNumero(min) || esNumero(max);
      return {
        variable: th.variable,
        unidad: th.unidad ?? ta.unidad ?? '',
        antes: ta.valor,
        ahora: th.valor,
        enRango: conIdeal ? fueraDelIdeal(th.valor, min, max) === 0 : null,
        // Sin rango ideal no se puede decir si es mejor o peor
        tendencia: conIdeal ? tendencia(fueraDelIdeal(ta.valor, min, max), fueraDelIdeal(th.valor, min, max), true) : null,
      };
    })
    .filter(Boolean);
  items.push(...tecnica.filter((t) => t.tendencia));

  const contar = (t) => items.filter((i) => i.tendencia === t).length;
  return {
    umbral,
    cualidades,
    nivel,
    fuerza,
    tecnica,
    resumen: { mejor: contar('mejor'), peor: contar('peor'), igual: contar('igual'), total: items.length },
  };
}

// Números con signo, en el formato de México: 150 -> "+150", -0.5 -> "−0.5"
export function conSigno(n) {
  const texto = Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 2 });
  return n > 0 ? `+${texto}` : n < 0 ? `−${texto}` : texto;
}
export const numero = (n) => n.toLocaleString('es-MX', { maximumFractionDigits: 2 });

// Cómo se dice cada cambio en pantalla
export function textoUmbral(u) {
  if (u.segundos === 0) return 'Igual';
  return `${Math.abs(u.segundos)} s/km más ${u.segundos > 0 ? 'rápido' : 'lento'}`;
}
export const textoCualidad = (c) => (c.tendencia === 'igual' ? 'Igual' : conSigno(c.ahora - c.antes));
export function textoFuerza(d) {
  if (d.tendencia === 'igual') return 'Igual';
  return d.porcentaje !== null ? `${conSigno(d.porcentaje)} %` : `${conSigno(d.diferencia)} ${d.unidad}`;
}
export function textoTecnica(t) {
  if (t.tendencia === 'igual') return 'Igual';
  if (t.enRango) return 'Ya en rango';
  return t.tendencia === 'mejor' ? 'Más cerca del ideal' : 'Se alejó del ideal';
}
