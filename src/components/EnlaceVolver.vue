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
.enlace-volver {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  width: fit-content;
  max-width: 100%;
  padding: 0.3rem 0.95rem 0.3rem 0.3rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 999px;
  background: color-mix(in srgb, var(--p-content-background) 85%, transparent);
  box-shadow: 0 1px 2px rgb(11 42 82 / 0.06);
  color: var(--p-text-color);
  font-size: 0.875rem;
  font-weight: 600;
  text-decoration: none;
  transition: border-color 200ms ease, box-shadow 200ms ease, color 200ms ease, background-color 200ms ease;
}
.flecha {
  flex: none;
  display: grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 50%;
  background: var(--fondo-suave);
  color: var(--p-primary-color);
  transition: background-color 200ms ease, color 200ms ease;
}
.flecha .pi {
  font-size: 0.75rem;
  transition: transform 250ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.texto {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.enlace-volver:hover,
.enlace-volver:focus-visible {
  border-color: var(--borde-suave);
  background: var(--p-content-background);
  box-shadow: 0 6px 16px -8px rgb(11 42 82 / 0.35);
  color: var(--p-primary-color);
}
.enlace-volver:hover .flecha,
.enlace-volver:focus-visible .flecha {
  background: var(--p-primary-color);
  color: white;
}
.enlace-volver:hover .flecha .pi,
.enlace-volver:focus-visible .flecha .pi {
  transform: translateX(-3px);
}
.enlace-volver:focus-visible {
  outline: 3px solid var(--borde-suave);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .enlace-volver,
  .flecha,
  .flecha .pi {
    transition: none;
  }
}
</style>
