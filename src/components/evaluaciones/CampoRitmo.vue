<script setup>
// Campo para escribir un ritmo en min/km ("4:35") que guarda segundos (275).
// Uso:  <CampoRitmo v-model="lactato.umbral_seg" input-id="umbral" />
import { ref, watch } from 'vue';
import InputMask from 'primevue/inputmask';
import { ritmoATexto, textoARitmo } from './catalogos.js';

const segundos = defineModel({ type: Number, default: null });
defineProps({ inputId: { type: String, default: undefined } });

const texto = ref(ritmoATexto(segundos.value));
// Si el valor cambia desde fuera (por ejemplo, al descartar), actualizamos el texto.
watch(segundos, (s) => {
  if (textoARitmo(texto.value) !== s) texto.value = ritmoATexto(s);
});
// Mientras se escribe: solo guardamos cuando ya es un ritmo completo y válido.
function cambio(valor) {
  texto.value = valor ?? '';
  if (!texto.value.replace(/[_:]/g, '')) segundos.value = null;
  else {
    const s = textoARitmo(texto.value);
    if (s !== null) segundos.value = s;
  }
}
</script>

<template>
  <InputMask
    :model-value="texto"
    :id="inputId"
    mask="9:99"
    slot-char="_"
    placeholder="m:ss"
    :auto-clear="false"
    class="campo-ritmo"
    @update:model-value="cambio"
  />
</template>

<style scoped>
.campo-ritmo { width: 6rem; font-variant-numeric: tabular-nums; }
</style>
