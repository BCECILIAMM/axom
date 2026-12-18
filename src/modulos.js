// Módulos del Monitor AXOM (copia separada del Monitor actiVida; por ahora comparte la base de datos).
// De esta lista salen las tarjetas de Inicio, el menú y las páginas "en construcción".
// Cuando un módulo esté listo: cambia su `estado` a 'activo' y su `ruta` a la vista real.
//
// ORDEN: de lo más general a lo más específico.
//   1. Personas        -> quiénes son (corredores) y cómo se agrupan (niveles)
//   2. Entrenamiento   -> qué hacen (rutinas) y si lo hicieron (seguimiento)
//   3. Comunidad       -> lo que se vive juntos: eventos, el reto del mes, encuestas
//   4. App             -> lo que se publica en la app de los corredores
// `acento` es el color de cada módulo (tarjetas de Inicio y menú).

// Los enlaces antiguos sin slug todavía abren el Rally.
export const EVENTO_ACTUAL = 'rally-10-anios';

export const GRUPOS = [
  { id: 'personas', titulo: 'Atletas', icono: 'pi pi-users' },
  { id: 'evaluacion', titulo: 'Evaluación', icono: 'pi pi-chart-scatter' },
];

export const MODULOS = [
  {
    id: 'corredores',
    grupo: 'personas',
    titulo: 'Atletas AXOM',
    icono: 'pi pi-users',
    acento: '#5b21d6',
    estado: 'activo',
    ruta: { name: 'corredores' },
    descripcion: 'Atletas con la etiqueta AXOM y su organización.',
    puntos: [
      'Datos y WhatsApp de cada corredor',
      'Historial de eventos de cada persona',
      'Seguimiento de avance en kilómetros',
    ],
  },
  {
    id: 'evaluaciones',
    grupo: 'evaluacion',
    titulo: 'Evaluaciones AXOM',
    icono: 'pi pi-chart-scatter',
    acento: '#5b21d6',
    estado: 'activo',
    ruta: { name: 'evaluaciones' },
    descripcion: 'Lactato, fuerza y técnica de cada atleta.',
    puntos: [
      'Prueba de lactato con su curva y sus zonas',
      'Fuerza (Strengthouse) y técnica de carrera',
      'Tabla del grupo para comparar a todos',
    ],
  },];

// Lo único que se le puede dar a un socio (ATP, Tricalido): los demás módulos no separan
// los datos por organización. Igual que MODULOS_SOCIO en backend/src/services/permisos.js.
export const MODULOS_SOCIO = ['evaluaciones'];

export const buscarModulo = (id) => MODULOS.find((m) => m.id === id);
export const grupoDe = (id) => GRUPOS.find((g) => g.id === id);
