// Formato de fechas de eventos, siempre en hora de Ciudad de México.

// "Sábado, 17 de octubre · 7:30 a.m."
export function fechaEvento(fechaIso, { incluirAnio = false } = {}) {
  if (!fechaIso) return '';
  const fecha = new Date(fechaIso);
  const zona = { timeZone: 'America/Mexico_City' };
  const dia = fecha.toLocaleDateString('es-MX', {
    ...zona,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: incluirAnio ? 'numeric' : undefined,
  });
  const hora = fecha.toLocaleTimeString('es-MX', { ...zona, hour: 'numeric', minute: '2-digit' });
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} · ${hora}`;
}

// "24 oct, 10:35 a.m." (para respuestas de encuestas)
export function fechaHora(fechaIso) {
  if (!fechaIso) return '';
  return new Date(fechaIso).toLocaleString('es-MX', {
    timeZone: 'America/Mexico_City',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}
