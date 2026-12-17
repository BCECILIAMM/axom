// Catálogos y cuentas de las evaluaciones ATP 360.
// Lo usan la tabla del grupo (EvaluacionesView) y el editor (EvaluacionView).
// La app de corredores tiene una copia de lo que necesita en app-corredores/src/evaluacion.js:
// si cambias las zonas, las pruebas de fuerza o los perfiles, cámbialos allá también.

export const MOMENTOS = [
  { valor: 'inicio', etiqueta: 'Inicio' },
  { valor: 'mitad', etiqueta: 'Mitad' },
  { valor: 'final', etiqueta: 'Final' },
  { valor: 'extra', etiqueta: 'Extra' },
];
export const momentoDe = (valor) => MOMENTOS.find((m) => m.valor === valor) ?? MOMENTOS[0];

// Cómo califica ATP el umbral y el nivel general (prueba de lactato del grupo).
export const NIVELES_UMBRAL = ['Muy alto', 'Alto', 'Medio-alto', 'Medio', 'Bajo', 'No valorable'];
export const NIVELES_GENERALES = ['Excelente', 'Muy alto', 'Muy bueno', 'Bueno', 'En desarrollo', 'Test no válido'];
// Principal área de mejora a partir de la calificación del grupo:
// las cualidades con la calificación más baja (hasta 3), unidas con «+».
// El umbral se pasa a estrellas para compararlo con las demás.
const UMBRAL_EN_ESTRELLAS = { 'Muy alto': 5, Alto: 4, 'Medio-alto': 3.5, Medio: 3, Bajo: 2 };
export function areaDeMejora(r = {}) {
  if (r.nivel_general === 'Test no válido' || r.nivel_umbral === 'No valorable') return 'Repetir el test';
  const cualidades = [
    ['Umbral', UMBRAL_EN_ESTRELLAS[r.nivel_umbral]],
    ['Base aeróbica', r.base_aerobica],
    ['VO₂máx', r.vo2max],
    ['Tolerancia al lactato', r.tolerancia],
    ['Adaptación para HYROX', r.hyrox],
  ].filter(([, valor]) => valor > 0); // sin calificar no cuenta
  if (!cualidades.length) return '';
  const minimo = Math.min(...cualidades.map(([, valor]) => valor));
  // Todo en lo más alto: solo cuando ya están calificadas las 5 cualidades
  if (minimo >= 5) return cualidades.length === 5 ? 'Mantener lo logrado' : '';
  return cualidades.filter(([, valor]) => valor === minimo).slice(0, 3).map(([nombre]) => nombre).join(' + ');
}

// Prioridades de entrenamiento sugeridas con todo lo capturado (máximo 6).
//   Primero lo que necesita atención: fuerza en rojo, cualidades del lactato con 1–2 estrellas o umbral bajo.
//   Después lo que está en desarrollo: fuerza en amarillo, cualidades con 3 estrellas o umbral medio,
//   y los hallazgos de técnica fuera del rango ideal.
//   Con el mismo nivel va primero lo de calificación más baja; si empatan, motor → fuerza → técnica.
// La coach puede reordenarlas, cambiarles el texto o quitarlas.
const PRIORIDAD_CUALIDAD = {
  Umbral: 'Elevar el umbral',
  'Base aeróbica': 'Mejorar la base aeróbica',
  'VO₂máx': 'Potencia aeróbica (VO₂máx)',
  'Tolerancia al lactato': 'Tolerancia al lactato',
  'Adaptación para HYROX': 'Adaptación específica para HYROX',
};
const PRIORIDAD_FUERZA = {
  cmj: 'Fuerza y potencia en piernas',
  imtp: 'Fuerza en cadena posterior',
  pantorrilla: 'Fuerza en pantorrilla',
  agarre: 'Fuerza de agarre',
};
export function sugerirPrioridades(ev) {
  const r = ev?.resultado ?? {};
  if (r.nivel_general === 'Test no válido' || r.nivel_umbral === 'No valorable') {
    return ['Repetir la prueba de lactato'];
  }
  const candidatas = [];
  const agregar = (texto, nivel, puntaje) => candidatas.push({ texto, nivel, puntaje, orden: candidatas.length });

  // Motor (calificación de la prueba de lactato)
  const cualidades = [
    ['Umbral', UMBRAL_EN_ESTRELLAS[r.nivel_umbral]],
    ['Base aeróbica', r.base_aerobica],
    ['VO₂máx', r.vo2max],
    ['Tolerancia al lactato', r.tolerancia],
    ['Adaptación para HYROX', r.hyrox],
  ];
  for (const [nombre, valor] of cualidades) {
    if (!(valor > 0) || valor > 3.5) continue; // sin calificar o ya está bien
    agregar(PRIORIDAD_CUALIDAD[nombre], valor <= 2 ? 1 : 2, valor);
  }
  // Fuerza (perfil del semáforo)
  for (const p of PRUEBAS_FUERZA) {
    const perfil = ev?.fuerza?.[p.clave]?.perfil;
    if (perfil === 'atencion') agregar(PRIORIDAD_FUERZA[p.clave], 1, 2);
    else if (perfil === 'desarrollo') agregar(PRIORIDAD_FUERZA[p.clave], 2, 3);
  }
  // Técnica (hallazgos fuera del rango ideal)
  for (const t of ev?.tecnica ?? []) {
    if (t.variable?.trim() && dentroDelRango(t) === false) agregar(`Técnica de carrera: ${t.variable.trim().toLowerCase()}`, 2, 3);
  }

  return candidatas
    .sort((a, b) => a.nivel - b.nivel || a.puntaje - b.puntaje || a.orden - b.orden)
    .slice(0, 6)
    .map((c) => c.texto);
}

// Color de la etiqueta del nivel general (Tag de PrimeVue).
export function colorNivelGeneral(nivel) {
  if (['Excelente', 'Muy alto', 'Muy bueno'].includes(nivel)) return 'success';
  if (['Bueno', 'En desarrollo'].includes(nivel)) return 'warn';
  if (nivel === 'Test no válido') return 'danger';
  return 'secondary';
}

// Perfil de cada prueba de fuerza (semáforo del reporte de Strengthouse).
export const PERFILES = [
  { valor: 'bien', etiqueta: 'Bien entrenado', color: 'success' },
  { valor: 'desarrollo', etiqueta: 'En desarrollo', color: 'warn' },
  { valor: 'atencion', etiqueta: 'Atención', color: 'danger' },
];
export const perfilDe = (valor) => PERFILES.find((p) => p.valor === valor);

// Las 4 pruebas de fuerza y sus datos (mismas claves que el backend).
export const PRUEBAS_FUERZA = [
  {
    clave: 'cmj',
    titulo: 'Salto · potencia de piernas',
    prueba: 'Countermovement Jump (CMJ)',
    campos: [
      { clave: 'altura_cm', etiqueta: 'Altura', unidad: 'cm' },
      { clave: 'rsi', etiqueta: 'RSI modificado', unidad: 'm/s' },
      { clave: 'potencia', etiqueta: 'Potencia pico', unidad: 'W' },
    ],
  },
  {
    clave: 'imtp',
    titulo: 'Cadena posterior',
    prueba: 'Isometric Mid Thigh Pull (IMTP)',
    campos: [
      { clave: 'fuerza_n', etiqueta: 'Fuerza pico', unidad: 'N' },
      { clave: 'tiempo_s', etiqueta: 'Tiempo a fuerza pico', unidad: 's' },
      { clave: 'rfd', etiqueta: 'RFD 200 ms', unidad: 'N/s' },
    ],
  },
  {
    clave: 'pantorrilla',
    titulo: 'Pantorrilla',
    prueba: 'Isometric Seated Calf Raise',
    campos: [
      { clave: 'fuerza_n', etiqueta: 'Fuerza vertical pico', unidad: 'N' },
      { clave: 'tiempo_s', etiqueta: 'Tiempo a fuerza pico', unidad: 's' },
      { clave: 'rfd', etiqueta: 'RFD 200 ms', unidad: 'N/s' },
    ],
  },
  {
    clave: 'agarre',
    titulo: 'Agarre',
    prueba: 'Handgrip',
    campos: [
      { clave: 'izq_n', etiqueta: 'Izquierda', unidad: 'N' },
      { clave: 'der_n', etiqueta: 'Derecha', unidad: 'N' },
      { clave: 'asimetria', etiqueta: 'Asimetría', unidad: '%' },
      { clave: 'tiempo_izq_s', etiqueta: 'Tiempo izquierda', unidad: 's' },
      { clave: 'tiempo_der_s', etiqueta: 'Tiempo derecha', unidad: 's' },
    ],
  },
];

// Hallazgos de técnica de carrera que ya usa ATP, con su rango ideal.
export const HALLAZGOS_TECNICA = [
  { variable: 'Pronación · pie izquierdo', ideal_min: -5, ideal_max: 5 },
  { variable: 'Pronación · pie derecho', ideal_min: -5, ideal_max: 5 },
  { variable: 'Rodilla · pierna izquierda', ideal_min: -3, ideal_max: 3 },
  { variable: 'Rodilla · pierna derecha', ideal_min: -3, ideal_max: 3 },
  { variable: 'Posición del brazo', ideal_min: 75, ideal_max: 85 },
  { variable: 'Sobrezancada', ideal_min: -10, ideal_max: 10 },
];

// ¿El valor quedó dentro del rango ideal? null si falta algún dato.
export function dentroDelRango({ valor, ideal_min: min, ideal_max: max }) {
  if (valor === null || valor === undefined) return null;
  if (min !== null && min !== undefined && valor < min) return false;
  if (max !== null && max !== undefined && valor > max) return false;
  return min !== null || max !== null ? true : null;
}

// ---- Ritmos ----
// Los ritmos se guardan en segundos por km: 4:35 min/km -> 275.
export function ritmoATexto(segundos) {
  if (!Number.isFinite(segundos)) return '';
  const s = Math.round(segundos);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
// "4:35" -> 275. Devuelve null si no es un ritmo válido.
export function textoARitmo(texto) {
  const partes = /^\s*(\d{1,2}):([0-5]\d)\s*$/.exec(texto ?? '');
  return partes ? Number(partes[1]) * 60 + Number(partes[2]) : null;
}
// km/h -> segundos por km (12 km/h -> 300 = 5:00 min/km)
export const kmhARitmo = (kmh) => (kmh > 0 ? 3600 / kmh : null);
// Tiempo de una distancia a un ritmo: 1000 m a 4:20 -> "4:20"; 200 m -> "52 s"
export function tiempoDistancia(metros, segundosKm) {
  if (!metros || !segundosKm) return '';
  const total = Math.round((metros / 1000) * segundosKm);
  return total < 60 ? `${total} s` : ritmoATexto(total);
}

// Las 5 zonas por ritmo, como en el reporte de Eduardo: cada zona es un % de la
// velocidad del umbral (Z4 = 95–100 %). Con umbral 4:35 salen exactamente sus zonas:
// Z1 5:44–6:07 · Z2 5:06–5:44 · Z3 4:49–5:06 · Z4 4:35–4:49 · Z5 más rápido de 4:35.
export const ZONAS_RITMO = [
  { zona: 'Z1', nombre: 'Recuperación', desde: 0.75, hasta: 0.8, color: '#cfe0f5' },
  { zona: 'Z2', nombre: 'Aeróbico', desde: 0.8, hasta: 0.9, color: '#86b6ef' },
  { zona: 'Z3', nombre: 'Tempo', desde: 0.9, hasta: 0.95, color: '#2a78d6' },
  { zona: 'Z4', nombre: 'Umbral', desde: 0.95, hasta: 1, color: '#104281' },
  { zona: 'Z5', nombre: 'Intenso', desde: 1, hasta: null, color: '#0b0c0e' },
];
export function zonasDeUmbral(umbralSeg) {
  if (!umbralSeg) return [];
  return ZONAS_RITMO.map((z) => ({
    ...z,
    // Más rápido primero: "5:44–6:07"
    texto: z.hasta === null
      ? `más rápido de ${ritmoATexto(umbralSeg)}`
      : `${ritmoATexto(umbralSeg / z.hasta)}–${ritmoATexto(umbralSeg / z.desde)}`,
  }));
}

// Sugerencia de ritmos de pista: la misma diferencia contra el umbral que usó ATP
// en el reporte de Eduardo (umbral 4:35 -> 1000 m a 4:20, 15 s más rápido).
// La coach la puede cambiar después; es solo un punto de partida.
const DIFERENCIAS_PISTA = [
  [200, 30, 25], [400, 25, 20], [500, 23, null], [600, 20, null],
  [800, 17, null], [1000, 15, null], [1200, 13, null], [1600, 10, null],
];
export function sugerirPista(umbralSeg) {
  return DIFERENCIAS_PISTA.map(([distancia_m, a, b]) => ({
    distancia_m,
    min_seg: umbralSeg - a,
    max_seg: b === null ? null : umbralSeg - b,
  }));
}

// Una evaluación con todas sus secciones vacías (para el editor).
export function completar(e) {
  const fuerza = {};
  for (const p of PRUEBAS_FUERZA) {
    const guardada = e.fuerza?.[p.clave] ?? {};
    fuerza[p.clave] = {
      valores: Object.fromEntries(p.campos.map((c) => [c.clave, guardada.valores?.[c.clave] ?? null])),
      perfil: guardada.perfil ?? null,
      recomendacion: guardada.recomendacion ?? '',
    };
  }
  return {
    fecha: e.fecha,
    momento: e.momento,
    objetivo: e.objetivo ?? '',
    lactato: {
      escalones: e.lactato?.escalones ?? [],
      umbral_seg: e.lactato?.umbral_seg ?? null,
      interpretacion: e.lactato?.interpretacion ?? '',
    },
    resultado: {
      base_aerobica: null, tolerancia: null, vo2max: null, hyrox: null,
      nivel_umbral: null, nivel_general: null, area_mejora: '',
      ...e.resultado,
    },
    pista: e.pista ?? [],
    fuerza,
    tecnica: e.tecnica ?? [],
    prioridades: e.prioridades ?? [],
  };
}

// ★★★☆☆ para la tabla del grupo (null -> guion)
export const estrellas = (n) => (n === null || n === undefined ? '—' : '★'.repeat(n) + '☆'.repeat(5 - n));
