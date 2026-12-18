// Punto de entrada de la app Vue.
import { createApp } from 'vue';
import PrimeVue from 'primevue/config';
import ConfirmationService from 'primevue/confirmationservice';
import ToastService from 'primevue/toastservice';
import 'primeicons/primeicons.css';

import App from './App.vue';
import router from './router/index.js';
import { ActividaPreset } from './theme.js';
import { localeEs } from './locale-es.js';
// Tailwind (tema y utilidades, sin reiniciar estilos) antes de los estilos propios
import './estilos/tailwind.css';
import './style.css';
// Evaluaciones ATP 360 en modo oscuro (diseño de la presentación de ATP)
import './estilos/axom.css';
// Aplica el modo claro/oscuro guardado antes de pintar la app
import './services/tema.js';

createApp(App)
  .use(router)
  .use(PrimeVue, {
    theme: {
      preset: ActividaPreset,
      // Modo oscuro cuando <html> tiene la clase .modo-oscuro (la pone services/tema.js)
      options: { darkModeSelector: '.modo-oscuro' },
    },
    // Calendarios, botones y textos de accesibilidad de PrimeVue en español
    locale: localeEs,
  })
  // Permite usar useConfirm() para los diálogos de "¿Estás segura?"
  .use(ConfirmationService)
  // Permite usar useToast() para avisos flotantes (por ejemplo, errores al guardar)
  .use(ToastService)
  .mount('#app');
