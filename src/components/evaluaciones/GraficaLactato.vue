<script setup>
// Curva de lactato: velocidad (km/h) contra lactato (mmol/L), con el umbral marcado.
// Se dibuja en SVG; se redibuja sola mientras la coach escribe los escalones.
import { computed } from 'vue';

const props = defineProps({
  escalones: { type: Array, default: () => [] },
  umbralSeg: { type: Number, default: null }, // ritmo del umbral en segundos por km
  // Para comparar: la curva de la evaluación anterior (gris punteado)
  anteriores: { type: Array, default: () => [] },
});

const ANCHO = 520;
const ALTO = 230;
const M = { izq: 40, der: 16, arriba: 18, abajo: 34 };

// Solo los escalones completos, ordenados por velocidad.
const completos = (lista) =>
  lista.filter((e) => Number.isFinite(e.kmh) && Number.isFinite(e.mmol)).toSorted((a, b) => a.kmh - b.kmh);
const puntos = computed(() => completos(props.escalones));
const previos = computed(() => (completos(props.anteriores).length >= 2 ? completos(props.anteriores) : []));

const escala = computed(() => {
  const todos = [...puntos.value, ...previos.value];
  const v = todos.map((p) => p.kmh);
  const umbralKmh = props.umbralSeg ? 3600 / props.umbralSeg : null;
  if (umbralKmh) v.push(umbralKmh);
  const minX = Math.floor(Math.min(...v) - 0.5);
  const maxX = Math.ceil(Math.max(...v) + 0.5);
  const maxY = Math.max(6, Math.ceil(Math.max(...todos.map((p) => p.mmol)) + 0.5));
  const x = (kmh) => M.izq + ((kmh - minX) / (maxX - minX || 1)) * (ANCHO - M.izq - M.der);
  const y = (mmol) => ALTO - M.abajo - (mmol / maxY) * (ALTO - M.arriba - M.abajo);
  const marcasX = [];
  for (let k = minX; k <= maxX; k++) marcasX.push(k);
  const marcasY = [];
  for (let m = 0; m <= maxY; m += maxY > 8 ? 2 : 1) marcasY.push(m);
  return { x, y, marcasX, marcasY, umbralKmh };
});

const trazo = (lista) => lista.map((p) => `${escala.value.x(p.kmh)},${escala.value.y(p.mmol)}`).join(' ');
const linea = computed(() => trazo(puntos.value));
const lineaAnterior = computed(() => trazo(previos.value));
const describir = (lista) => lista.map((p) => `${p.kmh} km/h ${p.mmol} mmol/L`).join(', ');
</script>

<template>
  <figure class="grafica">
    <svg
      v-if="puntos.length >= 2"
      :viewBox="`0 0 ${ANCHO} ${ALTO}`"
      role="img"
      :aria-label="`Curva de lactato: ${describir(puntos)}${previos.length ? `. Anterior: ${describir(previos)}` : ''}`"
    >
      <!-- Cuadrícula -->
      <g class="ejes">
        <g v-for="m in escala.marcasY" :key="'y' + m">
          <line :x1="M.izq" :x2="ANCHO - M.der" :y1="escala.y(m)" :y2="escala.y(m)" />
          <text :x="M.izq - 8" :y="escala.y(m) + 4" text-anchor="end">{{ m }}</text>
        </g>
        <text v-for="k in escala.marcasX" :key="'x' + k" :x="escala.x(k)" :y="ALTO - M.abajo + 18" text-anchor="middle">{{ k }}</text>
        <text :x="ANCHO - M.der" :y="ALTO - 2" text-anchor="end">km/h</text>
        <text :x="4" :y="12">mmol/L</text>
      </g>
      <!-- Umbral -->
      <g v-if="escala.umbralKmh" class="umbral">
        <line :x1="escala.x(escala.umbralKmh)" :x2="escala.x(escala.umbralKmh)" :y1="M.arriba" :y2="ALTO - M.abajo" />
        <text :x="escala.x(escala.umbralKmh) + 5" :y="M.arriba + 10">umbral</text>
      </g>
      <!-- Curva anterior (al comparar) y la de ahora -->
      <polyline v-if="previos.length" :points="lineaAnterior" class="curva-anterior" />
      <circle v-for="p in previos" :key="'a' + p.kmh" :cx="escala.x(p.kmh)" :cy="escala.y(p.mmol)" r="3.5" class="punto-anterior" />
      <polyline :points="linea" class="curva" />
      <g v-for="p in puntos" :key="p.kmh + '-' + p.mmol">
        <circle :cx="escala.x(p.kmh)" :cy="escala.y(p.mmol)" r="5" class="punto" />
        <text :x="escala.x(p.kmh)" :y="escala.y(p.mmol) - 10" text-anchor="middle" class="valor">{{ p.mmol }}</text>
      </g>
    </svg>
    <figcaption v-if="puntos.length >= 2 && previos.length" class="leyenda">
      <span><i class="muestra" aria-hidden="true" /> Ahora</span>
      <span><i class="muestra anterior" aria-hidden="true" /> Anterior</span>
    </figcaption>
    <p v-else-if="puntos.length < 2" class="vacia">La curva aparece cuando hay al menos 2 escalones completos.</p>
  </figure>
</template>

<style scoped>
.grafica { margin: 0; }
svg { width: 100%; height: auto; display: block; }
.ejes line { stroke: var(--p-content-border-color); }
.ejes text { font-size: 11px; fill: var(--p-text-muted-color); }
.umbral line { stroke: #1f9a4a; stroke-width: 2; stroke-dasharray: 5 4; }
.umbral text { font-size: 11px; font-weight: 700; fill: #17683b; }
.curva { fill: none; stroke: var(--p-primary-color); stroke-width: 3; stroke-linejoin: round; }
.punto { fill: var(--p-primary-color); stroke: white; stroke-width: 2; }
.valor { font-size: 12px; font-weight: 700; fill: var(--p-text-color); }
.curva-anterior { fill: none; stroke: var(--p-text-muted-color); stroke-width: 2; stroke-dasharray: 6 5; }
.punto-anterior { fill: var(--p-text-muted-color); }
.leyenda { display: flex; gap: 1rem; margin-top: 0.4rem; color: var(--p-text-muted-color); font-size: 0.85rem; font-weight: 600; }
.leyenda span { display: inline-flex; align-items: center; gap: 0.4rem; }
.muestra { display: inline-block; width: 1.4rem; height: 3px; border-radius: 2px; background: var(--p-primary-color); }
.muestra.anterior { background: repeating-linear-gradient(90deg, var(--p-text-muted-color) 0 6px, transparent 6px 10px); }
.vacia { margin: 0; padding: 2rem 1rem; text-align: center; color: var(--p-text-muted-color); background: var(--p-content-hover-background); border-radius: 12px; }
</style>
