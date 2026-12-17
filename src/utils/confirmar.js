// Pregunta antes de borrar o cambiar algo, con el diálogo de PrimeVue (ConfirmDialog de App.vue).
// Devuelve una promesa: true = sí, hacerlo; false = cancelar (también al cerrar con la X o Esc).
//
//   const confirm = useConfirm();
//   if (!(await confirmar(confirm, { titulo: 'Quitar fila', mensaje: '¿Quitar la fila 3?', boton: 'Quitar' }))) return;
//
// peligro = true (borrar): botón rojo e icono de advertencia. Para guardar o cambiar: peligro: false.
// El foco empieza en «Cancelar», para que un Enter sin querer no borre nada.
export function confirmar(confirm, { titulo, mensaje, boton = 'Eliminar', peligro = true, icono } = {}) {
  return new Promise((resolver) => {
    confirm.require({
      header: titulo,
      message: mensaje,
      icon: icono ?? (peligro ? 'pi pi-exclamation-triangle' : 'pi pi-question-circle'),
      rejectProps: { label: 'Cancelar', severity: 'secondary', outlined: true },
      acceptProps: { label: boton, severity: peligro ? 'danger' : undefined },
      defaultFocus: 'reject',
      accept: () => resolver(true),
      reject: () => resolver(false),
      onHide: () => resolver(false),
    });
  });
}
