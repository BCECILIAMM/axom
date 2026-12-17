<script setup>
// A qué organizaciones de AXOM pertenece un atleta (ATP, Tricalido o las dos).
// Va en el perfil del corredor; solo lo ve el equipo (admin y coach).
import { onMounted, ref } from 'vue';
import MultiSelect from 'primevue/multiselect';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import { api } from '../services/api.js';
import { confirmar } from '../utils/confirmar.js';

const props = defineProps({
  corredorId: { type: Number, required: true },
  nombre: { type: String, required: true },
});

const confirm = useConfirm();
const toast = useToast();
const organizaciones = ref([]);
const elegidas = ref([]); // lo que se ve en el campo
const guardadas = ref([]); // lo que está en la base
const cargando = ref(true);
const abierta = ref(false); // la lista desplegada

const avisar = (e, resumen) => {
  if (e.status !== 401) toast.add({ severity: 'error', summary: resumen, detail: e.message, life: 5000 });
};
const nombres = (ids) => organizaciones.value.filter((o) => ids.includes(o.id)).map((o) => o.nombre).join(' y ');

onMounted(async () => {
  try {
    const [lista, suyas] = await Promise.all([
      api.admin.axom.organizaciones(),
      api.admin.axom.organizacionesDe(props.corredorId),
    ]);
    organizaciones.value = lista;
    guardadas.value = suyas.ids;
    elegidas.value = [...suyas.ids];
    cargando.value = false;
  } catch (e) {
    avisar(e, 'No se cargaron las organizaciones');
  }
});

// Con la lista abierta se guarda al cerrarla; al quitar una con su ✕ (lista cerrada), al momento.
function alCerrar() {
  abierta.value = false;
  guardar();
}
function alCambiar() {
  if (!abierta.value) guardar();
}

// Pregunta antes: cambia quién puede ver sus evaluaciones.
async function guardar() {
  const nuevas = [...elegidas.value].sort();
  if (JSON.stringify(nuevas) === JSON.stringify([...guardadas.value].sort())) return;
  const ok = await confirmar(confirm, {
    titulo: 'Cambiar organizaciones',
    mensaje: nuevas.length
      ? `${props.nombre} quedará en ${nombres(nuevas)}. Cada organización verá su nombre y las evaluaciones que ella le haga. ¿Guardar?`
      : `${props.nombre} no quedará en ninguna organización: ATP y Tricalido ya no verán sus datos. ¿Guardar?`,
    boton: 'Guardar',
    peligro: false,
  });
  if (!ok) {
    elegidas.value = [...guardadas.value];
    return;
  }
  try {
    const { ids } = await api.admin.axom.guardarOrganizaciones(props.corredorId, nuevas);
    guardadas.value = ids;
    elegidas.value = [...ids];
    toast.add({ severity: 'success', summary: 'Organizaciones guardadas', life: 2500 });
  } catch (e) {
    elegidas.value = [...guardadas.value];
    avisar(e, 'No se pudieron guardar');
  }
}
</script>

<template>
  <MultiSelect
    v-model="elegidas"
    :options="organizaciones"
    option-label="nombre"
    option-value="id"
    placeholder="Ninguna"
    display="chip"
    size="small"
    :show-toggle-all="false"
    :loading="cargando"
    :disabled="cargando"
    aria-label="Organizaciones AXOM del atleta"
    class="organizaciones"
    @show="abierta = true"
    @hide="alCerrar"
    @change="alCambiar"
  />
</template>

<style scoped>
.organizaciones { min-width: 12rem; max-width: 100%; }
</style>
