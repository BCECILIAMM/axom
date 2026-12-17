<script setup>
// Registrar un nuevo usuario desde el Monitor (lo abre cualquier cuenta con sesión).
// Usa el mismo registro público de la pantalla de Entrar, pero NO cambia la sesión:
// el token que devuelve el servidor se ignora y quien registra sigue con su cuenta.
// La cuenta nueva entra como coach con Evaluaciones AXOM; la administradora
// le puede dar más permisos en Usuarios.
import { ref, computed } from 'vue';
import Card from 'primevue/card';
import InputText from 'primevue/inputtext';
import Password from 'primevue/password';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';
import Button from 'primevue/button';
import Message from 'primevue/message';
import { useToast } from 'primevue/usetoast';
import { api } from '../services/api.js';
import EnlaceVolver from '../components/EnlaceVolver.vue';

const LARGO_MINIMO = 10; // igual que en el backend
const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const toast = useToast();
const nombre = ref('');
const correo = ref('');
const clave = ref('');
const guardando = ref(false);
const error = ref('');

const listo = computed(
  () =>
    nombre.value.trim().length >= 3 &&
    CORREO_VALIDO.test(correo.value.trim()) &&
    clave.value.length >= LARGO_MINIMO &&
    !guardando.value
);

async function registrar() {
  if (!listo.value) return;
  guardando.value = true;
  error.value = '';
  try {
    const datos = { nombre: nombre.value.trim(), correo: correo.value.trim(), clave: clave.value };
    // Se ignora el token: la sesión actual sigue igual.
    await api.auth.registrar(datos);
    toast.add({
      severity: 'success',
      summary: 'Listo',
      detail: `Usuario registrado: ${datos.nombre} (${datos.correo})`,
      life: 5000,
    });
    nombre.value = correo.value = clave.value = '';
  } catch (e) {
    error.value = e.message;
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <section class="registro">
    <EnlaceVolver :to="{ name: 'home' }">Regresar al inicio</EnlaceVolver>

    <header class="encabezado">
      <h1><i class="pi pi-user-plus" aria-hidden="true" /> Registrar un nuevo usuario</h1>
      <p>La cuenta nueva entra como coach con Evaluaciones AXOM. La administradora puede darle más permisos en Usuarios.</p>
    </header>

    <Card>
      <template #content>
        <form class="formulario" @submit.prevent="registrar">
          <label for="nuevo-nombre" class="etiqueta">Nombre completo</label>
          <IconField>
            <InputIcon class="pi pi-user" />
            <InputText id="nuevo-nombre" v-model="nombre" autocomplete="off" maxlength="100" placeholder="Ej. Ana López García" fluid />
          </IconField>

          <label for="nuevo-correo" class="etiqueta">Correo</label>
          <IconField>
            <InputIcon class="pi pi-envelope" />
            <InputText
              id="nuevo-correo"
              v-model="correo"
              type="email"
              inputmode="email"
              autocomplete="off"
              placeholder="tucorreo@ejemplo.com"
              fluid
            />
          </IconField>

          <label for="nuevo-clave" class="etiqueta">Contraseña</label>
          <IconField>
            <InputIcon class="pi pi-lock" />
            <Password
              v-model="clave"
              input-id="nuevo-clave"
              :feedback="false"
              toggle-mask
              autocomplete="new-password"
              placeholder="Mínimo 10 caracteres"
              fluid
            />
          </IconField>

          <Message v-if="error" severity="error" size="small">{{ error }}</Message>

          <Button
            type="submit"
            label="Registrar usuario"
            icon="pi pi-user-plus"
            :loading="guardando"
            :disabled="!listo"
            fluid
            class="boton"
          />
        </form>
      </template>
    </Card>
  </section>
</template>

<style scoped>
.registro {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 560px;
  margin: 0 auto;
}
.encabezado h1 {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0 0 0.35rem;
  color: var(--p-text-color);
}
.encabezado h1 .pi {
  font-size: 1.3rem;
  color: #9b30ff;
}
.encabezado p {
  margin: 0;
  color: var(--p-text-muted-color);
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
  background: linear-gradient(100deg, #9b30ff, #5b21d6);
  box-shadow: 0 10px 24px rgb(91 33 214 / 0.28);
  color: #ffffff;
}
.boton:not(:disabled):hover {
  background: linear-gradient(100deg, #a64bff, #4f1bc0);
}
.formulario :deep(.p-inputtext:enabled:focus) {
  border-color: #9b30ff;
  box-shadow: 0 0 0 3px rgb(155 48 255 / 0.15);
}
</style>
