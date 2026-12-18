<script setup>
// Perfil de un atleta AXOM: quién es, el resultado de su última evaluación
// (umbral, calificaciones, prioridades y zonas) y el historial de todas.
// Se abre desde Inicio (PanelEvaluaciones) o desde la tabla del grupo.
import { computed, ref, watch } from 'vue';
import InputText from 'primevue/inputtext';
import { useToast } from 'primevue/usetoast';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Skeleton from 'primevue/skeleton';
import Tag from 'primevue/tag';
import EnlaceVolver from '../components/EnlaceVolver.vue';
import EtiquetaChip from '../components/EtiquetaChip.vue';
import { ETIQUETA_AXOM } from '../utils/etiquetas.js';
import { colorNivelGeneral, estrellas, momentoDe, ritmoATexto, zonasDeLactato } from '../components/evaluaciones/catalogos.js';
import { fechaCorta } from '../components/rutinas/catalogos.js';
import { api } from '../services/api.js';
import { esSocio, puede } from '../services/sesion.js';

const props = defineProps({ id: { type: [String, Number], required: true } });
const router = useRouter();
const toast = useToast();

// ---- Acceso a la app de atletas (axom-app) ----
// Dirección de la app: VITE_APP_URL en producción; en desarrollo, la misma compu en el puerto 5374.
const URL_APP = import.meta.env.VITE_APP_URL || (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:5374/` : '');
const enlaceApp = ref('');
const invitando = ref(false);
const estadoApp = computed(() => ({
  activa: { texto: 'Ya entra a su app', icono: 'pi pi-check-circle', clase: 'ok' },
  invitado: { texto: 'Invitación enviada, falta que la active', icono: 'pi pi-clock', clase: '' },
}[atleta.value?.cuenta_app] ?? { texto: 'Todavía no tiene acceso a su app', icono: 'pi pi-mobile', clase: '' }));

async function invitarApp() {
  if (invitando.value) return;
  invitando.value = true;
  try {
    const url = new URL(URL_APP || location.origin);
    const { codigo, usuario } = await api.admin.invitarCorredor(atletaId.value);
    url.hash = `activar=${codigo}`;
    enlaceApp.value = url.href;
    if (usuario) atleta.value.usuario_app = usuario;
    if (atleta.value.cuenta_app !== 'activa') atleta.value.cuenta_app = 'invitado';
  } catch (e) {
    if (e.status !== 401) toast.add({ severity: 'error', summary: 'No se creó el acceso', detail: e.message, life: 5000 });
  } finally {
    invitando.value = false;
  }
}
async function copiarEnlace() {
  try {
    await navigator.clipboard.writeText(mensajeApp.value);
    toast.add({ severity: 'success', summary: 'Enlace copiado', life: 2500 });
  } catch {
    toast.add({ severity: 'warn', summary: 'Cópialo a mano', detail: 'El navegador no dejó copiar.', life: 4000 });
  }
}
// Lo que se le manda: su usuario y el enlace (ahí elige su contraseña; nadie más la conoce).
const mensajeApp = computed(() => [
  `Hola ${atleta.value?.nombre?.split(' ')[0] ?? ''}, ya puedes ver tu evaluación AXOM.`,
  atleta.value?.usuario_app ? `Tu usuario: ${atleta.value.usuario_app}` : '',
  `Abre este enlace y elige tu contraseña (sirve una sola vez, dura 7 días): ${enlaceApp.value}`,
].filter(Boolean).join('\n'));
const enlaceWhatsapp = computed(() => `https://wa.me/?text=${encodeURIComponent(mensajeApp.value)}`);

const atletaId = computed(() => Number(props.id));
const atleta = ref(null); // { id, nombre, organizaciones: [ids] }
const organizaciones = ref([]);
const evaluaciones = ref(null); // las suyas, de la más reciente a la más vieja
const detalle = ref(null); // la última, completa (zonas, prioridades)
const error = ref('');

async function cargar() {
  error.value = '';
  atleta.value = detalle.value = evaluaciones.value = null;
  try {
    const [lista, atletas, orgs] = await Promise.all([
      api.admin.evaluaciones.listar(),
      api.admin.axom.atletas(),
      esSocio.value ? Promise.resolve([]) : api.admin.axom.organizaciones().catch(() => []),
    ]);
    organizaciones.value = orgs;
    const suyas = lista
      .filter((e) => e.corredor_id === atletaId.value)
      .sort((a, b) => (a.fecha === b.fecha ? b.id - a.id : a.fecha < b.fecha ? 1 : -1));
    atleta.value = atletas.find((a) => a.id === atletaId.value)
      ?? (suyas[0] ? { id: atletaId.value, nombre: suyas[0].corredor_nombre, organizaciones: [] } : null);
    if (!atleta.value) {
      error.value = 'No encontramos a este atleta en AXOM.';
      return;
    }
    evaluaciones.value = suyas;
    if (suyas[0]) detalle.value = await api.admin.evaluaciones.obtener(suyas[0].id).catch(() => null);
  } catch (e) {
    if (e.status !== 401) error.value = e.message;
  }
}
watch(atletaId, cargar, { immediate: true });

const ultima = computed(() => evaluaciones.value?.[0] ?? null);
const anterior = computed(() => evaluaciones.value?.find((e, i) => i > 0 && e.umbral_seg) ?? null);
const susOrganizaciones = computed(() =>
  organizaciones.value.filter((o) => atleta.value?.organizaciones?.includes(o.id)).map((o) => o.nombre)
);

// Cuánto cambió el umbral contra la evaluación anterior (menos segundos = más rápido)
const cambioUmbral = computed(() => {
  const a = ultima.value?.umbral_seg;
  const b = anterior.value?.umbral_seg;
  if (!a || !b || ultima.value.id === anterior.value.id) return null;
  const dif = Math.round(b - a);
  if (!dif) return { texto: 'Igual que la anterior', mejora: null };
  return { texto: `${Math.abs(dif)} s/km ${dif > 0 ? 'más rápido' : 'más lento'} que el ${fechaCorta(anterior.value.fecha)}`, mejora: dif > 0 };
});

const capacidades = computed(() => {
  const r = ultima.value?.resultado ?? {};
  return [
    { nombre: 'Base aeróbica', valor: r.base_aerobica },
    { nombre: 'Tolerancia al lactato', valor: r.tolerancia },
    { nombre: 'VO₂máx', valor: r.vo2max },
    { nombre: 'Para HYROX', valor: r.hyrox },
  ];
});

const prioridades = computed(() => {
  const lista = (detalle.value?.prioridades ?? []).filter(Boolean);
  if (lista.length) return lista;
  const una = ultima.value?.prioridad || ultima.value?.resultado?.area_mejora;
  return una ? [una] : [];
});
const zonas = computed(() => (detalle.value?.lactato ? zonasDeLactato(detalle.value.lactato) : []));
const fcUmbral = computed(() => detalle.value?.lactato?.fc_umbral ?? null);

const nuevaEvaluacion = () => router.push({ name: 'evaluaciones', query: { nueva: atletaId.value } });
const abrir = (id) => router.push({ name: 'evaluacion', params: { id } });
</script>

<template>
  <section class="perfil">
    <EnlaceVolver v-if="!esSocio" :to="{ name: 'home' }">Regresar al inicio</EnlaceVolver>
    <EnlaceVolver v-else :to="{ name: 'evaluaciones' }">Regresar a evaluaciones</EnlaceVolver>

    <Message v-if="error" severity="error">{{ error }}</Message>

    <template v-else>
      <!-- Quién es -->
      <header class="cabecera">
        <span class="inicial" aria-hidden="true">{{ atleta?.nombre?.charAt(0) ?? '' }}</span>
        <div class="identidad">
          <Skeleton v-if="!atleta" width="14rem" height="2rem" />
          <h1 v-else>{{ atleta.nombre }}</h1>
          <p class="meta">
            <EtiquetaChip :etiqueta="ETIQUETA_AXOM" />
            <Tag v-for="o in susOrganizaciones" :key="o" :value="o" severity="secondary" rounded />
            <span v-if="evaluaciones">
              {{ evaluaciones.length === 1 ? '1 evaluación' : `${evaluaciones.length} evaluaciones` }}<template v-if="evaluaciones.length"> · desde {{ fechaCorta(evaluaciones[evaluaciones.length - 1].fecha) }}</template>
            </span>
          </p>
        </div>
        <div class="acciones">
          <RouterLink v-if="puede('corredores')" :to="{ name: 'corredor', params: { id: atletaId } }" custom v-slot="{ href, navigate }">
            <Button as="a" :href="href" label="Ficha completa" icon="pi pi-id-card" severity="secondary" outlined @click="navigate" />
          </RouterLink>
          <Button label="Nueva evaluación" icon="pi pi-plus" @click="nuevaEvaluacion" />
        </div>
      </header>

      <!-- Su cuenta en la app: el enlace se crea aquí y se le manda por WhatsApp -->
      <section v-if="atleta && !esSocio" class="app-atleta">
        <span class="app-estado" :class="estadoApp.clase">
          <i :class="estadoApp.icono" aria-hidden="true" /> {{ estadoApp.texto }}
          <template v-if="atleta.usuario_app"> · Usuario <strong class="usuario-app">{{ atleta.usuario_app }}</strong></template>
        </span>
        <Button
          :label="atleta.cuenta_app === 'activa' ? 'Nueva contraseña (enlace)' : atleta.cuenta_app ? 'Nuevo enlace de acceso' : 'Crear acceso a su app'"
          icon="pi pi-mobile"
          size="small"
          :severity="atleta.cuenta_app ? 'secondary' : undefined"
          :outlined="Boolean(atleta.cuenta_app)"
          :loading="invitando"
          @click="invitarApp"
        />
        <div v-if="enlaceApp" class="app-enlace">
          <label for="enlace-app">Mándale su usuario y este enlace solo a {{ atleta.nombre.split(' ')[0] }}. Ahí elige su contraseña; dura 7 días y se usa una vez.</label>
          <InputText id="enlace-app" :model-value="enlaceApp" readonly fluid @focus="$event.target.select()" />
          <div class="app-botones">
            <Button label="Copiar usuario y enlace" icon="pi pi-copy" size="small" outlined @click="copiarEnlace" />
            <Button as="a" :href="enlaceWhatsapp" target="_blank" rel="noopener" label="Enviar por WhatsApp" icon="pi pi-whatsapp" size="small" severity="secondary" outlined />
          </div>
        </div>
      </section>

      <div v-if="!evaluaciones" class="cargando">
        <Skeleton height="12rem" />
        <Skeleton height="12rem" />
      </div>

      <div v-else-if="!ultima" class="vacio">
        <strong>Todavía no tiene evaluaciones</strong>
        <p>Captura su prueba de lactato, fuerza y técnica: aquí verás su resultado y sus zonas.</p>
        <Button label="Evaluar ahora" icon="pi pi-arrow-right" icon-pos="right" @click="nuevaEvaluacion" />
      </div>

      <template v-else>
        <!-- Resultado de la última evaluación -->
        <div class="rejilla">
          <article class="tarjeta resultado">
            <header class="tarjeta-titulo">
              <h2>Último resultado</h2>
              <span class="tenue">{{ fechaCorta(ultima.fecha) }} · {{ momentoDe(ultima.momento).etiqueta }}<template v-if="!esSocio && ultima.organizacion"> · {{ ultima.organizacion }}</template></span>
            </header>

            <div class="umbral">
              <span class="umbral-etiqueta">Umbral</span>
              <strong v-if="ultima.umbral_seg">{{ ritmoATexto(ultima.umbral_seg) }}<small> min/km</small></strong>
              <strong v-else class="tenue">—</strong>
              <span v-if="fcUmbral" class="fc">{{ fcUmbral }} ppm</span>
              <span v-if="ultima.resultado?.nivel_umbral" class="tenue">Nivel {{ ultima.resultado.nivel_umbral.toLowerCase() }}</span>
              <span v-if="cambioUmbral" class="cambio" :class="{ mejora: cambioUmbral.mejora === true, baja: cambioUmbral.mejora === false }">
                <i v-if="cambioUmbral.mejora !== null" :class="cambioUmbral.mejora ? 'pi pi-arrow-up' : 'pi pi-arrow-down'" aria-hidden="true" />
                {{ cambioUmbral.texto }}
              </span>
            </div>

            <div class="nivel-general">
              <span class="tenue">Nivel general</span>
              <Tag v-if="ultima.resultado?.nivel_general" :value="ultima.resultado.nivel_general" :severity="colorNivelGeneral(ultima.resultado.nivel_general)" rounded />
              <span v-else class="tenue">Sin calificar</span>
            </div>

            <ul class="capacidades">
              <li v-for="c in capacidades" :key="c.nombre">
                <span>{{ c.nombre }}</span>
                <span class="estrellas" :aria-label="c.valor == null ? 'Sin calificar' : `${c.valor} de 5`">{{ estrellas(c.valor) }}</span>
              </li>
            </ul>

            <div v-if="prioridades.length" class="prioridades">
              <span class="tenue">Prioridad de trabajo</span>
              <ol><li v-for="p in prioridades" :key="p">{{ p }}</li></ol>
            </div>

            <Button label="Abrir evaluación completa" icon="pi pi-arrow-right" icon-pos="right" text class="abrir" @click="abrir(ultima.id)" />
          </article>

          <article class="tarjeta">
            <header class="tarjeta-titulo">
              <h2>Zonas de entrenamiento</h2>
              <span v-if="detalle?.lactato?.modelo_zonas === 'friel'" class="tenue">Friel · 7 zonas</span>
            </header>
            <Skeleton v-if="!detalle && ultima.umbral_seg" height="10rem" />
            <ul v-else-if="zonas.length" class="zonas">
              <li v-for="z in zonas" :key="z.zona" :style="{ '--zona': z.color }">
                <span class="zona-marca" aria-hidden="true" />
                <strong>{{ z.zona }}</strong>
                <span class="zona-nombre">{{ z.nombre }}</span>
                <span class="zona-ritmo">{{ z.texto }}</span>
                <span v-if="z.textoFc" class="zona-fc">{{ z.textoFc }} ppm</span>
              </li>
            </ul>
            <p v-else class="tenue">Las zonas salen solas al capturar el umbral en la prueba de lactato.</p>
          </article>
        </div>

        <!-- Historial -->
        <section class="tarjeta">
          <header class="tarjeta-titulo">
            <h2>Historial</h2>
            <span class="tenue">Toca una para abrirla</span>
          </header>
          <ul class="historial">
            <li v-for="e in evaluaciones" :key="e.id">
              <button type="button" class="evaluacion" @click="abrir(e.id)">
                <span class="cuando"><strong>{{ fechaCorta(e.fecha) }}</strong><small>{{ momentoDe(e.momento).etiqueta }}<template v-if="!esSocio && e.organizacion"> · {{ e.organizacion }}</template></small></span>
                <span class="h-umbral"><template v-if="e.umbral_seg">{{ ritmoATexto(e.umbral_seg) }}<small> min/km</small></template><span v-else class="tenue">—</span></span>
                <span><Tag v-if="e.resultado?.nivel_general" :value="e.resultado.nivel_general" :severity="colorNivelGeneral(e.resultado.nivel_general)" rounded /></span>
                <i v-if="e.publicada" class="pi pi-mobile en-app" title="Visible en su app" aria-label="Visible en su app" />
                <i class="pi pi-chevron-right flecha" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </section>
      </template>
    </template>
  </section>
</template>

<style scoped>
.perfil { display: flex; flex-direction: column; gap: 1rem; }
.tenue { color: var(--p-text-muted-color); font-size: 0.85rem; }

.cabecera {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 1rem;
  padding: clamp(1rem, 2.5vw, 1.4rem);
  border: 1px solid var(--axom-borde, var(--p-content-border-color));
  border-radius: var(--radio, 10px);
  background: var(--axom-superficie, var(--p-content-background));
}
.inicial {
  display: grid; place-items: center; width: 3.5rem; height: 3.5rem; border-radius: 50%;
  background: var(--axom-tinte, var(--fondo-suave)); color: var(--axom-morado-texto, var(--p-primary-color));
  font-family: var(--fuente-titulo); font-size: 1.7rem; font-weight: 700; text-transform: uppercase;
}
.identidad h1 { margin: 0; font-family: var(--fuente-titulo); font-size: clamp(1.7rem, 3.5vw, 2.4rem); line-height: 1.05; overflow-wrap: anywhere; }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.6rem; margin: 0.4rem 0 0; color: var(--p-text-muted-color); font-size: 0.9rem; }
.acciones { display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: end; }
.acciones a { text-decoration: none; }

.app-atleta {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem 1rem;
  padding: 0.75rem 1rem; border: 1px solid var(--axom-borde, var(--p-content-border-color)); border-radius: var(--radio, 10px);
  background: var(--axom-superficie, var(--p-content-background));
}
.app-estado { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.92rem; color: var(--p-text-muted-color); }
.usuario-app { color: var(--p-text-color); font-family: var(--fuente-titulo); font-size: 1.05rem; letter-spacing: 0.02em; user-select: all; }
.app-estado.ok { color: var(--p-green-600, #15803d); }
.app-enlace { display: grid; gap: 0.45rem; width: 100%; }
.app-enlace label { font-size: 0.85rem; color: var(--p-text-muted-color); }
.app-botones { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.app-botones a { text-decoration: none; }

.cargando, .rejilla { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 1rem; align-items: start; }
.tarjeta {
  display: grid; gap: 1rem; padding: clamp(1rem, 2.5vw, 1.4rem);
  border: 1px solid var(--axom-borde, var(--p-content-border-color));
  border-radius: var(--radio, 10px);
  background: var(--axom-superficie, var(--p-content-background));
}
.tarjeta-titulo { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 0.25rem 1rem; }
.tarjeta-titulo h2 { margin: 0; font-family: var(--fuente-titulo); font-size: 1.35rem; font-weight: 700; }

.umbral { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.3rem 0.9rem; padding-bottom: 1rem; border-bottom: 1px solid var(--axom-borde, var(--p-content-border-color)); }
.umbral-etiqueta { width: 100%; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--p-text-muted-color); }
.umbral strong { font-family: var(--fuente-titulo); font-size: 3rem; font-weight: 700; line-height: 1; color: var(--axom-oro-texto, inherit); }
.umbral strong small { font-family: var(--fuente, inherit); font-size: 0.9rem; font-weight: 500; color: var(--p-text-muted-color); }
.fc { font-family: var(--fuente-titulo); font-size: 1.3rem; font-weight: 700; }
.cambio { width: 100%; font-size: 0.85rem; color: var(--p-text-muted-color); }
.cambio.mejora { color: var(--p-green-600, #15803d); }
.cambio.baja { color: var(--p-red-600, #b91c1c); }

.nivel-general { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.capacidades { display: grid; gap: 0.45rem; margin: 0; padding: 0; list-style: none; }
.capacidades li { display: flex; justify-content: space-between; gap: 1rem; font-size: 0.95rem; }
.estrellas { color: var(--axom-oro, #d9ad45); letter-spacing: 0.1em; white-space: nowrap; }
.prioridades ol { margin: 0.35rem 0 0; padding-left: 1.2rem; display: grid; gap: 0.2rem; font-weight: 600; }
.abrir { justify-self: start; padding-left: 0; }

.zonas { display: grid; gap: 0.35rem; margin: 0; padding: 0; list-style: none; }
.zonas li {
  display: grid; grid-template-columns: 0.35rem 2.6rem minmax(0, 1fr) auto; align-items: center; gap: 0.15rem 0.7rem;
  padding: 0.45rem 0.6rem; border-radius: var(--radio-chico, 6px); background: var(--axom-superficie-2, var(--fondo-suave));
}
.zona-marca { align-self: stretch; border-radius: 2px; background: var(--zona); }
.zonas strong { font-family: var(--fuente-titulo); font-size: 1.05rem; }
.zona-nombre { font-size: 0.9rem; }
.zona-ritmo { font-variant-numeric: tabular-nums; font-weight: 600; text-align: right; }
.zona-fc { grid-column: 3 / 5; justify-self: end; font-size: 0.8rem; color: var(--p-text-muted-color); font-variant-numeric: tabular-nums; }

.historial { display: grid; gap: 0.4rem; margin: 0; padding: 0; list-style: none; }
.evaluacion {
  display: grid; grid-template-columns: minmax(0, 1fr) 7rem 8.5rem 1rem 1rem; align-items: center; gap: 0.8rem;
  width: 100%; padding: 0.6rem 0.8rem; border: 1px solid var(--axom-borde, var(--p-content-border-color)); border-radius: var(--radio, 10px);
  background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer;
  transition: border-color 150ms ease, transform 160ms var(--ease-out);
}
.evaluacion:active { transform: scale(0.99); }
.evaluacion:focus-visible { outline: 2px solid var(--axom-morado-2, var(--p-primary-color)); outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  .evaluacion:hover { border-color: var(--axom-morado-2, var(--p-primary-color)); }
}
.cuando { display: grid; }
.cuando small { color: var(--p-text-muted-color); }
.h-umbral { font-family: var(--fuente-titulo); font-size: 1.2rem; font-weight: 700; color: var(--axom-oro-texto, inherit); }
.h-umbral small { font-family: var(--fuente, inherit); font-size: 0.7rem; font-weight: 500; color: var(--p-text-muted-color); }
.en-app { color: var(--p-primary-color); grid-column: 4; }
.flecha { grid-column: 5; font-size: 0.8rem; color: var(--p-text-muted-color); }

.vacio { display: grid; justify-items: start; gap: 0.5rem; padding: 1.25rem; border: 1px dashed var(--axom-borde, var(--p-content-border-color)); border-radius: var(--radio, 10px); }
.vacio p { margin: 0; color: var(--p-text-muted-color); }

@media (max-width: 820px) {
  .cabecera { grid-template-columns: auto minmax(0, 1fr); }
  .acciones { grid-column: 1 / -1; justify-content: start; }
  .cargando, .rejilla { grid-template-columns: minmax(0, 1fr); }
  .evaluacion { grid-template-columns: minmax(0, 1fr) auto 1rem; }
  .evaluacion > span:nth-child(3) { grid-column: 1 / -1; grid-row: 2; }
  .en-app { grid-column: 3; grid-row: 2; }
  .flecha { display: none; }
}
</style>
