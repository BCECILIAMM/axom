<script setup>
// Componente raíz: barra de navegación + el <router-view> donde se pintan las vistas.
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ConfirmDialog from 'primevue/confirmdialog';
import Toast from 'primevue/toast';
import Drawer from 'primevue/drawer';
import Button from 'primevue/button';
import Avatar from 'primevue/avatar';
import { MODULOS, GRUPOS } from './modulos.js';
import { api } from './services/api.js';
import { sesion, esAdmin, esSocio, esCuentaAxom, nombreRol, puede, borrarSesion, terminarVerComo } from './services/sesion.js';
import logoBlanco from './assets/marca/logo-blanco.png';
import logoAxomClaro from './assets/marca/axom-claro.png';
import logoAxomOscuro from './assets/marca/axom-oscuro.png';
import { tema, alternarTema, marcarPaginaPublica } from './services/tema.js';

// Las páginas públicas (como /registro) no muestran el menú de administración.
const route = useRoute();
const router = useRouter();
const mostrarNavegacion = computed(() => route.matched.length > 0 && !route.meta.publica);
// Las páginas públicas (entrar, registro) siempre en modo claro
watch(() => route.meta.publica, (publica) => marcarPaginaPublica(publica), { immediate: true });
// Pantallas de AXOM: usan los colores de su logo, en claro y en oscuro (estilos/axom.css).
// Para una cuenta de AXOM, todo el Monitor (barra, menú e inicio); para el equipo, solo Evaluaciones.
watch(
  () => [esCuentaAxom.value, ['evaluaciones', 'evaluacion'].includes(route.name)],
  ([cuenta, pantalla]) => {
    document.documentElement.classList.toggle('pagina-axom', cuenta || pantalla);
    document.documentElement.classList.toggle('cuenta-axom', cuenta);
  },
  { immediate: true }
);
const esOscuro = computed(() => tema.value === 'oscuro');
const logoAxom = computed(() => (esOscuro.value ? logoAxomOscuro : logoAxomClaro));

const menuAbierto = ref(false);
const botonMenu = ref();
const cerrandoSesion = ref(false);
const inicio = { id: 'home', titulo: 'Inicio', icono: 'pi pi-home', acento: '#17407a', ruta: { name: 'home' } };
// El menú sigue el mismo orden que Inicio: de lo general a lo específico, por grupos.
// Cada quien ve solo los módulos que le dio la administradora. Un socio no tiene Inicio.
const bloquesMenu = computed(() => {
  const visibles = MODULOS.filter((m) => puede(m.id));
  const grupos = GRUPOS.map((g) => ({ ...g, modulos: visibles.filter((m) => m.grupo === g.id) })).filter(
    (g) => g.modulos.length
  );
  return esSocio.value ? grupos : [{ id: 'inicio', modulos: [inicio] }, ...grupos];
});
// Posición de cada enlace en el menú (para que aparezcan uno tras otro al abrirlo).
const ordenMenu = computed(() =>
  Object.fromEntries(bloquesMenu.value.flatMap((g) => g.modulos).map((m, i) => [m.id, i]))
);

// Clave de la vista: la pantalla se monta de nuevo (y se anima) al pasar de "nueva" a
// "editar" o de una rutina/encuesta a otra, pero no al cambiar de semana o de pestaña.
const claveVista = computed(() => `${String(route.name)}:${route.params.id ?? ''}`);

// En páginas internas resalta el módulo más específico. El tablero pertenece a Eventos.
const moduloActivo = computed(() => {
  if (route.name === 'home') return 'home';
  if (route.name === 'equipos') return 'eventos';
  let activo;
  let longitud = 0;
  for (const modulo of MODULOS) {
    const { path } = router.resolve(modulo.ruta);
    if (path.length > longitud && (route.path === path || route.path.startsWith(path + '/'))) {
      activo = modulo.id;
      longitud = path.length;
    }
  }
  return activo;
});

watch(() => route.fullPath, () => { menuAbierto.value = false; });

function restaurarFoco() {
  if (!menuAbierto.value) botonMenu.value?.$el?.focus();
}

const iniciales = computed(() =>
  (sesion.usuario?.nombre ?? '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')
);
const rol = computed(() => nombreRol(sesion.usuario));
const enlacesCuenta = computed(() => [
  { id: 'cuenta', titulo: 'Mi cuenta', icono: 'pi pi-user' },
  ...(esAdmin.value ? [{ id: 'usuarios', titulo: 'Usuarios', icono: 'pi pi-users' }] : []),
]);

// Termina el "ver como" y regresa a Usuarios con la cuenta de la administradora.
const volviendo = ref(false);
async function volverAMiCuenta() {
  if (volviendo.value) return;
  volviendo.value = true;
  terminarVerComo();
  try {
    sesion.usuario = await api.auth.yo();
    await router.push({ name: 'usuarios' });
  } catch {
    // si la sesión venció, el portero ya lleva a entrar
  } finally {
    volviendo.value = false;
  }
}

async function cerrarSesion() {
  if (cerrandoSesion.value) return;
  cerrandoSesion.value = true;
  terminarVerComo(); // salir cierra la sesión de la administradora, no la de quien miraba
  try {
    await api.auth.salir(); // cierra la sesión también en el servidor
  } catch {
    // si ya estaba vencida, igual la borramos aquí
  }
  menuAbierto.value = false;
  borrarSesion();
  try {
    await router.push({ name: 'entrar' });
  } finally {
    cerrandoSesion.value = false;
  }
}
</script>

<template>
  <div class="app">
    <header v-if="mostrarNavegacion" class="nav" :class="{ 'nav-axom': esCuentaAxom }">
      <div class="nav-marca">
        <Button
          ref="botonMenu"
          icon="pi pi-bars"
          text
          class="boton-menu"
          aria-label="Abrir menú"
          aria-haspopup="dialog"
          :aria-expanded="menuAbierto"
          :aria-controls="menuAbierto ? 'menu-monitor' : undefined"
          @click="menuAbierto = true"
        />
        <RouterLink to="/" class="logo" :aria-label="esCuentaAxom ? 'AXOM, ir al inicio' : 'actiVida, ir al inicio'">
          <img v-if="esCuentaAxom" :src="logoAxom" alt="" class="logo-img logo-axom" width="134" height="48" />
          <img v-else :src="logoBlanco" alt="" class="logo-img" width="60" height="48" />
          <span class="logo-texto">Monitor</span>
        </RouterLink>
      </div>
      <div class="nav-derecha">
        <!-- Modo claro / oscuro: el ícono muestra el modo al que se va a cambiar -->
        <button
          type="button"
          class="boton-tema"
          :class="{ oscuro: esOscuro }"
          :aria-label="esOscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
          :title="esOscuro ? 'Modo claro' : 'Modo oscuro'"
          @click="alternarTema"
        >
          <i class="pi pi-sun sol" aria-hidden="true" />
          <i class="pi pi-moon luna" aria-hidden="true" />
        </button>
        <RouterLink v-if="sesion.usuario" :to="{ name: 'cuenta' }" class="boton-cuenta" aria-label="Mi cuenta">
          <Avatar :label="iniciales" shape="circle" class="avatar" aria-hidden="true" />
          <span class="rol">{{ rol }}</span>
        </RouterLink>
      </div>
    </header>

    <Drawer
      v-if="mostrarNavegacion"
      v-model:visible="menuAbierto"
      position="left"
      block-scroll
      :pt="{ root: { id: 'menu-monitor', class: 'panel-navegacion', 'aria-labelledby': 'titulo-menu-monitor' } }"
      :close-button-props="{ 'aria-label': 'Cerrar menú' }"
      @after-hide="restaurarFoco"
    >
      <template #header>
        <h2 id="titulo-menu-monitor" class="panel-titulo">{{ esCuentaAxom ? 'Monitor AXOM' : 'Monitor actiVida' }}</h2>
      </template>

      <nav class="panel-enlaces" aria-label="Navegación del Monitor">
        <template v-for="bloque in bloquesMenu" :key="bloque.id">
          <p v-if="bloque.titulo" class="panel-grupo">{{ bloque.titulo }}</p>
          <RouterLink
            v-for="opcion in bloque.modulos"
            :key="opcion.id"
            :to="opcion.ruta"
            custom
            v-slot="{ href, navigate }"
          >
            <a
              :href="href"
              class="panel-enlace"
              :class="{ seleccionado: moduloActivo === opcion.id }"
              :style="{ '--acento': opcion.acento, '--orden': ordenMenu[opcion.id] }"
              :aria-current="moduloActivo === opcion.id ? 'location' : undefined"
              @click="navigate($event); menuAbierto = false"
            >
              <span class="panel-icono"><i :class="opcion.icono" aria-hidden="true" /></span>
              <span>{{ opcion.titulo }}</span>
            </a>
          </RouterLink>
        </template>
      </nav>

      <section v-if="sesion.usuario" class="panel-cuenta" aria-label="Cuenta">
        <div class="perfil-menu">
          <Avatar :label="iniciales" shape="circle" class="perfil-avatar" aria-hidden="true" />
          <div class="perfil-nombre">
            <strong>{{ sesion.usuario.nombre }}</strong>
            <small>{{ rol }}</small>
          </div>
        </div>
        <RouterLink
          v-for="enlace in enlacesCuenta"
          :key="enlace.id"
          :to="{ name: enlace.id }"
          class="panel-enlace"
          exact-active-class="seleccionado"
          @click="menuAbierto = false"
        >
          <span class="panel-icono"><i :class="enlace.icono" aria-hidden="true" /></span>
          <span>{{ enlace.titulo }}</span>
        </RouterLink>
        <Button label="Cerrar sesión" icon="pi pi-sign-out" text severity="secondary" class="salir" :loading="cerrandoSesion" @click="cerrarSesion" />
      </section>
    </Drawer>

    <!-- La administradora está mirando el Monitor como otra cuenta -->
    <div v-if="sesion.verComo && mostrarNavegacion" class="aviso-ver-como" role="status">
      <span>
        <i class="pi pi-eye" aria-hidden="true" />
        Estás viendo el Monitor como <strong>{{ sesion.verComo.nombre }}</strong>
        <span class="aviso-detalle">· lo que agregues o cambies se guarda con tu cuenta de administradora</span>
      </span>
      <Button label="Volver a mi cuenta" icon="pi pi-arrow-left" size="small" :loading="volviendo" @click="volverAMiCuenta" />
    </div>

    <main :class="route.meta.pantallaCompleta ? 'completa' : 'contenido'">
      <!-- Cada pantalla entra con un pequeño deslizamiento (ver .pagina-* en style.css).
           El div envuelve la vista porque algunas tienen varios elementos raíz. -->
      <RouterView v-slot="{ Component }">
        <Transition name="pagina" mode="out-in">
          <div :key="claveVista" class="vista">
            <component :is="Component" />
          </div>
        </Transition>
      </RouterView>
    </main>

    <!-- Diálogo de confirmación global (lo abre useConfirm() desde cualquier vista) -->
    <ConfirmDialog />
    <!-- Avisos flotantes globales (los abre useToast() desde cualquier vista) -->
    <Toast position="bottom-right" />
  </div>
</template>

<style scoped>
.aviso-ver-como {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  padding: 0.6rem 1.5rem;
  border-bottom: 1px solid color-mix(in srgb, var(--p-amber-500) 45%, transparent);
  background: color-mix(in srgb, var(--p-amber-400) 22%, var(--p-content-background));
  color: var(--p-text-color);
  font-size: 0.92rem;
}
.aviso-ver-como .pi-eye {
  margin-right: 0.35rem;
  color: var(--p-amber-600);
}
.aviso-detalle {
  color: var(--p-text-muted-color);
}
@media (max-width: 600px) {
  .aviso-ver-como {
    padding: 0.6rem 1rem;
  }
}
.nav {
  position: sticky;
  top: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.65rem 1.5rem;
  background:
    radial-gradient(circle at 18% -60%, rgb(61 220 132 / 0.22), transparent 45%),
    linear-gradient(100deg, #17407a 0%, #0b3466 55%, #0b2a52 100%);
  box-shadow: 0 6px 18px -10px rgb(11 42 82 / 0.6);
  color: white;
}
/* Línea verde inferior con un brillo que recorre la barra */
.nav::after {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 3px;
  background: linear-gradient(90deg, #23a455, #3ddc84, #b9f3cd, #3ddc84, #23a455);
  background-size: 200% 100%;
  content: '';
  animation: brillo-linea 6s linear infinite;
}
@keyframes brillo-linea {
  to { background-position: -200% 0; }
}
.nav-marca {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}
.nav .boton-menu {
  flex: none;
  width: 44px;
  height: 44px;
  border: 1px solid rgb(255 255 255 / 0.25);
  border-radius: 11px;
  color: white;
  background: rgb(255 255 255 / 0.08);
}
.boton-menu :deep(.p-button-icon) {
  font-size: 1.2rem;
}
.nav .boton-menu:hover,
.nav .boton-menu:focus-visible,
.boton-cuenta:hover,
.boton-cuenta:focus-visible {
  color: white;
  background: rgb(255 255 255 / 0.2);
}
.logo-img {
  transition: transform 300ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.logo:hover .logo-img {
  transform: scale(1.06) rotate(-3deg);
}
.logo {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  color: white;
  text-decoration: none;
}
.logo-img {
  width: auto;
  height: 2.6rem;
  margin: -0.4rem 0;
}
.logo-texto {
  padding-left: 0.6rem;
  border-left: 1px solid rgb(255 255 255 / 0.35);
  font-size: 0.8rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.nav-derecha {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
/* Botón de modo: sol y luna encimados; al cambiar, uno sale girando y el otro entra */
.boton-tema {
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  overflow: hidden;
  border: 1px solid rgb(255 255 255 / 0.25);
  border-radius: 11px;
  background: rgb(255 255 255 / 0.08);
  color: white;
  transition: background-color 150ms ease;
}
.boton-tema:hover,
.boton-tema:focus-visible {
  background: rgb(255 255 255 / 0.2);
}
.boton-tema:focus-visible {
  outline: 2px solid #b9f3cd;
  outline-offset: 2px;
}
.boton-tema i {
  grid-area: 1 / 1;
  font-size: 1.1rem;
  transition: transform 500ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 300ms ease;
}
/* En claro se ve la luna (ir a oscuro); en oscuro, el sol (ir a claro) */
.boton-tema .sol { transform: translateY(150%) rotate(-90deg); opacity: 0; color: #ffd84d; }
.boton-tema .luna { transform: none; opacity: 1; }
.boton-tema.oscuro .sol { transform: none; opacity: 1; }
.boton-tema.oscuro .luna { transform: translateY(-150%) rotate(90deg); opacity: 0; }
.boton-cuenta {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 44px;
  padding: 0.25rem 0.6rem;
  border-radius: 10px;
  color: white;
  font-size: 0.85rem;
  text-decoration: none;
}
.avatar {
  width: 1.8rem;
  height: 1.8rem;
  background: #b9f3cd;
  color: #134a32;
  font-size: 0.75rem;
  font-weight: 700;
}
/* Cuentas de AXOM: barra blanca (claro) o negra (oscuro) con su logo y la firma dorado → morado abajo */
.nav.nav-axom {
  background:
    radial-gradient(circle at 88% -90%, rgb(155 48 255 / 0.18), transparent 45%),
    radial-gradient(circle at 10% 190%, rgb(217 173 69 / 0.14), transparent 40%),
    var(--axom-superficie);
  box-shadow: 0 6px 18px -12px rgb(43 43 45 / 0.4);
  color: var(--axom-tinta);
}
.nav.nav-axom::after {
  background: var(--axom-firma);
  animation: none;
}
.nav-axom .boton-menu,
.nav-axom .boton-tema {
  border-color: var(--axom-borde);
  background: var(--axom-superficie-2);
  color: var(--axom-tinta);
}
.nav-axom .boton-menu:hover,
.nav-axom .boton-menu:focus-visible,
.nav-axom .boton-tema:hover,
.nav-axom .boton-tema:focus-visible,
.nav-axom .boton-cuenta:hover,
.nav-axom .boton-cuenta:focus-visible {
  background: var(--axom-tinte);
  color: var(--axom-tinta);
}
.nav-axom .boton-tema:focus-visible {
  outline-color: var(--axom-morado-1);
}
.nav-axom .boton-tema .sol {
  color: var(--axom-oro);
}
.nav-axom .logo,
.nav-axom .boton-cuenta {
  color: var(--axom-tinta);
}
.nav-axom .logo-texto {
  border-left-color: var(--axom-borde);
}
.nav-axom .logo-axom {
  height: 2.5rem;
  margin: -0.2rem 0;
}
.nav-axom .avatar {
  background: var(--axom-boton);
  color: #ffffff;
}
.panel-titulo {
  margin: 0;
  color: var(--p-primary-color);
  font-size: 1.15rem;
  letter-spacing: -0.025em;
}
.panel-enlaces {
  display: grid;
  gap: 0.25rem;
  margin-bottom: 1.15rem;
}
.panel-grupo {
  margin: 0.85rem 0.6rem 0.25rem;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}
.panel-enlace {
  --acento: var(--p-primary-color);
  animation: entrar-menu 320ms cubic-bezier(0.2, 0.8, 0.2, 1) calc(60ms + var(--orden, 0) * 30ms) backwards;
  transition: background-color 150ms ease, transform 150ms ease;
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr);
  align-items: center;
  gap: 0.65rem;
  min-height: 44px;
  padding: 0.35rem 0.6rem;
  border: 1px solid transparent;
  border-radius: 10px;
  color: var(--p-text-color);
  font-size: 0.95rem;
  font-weight: 600;
  text-decoration: none;
}
.panel-enlace:hover {
  background: color-mix(in srgb, var(--acento) 6%, var(--p-content-background));
  transform: translateX(3px);
}
.panel-enlace.seleccionado {
  border-color: color-mix(in srgb, var(--acento) 20%, var(--p-content-background));
  background: color-mix(in srgb, var(--acento) 8%, var(--p-content-background));
  color: var(--acento);
}
@keyframes entrar-menu {
  from { opacity: 0; transform: translateX(-12px); }
}
.panel-icono {
  display: grid;
  width: 2rem;
  height: 2rem;
  place-items: center;
  border-radius: 8px;
  background: color-mix(in srgb, var(--acento) 10%, var(--p-content-background));
  color: var(--acento);
  transition: transform 250ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.panel-enlace:hover .panel-icono {
  transform: scale(1.1) rotate(-6deg);
}
.seleccionado .panel-icono {
  background: var(--acento);
  color: white;
}
@media (prefers-reduced-motion: reduce) {
  .nav::after,
  .panel-enlace {
    animation: none;
  }
  .panel-enlace,
  .panel-icono,
  .boton-tema i,
  .logo-img {
    transition: none;
  }
}
/* Modo oscuro: los colores de cada módulo se aclaran para leerse sobre el fondo */
:root.modo-oscuro .panel-icono {
  background: color-mix(in srgb, var(--acento) 22%, transparent);
  color: color-mix(in srgb, var(--acento) 50%, white);
}
:root.modo-oscuro .panel-enlace.seleccionado {
  border-color: color-mix(in srgb, var(--acento) 45%, transparent);
  background: color-mix(in srgb, var(--acento) 18%, transparent);
  color: color-mix(in srgb, var(--acento) 45%, white);
}
:root.modo-oscuro .seleccionado .panel-icono {
  background: var(--acento);
  color: white;
}
.panel-cuenta {
  display: grid;
  gap: 0.25rem;
  margin-top: auto;
  padding-top: 0.85rem;
  border-top: 1px solid var(--p-content-border-color);
}
.perfil-menu {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.3rem 0.6rem 0.55rem;
}
.perfil-avatar {
  flex: none;
  background: #e5f6ec;
  color: #215c3d;
  font-weight: 700;
}
.perfil-nombre {
  display: grid;
  min-width: 0;
  gap: 0.15rem;
  overflow-wrap: anywhere;
}
.perfil-nombre small {
  color: var(--p-text-muted-color);
}
.salir {
  min-height: 44px;
  justify-content: flex-start;
}
.contenido {
  max-width: 1200px;
  margin: 0 auto;
  padding: 1.5rem;
}
@media (max-width: 560px) {
  .contenido {
    padding: 1rem;
  }
  .nav {
    padding: 0.5rem 1rem;
  }
  .nav-marca {
    gap: 0.65rem;
  }
  .rol {
    display: none;
  }
  /* El logo de AXOM es más ancho que el de actiVida: en el celular va más chico y sin «Monitor» */
  .nav-axom .logo-axom {
    height: 2.1rem;
  }
  .nav-axom .logo-texto {
    display: none;
  }
}
</style>

<style>
/* Drawer se monta sobre el resto de la página mediante un portal. */
.p-drawer.panel-navegacion {
  width: min(21rem, calc(100vw - 2.25rem));
  border: 0;
}
.panel-navegacion .p-drawer-header {
  padding: 0.85rem 1rem;
  border-bottom: 1px solid var(--p-content-border-color);
}
.panel-navegacion .p-drawer-content {
  display: flex;
  flex-direction: column;
  padding: 0.9rem 1rem max(0.9rem, env(safe-area-inset-bottom));
}
</style>
