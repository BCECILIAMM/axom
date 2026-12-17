<script setup>
// Selector de fecha de PrimeVue (DatePicker) que trabaja con fechas como texto
// "AAAA-MM-DD", que es como las guarda el backend.
// Uso:  <CampoFecha v-model="rutina.fecha" />
import { computed } from 'vue';
import DatePicker from 'primevue/datepicker';

const fecha = defineModel({ type: String, default: '' });

// "2026-10-28" <-> objeto Date (a la medianoche local, para que no cambie el día)
const comoDate = computed({
  get() {
    if (!fecha.value) return null;
    const [a, m, d] = fecha.value.split('-').map(Number);
    return new Date(a, m - 1, d);
  },
  set(valor) {
    if (!valor) {
      fecha.value = '';
      return;
    }
    const dos = (n) => String(n).padStart(2, '0');
    fecha.value = `${valor.getFullYear()}-${dos(valor.getMonth() + 1)}-${dos(valor.getDate())}`;
  },
});
</script>

<template>
  <DatePicker
    v-model="comoDate"
    date-format="dd/mm/yy"
    show-icon
    icon-display="input"
    show-button-bar
  />
</template>
