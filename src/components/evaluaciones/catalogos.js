// Catálogos y cuentas de las evaluaciones ATP 360.
// Lo usan la tabla del grupo (EvaluacionesView) y el editor (EvaluacionView).
// La app de atletas (axom-app) tiene una copia de lo que necesita en axom-app/src/evaluacion.js:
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

// ---- Zonas ----
// Dos modelos:
//  · 'friel' (el de ahora): las 7 zonas de Joe Friel por ritmo y por FC, con los mismos
//    porcentajes y redondeos del Excel de ATP (material/AXOM_lactato_Friel_corregido.xlsx),
//    que a su vez copian la captura de TrainingPeaks.
//  · 'atp5' (el de antes): 5 zonas por ritmo, cada una un % de la velocidad del umbral
//    (Z4 = 95–100 %). Lo conservan las evaluaciones que se guardaron antes del cambio.
export const MODELOS_ZONAS = [
  { valor: 'friel', etiqueta: 'Friel · 7 zonas' },
  { valor: 'atp5', etiqueta: 'ATP · 5 zonas' },
];

// Redondeos de Excel sin errores de coma flotante (264.48000001 -> 264.48)
const limpio = (x) => Math.round(x * 1e6) / 1e6;
const REDONDEA = (x) => Math.round(limpio(x));
const HACIA_ARRIBA = (x) => Math.ceil(limpio(x));
const HACIA_ABAJO = (x) => Math.floor(limpio(x));

// Friel. Ritmo: % del ritmo umbral (más alto = más lento). FC: % de la FC umbral.
//   rapido/lento: límites del ritmo en s/km (null = sin límite)
//   fcDesde/fcHasta: límites de pulso en ppm (null = sin límite)
export const ZONAS_FRIEL = [
  { zona: 'Z1', nombre: 'Recuperación', porcentaje: '> 129 %', color: '#e9e3d3' },
  { zona: 'Z2', nombre: 'Aeróbico', porcentaje: '114–129 %', color: '#e3c06a' },
  { zona: 'Z3', nombre: 'Tempo', porcentaje: '106–114 %', color: '#c9952e' },
  { zona: 'Z4', nombre: 'Subumbral', porcentaje: '100–106 %', color: '#9466f0' },
  { zona: 'Z5a', nombre: 'Umbral', porcentaje: '97–100 %', color: '#5b21d6' },
  { zona: 'Z5b', nombre: 'Capacidad aeróbica', porcentaje: '90–97 %', color: '#3d1691' },
  { zona: 'Z5c', nombre: 'Potencia anaeróbica', porcentaje: '< 90 %', color: '#0b0c0e' },
];
export function zonasFriel(umbralSeg, fcUmbral) {
  const T = Number.isFinite(umbralSeg) && umbralSeg > 0 ? Math.round(umbralSeg) : null;
  const F = Number.isFinite(fcUmbral) && fcUmbral > 0 ? fcUmbral : null;
  if (!T && !F) return [];
  // Límites de ritmo, de lento a rápido (columna «Ritmo rápido» del Excel)
  const r = T ? [REDONDEA(T * 1.29), HACIA_ARRIBA(T * 1.14), REDONDEA(T * 1.06), REDONDEA(T), REDONDEA(T * 0.97), HACIA_ABAJO(T * 0.9)] : [];
  // Límites de FC: donde empieza cada zona de Z2 a Z5c
  const f = F ? [0.85, 0.9, 0.95, 1, 1.03, 1.07].map((p) => HACIA_ARRIBA(F * p)) : [];
  return ZONAS_FRIEL.map((z, i) => {
    const lento = T ? (i === 0 ? null : r[i - 1]) : null;
    const rapido = T ? (i === 6 ? null : r[i]) : null;
    const fcDesde = F ? (i === 0 ? null : f[i - 1]) : null;
    const fcHasta = F ? (i === 6 ? null : f[i] - 1) : null;
    let texto = '';
    if (T) {
      if (lento === null) texto = `más lento de ${ritmoATexto(rapido)}`;
      else if (rapido === null) texto = `más rápido de ${ritmoATexto(lento)}`;
      else texto = `${ritmoATexto(rapido)}–${ritmoATexto(lento)}`;
    }
    let textoFc = '';
    if (F) {
      if (fcDesde === null) textoFc = `hasta ${fcHasta}`;
      else if (fcHasta === null) textoFc = `${fcDesde} o más`;
      else textoFc = `${fcDesde}–${fcHasta}`;
    }
    return { ...z, rapido, lento, fcDesde, fcHasta, texto, textoFc };
  });
}

// ATP 5 zonas (modelo anterior). Con umbral 4:35 salen exactamente las del reporte de Eduardo:
// Z1 5:44–6:07 · Z2 5:06–5:44 · Z3 4:49–5:06 · Z4 4:35–4:49 · Z5 más rápido de 4:35.
export const ZONAS_RITMO = [
  { zona: 'Z1', nombre: 'Recuperación', desde: 0.75, hasta: 0.8, color: '#e9e3d3' },
  { zona: 'Z2', nombre: 'Aeróbico', desde: 0.8, hasta: 0.9, color: '#e3c06a' },
  { zona: 'Z3', nombre: 'Tempo', desde: 0.9, hasta: 0.95, color: '#c9952e' },
  { zona: 'Z4', nombre: 'Umbral', desde: 0.95, hasta: 1, color: '#5b21d6' },
  { zona: 'Z5', nombre: 'Intenso', desde: 1, hasta: null, color: '#0b0c0e' },
];
function zonasAtp5(umbralSeg) {
  if (!umbralSeg) return [];
  return ZONAS_RITMO.map((z) => ({
    ...z,
    textoFc: '',
    // Más rápido primero: "5:44–6:07"
    texto: z.hasta === null
      ? `más rápido de ${ritmoATexto(umbralSeg)}`
      : `${ritmoATexto(umbralSeg / z.hasta)}–${ritmoATexto(umbralSeg / z.desde)}`,
  }));
}

// Las zonas de una prueba de lactato, según su modelo.
export function zonasDeLactato(lactato = {}) {
  return lactato.modelo_zonas === 'friel'
    ? zonasFriel(lactato.umbral_seg, lactato.fc_umbral)
    : zonasAtp5(lactato.umbral_seg);
}
// Compatibilidad: solo ritmo, modelo anterior.
export const zonasDeUmbral = (umbralSeg) => zonasAtp5(umbralSeg);

// ---- Escala de esfuerzo de Borg (1–10), como el póster de AXOM ----
// Semáforo: verde = zona suave / recuperación (1–4), amarillo = zona de trabajo (5–7),
// rojo = zona muy intensa (8–10). Con medios (6.5) cuenta el nivel de abajo.
export const ZONAS_BORG = {
  verde: { nombre: 'Zona suave / recuperación', rango: '1–4' },
  amarillo: { nombre: 'Zona de trabajo', rango: '5–7' },
  rojo: { nombre: 'Zona muy intensa', rango: '8–10' },
};
export const ESCALA_BORG = [
  { nivel: 10, nombre: 'Esfuerzo máximo', descripcion: 'No puedo mantenerlo, solo por pocos segundos.', zona: 'rojo' },
  { nivel: 9, nombre: 'Muy alto', descripcion: 'Esfuerzo muy intenso, casi al límite.', zona: 'rojo' },
  { nivel: 8, nombre: 'Alto', descripcion: 'Respiro muy agitado, cuesta hablar.', zona: 'rojo' },
  { nivel: 7, nombre: 'Fuerte', descripcion: 'Esfuerzo demandante, hablo en frases cortas.', zona: 'amarillo' },
  { nivel: 6, nombre: 'Moderado-alto', descripcion: 'Exigente, pero aún lo sostengo.', zona: 'amarillo' },
  { nivel: 5, nombre: 'Moderado', descripcion: 'Respiro más profundo, puedo hablar.', zona: 'amarillo' },
  { nivel: 4, nombre: 'Cómodo', descripcion: 'Esfuerzo controlado, puedo conversar.', zona: 'verde' },
  { nivel: 3, nombre: 'Suave', descripcion: 'Movimiento ligero, sin gran fatiga.', zona: 'verde' },
  { nivel: 2, nombre: 'Muy suave', descripcion: 'Esfuerzo mínimo, me siento relajado/a.', zona: 'verde' },
  { nivel: 1, nombre: 'Reposo / muy ligero', descripcion: 'Casi sin esfuerzo, desplazamiento muy fácil.', zona: 'verde' },
];
// 6.5 -> nivel 6 (amarillo). Fuera de 0–10 o vacío -> null. 0 cuenta como reposo.
export function borgDe(valor) {
  if (!Number.isFinite(valor) || valor < 0 || valor > 10) return null;
  const nivel = Math.max(1, Math.floor(valor));
  return ESCALA_BORG.find((b) => b.nivel === nivel) ?? null;
}

// ---- Curva de lactato (las cuentas del Excel) ----
// Valor de `campo` (kmh o fc) donde la curva cruza `corte` mmol/L, con interpolación lineal
// entre las dos tomas que lo rodean. Sin extrapolar: si la curva no cruza el corte, null.
// Se usa el primer cruce, igual que la fórmula anidada del Excel.
export function interpolarAlCorte(escalones, corte, campo = 'kmh') {
  const tomas = (escalones ?? []).filter((e) => Number.isFinite(e.mmol) && Number.isFinite(e[campo]));
  for (let i = 0; i < tomas.length - 1; i++) {
    const a = tomas[i];
    const b = tomas[i + 1];
    if (a.mmol <= corte && b.mmol >= corte && b.mmol > a.mmol) {
      return a[campo] + ((corte - a.mmol) * (b[campo] - a[campo])) / (b.mmol - a.mmol);
    }
  }
  return null;
}
export const CORTES_LACTATO = [2, 2.5, 3, 4];
// Lo que da la curva en cada corte: velocidad, ritmo y FC.
export function cortesDeLactato(escalones, cortes = CORTES_LACTATO) {
  return cortes.map((corte) => {
    const kmh = interpolarAlCorte(escalones, corte, 'kmh');
    const fc = interpolarAlCorte(escalones, corte, 'fc');
    return { corte, kmh, ritmo: kmh ? 3600 / kmh : null, fc };
  });
}
// Velocidades de la prueba: inicial + (toma − 1) × incremento
export const velocidadDeToma = (inicial, incremento, i) =>
  (Number.isFinite(inicial) && inicial > 0 ? Math.round((inicial + i * (incremento > 0 ? incremento : 0)) * 100) / 100 : null);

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
      umbral_manual: e.lactato?.umbral_manual ?? Boolean(e.lactato?.umbral_seg),
      interpretacion: e.lactato?.interpretacion ?? '',
      kmh_inicial: e.lactato?.kmh_inicial ?? null,
      incremento: e.lactato?.incremento ?? 1,
      corte_mmol: e.lactato?.corte_mmol ?? 4,
      fc_media: e.lactato?.fc_media ?? null,
      fc_max: e.lactato?.fc_max ?? null,
      fc_umbral: e.lactato?.fc_umbral ?? null,
      fc_umbral_manual: e.lactato?.fc_umbral_manual ?? false,
      // Las que ya tenían umbral se guardaron con el modelo anterior: no les cambiamos las zonas.
      modelo_zonas: e.lactato?.modelo_zonas ?? (e.lactato?.umbral_seg ? 'atp5' : 'friel'),
    },
    resultado: {
      base_aerobica: null, tolerancia: null, vo2max: null, hyrox: null,
      nivel_umbral: null, nivel_general: null,
      ...e.resultado,
      // El servidor guarda «sin área» como null y la pantalla como '': se igualan para que
      // no parezca que siempre hay cambios por guardar (eso trababa «Mostrar en su app»).
      area_mejora: e.resultado?.area_mejora ?? '',
    },
    pista: e.pista ?? [],
    fuerza,
    tecnica: e.tecnica ?? [],
    prioridades: e.prioridades ?? [],
  };
}

// ★★★☆☆ para la tabla del grupo (null -> guion)
export const estrellas = (n) => (n === null || n === undefined ? '—' : '★'.repeat(n) + '☆'.repeat(5 - n));
