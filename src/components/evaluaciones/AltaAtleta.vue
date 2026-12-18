<script setup>
// Dar de alta a un atleta AXOM sin salir de Inicio o de Evaluaciones.
// Nace con la etiqueta AXOM. No se pregunta organización: todos son de AXOM
// (si lo registra un socio, el servidor lo liga a su organización para que lo siga viendo).
// Uso: <AltaAtleta v-model:visible="mostrar" @creado="(atleta) => ..." />
import { ref, watch } from 'vue';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import { api } from '../../services/api.js';

const visible = defineModel('visible', { type: Boolean, default: false });
const emit = defineEmits(['creado']);

const nombre = ref('');
const whatsapp = ref('');
const guardando = ref(false);
const error = ref('');

watch(visible, (abierto) => {
  if (abierto) nombre.value = whatsapp.value = error.value = '';
});

async function guardar() {
  if (guardando.value || !nombre.value.trim()) return;
  guardando.value = true;
  error.value = '';
  try {
    const atleta = await api.admin.axom.crearAtleta({
      nombre: nombre.value.trim(),
      whatsapp: whatsapp.value.trim() || null,
    });
    visible.value = false;
    emit('creado', atleta);
  } catch (e) {
    if (e.status !== 401) error.value = e.message;
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    header="Registrar atleta"
    :style="{ width: 'min(26rem, 94vw)' }"
    :closable="!guardando"
    :close-on-escape="!guardando"
  >
    <form class="form-atleta" @submit.prevent="guardar">
      <div>
        <label for="atleta-nombre">Nombre completo</label>
        <InputText id="atleta-nombre" v-model="nombre" maxlength="120" autocomplete="off" placeholder="Ej. Ana López García" autofocus fluid />
      </div>
      <div>
        <label for="atleta-whatsapp">WhatsApp (opcional)</label>
        <InputText id="atleta-whatsapp" v-model="whatsapp" type="tel" maxlength="24" placeholder="10 dígitos" fluid />
      </div>
      <p class="nota">Queda con la etiqueta AXOM y ya puedes evaluarlo.</p>
      <Message v-if="error" severity="error">{{ error }}</Message>
      <div class="acciones">
        <Button type="button" label="Cancelar" severity="secondary" text :disabled="guardando" @click="visible = false" />
        <Button type="submit" label="Registrar" icon="pi pi-check" :loading="guardando" :disabled="!nombre.trim()" />
      </div>
    </form>
  </Dialog>
</template>

<style scoped>
.form-atleta { display: grid; gap: 1rem; }
.form-atleta label { display: block; margin-bottom: 0.35rem; font-weight: 600; font-size: 0.9rem; }
.nota { margin: 0; font-size: 0.85rem; color: var(--p-text-muted-color); }
.acciones { display: flex; justify-content: flex-end; gap: 0.5rem; }
</style>
