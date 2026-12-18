<script setup>
// Una etiqueta de atleta, con el Chip de PrimeVue. AXOM va en negro con letra dorada
// (los colores del logo); las demás, en gris neutro.
// Uso:  <EtiquetaChip etiqueta="AXOM" />   o con botón para quitarla:  <EtiquetaChip ... quitable @quitar="..." />
import { computed } from 'vue';
import Button from 'primevue/button';
import Chip from 'primevue/chip';
import { ETIQUETA_AXOM } from '../utils/etiquetas.js';

const props = defineProps({
  etiqueta: { type: String, required: true },
  quitable: { type: Boolean, default: false },
});
defineEmits(['quitar']);
const esAxom = computed(() => props.etiqueta === ETIQUETA_AXOM);
</script>

<template>
  <!-- El botón de quitar es propio (no el `removable` del Chip) para que la etiqueta solo
       desaparezca cuando la pantalla de verdad la quite -->
  <Chip class="etiqueta-chip" :class="{ axom: esAxom }">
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
  </Chip>
</template>

<style scoped>
.etiqueta-chip {
  display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.12rem 0.55rem; border-radius: var(--radio-chico, 6px);
  background: var(--p-surface-100); color: var(--p-surface-800); font-size: 0.75rem; font-weight: 700; letter-spacing: 0.3px; white-space: nowrap;
}
.etiqueta-chip i { font-size: 0.7rem; }
/* AXOM: negro con letra dorada (los colores del logo), inclinada como un sello */
.etiqueta-chip.axom { background: #0b0b0c; color: #f0cf6b; font-style: italic; }
:root.modo-oscuro .etiqueta-chip.axom { box-shadow: inset 0 0 0 1px #34323d; }
:root.modo-oscuro .etiqueta-chip:not(.axom) { background: rgb(255 255 255 / 0.08); color: #e4e4e7; }
.quitar { width: 1.3rem !important; height: 1.3rem !important; padding: 0 !important; margin-right: -0.3rem; color: inherit !important; }
.quitar :deep(.p-button-icon) { font-size: 0.6rem; }
.quitar:not(:disabled):hover { background: rgb(0 0 0 / 0.08) !important; }
.axom .quitar:not(:disabled):hover { background: rgb(240 207 107 / 0.2) !important; }
</style>
