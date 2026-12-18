<script setup>
// Captura rápida de la prueba de lactato, pensada para tablet y parecida a anotar en Excel
// (material/AXOM_lactato_Friel_corregido.xlsx):
//  · Con la velocidad inicial y el incremento, la tabla de velocidades y ritmos se arma sola.
//  · Celdas grandes con teclado numérico; acepta coma o punto. Enter avanza a la siguiente
//    celda (a la derecha, toma por toma, o hacia abajo, como en Excel) y en la última fila
//    agrega otra toma. Las flechas ↑ ↓ también se mueven entre tomas.
//  · El umbral (ritmo y FC) se calcula solo al corte de lactato elegido (4 mmol/L por omisión),
//    con la misma interpolación del Excel. Si la coach escribe un ritmo o una FC a mano,
//    eso manda; al borrarlo vuelve al calculado.
// Edita directamente el objeto `lactato` de la evaluación (como el resto del editor).
import { computed, nextTick, ref, watch } from 'vue';
import Button from 'primevue/button';
import { useConfirm } from 'primevue/useconfirm';
import CampoRitmo from './CampoRitmo.vue';
import { CORTES_LACTATO, ESCALA_BORG, ZONAS_BORG, borgDe, cortesDeLactato, interpolarAlCorte, kmhARitmo, ritmoATexto, velocidadDeToma } from './catalogos.js';
import { confirmar } from '../../utils/confirmar.js';

const props = defineProps({
  lactato: { type: Object, required: true },
  // { kmh_inicial, incremento } de la evaluación anterior del atleta, para usarlo con un toque
  protocoloAnterior: { type: Object, default: null },
});
const confirm = useConfirm();

const MAX_TOMAS = 12;
const TOMAS_INICIALES = 7; // las del Excel
const escalones = computed(() => props.lactato.escalones);

// Columnas que se escriben en cada toma, con sus límites (los mismos que revisa el backend)
const COLUMNAS = [
  { clave: 'kmh', titulo: 'km/h', min: 3, max: 30, decimales: true },
  { clave: 'pe', titulo: 'Esfuerzo', sub: '0–10', min: 0, max: 10, decimales: true },
  { clave: 'mmol', titulo: 'Lactato', sub: 'mmol/L', min: 0, max: 30, decimales: true },
  { clave: 'fc', titulo: 'FC', sub: 'ppm', min: 40, max: 230, decimales: false },
];
const ORDEN = COLUMNAS.map((c) => c.clave);

// ---- Escribir números ----
const aTexto = (v) => (v === null || v === undefined ? '' : String(v));
// "1,5" -> 1.5 · "" -> null · "abc" -> NaN
function aNumero(texto) {
  const t = String(texto ?? '').trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}
// Celdas con algo que no es número (se marcan en rojo hasta corregirlas)
const invalidas = ref(new Set());
const llave = (obj, clave) => `${obj === props.lactato ? 'p' : escalones.value.indexOf(obj)}-${clave}`;
function escribir(obj, clave, evento, entero = false) {
  const n = aNumero(evento.target.value);
  const k = llave(obj, clave);
  if (Number.isNaN(n)) { invalidas.value.add(k); return; }
  invalidas.value.delete(k);
  obj[clave] = n === null ? null : entero ? Math.round(n) : n;
}
// Al salir de la celda se muestra el número ya limpio ("1,50" -> "1.5")
function salir(obj, clave, evento) {
  invalidas.value.delete(llave(obj, clave));
  evento.target.value = aTexto(obj[clave]);
}
const fueraDeRango = (v, c) => Number.isFinite(v) && (v < c.min || v > c.max);
function claseCelda(e, c) {
  const borg = c.clave === 'pe' ? borgDe(e.pe) : null;
  return {
    [`borg-${borg?.zona}`]: Boolean(borg),
    invalida: invalidas.value.has(llave(e, c.clave)) || fueraDeRango(e[c.clave], c),
    auto: c.clave === 'kmh' && protocoloListo.value,
  };
}
const seleccionar = (evento) => evento.target.select();
// Escala de Borg a la vista (póster de AXOM)
const verEscala = ref(false);

// ---- Protocolo: velocidad inicial + incremento ----
const protocoloListo = computed(() => Number.isFinite(props.lactato.kmh_inicial) && props.lactato.kmh_inicial > 0);
const ofrecerAnterior = computed(() => Boolean(props.protocoloAnterior) && !protocoloListo.value && !escalones.value.length);
function usarProtocoloAnterior() {
  props.lactato.kmh_inicial = props.protocoloAnterior.kmh_inicial;
  props.lactato.incremento = props.protocoloAnterior.incremento;
  enfocar(0, 'pe');
}
const nuevaToma = (kmh = null) => ({ kmh, pe: null, mmol: null, fc: null });
function armarVelocidades() {
  if (!protocoloListo.value) return;
  const { kmh_inicial: inicial, incremento } = props.lactato;
  if (!escalones.value.length) {
    for (let i = 0; i < TOMAS_INICIALES; i++) escalones.value.push(nuevaToma());
  }
  escalones.value.forEach((e, i) => { e.kmh = velocidadDeToma(inicial, incremento, i); });
}
watch(() => [props.lactato.kmh_inicial, props.lactato.incremento], armarVelocidades);

function agregarToma() {
  if (escalones.value.length >= MAX_TOMAS) return;
  const n = escalones.value.length;
  const ultimo = escalones.value.at(-1);
  const kmh = protocoloListo.value
    ? velocidadDeToma(props.lactato.kmh_inicial, props.lactato.incremento, n)
    : ultimo?.kmh ? ultimo.kmh + (props.lactato.incremento || 1) : null;
  escalones.value.push(nuevaToma(kmh));
}
const conDatos = (e) => ['pe', 'mmol', 'fc'].some((c) => Number.isFinite(e[c]));
async function quitarToma(i) {
  const e = escalones.value[i];
  // Una toma vacía se quita sin preguntar
  if (conDatos(e)) {
    const ok = await confirmar(confirm, { titulo: 'Quitar toma', mensaje: `¿Quitar la toma ${i + 1}${e.kmh ? ` (${e.kmh} km/h)` : ''}?`, boton: 'Quitar' });
    if (!ok) return;
  }
  escalones.value.splice(i, 1);
  invalidas.value.clear();
  if (protocoloListo.value) armarVelocidades();
}

// ---- Moverse como en Excel ----
// 'derecha': toma por toma (Esfuerzo → Lactato → FC → siguiente toma); 'abajo': por columna.
const CLAVE_MODO = 'axom.lactato.enter';
const modoEnter = ref(localStorage.getItem(CLAVE_MODO) === 'abajo' ? 'abajo' : 'derecha');
watch(modoEnter, (m) => localStorage.setItem(CLAVE_MODO, m));
const raiz = ref(null);
function enfocar(fila, clave) {
  nextTick(() => raiz.value?.querySelector(`[data-fila="${fila}"][data-col="${clave}"]`)?.focus());
}
// Primera columna a capturar: si el protocolo llena la velocidad, se la salta
const primeraColumna = computed(() => (protocoloListo.value ? 'pe' : 'kmh'));
function irAFila(fila, clave) {
  if (fila < 0) return;
  if (fila >= escalones.value.length) {
    if (escalones.value.length >= MAX_TOMAS) return;
    agregarToma();
  }
  enfocar(fila, clave);
}
function tecla(evento, fila, clave) {
  if (evento.key === 'ArrowDown') { evento.preventDefault(); irAFila(fila + 1, clave); return; }
  if (evento.key === 'ArrowUp') { evento.preventDefault(); irAFila(fila - 1, clave); return; }
  if (evento.key !== 'Enter') return;
  evento.preventDefault();
  if (evento.shiftKey) { irAFila(fila - 1, clave); return; }
  if (modoEnter.value === 'abajo') {
    // En la última toma vacía no se agregan más: salta a la siguiente columna, arriba
    const ultima = fila === escalones.value.length - 1;
    if (ultima && !conDatos(escalones.value[fila])) {
      const siguiente = ORDEN[ORDEN.indexOf(clave) + 1];
      if (siguiente) enfocar(0, siguiente);
      return;
    }
    irAFila(fila + 1, clave);
    return;
  }
  const siguiente = ORDEN[ORDEN.indexOf(clave) + 1];
  if (siguiente) enfocar(fila, siguiente);
  else irAFila(fila + 1, primeraColumna.value);
}

// ---- Umbral al corte de lactato ----
const corte = computed(() => props.lactato.corte_mmol ?? 4);
const cortes = computed(() => cortesDeLactato(escalones.value, [...new Set([...CORTES_LACTATO, corte.value])].sort((a, b) => a - b)));
const umbralCalculado = computed(() => {
  const kmh = interpolarAlCorte(escalones.value, corte.value, 'kmh');
  return kmh ? Math.round(3600 / kmh) : null;
});
const fcCalculada = computed(() => {
  const fc = interpolarAlCorte(escalones.value, corte.value, 'fc');
  return fc ? Math.round(fc * 100) / 100 : null;
});
// Mientras no se escriba a mano, el umbral sigue a la curva
watch(umbralCalculado, (s) => { if (!props.lactato.umbral_manual) props.lactato.umbral_seg = s; }, { immediate: true });
watch(fcCalculada, (f) => { if (!props.lactato.fc_umbral_manual) props.lactato.fc_umbral = f; }, { immediate: true });

function ponerUmbral(s) {
  if (s === null) { // borrar = volver al calculado (como la celda B18 del Excel)
    props.lactato.umbral_manual = false;
    props.lactato.umbral_seg = umbralCalculado.value;
  } else {
    props.lactato.umbral_manual = true;
    props.lactato.umbral_seg = s;
  }
}
function usarUmbralCalculado() {
  props.lactato.umbral_manual = false;
  props.lactato.umbral_seg = umbralCalculado.value;
}
function escribirFcUmbral(evento) {
  const n = aNumero(evento.target.value);
  if (Number.isNaN(n)) return;
  if (n === null) {
    props.lactato.fc_umbral_manual = false;
    props.lactato.fc_umbral = fcCalculada.value;
  } else {
    props.lactato.fc_umbral_manual = true;
    props.lactato.fc_umbral = Math.round(n);
  }
}
function usarFcCalculada() {
  props.lactato.fc_umbral_manual = false;
  props.lactato.fc_umbral = fcCalculada.value;
}
const fcTexto = (f) => (Number.isFinite(f) ? String(Math.round(f)) : '');
const elegirCorte = (c) => { props.lactato.corte_mmol = c; };
</script>

<template>
  <div ref="raiz" class="captura">
    <!-- Protocolo y pulso -->
    <div class="protocolo">
      <label class="dato">
        <span>Vel. inicial <small>km/h</small></span>
        <input class="celda" inputmode="decimal" enterkeyhint="next" autocomplete="off" data-campo="kmh_inicial" :value="aTexto(lactato.kmh_inicial)"
          :class="{ invalida: invalidas.has('p-kmh_inicial') }" placeholder="12.5"
          @input="escribir(lactato, 'kmh_inicial', $event)" @blur="salir(lactato, 'kmh_inicial', $event)" @focus="seleccionar" />
      </label>
      <label class="dato">
        <span>Incremento <small>km/h</small></span>
        <input class="celda" inputmode="decimal" enterkeyhint="next" autocomplete="off" data-campo="incremento" :value="aTexto(lactato.incremento)"
          :class="{ invalida: invalidas.has('p-incremento') }" placeholder="1"
          @input="escribir(lactato, 'incremento', $event)" @blur="salir(lactato, 'incremento', $event)" @focus="seleccionar" />
      </label>
      <label class="dato">
        <span>FC media <small>ppm</small></span>
        <input class="celda" inputmode="numeric" enterkeyhint="next" autocomplete="off" data-campo="fc_media" :value="aTexto(lactato.fc_media)"
          @input="escribir(lactato, 'fc_media', $event, true)" @blur="salir(lactato, 'fc_media', $event)" @focus="seleccionar" />
      </label>
      <label class="dato">
        <span>FC máxima <small>ppm</small></span>
        <input class="celda" inputmode="numeric" enterkeyhint="next" autocomplete="off" data-campo="fc_max" :value="aTexto(lactato.fc_max)"
          @input="escribir(lactato, 'fc_max', $event, true)" @blur="salir(lactato, 'fc_max', $event)" @focus="seleccionar" />
      </label>
    </div>
    <Button v-if="ofrecerAnterior" class="anterior" severity="secondary" outlined icon="pi pi-history"
      :label="`Usar el protocolo de la vez pasada: ${protocoloAnterior.kmh_inicial} km/h, +${protocoloAnterior.incremento} por toma`"
      @click="usarProtocoloAnterior" />
    <p class="ayuda">
      <template v-if="protocoloListo">Las velocidades se calculan con la inicial y el incremento; solo escribe esfuerzo, lactato y FC.</template>
      <template v-else>Escribe la velocidad inicial y el incremento para armar la tabla como en el Excel.</template>
    </p>

    <!-- Tabla de tomas -->
    <div class="barra-tabla">
      <button type="button" class="ver-escala" :aria-expanded="verEscala" @click="verEscala = !verEscala">
        <span class="puntos" aria-hidden="true"><i class="borg-verde" /><i class="borg-amarillo" /><i class="borg-rojo" /></span>
        Escala de Borg
      </button>
      <span class="ayuda separado">Enter avanza</span>
      <div class="modo" role="group" aria-label="Hacia dónde avanza Enter">
        <button type="button" :class="{ activo: modoEnter === 'derecha' }" :aria-pressed="modoEnter === 'derecha'" @click="modoEnter = 'derecha'">
          <i class="pi pi-arrow-right" aria-hidden="true" /> por toma
        </button>
        <button type="button" :class="{ activo: modoEnter === 'abajo' }" :aria-pressed="modoEnter === 'abajo'" @click="modoEnter = 'abajo'">
          <i class="pi pi-arrow-down" aria-hidden="true" /> por columna
        </button>
      </div>
    </div>
    <ul v-if="verEscala" class="escala" aria-label="Escala de esfuerzo de Borg">
      <li v-for="b in ESCALA_BORG" :key="b.nivel" :class="`borg-${b.zona}`">
        <strong>{{ b.nivel }}</strong>
        <span><b>{{ b.nombre }}</b> {{ b.descripcion }}</span>
      </li>
      <li class="leyenda">
        <span v-for="(z, clave) in ZONAS_BORG" :key="clave"><i :class="`borg-${clave}`" aria-hidden="true" />{{ z.nombre }} ({{ z.rango }})</span>
      </li>
    </ul>
    <div class="tabla-scroll">
      <table class="tabla">
        <thead>
          <tr>
            <th scope="col" class="num">Toma</th>
            <th scope="col">km/h</th>
            <th scope="col" class="col-ritmo">Ritmo</th>
            <th scope="col">Esfuerzo<small>0–10</small></th>
            <th scope="col">Lactato<small>mmol/L</small></th>
            <th scope="col">FC<small>ppm</small></th>
            <th scope="col"><span class="sr-only">Quitar</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(e, i) in escalones" :key="i">
            <th scope="row" class="num">{{ i + 1 }}</th>
            <td v-for="c in COLUMNAS.slice(0, 1)" :key="c.clave">
              <input class="celda" :class="claseCelda(e, c)" :data-fila="i" :data-col="c.clave" inputmode="decimal" enterkeyhint="next" autocomplete="off"
                :value="aTexto(e[c.clave])" :aria-label="`Toma ${i + 1}: ${c.titulo}`"
                @input="escribir(e, c.clave, $event)" @blur="salir(e, c.clave, $event)" @focus="seleccionar" @keydown="tecla($event, i, c.clave)" />
            </td>
            <td class="col-ritmo ritmo">{{ e.kmh ? ritmoATexto(kmhARitmo(e.kmh)) : '—' }}</td>
            <td v-for="c in COLUMNAS.slice(1)" :key="c.clave">
              <input class="celda" :class="claseCelda(e, c)" :data-fila="i" :data-col="c.clave"
                :inputmode="c.decimales ? 'decimal' : 'numeric'" enterkeyhint="next" autocomplete="off"
                :value="aTexto(e[c.clave])" :aria-label="`Toma ${i + 1}: ${c.titulo}${c.sub ? ` (${c.sub})` : ''}`"
                :title="fueraDeRango(e[c.clave], c) ? `Va de ${c.min} a ${c.max}` : undefined"
                @input="escribir(e, c.clave, $event, !c.decimales)" @blur="salir(e, c.clave, $event)" @focus="seleccionar" @keydown="tecla($event, i, c.clave)" />
              <small v-if="c.clave === 'pe' && borgDe(e.pe)" class="nombre-borg" :class="`borg-${borgDe(e.pe).zona}`">{{ borgDe(e.pe).nombre }}</small>
            </td>
            <td>
              <Button icon="pi pi-times" severity="secondary" text rounded size="small" :aria-label="`Quitar toma ${i + 1}`" @click="quitarToma(i)" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="acciones-tabla">
      <Button label="Agregar toma" icon="pi pi-plus" outlined size="small" :disabled="escalones.length >= MAX_TOMAS" @click="agregarToma" />
      <span v-if="escalones.length" class="ayuda">Las tomas sin esfuerzo, lactato ni FC no se guardan.</span>
    </div>

    <!-- Umbral -->
    <div class="umbral">
      <h3>Umbral</h3>
      <p class="ayuda">Toca un corte para usarlo. Sin extrapolar: si la curva no llega al corte, no se calcula.</p>
      <table class="cortes">
        <thead>
          <tr><th scope="col">Corte</th><th scope="col">km/h</th><th scope="col">Ritmo</th><th scope="col">FC</th></tr>
        </thead>
        <tbody>
          <tr v-for="c in cortes" :key="c.corte" :class="{ elegido: c.corte === corte }" tabindex="0" role="button"
            :aria-pressed="c.corte === corte" :aria-label="`Usar el corte de ${c.corte} mmol/L`"
            @click="elegirCorte(c.corte)" @keydown.enter.prevent="elegirCorte(c.corte)" @keydown.space.prevent="elegirCorte(c.corte)">
            <th scope="row">{{ c.corte }} <small>mmol/L</small></th>
            <td>{{ c.kmh ? c.kmh.toFixed(1) : '—' }}</td>
            <td>{{ c.ritmo ? ritmoATexto(c.ritmo) : '—' }}</td>
            <td>{{ c.fc ? Math.round(c.fc) : '—' }}</td>
          </tr>
        </tbody>
      </table>

      <div class="umbral-campos">
        <div class="dato">
          <label for="ev-umbral">Ritmo umbral <small>min/km</small></label>
          <CampoRitmo :model-value="lactato.umbral_seg" input-id="ev-umbral" @update:model-value="ponerUmbral" />
          <small v-if="lactato.umbral_manual && umbralCalculado && umbralCalculado !== lactato.umbral_seg" class="manual">
            Escrito a mano · <button type="button" class="enlace" @click="usarUmbralCalculado">usar {{ ritmoATexto(umbralCalculado) }}</button>
          </small>
          <small v-else-if="lactato.umbral_manual" class="manual">Escrito a mano</small>
          <small v-else-if="lactato.umbral_seg">Calculado a {{ corte }} mmol/L · {{ (3600 / lactato.umbral_seg).toFixed(1) }} km/h</small>
        </div>
        <div class="dato">
          <label for="ev-fc-umbral">FC umbral <small>ppm</small></label>
          <input id="ev-fc-umbral" class="celda" inputmode="numeric" autocomplete="off" :value="fcTexto(lactato.fc_umbral)"
            @input="escribirFcUmbral" @focus="seleccionar" />
          <small v-if="lactato.fc_umbral_manual && fcCalculada && Math.round(fcCalculada) !== lactato.fc_umbral" class="manual">
            Escrita a mano · <button type="button" class="enlace" @click="usarFcCalculada">usar {{ Math.round(fcCalculada) }}</button>
          </small>
          <small v-else-if="lactato.fc_umbral_manual" class="manual">Escrita a mano</small>
          <small v-else-if="lactato.fc_umbral">Calculada a {{ corte }} mmol/L</small>
          <small v-else>Escribe la FC de las tomas o la FC umbral.</small>
        </div>
      </div>
      <p class="ayuda">Si escribes el ritmo o la FC a mano, eso tiene prioridad para las zonas. Bórralos para volver al calculado.</p>
    </div>
  </div>
</template>

<style scoped>
.captura { display: grid; gap: 0.6rem; }
.ayuda { margin: 0; color: var(--p-text-muted-color); font-size: 0.85rem; }
small { font-weight: 500; color: var(--p-text-muted-color); }

.anterior { justify-self: start; min-height: 44px; }
.protocolo { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.6rem; }
.dato { display: grid; gap: 0.25rem; align-content: start; font-weight: 600; font-size: 0.85rem; }
.dato small { font-size: 0.78rem; }

/* Celda tipo hoja de cálculo: grande para el dedo, números alineados */
.celda {
  width: 100%; min-height: 48px; padding: 0.45rem 0.6rem; font: inherit; font-size: 1.15rem; font-weight: 600;
  font-variant-numeric: tabular-nums; text-align: right; color: var(--p-text-color);
  background: var(--p-form-field-background, transparent); border: 1px solid var(--p-form-field-border-color, var(--p-content-border-color));
  border-radius: 8px; outline: none; transition: border-color 0.12s, box-shadow 0.12s;
}
.celda:focus { border-color: var(--p-primary-color); box-shadow: 0 0 0 3px color-mix(in srgb, var(--p-primary-color) 25%, transparent); }
.celda.auto { background: var(--p-content-hover-background, rgba(0, 0, 0, 0.03)); color: var(--p-text-muted-color); }
.celda.invalida { border-color: var(--p-red-500, #d33); box-shadow: 0 0 0 2px color-mix(in srgb, var(--p-red-500, #d33) 25%, transparent); }

.barra-tabla { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.3rem; }
.modo { display: inline-flex; border: 1px solid var(--p-content-border-color); border-radius: 999px; overflow: hidden; }
.modo button {
  min-height: 40px; padding: 0 0.85rem; border: 0; background: transparent; color: var(--p-text-muted-color);
  font: inherit; font-size: 0.85rem; font-weight: 600; cursor: pointer;
}
.modo button.activo { background: var(--p-primary-color); color: var(--p-primary-contrast-color, white); }

.tabla-scroll { overflow-x: auto; }

/* Semáforo de Borg: verde 1–4, amarillo 5–7, rojo 8–10 */
.captura { --borg-verde: #1f9a4a; --borg-amarillo: #e0a800; --borg-rojo: #d33a2c; }
.celda.borg-verde { border-color: var(--borg-verde); background: color-mix(in srgb, var(--borg-verde) 14%, transparent); }
.celda.borg-amarillo { border-color: var(--borg-amarillo); background: color-mix(in srgb, var(--borg-amarillo) 18%, transparent); }
.celda.borg-rojo { border-color: var(--borg-rojo); background: color-mix(in srgb, var(--borg-rojo) 14%, transparent); }
.celda[class*='borg-'] { border-width: 2px; }
.nombre-borg { display: block; margin-top: 0.15rem; font-size: 0.7rem; font-weight: 700; text-align: right; line-height: 1.1; }
.nombre-borg.borg-verde { color: var(--borg-verde); }
.nombre-borg.borg-amarillo { color: color-mix(in srgb, var(--borg-amarillo) 70%, black); }
.nombre-borg.borg-rojo { color: var(--borg-rojo); }
.ver-escala {
  display: inline-flex; align-items: center; gap: 0.45rem; min-height: 40px; margin-right: auto; padding: 0 0.85rem;
  border: 1px solid var(--p-content-border-color); border-radius: 999px; background: transparent; color: var(--p-text-color);
  font: inherit; font-size: 0.85rem; font-weight: 600; cursor: pointer;
}
.puntos { display: inline-flex; gap: 3px; }
.puntos i, .leyenda i { display: inline-block; width: 0.6rem; height: 0.6rem; border-radius: 50%; }
i.borg-verde { background: var(--borg-verde); }
i.borg-amarillo { background: var(--borg-amarillo); }
i.borg-rojo { background: var(--borg-rojo); }
.separado { margin-left: 0.5rem; }
.escala { list-style: none; margin: 0; padding: 0.4rem; display: grid; gap: 0.25rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.escala li { display: grid; grid-template-columns: 2rem minmax(0, 1fr); align-items: center; gap: 0.5rem; padding: 0.3rem 0.5rem; border-radius: 6px; font-size: 0.85rem; }
.escala li strong { font-size: 1.1rem; text-align: center; color: white; border-radius: 6px; }
.escala li.borg-verde strong { background: var(--borg-verde); }
.escala li.borg-amarillo strong { background: var(--borg-amarillo); color: #2a2000; }
.escala li.borg-rojo strong { background: var(--borg-rojo); }
.escala li span { color: var(--p-text-muted-color); }
.escala li b { color: var(--p-text-color); margin-right: 0.25rem; }
.escala .leyenda { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; padding-top: 0.4rem; border-top: 1px solid var(--p-content-border-color); border-radius: 0; }
.escala .leyenda span { display: inline-flex; align-items: center; gap: 0.35rem; color: var(--p-text-color); font-weight: 600; font-size: 0.8rem; }
.tabla { width: 100%; border-collapse: separate; border-spacing: 0.35rem 0.3rem; margin: 0 -0.35rem; }
.tabla th { font-size: 0.8rem; font-weight: 700; color: var(--p-text-muted-color); text-align: right; white-space: nowrap; }
.tabla thead th small { display: block; font-size: 0.7rem; }
.tabla .num { width: 2.5rem; text-align: center; font-size: 1rem; }
.tabla td { padding: 0; vertical-align: top; }
.tabla tbody th, .ritmo { vertical-align: top; line-height: 48px; }
.tabla td:last-child { padding-top: 6px; }
.tabla td:last-child { width: 2.5rem; }
.ritmo { text-align: right; font-variant-numeric: tabular-nums; color: var(--p-text-muted-color); white-space: nowrap; padding-right: 0.3rem; }
.acciones-tabla { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }

.umbral { display: grid; gap: 0.5rem; padding-top: 0.75rem; margin-top: 0.25rem; border-top: 1px solid var(--p-content-border-color); }
.umbral h3 { margin: 0; }
.cortes { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.cortes th, .cortes td { padding: 0.55rem 0.5rem; text-align: right; border-bottom: 1px solid var(--p-content-border-color); }
.cortes thead th { font-size: 0.78rem; color: var(--p-text-muted-color); }
.cortes th:first-child { text-align: left; }
.cortes tbody tr { cursor: pointer; }
.cortes tbody tr:hover { background: var(--p-content-hover-background); }
.cortes tbody tr.elegido { background: color-mix(in srgb, var(--p-primary-color) 14%, transparent); font-weight: 700; }
.cortes tbody tr.elegido th::before { content: '● '; color: var(--p-primary-color); }
.umbral-campos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
.umbral-campos :deep(.campo-ritmo) { width: 100%; min-height: 48px; font-size: 1.15rem; font-weight: 600; text-align: right; }
.manual { color: var(--p-orange-600, #b46a00); }
.enlace { border: 0; padding: 0; background: none; color: var(--p-primary-color); font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

@media (max-width: 560px) {
  .protocolo { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .col-ritmo { display: none; }
  .celda { font-size: 1.05rem; padding: 0.4rem; }
}
</style>
