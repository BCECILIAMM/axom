<script setup>
// Evaluaciones ATP 360: la tabla del grupo (como la "prueba de lactato grupal" de ATP)
// y el botón para empezar una evaluación nueva.
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Dialog from 'primevue/dialog';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Select from 'primevue/select';
import SelectButton from 'primevue/selectbutton';
import Tag from 'primevue/tag';
import { useToast } from 'primevue/usetoast';
import CampoFecha from '../components/CampoFecha.vue';
import { fechaCorta, hoy } from '../components/rutinas/catalogos.js';
import { MOMENTOS, colorNivelGeneral, estrellas, momentoDe, ritmoATexto } from '../components/evaluaciones/catalogos.js';
import { api } from '../services/api.js';
import EtiquetaChip from '../components/EtiquetaChip.vue';
import { ETIQUETA_AXOM } from '../utils/etiquetas.js';
import { esSocio, sesion } from '../services/sesion.js';
import { tema } from '../services/tema.js';
import logoAxomClaro from '../assets/marca/axom-claro.png';
import logoAxomOscuro from '../assets/marca/axom-oscuro.png';
import EnlaceVolver from '../components/EnlaceVolver.vue';

// Logo de AXOM: a color sobre blanco en modo claro y sobre negro en oscuro.
// (ATP y Tricalido ya van dentro de AXOM: aquí no se muestran sus logos.)
const logoAxom = computed(() => (tema.value === 'oscuro' ? logoAxomOscuro : logoAxomClaro));

const router = useRouter();
const toast = useToast();

const evaluaciones = ref(null);
const error = ref('');
const busqueda = ref('');
const filtroMomento = ref('todos');
const FILTROS = [{ valor: 'todos', etiqueta: 'Todas' }, ...MOMENTOS];

// Nueva evaluación
const mostrarNueva = ref(false);
// Solo atletas activos con la etiqueta AXOM (un socio recibe solo los suyos)
const corredores = ref(null);
const organizaciones = ref([]); // para el equipo: a nombre de quién se hace
const nueva = ref({ corredor_id: null, organizacion_id: null, fecha: hoy(), momento: 'inicio' });
const creando = ref(false);

// Las organizaciones del atleta elegido; si solo tiene una, se pone sola.
const susOrganizaciones = computed(() => {
  const atleta = corredores.value?.find((c) => c.id === nueva.value.corredor_id);
  return organizaciones.value.filter((o) => atleta?.organizaciones.includes(o.id));
});
watch(
  () => nueva.value.corredor_id,
  () => { nueva.value.organizacion_id = susOrganizaciones.value.length === 1 ? susOrganizaciones.value[0].id : null; }
);

const filtradas = computed(() => {
  const texto = busqueda.value.trim().toLowerCase();
  return (evaluaciones.value ?? []).filter(
    (e) =>
      (filtroMomento.value === 'todos' || e.momento === filtroMomento.value) &&
      (!texto || e.corredor_nombre.toLowerCase().includes(texto))
  );
});

// Cifras de arriba: cuántos atletas, cuántas evaluaciones y cómo va el programa.
const cifras = computed(() => {
  const lista = evaluaciones.value ?? [];
  const contar = (momento) => lista.filter((e) => e.momento === momento).length;
  const ultima = lista.reduce((max, e) => (e.fecha > max ? e.fecha : max), '');
  return [
    { valor: new Set(lista.map((e) => e.corredor_id)).size, etiqueta: 'Atletas evaluados', icono: 'pi pi-users' },
    { valor: contar('inicio'), etiqueta: 'Evaluaciones de inicio', icono: 'pi pi-flag' },
    { valor: contar('mitad') + contar('final'), etiqueta: 'Reevaluaciones', icono: 'pi pi-refresh' },
    { valor: ultima ? fechaCorta(ultima) : '—', etiqueta: 'Última evaluación', icono: 'pi pi-calendar' },
  ];
});

async function cargar() {
  error.value = '';
  try {
    evaluaciones.value = await api.admin.evaluaciones.listar();
  } catch (e) {
    if (e.status !== 401) error.value = e.message;
  }
}
onMounted(cargar);

async function abrirNueva() {
  nueva.value = { corredor_id: null, organizacion_id: null, fecha: hoy(), momento: 'inicio' };
  mostrarNueva.value = true;
  // Se vuelve a pedir cada vez: la coach pudo haber etiquetado a alguien mientras tanto
  try {
    if (!esSocio.value) organizaciones.value = await api.admin.axom.organizaciones();
    corredores.value = await api.admin.axom.atletas();
  } catch (e) {
    if (e.status !== 401) toast.add({ severity: 'error', summary: 'No se cargaron los corredores', detail: e.message, life: 5000 });
  }
}

async function crear() {
  if (creando.value) return;
  creando.value = true;
  try {
    const { id } = await api.admin.evaluaciones.crear(nueva.value);
    mostrarNueva.value = false;
    router.push({ name: 'evaluacion', params: { id } });
  } catch (e) {
    if (e.status !== 401) toast.add({ severity: 'error', summary: 'No se pudo crear', detail: e.message, life: 5000 });
  } finally {
    creando.value = false;
  }
}

const abrir = (id) => router.push({ name: 'evaluacion', params: { id } });
</script>

<template>
  <section class="evaluaciones">
    <!-- Un socio no tiene Inicio (el router lo manda a su módulo): ahí no hay a dónde regresar -->
    <EnlaceVolver v-if="!esSocio" :to="{ name: 'home' }">Regresar al inicio</EnlaceVolver>
    <!-- Portada AXOM: blanca en modo claro y negra en oscuro, como el logo -->
    <header class="portada">
      <img :src="logoAxom" alt="AXOM · Science, Training, Performance" class="logo-axom" />
      <div class="portada-texto">
        <h1>Evaluaciones</h1>
        <p>Prueba de lactato, fuerza y técnica de carrera de cada atleta.</p>
        <Button label="Nueva evaluación" icon="pi pi-plus" @click="abrirNueva" />
      </div>
    </header>

    <!-- Cifras del programa -->
    <div class="cifras">
      <div v-for="c in cifras" :key="c.etiqueta" class="cifra">
        <i :class="c.icono" aria-hidden="true" />
        <strong>{{ evaluaciones ? c.valor : '…' }}</strong>
        <span>{{ c.etiqueta }}</span>
      </div>
    </div>

    <div class="herramientas">
      <SelectButton v-model="filtroMomento" :options="FILTROS" option-label="etiqueta" option-value="valor" :allow-empty="false" aria-label="Momento del programa" class="filtro" />
      <IconField class="buscador">
        <InputIcon class="pi pi-search" />
        <InputText v-model="busqueda" placeholder="Buscar atleta" aria-label="Buscar atleta" fluid />
      </IconField>
    </div>

    <Message v-if="error" severity="error">{{ error }}</Message>

    <template v-else>
      <!-- Escritorio: la tabla del grupo -->
      <DataTable
        :value="filtradas"
        :loading="!evaluaciones"
        data-key="id"
        row-hover
        sort-field="fecha"
        :sort-order="-1"
        class="tabla"
        @row-click="abrir($event.data.id)"
      >
        <template #empty>
          <div class="vacio">
            <span class="vacio-icono"><i class="pi pi-chart-line" /></span>
            <strong>Todavía no hay evaluaciones</strong>
            <p>Captura la prueba de lactato, la fuerza y la técnica de cada atleta. Las zonas y los ritmos de pista se calculan solos.</p>
            <Button label="Nueva evaluación" icon="pi pi-plus" @click="abrirNueva" />
          </div>
        </template>
        <Column field="corredor_nombre" header="Atleta" sortable>
          <template #body="{ data }">
            <strong>{{ data.corredor_nombre }}</strong>
            <i v-if="data.publicada" class="pi pi-mobile en-app" title="Visible en su app" aria-label="Visible en su app" />
          </template>
        </Column>
        <Column v-if="!esSocio" field="organizacion" header="Hecha por" sortable>
          <template #body="{ data }">
            <Tag v-if="data.organizacion" :value="data.organizacion" severity="secondary" rounded />
            <span v-else class="tenue">—</span>
          </template>
        </Column>
        <Column field="fecha" header="Fecha" sortable>
          <template #body="{ data }">
            {{ fechaCorta(data.fecha) }}
            <Tag :value="momentoDe(data.momento).etiqueta" severity="secondary" rounded class="momento" />
          </template>
        </Column>
        <Column field="umbral_seg" header="Umbral" sortable>
          <template #body="{ data }">
            <span v-if="data.umbral_seg" class="ritmo">{{ ritmoATexto(data.umbral_seg) }}<small> min/km</small></span>
            <span v-else class="tenue">—</span>
            <small v-if="data.resultado.nivel_umbral" class="tenue bloque">{{ data.resultado.nivel_umbral }}</small>
          </template>
        </Column>
        <Column header="Base aeróbica"><template #body="{ data }"><span class="estrellas">{{ estrellas(data.resultado.base_aerobica) }}</span></template></Column>
        <Column header="Tol. lactato"><template #body="{ data }"><span class="estrellas">{{ estrellas(data.resultado.tolerancia) }}</span></template></Column>
        <Column header="VO₂máx"><template #body="{ data }"><span class="estrellas">{{ estrellas(data.resultado.vo2max) }}</span></template></Column>
        <Column header="Para HYROX"><template #body="{ data }"><span class="estrellas">{{ estrellas(data.resultado.hyrox) }}</span></template></Column>
        <Column header="Nivel general">
          <template #body="{ data }">
            <Tag v-if="data.resultado.nivel_general" :value="data.resultado.nivel_general" :severity="colorNivelGeneral(data.resultado.nivel_general)" rounded />
            <span v-else class="tenue">—</span>
          </template>
        </Column>
        <Column header="Prioridad">
          <template #body="{ data }"><span class="prioridad">{{ data.prioridad || data.resultado.area_mejora || '—' }}</span></template>
        </Column>
      </DataTable>

      <!-- Celular: una tarjeta por evaluación -->
      <div class="tarjetas">
        <div v-if="evaluaciones && !filtradas.length" class="vacio">
          <span class="vacio-icono"><i class="pi pi-chart-line" /></span>
          <strong>Todavía no hay evaluaciones</strong>
          <p>Toca «Nueva evaluación» para capturar la primera.</p>
        </div>
        <Button
          v-for="e in filtradas"
          :key="e.id"
          severity="secondary"
          outlined
          class="tarjeta"
          @click="abrir(e.id)"
        >
          <span class="tarjeta-arriba">
            <strong>{{ e.corredor_nombre }} <i v-if="e.publicada" class="pi pi-mobile en-app" title="Visible en su app" aria-label="Visible en su app" /></strong>
            <Tag v-if="e.resultado.nivel_general" :value="e.resultado.nivel_general" :severity="colorNivelGeneral(e.resultado.nivel_general)" rounded />
          </span>
          <span class="tenue">{{ fechaCorta(e.fecha) }} · {{ momentoDe(e.momento).etiqueta }}<template v-if="!esSocio && e.organizacion"> · {{ e.organizacion }}</template><template v-if="e.umbral_seg"> · umbral {{ ritmoATexto(e.umbral_seg) }} min/km</template></span>
          <span v-if="e.prioridad" class="prioridad">{{ e.prioridad }}</span>
        </Button>
      </div>
    </template>

    <Dialog v-model:visible="mostrarNueva" header="Nueva evaluación" modal :style="{ width: 'min(28rem, 94vw)' }">
      <form class="form-nueva" @submit.prevent="crear">
        <div>
          <label for="nueva-corredor" class="etiqueta-atleta">Atleta <EtiquetaChip :etiqueta="ETIQUETA_AXOM" /></label>
          <Message v-if="corredores && !corredores.length && esSocio" severity="info" class="sin-axom">
            Todavía no tienes atletas asignados. Pídele a la coach de actiVida que los agregue.
          </Message>
          <Message v-else-if="corredores && !corredores.length" severity="info" class="sin-axom">
            Aún no hay atletas con la etiqueta <strong>AXOM</strong>. Pónsela en
            <RouterLink :to="{ name: 'corredores' }">Corredores</RouterLink>
            (selecciónalos, escribe AXOM y toca «Agregar») o desde el perfil de cada uno.
          </Message>
          <Select
            v-else
            v-model="nueva.corredor_id"
            input-id="nueva-corredor"
            :options="corredores ?? []"
            option-label="nombre"
            option-value="id"
            filter
            placeholder="Elige un atleta AXOM"
            :loading="!corredores"
            empty-filter-message="Ningún atleta AXOM con ese nombre"
            fluid
          />
        </div>
        <div v-if="!esSocio && susOrganizaciones.length">
          <label for="nueva-organizacion">¿Quién la hace?</label>
          <Select
            v-model="nueva.organizacion_id"
            input-id="nueva-organizacion"
            :options="susOrganizaciones"
            option-label="nombre"
            option-value="id"
            placeholder="Solo el equipo"
            show-clear
            fluid
          />
        </div>
        <div>
          <label for="nueva-fecha">Fecha de la evaluación</label>
          <CampoFecha v-model="nueva.fecha" input-id="nueva-fecha" fluid />
        </div>
        <div>
          <label id="nueva-momento">Momento del programa</label>
          <SelectButton v-model="nueva.momento" :options="MOMENTOS" option-label="etiqueta" option-value="valor" :allow-empty="false" aria-labelledby="nueva-momento" />
        </div>
        <div class="acciones">
          <Button type="button" label="Cancelar" severity="secondary" text @click="mostrarNueva = false" />
          <Button type="submit" label="Crear y capturar" icon="pi pi-arrow-right" icon-pos="right" :loading="creando" :disabled="!nueva.corredor_id || !nueva.fecha" />
        </div>
      </form>
    </Dialog>
  </section>
</template>

<style scoped>
.form-nueva .etiqueta-atleta { display: flex; align-items: center; gap: 0.4rem; }
.sin-axom a { font-weight: 700; }

/* Colores de AXOM (las variables --axom-* vienen de estilos/axom.css) */
.evaluaciones { display: flex; flex-direction: column; gap: 1rem; }
.tenue { color: var(--p-text-muted-color); }
.bloque { display: block; }

/* ---- Portada: logo a la izquierda, texto a la derecha, firma dorado → morado abajo ---- */
.portada {
  position: relative; overflow: hidden; border-radius: 18px;
  display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); align-items: center; gap: clamp(1rem, 4vw, 3rem);
  padding: clamp(1.4rem, 3vw, 2.2rem) clamp(1.2rem, 4vw, 2.75rem) calc(clamp(1.4rem, 3vw, 2.2rem) + 6px);
  background:
    radial-gradient(520px 260px at 100% 0%, rgb(155 48 255 / 0.12), transparent 70%),
    radial-gradient(420px 220px at 0% 100%, rgb(217 173 69 / 0.12), transparent 70%),
    var(--axom-superficie);
  border: 1px solid var(--axom-borde); color: var(--axom-tinta);
  box-shadow: 0 18px 36px -20px rgb(43 43 45 / 0.45);
}
.portada::after { position: absolute; right: 0; bottom: 0; left: 0; height: 5px; background: var(--axom-firma); content: ''; }
.logo-axom { width: 100%; max-width: 440px; height: auto; justify-self: center; }
.portada-texto {
  display: grid; justify-items: start; gap: 0.5rem;
  padding-left: clamp(1rem, 3vw, 2rem); border-left: 2px solid var(--axom-oro);
}
.portada h1 {
  margin: 0; color: var(--axom-tinta); font-size: clamp(1.9rem, 4vw, 2.6rem); line-height: 1.05;
  font-weight: 300; text-transform: uppercase; letter-spacing: 0.08em;
}
.portada p { margin: 0; color: var(--p-text-muted-color); max-width: 36ch; }
.portada-texto :deep(.p-button) { margin-top: 0.35rem; }

/* ---- Cifras ---- */
.cifras { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.75rem; }
.cifra {
  display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto auto; column-gap: 0.75rem; align-items: center;
  padding: 0.85rem 1rem; border-radius: 14px; background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color); border-top: 4px solid var(--axom-oro);
}
.cifra:nth-child(even) { border-top-color: var(--axom-morado-1); }
.cifra i {
  grid-row: 1 / 3; display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border-radius: 10px;
  background: var(--axom-carbon); color: var(--axom-oro-2); font-size: 1.05rem;
}
.cifra:nth-child(even) i { background: var(--axom-boton); color: white; }
.cifra strong { font-size: 1.45rem; line-height: 1.1; color: var(--axom-tinta); font-variant-numeric: tabular-nums; }
.cifra span { font-size: 0.82rem; color: var(--p-text-muted-color); }

/* ---- Filtros ---- */
.herramientas { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; justify-content: space-between; }
.filtro { display: flex; flex-wrap: wrap; }
/* Opción elegida: morado AXOM con letra blanca */
.filtro :deep(.p-togglebutton-checked .p-togglebutton-content) { background: var(--axom-morado-2); color: white; }
.buscador { flex: 0 1 18rem; }

/* ---- Tabla del grupo ---- */
.tabla { border-radius: 14px; overflow: hidden; border: 1px solid var(--p-content-border-color); }
.tabla :deep(.p-datatable-thead > tr > th) {
  background: var(--axom-carbon); color: white; border-color: #3a3a3d; font-weight: 700; font-size: 0.78rem;
  text-transform: uppercase; letter-spacing: 0.05em;
}
.tabla :deep(.p-datatable-thead > tr > th:first-child) { box-shadow: inset 5px 0 0 var(--axom-oro); }
.tabla :deep(.p-datatable-sort-icon) { color: var(--axom-oro-2); }
.tabla :deep(.p-datatable-tbody > tr) { cursor: pointer; }
.tabla :deep(.p-datatable-tbody > tr:hover) { background: var(--axom-tinte) !important; }
.tabla :deep(.p-datatable-tbody > tr:hover > td:first-child) { box-shadow: inset 4px 0 0 var(--axom-morado-1); }
.tabla :deep(td:first-child) { min-width: 9.5rem; }
.tabla .prioridad { display: block; min-width: 9rem; font-size: 0.85rem; }
.tabla .estrellas { letter-spacing: 0; }
/* Fecha y nivel general en un solo renglón */
.tabla :deep(td:nth-child(2)), .tabla :deep(.p-tag) { white-space: nowrap; }
.ritmo {
  display: inline-block; padding: 0.1rem 0.55rem; border-radius: 7px; background: var(--axom-boton); color: white;
  font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap;
}
.ritmo small { font-weight: 500; opacity: 0.8; }
.estrellas { color: var(--axom-oro); letter-spacing: 1px; white-space: nowrap; }
.momento { display: table; margin-top: 0.2rem; font-size: 0.7rem; }
.prioridad { color: var(--p-text-muted-color); font-size: 0.9rem; }

/* ---- Sin evaluaciones ---- */
.vacio { display: grid; justify-items: center; gap: 0.45rem; padding: 2.25rem 1rem; text-align: center; }
.vacio strong { font-size: 1.1rem; color: var(--axom-tinta); }
.vacio p { margin: 0; max-width: 46ch; color: var(--p-text-muted-color); }
.vacio-icono {
  display: grid; place-items: center; width: 3.4rem; height: 3.4rem; border-radius: 14px;
  background: #000000; box-shadow: inset 0 -4px 0 var(--axom-oro);
}
.vacio-icono i { font-size: 1.5rem; color: var(--axom-oro-2); }
.tarjetas { display: none; }
/* Ícono de celular: la evaluación ya está visible en la app del corredor */
.en-app { margin-left: 0.35rem; font-size: 0.85rem; color: var(--p-primary-color); }
.form-nueva { display: grid; gap: 1rem; }
.form-nueva label { display: block; margin-bottom: 0.3rem; font-weight: 600; }
.acciones { display: flex; justify-content: flex-end; gap: 0.5rem; }

@media (max-width: 900px) {
  .cifras { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
/* Celular: las cifras sin ícono, para que el número quepa en un renglón */
@media (max-width: 480px) {
  .cifra { grid-template-columns: minmax(0, 1fr); padding: 0.7rem 0.8rem; }
  .cifra i { display: none; }
  .cifra strong { font-size: 1.2rem; }
}

/* En celular la tabla no cabe: se cambia por tarjetas */
@media (max-width: 760px) {
  /* Portada apilada: logo arriba, texto abajo */
  .portada { grid-template-columns: minmax(0, 1fr); justify-items: center; text-align: center; }
  .logo-axom { max-width: 300px; }
  .portada-texto { justify-items: center; padding: 0.9rem 0 0; border-left: 0; border-top: 2px solid var(--axom-oro); }
  .tabla { display: none; }
  .tarjetas { display: grid; gap: 0.6rem; }
  .tarjetas .vacio { background: var(--p-content-background); border: 1px solid var(--p-content-border-color); border-radius: 14px; }
  .tarjeta {
    display: flex; flex-direction: column; align-items: stretch; gap: 0.25rem; text-align: left;
    padding: 0.85rem 1rem; border-radius: 12px; background: var(--p-content-background); color: var(--p-text-color) !important;
    border-left: 5px solid var(--axom-oro) !important;
  }
  .tarjeta-arriba { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
  .buscador { flex: 1 1 100%; }
}
</style>
