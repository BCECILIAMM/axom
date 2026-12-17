// Modo claro / oscuro del Monitor.
//
// - Se guarda en este navegador (localStorage 'activida-tema'). Si nunca se ha elegido,
//   se usa el del sistema (Windows / celular).
// - El modo oscuro es la clase .modo-oscuro en <html>: PrimeVue la usa para sus componentes
//   (darkModeSelector en main.js) y nuestras vistas para sus propios colores.
// - Las páginas públicas (entrar, registro de corredores) siempre se ven en claro.
// - Al cambiar, el modo nuevo se abre en círculo desde el botón (View Transitions);
//   si el navegador no lo soporta o la persona pidió menos movimiento, cambia con un fundido suave.
import { ref } from 'vue';

const CLAVE = 'activida-tema';

function temaInicial() {
  try {
    const guardado = localStorage.getItem(CLAVE);
    if (guardado === 'claro' || guardado === 'oscuro') return guardado;
  } catch {
    // sin localStorage (modo privado estricto): se usa el del sistema
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
}

export const tema = ref(temaInicial());
let paginaPublica = false;

function aplicar() {
  document.documentElement.classList.toggle('modo-oscuro', tema.value === 'oscuro' && !paginaPublica);
  document.documentElement.style.colorScheme = tema.value === 'oscuro' && !paginaPublica ? 'dark' : 'light';
}
aplicar();

// App.vue avisa en cada cambio de pantalla si la página es pública.
export function marcarPaginaPublica(publica) {
  paginaPublica = Boolean(publica);
  aplicar();
}

const pideMenosMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// evento: el clic en el botón, para que el círculo salga de ahí.
export function alternarTema(evento) {
  const nuevo = tema.value === 'oscuro' ? 'claro' : 'oscuro';
  const cambiar = () => {
    tema.value = nuevo;
    try {
      localStorage.setItem(CLAVE, nuevo);
    } catch {
      // no se pudo guardar: igual cambia mientras la pestaña esté abierta
    }
    aplicar();
  };

  if (pideMenosMovimiento()) return cambiar();

  if (!document.startViewTransition) {
    // Fundido suave de colores (ver .tema-cambiando en style.css)
    document.documentElement.classList.add('tema-cambiando');
    cambiar();
    setTimeout(() => document.documentElement.classList.remove('tema-cambiando'), 450);
    return;
  }

  // Círculo que crece desde el botón hasta cubrir toda la pantalla
  const caja = evento?.currentTarget?.getBoundingClientRect?.();
  const x = caja ? caja.left + caja.width / 2 : window.innerWidth - 40;
  const y = caja ? caja.top + caja.height / 2 : 30;
  const radio = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  document.documentElement.classList.add('tema-circulo');
  const transicion = document.startViewTransition(cambiar);
  transicion.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radio}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' }
      );
    })
    .catch(() => {});
  transicion.finished.finally(() => document.documentElement.classList.remove('tema-circulo'));
}
