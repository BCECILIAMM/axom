// Catálogos y ayudantes del módulo de Rutinas.
// (El backend valida las mismas listas en backend/src/services/rutinas.js)

// Niveles en orden. El color es el morado de AXOM de claro a oscuro (paleta "ordinal":
// un solo tono que se oscurece con el nivel); el nombre siempre va escrito al lado.
export const NIVELES = [
  { valor: 'principiante', etiqueta: 'Principiante', color: '#b89cf7' },
  { valor: 'intermedio', etiqueta: 'Intermedio', color: '#7537e6' },
  { valor: 'avanzado', etiqueta: 'Avanzado', color: '#3d1691' },
];

// No todo es correr: algunos días tocan clase en ATP Energy, gimnasio o ejercicio en casa.
export const ACTIVIDADES = [
  { valor: 'carrera', etiqueta: 'Carrera', icono: 'pi pi-bolt' },
  { valor: 'atp', etiqueta: 'ATP Energy', icono: 'pi pi-users' },
  { valor: 'gimnasio', etiqueta: 'Gimnasio', icono: 'pi pi-building' },
  { valor: 'casa', etiqueta: 'Ejercicio en casa', icono: 'pi pi-home' },
  { valor: 'fuerza', etiqueta: 'Fuerza', icono: 'pi pi-shield' },
  { valor: 'movilidad', etiqueta: 'Movilidad', icono: 'pi pi-sync' },
  { valor: 'flexibilidad', etiqueta: 'Flexibilidad', icono: 'pi pi-arrows-h' },
  { valor: 'descanso', etiqueta: 'Descanso', icono: 'pi pi-moon' },
  { valor: 'otro', etiqueta: 'Otro', icono: 'pi pi-star' },
];

export const TIPOS_BLOQUE = [
  { valor: 'calentamiento', etiqueta: 'Calentamiento' },
  { valor: 'recuperacion', etiqueta: 'Recuperación' },
  { valor: 'trabajo', etiqueta: 'Trabajo / intervalo' },
  { valor: 'enfriamiento', etiqueta: 'Enfriamiento' },
  { valor: 'fuerza', etiqueta: 'Fuerza' },
  { valor: 'movilidad', etiqueta: 'Movilidad' },
  { valor: 'flexibilidad', etiqueta: 'Flexibilidad' },
  { valor: 'otro', etiqueta: 'Otro' },
];

export const ZONAS = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5'];

const buscar = (lista, valor) => lista.find((x) => x.valor === valor);
export const nivelDe = (valor) => buscar(NIVELES, valor);
export const actividadDe = (valor) => buscar(ACTIVIDADES, valor) ?? ACTIVIDADES.at(-1);
export const tipoBloqueDe = (valor) => buscar(TIPOS_BLOQUE, valor) ?? TIPOS_BLOQUE.at(-1);

// ---- Bloques ----
export function idNuevo() {
  return `b_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function nuevoBloque() {
  return {
    id: idNuevo(),
    nombre: '',
    tipo: 'otro',
    duracion_seg: null,
    distancia_km: null,
    zona: null,
    fc_min: null,
    fc_max: null,
    notas: '',
  };
}

// ---- Duraciones ----
// 1800 -> "00:30:00"
export function segundosATexto(segundos) {
  if (segundos === null || segundos === undefined) return '';
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = segundos % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

// Acepta "30" (minutos), "30:00" (mm:ss) o "1:30:00" (hh:mm:ss).
// Devuelve los segundos, null si viene vacío, o NaN si no se entiende.
export function textoASegundos(texto) {
  const limpio = String(texto ?? '').trim();
  if (!limpio) return null;
  if (!/^\d{1,3}(:\d{1,2}){0,2}$/.test(limpio)) return NaN;
  const partes = limpio.split(':').map(Number);
  if (partes.length === 1) return partes[0] * 60;
  const [s, m = 0, h = 0] = partes.reverse();
  if (s > 59 || (partes.length === 3 && m > 59)) return NaN;
  return h * 3600 + m * 60 + s;
}

// Total de la sesión: suma de kilómetros y de tiempo de todos los bloques.
export function totales(bloques = []) {
  const km = bloques.reduce((suma, b) => suma + (Number(b.distancia_km) || 0), 0);
  const seg = bloques.reduce((suma, b) => suma + (Number(b.duracion_seg) || 0), 0);
  return { km: Math.round(km * 100) / 100, seg };
}

// ---- Fechas (siempre como texto "AAAA-MM-DD", en hora de Ciudad de México) ----
const ZONA = 'America/Mexico_City';

export function hoy(fecha = new Date()) {
  // 'en-CA' da el formato AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(fecha);
}

// Para calcular con fechas sin que la zona horaria las mueva, usamos el mediodía UTC.
const aFecha = (texto) => new Date(`${texto}T12:00:00Z`);
const aTexto = (fecha) => fecha.toISOString().slice(0, 10);

export function sumarDias(texto, dias) {
  const f = aFecha(texto);
  f.setUTCDate(f.getUTCDate() + dias);
  return aTexto(f);
}

// Lunes de la semana de esa fecha
export function inicioSemana(texto) {
  const diaSemana = (aFecha(texto).getUTCDay() + 6) % 7; // lunes = 0
  return sumarDias(texto, -diaSemana);
}

export function esFechaTexto(texto) {
  return typeof texto === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(texto) && !Number.isNaN(aFecha(texto).getTime());
}

// "2026-10-28" -> "28 oct 2026"
export function fechaCorta(texto) {
  return aFecha(texto)
    .toLocaleDateString('es-MX', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
    .replace('.', '');
}

// "2026-10-28" -> { dia: "mié", numero: 28, mes: "oct" }
export function partesDia(texto) {
  const f = aFecha(texto);
  const opciones = (o) => f.toLocaleDateString('es-MX', { timeZone: 'UTC', ...o }).replace('.', '');
  return { dia: opciones({ weekday: 'short' }), numero: f.getUTCDate(), mes: opciones({ month: 'short' }) };
}
