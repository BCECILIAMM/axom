// Pequeño cliente para hablar con el backend.
// En desarrollo, BASE = '' y Vite hace proxy de /api al backend (ver vite.config.js).
// En producción, VITE_API_URL apunta a tu backend en Railway.
import { sesion, borrarSesion } from './sesion.js';

const BASE = import.meta.env.VITE_API_URL ?? '';

async function pedir(ruta, opciones = {}) {
  const res = await fetch(`${BASE}${ruta}`, {
    ...opciones,
    headers: {
      // Solo mandamos Content-Type si hay cuerpo: Fastify rechaza un DELETE
      // que dice traer JSON pero viene vacío.
      ...(opciones.body ? { 'Content-Type': 'application/json' } : {}),
      ...opciones.headers,
    },
  });

  if (!res.ok) {
    // En un error 500 el detalle técnico no le sirve a quien usa la página.
    const detalle = res.status >= 500 ? {} : await res.json().catch(() => ({}));
    const error = new Error(
      detalle.error ??
        (res.status >= 500
          ? 'No pudimos conectar con el servidor. Intenta de nuevo en unos minutos.'
          : `Error ${res.status}`)
    );
    error.status = res.status;
    throw error;
  }
  // 204 = "listo, sin contenido" (por ejemplo, al borrar)
  return res.status === 204 ? null : res.json();
}

const conJson = (method, datos) => ({ method, body: JSON.stringify(datos) });

// ---- Sesión ----
// Si el servidor dice 401 (sesión vencida o cerrada), borramos la sesión y avisamos
// para que la app lleve a la pantalla de entrar (lo conecta router/index.js).
let alVencerSesion = () => {};
export function cuandoVenzaLaSesion(funcion) {
  alVencerSesion = funcion;
}

// Pide algo que necesita una sesión iniciada: manda el token.
async function pedirConSesion(ruta, opciones = {}) {
  try {
    return await pedir(ruta, {
      ...opciones,
      headers: {
        Authorization: `Bearer ${sesion.token}`,
        // La administradora mirando el Monitor como otra cuenta (solo lectura)
        ...(sesion.verComo ? { 'X-Ver-Como': String(sesion.verComo.id) } : {}),
      },
    });
  } catch (e) {
    if (e.status === 401) {
      borrarSesion();
      alVencerSesion();
    }
    throw e;
  }
}

const pedirAdmin = (ruta, opciones) => pedirConSesion(`/api/admin${ruta}`, opciones);

const slugSeguro = (slug) => encodeURIComponent(slug);

export const api = {
  // Salud de la API
  health: () => pedir('/api/health'),

  // Mi cuenta
  auth: {
    // { correo, clave } -> { token, usuario }. Es pública: un 401 aquí es "datos incorrectos".
    entrar: (correo, clave) => pedir('/api/auth/entrar', conJson('POST', { correo, clave })),
    // Solo con invitación: { codigo, nombre, clave } -> { token, usuario }.
    registrar: (datos) => pedir('/api/auth/registro', conJson('POST', datos)),
    // Lo que dice una invitación (su correo y rol) antes de crear la cuenta.
    invitacion: (codigo) => pedir(`/api/auth/invitacion/${encodeURIComponent(codigo)}`),
    yo: () => pedirConSesion('/api/auth/yo'),
    salir: () => pedirConSesion('/api/auth/salir', { method: 'POST' }),
    cambiarClave: (actual, nueva) => pedirConSesion('/api/auth/clave', conJson('PUT', { actual, nueva })),
  },

  // Corredores (datos personales: piden sesión)
  listarCorredores: () => pedirConSesion('/api/corredores'),
  crearCorredor: (datos) => pedirConSesion('/api/corredores', conJson('POST', datos)),
  obtenerCorredor: (id) => pedirConSesion(`/api/corredores/${id}`),
  editarCorredor: (id, datos) => pedirConSesion(`/api/corredores/${id}`, conJson('PATCH', datos)),
  eliminarCorredor: (id) => pedirConSesion('/api/corredores/' + id, { method: 'DELETE' }),
  asignarNivel: (ids, nivel) => pedirConSesion('/api/corredores/nivel', conJson('POST', { ids, nivel })),
  // Agrega (o quita, con quitar = true) una etiqueta a varios corredores
  etiquetarCorredores: (ids, etiqueta, quitar = false) =>
    pedirConSesion('/api/corredores/etiqueta', conJson('POST', { ids, etiqueta, quitar })),
  // estado: 'realizado' | 'no_realizado' | null (quitar la marca)
  marcarEntrenamiento: (id, rutinaId, estado, comentario) =>
    pedirConSesion(`/api/corredores/${id}/entrenamientos/${rutinaId}`, conJson('PUT', { estado, comentario })),
  registrarKm: (id, km) =>
    pedirConSesion(`/api/corredores/${id}/avances`, conJson('POST', { km_recorridos: km })),
  borrarKm: (id, avanceId) =>
    pedirConSesion(`/api/corredores/${id}/avances/${avanceId}`, { method: 'DELETE' }),

  // IA (Claude; cuesta dinero: pide sesión)
  motivacion: (id) => pedirConSesion(`/api/corredores/${id}/motivacion`),

  // Eventos (público: el link de registro)
  evento: (slug) => pedir(`/api/eventos/${slugSeguro(slug)}`),
  registrarse: (slug, datos) =>
    pedir(`/api/eventos/${slugSeguro(slug)}/registro`, conJson('POST', datos)),
  // POST para que el WhatsApp no viaje en la URL
  consultarRegistro: (slug, whatsapp) =>
    pedir(`/api/eventos/${slugSeguro(slug)}/consulta`, conJson('POST', { whatsapp })),

  // Encuestas (público: el link para responder)
  encuesta: (slug) => pedir(`/api/encuestas/${slugSeguro(slug)}`),
  responderEncuesta: (slug, valores) =>
    pedir(`/api/encuestas/${slugSeguro(slug)}/respuestas`, conJson('POST', { valores })),

  // Administración (piden sesión)
  admin: {
    actividadReciente: () => pedirAdmin('/actividad-reciente'),
    appCorredores: () => pedirAdmin('/app-corredores'),
    invitarCorredor: (corredor_id) => pedirAdmin('/app-corredores/invitaciones', conJson('POST', { corredor_id })),
    publicarRutinaApp: (id, datos) => pedirAdmin(`/app-corredores/rutinas/${id}`, conJson('PUT', datos)),
    publicarEncuestaApp: (id, datos) => pedirAdmin(`/app-corredores/encuestas/${id}`, conJson('PUT', datos)),
    crearRetoApp: (datos) => pedirAdmin('/app-corredores/retos', conJson('POST', datos)),
    cambiarRetoApp: (id, activo) => pedirAdmin(`/app-corredores/retos/${id}`, conJson('PATCH', { activo })),
    // Usuarios (solo administradoras)
    usuarios: () => pedirAdmin('/usuarios'),
    crearUsuario: (datos) => pedirAdmin('/usuarios', conJson('POST', datos)),
    editarUsuario: (id, datos) => pedirAdmin(`/usuarios/${id}`, conJson('PATCH', datos)),
    restablecerClave: (id, clave) => pedirAdmin(`/usuarios/${id}/clave`, conJson('PUT', { clave })),
    // Invitaciones de un solo uso para entrar al equipo
    invitaciones: () => pedirAdmin('/usuarios/invitaciones'),
    invitar: (datos) => pedirAdmin('/usuarios/invitaciones', conJson('POST', datos)),
    cancelarInvitacion: (id) => pedirAdmin(`/usuarios/invitaciones/${id}`, { method: 'DELETE' }),
    // Sesiones abiertas de una cuenta
    sesionesDe: (id) => pedirAdmin(`/usuarios/${id}/sesiones`),
    cerrarSesionesDe: (id) => pedirAdmin(`/usuarios/${id}/sesiones`, { method: 'DELETE' }),

    // Reto mensual (la app de las corredoras; mismas tablas en la misma base)
    retos: {
      listar: () => pedirAdmin('/retos'),
      // { anio, mes, nombre, subtitulo, copiarDe? } -> reto con sus badges y niveles
      crear: (datos) => pedirAdmin('/retos', conJson('POST', datos)),
      obtener: (id) => pedirAdmin(`/retos/${id}`),
      editar: (id, datos) => pedirAdmin(`/retos/${id}`, conJson('PATCH', datos)),
      activar: (id) => pedirAdmin(`/retos/${id}/activar`, { method: 'POST' }),
      cerrar: (id) => pedirAdmin(`/retos/${id}/cerrar`, { method: 'POST' }),
      eliminar: (id) => pedirAdmin(`/retos/${id}`, { method: 'DELETE' }),
      // Badges y niveles: cada cambio devuelve el reto completo actualizado
      crearBadge: (retoId, datos) => pedirAdmin(`/retos/${retoId}/badges`, conJson('POST', datos)),
      editarBadge: (id, datos) => pedirAdmin(`/reto-badges/${id}`, conJson('PATCH', datos)),
      eliminarBadge: (id) => pedirAdmin(`/reto-badges/${id}`, { method: 'DELETE' }),
      crearNivel: (retoId, datos) => pedirAdmin(`/retos/${retoId}/niveles`, conJson('POST', datos)),
      editarNivel: (id, datos) => pedirAdmin(`/reto-niveles/${id}`, conJson('PATCH', datos)),
      eliminarNivel: (id) => pedirAdmin(`/reto-niveles/${id}`, { method: 'DELETE' }),
      // Ranking y detalle de cada inscrita
      participantes: (id) => pedirAdmin(`/retos/${id}/participantes`),
      inscripcion: (id) => pedirAdmin(`/reto-inscripciones/${id}`),
      editarActividad: (id, datos) => pedirAdmin(`/reto-actividades/${id}`, conJson('PATCH', datos)),
      eliminarActividad: (id) => pedirAdmin(`/reto-actividades/${id}`, { method: 'DELETE' }),
      // Cuentas con las que las corredoras entran a su app (solo administradoras)
      cuentas: () => pedirAdmin('/reto-cuentas'),
      editarCuenta: (id, datos) => pedirAdmin(`/reto-cuentas/${id}`, conJson('PATCH', datos)),
      cambiarClaveCuenta: (id, clave) => pedirAdmin(`/reto-cuentas/${id}/clave`, conJson('PUT', { clave })),
    },

    // Evaluaciones ATP 360
    evaluaciones: {
      listar: () => pedirAdmin('/evaluaciones'),
      // { corredor_id, fecha, momento } -> { id }
      crear: (datos) => pedirAdmin('/evaluaciones', conJson('POST', datos)),
      obtener: (id) => pedirAdmin(`/evaluaciones/${id}`),
      guardar: (id, datos) => pedirAdmin(`/evaluaciones/${id}`, conJson('PUT', datos)),
      // Mostrarla (true) u ocultarla (false) en la app del corredor
      publicar: (id, publicada) => pedirAdmin(`/evaluaciones/${id}/publicada`, conJson('PUT', { publicada })),
      eliminar: (id) => pedirAdmin(`/evaluaciones/${id}`, { method: 'DELETE' }),
      // Qué organización la hizo (ATP, Tricalido o null)
      organizacion: (id, organizacion_id) =>
        pedirAdmin(`/evaluaciones/${id}/organizacion`, conJson('PUT', { organizacion_id })),
    },

    // AXOM: atletas y organizaciones
    axom: {
      atletas: () => pedirAdmin('/axom/atletas'), // un socio recibe solo los suyos
      // { nombre, whatsapp?, organizaciones? } -> { id, nombre }. Nace con la etiqueta AXOM.
      crearAtleta: (datos) => pedirAdmin('/axom/atletas', conJson('POST', datos)),
      organizaciones: () => pedirAdmin('/axom/organizaciones'),
      organizacionesDe: (id) => pedirAdmin(`/axom/atletas/${id}/organizaciones`),
      guardarOrganizaciones: (id, ids) => pedirAdmin(`/axom/atletas/${id}/organizaciones`, conJson('PUT', { ids })),
    },

    // Encuestas
    encuestas: () => pedirAdmin('/encuestas'),
    crearEncuesta: (titulo) => pedirAdmin('/encuestas', conJson('POST', { titulo })),
    obtenerEncuesta: (id) => pedirAdmin(`/encuestas/${id}`),
    guardarEncuesta: (id, datos) => pedirAdmin(`/encuestas/${id}`, conJson('PUT', datos)),
    eliminarEncuesta: (id) => pedirAdmin(`/encuestas/${id}`, { method: 'DELETE' }),
    resultadosEncuesta: (id) => pedirAdmin(`/encuestas/${id}/resultados`),
    borrarRespuestas: (id) => pedirAdmin(`/encuestas/${id}/respuestas`, { method: 'DELETE' }),

    // Rutinas (por fecha y nivel)
    rutinas: (desde, hasta) =>
      pedirAdmin(`/rutinas?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`),
    obtenerRutina: (id) => pedirAdmin(`/rutinas/${id}`),
    crearRutina: (datos) => pedirAdmin('/rutinas', conJson('POST', datos)),
    guardarRutina: (id, datos) => pedirAdmin(`/rutinas/${id}`, conJson('PUT', datos)),
    eliminarRutina: (id) => pedirAdmin(`/rutinas/${id}`, { method: 'DELETE' }),
    // { desde, hacia, niveles, reemplazar } -> { copiadas, reemplazadas }
    copiarSemana: (datos) => pedirAdmin('/rutinas/copiar-semana', conJson('POST', datos)),

    // Eventos y equipos
    eventos: () => pedirAdmin('/eventos'),
    crearEvento: (datos) => pedirAdmin('/eventos', conJson('POST', datos)),
    guardarEvento: (slug, datos) => pedirAdmin(`/eventos/${slugSeguro(slug)}`, conJson('PUT', datos)),
    cambiarRegistroEvento: (slug, abierto) =>
      pedirAdmin(`/eventos/${slugSeguro(slug)}/registro`, conJson('PATCH', { registro_abierto: abierto })),
    tablero: (slug) => pedirAdmin(`/eventos/${slugSeguro(slug)}/tablero`),
    agregarPersona: (slug, datos) =>
      pedirAdmin(`/eventos/${slugSeguro(slug)}/inscripciones`, conJson('POST', datos)),
    moverPersona: (id, ubicacion) =>
      pedirAdmin(`/inscripciones/${id}`, conJson('PATCH', { ubicacion })),
    quitarPersona: (id) => pedirAdmin(`/inscripciones/${id}`, { method: 'DELETE' }),
    crearEquipo: (slug, nombre) =>
      pedirAdmin(`/eventos/${slugSeguro(slug)}/equipos`, conJson('POST', { nombre })),
    renombrarEquipo: (id, nombre) => pedirAdmin(`/equipos/${id}`, conJson('PATCH', { nombre })),
    eliminarEquipo: (id) => pedirAdmin(`/equipos/${id}`, { method: 'DELETE' }),
  },
};
