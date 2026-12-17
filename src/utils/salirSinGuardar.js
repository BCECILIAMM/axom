// Pregunta "¿Salir sin guardar?" con el diálogo de PrimeVue (ConfirmDialog),
// en lugar del cuadro gris del navegador (window.confirm).
//
// Devuelve una promesa: true = salir y perder los cambios, false = quedarse.
// Se usa dentro de onBeforeRouteLeave, que espera la respuesta antes de cambiar de pantalla:
//
//   const confirm = useConfirm();
//   onBeforeRouteLeave(() => hayCambios.value ? preguntarSalirSinGuardar(confirm, 'la rutina') : true);
//
// Nota: al CERRAR o RECARGAR la pestaña el navegador siempre muestra su propio aviso
// (por seguridad no se puede cambiar); este diálogo es para moverse dentro del Monitor.
export function preguntarSalirSinGuardar(confirm, que = 'esta página') {
  return new Promise((resolver) => {
    let respondio = false;
    const responder = (valor) => {
      if (respondio) return;
      respondio = true;
      resolver(valor);
    };

    confirm.require({
      header: 'Tienes cambios sin guardar',
      message: `Si sales ahora, se perderán los cambios que hiciste en ${que}.`,
      icon: 'pi pi-exclamation-triangle',
      // "Seguir editando" es lo más seguro: va primero y es el botón destacado.
      rejectProps: { label: 'Salir sin guardar', severity: 'danger', text: true },
      acceptProps: { label: 'Seguir editando', icon: 'pi pi-pencil' },
      defaultFocus: 'accept',
      accept: () => responder(false), // se queda
      reject: () => responder(true), // sale
      onHide: () => responder(false), // cerró con la X o con Esc: se queda
    });
  });
}
