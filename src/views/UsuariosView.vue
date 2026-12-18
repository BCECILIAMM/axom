<script setup>
// Usuarios del Monitor (solo administradoras): crear la cuenta de la coach,
// editar nombre y rol, desactivar cuentas y restablecer contraseñas.
// Los socios (ATP, Tricalido) además llevan su organización.
// Permisos: la administradora elige qué módulos ve cada cuenta (ella ve todo siempre).
// Alta segura: por defecto se INVITA (enlace de un solo uso para ese correo, vence en 48 h);
// la contraseña temporal queda como opción. También se ven y se cierran las sesiones abiertas.
import { ref, computed, onMounted } from 'vue';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Dialog from 'primevue/dialog';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import SelectButton from 'primevue/selectbutton';
import Checkbox from 'primevue/checkbox';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import Message from 'primevue/message';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import { api } from '../services/api.js';
import { useRouter } from 'vue-router';
import { sesion, empezarVerComo, terminarVerComo } from '../services/sesion.js';
import { fechaHora } from '../utils/fechas.js';
import { GRUPOS, MODULOS, MODULOS_SOCIO } from '../modulos.js';
import EnlaceVolver from '../components/EnlaceVolver.vue';

const ROLES = [
  { valor: 'coach', etiqueta: 'Coach' },
  { valor: 'admin', etiqueta: 'Administradora' },
  { valor: 'socio', etiqueta: 'Socio' },
];
const organizaciones = ref([]);
const etiquetaRol = (u) => {
  const rol = ROLES.find((r) => r.valor === u.rol)?.etiqueta ?? u.rol;
  const organizacion = organizaciones.value.find((o) => o.id === u.organizacion_id);
  return organizacion ? `${rol} · ${organizacion.nombre}` : rol;
};

// ---- Permisos ----
// Avisos junto a los módulos que dependen de otro
const AYUDAS = {
  niveles: 'Solo cambia el nivel. El perfil es de Corredores.',
  seguimiento: 'Para abrir el perfil y marcar entrenamientos, dale también Corredores.',
};
const todos = MODULOS.map((m) => m.id);
// Lo que se le puede dar según el rol, agrupado como el menú
const gruposPermisos = computed(() => {
  const posibles = formulario.value.rol === 'socio' ? MODULOS.filter((m) => MODULOS_SOCIO.includes(m.id)) : MODULOS;
  return GRUPOS.map((g) => ({ ...g, modulos: posibles.filter((m) => m.grupo === g.id) })).filter((g) => g.modulos.length);
});
// Al cambiar el rol: el socio se queda solo con lo de AXOM (y, si no tenía nada de eso, empieza con eso).
function alCambiarRol(rol) {
  if (rol !== 'socio') return;
  const f = formulario.value;
  const deSocio = f.permisos.filter((m) => MODULOS_SOCIO.includes(m));
  f.permisos = deSocio.length ? deSocio : [...MODULOS_SOCIO];
}
// En la tabla: "Todo", la lista de módulos o "Nada todavía"
function textoPermisos(u) {
  if (u.rol === 'admin') return 'Todo';
  const lista = u.permisos ?? [];
  if (!lista.length) return '';
  if (u.rol === 'coach' && lista.length === MODULOS.length) return 'Todo (menos Usuarios)';
  return MODULOS.filter((m) => lista.includes(m.id)).map((m) => m.titulo).join(', ');
}

const confirm = useConfirm();
const toast = useToast();

const usuarios = ref(null);
const errorCarga = ref('');

// ---- Diálogo de crear / editar ----
const dialogo = ref(false);
const editando = ref(null); // null = cuenta nueva
const formulario = ref({ nombre: '', correo: '', rol: 'coach', organizacion_id: null, permisos: [], clave: '' });
// Cómo se da acceso a una cuenta nueva
const MODOS_ALTA = [
  { valor: 'invitacion', etiqueta: 'Enlace de invitación' },
  { valor: 'clave', etiqueta: 'Contraseña temporal' },
];
const modoAlta = ref('invitacion');
const invitando = computed(() => !editando.value && modoAlta.value === 'invitacion');

// ---- Invitaciones pendientes y enlace recién creado ----
const invitaciones = ref([]);
const dialogoEnlace = ref(false);
const enlaceNuevo = ref({ correo: '', url: '', expira_en: null });

// ---- Sesiones abiertas de una cuenta ----
const dialogoSesiones = ref(false);
const sesionesDe = ref(null); // la cuenta
const sesiones = ref(null);
const cerrandoSesiones = ref(false);
const guardando = ref(false);
const errorFormulario = ref('');

// ---- Diálogo de contraseña nueva ----
const dialogoClave = ref(false);
const paraQuien = ref(null);
const claveNueva = ref('');
const restableciendo = ref(false);

async function cargar() {
  errorCarga.value = '';
  try {
    [organizaciones.value, usuarios.value, invitaciones.value] = await Promise.all([
      api.admin.axom.organizaciones(),
      api.admin.usuarios(),
      api.admin.invitaciones(),
    ]);
  } catch (e) {
    if (e.status !== 401) errorCarga.value = e.message;
  }
}

// Contraseña temporal al azar: 12 caracteres sin los que se confunden (0/O, 1/l/I).
function generarClave() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const azar = crypto.getRandomValues(new Uint32Array(12));
  return Array.from(azar, (n) => letras[n % letras.length]).join('');
}

async function copiar(texto, que) {
  try {
    await navigator.clipboard.writeText(texto);
    toast.add({ severity: 'success', summary: `${que} copiada`, life: 2000 });
  } catch {
    toast.add({ severity: 'warn', summary: 'No se pudo copiar', life: 3000 });
  }
}

function avisarError(e, resumen) {
  if (e.status !== 401) toast.add({ severity: 'error', summary: resumen, detail: e.message, life: 5000 });
}

function abrirNueva() {
  editando.value = null;
  // Una coach nueva empieza con todo; se le quita lo que no necesite.
  formulario.value = { nombre: '', correo: '', rol: 'coach', organizacion_id: null, permisos: [...todos], clave: generarClave() };
  modoAlta.value = 'invitacion';
  errorFormulario.value = '';
  dialogo.value = true;
}

function abrirEditar(u) {
  editando.value = u;
  formulario.value = {
    nombre: u.nombre,
    correo: u.correo,
    rol: u.rol,
    organizacion_id: u.organizacion_id,
    permisos: [...(u.permisos ?? [])],
    clave: '',
  };
  errorFormulario.value = '';
  dialogo.value = true;
}

const formularioValido = computed(() => {
  const f = formulario.value;
  if (f.rol === 'socio' && !f.organizacion_id) return false;
  if (invitando.value) return f.correo.includes('@'); // el nombre lo puede poner la persona
  if (!f.nombre.trim()) return false;
  if (editando.value) return true;
  return f.correo.includes('@') && f.clave.length >= 10;
});

async function guardar() {
  if (!formularioValido.value || guardando.value) return;
  guardando.value = true;
  errorFormulario.value = '';
  try {
    if (editando.value) {
      await api.admin.editarUsuario(editando.value.id, {
        nombre: formulario.value.nombre,
        rol: formulario.value.rol,
        organizacion_id: formulario.value.organizacion_id,
        permisos: formulario.value.permisos,
      });
      toast.add({ severity: 'success', summary: 'Cuenta actualizada', life: 2500 });
    } else if (invitando.value) {
      const f = formulario.value;
      const { codigo, invitacion } = await api.admin.invitar({
        nombre: f.nombre,
        correo: f.correo,
        rol: f.rol,
        organizacion_id: f.organizacion_id,
        permisos: f.permisos,
      });
      enlaceNuevo.value = {
        correo: invitacion.correo,
        url: `${location.origin}/entrar?invitacion=${codigo}`,
        expira_en: invitacion.expira_en,
      };
      dialogoEnlace.value = true;
    } else {
      await api.admin.crearUsuario(formulario.value);
      toast.add({
        severity: 'success',
        summary: 'Cuenta creada',
        detail: 'Comparte el correo y la contraseña temporal; podrá cambiarla en "Mi cuenta".',
        life: 6000,
      });
    }
    dialogo.value = false;
    cargar();
  } catch (e) {
    if (e.status !== 401) errorFormulario.value = e.message;
  } finally {
    guardando.value = false;
  }
}

function cambiarActivo(u) {
  const activar = !u.activo;
  confirm.require({
    header: activar ? 'Activar cuenta' : 'Desactivar cuenta',
    message: activar
      ? `¿Activar la cuenta de ${u.nombre}? Podrá volver a entrar.`
      : `¿Desactivar la cuenta de ${u.nombre}? Se cerrará su sesión y ya no podrá entrar.`,
    icon: 'pi pi-exclamation-triangle',
    rejectProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
    acceptProps: { label: activar ? 'Activar' : 'Desactivar', severity: activar ? undefined : 'danger' },
    accept: async () => {
      try {
        await api.admin.editarUsuario(u.id, { activo: activar });
        cargar();
      } catch (e) {
        avisarError(e, 'No se pudo cambiar');
      }
    },
  });
}

function abrirClave(u) {
  paraQuien.value = u;
  claveNueva.value = generarClave();
  dialogoClave.value = true;
}

async function restablecer() {
  if (claveNueva.value.length < 10 || restableciendo.value) return;
  restableciendo.value = true;
  try {
    await api.admin.restablecerClave(paraQuien.value.id, claveNueva.value);
    dialogoClave.value = false;
    toast.add({
      severity: 'success',
      summary: 'Contraseña restablecida',
      detail: `Se cerraron las sesiones de ${paraQuien.value.nombre}. Mándale la contraseña nueva.`,
      life: 6000,
    });
  } catch (e) {
    avisarError(e, 'No se pudo restablecer');
  } finally {
    restableciendo.value = false;
  }
}

const soyYo = (u) => u.id === sesion.usuario?.id;

// ---- Invitaciones ----
function cancelarInvitacion(inv) {
  confirm.require({
    header: 'Cancelar invitación',
    message: `¿Cancelar la invitación de ${inv.correo}? El enlace dejará de servir.`,
    icon: 'pi pi-exclamation-triangle',
    rejectProps: { label: 'No', severity: 'secondary', outlined: true },
    acceptProps: { label: 'Cancelar invitación', severity: 'danger' },
    accept: async () => {
      try {
        await api.admin.cancelarInvitacion(inv.id);
        cargar();
      } catch (e) {
        avisarError(e, 'No se pudo cancelar');
      }
    },
  });
}

// ---- Sesiones ----
// "Mozilla/5.0 (iPhone ...) ... Safari" -> "Safari en iPhone"
function dispositivo(ua) {
  if (!ua) return 'Dispositivo desconocido';
  const sistema = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'otro sistema';
  const navegador = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  return `${navegador} en ${sistema}`;
}

async function abrirSesiones(u) {
  sesionesDe.value = u;
  sesiones.value = null;
  dialogoSesiones.value = true;
  try {
    sesiones.value = await api.admin.sesionesDe(u.id);
  } catch (e) {
    dialogoSesiones.value = false;
    avisarError(e, 'No se pudieron cargar sus sesiones');
  }
}

async function cerrarSesiones() {
  const u = sesionesDe.value;
  cerrandoSesiones.value = true;
  try {
    await api.admin.cerrarSesionesDe(u.id);
    dialogoSesiones.value = false;
    toast.add({
      severity: 'success',
      summary: 'Sesiones cerradas',
      detail: soyYo(u) ? 'Se cerraron tus otras sesiones; esta sigue abierta.' : `${u.nombre} tendrá que volver a entrar con su contraseña.`,
      life: 5000,
    });
    cargar();
  } catch (e) {
    avisarError(e, 'No se pudieron cerrar');
  } finally {
    cerrandoSesiones.value = false;
  }
}

// ---- Ver como (ojito) ----
// Abre el Monitor tal como lo ve esa cuenta, sin su contraseña. Lo que se agregue o cambie
// mientras tanto se guarda con la cuenta de la administradora.
const router = useRouter();
const puedeVerComo = (u) => u.activo && u.rol !== 'admin' && !soyYo(u);
async function verComo(u) {
  empezarVerComo(u);
  try {
    sesion.usuario = await api.auth.yo();
    await router.push({ name: 'home' }); // a un socio el portero lo lleva a su módulo
  } catch (e) {
    terminarVerComo();
    avisarError(e, 'No se pudo abrir su vista');
  }
}

onMounted(cargar);
</script>

<template>
  <section class="usuarios">
    <EnlaceVolver :to="{ name: 'home' }">Regresar al inicio</EnlaceVolver>
    <header class="encabezado">
      <div>
        <h1>Usuarios</h1>
        <p>Cuentas que pueden entrar al Monitor.</p>
      </div>
      <Button label="Invitar a alguien" icon="pi pi-user-plus" @click="abrirNueva" />
    </header>

    <Message v-if="errorCarga" severity="error">{{ errorCarga }}</Message>

    <DataTable v-else :value="usuarios ?? []" :loading="!usuarios" data-key="id" striped-rows class="tabla">
      <template #empty>Todavía no hay cuentas.</template>
      <Column field="nombre" header="Nombre">
        <template #body="{ data }">
          <span :class="{ inactivo: !data.activo }">{{ data.nombre }}</span>
          <Tag v-if="soyYo(data)" value="Tú" severity="secondary" rounded class="tu" />
        </template>
      </Column>
      <Column field="correo" header="Correo" />
      <Column header="Rol">
        <template #body="{ data }">
          <Tag :value="etiquetaRol(data)" :severity="data.rol === 'admin' ? 'contrast' : 'secondary'" rounded />
        </template>
      </Column>
      <Column header="Puede ver">
        <template #body="{ data }">
          <span v-if="textoPermisos(data)" class="permisos-texto">{{ textoPermisos(data) }}</span>
          <span v-else class="tenue">Nada todavía</span>
        </template>
      </Column>
      <Column header="Estado">
        <template #body="{ data }">
          <Tag :value="data.activo ? 'Activa' : 'Desactivada'" :severity="data.activo ? 'success' : 'danger'" rounded />
        </template>
      </Column>
      <Column header="Último acceso">
        <template #body="{ data }">
          <span class="tenue">{{ data.ultimo_acceso ? fechaHora(data.ultimo_acceso) : 'Nunca' }}</span>
        </template>
      </Column>
      <Column header="Sesiones">
        <template #body="{ data }">
          <Button
            :label="data.sesiones_abiertas === 1 ? '1 abierta' : `${data.sesiones_abiertas ?? 0} abiertas`"
            icon="pi pi-desktop"
            severity="secondary"
            text
            size="small"
            :disabled="!data.sesiones_abiertas"
            :title="`Ver desde dónde entra ${data.nombre}`"
            @click="abrirSesiones(data)"
          />
        </template>
      </Column>
      <Column header="" class="col-acciones">
        <template #body="{ data }">
          <div class="acciones">
            <Button
              v-if="puedeVerComo(data)"
              icon="pi pi-eye"
              severity="secondary"
              text
              rounded
              size="small"
              :aria-label="`Ver el Monitor como ${data.nombre}`"
              title="Ver como esta cuenta"
              @click="verComo(data)"
            />
            <Button icon="pi pi-pencil" severity="secondary" text rounded size="small" aria-label="Editar" title="Editar" @click="abrirEditar(data)" />
            <Button icon="pi pi-key" severity="secondary" text rounded size="small" aria-label="Restablecer contraseña" title="Restablecer contraseña" @click="abrirClave(data)" />
            <Button
              v-if="!soyYo(data)"
              :icon="data.activo ? 'pi pi-ban' : 'pi pi-check-circle'"
              :severity="data.activo ? 'danger' : 'success'"
              text
              rounded
              size="small"
              :aria-label="data.activo ? 'Desactivar' : 'Activar'"
              :title="data.activo ? 'Desactivar' : 'Activar'"
              @click="cambiarActivo(data)"
            />
          </div>
        </template>
      </Column>
    </DataTable>

    <!-- Invitaciones que todavía no se usan -->
    <section v-if="invitaciones.length" class="pendientes" aria-labelledby="titulo-pendientes">
      <h2 id="titulo-pendientes">Invitaciones pendientes</h2>
      <p class="tenue">Cada enlace sirve una sola vez, solo para ese correo, y vence a las 48 horas.</p>
      <ul>
        <li v-for="inv in invitaciones" :key="inv.id">
          <div>
            <strong>{{ inv.nombre || inv.correo }}</strong>
            <span v-if="inv.nombre" class="tenue"> · {{ inv.correo }}</span>
            <div class="tenue pequeno">{{ etiquetaRol(inv) }} · vence {{ fechaHora(inv.expira_en) }}</div>
          </div>
          <Button icon="pi pi-times" label="Cancelar" severity="danger" text size="small" @click="cancelarInvitacion(inv)" />
        </li>
      </ul>
    </section>

    <!-- Crear / editar cuenta -->
    <Dialog
      v-model:visible="dialogo"
      modal
      :header="editando ? 'Editar cuenta' : 'Invitar a alguien'"
      :style="{ width: '34rem' }"
      :breakpoints="{ '575px': '95vw' }"
    >
      <form class="formulario" @submit.prevent="guardar">
        <template v-if="!editando">
          <span class="etiqueta">Cómo le das acceso</span>
          <SelectButton v-model="modoAlta" :options="MODOS_ALTA" option-label="etiqueta" option-value="valor" :allow-empty="false" aria-label="Cómo le das acceso" />
          <small class="tenue">
            {{ invitando
              ? 'Recomendado: le mandas un enlace que solo sirve una vez y solo para ese correo. Ella elige su contraseña.'
              : 'Tú eliges la contraseña y se la mandas. Úsalo solo si no puede abrir el enlace.' }}
          </small>
        </template>

        <label for="u-nombre" class="etiqueta">Nombre{{ invitando ? ' (opcional)' : '' }}</label>
        <InputText id="u-nombre" v-model="formulario.nombre" maxlength="100" fluid />

        <label for="u-correo" class="etiqueta">Correo</label>
        <InputText id="u-correo" v-model="formulario.correo" type="email" :disabled="Boolean(editando)" fluid />

        <span class="etiqueta">Rol</span>
        <SelectButton
          v-model="formulario.rol"
          :options="ROLES"
          option-label="etiqueta"
          option-value="valor"
          :allow-empty="false"
          :disabled="editando && soyYo(editando)"
          aria-label="Rol"
          @update:model-value="alCambiarRol"
        />
        <small v-if="formulario.rol === 'admin'" class="tenue">La administradora ve todo el Monitor y es la única que entra a Usuarios.</small>
        <template v-if="formulario.rol === 'socio'">
          <label for="u-organizacion" class="etiqueta">Organización</label>
          <Select
            v-model="formulario.organizacion_id"
            input-id="u-organizacion"
            :options="organizaciones"
            option-label="nombre"
            option-value="id"
            placeholder="Elige ATP o Tricalido"
            fluid
          />
        </template>

        <!-- Qué puede ver: módulos del menú, agrupados igual que en Inicio -->
        <fieldset v-if="formulario.rol !== 'admin'" class="permisos">
          <legend class="etiqueta">Qué puede ver</legend>
          <div v-if="formulario.rol === 'coach'" class="permisos-rapidos">
            <Button label="Todos" size="small" text :disabled="formulario.permisos.length === todos.length" @click="formulario.permisos = [...todos]" />
            <Button label="Ninguno" size="small" text severity="secondary" :disabled="!formulario.permisos.length" @click="formulario.permisos = []" />
          </div>
          <div v-for="g in gruposPermisos" :key="g.id" class="permisos-grupo">
            <span class="permisos-titulo"><i :class="g.icono" aria-hidden="true" /> {{ g.titulo }}</span>
            <div v-for="m in g.modulos" :key="m.id" class="permiso">
              <Checkbox v-model="formulario.permisos" :input-id="`permiso-${m.id}`" :value="m.id" />
              <label :for="`permiso-${m.id}`">
                {{ m.titulo }}
                <small v-if="AYUDAS[m.id]" class="tenue">{{ AYUDAS[m.id] }}</small>
              </label>
            </div>
          </div>
          <Message v-if="!formulario.permisos.length" severity="warn" size="small">
            Sin módulos solo podrá entrar a «Mi cuenta».
          </Message>
          <small v-if="formulario.rol === 'socio'" class="tenue">
            Un socio ve solo los atletas de su organización. No puede tener otros módulos: esos no separan los datos por organización.
          </small>
        </fieldset>

        <template v-if="!editando && !invitando">
          <label for="u-clave" class="etiqueta">Contraseña temporal</label>
          <div class="fila-clave">
            <InputText id="u-clave" v-model="formulario.clave" fluid class="clave" />
            <Button icon="pi pi-refresh" severity="secondary" outlined aria-label="Generar otra" title="Generar otra" @click="formulario.clave = generarClave()" />
            <Button icon="pi pi-copy" severity="secondary" outlined aria-label="Copiar" title="Copiar" @click="copiar(formulario.clave, 'Contraseña')" />
          </div>
          <small class="tenue">Cópiala antes de crear la cuenta: después ya no se puede ver.</small>
        </template>

        <Message v-if="errorFormulario" severity="error" size="small">{{ errorFormulario }}</Message>
      </form>
      <template #footer>
        <Button label="Cancelar" severity="secondary" text @click="dialogo = false" />
        <Button :label="editando ? 'Guardar' : invitando ? 'Crear enlace' : 'Crear cuenta'" :icon="invitando ? 'pi pi-link' : 'pi pi-check'" :loading="guardando" :disabled="!formularioValido" @click="guardar" />
      </template>
    </Dialog>

    <!-- Enlace de invitación recién creado -->
    <Dialog v-model:visible="dialogoEnlace" modal header="Enlace de invitación" :style="{ width: '32rem' }" :breakpoints="{ '575px': '95vw' }">
      <div class="formulario">
        <p class="nota">
          Mándale este enlace a <strong>{{ enlaceNuevo.correo }}</strong> por WhatsApp o correo.
          Sirve una sola vez (vence el {{ enlaceNuevo.expira_en ? fechaHora(enlaceNuevo.expira_en) : '' }}).
        </p>
        <div class="fila-clave">
          <InputText :model-value="enlaceNuevo.url" readonly aria-label="Enlace de invitación" fluid class="clave" />
          <Button icon="pi pi-copy" severity="secondary" outlined aria-label="Copiar" title="Copiar" @click="copiar(enlaceNuevo.url, 'Enlace')" />
        </div>
        <small class="tenue">Cópialo ahora: por seguridad no se vuelve a mostrar. Si se pierde, crea otro (el anterior deja de servir).</small>
      </div>
      <template #footer>
        <Button label="Listo" icon="pi pi-check" @click="dialogoEnlace = false" />
      </template>
    </Dialog>

    <!-- Sesiones abiertas de una cuenta -->
    <Dialog v-model:visible="dialogoSesiones" modal :header="`Sesiones de ${sesionesDe?.nombre ?? ''}`" :style="{ width: '34rem' }" :breakpoints="{ '575px': '95vw' }">
      <p v-if="!sesiones" class="tenue">Cargando…</p>
      <ul v-else class="lista-sesiones">
        <li v-for="s in sesiones" :key="s.id">
          <i class="pi pi-desktop" aria-hidden="true" />
          <div>
            <strong>{{ dispositivo(s.navegador) }}</strong>
            <Tag v-if="s.esta" value="Esta sesión" severity="secondary" rounded class="tu" />
            <div class="tenue pequeno">
              Abierta {{ fechaHora(s.creado_en) }} · último uso {{ fechaHora(s.ultimo_uso) }}
              <template v-if="s.ip"> · IP {{ s.ip }}</template>
            </div>
          </div>
        </li>
        <li v-if="!sesiones.length" class="tenue">No tiene sesiones abiertas.</li>
      </ul>
      <template #footer>
        <Button label="Cerrar" severity="secondary" text @click="dialogoSesiones = false" />
        <Button
          :label="sesionesDe && soyYo(sesionesDe) ? 'Cerrar mis otras sesiones' : 'Cerrar todas sus sesiones'"
          icon="pi pi-sign-out"
          severity="danger"
          :loading="cerrandoSesiones"
          :disabled="!sesiones?.length"
          @click="cerrarSesiones"
        />
      </template>
    </Dialog>

    <!-- Restablecer contraseña -->
    <Dialog
      v-model:visible="dialogoClave"
      modal
      header="Restablecer contraseña"
      :style="{ width: '28rem' }"
      :breakpoints="{ '575px': '95vw' }"
    >
      <div class="formulario">
        <p class="nota">
          Contraseña nueva para <strong>{{ paraQuien?.nombre }}</strong>. Se cerrarán todas sus
          sesiones abiertas.
        </p>
        <div class="fila-clave">
          <InputText v-model="claveNueva" aria-label="Contraseña nueva" fluid class="clave" />
          <Button icon="pi pi-refresh" severity="secondary" outlined aria-label="Generar otra" title="Generar otra" @click="claveNueva = generarClave()" />
          <Button icon="pi pi-copy" severity="secondary" outlined aria-label="Copiar" title="Copiar" @click="copiar(claveNueva, 'Contraseña')" />
        </div>
        <small class="tenue">Cópiala antes de confirmar: después ya no se puede ver.</small>
      </div>
      <template #footer>
        <Button label="Cancelar" severity="secondary" text @click="dialogoClave = false" />
        <Button label="Restablecer" icon="pi pi-key" :loading="restableciendo" :disabled="claveNueva.length < 10" @click="restablecer" />
      </template>
    </Dialog>
  </section>
</template>

<style scoped>
.usuarios {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.encabezado {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 1rem;
}
h1 {
  margin: 0;
  font-size: clamp(2rem, 4vw, 2.75rem);
  color: var(--p-text-color);
}
.encabezado p {
  margin: 0.25rem 0 0;
  color: var(--p-text-muted-color);
}
/* En celular la tabla se puede desplazar de lado dentro de su caja */
.tabla {
  overflow-x: auto;
}
.inactivo {
  color: var(--p-text-muted-color);
  text-decoration: line-through;
}
.tu {
  margin-left: 0.4rem;
}
.tenue {
  color: var(--p-text-muted-color);
}
.acciones {
  display: flex;
  justify-content: flex-end;
  gap: 0.1rem;
}
.formulario {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.etiqueta {
  margin-top: 0.3rem;
  font-size: 0.9rem;
  font-weight: 600;
}
.fila-clave {
  display: flex;
  gap: 0.35rem;
}
.clave {
  flex: 1;
  min-width: 0;
  font-family: ui-monospace, monospace;
  letter-spacing: 0.05em;
}
.nota {
  margin: 0;
}
.permisos-texto {
  display: inline-block;
  max-width: 18rem;
  font-size: 0.875rem;
}
.permisos {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin: 0.3rem 0 0;
  padding: 0;
  border: 0;
}
.permisos legend {
  padding: 0;
}
.permisos-rapidos {
  display: flex;
  gap: 0.25rem;
  margin: -0.35rem 0 -0.2rem -0.6rem;
}
.permisos-grupo {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.7rem 0.85rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
}
.permisos-titulo {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}
.permiso {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
}
.permiso label {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  cursor: pointer;
}
.permiso small {
  font-size: 0.78rem;
}
.pequeno {
  font-size: 0.82rem;
}
.pendientes h2 {
  margin: 0.5rem 0 0;
  font-size: 1.15rem;
}
.pendientes p {
  margin: 0.2rem 0 0.6rem;
}
.pendientes ul,
.lista-sesiones {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.pendientes li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding: 0.7rem 0.9rem;
  border: 1px dashed var(--p-content-border-color);
  border-radius: 10px;
}
.lista-sesiones li {
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  padding: 0.6rem 0;
  border-bottom: 1px solid var(--p-content-border-color);
}
.lista-sesiones .pi {
  margin-top: 0.2rem;
  color: var(--p-text-muted-color);
}
</style>
