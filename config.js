// Conexión a Supabase (clave publicable: es segura en el navegador)
export const SUPABASE_URL = 'https://kvfhyzabjdlyzmuqwxiw.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_dwztqCN7cIlzSqiKkaZHKw_4j_1QOlZ';

// Descripción de cada tabla del modelo E-R (versión 2).
// pk: clave primaria (una o varias columnas). auto: la genera la base de datos.
// fk: clave foránea -> { table, key, show(fila) }
// derived: se rellena sola a partir de otra clave foránea (para claves compuestas)
const fk = (table, key, show) => ({ type: 'fk', ref: { table, key, show } });
const derived = (via, table, key, col) => ({ type: 'derived', from: { via, table, key, col } });
const showJugador = r => `${r.nombre} ${r.apellidos ?? ''} (${r.dni})`;
const showFase = r => `Fase ${r.orden} · plan ${r.id_plan}`;
const POSICIONES = ['colocador', 'opuesto', 'central', 'receptor', 'líbero'];
const NIVELES = ['bajo', 'medio', 'alto'];

export const TABLES = {
  deportista: {
    title: 'Jugadores', single: 'jugador', icon: '🏐',
    pk: ['dni'],
    fields: [
      { name: 'dni', label: 'DNI', type: 'text', required: true },
      { name: 'nombre', label: 'Nombre', type: 'text', required: true },
      { name: 'apellidos', label: 'Apellidos', type: 'text' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'anios_experiencia', label: 'Años de experiencia', type: 'number' },
      { name: 'fecha_nacimiento', label: 'Fecha de nacimiento', type: 'date' },
      { name: 'genero', label: 'Género', type: 'select', options: ['femenino', 'masculino', 'otro'] },
      { name: 'posicion', label: 'Posición (vóley)', type: 'select', options: POSICIONES },
      { name: 'altura', label: 'Altura (m)', type: 'number', step: '0.01' },
      { name: 'peso', label: 'Peso (kg)', type: 'number', step: '0.1' },
    ],
  },
  lesion: {
    title: 'Lesiones', single: 'lesión', icon: '🩹', rel: 'sufre',
    pk: ['dni', 'numero_lesion'],
    fields: [
      { name: 'dni', label: 'Jugador (sufre)', required: true, ...fk('deportista', 'dni', showJugador) },
      { name: 'numero_lesion', label: 'Nº lesión', type: 'number', auto: true },
      { name: 'nombre_lesion', label: 'Nombre de la lesión', type: 'text', required: true },
      { name: 'tipo', label: 'Tipo', type: 'text' },
      { name: 'zona_corporal', label: 'Zona corporal', type: 'text' },
      { name: 'lado', label: 'Lado', type: 'select', options: ['izquierdo', 'derecho', 'ambos', 'no aplica'] },
      { name: 'gravedad', label: 'Gravedad', type: 'select', options: ['leve', 'moderada', 'grave'] },
      { name: 'fecha_lesion', label: 'Fecha de la lesión', type: 'date' },
    ],
  },
  plan: {
    title: 'Planes', single: 'plan', icon: '📋',
    pk: ['id_plan'],
    fields: [
      { name: 'id_plan', label: 'Id plan', type: 'number', auto: true },
      { name: 'fecha_inicio', label: 'Fecha de inicio', type: 'date' },
      { name: 'fecha_vuelta_prevista', label: 'Fecha de vuelta prevista', type: 'date' },
      { name: 'fase_actual', label: 'Fase actual', type: 'number' },
    ],
  },
  genera: {
    title: 'Genera (lesión ↔ plan)', single: 'relación lesión-plan', icon: '🔗',
    pk: ['dni', 'numero_lesion'],
    fields: [
      { name: 'numero_lesion', label: 'Lesión', required: true, ...fk('lesion', 'numero_lesion', r => `#${r.numero_lesion} ${r.nombre_lesion} (${r.dni})`) },
      { name: 'dni', label: 'DNI', ...derived('numero_lesion', 'lesion', 'numero_lesion', 'dni') },
      { name: 'id_plan', label: 'Plan', required: true, ...fk('plan', 'id_plan', r => `Plan ${r.id_plan} · inicio ${r.fecha_inicio ?? '?'}`) },
    ],
  },
  fase: {
    title: 'Fases', single: 'fase', icon: '🪜', rel: 'se divide',
    pk: ['id_fase'],
    fields: [
      { name: 'id_fase', label: 'Id fase', type: 'number', auto: true },
      { name: 'id_plan', label: 'Plan (se divide)', required: true, ...fk('plan', 'id_plan', r => `Plan ${r.id_plan}`) },
      { name: 'orden', label: 'Orden', type: 'number', required: true },
      { name: 'duracion_dias', label: 'Duración (días)', type: 'number' },
      { name: 'criterio_paso', label: 'Criterio de paso', type: 'textarea' },
      { name: 'estado', label: 'Estado', type: 'select', options: ['pendiente', 'en curso', 'superada'] },
    ],
  },
  objetivo: {
    title: 'Objetivos', single: 'objetivo', icon: '🎯', rel: 'fija',
    pk: ['id_fase', 'numero_objetivo'],
    fields: [
      { name: 'id_fase', label: 'Fase (fija)', required: true, ...fk('fase', 'id_fase', showFase) },
      { name: 'numero_objetivo', label: 'Nº objetivo', type: 'number', auto: true },
      { name: 'descripcion', label: 'Descripción', type: 'textarea', required: true },
      { name: 'valor_meta', label: 'Valor meta', type: 'text' },
      { name: 'valor_alcanzado', label: 'Valor alcanzado', type: 'text' },
      { name: 'cumplido', label: 'Cumplido', type: 'bool' },
    ],
  },
  sesion: {
    title: 'Sesiones', single: 'sesión', icon: '📅', rel: 'programa',
    pk: ['numero_sesion', 'id_fase'],
    fields: [
      { name: 'numero_sesion', label: 'Nº sesión', type: 'number', auto: true },
      { name: 'id_fase', label: 'Fase (programa)', required: true, ...fk('fase', 'id_fase', showFase) },
      { name: 'fecha', label: 'Fecha', type: 'date' },
      { name: 'hora', label: 'Hora', type: 'time' },
      { name: 'duracion', label: 'Duración (min)', type: 'number' },
      { name: 'realizada', label: 'Realizada', type: 'bool' },
      { name: 'rpe', label: 'RPE (0-10)', type: 'number', min: 0, max: 10 },
      { name: 'dolor', label: 'Dolor (0-10)', type: 'number', min: 0, max: 10 },
      { name: 'observaciones', label: 'Observaciones', type: 'textarea' },
    ],
  },
  ejercicio: {
    title: 'Ejercicios', single: 'ejercicio', icon: '💪',
    pk: ['id_ejercicio'],
    fields: [
      { name: 'id_ejercicio', label: 'Id ejercicio', type: 'number', auto: true },
      { name: 'nombre', label: 'Nombre', type: 'text', required: true },
      { name: 'tipo', label: 'Tipo', type: 'text' },
      { name: 'zona_corporal', label: 'Zona corporal', type: 'text' },
      { name: 'material', label: 'Material', type: 'text' },
      { name: 'dificultad', label: 'Dificultad', type: 'select', options: NIVELES },
      { name: 'enlace_video', label: 'Enlace de vídeo', type: 'url' },
    ],
  },
  contiene: {
    title: 'Contiene (sesión ↔ ejercicio)', single: 'ejercicio en sesión', icon: '🔗',
    pk: ['numero_sesion', 'id_fase', 'id_ejercicio'],
    fields: [
      { name: 'numero_sesion', label: 'Sesión', required: true, ...fk('sesion', 'numero_sesion', r => `Sesión ${r.numero_sesion} · ${r.fecha ?? ''} · fase ${r.id_fase}`) },
      { name: 'id_fase', label: 'Id fase', ...derived('numero_sesion', 'sesion', 'numero_sesion', 'id_fase') },
      { name: 'id_ejercicio', label: 'Ejercicio', required: true, ...fk('ejercicio', 'id_ejercicio', r => r.nombre) },
      { name: 'series', label: 'Series', type: 'number' },
      { name: 'repeticiones', label: 'Repeticiones', type: 'number' },
      { name: 'descanso', label: 'Descanso (s)', type: 'number' },
      { name: 'superado', label: 'Superado', type: 'bool' },
    ],
  },
  test_funcional: {
    title: 'Tests funcionales', single: 'test funcional', icon: '🧪', rel: 'realiza · se evalúa',
    pk: ['id_test'],
    fields: [
      { name: 'id_test', label: 'Id test', type: 'number', auto: true },
      { name: 'fecha', label: 'Fecha', type: 'date' },
      { name: 'dni', label: 'Jugador (realiza)', required: true, ...fk('deportista', 'dni', showJugador) },
      { name: 'id_fase', label: 'Fase (se evalúa)', required: true, ...fk('fase', 'id_fase', showFase) },
      { name: 'dolor_medio', label: 'Dolor medio (0-10)', type: 'number', step: '0.1', min: 0, max: 10 },
      { name: 'decision', label: 'Decisión', type: 'select', options: ['avanza', 'mantiene', 'retrocede'] },
    ],
  },
  prueba: {
    title: 'Pruebas', single: 'prueba', icon: '📏',
    pk: ['id_prueba'],
    fields: [
      { name: 'id_prueba', label: 'Id prueba', type: 'number', auto: true },
      { name: 'nombre', label: 'Nombre', type: 'text', required: true },
      { name: 'tipo', label: 'Tipo', type: 'select', options: ['fuerza', 'equilibrio', 'movilidad'] },
      { name: 'zona_corporal', label: 'Zona corporal', type: 'text' },
      { name: 'descripcion', label: 'Descripción', type: 'textarea' },
      { name: 'material', label: 'Material', type: 'text' },
      { name: 'nivel_dificultad', label: 'Nivel de dificultad', type: 'select', options: NIVELES },
      { name: 'enlace_video', label: 'Enlace de vídeo', type: 'url' },
    ],
  },
  incluye: {
    title: 'Incluye (test ↔ prueba)', single: 'resultado de prueba', icon: '🔗',
    pk: ['id_test', 'id_prueba'],
    fields: [
      { name: 'id_test', label: 'Test funcional', required: true, ...fk('test_funcional', 'id_test', r => `Test ${r.id_test} · ${r.fecha ?? ''} (${r.dni})`) },
      { name: 'id_prueba', label: 'Prueba', required: true, ...fk('prueba', 'id_prueba', r => r.nombre) },
      { name: 'resultado_obtenido', label: 'Resultado obtenido', type: 'number', step: 'any' },
      { name: 'unidad_registrada', label: 'Unidad registrada', type: 'select', options: ['kg', 'series', 'repeticiones', 'segundos', 'grados', 'cm'] },
      { name: 'lado_evaluado', label: 'Lado evaluado', type: 'select', options: ['izquierdo', 'derecho', 'ambos'] },
      { name: 'dolor_prueba', label: 'Dolor en la prueba (0-10)', type: 'number', min: 0, max: 10 },
      { name: 'superada', label: 'Superada (sí/no)', type: 'bool' },
      { name: 'observaciones', label: 'Observaciones', type: 'textarea' },
      { name: 'num_intentos', label: 'Nº intentos', type: 'number' },
    ],
  },
};
