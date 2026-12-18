// Configuración de rutas (vue-router).
// Todas las páginas piden sesión, salvo las marcadas con  meta: { publica: true }
// (entrar, el link de registro y el de responder encuestas).
// Cada pantalla dice de qué módulo es ( meta: { modulo } ): solo la abre quien tiene
// ese permiso (la administradora, todas). Sin módulo: Inicio y Mi cuenta, para todos.
// El candado de verdad está en el servidor; esto solo evita pantallas que no podrían usar.
import { createRouter, createWebHistory } from 'vue-router';

import HomeView from '../views/HomeView.vue';
import EntrarView from '../views/EntrarView.vue';
import { MODULOS } from '../modulos.js';
import { api, cuandoVenzaLaSesion } from '../services/api.js';
import { sesion, puede } from '../services/sesion.js';

// Las demás pantallas se descargan solo cuando alguien las abre ("carga diferida").
// Así, quien abre desde el celular el link de una encuesta o del registro no
// descarga también el código del tablero ni del editor.
const CorredoresView = () => import('../views/CorredoresView.vue');
const CorredorView = () => import('../views/CorredorView.vue');
const CuentaView = () => import('../views/CuentaView.vue');
const UsuariosView = () => import('../views/UsuariosView.vue');
const EvaluacionesView = () => import('../views/EvaluacionesView.vue');
const EvaluacionView = () => import('../views/EvaluacionView.vue');
const AtletaView = () => import('../views/AtletaView.vue');

const routes = [
  // Iniciar sesión (sin menú)
  {
    path: '/entrar',
    name: 'entrar',
    component: EntrarView,
    // pantallaCompleta: sin el margen de 1200px, para que el banner ocupe todo el ancho
    meta: { publica: true, pantallaCompleta: true },
  },

  { path: '/', name: 'home', component: HomeView },

  // Mi cuenta y administración de usuarios (esta última, solo administradoras)
  { path: '/cuenta', name: 'cuenta', component: CuentaView },
  // Ya no hay registro abierto: las cuentas nuevas entran solo con invitación de la administradora
  // (Usuarios > Invitar). El enlace abre /entrar?invitacion=<código>.
  { path: '/usuarios', name: 'usuarios', component: UsuariosView, meta: { soloAdmin: true } },

  { path: '/corredores', name: 'corredores', component: CorredoresView, meta: { modulo: 'corredores' } },
  { path: '/corredores/:id(\\d+)', name: 'corredor', component: CorredorView, props: true, meta: { modulo: 'corredores' } },

  // Evaluaciones AXOM (lactato, fuerza y técnica de carrera).
  { path: '/evaluaciones', name: 'evaluaciones', component: EvaluacionesView, meta: { modulo: 'evaluaciones' } },
  // Perfil del atleta: sus datos y el resultado de cada evaluación
  { path: '/evaluaciones/atletas/:id(\\d+)', name: 'atleta', component: AtletaView, props: true, meta: { modulo: 'evaluaciones' } },
  { path: '/evaluaciones/:id(\\d+)', name: 'evaluacion', component: EvaluacionView, props: true, meta: { modulo: 'evaluaciones' } },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

// El "portero": antes de abrir cada página revisa la sesión.
router.beforeEach(async (to) => {
  if (to.meta.publica) return true;

  const aEntrar = { name: 'entrar', query: { volver: to.fullPath } };
  if (!sesion.token) return aEntrar;

  // Al abrir la app solo tenemos el token: preguntamos al servidor quién es.
  if (!sesion.usuario) {
    try {
      sesion.usuario = await api.auth.yo();
    } catch {
      return aEntrar; // token vencido o inválido
    }
  }

  if (to.meta.soloAdmin && sesion.usuario.rol !== 'admin') return { name: 'home' };
  // Inicio no pide módulo (y a un socio lo lleva al suyo): nunca se queda dando vueltas.
  if (to.meta.modulo && !puede(to.meta.modulo)) return { name: 'home' };
  // Un socio no tiene Inicio: entra directo a su módulo (si ya le dieron alguno).
  if (to.name === 'home' && sesion.usuario.rol === 'socio') {
    const suyo = MODULOS.find((m) => puede(m.id));
    if (suyo) return suyo.ruta;
  }
  return true;
});

// Si a media sesión el servidor dice que ya no es válida, mandamos a entrar
// (y al volver a entrar, regresa a la misma página).
cuandoVenzaLaSesion(() => {
  const actual = router.currentRoute.value;
  // Al abrir la app todavía no hay página (matched vacío): de eso se encarga el portero.
  if (!actual.matched.length || actual.meta.publica) return;
  router.replace({ name: 'entrar', query: { volver: actual.fullPath, vencida: '1' } });
});

export default router;
