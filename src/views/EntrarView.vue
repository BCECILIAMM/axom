<script setup>
// Pantalla para iniciar sesión en el Monitor (correo + contraseña).
// Diseño: a la izquierda un panel negro liso con el logo, el lema y una gráfica de lactato
// dibujada en SVG (plana: sin inclinación, sombras ni brillos); la firma dorado → morado abajo;
// a la derecha el formulario. En celular, el panel queda arriba y el formulario abajo.
// Al entrar, regresa a la página que se quería abrir (?volver=/rutinas, por ejemplo).
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import InputText from 'primevue/inputtext';
import Password from 'primevue/password';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';
import Button from 'primevue/button';
import Message from 'primevue/message';
import { api } from '../services/api.js';
import { iniciarSesion } from '../services/sesion.js';
import logoBlanco from '../assets/marca/axom-oscuro.png';

const route = useRoute();
const router = useRouter();

const correo = ref('');
const clave = ref('');
const entrando = ref(false);
const error = ref('');
// Crear cuenta SOLO con invitación: la administradora manda un enlace /entrar?invitacion=<código>
// para un correo concreto (un solo uso, vence en 48 horas). Sin enlace no hay forma de registrarse.
const codigoInvitacion = typeof route.query.invitacion === 'string' ? route.query.invitacion : '';
const registrando = ref(false);
const invitacion = ref(null); // { nombre, correo, rol, organizacion }
const revisandoInvitacion = ref(Boolean(codigoInvitacion));
const nombre = ref('');
const listo = computed(() =>
  registrando.value
    ? nombre.value.trim().length >= 3 && clave.value.length >= 10
    : correo.value.trim() && clave.value
);

onMounted(async () => {
  if (!codigoInvitacion) return;
  try {
    invitacion.value = await api.auth.invitacion(codigoInvitacion);
    correo.value = invitacion.value.correo;
    nombre.value = invitacion.value.nombre ?? '';
    registrando.value = true;
  } catch (e) {
    error.value = e.message;
  } finally {
    revisandoInvitacion.value = false;
  }
});

// Quien ya tiene cuenta puede ignorar la invitación y entrar normal.
function entrarSinInvitacion() {
  registrando.value = false;
  error.value = '';
  router.replace({ name: 'entrar', query: route.query.volver ? { volver: route.query.volver } : {} });
}

// Lo que hace el Monitor (se muestra en el panel de la marca)
const pilares = [
  { icono: 'pi pi-users', texto: 'Atletas AXOM' },
  { icono: 'pi pi-chart-scatter', texto: 'Lactato y zonas' },
  { icono: 'pi pi-bolt', texto: 'Fuerza y técnica' },
];

// Solo aceptamos destinos internos ("/algo"), nunca un link a otro sitio.
function destino() {
  const volver = route.query.volver;
  return typeof volver === 'string' && volver.startsWith('/') && !volver.startsWith('//') ? volver : '/';
}

async function entrar() {
  if (!listo.value || entrando.value) return;
  entrando.value = true;
  error.value = '';
  try {
    const { token, usuario } = registrando.value
      ? await api.auth.registrar({ codigo: codigoInvitacion, nombre: nombre.value, clave: clave.value })
      : await api.auth.entrar(correo.value, clave.value);
    iniciarSesion(token, usuario);
    router.replace(destino());
  } catch (e) {
    error.value = e.message;
    clave.value = '';
  } finally {
    entrando.value = false;
  }
}
</script>

<template>
  <section class="entrar">
    <!-- ============ Panel de la marca ============ -->
    <aside class="marca">

      <div class="marca-contenido">
        <img :src="logoBlanco" alt="AXOM" class="logo-blanco" width="300" height="108" style="height:auto" />

        <div class="mensaje">
          <h1 class="lema">
            <em>Fuerza</em> + resistencia<br />
            + <em>ciencia</em>.
          </h1>
        </div>

        <!-- Tarjeta de análisis: prueba de lactato con zonas, umbral y fuerza (decorativa) -->
        <svg class="analisis" viewBox="0 0 420 300" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="axom-curva" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#f2d77c" />
              <stop offset="50%" stop-color="#d9ad45" />
              <stop offset="100%" stop-color="#9b30ff" />
            </linearGradient>
            <linearGradient id="axom-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#9b30ff" stop-opacity="0.35" />
              <stop offset="100%" stop-color="#9b30ff" stop-opacity="0" />
            </linearGradient>
            <linearGradient id="axom-barra" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stop-color="#5b21d6" />
              <stop offset="100%" stop-color="#b98aff" />
            </linearGradient>
          </defs>

          <rect class="tarjeta" x="1" y="1" width="418" height="298" rx="12" />
          <text class="titulo-tarjeta" x="24" y="36">PRUEBA DE LACTATO</text>
          <text class="dato" x="396" y="36" text-anchor="end">Umbral 4:35 /km</text>

          <g class="zonas">
            <rect class="z z1" x="24" y="56" width="62" height="160" />
            <rect class="z z2" x="86" y="56" width="70" height="160" />
            <rect class="z z3" x="156" y="56" width="58" height="160" />
            <rect class="z z4" x="214" y="56" width="52" height="160" />
            <rect class="z z5" x="266" y="56" width="62" height="160" />
            <text x="55" y="232">Z1</text>
            <text x="121" y="232">Z2</text>
            <text x="185" y="232">Z3</text>
            <text x="240" y="232">Z4</text>
            <text x="297" y="232">Z5</text>
          </g>

          <line class="umbral" x1="240" y1="56" x2="240" y2="216" />
          <path class="area" fill="url(#axom-area)" d="M30 196 C 90 192, 150 186, 200 170 S 260 120, 322 66 L 322 216 L 30 216 Z" />
          <path class="curva" stroke="url(#axom-curva)" d="M30 196 C 90 192, 150 186, 200 170 S 260 120, 322 66" />

          <g class="puntos">
            <circle cx="30" cy="196" r="4" />
            <circle cx="92" cy="192" r="4" />
            <circle cx="150" cy="185" r="4" />
            <circle cx="200" cy="170" r="4" />
            <circle cx="280" cy="108" r="4" />
            <circle cx="322" cy="66" r="4" />
            <circle class="punto-umbral" cx="240" cy="146" r="6" />
          </g>

          <g class="fuerza">
            <text x="346" y="72">FUERZA</text>
            <rect x="348" y="150" width="12" height="66" rx="3" fill="url(#axom-barra)" />
            <rect x="366" y="120" width="12" height="96" rx="3" fill="url(#axom-barra)" />
            <rect x="384" y="96" width="12" height="120" rx="3" fill="url(#axom-barra)" />
          </g>
          <text class="pie" x="24" y="272">Resistencia · Fuerza · Técnica</text>
        </svg>

        <ul class="pilares">
          <li v-for="p in pilares" :key="p.texto"><i :class="p.icono" /> {{ p.texto }}</li>
        </ul>
      </div>
    </aside>

    <!-- ============ Formulario ============ -->
    <main class="lado-formulario">
      <div class="caja">
        <header class="saludo">
          <span class="etiqueta-monitor">Monitor AXOM</span>
          <h2>{{ registrando ? 'Crea tu cuenta' : 'Entra al Monitor' }}</h2>
          <p>
            {{ registrando ? 'Te invitaron al Monitor AXOM. Pon tu nombre y elige tu contraseña.' : 'Entra para ver a tus atletas y sus evaluaciones.' }}
          </p>
        </header>

        <Message v-if="route.query.vencida && !error" severity="info" size="small" class="aviso">
          Tu sesión terminó. Vuelve a iniciar sesión.
        </Message>

        <Message v-if="revisandoInvitacion" severity="secondary" size="small" class="aviso">
          Revisando tu invitación…
        </Message>

        <form class="formulario" @submit.prevent="entrar">
          <template v-if="registrando">
            <label for="nombre" class="etiqueta">Nombre completo</label>
            <IconField>
              <InputIcon class="pi pi-user" />
              <InputText id="nombre" v-model="nombre" autocomplete="name" maxlength="100" placeholder="Ej. Ana López García" fluid />
            </IconField>
          </template>

          <label for="correo" class="etiqueta">Correo</label>
          <IconField>
            <InputIcon class="pi pi-envelope" />
            <InputText
              id="correo"
              v-model="correo"
              type="email"
              autocomplete="username"
              inputmode="email"
              placeholder="tucorreo@ejemplo.com"
              :readonly="registrando"
              :autofocus="!codigoInvitacion"
              fluid
            />
          </IconField>

          <label for="clave" class="etiqueta">Contraseña</label>
          <IconField>
            <InputIcon class="pi pi-lock" />
            <Password
              v-model="clave"
              input-id="clave"
              :feedback="false"
              toggle-mask
              :autocomplete="registrando ? 'new-password' : 'current-password'"
              :placeholder="registrando ? 'Mínimo 10 caracteres' : 'Tu contraseña'"
              fluid
            />
          </IconField>
          <small v-if="registrando" class="pista-clave">Mínimo 10 caracteres.</small>

          <Message v-if="error" severity="error" size="small">{{ error }}</Message>

          <Button
            type="submit"
            :label="registrando ? 'Crear cuenta' : 'Entrar'"
            icon="pi pi-arrow-right"
            icon-pos="right"
            :loading="entrando"
            :disabled="!listo"
            fluid
            class="boton"
          />
        </form>

        <Button
          v-if="registrando"
          type="button"
          text
          fluid
          class="cambiar-modo"
          label="Ya tengo una cuenta"
          icon="pi pi-sign-in"
          @click="entrarSinInvitacion"
        />

        <template v-else>
          <p class="ayuda">
            <i class="pi pi-lock" />
            El Monitor es solo para el equipo AXOM. Para tener cuenta, pide una invitación a la administradora.
          </p>
          <p class="ayuda">
            <i class="pi pi-question-circle" />
            ¿Olvidaste tu contraseña? Pídele a la administradora del Monitor que te la restablezca.
          </p>
        </template>
      </div>
    </main>
  </section>
</template>

<style scoped>
/* Colores del logo de AXOM: dorado (la neurona), morado (la «O») y carbón */
.entrar {
  --oro-1: #c9952e;
  --oro-2: #f2d77c;
  --oro: #d9ad45;
  --morado-1: #9b30ff;
  --morado-2: #5b21d6;
  --morado-suave: #b98aff;
  --tinta: #1d1d1f;
  --firma: linear-gradient(90deg, var(--oro-1), var(--oro-2) 46%, var(--morado-1) 54%, var(--morado-2));
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  min-height: 100vh;
  background: #ffffff;
}
.marca {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  padding: clamp(2rem, 5vw, 4.5rem);
  background: #0b0b0c;
  color: #ffffff;
}
.marca::after { content: ''; position: absolute; inset: auto 0 0 0; height: 4px; background: var(--firma); }
.analisis {
  display: block; width: 100%; max-width: 460px; height: auto;
  pointer-events: none;
}
.analisis .tarjeta { fill: none; stroke: rgb(255 255 255 / 0.12); }
.analisis text { font-family: inherit; fill: rgb(255 255 255 / 0.55); font-size: 11px; font-weight: 600; letter-spacing: 0.06em; }
.analisis .titulo-tarjeta { fill: var(--oro-2); font-weight: 800; letter-spacing: 0.14em; }
.analisis .dato { fill: var(--morado-suave); font-weight: 700; }
.analisis .pie { fill: rgb(255 255 255 / 0.6); letter-spacing: 0.04em; }
.analisis .z { stroke: none; }
.analisis .z1 { fill: rgb(255 255 255 / 0.03); }
.analisis .z2 { fill: rgb(242 215 124 / 0.06); }
.analisis .z3 { fill: rgb(217 173 69 / 0.1); }
.analisis .z4 { fill: rgb(155 48 255 / 0.12); }
.analisis .z5 { fill: rgb(91 33 214 / 0.2); }
.analisis .zonas text { font-size: 10px; text-anchor: middle; fill: rgb(255 255 255 / 0.45); }
.analisis .umbral { stroke: var(--oro-2); stroke-width: 1.5; stroke-dasharray: 4 5; opacity: 0.8; }
.analisis .curva { fill: none; stroke-width: 4; stroke-linecap: round; stroke-dasharray: 420; stroke-dashoffset: 420; animation: trazar 1.2s 0.2s var(--ease-in-out) forwards; }
.analisis .puntos circle { fill: #0b0a0e; stroke: var(--oro-2); stroke-width: 2; }
.analisis .puntos .punto-umbral { fill: var(--oro); stroke: #ffffff; }
.analisis .fuerza text { fill: var(--morado-suave); font-size: 10px; font-weight: 800; }
@keyframes trazar { to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) {
  .analisis .curva { animation: none; stroke-dashoffset: 0; }
}

.marca-contenido {
  position: relative; /* por encima de la tarjeta y la cuadrícula */
  display: flex;
  flex-direction: column;
  gap: 2.25rem;
  max-width: 580px;
}
.logo-blanco {
  width: clamp(150px, 16vw, 210px);
  height: auto;
  margin: -1rem 0 -1.25rem -0.5rem; /* el archivo trae aire alrededor */
}
.hashtag {
  margin: 0 0 0.75rem;
  font-size: 0.85rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--oro);
}
.lema {
  margin: 0;
  font-family: var(--fuente-titulo);
  font-size: clamp(2.2rem, 4vw, 3.4rem);
  font-weight: 600;
  line-height: 1;
  text-transform: uppercase;
  letter-spacing: 0;
}
.lema em {
  font-style: italic;
  font-weight: 800;
  color: var(--oro-2);
}
.lema em:last-of-type {
  color: var(--morado-suave);
}
.pilares {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
  margin: 0;
  padding: 1.25rem 0 0;
  border-top: 1px solid rgb(255 255 255 / 0.12);
  list-style: none;
}
.pilares li {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: rgb(255 255 255 / 0.75);
  font-size: 0.9rem;
}
.pilares .pi {
  color: rgb(255 255 255 / 0.45);
  font-size: 0.85rem;
}

/* ---------------- Formulario ---------------- */
.lado-formulario {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2.5rem 1.5rem;
}
.caja {
  width: 100%;
  max-width: 380px;
}
.saludo {
  margin-bottom: 1.75rem;
}
.etiqueta-monitor {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: #8a6410;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.saludo h2 {
  margin: 0.5rem 0 0.35rem;
  font-size: 2.4rem;
  color: var(--tinta);
}
.saludo p {
  margin: 0;
  color: var(--p-text-muted-color);
}
.aviso {
  margin-bottom: 1rem;
}
.formulario {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.etiqueta {
  margin-top: 0.4rem;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--p-text-color);
}
.boton {
  margin-top: 1rem;
  padding-block: 0.75rem;
  border: none;
  background: var(--morado-2);
}
.boton:not(:disabled):hover {
  background: #4c1bb4;
}
.formulario :deep(.p-inputtext:enabled:focus) {
  border-color: var(--morado-1);
  box-shadow: 0 0 0 3px rgb(91 33 214 / 0.15);
}
.pista-clave {
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
}
.cambiar-modo {
  margin-top: 0.75rem;
  color: var(--morado-2);
}
.ayuda {
  display: flex;
  gap: 0.5rem;
  margin: 1.75rem 0 0;
  padding-top: 1.25rem;
  border-top: 1px solid var(--p-content-border-color);
  font-size: 0.85rem;
  color: var(--p-text-muted-color);
}
.ayuda .pi {
  margin-top: 0.15rem;
}

/* ---------------- Celular y tableta: panel arriba, formulario abajo ---------------- */
@media (max-width: 900px) {
  .entrar {
    grid-template-columns: 1fr;
  }
  .marca {
    padding: 2rem 1.5rem 3.5rem;
  }
  .marca-contenido {
    gap: 1.25rem;
  }
  .analisis {
    display: none;
  }
  .pilares {
    display: none; /* en pantallas chicas, directo al formulario */
  }
  .lado-formulario {
    /* posición + z-index: así la caja se pinta ENCIMA del panel oscuro (que también tiene posición) */
    position: relative;
    z-index: 1;
    align-items: flex-start;
    margin-top: -1.75rem; /* la caja "sube" sobre el panel oscuro */
    padding: 0 1rem 2rem;
  }
  .caja {
    padding: 1.75rem 1.5rem;
    border: 1px solid #e2e1dd;
    border-radius: var(--radio);
    background: #ffffff;
  }
  .saludo h2 {
    font-size: 1.5rem;
  }
}
</style>
