<script setup>
// Usuarios del Monitor (solo administradoras): crear la cuenta de la coach,
// editar nombre y rol, desactivar cuentas y restablecer contraseñas.
// Los socios (ATP, Tricalido) además llevan su organización.
// Permisos: la administradora elige qué módulos ve cada cuenta (ella ve todo siempre).
// Las contraseñas temporales se generan al azar para copiarlas y mandarlas por WhatsApp.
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
    [organizaciones.value, usuarios.value] = await Promise.all([api.admin.axom.organizaciones(), api.admin.usuarios()]);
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
  if (!f.nombre.trim()) return false;
  if (f.rol === 'socio' && !f.organizacion_id) return false;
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
      <Button label="Nueva cuenta" icon="pi pi-user-plus" @click="abrirNueva" />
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
          <Tag :value="etiquetaRol(data)" :severity="data.rol === 'admin' ? 'info' : 'secondary'" rounded />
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

    <!-- Crear / editar cuenta -->
    <Dialog
      v-model:visible="dialogo"
      modal
      :header="editando ? 'Editar cuenta' : 'Nueva cuenta'"
      :style="{ width: '34rem' }"
      :breakpoints="{ '575px': '95vw' }"
    >
      <form class="formulario" @submit.prevent="guardar">
        <label for="u-nombre" class="etiqueta">Nombre</label>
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

        <template v-if="!editando">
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
        <Button :label="editando ? 'Guardar' : 'Crear cuenta'" icon="pi pi-check" :loading="guardando" :disabled="!formularioValido" @click="guardar" />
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
  color: var(--p-primary-color);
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
</style>
