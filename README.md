# axom — Monitor de AXOM

Separado de `1-plataforma/administracion` (Monitor actiVida) el 16 dic 2026. Vue 3 + Vite + PrimeVue.

Módulos: **Atletas AXOM** y **Evaluaciones AXOM** (lactato, zonas, fuerza, técnica, avance), Usuarios (solo administradora) y Mi cuenta. Todas las cuentas ven la marca AXOM.

## Correr en local
```
npm install
npm run dev   # http://localhost:5373 (manda /api a axom-back en el 3100)
```
En producción, `VITE_API_URL` = URL pública de axom-back.

## Pendiente
- `views/HomeView.vue` y `views/CorredorView.vue` aún traen partes de actiVida (rutinas, km, eventos) que no se muestran; se pueden limpiar.
- La invitación a la app se hacía en «App de corredores» (actiVida); falta un botón propio en el perfil del atleta.
