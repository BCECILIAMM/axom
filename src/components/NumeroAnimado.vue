<script setup>
// Muestra un número que "cuenta" desde el valor anterior hasta el nuevo
// (0 → 92 al abrir Inicio). Si la persona pidió menos movimiento en su
// sistema (prefers-reduced-motion), el número aparece directo, sin animación.
import { ref, watch, onUnmounted } from 'vue';

const props = defineProps({
  valor: { type: Number, default: null },
  duracion: { type: Number, default: 900 }, // milisegundos
});

const mostrado = ref(0);
let cuadro = 0;

const sinMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function animar(desde, hasta) {
  cancelAnimationFrame(cuadro);
  if (sinMovimiento() || desde === hasta) {
    mostrado.value = hasta;
    return;
  }
  const inicio = performance.now();
  const paso = (ahora) => {
    const t = Math.min(1, (ahora - inicio) / props.duracion);
    const suave = 1 - (1 - t) ** 3; // arranca rápido y frena al final
    mostrado.value = Math.round(desde + (hasta - desde) * suave);
    if (t < 1) cuadro = requestAnimationFrame(paso);
  };
  cuadro = requestAnimationFrame(paso);
}

watch(
  () => props.valor,
  (nuevo) => {
    if (typeof nuevo === 'number') animar(mostrado.value, nuevo);
  },
  { immediate: true }
);
onUnmounted(() => cancelAnimationFrame(cuadro));
</script>

<template>
  <span>{{ valor == null ? '—' : mostrado }}</span>
</template>
