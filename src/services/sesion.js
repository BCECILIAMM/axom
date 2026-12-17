// Estado de la sesión: quién entró al Monitor y su token.
// Es "reactivo": si cambia (al entrar o salir), el menú y las pantallas se actualizan solos.
//
// El token se guarda en localStorage para que la sesión dure aunque se cierre el
// navegador (el servidor la vence a los 30 días sin uso). Al salir se borra.
import { reactive, computed } from 'vue';
import { MODULOS_SOCIO } from '../modulos.js';

const CLAVE = 'activida-sesion';
// "Ver como" vive solo en esta pestaña (sessionStorage): al cerrarla, se acaba.
const CLAVE_VER_COMO = 'activida-ver-como';

function leerToken() {
  try {
    return localStorage.getItem(CLAVE) ?? '';
  } catch {
    return ''; // navegador sin almacenamiento: habrá que entrar en cada visita
  }
}

function leerVerComo() {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE_VER_COMO)) ?? null;
  } catch {
    return null;
  }
}

export const sesion = reactive({
  token: leerToken(),
  // { id, nombre } de la cuenta que la administradora está mirando (ojito en Usuarios).
  // Mientras tanto, usuario es esa cuenta y el servidor solo deja mirar.
  verComo: leerVerComo(),
  usuario: null, // { id, nombre, correo, rol, organizacion, permisos } — se pide al servidor al abrir la app
});

export const esAdmin = computed(() => sesion.usuario?.rol === 'admin');
// Socio = cuenta de ATP o de Tricalido: solo ve las evaluaciones de sus atletas.
export const esSocio = computed(() => sesion.usuario?.rol === 'socio');
// Cuenta de AXOM: un socio, o alguien del equipo que solo tiene los módulos de AXOM (como «Vista AXOM»).
// Su Monitor entero se ve con el logo y los colores de AXOM en vez de los de actiVida (estilos/axom.css).
// En el Monitor AXOM separado, todas las cuentas van con la marca AXOM.
export const esCuentaAxom = computed(() => {
  if (sesion.usuario) return true;
  const u = sesion.usuario;
  if (!u || u.rol === 'admin') return false;
  if (u.rol === 'socio') return true;
  const permisos = u.permisos ?? [];
  return permisos.length > 0 && permisos.every((m) => MODULOS_SOCIO.includes(m));
});
// ¿Puede usar este módulo? (ids de modulos.js). La administradora puede todo;
// las demás cuentas, lo que ella les dio en Usuarios. El candado real está en el servidor.
export const puede = (modulo) =>
  sesion.usuario?.rol === 'admin' || (sesion.usuario?.permisos ?? []).includes(modulo);
// Cómo se le llama en pantalla (a un socio, por su organización)
export const nombreRol = (u) =>
  u?.rol === 'admin' ? 'Administradora' : u?.rol === 'socio' ? u.organizacion?.nombre ?? 'Socio' : 'Coach';

export function iniciarSesion(token, usuario) {
  sesion.token = token;
  sesion.usuario = usuario;
  try {
    localStorage.setItem(CLAVE, token);
  } catch {
    // sin almacenamiento: la sesión dura solo mientras la página esté abierta
  }
}

export function empezarVerComo(cuenta) {
  sesion.verComo = { id: cuenta.id, nombre: cuenta.nombre };
  try {
    sessionStorage.setItem(CLAVE_VER_COMO, JSON.stringify(sesion.verComo));
  } catch {
    // sin almacenamiento: dura hasta recargar
  }
}

export function terminarVerComo() {
  sesion.verComo = null;
  try {
    sessionStorage.removeItem(CLAVE_VER_COMO);
  } catch {
    // nada que borrar
  }
}

export function borrarSesion() {
  terminarVerComo();
  sesion.token = '';
  sesion.usuario = null;
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    // nada que borrar
  }
}
