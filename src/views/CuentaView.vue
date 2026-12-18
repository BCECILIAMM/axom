<script setup>
// Mi cuenta: mis datos y cambiar mi contraseña.
// Al cambiarla, se cierran mis sesiones abiertas en otros dispositivos.
import { ref, computed } from 'vue';
import Card from 'primevue/card';
import Password from 'primevue/password';
import IconField from 'primevue/iconfield';
import InputIcon from 'primevue/inputicon';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Tag from 'primevue/tag';
import { useToast } from 'primevue/usetoast';
import { api } from '../services/api.js';
import { sesion, nombreRol, puede } from '../services/sesion.js';
import { MODULOS } from '../modulos.js';
import EnlaceVolver from '../components/EnlaceVolver.vue';

// Los módulos que le dio la administradora (ella, todos)
const misModulos = computed(() => MODULOS.filter((m) => puede(m.id)));

const LARGO_MINIMO = 10; // igual que en el backend

const toast = useToast();
const actual = ref('');
const nueva = ref('');
const repetida = ref('');
const guardando = ref(false);
const error = ref('');

const problema = computed(() => {
  if (nueva.value && nueva.value.length < LARGO_MINIMO) return `Debe tener al menos ${LARGO_MINIMO} caracteres.`;
  if (repetida.value && nueva.value !== repetida.value) return 'Las contraseñas nuevas no coinciden.';
  return '';
});
const puedeGuardar = computed(
  () => actual.value && nueva.value.length >= LARGO_MINIMO && nueva.value === repetida.value && !guardando.value
);

async function cambiar() {
  if (!puedeGuardar.value) return;
  guardando.value = true;
  error.value = '';
  try {
    await api.auth.cambiarClave(actual.value, nueva.value);
    actual.value = nueva.value = repetida.value = '';
    toast.add({
      severity: 'success',
      summary: 'Contraseña cambiada',
      detail: 'Se cerraron tus sesiones en otros dispositivos.',
      life: 4000,
    });
  } catch (e) {
    error.value = e.message;
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <section class="cuenta">
    <EnlaceVolver :to="{ name: 'home' }">Regresar al inicio</EnlaceVolver>
    <h1>Mi cuenta</h1>

    <Card>
      <template #content>
        <dl class="datos">
          <div><dt>Nombre</dt><dd>{{ sesion.usuario?.nombre }}</dd></div>
          <div><dt>Correo</dt><dd>{{ sesion.usuario?.correo }}</dd></div>
          <div>
            <dt>Rol</dt>
            <dd>
              <Tag
                :value="nombreRol(sesion.usuario)"
                :severity="sesion.usuario?.rol === 'admin' ? 'info' : 'secondary'"
                rounded
              />
            </dd>
          </div>
          <div>
            <dt>Puedes ver</dt>
            <dd>
              <ul v-if="misModulos.length" class="mis-modulos">
                <li v-for="m in misModulos" :key="m.id"><i :class="m.icono" aria-hidden="true" /> {{ m.titulo }}</li>
              </ul>
              <span v-else class="sin-modulos">Todavía ningún módulo. Pídele acceso a la administradora.</span>
            </dd>
          </div>
        </dl>
      </template>
    </Card>

    <Card>
      <template #title>Cambiar contraseña</template>
      <template #content>
        <form class="formulario" @submit.prevent="cambiar">
          <label for="actual" class="etiqueta">Contraseña actual</label>
          <IconField>
            <InputIcon class="pi pi-lock" />
            <Password v-model="actual" input-id="actual" :feedback="false" toggle-mask autocomplete="current-password" fluid />
          </IconField>

          <label for="nueva" class="etiqueta">Contraseña nueva (mínimo {{ LARGO_MINIMO }} caracteres)</label>
          <IconField>
            <InputIcon class="pi pi-key" />
            <Password
              v-model="nueva"
              input-id="nueva"
              toggle-mask
              autocomplete="new-password"
              prompt-label="Elige una contraseña larga"
              fluid
            />
          </IconField>

          <label for="repetida" class="etiqueta">Repite la contraseña nueva</label>
          <IconField>
            <InputIcon class="pi pi-key" />
            <Password v-model="repetida" input-id="repetida" :feedback="false" toggle-mask autocomplete="new-password" fluid />
          </IconField>

          <Message v-if="problema" severity="warn" size="small">{{ problema }}</Message>
          <Message v-if="error" severity="error" size="small">{{ error }}</Message>

          <Button type="submit" label="Cambiar contraseña" icon="pi pi-key" :loading="guardando" :disabled="!puedeGuardar" class="boton" />
        </form>
      </template>
    </Card>
  </section>
</template>

<style scoped>
.cuenta {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 560px;
  margin: 0 auto;
}
h1 {
  margin: 0;
  font-size: clamp(2rem, 4vw, 2.75rem);
  color: var(--p-text-color);
}
.datos {
  display: grid;
  gap: 0.75rem;
  margin: 0;
}
.datos div {
  display: grid;
  grid-template-columns: 6rem 1fr;
  align-items: center;
}
.datos dt {
  font-weight: 600;
  color: var(--p-text-muted-color);
}
.datos dd {
  margin: 0;
}
.formulario {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.etiqueta {
  margin-top: 0.25rem;
  font-size: 0.9rem;
  font-weight: 600;
}
.boton {
  align-self: flex-start;
  margin-top: 0.5rem;
}
.mis-modulos {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.mis-modulos .pi {
  margin-right: 0.2rem;
  color: var(--p-primary-color);
  font-size: 0.85rem;
}
.sin-modulos {
  color: var(--p-text-muted-color);
}
</style>
