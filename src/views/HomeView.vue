<script setup>
// Inicio del Monitor: un panel con lo importante del día.
//   1. Saludo y actividad reciente
//   2. Números clave: corredores, eventos, rutinas de la semana, encuestas abiertas
//   3. Accesos a cada módulo
//   4. Las rutinas de hoy por nivel y los pendientes
// Cada dato se pide por separado: si uno falla, el resto de la página sigue funcionando.
// Cada quien ve solo lo de sus módulos (permisos en Usuarios); lo demás ni se pide.
import { ref, computed, onMounted, onUnmounted } from 'vue';
import Button from 'primevue/button';
import Skeleton from 'primevue/skeleton';
import { api } from '../services/api.js';
import { sesion, puede, esCuentaAxom, esAdmin } from '../services/sesion.js';
import { tema } from '../services/tema.js';
import logoAxomClaro from '../assets/marca/axom-claro.png';
import logoAxomOscuro from '../assets/marca/axom-oscuro.png';
import { MODULOS, grupoDe } from '../modulos.js';
import NumeroAnimado from '../components/NumeroAnimado.vue';
import { fechaEvento, fechaHora } from '../utils/fechas.js';
import {
  NIVELES,
  hoy,
  inicioSemana,
  sumarDias,
  totales,
  segundosATexto,
  actividadDe,
} from '../components/rutinas/catalogos.js';

// Cuenta de AXOM: el inicio lleva su logo (a color sobre blanco o sobre negro) y sus colores
const logoAxom = computed(() => (tema.value === 'oscuro' ? logoAxomOscuro : logoAxomClaro));

const momento = ref(new Date());
const hoyTexto = computed(() => hoy(momento.value));

// ---- Datos (null = cargando, undefined = no se pudo cargar) ----
const corredores = ref(null);
const eventos = ref(null);
const actividad = ref(null);
const actualizando = ref(false);
let intervalo;
const rutinasSemana = ref(null);
const encuestas = ref(null);
const activos = computed(() => corredores.value?.filter((c) => c.activo));

// ---- Lo que esta cuenta puede ver ----
const ver = computed(() => ({
  corredores: puede('corredores'),
  // AXOM: los módulos de actiVida no existen en este Monitor
  seguimiento: false,
  rutinas: false,
  eventos: false,
  encuestas: false,
}));
// Al final, la tarjeta de Registro de usuarios (no está en MODULOS: no es un permiso).
// La administradora va a Usuarios completo; las demás cuentas, al formulario de registro.
const misModulos = computed(() => [
  ...MODULOS.filter((m) => puede(m.id)),
  {
    id: 'registro-usuarios',
    grupoTitulo: 'Cuentas',
    icono: 'pi pi-user-plus',
    titulo: 'Registro de usuarios',
    descripcion: 'Da de alta a coaches y socios del Monitor.',
    acento: '#9b30ff',
    ruta: esAdmin.value ? { name: 'usuarios' } : { name: 'usuario-nuevo' },
  },
]);
// El servidor da el último movimiento solo a quien tiene alguno de estos módulos.
const verActividad = computed(() => false); // AXOM: aún no hay «último movimiento» propio
// ¿Sigue cargando algo que sí le toca ver?
const esperando = (permitido, valor) => permitido && valor === null;

// ---- Saludo ----
// Primer nombre, bonito: "ceciliaMata" o "cecilia mata" -> "Cecilia".
const nombre = computed(() => {
  const primero = (sesion.usuario?.nombre ?? '').trim().split(/\s+/)[0].split(/(?=[A-ZÁÉÍÓÚÑ])/)[0];
  return primero ? primero.charAt(0).toUpperCase() + primero.slice(1) : '';
});
const saludo = computed(() => {
  const hora = Number(
    new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: 'numeric', hourCycle: 'h23' }).format(momento.value)
  );
  if (hora < 12) return 'Buenos días';
  if (hora < 19) return 'Buenas tardes';
  return 'Buenas noches';
});
const fechaHoy = computed(() => {
  const texto = momento.value.toLocaleDateString('es-MX', {
    timeZone: 'America/Mexico_City',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
});

// ---- Actividad destacada ----
const tiposActividad = {
  evento: { detalle: 'Evento creado', accion: 'Ver evento', ruta: (slug) => ({ name: 'equipos', params: { slug } }) },
  inscripcion: { detalle: 'Nueva inscripción', accion: 'Ver participantes', ruta: (slug) => ({ name: 'equipos', params: { slug } }) },
  encuesta: { detalle: 'Encuesta guardada', accion: 'Ver encuesta', ruta: (id) => ({ name: 'encuesta', params: { id, seccion: 'preguntas' } }) },
  respuesta: { detalle: 'Nueva respuesta', accion: 'Ver respuestas', ruta: (id) => ({ name: 'encuesta', params: { id, seccion: 'respuestas' } }) },
  rutina: { detalle: 'Rutina guardada', accion: 'Ver rutina', ruta: (id) => ({ name: 'rutina', params: { id } }) },
  entrenamiento: { detalle: 'Entrenamiento registrado', accion: 'Ver seguimiento', ruta: (id) => ({ name: 'corredor', params: { id } }) },
};
const frases = [
  'Cada paso cuenta, también los de los días difíciles.',
  'Avanzar a tu ritmo también es avanzar.',
  'Lo que hoy cuesta, mañana te lleva más lejos.',
  'Tu mejor ritmo es el que te permite volver mañana.',
];

const destacado = computed(() => {
  const ultimo = actividad.value;
  const desde = momento.value.getTime() - 7 * 86_400_000;
  if (ultimo && new Date(ultimo.fecha).getTime() >= desde && tiposActividad[ultimo.tipo]) {
    const tipo = tiposActividad[ultimo.tipo];
    return {
      etiqueta: 'Último movimiento',
      icono: 'pi pi-bolt',
      titulo: ultimo.titulo,
      detalle: `${tipo.detalle} · ${fechaHora(ultimo.fecha)}`,
      accion: tipo.accion,
      ruta: tipo.ruta(ultimo.referencia),
    };
  }

  // La API de encuestas ya devuelve la que se guardó más recientemente al inicio.
  const encuesta = ver.value.encuestas ? encuestas.value?.[0] : null;
  if (encuesta) {
    return {
      etiqueta: 'Última encuesta',
      icono: 'pi pi-list-check',
      titulo: encuesta.titulo,
      detalle: encuesta.respuestas === 1 ? '1 respuesta' : `${encuesta.respuestas} respuestas`,
      accion: 'Ver encuesta',
      ruta: tiposActividad.encuesta.ruta(encuesta.id),
    };
  }

  const dia = Math.floor(Date.parse(hoyTexto.value) / 86_400_000);
  return { etiqueta: 'Frase del día', icono: 'pi pi-heart', titulo: frases[dia % frases.length] };
});

// ---- Números clave ----
const cifras = computed(() => [
  {
    modulo: 'corredores',
    etiqueta: 'Corredores',
    cargando: corredores.value === null,
    valor: activos.value?.length,
    detalle: 'activos en actiVida',
    icono: 'pi pi-users',
    color: '#17407a',
    ruta: { name: 'corredores' },
  },
  {
    modulo: 'eventos',
    etiqueta: 'Eventos',
    cargando: eventos.value === null,
    valor: eventos.value?.length,
    detalle: eventos.value ? `${eventos.value.filter((e) => e.registro_abierto).length} con inscripciones abiertas` : '',
    icono: 'pi pi-flag',
    color: '#8b4c16',
    ruta: { name: 'eventos' },
  },
  {
    modulo: 'rutinas',
    etiqueta: 'Rutinas esta semana',
    cargando: rutinasSemana.value === null,
    valor: rutinasSemana.value?.length,
    detalle: 'entre los 3 niveles',
    icono: 'pi pi-calendar',
    color: '#1f5468',
    ruta: { name: 'rutinas' },
  },
  {
    modulo: 'encuestas',
    etiqueta: 'Encuestas abiertas',
    cargando: encuestas.value === null,
    valor: encuestas.value?.filter((e) => e.abierta).length,
    detalle: encuestas.value
      ? `${encuestas.value.reduce((s, e) => s + e.respuestas, 0)} respuestas en total`
      : '',
    icono: 'pi pi-list-check',
    color: '#0b6480',
    ruta: { name: 'encuestas' },
  },
].filter((c) => ver.value[c.modulo]));

const tareas = computed(() => {
  const sinNivel = activos.value?.filter((c) => !c.nivel).length ?? 0;
  const sinRegistrar = activos.value?.filter((c) => c.pendientes_30d > 0).length ?? 0;
  const sinPreguntas = encuestas.value?.filter((e) => e.abierta && !e.num_preguntas) ?? [];
  return [
    {
      modulo: 'seguimiento',
      cantidad: sinRegistrar,
      titulo: sinRegistrar === 1 ? 'Corredor con entrenamientos sin registrar' : 'Corredores con entrenamientos sin registrar',
      detalle: 'Últimos 30 días',
      icono: 'pi pi-calendar-clock',
      ruta: { name: 'seguimiento', query: { estado: 'pendientes' } },
    },
    {
      modulo: 'seguimiento',
      cantidad: sinNivel,
      titulo: sinNivel === 1 ? 'Corredor sin nivel asignado' : 'Corredores sin nivel asignado',
      icono: 'pi pi-sitemap',
      ruta: { name: 'seguimiento', query: { estado: 'sin-nivel' } },
    },
    {
      modulo: 'encuestas',
      cantidad: sinPreguntas.length,
      titulo: sinPreguntas.length === 1 ? 'Encuesta abierta sin preguntas' : 'Encuestas abiertas sin preguntas',
      icono: 'pi pi-list-check',
      ruta: sinPreguntas.length === 1
        ? { name: 'encuesta', params: { id: sinPreguntas[0].id, seccion: 'preguntas' } }
        : { name: 'encuestas', query: { estado: 'sin-preguntas' } },
    },
  ].filter((t) => ver.value[t.modulo] && t.cantidad > 0);
});
// "Por atender" sale de Seguimiento y de Encuestas
const verPendientes = computed(() => ver.value.seguimiento || ver.value.encuestas);
const cargandoPendientes = computed(
  () => esperando(ver.value.seguimiento, corredores.value) || esperando(ver.value.encuestas, encuestas.value)
);
const pendientesIncompletos = computed(
  () => (ver.value.seguimiento && !corredores.value) || (ver.value.encuestas && !encuestas.value)
);
const siguienteEvento = computed(() => eventos.value?.find((e) => e.fecha && new Date(e.fecha) >= momento.value));

// ---- Rutinas de hoy, por nivel ----
const rutinasHoy = computed(() =>
  NIVELES.map((n) => ({
    ...n,
    rutinas: (rutinasSemana.value ?? []).filter((r) => r.fecha === hoyTexto.value && r.nivel === n.valor),
  }))
);
function resumen(r) {
  const t = totales(r.bloques);
  return [t.km ? `${t.km} km` : '', t.seg ? segundosATexto(t.seg) : ''].filter(Boolean).join(' · ');
}

// ---- Carga: cada cosa por su lado ----
async function cargar(peticion, destino) {
  try {
    destino.value = await peticion();
  } catch {
    destino.value = undefined; // la tarjeta muestra "—" en lugar de romper la página
  }
}

async function actualizar() {
  if (actualizando.value) return;
  actualizando.value = true;
  momento.value = new Date();
  const lunes = inicioSemana(hoyTexto.value);
  const v = ver.value;
  try {
    await Promise.all([
      (v.corredores || v.seguimiento) && cargar(() => api.listarCorredores(), corredores),
      v.eventos && cargar(() => api.admin.eventos(), eventos),
      verActividad.value && cargar(() => api.admin.actividadReciente(), actividad),
      v.rutinas && cargar(() => api.admin.rutinas(lunes, sumarDias(lunes, 6)), rutinasSemana),
      v.encuestas && cargar(() => api.admin.encuestas(), encuestas),
    ]);
  } finally {
    actualizando.value = false;
  }
}

onMounted(() => {
  actualizar();
  intervalo = setInterval(() => {
    if (document.visibilityState === 'visible') actualizar();
  }, 60_000);
});
onUnmounted(() => clearInterval(intervalo));
</script>

<template>
  <section class="inicio" :class="{ 'inicio-axom': esCuentaAxom }">
    <!-- ============ 1. Saludo y actividad reciente ============ -->
    <header class="portada">
      <div v-if="!esCuentaAxom" class="rayas" aria-hidden="true"><span /><span /><span /></div>

      <div class="saludo">
        <img v-if="esCuentaAxom" :src="logoAxom" alt="AXOM" class="portada-logo" width="280" height="101" />
        <p class="fecha">{{ fechaHoy }}</p>
        <h1>{{ saludo }}<template v-if="nombre">, {{ nombre }}</template> <span class="mano" aria-hidden="true">👋</span></h1>
        <p v-if="esCuentaAxom" class="lema">Entrenamiento integral híbrido: <strong>fuerza + resistencia + ciencia</strong>.</p>
        <p v-else class="lema">No es sólo correr, se trata de <strong>avanzar</strong>.</p>
      </div>

      <article class="destacado">
        <template v-if="esperando(verActividad, actividad) || esperando(ver.encuestas, encuestas)">
          <Skeleton width="55%" height="0.9rem" />
          <Skeleton width="80%" height="1.5rem" />
        </template>
        <template v-else>
          <span class="destacado-etiqueta"><i :class="destacado.icono" /> {{ destacado.etiqueta }}</span>
          <h2>{{ destacado.titulo }}</h2>
          <p v-if="destacado.detalle">{{ destacado.detalle }}</p>
          <RouterLink v-if="destacado.ruta" :to="destacado.ruta" custom v-slot="{ href, navigate }">
            <Button as="a" :href="href" :label="destacado.accion" icon="pi pi-arrow-right" icon-pos="right" size="small" class="boton-claro" @click="navigate" />
          </RouterLink>
        </template>
      </article>
    </header>

    <!-- ============ 2. Números clave ============ -->
    <div v-if="cifras.length" class="cifras" :style="{ '--columnas': cifras.length }">
      <RouterLink v-for="(c, i) in cifras" :key="c.etiqueta" :to="c.ruta" class="cifra" :style="{ '--color': c.color, '--orden': i }">
        <span class="cifra-icono"><i :class="c.icono" /></span>
        <span class="cifra-etiqueta">{{ c.etiqueta }}</span>
        <Skeleton v-if="c.cargando" width="3rem" height="2rem" class="cifra-valor" />
        <NumeroAnimado v-else :valor="c.valor ?? null" class="cifra-valor" />
        <span class="cifra-detalle">{{ c.detalle }}</span>
      </RouterLink>
    </div>

    <section class="accesos" aria-labelledby="titulo-modulos">
      <header class="bloque-titulo">
        <h2 id="titulo-modulos"><i class="pi pi-th-large" aria-hidden="true" /> Módulos</h2>
        <span class="modulos-ayuda">De lo general a lo específico</span>
      </header>
      <!-- Solo la tarjeta de registro = todavía sin módulos asignados -->
      <p v-if="misModulos.length === 1" class="sin-modulos">
        <i class="pi pi-lock" aria-hidden="true" />
        Todavía no tienes módulos asignados. Pídele a la administradora que te dé acceso a lo que necesitas.
      </p>
      <nav class="modulos" aria-label="Módulos del Monitor">
        <RouterLink
          v-for="(m, i) in misModulos"
          :key="m.id"
          :to="m.ruta"
          class="modulo"
          :data-modulo="m.id"
          :style="{ '--orden': i, '--acento': m.acento }"
        >
          <span class="modulo-icono"><i :class="m.icono" aria-hidden="true" /></span>
          <span class="modulo-flecha"><i class="pi pi-arrow-up-right" aria-hidden="true" /></span>
          <span class="modulo-texto">
            <span class="modulo-grupo">{{ m.grupoTitulo ?? grupoDe(m.grupo)?.titulo }}</span>
            <strong>{{ m.titulo }}</strong>
            <small>{{ m.descripcion }}</small>
          </span>
        </RouterLink>
      </nav>
    </section>

    <section v-if="ver.rutinas" class="bloque entrenamiento" aria-labelledby="titulo-entrenamiento">
      <header class="bloque-titulo">
        <h2 id="titulo-entrenamiento"><i class="pi pi-bolt" aria-hidden="true" /> Entrenamiento de hoy</h2>
        <RouterLink :to="{ name: 'rutinas' }" class="ver-todo">Ver semana <i class="pi pi-arrow-right" /></RouterLink>
      </header>

      <ul class="hoy">
        <li v-for="n in rutinasHoy" :key="n.valor" class="hoy-nivel" :style="{ '--color-nivel': n.color }">
          <span class="hoy-nombre"><span class="punto" aria-hidden="true" />{{ n.etiqueta }}</span>

          <Skeleton v-if="rutinasSemana === null" height="1.2rem" />
          <span v-else-if="!rutinasSemana" class="panel-detalle">No se pudieron consultar las rutinas.</span>
          <template v-else-if="n.rutinas.length">
            <RouterLink v-for="r in n.rutinas" :key="r.id" :to="{ name: 'rutina', params: { id: r.id } }" class="hoy-rutina">
              <i :class="actividadDe(r.actividad).icono" />
              <span class="hoy-titulo">{{ r.titulo }}</span>
              <small v-if="resumen(r)">{{ resumen(r) }}</small>
            </RouterLink>
          </template>
          <RouterLink
            v-else
            :to="{ name: 'rutina-nueva', query: { fecha: hoyTexto, nivel: n.valor } }"
            class="hoy-vacio"
          >
            <i class="pi pi-plus" /> Sin rutina — crear una
          </RouterLink>
        </li>
      </ul>
    </section>

    <div v-if="verPendientes || siguienteEvento" class="columnas" :class="{ 'sin-evento': !siguienteEvento || !verPendientes }">
      <section v-if="verPendientes" class="bloque">
        <header class="bloque-titulo">
          <h2><i class="pi pi-inbox" /> Por atender</h2>
          <Button label="Actualizar" icon="pi pi-refresh" size="small" text :loading="actualizando" @click="actualizar" />
        </header>
        <Skeleton v-if="cargandoPendientes" height="3rem" />
        <template v-else>
          <ul v-if="tareas.length" class="tareas">
            <li v-for="t in tareas" :key="t.icono">
              <RouterLink :to="t.ruta" class="tarea">
                <span class="tarea-icono"><i :class="t.icono" /></span>
                <span><strong>{{ t.cantidad }} {{ t.titulo.toLowerCase() }}</strong><small v-if="t.detalle">{{ t.detalle }}</small></span>
                <i class="pi pi-chevron-right" />
              </RouterLink>
            </li>
          </ul>
          <p v-else-if="!pendientesIncompletos" class="panel-detalle">Estás al día con el seguimiento.</p>
          <p v-if="pendientesIncompletos" class="panel-detalle">Algunos pendientes no se pudieron consultar.</p>
        </template>
      </section>

      <section v-if="siguienteEvento" class="bloque">
        <header class="bloque-titulo">
          <h2><i class="pi pi-flag" /> Próximo evento</h2>
          <RouterLink :to="{ name: 'eventos' }" class="ver-todo">Ver eventos <i class="pi pi-arrow-right" /></RouterLink>
        </header>
        <RouterLink :to="{ name: 'equipos', params: { slug: siguienteEvento.slug } }" class="evento-proximo">{{ siguienteEvento.nombre }}</RouterLink>
        <p class="panel-detalle">{{ fechaEvento(siguienteEvento.fecha) }}<template v-if="siguienteEvento.lugar"> · {{ siguienteEvento.lugar }}</template></p>
        <p class="panel-detalle"><strong>{{ siguienteEvento.inscritos }}<template v-if="siguienteEvento.cupo"> de {{ siguienteEvento.cupo }}</template></strong> inscritos · {{ siguienteEvento.registro_abierto ? 'Registro abierto' : 'Registro cerrado' }}</p>
      </section>
    </div>
  </section>
</template>

<style scoped>
.inicio {
  --azul-noche: #0b2a52;
  --azul-marca: #0b3466;
  --azul-claro: #17407a;
  --verde-marca: #23a455;
  --verde-brillo: #3ddc84;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

/* ---------------- 1. Portada ---------------- */
.portada {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 420px);
  align-items: center;
  gap: 2rem;
  padding: clamp(1.5rem, 3vw, 2.5rem);
  border-radius: 20px;
  background:
    radial-gradient(circle at 8% 0%, rgb(61 220 132 / 0.2), transparent 40%),
    linear-gradient(135deg, var(--azul-claro) 0%, var(--azul-marca) 50%, var(--azul-noche) 100%);
  box-shadow: 0 18px 40px -18px rgb(11 42 82 / 0.55);
  color: white;
  animation: aparecer 600ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
}
/* Luz verde que se mueve despacio detrás del saludo */
.portada::after {
  position: absolute;
  inset: auto -10% -60% auto;
  width: 28rem;
  height: 28rem;
  border-radius: 50%;
  background: radial-gradient(circle, rgb(61 220 132 / 0.18), transparent 65%);
  content: '';
  pointer-events: none;
  animation: respirar 9s ease-in-out infinite alternate;
}
.mano {
  display: inline-block;
  transform-origin: 70% 80%;
  animation: saludar 2.4s ease-in-out 700ms 2;
}
.rayas {
  position: absolute;
  top: -10px;
  left: 46%;
  display: flex;
  gap: 12px;
  transform: skewX(-24deg);
  opacity: 0.35;
  pointer-events: none;
}
.rayas span {
  width: 12px;
  height: 120px;
  border-radius: 3px;
  background: linear-gradient(180deg, var(--verde-brillo), rgb(61 220 132 / 0.2));
  animation: zancada 3.2s ease-in-out infinite;
}
.rayas span:nth-child(2) { animation-delay: 0.25s; }
.rayas span:nth-child(3) { animation-delay: 0.5s; }
.rayas span:nth-child(2) {
  height: 90px;
}
.rayas span:nth-child(3) {
  height: 60px;
}
.saludo {
  position: relative;
  z-index: 1;
}
.fecha {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--verde-brillo);
}
.saludo h1 {
  margin: 0.4rem 0;
  font-size: clamp(1.7rem, 3vw, 2.4rem);
  line-height: 1.15;
}
.lema {
  margin: 0;
  font-size: 1.05rem;
  opacity: 0.85;
}

.destacado {
  position: relative;
  display: grid;
  justify-items: start;
  gap: 0.65rem;
  min-width: 0;
  padding: 1.25rem;
  border: 1px solid rgb(255 255 255 / 0.16);
  border-radius: 16px;
  background: rgb(255 255 255 / 0.08);
  backdrop-filter: blur(6px);
  z-index: 1;
  animation: aparecer-lado 650ms cubic-bezier(0.2, 0.8, 0.2, 1) 150ms backwards;
}
.destacado-etiqueta {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--verde-brillo);
}
.destacado h2 {
  margin: 0;
  font-size: 1.25rem;
  overflow-wrap: anywhere;
}
.destacado p {
  margin: 0;
  font-size: 0.85rem;
  opacity: 0.85;
}
.boton-claro {
  margin-top: 0.2rem;
  background: white !important;
  border-color: white !important;
  color: var(--azul-marca) !important;
}

/* ---------------- 2. Números clave ---------------- */
.cifras {
  display: grid;
  /* tantas columnas como cifras pueda ver (máximo 4) */
  grid-template-columns: repeat(min(var(--columnas, 4), 4), minmax(0, 1fr));
  gap: 1rem;
}
.cifra {
  display: grid;
  grid-template-columns: auto 1fr;
  grid-template-areas:
    'icono etiqueta'
    'icono valor'
    'icono detalle';
  column-gap: 0.85rem;
  align-items: center;
  padding: 1rem 1.1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 16px;
  background: var(--p-content-background);
  color: inherit;
  text-decoration: none;
  transition: transform 200ms ease, box-shadow 200ms ease, border-color 200ms ease;
  animation: aparecer 500ms ease-out calc(150ms + var(--orden) * 70ms) backwards;
}
.cifra:hover,
.cifra:focus-visible {
  transform: translateY(-3px);
  border-color: color-mix(in srgb, var(--color) 30%, var(--p-content-background));
  box-shadow: 0 10px 24px color-mix(in srgb, var(--color) 14%, transparent);
}
.cifra:hover .cifra-icono {
  transform: scale(1.08) rotate(-6deg);
}
.cifra-icono {
  grid-area: icono;
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color) 10%, var(--p-content-background));
  color: var(--color);
  font-size: 1.15rem;
  transition: transform 250ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.cifra-etiqueta {
  grid-area: etiqueta;
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
}
.cifra-valor {
  grid-area: valor;
  font-size: 1.8rem;
  font-weight: 700;
  line-height: 1.1;
  color: var(--p-text-color);
}
.cifra-detalle {
  grid-area: detalle;
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}

.sin-modulos {
  display: flex;
  gap: 0.6rem;
  align-items: baseline;
  margin: 0 0 0.9rem;
  padding: 1rem 1.15rem;
  border: 1px dashed var(--p-content-border-color);
  border-radius: 16px;
  color: var(--p-text-muted-color);
}

/* ---------------- Paneles de seguimiento ---------------- */
.columnas {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}
.sin-evento { grid-template-columns: minmax(0, 1fr); }
.tareas { margin: 0; padding: 0; list-style: none; }
.tarea {
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr) auto;
  gap: 0.7rem;
  align-items: center;
  padding: 0.55rem 0.35rem;
  border-radius: 8px;
  color: inherit;
  text-decoration: none;
}
.tarea:hover, .tarea:focus-visible { background: var(--fondo-suave); }
.tarea-icono { color: var(--p-primary-color); text-align: center; }
.tarea small { display: block; margin-top: 0.15rem; color: var(--p-text-muted-color); }
.evento-proximo { color: var(--p-primary-color); font-weight: 700; overflow-wrap: anywhere; }
.panel-detalle { margin: 0.25rem 0 0; color: var(--p-text-muted-color); font-size: 0.875rem; overflow-wrap: anywhere; }
.bloque {
  animation: aparecer 550ms ease-out 450ms backwards;
  padding: 1.25rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 16px;
  background: var(--p-content-background);
}
.bloque-titulo {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}
.bloque-titulo h2 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 1.05rem;
  color: var(--p-primary-color);
}
.bloque-titulo h2 .pi {
  color: var(--verde-marca);
}
.ver-todo {
  font-size: 0.85rem;
  color: var(--p-primary-color);
  text-decoration: none;
}
.ver-todo:hover {
  text-decoration: underline;
}

/* Entrenamiento de hoy */
.entrenamiento .bloque-titulo {
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
}
.hoy {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.8rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.hoy-nivel {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
  padding: 0.9rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-left: 4px solid var(--color-nivel);
  border-radius: 12px;
  background: linear-gradient(100deg, color-mix(in srgb, var(--color-nivel) 8%, var(--p-content-background)), var(--p-content-background));
}
.hoy-nombre {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--p-text-muted-color);
}
.punto {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--color-nivel);
}
.hoy-rutina {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.5rem;
  color: var(--p-text-color);
  text-decoration: none;
}
.hoy-rutina .pi {
  color: var(--p-orange-500);
  font-size: 0.85rem;
}
.hoy-titulo {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.hoy-rutina:hover .hoy-titulo {
  text-decoration: underline;
}
.hoy-rutina small {
  color: var(--p-text-muted-color);
}
.hoy-vacio {
  font-size: 0.85rem;
  color: var(--p-text-muted-color);
  text-decoration: none;
}
.hoy-vacio:hover {
  color: var(--p-primary-color);
}

/* Módulos */
.accesos .bloque-titulo {
  margin: 0.2rem 0 0.75rem;
}
.accesos .bloque-titulo h2 {
  font-size: clamp(1.15rem, 2vw, 1.4rem);
  letter-spacing: -0.025em;
}
.accesos .bloque-titulo {
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
}
.modulos-ayuda {
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
}
.modulos {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.9rem;
}
.modulo-grupo {
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: color-mix(in srgb, var(--acento) 70%, var(--p-content-background));
}
.modulo {
  --acento: #17407a;
  --tinte: color-mix(in srgb, var(--acento) 8%, var(--p-content-background));
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: auto 1fr;
  align-items: center;
  gap: 0.85rem;
  min-width: 0;
  padding: 1rem 1.15rem;
  border: 1px solid color-mix(in srgb, var(--acento) 17%, var(--p-content-background));
  border-radius: 16px;
  background: linear-gradient(145deg, var(--p-content-background) 30%, var(--tinte));
  box-shadow: 0 2px 5px rgb(11 42 82 / 0.04);
  color: var(--p-text-color);
  text-decoration: none;
  transition: transform 200ms ease, box-shadow 200ms ease, border-color 200ms ease;
  animation: entrada-modulo 450ms cubic-bezier(0.2, 0.8, 0.2, 1) calc(250ms + var(--orden) * 55ms) backwards;
}
.modulo::before {
  position: absolute;
  z-index: -1;
  top: -4.4rem;
  right: -2.8rem;
  width: 10rem;
  height: 10rem;
  border: 1px solid color-mix(in srgb, var(--acento) 15%, transparent);
  border-radius: 50%;
  box-shadow: 0 0 0 0.75rem color-mix(in srgb, var(--acento) 5%, transparent);
  content: '';
  transition: transform 500ms ease;
}
.modulo:focus-visible {
  outline: 3px solid var(--acento);
  outline-offset: 3px;
}
.modulo-icono {
  display: grid;
  place-items: center;
  width: 2.8rem;
  height: 2.8rem;
  border-radius: 11px;
  background: linear-gradient(145deg, color-mix(in srgb, var(--acento) 85%, var(--p-content-background)), var(--acento));
  box-shadow: 0 4px 10px color-mix(in srgb, var(--acento) 22%, transparent);
  color: white;
  font-size: 1.1rem;
  transition: transform 300ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.modulo-flecha {
  display: grid;
  place-items: center;
  width: 1.9rem;
  height: 1.9rem;
  border: 1px solid color-mix(in srgb, var(--acento) 18%, var(--p-content-background));
  border-radius: 50%;
  background: var(--p-content-background);
  color: var(--acento);
  transition: transform 200ms ease, background-color 200ms ease, color 200ms ease;
}
.modulo-flecha .pi {
  font-size: 0.7rem;
}
.modulo-texto {
  display: grid;
  grid-column: 1 / -1;
  align-self: start;
  gap: 0.25rem;
  overflow-wrap: anywhere;
}
.modulo-texto strong {
  color: var(--acento);
  font-size: 1.05rem;
}
.modulo-texto small {
  color: var(--p-text-muted-color);
  font-size: 0.83rem;
  line-height: 1.4;
}
.modulo:focus-visible .modulo-flecha {
  background: var(--acento);
  color: white;
}
@media (hover: hover) {
  .modulo:hover {
    transform: translateY(-3px);
    border-color: color-mix(in srgb, var(--acento) 38%, var(--p-content-background));
    box-shadow: 0 10px 22px color-mix(in srgb, var(--acento) 16%, transparent);
  }
  .modulo:hover .modulo-icono {
    transform: scale(1.1) rotate(-8deg);
  }
  .modulo:hover::before {
    transform: scale(1.15);
  }
  .modulo:hover .modulo-flecha {
    transform: translate(2px, -2px);
    background: var(--acento);
    color: white;
  }
}
@keyframes entrada-modulo {
  from { opacity: 0; transform: translateY(14px) scale(0.97); }
}
@keyframes aparecer {
  from { opacity: 0; transform: translateY(12px); }
}
@keyframes aparecer-lado {
  from { opacity: 0; transform: translateX(18px); }
}
@keyframes respirar {
  from { transform: translate(0, 0) scale(1); opacity: 0.7; }
  to { transform: translate(-6rem, -3rem) scale(1.2); opacity: 1; }
}
@keyframes zancada {
  0%, 100% { transform: translateY(0); opacity: 0.8; }
  50% { transform: translateY(14px); opacity: 1; }
}
@keyframes saludar {
  0%, 60%, 100% { transform: rotate(0deg); }
  10%, 30% { transform: rotate(16deg); }
  20%, 40% { transform: rotate(-8deg); }
  50% { transform: rotate(10deg); }
}
@media (prefers-reduced-motion: reduce) {
  .modulo,
  .modulo-flecha,
  .modulo-icono,
  .cifra,
  .cifra-icono,
  .portada,
  .portada::after,
  .rayas span,
  .mano,
  .destacado,
  .bloque {
    animation: none;
    transition: none;
  }
  .modulo:hover,
  .modulo:hover .modulo-flecha,
  .cifra:hover,
  .cifra:focus-visible {
    transform: none;
  }
}

/* ---------------- Pantallas chicas ---------------- */
@media (max-width: 1000px) {
  .modulos {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .cifras {
    grid-template-columns: repeat(min(var(--columnas, 4), 2), minmax(0, 1fr));
  }
  .columnas {
    /* minmax(0, ...) deja que el texto largo se recorte en vez de ensanchar la página */
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 760px) {
  .portada {
    grid-template-columns: 1fr;
    gap: 1.25rem;
  }
  .rayas {
    left: auto;
    right: 1rem;
  }
  .modulos {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .hoy {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 480px) {
  .cifras {
    gap: 0.6rem;
  }
  .cifra {
    padding: 0.8rem;
    column-gap: 0.6rem;
  }
  .cifra-icono {
    width: 2.2rem;
    height: 2.2rem;
    font-size: 1rem;
  }
  .cifra-valor {
    font-size: 1.4rem;
  }
  .modulos {
    gap: 0.65rem;
  }
  .modulo {
    gap: 0.65rem;
    padding: 0.8rem;
  }
  .modulo-icono {
    width: 2.35rem;
    height: 2.35rem;
  }
  .modulo-texto strong {
    font-size: 0.95rem;
  }
}
@media (max-width: 340px) {
  .modulos { grid-template-columns: minmax(0, 1fr); }
}

/* Modo oscuro: los colores de acento se aclaran para leerse sobre fondo oscuro */
:root.modo-oscuro .cifra-icono {
  background: color-mix(in srgb, var(--color) 22%, transparent);
  color: color-mix(in srgb, var(--color) 55%, white);
}
:root.modo-oscuro .modulo-texto strong,
:root.modo-oscuro .modulo-grupo {
  color: color-mix(in srgb, var(--acento) 55%, white);
}

/* ---------------- Cuentas de AXOM: su logo y sus colores (variables en estilos/axom.css) ---------------- */
.inicio-axom .portada {
  border: 1px solid var(--axom-borde);
  background:
    radial-gradient(circle at 100% 0%, rgb(155 48 255 / 0.16), transparent 45%),
    radial-gradient(circle at 0% 100%, rgb(217 173 69 / 0.14), transparent 45%),
    var(--axom-superficie);
  box-shadow: 0 18px 40px -24px rgb(43 43 45 / 0.45);
  color: var(--axom-tinta);
}
/* La firma dorado → morado abajo, en vez de la luz verde de actiVida */
.inicio-axom .portada::after {
  inset: auto 0 0 0;
  width: auto;
  height: 5px;
  border-radius: 0;
  background: var(--axom-firma);
  animation: none;
}
.portada-logo {
  display: block;
  width: min(280px, 80%);
  height: auto;
  margin-bottom: 1rem;
}
.inicio-axom .fecha {
  color: var(--axom-oro-texto);
}
.inicio-axom .lema {
  color: var(--p-text-muted-color);
  opacity: 1;
}
.inicio-axom .lema strong {
  color: var(--axom-morado-texto);
}
.inicio-axom .destacado {
  border-color: var(--axom-borde);
  background: var(--axom-superficie-2);
}
.inicio-axom .destacado-etiqueta {
  color: var(--axom-oro-texto);
}
.inicio-axom .boton-claro {
  border-color: transparent !important;
  background: var(--axom-boton) !important;
  color: #ffffff !important;
}
.inicio-axom .bloque-titulo h2 {
  color: var(--axom-tinta);
}
.inicio-axom .bloque-titulo h2 .pi {
  color: var(--axom-oro);
}
.inicio-axom .modulo {
  --acento: var(--axom-morado-texto) !important;
  border-top: 3px solid var(--axom-oro);
}
.inicio-axom .modulo-icono {
  background: var(--axom-boton);
}
.inicio-axom .modulo-grupo {
  color: var(--axom-oro-texto) !important;
}
</style>
