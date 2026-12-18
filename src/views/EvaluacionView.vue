<script setup>
// Capturar o editar una evaluación ATP 360 (/evaluaciones/:id).
// Secciones: lactato, calificación del grupo, ritmos de pista, fuerza, técnica y prioridades.
// Todo se edita en pantalla y se guarda junto con el botón «Guardar».
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import Button from 'primevue/button';
import InputNumber from 'primevue/inputnumber';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Rating from 'primevue/rating';
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
import Tag from 'primevue/tag';
import Textarea from 'primevue/textarea';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import EnlaceVolver from '../components/EnlaceVolver.vue';
import CampoFecha from '../components/CampoFecha.vue';
import CampoRitmo from '../components/evaluaciones/CampoRitmo.vue';
import CapturaLactato from '../components/evaluaciones/CapturaLactato.vue';
import GraficaLactato from '../components/evaluaciones/GraficaLactato.vue';
import {
  areaDeMejora, sugerirPrioridades,
  HALLAZGOS_TECNICA, MOMENTOS, NIVELES_GENERALES, NIVELES_UMBRAL, PERFILES, PRUEBAS_FUERZA,
  MODELOS_ZONAS, colorNivelGeneral, completar, momentoDe, dentroDelRango, ritmoATexto, sugerirPista, tiempoDistancia, zonasDeLactato,
} from '../components/evaluaciones/catalogos.js';
import { anteriorDe, compararEvaluaciones, numero, textoCualidad, textoFuerza, textoTecnica, textoUmbral } from '../components/evaluaciones/comparar.js';
import { fechaCorta } from '../components/rutinas/catalogos.js';
import { tema } from '../services/tema.js';
import logoAxomClaro from '../assets/marca/axom-claro.png';
import logoAxomOscuro from '../assets/marca/axom-oscuro.png';

// Logo de AXOM: a color sobre blanco en modo claro y sobre negro en oscuro
const logoAxom = computed(() => (tema.value === 'oscuro' ? logoAxomOscuro : logoAxomClaro));
import { preguntarSalirSinGuardar } from '../utils/salirSinGuardar.js';
import { confirmar } from '../utils/confirmar.js';
import { api } from '../services/api.js';
import { esSocio } from '../services/sesion.js';

const props = defineProps({ id: { type: String, required: true } });
const router = useRouter();
const confirm = useConfirm();
const toast = useToast();

const SECCIONES = [
  { valor: 'lactato', etiqueta: 'Lactato', icono: 'pi pi-heart' },
  { valor: 'calificacion', etiqueta: 'Calificación', icono: 'pi pi-star' },
  { valor: 'pista', etiqueta: 'Ritmos de pista', icono: 'pi pi-stopwatch' },
  { valor: 'fuerza', etiqueta: 'Fuerza', icono: 'pi pi-bolt' },
  { valor: 'tecnica', etiqueta: 'Técnica', icono: 'pi pi-eye' },
  { valor: 'prioridades', etiqueta: 'Prioridades', icono: 'pi pi-list' },
  { valor: 'avance', etiqueta: 'Avance', icono: 'pi pi-chart-line' }, // contra la evaluación anterior
];
const seccion = ref('lactato');

const guardada = ref(null); // como está en la base
const ev = ref(null); // lo que se edita
const errorCarga = ref('');
const guardando = ref(false);
const permitirSalir = ref(false);

const copiar = (v) => JSON.parse(JSON.stringify(v));
// JSON con las llaves ordenadas: así el orden en que se crearon los campos no cuenta como cambio
const estable = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]]))
  : x));
// Lo que se manda al servidor: solo las tomas con velocidad y lactato. Las que van a medias
// (por ejemplo, ya con esfuerzo y FC pero el lactato aún no sale) se quedan en pantalla y en
// el borrador de la tablet, y se guardan solas en cuanto se completan.
const tomaCompleta = (e) => Number.isFinite(e.kmh) && Number.isFinite(e.mmol);
function paraGuardar(e) {
  const datos = copiar(e);
  datos.lactato.escalones = datos.lactato.escalones.filter(tomaCompleta)
    .map((t) => ({ kmh: t.kmh, mmol: t.mmol, pe: t.pe ?? null, fc: t.fc ?? null }));
  return datos;
}
// ¿Hay algo que todavía no está en el servidor?
// Se compara con lo último que el servidor aceptó TAL COMO SE MANDÓ (no con lo que devuelve):
// el servidor redondea (FC umbral a 2 decimales), quita espacios y cambia '' por null, y eso
// hacía que siempre pareciera haber cambios y «Mostrar en su app» nunca se habilitara.
const huellaGuardada = ref('');
const huellaPantalla = ref(''); // igual, pero con las tomas a medias (para el borrador de la tablet)
const hayCambios = computed(() => Boolean(ev.value && guardada.value)
  && estable(paraGuardar(ev.value)) !== huellaGuardada.value);
// ¿Lo que hay en pantalla es distinto de lo guardado, contando las tomas a medias? (para el borrador)
const difiereDeLoGuardado = computed(() => Boolean(ev.value && guardada.value)
  && estable(ev.value) !== huellaPantalla.value);

async function cargar() {
  try {
    guardada.value = await api.admin.evaluaciones.obtener(props.id);
    ev.value = completar(copiar(guardada.value));
    huellaGuardada.value = estable(paraGuardar(completar(guardada.value)));
    huellaPantalla.value = estable(completar(guardada.value));
    recuperarBorrador();
    // Prueba de lactato sin empezar: buscamos la anterior para ofrecer su protocolo
    if (!ev.value.lactato.escalones.length && anterior.value === undefined) cargarAnterior();
    if (!esSocio.value) await cargarOrganizaciones();
  } catch (e) {
    if (e.status !== 401) errorCarga.value = e.status === 404 ? 'Esta evaluación ya no existe.' : e.message;
  }
}
onMounted(cargar);

// ---- Qué organización la hizo (solo el equipo) ----
// De ahí depende qué socio la puede ver, por eso se pregunta antes y se guarda al momento.
const organizaciones = ref([]); // las del atleta (y la que ya tiene la evaluación)
async function cargarOrganizaciones() {
  const [todas, suyas] = await Promise.all([
    api.admin.axom.organizaciones(),
    api.admin.axom.organizacionesDe(guardada.value.corredor_id),
  ]);
  organizaciones.value = todas.filter((o) => suyas.ids.includes(o.id) || o.id === guardada.value.organizacion_id);
}
async function cambiarOrganizacion(id) {
  const organizacion = id ?? null;
  if (organizacion === guardada.value.organizacion_id) return;
  const nombre = organizaciones.value.find((o) => o.id === organizacion)?.nombre;
  const ok = await confirmar(confirm, {
    titulo: 'Cambiar quién la hizo',
    mensaje: nombre ? `${nombre} podrá ver y editar esta evaluación. ¿Continuar?` : 'Solo el equipo podrá ver esta evaluación. ¿Continuar?',
    boton: 'Cambiar',
    peligro: false,
  });
  if (!ok) return;
  try {
    const actualizada = await api.admin.evaluaciones.organizacion(props.id, organizacion);
    guardada.value = { ...guardada.value, organizacion_id: actualizada.organizacion_id };
    ev.value.organizacion_id = actualizada.organizacion_id;
  } catch (e) {
    if (e.status !== 401) toast.add({ severity: 'error', summary: 'No se pudo cambiar', detail: e.message, life: 6000 });
  }
}
// ---- Avance: contra la evaluación anterior del mismo atleta ----
// Se compara lo que se está capturando (se actualiza al escribir) con la anterior guardada.
// Un socio solo encuentra las de su organización (el servidor filtra la lista).
const anterior = ref(undefined); // undefined = sin buscar; null = es la primera
async function cargarAnterior() {
  try {
    const delAtleta = (await api.admin.evaluaciones.listar()).filter((e) => e.corredor_id === guardada.value.corredor_id);
    const previa = anteriorDe(delAtleta, guardada.value);
    anterior.value = previa ? await api.admin.evaluaciones.obtener(previa.id) : null;
  } catch (e) {
    if (e.status !== 401) toast.add({ severity: 'error', summary: 'No se cargó la evaluación anterior', detail: e.message, life: 5000 });
  }
}
watch(seccion, (s) => { if (s === 'avance' && anterior.value === undefined) cargarAnterior(); });
const avance = computed(() => (anterior.value && ev.value ? compararEvaluaciones(anterior.value, ev.value, PRUEBAS_FUERZA) : null));
const SEVERIDAD = { mejor: 'success', peor: 'warn', igual: 'secondary' };
// Una fila por dato comparado
const filasAvance = computed(() => {
  const a = avance.value;
  if (!a) return [];
  const filas = [];
  if (a.umbral) filas.push({ dato: 'Umbral', antes: `${ritmoATexto(a.umbral.antes)} min/km`, ahora: `${ritmoATexto(a.umbral.ahora)} min/km`, cambio: textoUmbral(a.umbral), tendencia: a.umbral.tendencia });
  if (a.nivel) filas.push({ dato: 'Nivel general', antes: a.nivel.antes, ahora: a.nivel.ahora, cambio: '', tendencia: null });
  for (const c of a.cualidades) filas.push({ dato: c.titulo, antes: `${c.antes}/5`, ahora: `${c.ahora}/5`, cambio: textoCualidad(c), tendencia: c.tendencia });
  for (const p of a.fuerza) {
    for (const d of p.datos) {
      filas.push({ dato: `${p.titulo} · ${d.etiqueta}`, antes: `${numero(d.antes)} ${d.unidad}`, ahora: `${numero(d.ahora)} ${d.unidad}`, cambio: textoFuerza(d), tendencia: d.tendencia });
    }
  }
  for (const t of a.tecnica) {
    filas.push({ dato: `Técnica · ${t.variable}`, antes: `${numero(t.antes)}${t.unidad}`, ahora: `${numero(t.ahora)}${t.unidad}`, cambio: t.tendencia ? textoTecnica(t) : '', tendencia: t.tendencia });
  }
  return filas;
});

// Un socio no cambia lo que el atleta ya ve en su app.
const soloLectura = computed(() => esSocio.value && guardada.value?.publicada);

// ---- Guardado automático ----
// Cada cambio se guarda solo, un momento después de dejar de escribir. No reemplaza lo que hay
// en pantalla (así no se pierde lo que se escriba mientras viaja al servidor).
// Si el servidor rechaza algo (por ejemplo, un número fuera de rango), se avisa en la barra de abajo
// y se vuelve a intentar con el siguiente cambio.
const ESPERA_GUARDADO = 1200; // ms
const errorGuardado = ref('');
let esperaGuardado = null;
let pendiente = false;
async function guardar() {
  clearTimeout(esperaGuardado);
  if (!ev.value || soloLectura.value || !hayCambios.value) return;
  if (guardando.value) { pendiente = true; return; }
  guardando.value = true;
  try {
    const enviado = paraGuardar(ev.value);
    const huella = estable(enviado);
    const pantalla = estable(ev.value);
    guardada.value = await api.admin.evaluaciones.guardar(props.id, enviado);
    huellaGuardada.value = huella;
    huellaPantalla.value = pantalla;
    errorGuardado.value = '';
    guardarBorrador();
  } catch (e) {
    if (e.status !== 401) errorGuardado.value = e.message || 'No se pudo guardar.';
  } finally {
    guardando.value = false;
  }
  if (pendiente) { pendiente = false; await guardar(); }
}
// Al cargar no hay cambios, así que guardar() no hace nada; al escribir, espera y guarda.
watch(ev, () => {
  clearTimeout(esperaGuardado);
  esperaGuardado = setTimeout(guardar, ESPERA_GUARDADO);
}, { deep: true });
// ---- Dónde está el dato que el servidor rechazó ----
// Del mensaje del servidor (services/evaluaciones.js) sale la pestaña y el campo: se marca en rojo
// y «Ver dónde» lleva hasta él.
const fila = (m) => Number(m[1]) - 1;
const UBICACIONES = [
  [/^Escalón (\d+): la velocidad/, 'lactato', (m) => `[data-fila="${fila(m)}"][data-col="kmh"]`],
  [/^Escalón (\d+): el lactato/, 'lactato', (m) => `[data-fila="${fila(m)}"][data-col="mmol"]`],
  [/^Escalón (\d+): el esfuerzo/, 'lactato', (m) => `[data-fila="${fila(m)}"][data-col="pe"]`],
  [/^Escalón (\d+): el pulso/, 'lactato', (m) => `[data-fila="${fila(m)}"][data-col="fc"]`],
  [/^Escalón (\d+)/, 'lactato', (m) => `[data-fila="${fila(m)}"][data-col="mmol"]`],
  [/velocidad inicial/, 'lactato', () => '[data-campo="kmh_inicial"]'],
  [/incremento/, 'lactato', () => '[data-campo="incremento"]'],
  [/FC media/, 'lactato', () => '[data-campo="fc_media"]'],
  [/FC máxima/, 'lactato', () => '[data-campo="fc_max"]'],
  [/FC umbral/, 'lactato', () => '#ev-fc-umbral'],
  [/umbral debe/, 'lactato', () => '#ev-umbral'],
  [/interpretación/, 'lactato', () => '#ev-interpretacion'],
  [/objetivo/, null, () => '#ev-objetivo'],
  [/^Pista, fila (\d+)/, 'pista', (m) => `#pista-min-${fila(m)}`],
  [/^Técnica, hallazgo (\d+)/, 'tecnica', (m) => `#t-valor-${fila(m)}`],
  [/fuerza/, 'fuerza', () => null],
  [/estrellas|nivel de umbral|nivel general|área de mejora/, 'calificacion', () => null],
  [/prioridad/, 'prioridades', () => null],
];
function ubicarError(mensaje = '') {
  for (const [patron, enSeccion, selector] of UBICACIONES) {
    const m = mensaje.match(patron);
    if (m) return { seccion: enSeccion, selector: selector(m) };
  }
  return null;
}
const ubicacionError = computed(() => ubicarError(errorGuardado.value));
let marcado = null;
function quitarMarca() {
  marcado?.classList.remove('campo-con-error');
  marcado = null;
}
async function marcarError(llevar) {
  const u = ubicacionError.value;
  quitarMarca();
  if (!u) return;
  if (llevar && u.seccion && seccion.value !== u.seccion) seccion.value = u.seccion;
  await nextTick();
  const el = u.selector ? document.querySelector(u.selector) : null;
  if (el) {
    el.classList.add('campo-con-error');
    marcado = el;
  }
  if (!llevar) return;
  (el ?? document.querySelector('.secciones'))?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el?.focus({ preventScroll: true });
}
// Se marca en rojo en cuanto llega el error (sin mover la pantalla) y se quita al guardar bien.
watch(errorGuardado, () => marcarError(false));
watch(seccion, () => { if (errorGuardado.value) marcarError(false); });

const textoEstado = computed(() => {
  if (soloLectura.value) return 'Solo lectura';
  if (guardando.value) return 'Guardando…';
  if (errorGuardado.value) return `No se guardó: ${errorGuardado.value}`;
  if (hayCambios.value) return 'Cambios por guardar…';
  return 'Todo guardado';
});

// ---- Mostrar u ocultar en la app del corredor ----
// El corredor ve lo que está guardado (no lo que se está editando).
const publicando = ref(false);
const primerNombre = computed(() => guardada.value?.corredor_nombre.split(' ')[0] ?? '');
async function cambiarPublicada(publicada) {
  if (publicando.value) return;
  const nombre = guardada.value.corredor_nombre;
  const ok = await confirmar(confirm, publicada
    ? {
      titulo: 'Mostrar en su app',
      mensaje: `${nombre} podrá ver esta evaluación en su app: calificación, zonas, ritmos, fuerza, técnica y prioridades. ¿Mostrársela?`,
      boton: 'Mostrar',
      peligro: false,
      icono: 'pi pi-send',
    }
    : {
      titulo: 'Ocultar de su app',
      mensaje: `${nombre} dejará de ver esta evaluación en su app. ¿Ocultarla?`,
      boton: 'Ocultar',
      peligro: false,
      icono: 'pi pi-eye-slash',
    });
  if (!ok) return;
  publicando.value = true;
  try {
    const actualizada = await api.admin.evaluaciones.publicar(props.id, publicada);
    guardada.value = { ...guardada.value, publicada: actualizada.publicada, corredor_en_app: actualizada.corredor_en_app };
    toast.add({
      severity: 'success',
      summary: publicada ? `${primerNombre.value} ya la puede ver en su app` : 'Se ocultó de su app',
      life: 3000,
    });
  } catch (e) {
    if (e.status !== 401) toast.add({ severity: 'error', summary: 'No se pudo cambiar', detail: e.message, life: 6000 });
  } finally {
    publicando.value = false;
  }
}

// Quitar una fila de cualquier lista del editor (escalones, ritmos, técnica, prioridades), preguntando antes.
// El cambio queda en pantalla; se guarda en la base hasta tocar «Guardar».
async function quitarDeLista(lista, i, que, titulo) {
  const ok = await confirmar(confirm, { titulo, mensaje: `¿Quitar ${que}?`, boton: 'Quitar' });
  if (ok) lista.splice(i, 1);
}

function eliminar() {
  confirm.require({
    header: 'Eliminar evaluación',
    message: `¿Eliminar la evaluación de ${guardada.value.corredor_nombre}? No se puede deshacer.`,
    icon: 'pi pi-exclamation-triangle',
    rejectProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
    acceptProps: { label: 'Eliminar', severity: 'danger' },
    accept: async () => {
      try {
        await api.admin.evaluaciones.eliminar(props.id);
        permitirSalir.value = true;
        router.push({ name: 'evaluaciones' });
      } catch (e) {
        if (e.status !== 401) toast.add({ severity: 'error', summary: 'No se pudo eliminar', detail: e.message, life: 6000 });
      }
    },
  });
}

// ---- Lactato ----
// La captura (tabla, protocolo y umbral) vive en CapturaLactato.vue
const escalones = computed(() => ev.value.lactato.escalones);
const zonas = computed(() => zonasDeLactato(ev.value.lactato));
const conFc = computed(() => zonas.value.some((z) => z.textoFc));

// ---- Calificación ----
// El área de mejora se calcula sola cada vez que cambia la calificación.
// La coach puede ajustar el texto; se vuelve a calcular si cambia alguna calificación.
const areaCalculada = computed(() => (ev.value ? areaDeMejora(ev.value.resultado) : ''));
watch(
  () => {
    const r = ev.value?.resultado ?? {};
    return [ev.value, r.base_aerobica, r.tolerancia, r.vo2max, r.hyrox, r.nivel_umbral, r.nivel_general];
  },
  ([evNueva], [evAnterior]) => {
    // Al cargar, guardar o descartar se respeta lo que ya estaba escrito
    // (y si aún no hay con qué calcular, no se borra lo escrito)
    if (evNueva && evNueva === evAnterior && areaCalculada.value) evNueva.resultado.area_mejora = areaCalculada.value;
  }
);
async function recalcularArea() {
  const ok = await confirmar(confirm, {
    titulo: 'Usar el área calculada',
    mensaje: `Se cambiará el texto por «${areaCalculada.value}». ¿Continuar?`,
    boton: 'Cambiar',
    peligro: false,
  });
  if (ok) ev.value.resultado.area_mejora = areaCalculada.value;
}

// ---- Ritmos de pista ----
function sugerir() {
  const aplicar = () => { ev.value.pista = sugerirPista(ev.value.lactato.umbral_seg); };
  if (!ev.value.pista.length) return aplicar();
  confirm.require({
    header: 'Reemplazar ritmos de pista',
    message: 'Se cambiarán los ritmos que ya escribiste por la sugerencia calculada con el umbral.',
    icon: 'pi pi-refresh',
    rejectProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
    acceptProps: { label: 'Reemplazar' },
    accept: aplicar,
  });
}

// ---- Técnica ----
const opcionesHallazgo = computed(() =>
  HALLAZGOS_TECNICA.filter((h) => !ev.value.tecnica.some((t) => t.variable === h.variable))
);
const agregarHallazgo = (h) => ev.value.tecnica.push({ valor: null, unidad: '°', nota: '', ...h });

// ---- Prioridades ----
// Se calculan solas con la calificación, la fuerza y la técnica (sugerirPrioridades en catalogos.js).
// Mientras la coach no las toque, se actualizan cuando cambian esos datos. En cuanto las reordena,
// edita o quita, se respetan; con «Calcular con los datos» las vuelve a pedir.
const prioridadesCalculadas = computed(() => (ev.value ? sugerirPrioridades(ev.value) : []));
const prioridadesSinTocar = ref(''); // la última lista que se puso sola
const listaLimpia = (l) => l.map((p) => p.trim()).filter(Boolean);
const sonCalculadas = computed(
  () => ev.value && prioridadesCalculadas.value.length > 0 &&
    JSON.stringify(listaLimpia(ev.value.prioridades)) === JSON.stringify(prioridadesCalculadas.value)
);
watch(
  () => JSON.stringify(prioridadesCalculadas.value),
  (nuevas) => {
    if (!ev.value) return;
    const actual = JSON.stringify(listaLimpia(ev.value.prioridades));
    // Ya guardadas igual a las calculadas: se siguen actualizando solas
    if (actual === nuevas) {
      prioridadesSinTocar.value = nuevas;
      return;
    }
    if (actual === '[]' || actual === prioridadesSinTocar.value) {
      ev.value.prioridades = JSON.parse(nuevas);
      prioridadesSinTocar.value = nuevas;
    }
  },
  { immediate: true }
);
async function usarPrioridadesCalculadas() {
  if (listaLimpia(ev.value.prioridades).length) {
    const ok = await confirmar(confirm, {
      titulo: 'Calcular prioridades',
      mensaje: 'Se cambiarán las prioridades de ahora por las que salen de la calificación, la fuerza y la técnica. ¿Continuar?',
      boton: 'Cambiar',
      peligro: false,
    });
    if (!ok) return;
  }
  ev.value.prioridades = [...prioridadesCalculadas.value];
  prioridadesSinTocar.value = JSON.stringify(prioridadesCalculadas.value);
}

// ---- Ordenar prioridades arrastrando ----
// Se arrastran desde la agarradera (≡) con el mouse o el dedo (pointer events: el drag & drop
// nativo de HTML5 no funciona en celular). Con el teclado: foco en la agarradera y flechas ↑ ↓.
const listaPrioridades = ref(null); // el <ol>
const arrastrando = ref(null); // índice de la prioridad que se está arrastrando

function moverPrioridad(desde, hasta) {
  const l = ev.value.prioridades;
  if (hasta < 0 || hasta >= l.length || hasta === desde) return;
  l.splice(hasta, 0, l.splice(desde, 1)[0]);
}

function empezarArrastre(evento, i) {
  if (evento.button !== 0) return;
  evento.preventDefault(); // que no seleccione texto ni haga scroll
  arrastrando.value = i;
  document.body.classList.add('arrastrando-fila');
  window.addEventListener('pointermove', alArrastrar);
  window.addEventListener('pointerup', terminarArrastre);
  window.addEventListener('pointercancel', terminarArrastre);
}

// La fila se mueve en cuanto el puntero pasa sobre otra
function alArrastrar(evento) {
  if (arrastrando.value === null || !listaPrioridades.value) return;
  const filas = [...listaPrioridades.value.children];
  const y = evento.clientY;
  let destino = filas.findIndex((fila) => {
    const caja = fila.getBoundingClientRect();
    return y >= caja.top && y <= caja.bottom;
  });
  if (destino === -1) {
    if (y < filas[0].getBoundingClientRect().top) destino = 0;
    else if (y > filas.at(-1).getBoundingClientRect().bottom) destino = filas.length - 1;
    else return; // en el hueco entre dos filas
  }
  if (destino !== arrastrando.value) {
    moverPrioridad(arrastrando.value, destino);
    arrastrando.value = destino;
  }
}

function terminarArrastre() {
  arrastrando.value = null;
  document.body.classList.remove('arrastrando-fila');
  window.removeEventListener('pointermove', alArrastrar);
  window.removeEventListener('pointerup', terminarArrastre);
  window.removeEventListener('pointercancel', terminarArrastre);
}
onBeforeUnmount(terminarArrastre);

async function moverConTeclado(evento, i) {
  const paso = { ArrowUp: -1, ArrowDown: 1 }[evento.key];
  if (!paso || i + paso < 0 || i + paso >= ev.value.prioridades.length) return;
  evento.preventDefault();
  moverPrioridad(i, i + paso);
  await nextTick();
  listaPrioridades.value?.children[i + paso]?.querySelector('.agarradera')?.focus();
}

// ---- Borrador en la tablet ----
// Mientras haya cambios sin guardar, se copian al navegador (localStorage). Si la tablet recarga
// la pestaña o se cierra el navegador a media prueba, al volver a abrir la evaluación se recuperan.
// Solo se recupera si nadie la guardó después (mismo `actualizado_en`).
const CLAVE_BORRADOR = `axom.borrador.evaluacion.${props.id}`;
function borrarBorrador() {
  try { localStorage.removeItem(CLAVE_BORRADOR); } catch { /* navegador sin almacenamiento */ }
}
function recuperarBorrador() {
  let borrador = null;
  try { borrador = JSON.parse(localStorage.getItem(CLAVE_BORRADOR) ?? 'null'); } catch { borrador = null; }
  if (!borrador?.ev) return;
  if (borrador.base !== guardada.value.actualizado_en) { borrarBorrador(); return; }
  ev.value = borrador.ev;
  toast.add({
    severity: 'info',
    summary: 'Recuperamos tu captura',
    detail: 'Había cambios sin guardar en esta tablet; ya se están guardando.',
    life: 7000,
  });
}
function guardarBorrador() {
  if (!ev.value || !guardada.value) return;
  if (!difiereDeLoGuardado.value) { borrarBorrador(); return; }
  try {
    localStorage.setItem(CLAVE_BORRADOR, JSON.stringify({ base: guardada.value.actualizado_en, ev: ev.value, en: Date.now() }));
  } catch { /* sin espacio: se avisa al salir como siempre */ }
}
let esperaBorrador = null;
watch(ev, () => {
  clearTimeout(esperaBorrador);
  esperaBorrador = setTimeout(guardarBorrador, 400);
}, { deep: true });

// Protocolo de la evaluación anterior (velocidad inicial e incremento) para no volver a escribirlo
const protocoloAnterior = computed(() => {
  const l = anterior.value?.lactato;
  if (!l) return null;
  const tomas = (l.escalones ?? []).filter((e) => Number.isFinite(e.kmh));
  const inicial = l.kmh_inicial ?? tomas[0]?.kmh ?? null;
  const incremento = l.incremento ?? (tomas.length > 1 ? Math.round((tomas[1].kmh - tomas[0].kmh) * 100) / 100 : null);
  return inicial ? { kmh_inicial: inicial, incremento: incremento > 0 ? incremento : 1 } : null;
});

// ---- No perder cambios sin guardar ----
onBeforeRouteLeave(async () => {
  if (permitirSalir.value) return true;
  // Antes de salir se guarda lo que falte; solo se pregunta si no se pudo
  if (hayCambios.value) await guardar();
  if (hayCambios.value) return preguntarSalirSinGuardar(confirm, 'la evaluación');
});
function avisoAlCerrar(evento) {
  if (hayCambios.value) {
    evento.preventDefault();
    evento.returnValue = '';
  }
}
onMounted(() => window.addEventListener('beforeunload', avisoAlCerrar));
onBeforeUnmount(() => window.removeEventListener('beforeunload', avisoAlCerrar));
</script>

<template>
  <section class="evaluacion">
    <EnlaceVolver :to="{ name: 'evaluaciones' }">Regresar a evaluaciones</EnlaceVolver>
    <Message v-if="errorCarga" severity="error">{{ errorCarga }}</Message>

    <template v-else-if="ev">
      <!-- Encabezado: atleta y datos generales -->
      <header class="cabeza">
        <div class="quien">
          <img :src="logoAxom" alt="AXOM" class="logo-axom" />
          <h1>{{ guardada.corredor_nombre }}</h1>
        </div>
        <div class="generales">
          <div>
            <label for="ev-fecha">Fecha</label>
            <CampoFecha v-model="ev.fecha" input-id="ev-fecha" fluid />
          </div>
          <div>
            <label id="ev-momento">Momento</label>
            <SelectButton v-model="ev.momento" :options="MOMENTOS" option-label="etiqueta" option-value="valor" :allow-empty="false" aria-labelledby="ev-momento" />
          </div>
          <div class="objetivo">
            <label for="ev-objetivo">Objetivo del atleta</label>
            <InputText id="ev-objetivo" v-model="ev.objetivo" placeholder="Ej. Un buen HYROX" maxlength="160" fluid />
          </div>
        </div>
      </header>

      <div v-if="!esSocio && organizaciones.length" class="hecha-por">
        <label for="ev-organizacion">Hecha por</label>
        <Select
          :model-value="guardada.organizacion_id"
          input-id="ev-organizacion"
          :options="organizaciones"
          option-label="nombre"
          option-value="id"
          placeholder="Solo el equipo"
          show-clear
          size="small"
          @update:model-value="cambiarOrganizacion"
        />
      </div>

      <Message v-if="soloLectura" severity="info">
        {{ primerNombre }} ya ve esta evaluación en su app. Para cambiarla, pide a la coach que la oculte.
      </Message>

      <!-- ¿El corredor ya la ve en su app? (lo decide el equipo) -->
      <div v-if="!esSocio" class="en-app" :class="{ visible: guardada.publicada }">
        <i class="pi pi-mobile" aria-hidden="true" />
        <div class="en-app-texto">
          <strong>{{ guardada.publicada ? 'Visible en su app' : 'Todavía no la ve en su app' }}</strong>
          <span v-if="guardada.publicada">{{ primerNombre }} ve lo que está guardado; cada vez que guardes se actualiza.</span>
          <span v-else>Muéstrasela cuando termines de capturarla.</span>
          <span v-if="!guardada.corredor_en_app" class="sin-cuenta">
            Aún no activa su cuenta de la app: la verá en cuanto entre.
          </span>
        </div>
        <Button
          v-if="guardada.publicada"
          label="Ocultar"
          icon="pi pi-eye-slash"
          severity="secondary"
          outlined
          size="small"
          :loading="publicando"
          @click="cambiarPublicada(false)"
        />
        <Button
          v-else
          label="Mostrar en su app"
          icon="pi pi-send"
          size="small"
          :loading="publicando"
          :disabled="hayCambios"
          :title="hayCambios ? 'Espera a que se guarden los cambios' : undefined"
          @click="cambiarPublicada(true)"
        />
      </div>
      <!-- Si el servidor rechazó un dato (p. ej. FC fuera de rango), se dice cuál: si no, parecería que se quedó guardando -->
      <small v-if="!esSocio && !guardada.publicada && hayCambios && errorGuardado" class="ayuda guarda-primero error-guardado">
        <i class="pi pi-exclamation-triangle" aria-hidden="true" /> No se pudo guardar: {{ errorGuardado }}
        <button v-if="ubicacionError" type="button" class="ver-donde" @click="marcarError(true)">Ver dónde <i class="pi pi-arrow-down" aria-hidden="true" /></button>
        <template v-else>Corrígelo y podrás mostrársela.</template>
      </small>
      <small v-else-if="!esSocio && !guardada.publicada && hayCambios" class="ayuda guarda-primero">Se está guardando; en cuanto diga «Todo guardado» podrás mostrársela.</small>

      <SelectButton v-model="seccion" :options="SECCIONES" option-label="etiqueta" option-value="valor" :allow-empty="false" aria-label="Sección de la evaluación" class="secciones">
        <template #option="{ option }"><i :class="option.icono" aria-hidden="true" /> {{ option.etiqueta }}</template>
      </SelectButton>

      <!-- 1. Prueba de lactato -->
      <div v-if="seccion === 'lactato'" class="dos">
        <section class="panel">
          <h2>Prueba de lactato</h2>
          <CapturaLactato :lactato="ev.lactato" :protocolo-anterior="protocoloAnterior" />
          <label for="ev-interpretacion">Interpretación para el atleta</label>
          <Textarea id="ev-interpretacion" v-model="ev.lactato.interpretacion" rows="4" maxlength="3000" auto-resize fluid placeholder="Qué significa su curva, su área de oportunidad y la meta para la siguiente prueba." />
        </section>

        <section class="panel">
          <h2>Curva de lactato</h2>
          <GraficaLactato :escalones="escalones" :umbral-seg="ev.lactato.umbral_seg" />
          <div class="titulo-zonas">
            <h3>Zonas que verá el atleta</h3>
            <SelectButton v-model="ev.lactato.modelo_zonas" :options="MODELOS_ZONAS" option-label="etiqueta" option-value="valor" :allow-empty="false" size="small" aria-label="Modelo de zonas" />
          </div>
          <p v-if="!zonas.length" class="ayuda">Captura la curva o escribe el umbral para calcular sus zonas.</p>
          <ul v-else class="zonas" :class="{ 'con-fc': conFc }">
            <li class="titulos" aria-hidden="true"><span>Zona</span><span>Ritmo min/km</span><span v-if="conFc">FC ppm</span></li>
            <li v-for="z in zonas" :key="z.zona">
              <span><i class="cuadro" :style="{ background: z.color }" aria-hidden="true" /><strong>{{ z.zona }}</strong> {{ z.nombre }}</span>
              <span class="ritmo-zona">{{ z.texto || '—' }}</span>
              <span v-if="conFc" class="fc-zona">{{ z.textoFc || '—' }}</span>
            </li>
          </ul>
          <p v-if="zonas.length && ev.lactato.modelo_zonas === 'friel'" class="ayuda">Zonas de Joe Friel: ritmo como % del ritmo umbral y FC como % de la FC umbral, igual que el Excel de ATP.</p>
          <p v-else-if="zonas.length" class="ayuda">Cada zona es un % de la velocidad del umbral (Z4 = 95 a 100 %), como en el reporte de ATP.</p>
        </section>
      </div>

      <!-- 2. Calificación del grupo -->
      <section v-else-if="seccion === 'calificacion'" class="panel">
        <h2>Calificación en la prueba de lactato del grupo</h2>
        <p class="ayuda">Es lo que aparece en la tabla de Evaluaciones para comparar a todos los atletas.</p>
        <div class="calificacion">
          <div v-for="c in [['base_aerobica', 'Base aeróbica'], ['tolerancia', 'Tolerancia al lactato'], ['vo2max', 'VO₂máx'], ['hyrox', 'Adaptación para HYROX']]" :key="c[0]" class="campo-estrellas">
            <span :id="`ev-${c[0]}`">{{ c[1] }}</span>
            <Rating v-model="ev.resultado[c[0]]" :stars="5" :aria-labelledby="`ev-${c[0]}`" />
          </div>
          <div>
            <label for="ev-nivel-umbral">Umbral</label>
            <Select v-model="ev.resultado.nivel_umbral" input-id="ev-nivel-umbral" :options="NIVELES_UMBRAL" placeholder="Sin calificar" show-clear fluid />
          </div>
          <div>
            <label for="ev-nivel-general">Nivel general</label>
            <Select v-model="ev.resultado.nivel_general" input-id="ev-nivel-general" :options="NIVELES_GENERALES" placeholder="Sin calificar" show-clear fluid>
              <template #option="{ option }"><Tag :value="option" :severity="colorNivelGeneral(option)" rounded /></template>
            </Select>
          </div>
          <div class="ancho">
            <label for="ev-area">Principal área de mejora</label>
            <div class="campo-area">
              <InputText id="ev-area" v-model="ev.resultado.area_mejora" maxlength="200" placeholder="Se llena al calificar" aria-describedby="ev-area-ayuda" fluid />
              <Button
                v-if="areaCalculada && ev.resultado.area_mejora !== areaCalculada"
                label="Usar la calculada"
                icon="pi pi-refresh"
                severity="secondary"
                outlined
                @click="recalcularArea"
              />
            </div>
            <small id="ev-area-ayuda" class="ayuda">Se calcula solo con la calificación más baja; puedes ajustar el texto.</small>
          </div>
        </div>
      </section>

      <!-- 3. Ritmos de pista -->
      <section v-else-if="seccion === 'pista'" class="panel">
        <div class="titulo-con-accion">
          <h2>Ritmos para la pista</h2>
          <Button label="Sugerir con el umbral" icon="pi pi-sparkles" outlined size="small" :disabled="!ev.lactato.umbral_seg" @click="sugerir" />
        </div>
        <p class="ayuda">
          La sugerencia usa la misma diferencia contra el umbral que usó ATP en su reporte (por ejemplo, 1000 m a 15 s por km más rápido que el umbral). Puedes cambiar cualquier ritmo.
        </p>
        <Message v-if="!ev.lactato.umbral_seg" severity="info">Primero escribe el umbral en la sección Lactato.</Message>
        <div class="pista">
          <div class="fila-pista titulos" aria-hidden="true"><span>Distancia (m)</span><span>Ritmo</span><span>hasta</span><span>Tiempo</span><span /></div>
          <div v-for="(p, i) in ev.pista" :key="i" class="fila-pista">
            <InputNumber v-model="p.distancia_m" :aria-label="`Fila ${i + 1}: distancia en metros`" :min="50" :max="10000" :use-grouping="false" fluid />
            <CampoRitmo v-model="p.min_seg" :input-id="`pista-min-${i}`" />
            <CampoRitmo v-model="p.max_seg" :input-id="`pista-max-${i}`" />
            <strong class="tiempo">
              {{ tiempoDistancia(p.distancia_m, p.min_seg) }}<template v-if="p.max_seg">–{{ tiempoDistancia(p.distancia_m, p.max_seg) }}</template>
            </strong>
            <Button icon="pi pi-trash" severity="secondary" text :aria-label="`Quitar fila ${i + 1}`" @click="quitarDeLista(ev.pista, i, `la fila de ${p.distancia_m ? `${p.distancia_m} m` : `ritmos ${i + 1}`}`, 'Quitar ritmo')" />
          </div>
        </div>
        <Button label="Agregar distancia" icon="pi pi-plus" outlined size="small" class="agregar" :disabled="ev.pista.length >= 15" @click="ev.pista.push({ distancia_m: null, min_seg: null, max_seg: null })" />
      </section>

      <!-- 4. Fuerza -->
      <div v-else-if="seccion === 'fuerza'" class="fuerza">
        <section v-for="p in PRUEBAS_FUERZA" :key="p.clave" class="panel">
          <h2>{{ p.titulo }}</h2>
          <p class="ayuda">{{ p.prueba }}</p>
          <div class="valores">
            <div v-for="c in p.campos" :key="c.clave">
              <label :for="`f-${p.clave}-${c.clave}`">{{ c.etiqueta }}</label>
              <InputNumber v-model="ev.fuerza[p.clave].valores[c.clave]" :input-id="`f-${p.clave}-${c.clave}`" :suffix="` ${c.unidad}`" :min="0" :max-fraction-digits="2" fluid />
            </div>
          </div>
          <span :id="`f-${p.clave}-perfil`" class="etiqueta">Perfil</span>
          <SelectButton v-model="ev.fuerza[p.clave].perfil" :options="PERFILES" option-label="etiqueta" option-value="valor" :aria-labelledby="`f-${p.clave}-perfil`" class="perfiles">
            <!-- Semáforo: verde bien entrenado, amarillo en desarrollo, rojo atención -->
            <template #option="{ option }"><span class="punto-perfil" :class="`perfil-${option.valor}`" aria-hidden="true" />{{ option.etiqueta }}</template>
          </SelectButton>
          <label :for="`f-${p.clave}-rec`">Recomendación</label>
          <Textarea :id="`f-${p.clave}-rec`" v-model="ev.fuerza[p.clave].recomendacion" rows="2" maxlength="600" auto-resize fluid />
        </section>
      </div>

      <!-- 5. Técnica de carrera -->
      <section v-else-if="seccion === 'tecnica'" class="panel">
        <h2>Técnica de carrera</h2>
        <p class="ayuda">Escribe el ángulo medido. El rango ideal viene de los reportes de ATP y se puede cambiar.</p>
        <div v-if="opcionesHallazgo.length" class="atajos">
          <Button v-for="h in opcionesHallazgo" :key="h.variable" :label="h.variable" icon="pi pi-plus" size="small" severity="secondary" outlined @click="agregarHallazgo(h)" />
          <Button label="Otro" icon="pi pi-plus" size="small" severity="secondary" text @click="agregarHallazgo({ variable: '', ideal_min: null, ideal_max: null })" />
        </div>
        <article v-for="(t, i) in ev.tecnica" :key="i" class="hallazgo">
          <div class="hallazgo-arriba">
            <InputText v-model="t.variable" :aria-label="`Hallazgo ${i + 1}: qué se midió`" placeholder="Qué se midió" maxlength="80" fluid />
            <Tag
              v-if="dentroDelRango(t) !== null"
              :value="dentroDelRango(t) ? 'Dentro del rango' : 'Fuera del rango'"
              :severity="dentroDelRango(t) ? 'success' : 'warn'"
              rounded
            />
            <Button icon="pi pi-trash" severity="secondary" text :aria-label="`Quitar hallazgo ${i + 1}`" @click="quitarDeLista(ev.tecnica, i, t.variable ? `el hallazgo «${t.variable}»` : `el hallazgo ${i + 1}`, 'Quitar hallazgo')" />
          </div>
          <div class="hallazgo-numeros">
            <div><label :for="`t-valor-${i}`">Medido</label><InputNumber v-model="t.valor" :input-id="`t-valor-${i}`" :min="-360" :max="360" :max-fraction-digits="2" :suffix="t.unidad" fluid /></div>
            <div><label :for="`t-min-${i}`">Ideal desde</label><InputNumber v-model="t.ideal_min" :input-id="`t-min-${i}`" :min="-360" :max="360" :max-fraction-digits="2" :suffix="t.unidad" fluid /></div>
            <div><label :for="`t-max-${i}`">hasta</label><InputNumber v-model="t.ideal_max" :input-id="`t-max-${i}`" :min="-360" :max="360" :max-fraction-digits="2" :suffix="t.unidad" fluid /></div>
          </div>
          <InputText v-model="t.nota" :aria-label="`Hallazgo ${i + 1}: qué significa`" placeholder="Qué significa y qué vamos a trabajar (opcional)" maxlength="400" fluid />
        </article>
        <p v-if="!ev.tecnica.length" class="ayuda">Todavía no hay hallazgos. Usa los botones de arriba.</p>
      </section>

      <!-- 6. Prioridades -->
      <section v-else-if="seccion === 'prioridades'" class="panel">
        <div class="titulo-con-accion">
          <h2>Lo que va a trabajar</h2>
          <Tag v-if="sonCalculadas" value="Calculadas con los datos" icon="pi pi-sparkles" severity="success" rounded />
          <Button
            v-else-if="prioridadesCalculadas.length"
            label="Calcular con los datos"
            icon="pi pi-sparkles"
            outlined
            size="small"
            @click="usarPrioridadesCalculadas"
          />
        </div>
        <p class="ayuda">
          Se llenan solas con la calificación del lactato, el perfil de fuerza y la técnica: primero lo que necesita atención.
          Para cambiar el orden, arrástralas desde <i class="pi pi-bars" aria-label="la agarradera" />. También puedes cambiar el texto o quitarlas.
          La primera aparece en la tabla del grupo.
        </p>
        <Message v-if="!ev.prioridades.length && !prioridadesCalculadas.length" severity="secondary" size="small">
          Aún no hay con qué calcularlas: califica la prueba de lactato, elige el perfil de fuerza o captura la técnica.
        </Message>
        <ol ref="listaPrioridades" class="prioridades" :class="{ ordenando: arrastrando !== null }">
          <li v-for="(p, i) in ev.prioridades" :key="i" :class="{ arrastrada: arrastrando === i }">
            <Button
              icon="pi pi-bars"
              severity="secondary"
              text
              class="agarradera"
              :aria-label="`Mover prioridad ${i + 1}: arrástrala o usa las flechas del teclado`"
              title="Arrastra para ordenar"
              @pointerdown="empezarArrastre($event, i)"
              @keydown="moverConTeclado($event, i)"
            />
            <span class="numero" aria-hidden="true">{{ i + 1 }}</span>
            <InputText v-model="ev.prioridades[i]" :aria-label="`Prioridad ${i + 1}`" maxlength="160" fluid />
            <Button icon="pi pi-trash" severity="secondary" text :aria-label="`Quitar prioridad ${i + 1}`" @click="quitarDeLista(ev.prioridades, i, p ? `la prioridad «${p}»` : `la prioridad ${i + 1}`, 'Quitar prioridad')" />
          </li>
        </ol>
        <Button label="Agregar prioridad" icon="pi pi-plus" outlined size="small" class="agregar" :disabled="ev.prioridades.length >= 6" @click="ev.prioridades.push('')" />
      </section>

      <!-- 7. Avance: contra la evaluación anterior (lo mismo que ve el atleta en su app) -->
      <section v-else class="panel">
        <h2>Avance contra la evaluación anterior</h2>
        <p v-if="anterior === undefined" class="ayuda">Buscando la evaluación anterior…</p>
        <Message v-else-if="!anterior" severity="secondary" size="small">
          Es la primera evaluación de {{ primerNombre }}{{ esSocio ? ' que hizo tu organización' : '' }}. Cuando tenga la siguiente, aquí verás su avance.
        </Message>
        <template v-else>
          <p class="ayuda">
            Contra la de {{ momentoDe(anterior.momento).etiqueta.toLowerCase() }} del {{ fechaCorta(anterior.fecha) }}.
            Se actualiza mientras capturas. El atleta ve lo mismo en «Avance» de su app.
          </p>
          <div v-if="avance.resumen.total" class="conteo-avance">
            <span class="mejor"><strong>{{ avance.resumen.mejor }}</strong> mejoraron</span>
            <span><strong>{{ avance.resumen.igual }}</strong> igual</span>
            <span class="peor"><strong>{{ avance.resumen.peor }}</strong> por trabajar</span>
          </div>
          <Message v-else severity="secondary" size="small">Las dos evaluaciones todavía no tienen datos en común para comparar.</Message>
          <div class="dos">
            <table v-if="filasAvance.length" class="tabla-avance">
              <thead><tr><th scope="col">Dato</th><th scope="col">Antes → ahora</th><th scope="col">Cambio</th></tr></thead>
              <tbody>
                <tr v-for="f in filasAvance" :key="f.dato">
                  <th scope="row">{{ f.dato }}</th>
                  <td>{{ f.antes }} → <strong>{{ f.ahora }}</strong></td>
                  <td><Tag v-if="f.cambio" :value="f.cambio" :severity="SEVERIDAD[f.tendencia]" rounded /></td>
                </tr>
              </tbody>
            </table>
            <GraficaLactato :escalones="escalones" :anteriores="anterior.lactato?.escalones ?? []" :umbral-seg="ev.lactato.umbral_seg" />
          </div>
        </template>
      </section>

      <!-- Barra para guardar (siempre visible abajo) -->
      <div class="barra">
        <Button v-if="!esSocio" label="Eliminar" icon="pi pi-trash" severity="danger" text @click="eliminar" />
        <span class="estado" :class="{ error: errorGuardado }" role="status">
          <i :class="guardando ? 'pi pi-spin pi-spinner' : errorGuardado ? 'pi pi-exclamation-triangle' : hayCambios ? 'pi pi-clock' : 'pi pi-check-circle'" aria-hidden="true" />
          {{ textoEstado }}
          <button v-if="errorGuardado && ubicacionError" type="button" class="ver-donde" @click="marcarError(true)">Ver dónde</button>
        </span>
        <Button v-if="errorGuardado" label="Reintentar" icon="pi pi-refresh" size="small" :loading="guardando" @click="guardar" />
      </div>
    </template>
  </section>
</template>

<style scoped>
/* ---- Avance ---- */
.conteo-avance { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1rem; }
.conteo-avance span { padding: 0.45rem 0.9rem; border-radius: 10px; background: var(--p-content-hover-background); color: var(--p-text-muted-color); font-weight: 600; }
.conteo-avance strong { margin-right: 0.2rem; font-size: 1.25rem; color: var(--p-text-color); font-variant-numeric: tabular-nums; }
.conteo-avance .mejor strong { color: #1f9a4a; }
.tabla-avance { width: 100%; border-collapse: collapse; font-size: 0.9rem; font-variant-numeric: tabular-nums; }
.tabla-avance th, .tabla-avance td { padding: 0.55rem 0.4rem; text-align: left; vertical-align: middle; border-bottom: 1px solid var(--p-content-border-color); }
.tabla-avance thead th { color: var(--p-text-muted-color); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; }
.tabla-avance tbody th { font-weight: 600; }
.tabla-avance td:last-child { text-align: right; }
.tabla-avance :deep(.p-tag) { white-space: nowrap; }
.hecha-por { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; font-weight: 600; }
.evaluacion { display: flex; flex-direction: column; gap: 1rem; padding-bottom: 5rem; }
h1, h2, h3 { margin: 0; color: var(--p-primary-color); }
h2 { font-size: 1.15rem; }
h3 { font-size: 1rem; margin-top: 0.5rem; }
label, .etiqueta { display: block; margin-bottom: 0.25rem; font-weight: 600; }
.ayuda { margin: 0; color: var(--p-text-muted-color); font-size: 0.9rem; }
.panel {
  display: flex; flex-direction: column; gap: 0.75rem; padding: clamp(1rem, 3vw, 1.4rem);
  background: var(--p-content-background); border: 1px solid var(--p-content-border-color); border-radius: 16px;
  border-top: 3px solid var(--axom-oro);
}
/* Rayita dorado → morado antes de cada título de sección */
.panel > h2::before, .panel > .titulo-con-accion > h2::before {
  display: inline-block; width: 1.1rem; height: 0.3rem; margin: 0 0.5rem 0.2rem 0; border-radius: 3px;
  background: var(--axom-firma); vertical-align: middle; content: '';
}

/* Encabezado AXOM: blanco (claro) o negro (oscuro), como el logo, con la firma dorado → morado abajo */
.cabeza {
  position: relative; overflow: hidden; display: grid; gap: 1rem; padding: 1.1rem 1.25rem 1.4rem; border-radius: 16px;
  background:
    radial-gradient(420px 180px at 100% 0%, rgb(155 48 255 / 0.1), transparent 70%),
    var(--axom-superficie);
  border: 1px solid var(--axom-borde); color: var(--axom-tinta);
  box-shadow: 0 14px 30px -18px rgb(43 43 45 / 0.45);
}
.cabeza::after { position: absolute; right: 0; bottom: 0; left: 0; height: 4px; background: var(--axom-firma); content: ''; }
.quien { display: flex; align-items: center; gap: 0.6rem 1rem; flex-wrap: wrap; }
.logo-axom { width: 132px; height: auto; }
.cabeza h1 { color: var(--axom-tinta); font-size: 1.6rem; padding-left: 1rem; border-left: 2px solid var(--axom-oro); }
.generales { display: grid; grid-template-columns: 12rem auto minmax(0, 1fr); gap: 0.75rem; align-items: end; }
.generales label { color: var(--p-text-muted-color); font-weight: 600; font-size: 0.85rem; }
.generales :deep(.p-selectbutton) { display: flex; flex-wrap: wrap; }

.secciones { display: flex; flex-wrap: wrap; }
.secciones i { margin-right: 0.3rem; }
.dos { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 1rem; align-items: start; }

/* Lactato */
.pista { display: grid; gap: 0.4rem; }
.titulos { font-size: 0.78rem; font-weight: 700; color: var(--p-text-muted-color); }
.agregar { align-self: flex-start; }
.zonas { list-style: none; margin: 0; padding: 0; }
.zonas li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.5rem; padding: 0.45rem 0; border-bottom: 1px solid var(--p-content-border-color); }
.zonas.con-fc li { grid-template-columns: minmax(0, 1fr) auto 5.5rem; }
.zonas li.titulos { font-size: 0.75rem; font-weight: 700; color: var(--p-text-muted-color); padding-bottom: 0.2rem; }
.zonas li.titulos span:not(:first-child) { text-align: right; }
.fc-zona { text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.titulo-zonas { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; margin-top: 1rem; }
.titulo-zonas h3 { margin: 0; }
.cuadro { display: inline-block; width: 0.75rem; height: 0.75rem; border-radius: 3px; margin-right: 0.45rem; box-shadow: 0 0 0 1px var(--p-content-border-color); }
.ritmo-zona { background: var(--axom-carbon); color: white; border-radius: 6px; padding: 0.05rem 0.5rem; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }

/* Calificación */
.calificacion { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem 1.5rem; }
.campo-estrellas { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.6rem 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; font-weight: 600; }
.campo-estrellas :deep(.p-rating-icon) { color: var(--axom-oro); }
.ancho { grid-column: 1 / -1; }
.campo-area { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.campo-area > :deep(.p-inputtext) { flex: 1 1 14rem; min-width: 0; }
.campo-area :deep(.p-button) { flex-shrink: 0; }
#ev-area-ayuda { display: block; margin-top: 0.3rem; font-size: 0.8rem; }

/* Pista */
.titulo-con-accion { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.fila-pista { display: grid; grid-template-columns: 7rem 6rem 6rem minmax(0, 1fr) auto; gap: 0.5rem; align-items: center; }
.tiempo { font-variant-numeric: tabular-nums; }

/* Fuerza */
.fuerza { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.valores { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.6rem; }
/* Si una etiqueta ocupa dos renglones, los campos siguen alineados abajo */
.valores > div, .hallazgo-numeros > div { display: flex; flex-direction: column; justify-content: flex-end; }
.perfiles { display: flex; flex-wrap: wrap; }
.error-guardado { color: var(--p-red-600, #b91c1c); font-weight: 600; }
.ver-donde {
  display: inline-flex; align-items: center; gap: 0.3rem; margin-left: 0.4rem; padding: 0.15rem 0.6rem;
  border: 1px solid currentColor; border-radius: var(--radio-chico, 6px); background: transparent;
  color: var(--p-red-600, #b91c1c); font: inherit; font-weight: 700; cursor: pointer;
}
.ver-donde:active { transform: scale(0.97); }
/* El campo que el servidor rechazó (puede estar dentro de CapturaLactato: por eso global) */
:global(.campo-con-error) {
  border-color: var(--p-red-500, #dc2626) !important;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--p-red-500, #dc2626) 28%, transparent) !important;
  background: color-mix(in srgb, var(--p-red-500, #dc2626) 6%, var(--p-content-background, #fff)) !important;
}
/* Perfil de fuerza en semáforo (mismo orden que PERFILES: bien, desarrollo, atención) */
.perfiles { --perfil-bien: #15803d; --perfil-desarrollo: #eab308; --perfil-atencion: #dc2626; }
.punto-perfil { display: inline-block; width: 0.55rem; height: 0.55rem; margin-right: 0.45rem; border-radius: 50%; vertical-align: 0.05em; }
.perfil-bien { background: var(--perfil-bien); }
.perfil-desarrollo { background: var(--perfil-desarrollo); }
.perfil-atencion { background: var(--perfil-atencion); }
.perfiles :deep(.p-togglebutton-checked:nth-child(1)),
.perfiles :deep(.p-togglebutton-checked:nth-child(1) .p-togglebutton-content) { background: var(--perfil-bien); border-color: var(--perfil-bien); color: #fff; }
.perfiles :deep(.p-togglebutton-checked:nth-child(2)),
.perfiles :deep(.p-togglebutton-checked:nth-child(2) .p-togglebutton-content) { background: var(--perfil-desarrollo); border-color: var(--perfil-desarrollo); color: #1d1d1f; }
.perfiles :deep(.p-togglebutton-checked:nth-child(3)),
.perfiles :deep(.p-togglebutton-checked:nth-child(3) .p-togglebutton-content) { background: var(--perfil-atencion); border-color: var(--perfil-atencion); color: #fff; }
.perfiles :deep(.p-togglebutton-checked) .punto-perfil { background: currentColor; opacity: 0.85; }

/* Técnica */
.atajos { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.hallazgo { display: grid; gap: 0.5rem; padding: 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 12px; }
.hallazgo-arriba { display: flex; align-items: center; gap: 0.5rem; }
.hallazgo-numeros { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; }

/* Prioridades */
.prioridades { margin: 0; padding: 0; list-style: none; display: grid; gap: 0.4rem; }
.prioridades li {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.2rem;
  border: 1px solid transparent;
  border-radius: 12px;
  transition: background-color 150ms ease, box-shadow 150ms ease, border-color 150ms ease;
}
.prioridades .numero {
  flex: none;
  width: 1.4rem;
  text-align: center;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--p-text-muted-color);
}
.agarradera { flex: none; cursor: grab; touch-action: none; }
.ordenando .agarradera { cursor: grabbing; }
/* La fila que va en la mano */
.prioridades li.arrastrada {
  background: var(--p-content-background);
  border-color: var(--p-primary-color);
  box-shadow: 0 10px 24px -12px rgb(11 42 82 / 0.45);
  transform: scale(1.01);
}
.prioridades li.arrastrada .agarradera { color: var(--p-primary-color); }
.ayuda .pi-bars { font-size: 0.75rem; }
@media (prefers-reduced-motion: reduce) {
  .prioridades li { transition: none; }
  .prioridades li.arrastrada { transform: none; }
}

/* ¿La ve en su app? */
.en-app {
  display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;
  padding: 0.7rem 1rem; border: 1px dashed var(--p-content-border-color); border-radius: 14px;
  background: var(--p-content-background);
}
.en-app > .pi { font-size: 1.3rem; color: var(--p-text-muted-color); }
.en-app.visible { border-style: solid; border-color: var(--p-primary-color); }
.en-app.visible > .pi { color: var(--p-primary-color); }
.en-app-texto { flex: 1 1 16rem; display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; font-size: 0.9rem; }
.en-app-texto span { color: var(--p-text-muted-color); }
.en-app-texto .sin-cuenta { font-size: 0.85rem; }
.en-app-texto a { color: var(--p-primary-color); font-weight: 600; }
.guarda-primero { margin-top: -0.6rem; text-align: right; }

.barra {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 5; display: flex; align-items: center; justify-content: flex-end; gap: 0.5rem;
  padding: 0.7rem max(1rem, calc((100vw - 1200px) / 2 + 1rem)); background: var(--p-content-background);
  border-top: 1px solid var(--p-content-border-color); box-shadow: 0 -6px 18px rgba(11, 52, 102, 0.08);
}
.barra .estado { margin-right: auto; margin-left: 0.5rem; color: var(--p-text-muted-color); font-size: 0.9rem; display: inline-flex; align-items: center; gap: 0.4rem; }
.barra .estado.error { color: var(--p-red-600, #c62828); font-weight: 600; }

@media (max-width: 900px) {
  .dos, .fuerza { grid-template-columns: minmax(0, 1fr); }
  .generales { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 560px) {
  .calificacion { grid-template-columns: minmax(0, 1fr); }
  .valores, .hallazgo-numeros { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fila-pista { grid-template-columns: minmax(0, 1fr) 5.5rem 5.5rem auto; }
  .fila-pista .tiempo, .fila-pista.titulos span:nth-child(4) { display: none; }
  .barra .estado:not(.error) { font-size: 0.8rem; }
  .logo-axom { width: 112px; }
  .cabeza h1 { flex-basis: 100%; padding-left: 0; border-left: 0; font-size: 1.4rem; }
}
</style>
