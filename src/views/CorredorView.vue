<script setup>
// Perfil de un corredor:
//   - Datos (nombre, WhatsApp, nivel) y descripción de la coach
//   - Estadísticas: cumplimiento, racha, entrenamientos hechos, kilómetros, eventos
//   - Cumplimiento por semana (últimas 8) y lista de rutinas para marcar ✓ / ✗
//   - Kilómetros registrados y eventos en los que participó
import EnlaceVolver from '../components/EnlaceVolver.vue';
import EditorEtiquetas from '../components/EditorEtiquetas.vue';
import OrganizacionesAtleta from '../components/OrganizacionesAtleta.vue';
import { etiquetasEnUso, tieneEtiqueta, ETIQUETA_AXOM } from '../utils/etiquetas.js';
import { ref, computed, nextTick, onMounted, watch } from 'vue';
import Button from 'primevue/button';
import Avatar from 'primevue/avatar';
import Tag from 'primevue/tag';
import SelectButton from 'primevue/selectbutton';
import Textarea from 'primevue/textarea';
import InputNumber from 'primevue/inputnumber';
import InputText from 'primevue/inputtext';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import Skeleton from 'primevue/skeleton';
import { useRoute, useRouter } from 'vue-router';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import { confirmar } from '../utils/confirmar.js';
import { api } from '../services/api.js';
import { fechaEvento, fechaHora } from '../utils/fechas.js';
import {
  NIVELES,
  nivelDe,
  actividadDe,
  totales,
  segundosATexto,
  fechaCorta,
  hoy,
  inicioSemana,
  sumarDias,
} from '../components/rutinas/catalogos.js';

const props = defineProps({
  id: { type: String, required: true },
});

const confirm = useConfirm();
const router = useRouter();
const route = useRoute();
const volverASeguimiento = computed(() => typeof route.query.seguimiento === 'string');
const rutaVolver = computed(() => volverASeguimiento.value
  ? { name: 'corredores' }
  : { name: 'corredores' });
const toast = useToast();

const corredor = ref(null);
const error = ref('');

// ---- Edición ----
const notas = ref('');
const guardandoNotas = ref(false);
const dialogoDatos = ref(false);
const datos = ref({ nombre: '', whatsapp: '' });
const guardandoDatos = ref(false);
const errorDatos = ref('');
const kmNuevo = ref(null);
const guardandoKm = ref(false);
const seccionEntrenamientos = ref();
const guardandoRutina = ref(false);
const mostrarComentario = ref(false);
const rutinaComentario = ref(null);
const comentario = ref('');

const OPCIONES_NIVEL = [...NIVELES.map((n) => ({ valor: n.valor, etiqueta: n.etiqueta }))];

const iniciales = computed(() =>
  (corredor.value?.nombre ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')
);
const telefono = (w) => (w ? `${w.slice(0, 2)} ${w.slice(2, 6)} ${w.slice(6)}` : '');
const nivel = computed(() => nivelDe(corredor.value?.nivel));
// Fecha de alta en hora de Ciudad de México (en UTC podría salir un día después)
const desde = computed(() =>
  corredor.value
    ? new Date(corredor.value.creado_en)
        .toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', year: 'numeric' })
        .replace('.', '')
    : ''
);
const est = computed(() => corredor.value?.estadisticas ?? {});
const notasCambiaron = computed(() => (notas.value ?? '') !== (corredor.value?.notas ?? ''));

// Cumplimiento de cada una de las últimas 8 semanas (para la gráfica)
const semanas = computed(() => {
  const lunesActual = inicioSemana(hoy());
  return Array.from({ length: 8 }, (_, i) => {
    const lunes = sumarDias(lunesActual, -7 * (7 - i));
    const domingo = sumarDias(lunes, 6);
    const rutinas = (corredor.value?.historial ?? []).filter((r) => r.fecha >= lunes && r.fecha <= domingo);
    const hechas = rutinas.filter((r) => r.estado === 'realizado').length;
    return {
      lunes,
      etiqueta: fechaCorta(lunes).replace(/ \d{4}$/, ''),
      total: rutinas.length,
      hechas,
      porcentaje: rutinas.length ? Math.round((hechas / rutinas.length) * 100) : null,
    };
  });
});

// Texto que resume cómo va (cambia según su cumplimiento)
const diagnostico = computed(() => {
  const c = est.value.cumplimiento_30d;
  if (!corredor.value?.nivel) return { icono: 'pi pi-info-circle', texto: 'Asígnale un nivel para ver qué rutinas le tocan.' };
  if (c === null) return { icono: 'pi pi-calendar', texto: 'Aún no hay rutinas de su nivel en los últimos 30 días.' };
  if (c >= 80) return { icono: 'pi pi-star-fill', texto: '¡Va muy bien! Cumple casi todos sus entrenamientos.' };
  if (est.value.pendientes_30d) return { icono: 'pi pi-calendar-clock', texto: 'Hay rutinas sin registrar. Revisa las marcas para completar el seguimiento.' };
  if (c >= 50) return { icono: 'pi pi-arrow-up-right', texto: 'Va avanzando; hay días que se le pasan.' };
  return { icono: 'pi pi-exclamation-circle', texto: 'Le está costando seguir el plan: vale la pena escribirle.' };
});

const linkWhatsapp = computed(() =>
  corredor.value?.whatsapp
    ? `https://wa.me/52${corredor.value.whatsapp}?text=${encodeURIComponent(`¡Hola ${corredor.value.nombre.split(' ')[0]}! 🏃`)}`
    : null
);

function avisarError(e, resumen) {
  if (e.status !== 401) toast.add({ severity: 'error', summary: resumen, detail: e.message, life: 5000 });
}

async function cargar() {
  error.value = '';
  try {
    const datosActualizados = await api.obtenerCorredor(props.id);
    if (!notasCambiaron.value) notas.value = datosActualizados.notas ?? '';
    corredor.value = datosActualizados;
  } catch (e) {
    if (e.status !== 401) error.value = e.status === 404 ? 'Este corredor no existe.' : e.message;
  }
}

// Lo que muestran los botones de nivel. Va aparte de corredor.nivel para poder
// regresarlo si la coach cancela la confirmación (SelectButton marca el botón al tocarlo).
const nivelElegido = ref(null);
watch(() => corredor.value?.nivel, (n) => { nivelElegido.value = n ?? null; }, { immediate: true });

async function cambiarNivel(valor) {
  if (!valor || valor === corredor.value.nivel) return;
  const ok = await confirmar(confirm, {
    titulo: 'Cambiar nivel',
    mensaje: `¿Cambiar a ${corredor.value.nombre} al nivel ${nivelDe(valor).etiqueta}? Sus rutinas serán las de ese nivel.`,
    boton: 'Cambiar',
    peligro: false,
  });
  if (!ok) {
    nivelElegido.value = corredor.value.nivel;
    return;
  }
  try {
    await api.editarCorredor(props.id, { nivel: valor });
    toast.add({ severity: 'success', summary: `Nivel: ${nivelDe(valor).etiqueta}`, life: 2500 });
    await cargar(); // su historial cambia al de su nuevo nivel
  } catch (e) {
    nivelElegido.value = corredor.value.nivel;
    avisarError(e, 'No se pudo cambiar el nivel');
  }
}

// Etiquetas (p. ej. AXOM: aparece en Evaluaciones ATP 360)
const guardandoEtiquetas = ref(false);
async function cambiarEtiquetas(etiquetas) {
  guardandoEtiquetas.value = true;
  try {
    const r = await api.editarCorredor(props.id, { etiquetas });
    corredor.value.etiquetas = r.etiquetas;
  } catch (e) {
    avisarError(e, 'No se pudieron guardar las etiquetas');
  } finally {
    guardandoEtiquetas.value = false;
  }
}

async function guardarNotas() {
  guardandoNotas.value = true;
  try {
    const r = await api.editarCorredor(props.id, { notas: notas.value });
    corredor.value.notas = r.notas;
    toast.add({ severity: 'success', summary: 'Descripción guardada', life: 2000 });
  } catch (e) {
    avisarError(e, 'No se pudo guardar');
  } finally {
    guardandoNotas.value = false;
  }
}

function abrirDatos() {
  datos.value = { nombre: corredor.value.nombre, whatsapp: corredor.value.whatsapp ?? '' };
  errorDatos.value = '';
  dialogoDatos.value = true;
}

async function guardarDatos() {
  guardandoDatos.value = true;
  errorDatos.value = '';
  try {
    const r = await api.editarCorredor(props.id, datos.value);
    Object.assign(corredor.value, { nombre: r.nombre, whatsapp: r.whatsapp });
    dialogoDatos.value = false;
  } catch (e) {
    if (e.status !== 401) errorDatos.value = e.message;
  } finally {
    guardandoDatos.value = false;
  }
}

async function guardarEntrenamiento(rutina, estado, texto) {
  if (guardandoRutina.value) return;
  guardandoRutina.value = true;
  try {
    await api.marcarEntrenamiento(props.id, rutina.rutina_id, estado, texto);
    mostrarComentario.value = false;
    await cargar();
  } catch (e) {
    avisarError(e, 'No se pudo guardar el entrenamiento');
  } finally {
    guardandoRutina.value = false;
  }
}

function marcar(rutina, estado) {
  const nuevo = rutina.estado === estado ? null : estado;
  if (nuevo === null && rutina.comentario) {
    confirm.require({
      header: 'Quitar el registro',
      message: 'Al quitar la marca también se borrará el comentario de este entrenamiento.',
      rejectProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      acceptProps: { label: 'Quitar marca', severity: 'danger' },
      accept: () => guardarEntrenamiento(rutina, null),
    });
    return;
  }
  guardarEntrenamiento(rutina, nuevo);
}

function abrirComentario(rutina) {
  rutinaComentario.value = rutina;
  comentario.value = rutina.comentario ?? '';
  mostrarComentario.value = true;
}

async function registrarKm() {
  if (!kmNuevo.value || guardandoKm.value) return;
  guardandoKm.value = true;
  try {
    await api.registrarKm(props.id, kmNuevo.value);
    kmNuevo.value = null;
    await cargar();
  } catch (e) {
    avisarError(e, 'No se pudo registrar');
  } finally {
    guardandoKm.value = false;
  }
}

function borrarKm(registro) {
  confirm.require({
    header: 'Borrar registro',
    message: `¿Borrar ${registro.km} km del ${fechaHora(registro.registrado_en)}?`,
    icon: 'pi pi-exclamation-triangle',
    rejectProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
    acceptProps: { label: 'Borrar', severity: 'danger' },
    accept: async () => {
      try {
        await api.borrarKm(props.id, registro.id);
        await cargar();
      } catch (e) {
        avisarError(e, 'No se pudo borrar');
      }
    },
  });
}

function resumen(r) {
  const t = totales(r.bloques);
  return [t.km ? `${t.km} km` : '', t.seg ? segundosATexto(t.seg) : ''].filter(Boolean).join(' · ');
}

// ---- Estado del corredor ----
const dialogoBaja = ref(false);
const motivoBaja = ref('');
const procesando = ref(false);

const fechaBaja = computed(() =>
  corredor.value?.baja_en
    ? new Date(corredor.value.baja_en).toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'long', year: 'numeric' })
    : ''
);

function abrirBaja() {
  motivoBaja.value = '';
  dialogoBaja.value = true;
}

async function darDeBaja() {
  if (procesando.value) return;
  procesando.value = true;
  try {
    const actualizado = await api.editarCorredor(props.id, { activo: false, baja_motivo: motivoBaja.value });
    Object.assign(corredor.value, actualizado);
    dialogoBaja.value = false;
    toast.add({ severity: 'info', summary: `${corredor.value.nombre} quedó de baja`, detail: 'Se conserva todo su historial.', life: 3500 });
  } catch (e) {
    avisarError(e, 'No se pudo dar de baja');
  } finally {
    procesando.value = false;
  }
}

async function reactivar() {
  if (procesando.value) return;
  procesando.value = true;
  try {
    const actualizado = await api.editarCorredor(props.id, { activo: true });
    Object.assign(corredor.value, actualizado);
    toast.add({ severity: 'success', summary: `${corredor.value.nombre} está activo de nuevo`, life: 3000 });
  } catch (e) {
    avisarError(e, 'No se pudo reactivar');
  } finally {
    procesando.value = false;
  }
}

function eliminar() {
  const c = corredor.value;
  confirm.require({
    header: 'Eliminar corredor',
    message: `¿Eliminar a ${c.nombre} para siempre? La eliminación es definitiva e incluye sus inscripciones a eventos, kilómetros y entrenamientos.`,
    icon: 'pi pi-exclamation-triangle',
    rejectProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
    acceptProps: { label: 'Eliminar definitivamente', severity: 'danger' },
    accept: async () => {
      if (procesando.value) return;
      procesando.value = true;
      try {
        await api.eliminarCorredor(props.id);
        toast.add({ severity: 'success', summary: `${c.nombre} fue eliminado`, life: 3000 });
        await router.push(rutaVolver.value);
      } catch (e) {
        avisarError(e, 'No se pudo eliminar');
      } finally {
        procesando.value = false;
      }
    },
  });
}

onMounted(async () => {
  await cargar();
  if (route.query.seccion === 'entrenamientos') {
    await nextTick();
    seccionEntrenamientos.value?.focus({ preventScroll: true });
    seccionEntrenamientos.value?.scrollIntoView({ block: 'start' });
  }
});
</script>

<template>
  <Message v-if="error" severity="error">{{ error }}</Message>

  <section v-else class="perfil">
    <EnlaceVolver :to="rutaVolver">Regresar a Atletas AXOM</EnlaceVolver>

    <template v-if="!corredor">
      <Skeleton height="9rem" border-radius="18px" />
      <Skeleton height="6rem" border-radius="14px" />
    </template>

    <template v-else>
      <!-- ============ Encabezado ============ -->
      <header class="cabecera">
        <Avatar :label="iniciales" shape="circle" size="xlarge" class="avatar" />
        <div class="identidad">
          <h1>{{ corredor.nombre }}</h1>
          <p class="contacto">
            <a v-if="linkWhatsapp" :href="linkWhatsapp" target="_blank" rel="noopener" class="whatsapp">
              <i class="pi pi-whatsapp" /> {{ telefono(corredor.whatsapp) }}
            </a>
            <span v-else class="tenue"><i class="pi pi-whatsapp" /> Sin WhatsApp</span>
            <span class="tenue"><i class="pi pi-clock" /> En actiVida desde {{ desde }}</span>
          </p>
          <div class="nivel">
            <span class="etiqueta">Nivel</span>
            <SelectButton
              v-model="nivelElegido"
              :options="OPCIONES_NIVEL"
              option-label="etiqueta"
              option-value="valor"
              :allow-empty="false"
              aria-label="Nivel del corredor"
              size="small"
              @update:model-value="cambiarNivel"
            />
          </div>
          <div class="nivel etiquetas">
            <span class="etiqueta">Etiquetas</span>
            <EditorEtiquetas
              :etiquetas="corredor.etiquetas ?? []"
              :sugerencias="etiquetasEnUso([corredor])"
              :ocupado="guardandoEtiquetas"
              @cambiar="cambiarEtiquetas"
            />
          </div>
          <div v-if="tieneEtiqueta(corredor, ETIQUETA_AXOM)" class="nivel">
            <span class="etiqueta">Organización AXOM</span>
            <OrganizacionesAtleta :key="corredor.id" :corredor-id="Number(corredor.id)" :nombre="corredor.nombre" />
          </div>
        </div>
        <div class="acciones-cabecera">
          <Button label="Editar datos" icon="pi pi-pencil" severity="secondary" outlined size="small" class="editar" @click="abrirDatos" />
        </div>
      </header>

      <section class="estado-perfil" aria-labelledby="titulo-estado-corredor">
        <div class="estado-datos">
          <h2 id="titulo-estado-corredor">Estado del corredor</h2>
          <Tag
            :value="corredor.activo ? 'Activo' : 'Baja temporal'"
            :severity="corredor.activo ? 'success' : 'warn'"
            :icon="corredor.activo ? 'pi pi-check-circle' : 'pi pi-pause-circle'"
            rounded
          />
          <p v-if="!corredor.activo && (fechaBaja || corredor.baja_motivo)">
            <template v-if="fechaBaja">Desde el {{ fechaBaja }}</template>
            <template v-if="fechaBaja && corredor.baja_motivo"> · </template>
            <template v-if="corredor.baja_motivo">{{ corredor.baja_motivo }}</template>
          </p>
        </div>
        <div class="estado-acciones">
          <Button v-if="corredor.activo" label="Dar de baja temporalmente" icon="pi pi-pause-circle" severity="secondary" size="small" outlined :disabled="procesando" @click="abrirBaja" />
          <Button v-else label="Reactivar corredor" icon="pi pi-play-circle" severity="success" size="small" outlined :loading="procesando" @click="reactivar" />
          <Button label="Eliminar corredor" icon="pi pi-trash" severity="danger" size="small" text :disabled="procesando" @click="eliminar" />
        </div>
      </section>

      <!-- ============ Estadísticas ============ -->
      <div class="estadisticas">
        <div class="cifra destacada">
          <span class="cifra-etiqueta">Cumplimiento · 30 días</span>
          <span class="cifra-valor">{{ est.cumplimiento_30d ?? '—' }}<small v-if="est.cumplimiento_30d !== null">%</small></span>
          <span class="cifra-detalle">{{ est.realizadas_30d }} de {{ est.rutinas_30d }} rutinas<template v-if="est.pendientes_30d"> · {{ est.pendientes_30d }} sin registrar</template></span>
        </div>
        <div class="cifra">
          <span class="cifra-etiqueta"><i class="pi pi-bolt" /> Racha</span>
          <span class="cifra-valor">{{ est.racha }}</span>
          <span class="cifra-detalle">{{ est.racha === 1 ? 'rutina seguida' : 'rutinas seguidas' }}</span>
        </div>
        <div class="cifra">
          <span class="cifra-etiqueta"><i class="pi pi-check-circle" /> Realizados</span>
          <span class="cifra-valor">{{ est.realizadas_total }}</span>
          <span class="cifra-detalle">últimas 8 semanas</span>
        </div>
        <div class="cifra">
          <span class="cifra-etiqueta"><i class="pi pi-map" /> Kilómetros</span>
          <span class="cifra-valor">{{ est.km_30d }}</span>
          <span class="cifra-detalle">en 30 días · {{ est.km_totales }} en total</span>
        </div>
        <div class="cifra">
          <span class="cifra-etiqueta"><i class="pi pi-flag" /> Eventos</span>
          <span class="cifra-valor">{{ est.eventos }}</span>
          <span class="cifra-detalle">en los que participó</span>
        </div>
      </div>

      <p class="diagnostico"><i :class="diagnostico.icono" /> {{ diagnostico.texto }}</p>

      <div class="columnas">
        <!-- ============ Columna izquierda: entrenamiento ============ -->
        <div class="col">
          <section class="bloque">
            <header class="bloque-titulo">
              <h2><i class="pi pi-chart-bar" /> Cumplimiento por semana</h2>
            </header>
            <p v-if="!corredor.nivel" class="tenue">Sin nivel asignado.</p>
            <ul v-else class="semanas">
              <li
                v-for="s in semanas"
                :key="s.lunes"
                class="semana"
                tabindex="0"
                :aria-label="s.total ? `Semana del ${s.etiqueta}: ${s.hechas} de ${s.total} (${s.porcentaje}%)` : `Semana del ${s.etiqueta}: sin rutinas`"
                :title="s.total ? `${s.hechas} de ${s.total} rutinas` : 'Sin rutinas'"
              >
                <span class="semana-valor">{{ s.porcentaje === null ? '' : s.porcentaje + '%' }}</span>
                <span class="semana-pista">
                  <span v-if="s.porcentaje !== null" class="semana-barra" :style="{ height: Math.max(s.porcentaje, 3) + '%' }" />
                  <span v-else class="semana-vacia" />
                </span>
                <span class="semana-eje">{{ s.etiqueta }}</span>
              </li>
            </ul>
          </section>

          <section ref="seccionEntrenamientos" class="bloque bloque-entrenamientos" tabindex="-1" aria-labelledby="titulo-entrenamientos">
            <header class="bloque-titulo">
              <h2 id="titulo-entrenamientos"><i class="pi pi-calendar" /> Entrenamientos</h2>
              <Tag v-if="nivel" severity="secondary" rounded class="tag-nivel">
                <span class="punto" :style="{ background: nivel.color }" aria-hidden="true" />{{ nivel.etiqueta }}
              </Tag>
            </header>
            <p class="ayuda">Marca el resultado de cada rutina y agrega un comentario cuando haga falta.</p>

            <p v-if="!corredor.historial.length" class="tenue">No hay rutinas de su nivel en las últimas 8 semanas.</p>
            <ul v-else class="rutinas">
              <li v-for="r in corredor.historial" :key="r.rutina_id" class="rutina" :class="r.estado">
                <div class="rutina-texto">
                  <span class="rutina-fecha">{{ fechaCorta(r.fecha) }}</span>
                  <span class="rutina-titulo">
                    <i :class="actividadDe(r.actividad).icono" /> {{ r.titulo }}
                  </span>
                  <small v-if="resumen(r)">{{ resumen(r) }}</small>
                  <p v-if="r.comentario" class="comentario-rutina">{{ r.comentario }}</p>
                </div>
                <div class="rutina-acciones">
                  <Button
                    icon="pi pi-check"
                    :severity="r.estado === 'realizado' ? 'success' : 'secondary'"
                    :outlined="r.estado !== 'realizado'"
                    rounded
                    size="small"
                    aria-label="Lo realizó"
                    :aria-pressed="r.estado === 'realizado'"
                    :disabled="guardandoRutina"
                    title="Lo realizó"
                    @click="marcar(r, 'realizado')"
                  />
                  <Button
                    icon="pi pi-times"
                    :severity="r.estado === 'no_realizado' ? 'danger' : 'secondary'"
                    :outlined="r.estado !== 'no_realizado'"
                    rounded
                    size="small"
                    aria-label="No lo realizó"
                    :aria-pressed="r.estado === 'no_realizado'"
                    :disabled="guardandoRutina"
                    title="No lo realizó"
                    @click="marcar(r, 'no_realizado')"
                  />
                  <Button
                    v-if="r.estado"
                    icon="pi pi-comment"
                    severity="secondary"
                    outlined
                    rounded
                    size="small"
                    :disabled="guardandoRutina"
                    :aria-label="r.comentario ? 'Editar comentario' : 'Agregar comentario'"
                    :title="r.comentario ? 'Editar comentario' : 'Agregar comentario'"
                    @click="abrirComentario(r)"
                  />
                </div>
              </li>
            </ul>
          </section>
        </div>

        <!-- ============ Columna derecha ============ -->
        <div class="col">
          <section class="bloque">
            <header class="bloque-titulo">
              <h2><i class="pi pi-file-edit" /> Descripción</h2>
            </header>
            <Textarea
              v-model="notas"
              rows="4"
              auto-resize
              maxlength="3000"
              placeholder="Objetivos, lesiones, ritmo, observaciones de la coach…"
              aria-label="Descripción del corredor"
              fluid
            />
            <div v-if="notasCambiaron" class="guardar-notas">
              <Button label="Descartar" severity="secondary" text size="small" @click="notas = corredor.notas ?? ''" />
              <Button label="Guardar" icon="pi pi-save" size="small" :loading="guardandoNotas" @click="guardarNotas" />
            </div>
          </section>

          <section class="bloque">
            <header class="bloque-titulo">
              <h2><i class="pi pi-map" /> Kilómetros</h2>
              <span class="tenue">{{ est.km_totales }} km en total</span>
            </header>
            <form class="registrar-km" @submit.prevent="registrarKm">
              <InputNumber
                v-model="kmNuevo"
                :min="0.1"
                :max="300"
                :max-fraction-digits="2"
                suffix=" km"
                placeholder="Km de una salida"
                aria-label="Kilómetros"
                size="small"
                fluid
              />
              <Button type="submit" label="Registrar" icon="pi pi-plus" size="small" :loading="guardandoKm" :disabled="!kmNuevo" />
            </form>
            <ul v-if="corredor.kilometros.length" class="kms">
              <li v-for="k in corredor.kilometros.slice(0, 8)" :key="k.id">
                <strong>{{ k.km }} km</strong>
                <span class="tenue">{{ fechaHora(k.registrado_en) }}</span>
                <Button icon="pi pi-trash" severity="danger" text rounded size="small" aria-label="Borrar registro" @click="borrarKm(k)" />
              </li>
            </ul>
            <p v-else class="tenue">Aún no hay kilómetros registrados.</p>
          </section>

          <section class="bloque">
            <header class="bloque-titulo">
              <h2><i class="pi pi-flag" /> Eventos</h2>
            </header>
            <ul v-if="corredor.eventos.length" class="eventos">
              <li v-for="ev in corredor.eventos" :key="ev.slug">
                <strong>{{ ev.nombre }}</strong>
                <span class="tenue">{{ fechaEvento(ev.fecha) }}<template v-if="ev.lugar"> · {{ ev.lugar }}</template></span>
                <span class="etiquetas">
                  <Tag v-if="ev.rol === 'staff'" value="Staff" severity="info" rounded />
                  <Tag v-else-if="ev.equipo" :value="`Equipo ${ev.equipo}`" severity="secondary" rounded />
                  <Tag v-else value="Sin equipo" severity="secondary" rounded />
                  <Tag v-if="ev.representante" value="Representante" icon="pi pi-star-fill" severity="warn" rounded />
                </span>
              </li>
            </ul>
            <p v-else class="tenue">Todavía no se ha inscrito a ningún evento.</p>
          </section>
        </div>
      </div>

      <!-- Editar nombre y WhatsApp -->
      <Dialog v-model:visible="mostrarComentario" modal header="Comentario del entrenamiento" :style="{ width: '28rem', maxWidth: 'calc(100vw - 2rem)' }" :closable="!guardandoRutina" :close-on-escape="!guardandoRutina">
        <label for="comentario-entrenamiento">{{ rutinaComentario?.titulo }}</label>
        <Textarea id="comentario-entrenamiento" v-model="comentario" rows="4" maxlength="500" fluid />
        <template #footer>
          <Button label="Cancelar" severity="secondary" text :disabled="guardandoRutina" @click="mostrarComentario = false" />
          <Button label="Guardar" icon="pi pi-check" :loading="guardandoRutina" @click="guardarEntrenamiento(rutinaComentario, rutinaComentario.estado, comentario)" />
        </template>
      </Dialog>

      <Dialog v-model:visible="dialogoDatos" modal header="Editar datos" :style="{ width: '26rem' }" :breakpoints="{ '575px': '95vw' }">
        <form class="formulario" @submit.prevent="guardarDatos">
          <label for="c-nombre" class="etiqueta">Nombre completo</label>
          <InputText id="c-nombre" v-model="datos.nombre" maxlength="120" fluid />
          <label for="c-whatsapp" class="etiqueta">WhatsApp</label>
          <InputText id="c-whatsapp" v-model="datos.whatsapp" type="tel" inputmode="tel" placeholder="10 dígitos" fluid />
          <Message v-if="errorDatos" severity="error" size="small">{{ errorDatos }}</Message>
        </form>
        <template #footer>
          <Button label="Cancelar" severity="secondary" text @click="dialogoDatos = false" />
          <Button label="Guardar" icon="pi pi-check" :loading="guardandoDatos" :disabled="!datos.nombre.trim()" @click="guardarDatos" />
        </template>
      </Dialog>

      <!-- Dar de baja temporalmente -->
      <Dialog v-model:visible="dialogoBaja" modal header="Dar de baja temporalmente" :style="{ width: '28rem' }" :breakpoints="{ '575px': '95vw' }" :closable="!procesando" :close-on-escape="!procesando">
        <div class="formulario">
          <p class="nota-baja">
            El perfil de <strong>{{ corredor.nombre }}</strong> pasará a <strong>De baja</strong> en el directorio.
            Puedes reactivarlo cuando quieras y su historial se conserva.
          </p>
          <label for="motivo" class="etiqueta">Motivo (opcional)</label>
          <Textarea id="motivo" v-model="motivoBaja" rows="2" maxlength="300" auto-resize placeholder="Ej. Lesión de rodilla, regresa en enero" fluid />
        </div>
        <template #footer>
          <Button label="Cancelar" severity="secondary" text :disabled="procesando" @click="dialogoBaja = false" />
          <Button label="Dar de baja" icon="pi pi-pause-circle" severity="warn" :loading="procesando" @click="darDeBaja" />
        </template>
      </Dialog>
    </template>
  </section>
</template>

<style scoped>
.perfil {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.tenue {
  color: var(--p-text-muted-color);
}

/* Encabezado: negro AXOM (el del logo sobre negro), sin degradado */
.cabecera {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1.25rem;
  padding: 1.5rem;
  border-radius: var(--radio);
  background: #0b0b0c;
  color: white;
}
.avatar {
  width: 4.5rem;
  height: 4.5rem;
  background: #d9ad45;
  color: #0b0b0c;
  font-family: var(--fuente-titulo);
  font-size: 1.6rem;
  font-weight: 700;
}
.identidad {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.4rem;
  min-width: 0;
}
.identidad h1 {
  margin: 0;
  font-size: 2.2rem;
}
.contacto {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.25rem;
  margin: 0;
  font-size: 0.9rem;
}
.contacto .tenue {
  color: rgb(255 255 255 / 0.75);
}
.whatsapp {
  color: #f0cf6b;
  font-weight: 600;
  text-decoration: none;
}
.whatsapp:hover {
  text-decoration: underline;
}
.nivel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  margin-top: 0.3rem;
}
/* Los botones de nivel bajan de línea si no caben (en celular) */
.nivel :deep(.p-selectbutton) {
  display: flex;
  flex-wrap: wrap;
  max-width: 100%;
}
.nivel .etiqueta {
  font-size: 0.8rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: rgb(255 255 255 / 0.75);
}
/* Botón «+» de etiquetas legible sobre el azul */
.etiquetas :deep(.p-button-outlined) {
  color: white;
  border-color: rgb(255 255 255 / 0.6);
}
.acciones-cabecera {
  display: flex;
  gap: 0.4rem;
  align-self: flex-start;
}
.estado-perfil {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem 1rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 14px;
  background: var(--p-content-background);
}
.estado-datos,
.estado-acciones {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.75rem;
}
.estado-datos { min-width: 0; }
.estado-datos h2 {
  margin: 0;
  color: var(--p-primary-color);
  font-size: 0.95rem;
}
.estado-datos p {
  flex-basis: 100%;
  margin: 0;
  color: var(--p-text-muted-color);
  font-size: 0.85rem;
  overflow-wrap: anywhere;
}
.nota-baja {
  margin: 0 0 0.5rem;
}
.editar {
  align-self: flex-start;
  background: white !important;
}

/* Estadísticas */
.estadisticas {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.75rem;
}
.cifra {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 14px;
  background: var(--p-content-background);
}
.cifra.destacada {
  border-color: var(--borde-suave);
  background: var(--fondo-suave);
}
.cifra-etiqueta {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
}
.cifra-valor {
  font-size: 1.9rem;
  font-weight: 700;
  line-height: 1.1;
}
.cifra-valor small {
  font-size: 1rem;
}
.cifra-detalle {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}
.diagnostico {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  padding: 0.75rem 1rem;
  border-left: 4px solid var(--p-primary-400);
  border-radius: 10px;
  background: var(--p-content-background);
}
.diagnostico .pi {
  color: var(--p-primary-color);
}

/* Columnas */
.columnas {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}
.col {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}
.bloque {
  padding: 1.25rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 16px;
  background: var(--p-content-background);
}
.bloque-titulo {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.9rem;
}
.bloque-titulo h2 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  font-size: 1.05rem;
  color: var(--p-primary-color);
}
.bloque-titulo h2 .pi {
  color: var(--axom-oro);
}
.ayuda {
  margin: -0.4rem 0 0.9rem;
  font-size: 0.85rem;
  color: var(--p-text-muted-color);
}
.punto {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.tag-nivel {
  gap: 0.35rem;
}

/* Gráfica de semanas: una serie, un color, el % escrito arriba de cada barra */
.semanas {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.semana {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.3rem;
  outline: none;
}
.semana:focus-visible {
  box-shadow: 0 0 0 2px var(--borde-suave);
  border-radius: 6px;
}
.semana-valor {
  height: 1rem;
  font-size: 0.75rem;
  font-weight: 600;
}
.semana-pista {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: 100%;
  height: 110px;
  border-bottom: 1px solid var(--p-surface-300);
}
.semana-barra {
  width: min(24px, 70%);
  border-radius: 4px 4px 0 0;
  background: var(--p-primary-400);
}
.semana-vacia {
  width: min(24px, 70%);
  height: 3px;
  background: var(--fondo-gris-3);
}
.semana-eje {
  font-size: 0.7rem;
  color: var(--p-text-muted-color);
  white-space: nowrap;
}

/* Lista de rutinas */
.rutinas {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: 460px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}
.rutina {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-left: 4px solid var(--p-surface-300);
  border-radius: 10px;
}
.rutina.realizado {
  border-left-color: var(--p-green-500);
}
.rutina.no_realizado {
  border-left-color: var(--p-red-400);
}
.rutina-texto {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.rutina-fecha {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
}
.rutina-titulo {
  font-weight: 600;
  color: var(--p-text-color);
  text-decoration: none;
}
.rutina-titulo:hover {
  text-decoration: underline;
}
.rutina-titulo .pi {
  font-size: 0.8rem;
  color: var(--p-orange-500);
}
.rutina-texto small {
  color: var(--p-text-muted-color);
}
.bloque-entrenamientos { scroll-margin-top: 1rem; }
.comentario-rutina { margin: 0.25rem 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.rutina-acciones {
  display: flex;
  gap: 0.35rem;
}

/* Descripción, km y eventos */
.guardar-notas {
  display: flex;
  justify-content: flex-end;
  gap: 0.25rem;
  margin-top: 0.5rem;
}
.registrar-km {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}
.kms,
.eventos {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.kms li {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.kms li .tenue {
  flex: 1;
  font-size: 0.85rem;
}
.eventos li {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding-bottom: 0.6rem;
  border-bottom: 1px solid var(--p-content-border-color);
}
.eventos li:last-child {
  border-bottom: 0;
}
.etiquetas {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.formulario {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.formulario .etiqueta {
  font-size: 0.9rem;
  font-weight: 600;
}

@media (max-width: 1000px) {
  .estadisticas {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .columnas {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 560px) {
  .estadisticas {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .cabecera {
    padding: 1.1rem;
    gap: 0.9rem;
  }
  .avatar {
    width: 3.25rem;
    height: 3.25rem;
    font-size: 1.1rem;
  }
  .identidad h1 {
    font-size: 1.3rem;
  }
  .acciones-cabecera {
    width: 100%;
  }
  .acciones-cabecera .editar {
    flex: 1;
  }
  .estado-acciones { width: 100%; }
  .estado-acciones :deep(.p-button) {
    flex-grow: 1;
    min-height: 44px;
  }
}
</style>
