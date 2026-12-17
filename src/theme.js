// Tema de PrimeVue: partimos de "Aura" y cambiamos el color principal
// por el azul marino de actiVida (el del cartel del Rally).
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

export const ActividaPreset = definePreset(Aura, {
  semantic: {
    // Escala del 50 (más claro) al 950 (más oscuro). El 500 es el color "principal".
    primary: {
      50: '#eef3fa',
      100: '#d4e0f1',
      200: '#a9c1e3',
      300: '#7a9dd0',
      400: '#4a74b4',
      500: '#17407a',
      600: '#143869',
      700: '#112f58',
      800: '#0d2546',
      900: '#0a1c35',
      950: '#061224',
    },
    colorScheme: {
      // Modo oscuro: grises con un toque del azul noche de actiVida (en lugar del gris neutro de Aura)
      // y el azul principal más claro, para que se lea sobre fondo oscuro.
      dark: {
        surface: {
          0: '#ffffff',
          50: '#eef2f8',
          100: '#d6deea',
          200: '#b0bdd1',
          300: '#8796b0',
          400: '#65758f',
          500: '#4a5872',
          600: '#334058',
          700: '#253148',
          800: '#1a2538',
          900: '#111b2b',
          950: '#0a111e',
        },
        primary: {
          color: '{primary.300}',
          contrastColor: '{surface.950}',
          hoverColor: '{primary.200}',
          activeColor: '{primary.100}',
        },
        highlight: {
          background: 'color-mix(in srgb, {primary.300}, transparent 84%)',
          focusBackground: 'color-mix(in srgb, {primary.300}, transparent 76%)',
          color: 'rgba(255,255,255,.87)',
          focusColor: 'rgba(255,255,255,.87)',
        },
      },
    },
  },
});
