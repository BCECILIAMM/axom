// Tema de PrimeVue: partimos de "Aura" y lo pasamos a la marca AXOM.
//
// Reglas de color (para que todo el Monitor hable el mismo idioma):
//   - Morado (la «O» del logo): solo para lo que se puede tocar o lo elegido
//     (botones, enlaces, foco, fila o pestaña seleccionada).
//   - Dorado (la neurona): solo para datos que importan (umbral, calificaciones).
//     Vive en estilos/axom.css, no en este tema.
//   - Todo lo demás, grises neutros: ni azulados (los de Aura) ni morados.
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

export const ActividaPreset = definePreset(Aura, {
  semantic: {
    // Escala del 50 (más claro) al 950 (más oscuro). El 600 es el morado del logo.
    primary: {
      50: '#f5f1fe',
      100: '#ebe3fd',
      200: '#d7c7fb',
      300: '#b89cf7',
      400: '#9466f0',
      500: '#7537e6',
      600: '#5b21d6',
      700: '#4c1bb4',
      800: '#3d1691',
      900: '#2f1170',
      950: '#1c0a45',
    },
    colorScheme: {
      light: {
        // Grises cálidos y neutros, como el papel; nada de gris azulado
        surface: {
          0: '#ffffff',
          50: '#f7f7f5',
          100: '#efeeeb',
          200: '#e2e1dd',
          300: '#cac8c3',
          400: '#a3a19b',
          500: '#7c7a75',
          600: '#5e5c58',
          700: '#46443f',
          800: '#2e2d2a',
          900: '#1d1c1a',
          950: '#121211',
        },
        primary: {
          color: '{primary.600}',
          contrastColor: '#ffffff',
          hoverColor: '{primary.700}',
          activeColor: '{primary.800}',
        },
        highlight: {
          background: '{primary.50}',
          focusBackground: '{primary.100}',
          color: '{primary.700}',
          focusColor: '{primary.800}',
        },
      },
      // Modo oscuro («noche»): carbón violáceo, no negro; el morado, más claro para leerse
      dark: {
        // Noche AXOM: carbón con un leve tinte violeta (no negro puro). Las tarjetas (900)
        // quedan un paso más claras que el fondo de la página (950) para separarse sin sombras.
        surface: {
          0: '#ffffff',
          50: '#f2f1f6',
          100: '#e3e2ea',
          200: '#c9c7d3',
          300: '#a9a7b4',
          400: '#84828f',
          500: '#63616d',
          600: '#4a4854',
          700: '#3a3843',
          800: '#2b2a33',
          900: '#211f28',
          950: '#18171e',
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
