<script setup>
// Directorio de corredores: resumen por nivel, buscador, filtros y una tabla con
// el cumplimiento de entrenamientos de cada quien. Al tocar a alguien se abre su perfil.
// También permite elegir varios y asignarles el mismo nivel de una vez.
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import InputText from 'primevue/inputtext';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';
import Select from 'primevue/select';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Avatar from 'primevue/avatar';
import Tag from 'primevue/tag';
import Message from 'primevue/message';
import AutoComplete from 'primevue/autocomplete';
import EtiquetaChip from '../components/EtiquetaChip.vue';
import { etiquetasEnUso, normalizarEtiqueta } from '../utils/etiquetas.js';
import { useToast } from 'primevue/usetoast';
import { useConfirm } from 'primevue/useconfirm';
import { confirmar } from '../utils/confirmar.js';
import { api } from '../services/api.js';
import { NIVELES, nivelDe, fechaCorta } from '../components/rutinas/catalogos.js';
import EnlaceVolver from '../components/EnlaceVolver.vue';

const router = useRouter();
const toast = useToast();
const confirm = useConfirm();

const corredores = ref(null);
const error = ref('');
const busqueda = ref('');
const filtroNivel = ref('todos');
const seleccion = ref([]);
const nivelMasivo = ref(null);
const asignando = ref(false);
const filtroEtiqueta = ref(null);
const etiquetaMasiva = ref('');
const opcionesEtiqueta = ref([]);
const etiquetando = ref(false);
const mostrarAlta = ref(false);
const guardandoAlta = ref(false);
const errorAlta = ref('');
const alta = ref({ nombre: '', whatsapp: '', nivel: null });

const OPCIONES_FILTRO = [
  { valor: 'todos', etiqueta: 'Todos' },
  ...NIVELES.map((n) => ({ valor: n.valor, etiqueta: n.etiqueta })),
  { valor: 'sin', etiqueta: 'Sin nivel' },
  { valor: 'baja', etiqueta: 'De baja' },
];

// Para buscar sin importar acentos ni mayúsculas
const normalizar = (t) =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// Los dados de baja solo se ven en su propia tarjeta "De baja".
const activos = computed(() => (corredores.value ?? []).filter((c) => c.activo));

const conteos = computed(() => {
  const lista = activos.value;
  return {
    baja: (corredores.value ?? []).length - lista.length,
    todos: lista.length,
    sin: lista.filter((c) => !c.nivel).length,
    ...Object.fromEntries(NIVELES.map((n) => [n.valor, lista.filter((c) => c.nivel === n.valor).length])),
  };
});

// Etiquetas que ya se usan (AXOM siempre está), para filtrar y sugerir
const etiquetas = computed(() => etiquetasEnUso(corredores.value ?? []));

const filtrados = computed(() => {
  const q = normalizar(busqueda.value.trim());
  const base = filtroNivel.value === 'baja' ? (corredores.value ?? []).filter((c) => !c.activo) : activos.value;
  return base.filter((c) => {
    if (filtroNivel.value === 'sin' && c.nivel) return false;
    if (!['todos', 'sin', 'baja'].includes(filtroNivel.value) && c.nivel !== filtroNivel.value) return false;
    if (filtroEtiqueta.value && !(c.etiquetas ?? []).includes(filtroEtiqueta.value)) return false;
    if (!q) return true;
    return normalizar(c.nombre).includes(q) || (c.whatsapp ?? '').includes(q.replace(/\D/g, '') || '§');
  });
});

const iniciales = (nombre) =>
  nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

const telefono = (w) => (w ? `${w.slice(0, 2)} ${w.slice(2, 6)} ${w.slice(6)}` : '');

async function cargar() {
  error.value = '';
  try {
    corredores.value = await api.listarCorredores();
  } catch (e) {
    if (e.status !== 401) error.value = e.message;
  }
}

function abrir({ data }) {
  router.push({ name: 'corredor', params: { id: data.id } });
}

function nuevoCorredor() {
  alta.value = { nombre: '', whatsapp: '', nivel: null };
  errorAlta.value = '';
  mostrarAlta.value = true;
}

async function crearCorredor() {
  if (guardandoAlta.value) return;
  guardandoAlta.value = true;
  errorAlta.value = '';
  try {
    const { id } = await api.crearCorredor(alta.value);
    mostrarAlta.value = false;
    toast.add({ severity: 'success', summary: 'Corredor agregado', life: 3000 });
    await router.push({ name: 'corredor', params: { id } });
  } catch (e) {
    if (e.status !== 401) errorAlta.value = e.message;
  } finally {
    guardandoAlta.value = false;
  }
}

async function asignarNivel() {
  if (!seleccion.value.length || asignando.value) return;
  const nombreNivel = nivelMasivo.value ? nivelDe(nivelMasivo.value).etiqueta : 'Sin nivel';
  const ok = await confirmar(confirm, {
    titulo: 'Asignar nivel',
    mensaje: `¿Poner a ${seleccion.value.length} corredores en «${nombreNivel}»?`,
    boton: 'Asignar',
    peligro: false,
  });
  if (!ok) return;
  asignando.value = true;
  try {
    const { actualizados } = await api.asignarNivel(
      seleccion.value.map((c) => c.id),
      nivelMasivo.value
    );
    const nivel = nivelMasivo.value ? nivelDe(nivelMasivo.value).etiqueta : 'Sin nivel';
    toast.add({ severity: 'success', summary: `${actualizados} corredores → ${nivel}`, life: 3000 });
    seleccion.value = [];
    await cargar();
  } catch (e) {
    if (e.status !== 401) toast.add({ severity: 'error', summary: 'No se pudo asignar', detail: e.message, life: 5000 });
  } finally {
    asignando.value = false;
  }
}

function buscarEtiqueta(evento) {
  const q = normalizarEtiqueta(evento.query);
  opcionesEtiqueta.value = etiquetas.value.filter((e) => e.includes(q));
}

// Agrega o quita una etiqueta a todos los seleccionados
async function etiquetar(quitar) {
  const etiqueta = normalizarEtiqueta(etiquetaMasiva.value);
  if (!seleccion.value.length || etiquetando.value) return;
  if (!etiqueta) {
    toast.add({ severity: 'warn', summary: 'Escribe la etiqueta', life: 3000 });
    return;
  }
  const n = seleccion.value.length;
  const ok = await confirmar(confirm, quitar
    ? { titulo: 'Quitar etiqueta', mensaje: `¿Quitar la etiqueta ${etiqueta} a ${n} corredores?`, boton: 'Quitar' }
    : { titulo: 'Agregar etiqueta', mensaje: `¿Agregar la etiqueta ${etiqueta} a ${n} corredores?`, boton: 'Agregar', peligro: false });
  if (!ok) return;
  etiquetando.value = true;
  try {
    const { actualizados } = await api.etiquetarCorredores(seleccion.value.map((c) => c.id), etiqueta, quitar);
    toast.add({
      severity: 'success',
      summary: quitar ? `${etiqueta} quitada a ${actualizados} corredores` : `${etiqueta} agregada a ${actualizados} corredores`,
      life: 3000,
    });
    seleccion.value = [];
    etiquetaMasiva.value = '';
    await cargar();
  } catch (e) {
    if (e.status !== 401) toast.add({ severity: 'error', summary: 'No se pudo etiquetar', detail: e.message, life: 5000 });
  } finally {
    etiquetando.value = false;
  }
}

onMounted(cargar);
</script>

<template>
  <section class="corredores">
    <EnlaceVolver :to="{ name: 'home' }">Regresar al inicio</EnlaceVolver>
    <header class="encabezado">
      <div>
        <h1>Atletas AXOM</h1>
        <p>Solo aparecen los atletas con la etiqueta AXOM. Toca a uno para ver su perfil.</p>
      </div>
      <div class="acciones-alta">
        <Button label="Agregar corredor" icon="pi pi-plus" @click="nuevoCorredor" />
      </div>
    </header>

    <!-- Resumen por nivel (también sirve de filtro) -->
    <div class="resumen">
      <Button
        v-for="o in OPCIONES_FILTRO"
        :key="o.valor"
        severity="secondary"
        outlined
        class="resumen-item"
        :aria-pressed="filtroNivel === o.valor"
        :class="{ activo: filtroNivel === o.valor }"
        :style="{ '--color-nivel': nivelDe(o.valor)?.color ?? 'var(--p-surface-400)' }"
        @click="filtroNivel = o.valor"
      >
        <span class="resumen-etiqueta">
          <span v-if="o.valor !== 'todos'" class="punto" aria-hidden="true" />{{ o.etiqueta }}
        </span>
        <strong>{{ corredores ? conteos[o.valor] : '…' }}</strong>
      </Button>
    </div>

    <div class="herramientas">
      <IconField class="buscador">
        <InputIcon class="pi pi-search" />
        <InputText v-model="busqueda" placeholder="Buscar por nombre o WhatsApp" aria-label="Buscar corredor" fluid />
        <InputIcon
          v-if="busqueda"
          class="pi pi-times limpiar"
          role="button"
          tabindex="0"
          aria-label="Borrar búsqueda"
          title="Borrar búsqueda"
          @click="busqueda = ''"
          @keydown.enter.prevent="busqueda = ''"
        />
      </IconField>
      <Select
        v-model="filtroEtiqueta"
        :options="etiquetas"
        placeholder="Todas las etiquetas"
        show-clear
        aria-label="Filtrar por etiqueta"
        class="filtro-etiqueta"
      >
        <template #value="{ value, placeholder }">
          <EtiquetaChip v-if="value" :etiqueta="value" />
          <span v-else>{{ placeholder }}</span>
        </template>
        <template #option="{ option }"><EtiquetaChip :etiqueta="option" /></template>
      </Select>
    </div>

    <!-- Acción con varios seleccionados -->
    <div v-if="seleccion.length" class="masivo">
      <span><strong>{{ seleccion.length }}</strong> seleccionados:</span>
      <span class="accion-titulo">Nivel</span>
      <Select
        v-model="nivelMasivo"
        :options="[...NIVELES, { valor: null, etiqueta: 'Sin nivel' }]"
        option-label="etiqueta"
        option-value="valor"
        placeholder="Elige un nivel"
        size="small"
        aria-label="Nivel a asignar"
      />
      <Button label="Aplicar" icon="pi pi-check" size="small" :loading="asignando" @click="asignarNivel" />
      <span class="separador" aria-hidden="true" />
      <span class="accion-titulo">Etiqueta</span>
      <AutoComplete
        v-model="etiquetaMasiva"
        :suggestions="opcionesEtiqueta"
        complete-on-focus
        :delay="0"
        placeholder="p. ej. AXOM"
        :maxlength="30"
        size="small"
        aria-label="Etiqueta para los seleccionados"
        class="etiqueta-masiva"
        @complete="buscarEtiqueta"
      />
      <Button label="Agregar" icon="pi pi-tag" size="small" :loading="etiquetando" @click="etiquetar(false)" />
      <Button label="Quitar" icon="pi pi-minus" size="small" severity="secondary" outlined :disabled="etiquetando" @click="etiquetar(true)" />
      <Button label="Cancelar" severity="secondary" text size="small" @click="seleccion = []" />
    </div>

    <Message v-if="error" severity="error">{{ error }}</Message>

    <DataTable
      v-else
      v-model:selection="seleccion"
      :value="filtrados"
      :loading="!corredores"
      data-key="id"
      paginator
      :rows="25"
      :rows-per-page-options="[25, 50, 100]"
      row-hover
      class="tabla"
      @row-click="abrir"
    >
      <template #empty>No hay corredores con esos filtros.</template>
      <Column selection-mode="multiple" header-style="width: 3rem" />
      <Column field="nombre" header="Corredor" sortable>
        <template #body="{ data }">
          <div class="persona">
            <Avatar :label="iniciales(data.nombre)" shape="circle" class="avatar" />
            <div class="persona-texto">
              <strong>{{ data.nombre }} <Tag v-if="!data.activo" value="De baja" severity="danger" rounded class="tag-baja" /></strong>
              <small v-if="data.whatsapp"><i class="pi pi-whatsapp" /> {{ telefono(data.whatsapp) }}</small>
              <small v-else class="tenue">Sin WhatsApp</small>
              <span v-if="data.etiquetas?.length" class="chips">
                <EtiquetaChip v-for="e in data.etiquetas" :key="e" :etiqueta="e" />
              </span>
            </div>
          </div>
        </template>
      </Column>
      <Column field="nivel" header="Nivel" sortable>
        <template #body="{ data }">
          <Tag v-if="data.nivel" severity="secondary" rounded class="nivel">
            <span class="punto" :style="{ background: nivelDe(data.nivel).color }" aria-hidden="true" />
            {{ nivelDe(data.nivel).etiqueta }}
          </Tag>
          <Tag v-else value="Sin nivel" severity="warn" rounded />
        </template>
      </Column>
      <Column field="cumplimiento_30d" header="Cumplimiento (30 días)" sortable>
        <template #body="{ data }">
          <div v-if="data.cumplimiento_30d !== null" class="medidor" :title="`${data.realizadas_30d} de ${data.rutinas_30d} rutinas`">
            <span class="medidor-pista"><span class="medidor-valor" :style="{ width: data.cumplimiento_30d + '%' }" /></span>
            <span class="medidor-texto">{{ data.cumplimiento_30d }}%</span>
          </div>
          <span v-else class="tenue">—</span>
        </template>
      </Column>
      <Column field="ultimo_entrenamiento" header="Último entrenamiento" sortable>
        <template #body="{ data }">
          <span :class="{ tenue: !data.ultimo_entrenamiento }">
            {{ data.ultimo_entrenamiento ? fechaCorta(data.ultimo_entrenamiento) : 'Ninguno' }}
          </span>
        </template>
      </Column>
      <Column field="km_totales" header="Km" sortable>
        <template #body="{ data }">{{ data.km_totales || '—' }}</template>
      </Column>
      <Column field="eventos" header="Eventos" sortable />
      <Column header-style="width: 2rem">
        <template #body><i class="pi pi-chevron-right tenue" /></template>
      </Column>
    </DataTable>

    <Dialog
      v-model:visible="mostrarAlta"
      modal
      header="Agregar corredor"
      :style="{ width: '26rem', maxWidth: 'calc(100vw - 2rem)' }"
      :closable="!guardandoAlta"
      :close-on-escape="!guardandoAlta"
    >
      <form class="form-alta" @submit.prevent="crearCorredor">
        <div>
          <label for="alta-nombre">Nombre completo</label>
          <InputText id="alta-nombre" v-model="alta.nombre" maxlength="120" required fluid />
        </div>
        <div>
          <label for="alta-whatsapp">WhatsApp (opcional)</label>
          <InputText id="alta-whatsapp" v-model="alta.whatsapp" type="tel" maxlength="24" fluid />
        </div>
        <div>
          <label for="alta-nivel">Nivel</label>
          <Select v-model="alta.nivel" input-id="alta-nivel" :options="NIVELES" option-value="valor" option-label="etiqueta" placeholder="Sin nivel" show-clear fluid />
        </div>
        <Message v-if="errorAlta" severity="error">{{ errorAlta }}</Message>
        <div class="acciones-alta">
          <Button type="button" label="Cancelar" severity="secondary" text :disabled="guardandoAlta" @click="mostrarAlta = false" />
          <Button type="submit" label="Guardar corredor" icon="pi pi-check" :loading="guardandoAlta" :disabled="!alta.nombre.trim()" />
        </div>
      </form>
    </Dialog>
  </section>
</template>

<style scoped>
.corredores {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
h1 {
  margin: 0;
  font-size: clamp(2rem, 4vw, 2.75rem);
  color: var(--p-text-color);
}
.encabezado {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 1rem;
}
.encabezado p {
  margin: 0.25rem 0 0;
  color: var(--p-text-muted-color);
}
.acciones-alta { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.form-alta { display: grid; gap: 0.85rem; }
.form-alta label { display: block; margin-bottom: 0.3rem; font-weight: 600; }
.form-alta .acciones-alta { justify-content: flex-end; }

/* Resumen por nivel */
.resumen {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.75rem;
}
.tag-baja {
  margin-left: 0.35rem;
  font-size: 0.7rem;
}
/* Botones de PrimeVue con forma de tarjeta */
.resumen-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.2rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--radio);
  background: var(--p-content-background);
  color: var(--p-text-color) !important;
  text-align: left;
}
.resumen-item.activo {
  border-color: var(--p-primary-color);
  box-shadow: inset 0 0 0 1px var(--p-primary-color);
}
.resumen-etiqueta {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
}
.resumen-item strong {
  font-family: var(--fuente-titulo);
  font-size: 1.9rem;
  line-height: 1;
}
.punto {
  width: 9px;
  height: 9px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--color-nivel);
}

.herramientas {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}
.buscador {
  flex: 1 1 260px;
}
.limpiar {
  cursor: pointer;
  color: var(--p-text-muted-color);
}
.limpiar:hover,
.limpiar:focus-visible {
  color: var(--p-text-color);
  outline: none;
}

.filtro-etiqueta {
  flex: 0 1 14rem;
  min-width: 11rem;
}
.separador {
  width: 1px;
  height: 1.5rem;
  background: var(--borde-suave);
}
.etiqueta-masiva :deep(.p-autocomplete-input) {
  width: 8.5rem;
  text-transform: uppercase;
}
.etiqueta-masiva :deep(.p-autocomplete-input)::placeholder {
  text-transform: none;
}
.accion-titulo {
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-top: 0.2rem;
}
.masivo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  padding: 0.6rem 1rem;
  border-radius: 10px;
  background: var(--fondo-suave);
}

.tabla {
  overflow-x: auto;
}
.tabla :deep(tbody tr) {
  cursor: pointer;
}
.persona {
  display: flex;
  align-items: center;
  gap: 0.7rem;
}
.avatar {
  flex-shrink: 0;
  background: var(--fondo-suave-2);
  color: var(--p-primary-color);
  font-weight: 700;
  font-size: 0.8rem;
}
.persona-texto {
  display: flex;
  flex-direction: column;
}
.persona-texto small {
  color: var(--p-text-muted-color);
}
.persona-texto .pi-whatsapp {
  color: var(--p-green-600);
}
.nivel {
  gap: 0.35rem;
}
.tenue {
  color: var(--p-text-muted-color);
}

/* Medidor de cumplimiento: un solo color, el número escrito al lado */
.medidor {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 120px;
}
.medidor-pista {
  flex: 1;
  height: 8px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--fondo-gris-3);
}
.medidor-valor {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--p-primary-400);
}
.medidor-texto {
  width: 2.6rem;
  font-size: 0.85rem;
  font-weight: 600;
  text-align: right;
}

@media (max-width: 760px) {
  .resumen {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .filtro-etiqueta {
    flex: 1 1 100%;
  }
  .separador {
    display: none;
  }
}
</style>
