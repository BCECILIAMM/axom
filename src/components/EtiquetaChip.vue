<script setup>
// Una etiqueta de corredor. AXOM se pinta con los colores de ATP (negro y lima);
// las demás, en azul actiVida.
// Uso:  <EtiquetaChip etiqueta="AXOM" />   o con botón para quitarla:  <EtiquetaChip ... quitable @quitar="..." />
import { computed } from 'vue';
import Button from 'primevue/button';
import { ETIQUETA_AXOM } from '../utils/etiquetas.js';

const props = defineProps({
  etiqueta: { type: String, required: true },
  quitable: { type: Boolean, default: false },
});
defineEmits(['quitar']);
const esAxom = computed(() => props.etiqueta === ETIQUETA_AXOM);
</script>

<template>
  <span class="etiqueta-chip" :class="{ axom: esAxom }">
    <i :class="esAxom ? 'pi pi-bolt' : 'pi pi-tag'" aria-hidden="true" />
    {{ etiqueta }}
    <Button
      v-if="quitable"
      icon="pi pi-times"
      text
      rounded
      size="small"
      class="quitar"
      :aria-label="`Quitar la etiqueta ${etiqueta}`"
      @click="$emit('quitar')"
    />
  </span>
</template>

<style scoped>
.etiqueta-chip {
  display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.12rem 0.55rem; border-radius: 6px;
  background: #e6eef8; color: #0b3466; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.3px; white-space: nowrap;
}
.etiqueta-chip i { font-size: 0.7rem; }
/* AXOM: negro con letra lima, inclinada como el sello de ATP */
.etiqueta-chip.axom { background: #0b0c0e; color: #7ed321; font-style: italic; }
:root.modo-oscuro .etiqueta-chip:not(.axom) { background: rgb(122 157 208 / 0.18); color: #cfe0f5; }
.quitar { width: 1.3rem !important; height: 1.3rem !important; padding: 0 !important; margin-right: -0.3rem; color: inherit !important; }
.quitar :deep(.p-button-icon) { font-size: 0.6rem; }
.quitar:not(:disabled):hover { background: rgb(11 52 102 / 0.12) !important; }
.axom .quitar:not(:disabled):hover { background: rgb(126 211 33 / 0.2) !important; }
</style>
