<script setup>
// Editar las etiquetas de un corredor: chips con «x» para quitar y un campo para agregar.
// Uso:  <EditorEtiquetas :etiquetas="corredor.etiquetas" :sugerencias="['AXOM']" @cambiar="guardar" />
// Emite «cambiar» con la lista completa nueva; quien lo usa decide cuándo guardar.
import { computed, nextTick, ref } from 'vue';
import AutoComplete from 'primevue/autocomplete';
import Button from 'primevue/button';
import EtiquetaChip from './EtiquetaChip.vue';
import { useConfirm } from 'primevue/useconfirm';
import { normalizarEtiqueta } from '../utils/etiquetas.js';
import { confirmar } from '../utils/confirmar.js';

const confirm = useConfirm();

const props = defineProps({
  etiquetas: { type: Array, default: () => [] },
  sugerencias: { type: Array, default: () => [] },
  ocupado: { type: Boolean, default: false },
});
const emit = defineEmits(['cambiar']);

const texto = ref('');
const opciones = ref([]);
const nueva = computed(() => normalizarEtiqueta(texto.value));
const puedeAgregar = computed(() => nueva.value && nueva.value.length <= 30 && !props.etiquetas.includes(nueva.value) && props.etiquetas.length < 10);

// Sugerencias que todavía no tiene y que empiezan con lo que se escribe
function buscar(evento) {
  const q = normalizarEtiqueta(evento.query);
  opciones.value = props.sugerencias.filter((s) => !props.etiquetas.includes(s) && s.includes(q));
}
function agregar(valor = nueva.value) {
  const etiqueta = normalizarEtiqueta(valor);
  if (!etiqueta || props.etiquetas.includes(etiqueta)) return;
  emit('cambiar', [...props.etiquetas, etiqueta]);
  // Al elegir una sugerencia, AutoComplete escribe el valor después de este evento: se limpia al siguiente ciclo
  nextTick(() => (texto.value = ''));
}
async function quitar(etiqueta) {
  const ok = await confirmar(confirm, { titulo: 'Quitar etiqueta', mensaje: `¿Quitar la etiqueta ${etiqueta}?`, boton: 'Quitar' });
  if (ok) emit('cambiar', props.etiquetas.filter((e) => e !== etiqueta));
}
</script>

<template>
  <div class="editor-etiquetas">
    <EtiquetaChip v-for="e in etiquetas" :key="e" :etiqueta="e" quitable @quitar="quitar(e)" />
    <form class="agregar" @submit.prevent="puedeAgregar && agregar()">
      <AutoComplete
        v-model="texto"
        :suggestions="opciones"
        complete-on-focus
        :delay="0"
        placeholder="Agregar etiqueta"
        aria-label="Nueva etiqueta"
        :maxlength="30"
        size="small"
        :disabled="ocupado"
        @complete="buscar"
        @option-select="agregar($event.value)"
      />
      <Button type="submit" icon="pi pi-plus" size="small" outlined aria-label="Agregar etiqueta" :disabled="!puedeAgregar || ocupado" />
    </form>
  </div>
</template>

<style scoped>
.editor-etiquetas { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
.agregar { display: inline-flex; gap: 0.3rem; }
.agregar :deep(.p-autocomplete-input) { width: 9.5rem; text-transform: uppercase; }
.agregar :deep(.p-autocomplete-input)::placeholder { text-transform: none; }
</style>
