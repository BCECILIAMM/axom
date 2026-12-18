<script setup>
// Enlace para regresar a la pantalla anterior ("Volver al calendario", "Volver a los retos"...).
// Es una pastilla blanca con la flecha en un círculo; al pasar el mouse la flecha
// se asoma hacia la izquierda, como invitando a regresar.
//
// Uso:  <EnlaceVolver :to="{ name: 'rutinas' }">Volver al calendario</EnlaceVolver>
defineProps({
  to: { type: [Object, String], required: true },
});
</script>

<template>
  <RouterLink :to="to" class="enlace-volver">
    <span class="flecha" aria-hidden="true"><i class="pi pi-arrow-left" /></span>
    <span class="texto"><slot /></span>
  </RouterLink>
</template>

<style scoped>
/* Enlace para regresar: texto con flecha, sin cápsula ni sombra (no compite con el título) */
.enlace-volver {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  width: fit-content;
  max-width: 100%;
  min-height: 44px;
  padding: 0 0.25rem;
  border-radius: var(--radio-chico);
  color: var(--p-text-muted-color);
  font-size: 0.875rem;
  font-weight: 600;
  text-decoration: none;
  transition: color 150ms ease;
}
.flecha {
  flex: none;
  display: grid;
  place-items: center;
}
.flecha .pi {
  font-size: 0.8rem;
  transition: transform 160ms var(--ease-out);
}
.texto {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.enlace-volver:focus-visible {
  color: var(--p-primary-color);
}
@media (hover: hover) and (pointer: fine) {
  .enlace-volver:hover {
    color: var(--p-primary-color);
  }
  .enlace-volver:hover .flecha .pi {
    transform: translateX(-3px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .flecha .pi {
    transition: none;
  }
}
</style>
