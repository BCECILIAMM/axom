<script setup>
// Evaluaciones directo en Inicio: cada atleta AXOM con el resultado de su última evaluación.
//   - Tocar a un atleta abre su perfil (datos + resultado de cada evaluación).
//   - «Registrar atleta» lo da de alta aquí mismo y lo lleva a su perfil para evaluarlo.
//   - Quien todavía no tiene evaluación aparece arriba con «Evaluar».
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';
import InputText from 'primevue/inputtext';
import Skeleton from 'primevue/skeleton';
import Tag from 'primevue/tag';
import { useToast } from 'primevue/usetoast';
import AltaAtleta from './AltaAtleta.vue';
import { colorNivelGeneral, momentoDe, ritmoATexto } from './catalogos.js';
import { fechaCorta } from '../rutinas/catalogos.js';
import { api } from '../../services/api.js';
import { esSocio } from '../../services/sesion.js';

const MAXIMO = 8; // en Inicio; la tabla completa está en Evaluaciones

const router = useRouter();
const toast = useToast();
const evaluaciones = ref(null); // null = cargando, undefined = no se pudo
const atletas = ref(null);
const busqueda = ref('');
const mostrarAlta = ref(false);

async function cargar() {
  const [e, a] = await Promise.allSettled([api.admin.evaluaciones.listar(), api.admin.axom.atletas()]);
  evaluaciones.value = e.status === 'fulfilled' ? e.value : undefined;
  atletas.value = a.status === 'fulfilled' ? a.value : undefined;
}
onMounted(cargar);

// Una fila por atleta: su última evaluación y cuántas lleva.
const filas = computed(() => {
  const lista = evaluaciones.value ?? [];
  const porAtleta = new Map();
  for (const ev of lista) {
    const fila = porAtleta.get(ev.corredor_id) ?? { id: ev.corredor_id, nombre: ev.corredor_nombre, ultima: null, total: 0 };
    fila.total++;
    if (!fila.ultima || ev.fecha > fila.ultima.fecha || (ev.fecha === fila.ultima.fecha && ev.id > fila.ultima.id)) fila.ultima = ev;
    porAtleta.set(ev.corredor_id, fila);
  }
  for (const a of atletas.value ?? []) {
    if (!porAtleta.has(a.id)) porAtleta.set(a.id, { id: a.id, nombre: a.nombre, ultima: null, total: 0 });
    porAtleta.get(a.id).app = a.cuenta_app;
  }
  return [...porAtleta.values()].sort((x, y) => {
    if (!!x.ultima !== !!y.ultima) return x.ultima ? 1 : -1; // primero los que faltan por evaluar
    if (x.ultima && x.ultima.fecha !== y.ultima.fecha) return x.ultima.fecha < y.ultima.fecha ? 1 : -1;
    return x.nombre.localeCompare(y.nombre, 'es');
  });
});

const filtradas = computed(() => {
  const texto = busqueda.value.trim().toLowerCase();
  return texto ? filas.value.filter((f) => f.nombre.toLowerCase().includes(texto)) : filas.value;
});
const visibles = computed(() => filtradas.value.slice(0, MAXIMO));

const cifras = computed(() => {
  const evaluados = filas.value.filter((f) => f.total).length;
  const ultima = (evaluaciones.value ?? []).reduce((max, e) => (e.fecha > max ? e.fecha : max), '');
  return [
    { etiqueta: 'Atletas', valor: filas.value.length },
    { etiqueta: 'Evaluados', valor: evaluados },
    { etiqueta: 'Sin evaluar', valor: filas.value.length - evaluados },
    { etiqueta: 'Última evaluación', valor: ultima ? fechaCorta(ultima) : '—' },
  ];
});

const cargando = computed(() => evaluaciones.value === null || atletas.value === null);
const sinDatos = computed(() => evaluaciones.value === undefined && atletas.value === undefined);

const nuevaEvaluacion = (atletaId) =>
  router.push({ name: 'evaluaciones', query: atletaId ? { nueva: atletaId } : { nueva: '' } });

function atletaCreado(atleta) {
  toast.add({ severity: 'success', summary: 'Atleta registrado', detail: `${atleta.nombre} ya está en AXOM.`, life: 3500 });
  router.push({ name: 'atleta', params: { id: atleta.id } });
}
</script>

<template>
  <section class="panel-evaluaciones" aria-labelledby="titulo-evaluaciones">
    <header class="encabezado">
      <div>
        <h2 id="titulo-evaluaciones">Evaluaciones</h2>
        <p>Toca a un atleta para ver su perfil y su resultado.</p>
      </div>
      <div class="acciones">
        <Button label="Registrar atleta" icon="pi pi-user-plus" severity="secondary" outlined @click="mostrarAlta = true" />
        <Button label="Nueva evaluación" icon="pi pi-plus" @click="nuevaEvaluacion()" />
      </div>
    </header>

    <dl class="cifras">
      <div v-for="c in cifras" :key="c.etiqueta" class="cifra">
        <dt>{{ c.etiqueta }}</dt>
        <dd><Skeleton v-if="cargando" width="2.5rem" height="1.6rem" /><template v-else>{{ c.valor }}</template></dd>
      </div>
    </dl>

    <IconField v-if="filas.length > MAXIMO" class="buscador">
      <InputIcon class="pi pi-search" />
      <InputText v-model="busqueda" placeholder="Buscar atleta" aria-label="Buscar atleta" fluid />
    </IconField>

    <div v-if="cargando" class="lista">
      <Skeleton v-for="n in 3" :key="n" height="3.4rem" />
    </div>
    <p v-else-if="sinDatos" class="aviso">No se pudieron consultar las evaluaciones. Intenta de nuevo en un momento.</p>
    <div v-else-if="!filas.length" class="vacio">
      <strong>Todavía no hay atletas AXOM</strong>
      <p>Registra al primero y captura su prueba de lactato, fuerza y técnica.</p>
      <Button label="Registrar atleta" icon="pi pi-user-plus" @click="mostrarAlta = true" />
    </div>
    <template v-else>
      <ul class="lista">
        <li v-for="f in visibles" :key="f.id">
          <RouterLink :to="{ name: 'atleta', params: { id: f.id } }" class="fila" :class="{ pendiente: !f.ultima }">
            <span class="inicial" aria-hidden="true">{{ f.nombre.charAt(0) }}</span>
            <span class="quien">
              <strong>{{ f.nombre }} <i v-if="f.app === 'activa'" class="pi pi-mobile en-app" title="Ya entra a su app" aria-label="Ya entra a su app" /></strong>
              <small v-if="f.ultima">
                {{ fechaCorta(f.ultima.fecha) }} · {{ momentoDe(f.ultima.momento).etiqueta }}<template v-if="!esSocio && f.ultima.organizacion"> · {{ f.ultima.organizacion }}</template>
                · {{ f.total === 1 ? '1 evaluación' : `${f.total} evaluaciones` }}
              </small>
              <small v-else>Sin evaluar</small>
            </span>
            <span v-if="f.ultima" class="umbral">
              <span v-if="f.ultima.umbral_seg" class="umbral-valor">{{ ritmoATexto(f.ultima.umbral_seg) }}<small> min/km</small></span>
              <span v-else class="tenue">—</span>
              <small class="umbral-etiqueta">Umbral</small>
            </span>
            <span v-if="f.ultima" class="nivel">
              <Tag v-if="f.ultima.resultado?.nivel_general" :value="f.ultima.resultado.nivel_general" :severity="colorNivelGeneral(f.ultima.resultado.nivel_general)" rounded />
              <span v-else class="tenue">Sin calificar</span>
            </span>
            <Button
              v-else
              label="Evaluar"
              icon="pi pi-arrow-right"
              icon-pos="right"
              size="small"
              text
              class="evaluar"
              @click.prevent.stop="nuevaEvaluacion(f.id)"
            />
            <i class="pi pi-chevron-right flecha" aria-hidden="true" />
          </RouterLink>
        </li>
      </ul>
      <p v-if="busqueda && !filtradas.length" class="aviso">Ningún atleta con ese nombre.</p>
      <RouterLink :to="{ name: 'evaluaciones' }" class="ver-todo">
        Ver la tabla del grupo<template v-if="filtradas.length > MAXIMO"> ({{ filtradas.length }} atletas)</template>
        <i class="pi pi-arrow-right" aria-hidden="true" />
      </RouterLink>
    </template>

    <AltaAtleta v-model:visible="mostrarAlta" @creado="atletaCreado" />
  </section>
</template>

<style scoped>
.panel-evaluaciones {
  display: grid;
  gap: 1rem;
  padding: clamp(1rem, 2.5vw, 1.4rem);
  border: 1px solid var(--axom-borde, var(--p-content-border-color));
  border-radius: var(--radio, 10px);
  background: var(--axom-superficie, var(--p-content-background));
  animation: entrar-panel 300ms var(--ease-out) 80ms backwards;
}
.encabezado { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: 0.75rem 1rem; }
.encabezado h2 {
  margin: 0;
  font-family: var(--fuente-titulo);
  font-size: 1.6rem;
  font-weight: 700;
  line-height: 1.1;
}
.encabezado p { margin: 0.2rem 0 0; font-size: 0.9rem; color: var(--p-text-muted-color); }
.acciones { display: flex; flex-wrap: wrap; gap: 0.5rem; }

.cifras {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 0;
  border-top: 1px solid var(--axom-borde, var(--p-content-border-color));
  border-bottom: 1px solid var(--axom-borde, var(--p-content-border-color));
}
.cifra { padding: 0.65rem 0.9rem; }
.cifra + .cifra { border-left: 1px solid var(--axom-borde, var(--p-content-border-color)); }
.cifra dt { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--p-text-muted-color); }
.cifra dd { margin: 0.15rem 0 0; font-family: var(--fuente-titulo); font-size: 1.6rem; font-weight: 700; line-height: 1.1; }

.buscador { max-width: 20rem; }
.lista { display: grid; gap: 0.4rem; margin: 0; padding: 0; list-style: none; }
.fila {
  display: grid;
  grid-template-columns: 2.4rem minmax(0, 1fr) 7.5rem 8.5rem 1rem;
  align-items: center;
  gap: 0.85rem;
  padding: 0.6rem 0.8rem;
  border: 1px solid var(--axom-borde, var(--p-content-border-color));
  border-radius: var(--radio, 10px);
  color: inherit;
  text-decoration: none;
  transition: border-color 150ms ease, transform 160ms var(--ease-out);
}
.fila:active { transform: scale(0.99); }
.fila:focus-visible { outline: 2px solid var(--axom-morado-2, var(--p-primary-color)); outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  .fila:hover { border-color: var(--axom-morado-2, var(--p-primary-color)); }
  .fila:hover .flecha { transform: translateX(2px); color: var(--p-primary-color); }
}
.inicial {
  display: grid;
  place-items: center;
  width: 2.4rem;
  height: 2.4rem;
  border-radius: 50%;
  background: var(--axom-tinte, var(--fondo-suave));
  color: var(--axom-morado-texto, var(--p-primary-color));
  font-family: var(--fuente-titulo);
  font-size: 1.15rem;
  font-weight: 700;
  text-transform: uppercase;
}
.pendiente .inicial { background: transparent; border: 1px dashed var(--axom-borde, var(--p-content-border-color)); color: var(--p-text-muted-color); }
.quien { display: grid; min-width: 0; }
.quien strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.en-app { font-size: 0.8rem; color: var(--axom-morado-texto, var(--p-primary-color)); }
.quien small { color: var(--p-text-muted-color); font-size: 0.8rem; }
.umbral { display: grid; font-family: var(--fuente-titulo); font-size: 1.3rem; font-weight: 700; line-height: 1.05; color: var(--axom-oro-texto, inherit); }
.umbral small { font-family: var(--fuente, inherit); font-size: 0.7rem; font-weight: 500; color: var(--p-text-muted-color); }
.umbral-valor { white-space: nowrap; }
.umbral-etiqueta { letter-spacing: 0.06em; text-transform: uppercase; }
.nivel { justify-self: start; }
.evaluar { grid-column: span 2; justify-self: end; }
.flecha { font-size: 0.8rem; color: var(--p-text-muted-color); transition: transform 160ms var(--ease-out); }
.tenue { color: var(--p-text-muted-color); font-size: 0.85rem; font-family: var(--fuente, inherit); font-weight: 500; }
.aviso { margin: 0; color: var(--p-text-muted-color); font-size: 0.9rem; }
.vacio { display: grid; justify-items: start; gap: 0.4rem; padding: 1rem; border: 1px dashed var(--axom-borde, var(--p-content-border-color)); border-radius: var(--radio, 10px); }
.vacio p { margin: 0; color: var(--p-text-muted-color); }
.ver-todo { justify-self: end; display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; font-weight: 600; color: var(--p-primary-color); text-decoration: none; }
.ver-todo:hover { text-decoration: underline; }

@media (max-width: 720px) {
  .cifras { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cifra:nth-child(3) { border-left: 0; }
  .cifra:nth-child(n + 3) { border-top: 1px solid var(--axom-borde, var(--p-content-border-color)); }
  .fila { grid-template-columns: 2.4rem minmax(0, 1fr) auto; row-gap: 0.35rem; }
  .umbral { grid-column: 2; grid-row: 2; display: flex; align-items: baseline; gap: 0.35rem; font-size: 1.1rem; }
  .umbral-etiqueta { order: -1; }
  .nivel { grid-column: 3; grid-row: 2; justify-self: end; }
  .evaluar { grid-column: 3; grid-row: 1; }
  .flecha { display: none; }
}
@keyframes entrar-panel {
  from { opacity: 0; transform: translateY(6px); }
}
@media (prefers-reduced-motion: reduce) {
  .panel-evaluaciones { animation: none; }
}
</style>
