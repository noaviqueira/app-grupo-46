import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, TABLES } from './config.js?v=8';

const db = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const main = $('#main');
const nav = $('#nav');

// Colores por posición de vóley
const POS = {
  colocador: { c: '#7b5cd6', i: '🎯' }, opuesto: { c: '#d6545c', i: '💥' },
  central: { c: '#2f7fd1', i: '🧱' }, receptor: { c: '#1f9a6f', i: '🙌' }, 'líbero': { c: '#e08a1e', i: '🛡️' },
};
const posColor = p => POS[p]?.c ?? '#6b7c80';
const posBadge = p => p ? `<span class="pos" style="--c:${posColor(p)}">${POS[p]?.i ?? ''} ${esc(p)}</span>` : '';
const avatar = (d, big = '') => `<div class="avatar ${big}" style="--c:${posColor(d.posicion)}">${esc((d.nombre?.[0] ?? '') + (d.apellidos?.[0] ?? ''))}</div>`;
const pill = e => `<span class="pill ${esc((e ?? '').replace(' ', '-'))}">${esc(e ?? '—')}</span>`;
const hoy = () => new Date().toISOString().slice(0, 10);
const dias = f => f ? Math.ceil((new Date(f) - new Date(hoy())) / 86400000) : null;
const fecha = f => f ? new Date(f + 'T00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '—';
const edad = f => f ? Math.floor((Date.now() - new Date(f)) / 31557600000) : null;
const one = x => Array.isArray(x) ? x[0] : x;
const nuevo = w => ['lesión', 'sesión', 'fase', 'prueba'].includes(w) ? 'Nueva' : 'Nuevo';

// ---------- utilidades ----------
function toast(msg, error = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show' + (error ? ' error' : '');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.className = 'toast'), 3000);
}

async function load(table) {
  let q = db.from(table).select('*');
  for (const c of TABLES[table]?.pk ?? []) q = q.order(c);
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

async function getRefs(name) {
  const tabs = [...new Set(TABLES[name].fields.filter(f => f.type === 'fk').map(f => f.ref.table))];
  const rows = await Promise.all(tabs.map(load));
  return Object.fromEntries(tabs.map((t, i) => [t, rows[i]]));
}

// Dibujo de cada ejercicio según su nombre
function exImg(nombre) {
  const n = String(nombre ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const f = /bosu|equilibrio/.test(n) ? 'equilibrio' : /talon/.test(n) ? 'talones' : /sentadilla/.test(n) ? 'sentadilla' : 'generico';
  return `<img class="ex-img" src="img/ejercicios/${f}.svg" alt="">`;
}

function fmt(field, value, refs) {
  if (value === null || value === undefined || value === '') return '<span class="muted">—</span>';
  if (field.type === 'bool') return value ? '✅' : '❌';
  if (field.name === 'posicion') return posBadge(value);
  if (field.type === 'fk') {
    const row = refs[field.ref.table]?.find(r => String(r[field.ref.key]) === String(value));
    return esc(row ? field.ref.show(row) : value);
  }
  if (field.type === 'select') return pill(value);
  if (field.type === 'url') return `<a href="${esc(value)}" target="_blank" rel="noopener">▶ Ver</a>`;
  if (field.type === 'time') return esc(String(value).slice(0, 5));
  return esc(value);
}

async function save(table, data, match) {
  const { error } = match ? await db.from(table).update(data).match(match) : await db.from(table).insert(data);
  if (error) { toast(traducir(error), true); return false; }
  return true;
}

function traducir(e) {
  if (e.code === '23505') return 'Ya existe un registro con esa clave (recuerda: cada fase se evalúa con un solo test y cada lesión genera un solo plan).';
  if (e.code === '23503') return 'El registro relacionado no existe.';
  if (e.code === '23514') return 'Algún valor está fuera del rango permitido.';
  if (e.code === '23502') return 'Falta un campo obligatorio.';
  return e.message;
}

// ---------- navegación ----------
const MENU = [
  ['Principal', [['inicio', '🏠', 'Inicio'], ['deportista', '🏐', 'Jugadores']]],
  ['Recuperación', [['lesion', '🩹', 'Lesiones'], ['plan', '📋', 'Planes'], ['fase', '🪜', 'Fases'], ['objetivo', '🎯', 'Objetivos'], ['sesion', '📅', 'Sesiones'], ['test_funcional', '🧪', 'Tests funcionales']]],
  ['Catálogos', [['ejercicio', '💪', 'Ejercicios'], ['prueba', '📏', 'Pruebas']]],
  ['Correspondencias', [['genera', '🔗', 'Genera (lesión ↔ plan)'], ['contiene', '🔗', 'Contiene (sesión ↔ ejercicio)'], ['incluye', '🔗', 'Incluye (test ↔ prueba)']]],
];
function renderNav(active) {
  nav.innerHTML = MENU.map(([g, items]) => `<p class="group">${g}</p>` + items.map(([k, i, t]) =>
    `<a href="#${k}" class="${k === active ? 'active' : ''}"><span>${i}</span>${esc(t)}</a>`).join('')).join('');
}

async function route() {
  const [view, arg] = location.hash.slice(1).split('/');
  const v = view || 'inicio';
  renderNav(v === 'ficha' ? 'deportista' : v);
  document.body.classList.remove('menu-open');
  if (!main.dataset.view || main.dataset.view !== location.hash) main.innerHTML = '<div class="loader"></div>';
  main.dataset.view = location.hash;
  try {
    if (v === 'inicio') await renderInicio();
    else if (v === 'ficha') await renderFicha(decodeURIComponent(arg));
    else if (TABLES[v]) await renderTable(v);
    else main.innerHTML = '<p>Página no encontrada.</p>';
  } catch (e) {
    main.innerHTML = `<div class="card error">Error al cargar los datos: ${esc(e.message)}</div>`;
  }
}

// ---------- inicio ----------
async function renderInicio() {
  const res = await Promise.all([
    db.from('deportista').select('*').order('nombre'),
    db.from('lesion').select('*, genera(plan(*, fase(*)))'),
    db.from('sesion').select('*, fase(orden, plan(genera(lesion(nombre_lesion, deportista(dni, nombre, apellidos, posicion)))))').order('fecha'),
    db.from('test_funcional').select('*, deportista(dni, nombre, apellidos)').order('fecha', { ascending: false }),
  ]);
  const fallo = res.find(r => r.error);
  if (fallo) throw fallo.error;
  const [dep, les, ses, tests] = res.map(r => r.data);
  const jugadorDe = s => one(one(one(one(s.fase)?.plan)?.genera)?.lesion)?.deportista;

  // Estado de cada jugador
  const info = dep.map(d => {
    const planes = les.filter(l => l.dni === d.dni).map(l => ({ l, p: one(one(l.genera)?.plan) })).filter(x => x.p);
    const activo = planes.find(x => x.p.fase.some(f => f.estado !== 'superada')) ?? null;
    const fs = activo ? [...activo.p.fase].sort((a, b) => a.orden - b.orden) : [];
    const actual = fs.find(f => f.estado === 'en curso') ?? fs.find(f => f.estado === 'pendiente');
    return { d, activo, fs, actual };
  });
  const enRecup = info.filter(x => x.activo).length;

  const proximas = ses.filter(s => !s.realizada && (s.fecha ?? '9999') >= hoy()).slice(0, 5);
  const alertas = [
    ...ses.filter(s => s.realizada && s.dolor >= 6).map(s => ({ j: jugadorDe(s), t: `Dolor ${s.dolor}/10 en la sesión del ${fecha(s.fecha)}` })),
    ...tests.filter(t => t.decision === 'retrocede').map(t => ({ j: t.deportista, t: `El test del ${fecha(t.fecha)} indica retroceder de fase` })),
  ];

  const stat = (n, l, i, h) => `<a class="stat" href="#${h}"><span class="sl">${l}</span><b>${n}</b></a>`;
  const card = ({ d, activo, fs, actual }) => {
    const sup = fs.filter(f => f.estado === 'superada').length;
    const pct = fs.length ? Math.round(sup / fs.length * 100) : 100;
    const quedan = activo ? dias(activo.p.fecha_vuelta_prevista) : null;
    return `<a class="player" href="#ficha/${encodeURIComponent(d.dni)}" style="--c:${posColor(d.posicion)}">
      <div class="player-top">${avatar(d)}<div><b>${esc(d.nombre)} ${esc(d.apellidos)}</b>${posBadge(d.posicion)}</div></div>
      ${activo ? `
        <p class="injury">🩹 ${esc(activo.l.nombre_lesion)} ${pill(activo.l.gravedad)}</p>
        <div class="ring-row">${ring(pct)}
          <div><span class="muted small">Fase actual</span><br><b>${actual ? `Fase ${actual.orden} de ${fs.length}` : '—'}</b>
          <br><span class="muted small">${quedan === null ? '' : quedan >= 0 ? `Vuelta en ${quedan} días` : `Vuelta prevista superada`}</span></div></div>`
        : '<p class="ok-msg">✅ Disponible, sin lesión activa</p>'}
    </a>`;
  };

  main.innerHTML = `
    <div class="hero"><div><h1>Hola 👋</h1><p>${enRecup} de ${dep.length} jugadores están en recuperación.</p></div>
      <button class="btn primary" data-new="deportista">+ Nuevo jugador</button></div>
    <div class="stats">
      ${stat(dep.length, 'Jugadores', '🏐', 'deportista')}${stat(enRecup, 'En recuperación', '🩹', 'lesion')}
      ${stat(ses.filter(s => s.realizada).length, 'Sesiones hechas', '✅', 'sesion')}${stat(tests.length, 'Tests', '🧪', 'test_funcional')}
    </div>
    <div class="cols">
      <section class="panel"><h2>📅 Próximas sesiones</h2>
        ${proximas.map(s => { const j = jugadorDe(s); return `<div class="row-item">
          <div class="date"><b>${new Date((s.fecha ?? hoy()) + 'T00:00').getDate()}</b><span>${fecha(s.fecha).split(' ')[1] ?? ''}</span></div>
          <div class="grow"><b>${esc(j?.nombre ?? '?')} ${esc(j?.apellidos ?? '')}</b><br><span class="muted small">${esc((s.hora ?? '').slice(0, 5))} · Fase ${esc(one(s.fase)?.orden)}</span></div>
          <button class="btn small" data-done="${s.numero_sesion}" data-fase="${s.id_fase}">Hecha ✓</button></div>`; }).join('') || '<p class="muted">No hay sesiones pendientes.</p>'}
      </section>
      <section class="panel"><h2>⚠️ Avisos</h2>
        ${alertas.map(a => `<a class="row-item alert" href="#ficha/${encodeURIComponent(a.j?.dni ?? '')}"><b>${esc(a.j?.nombre ?? '?')}</b><span class="small">${esc(a.t)}</span></a>`).join('') || '<p class="muted">Todo en orden 👍</p>'}
      </section>
    </div>
    <h2>Plantilla</h2>
    <div class="players">${info.map(card).join('') || '<p class="muted">Todavía no hay jugadores.</p>'}</div>`;

  main.querySelectorAll('[data-done]').forEach(b => (b.onclick = () => abrirSesionHecha(b.dataset.done, b.dataset.fase)));
  main.querySelectorAll('[data-new]').forEach(b => (b.onclick = () => openForm(b.dataset.new)));
}

function ring(pct) {
  const r = 22, c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 56 56"><circle cx="28" cy="28" r="${r}" class="bg"/>
    <circle cx="28" cy="28" r="${r}" class="fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}"/>
    <text x="28" y="32" text-anchor="middle">${pct}%</text></svg>`;
}

// Gráfica de dolor y RPE por sesión
function grafica(sesiones) {
  const pts = sesiones.filter(s => s.realizada && (s.dolor !== null || s.rpe !== null))
    .sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
  if (pts.length < 2) return '<p class="muted small">La gráfica aparece cuando hay al menos 2 sesiones hechas con dolor o RPE.</p>';
  const W = Math.max(320, Math.min(800, main.clientWidth - 80)), H = 200, L = 28, R = 12, T = 12, B = 28;
  const x = i => L + i * (W - L - R) / (pts.length - 1);
  const y = v => T + (10 - v) * (H - T - B) / 10;
  const line = (k, cls) => {
    const p = pts.map((s, i) => [i, s[k]]).filter(([, v]) => v !== null);
    return `<polyline class="${cls}" points="${p.map(([i, v]) => `${x(i)},${y(v)}`).join(' ')}"/>` +
      p.map(([i, v]) => `<circle class="${cls}" cx="${x(i)}" cy="${y(v)}" r="4"><title>${k}: ${v}</title></circle>`).join('');
  };
  return `<div class="chart"><div class="legend"><span class="l-dolor">● Dolor</span><span class="l-rpe">● RPE (esfuerzo)</span></div>
    <svg viewBox="0 0 ${W} ${H}">
      ${[0, 5, 10].map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="4" y="${y(v) + 4}">${v}</text>`).join('')}
      ${pts.map((s, i) => `<text class="ax" x="${x(i)}" y="${H - 8}" text-anchor="middle">${fecha(s.fecha)}</text>`).join('')}
      ${line('rpe', 'rpe')}${line('dolor', 'dolor')}
    </svg></div>`;
}

// ---------- ficha de un jugador ----------
async function renderFicha(dni) {
  const { data: d } = await db.from('deportista').select('*').eq('dni', dni).maybeSingle();
  if (!d) { main.innerHTML = '<p>Jugador no encontrado.</p>'; return; }
  const res = await Promise.all([
    db.from('lesion').select('*, genera(plan(*, fase(*, objetivo(*), sesion(*, contiene(*, ejercicio(nombre))))))')
      .eq('dni', dni).order('fecha_lesion', { ascending: false }),
    db.from('test_funcional').select('*, fase(orden, id_plan), incluye(*, prueba(nombre))')
      .eq('dni', dni).order('fecha', { ascending: false }),
  ]);
  const fallo = res.find(r => r.error);
  if (fallo) throw fallo.error;
  const [lesiones, tests] = res.map(r => r.data);

  const stepper = fs => `<div class="stepper">${fs.map(f => `<div class="step ${esc((f.estado ?? '').replace(' ', '-'))}">
      <span class="dot">${f.estado === 'superada' ? '✓' : f.orden}</span><span class="small">Fase ${f.orden}</span></div>`).join('<i class="link"></i>')}</div>`;

  const faseHtml = (f, p, fs) => {
    const sesiones = [...f.sesion].sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''));
    const hechos = f.objetivo.filter(o => o.cumplido).length;
    const siguiente = fs.find(x => x.orden > f.orden);
    return `<details class="fase" ${f.estado === 'en curso' ? 'open' : ''}>
      <summary><b>Fase ${f.orden}</b> · ${f.duracion_dias ?? '?'} días ${pill(f.estado)}
        <span class="muted small right">${hechos}/${f.objetivo.length} objetivos · ${sesiones.filter(s => s.realizada).length}/${sesiones.length} sesiones</span></summary>
      <p class="criterio">🚩 <b>Para pasar de fase:</b> ${esc(f.criterio_paso ?? '—')}</p>
      <div class="sub-head"><h4>🎯 Objetivos</h4><button class="btn small" data-add="objetivo" data-preset="${esc(JSON.stringify({ id_fase: f.id_fase }))}">+ Objetivo</button></div>
      <div class="checks">${f.objetivo.map(o => `<label class="check"><input type="checkbox" data-obj="${o.numero_objetivo}" ${o.cumplido ? 'checked' : ''}>
        <span>${esc(o.descripcion)}<br><span class="muted small">${esc(o.valor_alcanzado ?? '—')} de ${esc(o.valor_meta ?? '—')}</span></span></label>`).join('') || '<p class="muted small">Sin objetivos</p>'}</div>
      <div class="sub-head"><h4>📅 Sesiones</h4><button class="btn small" data-add="sesion" data-preset="${esc(JSON.stringify({ id_fase: f.id_fase, fecha: hoy() }))}">+ Sesión</button></div>
      ${sesiones.map(s => `<div class="session ${s.realizada ? 'done' : ''}">
        <div class="date"><b>${s.fecha ? new Date(s.fecha + 'T00:00').getDate() : '?'}</b><span>${fecha(s.fecha).split(' ')[1] ?? ''}</span></div>
        <div class="grow">${s.realizada ? `<span class="tag">RPE ${esc(s.rpe ?? '—')}</span><span class="tag pain" style="--p:${(s.dolor ?? 0) * 10}%">Dolor ${esc(s.dolor ?? '—')}</span>` : '<span class="muted small">Pendiente</span>'}
          <div class="small muted">${s.contiene.map(se => `<span class="ex-name">${exImg(se.ejercicio?.nombre)} ${esc(se.ejercicio?.nombre)}</span> ${se.repeticiones ? `${se.series ?? 1}×${se.repeticiones}` : `${se.series ?? ''} series`}`).join(' · ') || 'Sin ejercicios'}</div>
          ${s.observaciones ? `<div class="small">📝 ${esc(s.observaciones)}</div>` : ''}</div>
        <div class="acts">${s.realizada ? '' : `<button class="btn small primary" data-done="${s.numero_sesion}" data-fase="${s.id_fase}">Hecha ✓</button>`}
          <button class="icon" title="Añadir ejercicio" data-add="contiene" data-preset="${esc(JSON.stringify({ numero_sesion: s.numero_sesion }))}">➕💪</button>
          <button class="icon" title="Editar" data-edit="sesion" data-id="${s.numero_sesion}">✏️</button></div>
      </div>`).join('') || '<p class="muted small">Sin sesiones</p>'}
      ${f.estado !== 'superada' ? `<button class="btn advance" data-advance="${f.id_fase}" data-plan="${p.id_plan}" data-next="${siguiente?.id_fase ?? ''}" data-nextorden="${siguiente?.orden ?? ''}">
        ${siguiente ? `Fase superada → pasar a la fase ${siguiente.orden}` : '🏁 Última fase superada: ¡alta!'}</button>` : ''}
    </details>`;
  };

  const lesHtml = lesiones.map(l => {
    const p = one(one(l.genera)?.plan);
    const fs = p ? [...p.fase].sort((a, b) => a.orden - b.orden) : [];
    const todas = fs.flatMap(f => f.sesion);
    const quedan = p ? dias(p.fecha_vuelta_prevista) : null;
    const terminado = fs.length && fs.every(f => f.estado === 'superada');
    return `<div class="card lesion">
      <div class="head"><h3>🩹 ${esc(l.nombre_lesion)} ${pill(l.gravedad)}</h3>
        <button class="icon" title="Editar lesión" data-edit="lesion" data-key="numero_lesion" data-id="${l.numero_lesion}">✏️</button></div>
      <p class="muted small">${esc(l.tipo ?? '')} · ${esc(l.zona_corporal ?? '')} ${esc(l.lado ?? '')} · ${fecha(l.fecha_lesion)}</p>
      ${p ? `
        <div class="plan-bar"><span>📋 Plan ${p.id_plan}</span><span>Inicio ${fecha(p.fecha_inicio)}</span>
          <span class="${terminado ? 'ok' : quedan !== null && quedan < 0 ? 'late' : ''}">${terminado ? '🏁 Recuperado' : `🏐 Vuelta ${fecha(p.fecha_vuelta_prevista)}${quedan !== null ? ` (${quedan >= 0 ? `faltan ${quedan} días` : 'superada'})` : ''}`}</span></div>
        ${stepper(fs)}
        ${grafica(todas)}
        ${fs.map(f => faseHtml(f, p, fs)).join('')}
        <button class="btn small" data-add="fase" data-preset="${esc(JSON.stringify({ id_plan: p.id_plan, orden: fs.length + 1, estado: 'pendiente' }))}">+ Añadir fase</button>`
        : `<p class="muted">Esta lesión aún no tiene plan de recuperación.</p>
           <button class="btn primary" data-crearplan="${l.numero_lesion}" data-dni="${esc(l.dni)}">+ Crear plan</button>`}
    </div>`;
  }).join('');

  const testHtml = tests.map(t => `<div class="card test">
      <div class="head"><h3>🧪 Test del ${fecha(t.fecha)} ${pill(t.decision)}</h3>
        <button class="btn small" data-add="incluye" data-preset="${esc(JSON.stringify({ id_test: t.id_test }))}">+ Prueba</button></div>
      <p class="muted small">Fase ${esc(one(t.fase)?.orden)} del plan ${esc(one(t.fase)?.id_plan)} · dolor medio ${esc(t.dolor_medio ?? '—')}</p>
      <div class="results">${t.incluye.map(tp => `<div class="result ${tp.superada ? 'ok' : 'ko'}">
        <b>${esc(tp.resultado_obtenido)} <small>${esc(tp.unidad_registrada ?? '')}</small></b>
        <span>${esc(tp.prueba?.nombre)}</span><span class="small">${tp.superada ? '✅ Superada' : '❌ No superada'} · ${esc(tp.lado_evaluado ?? '')}</span></div>`).join('') || '<p class="muted small">Sin pruebas</p>'}</div>
    </div>`).join('');

  const fasesJugador = lesiones.flatMap(l => one(one(l.genera)?.plan)?.fase ?? []);
  const faseActual = fasesJugador.find(f => f.estado === 'en curso');
  const e = edad(d.fecha_nacimiento);

  main.innerHTML = `
    <a href="#inicio" class="back">‹ Inicio</a>
    <div class="profile" style="--c:${posColor(d.posicion)}">
      ${avatar(d, 'big')}
      <div class="grow"><h1>${esc(d.nombre)} ${esc(d.apellidos)}</h1>${posBadge(d.posicion)}
        <div class="facts"><span><b>${e ?? '—'}</b> años</span><span><b>${esc(d.altura ?? '—')}</b> m</span><span><b>${esc(d.peso ?? '—')}</b> kg</span><span><b>${esc(d.anios_experiencia ?? '—')}</b> años jugando</span></div>
        <p class="muted small">DNI ${esc(d.dni)} · ${esc(d.email ?? '')}</p></div>
      <button class="icon" title="Editar jugador" data-edit="deportista" data-id="${esc(d.dni)}">✏️</button>
    </div>
    <div class="quick">
      <button class="btn primary" data-add="lesion" data-preset="${esc(JSON.stringify({ dni: d.dni, fecha_lesion: hoy() }))}">🩹 Nueva lesión</button>
      ${faseActual ? `<button class="btn" data-add="sesion" data-preset="${esc(JSON.stringify({ id_fase: faseActual.id_fase, fecha: hoy() }))}">📅 Nueva sesión</button>` : ''}
      ${fasesJugador.length ? `<button class="btn" data-add="test_funcional" data-preset="${esc(JSON.stringify({ dni: d.dni, id_fase: faseActual?.id_fase ?? '', fecha: hoy() }))}">🧪 Nuevo test</button>` : ''}
    </div>
    <h2>Lesiones y recuperación</h2>${lesHtml || '<div class="card empty">✅ Sin lesiones registradas.</div>'}
    <h2>Tests funcionales</h2>${testHtml || '<div class="card empty">Sin tests todavía.</div>'}`;

  // Acciones rápidas
  main.querySelectorAll('[data-add]').forEach(b => (b.onclick = () => openForm(b.dataset.add, null, JSON.parse(b.dataset.preset || '{}'))));
  main.querySelectorAll('[data-edit]').forEach(b => (b.onclick = async () => {
    const t = b.dataset.edit, pk = b.dataset.key || TABLES[t].pk[0];
    const { data } = await db.from(t).select('*').eq(pk, b.dataset.id).single();
    openForm(t, data);
  }));
  main.querySelectorAll('[data-done]').forEach(b => (b.onclick = () => abrirSesionHecha(b.dataset.done, b.dataset.fase)));
  // "genera": crea el plan y lo enlaza con la lesión
  main.querySelectorAll('[data-crearplan]').forEach(b => (b.onclick = async () => {
    const { data: plan, error } = await db.from('plan').insert({ fecha_inicio: hoy(), fase_actual: 1 }).select().single();
    if (error) return toast(traducir(error), true);
    if (!await save('genera', { dni: b.dataset.dni, numero_lesion: Number(b.dataset.crearplan), id_plan: plan.id_plan })) return;
    toast('Plan creado: añade la fecha de vuelta y las fases');
    openForm('plan', plan);
  }));
  main.querySelectorAll('[data-obj]').forEach(c => (c.onchange = async () => {
    if (await save('objetivo', { cumplido: c.checked }, { numero_objetivo: c.dataset.obj })) { toast(c.checked ? 'Objetivo cumplido 🎉' : 'Objetivo pendiente'); route(); }
  }));
  main.querySelectorAll('[data-advance]').forEach(b => (b.onclick = async () => {
    const { advance, plan, next, nextorden } = b.dataset;
    if (!confirm(next ? `¿Dar la fase por superada y pasar a la fase ${nextorden}?` : '¿Dar la última fase por superada? El jugador queda recuperado.')) return;
    if (!await save('fase', { estado: 'superada' }, { id_fase: advance })) return;
    if (next) { await save('fase', { estado: 'en curso' }, { id_fase: next }); await save('plan', { fase_actual: Number(nextorden) }, { id_plan: plan }); }
    toast(next ? `¡Pasa a la fase ${nextorden}! 💪` : '¡Recuperado! 🏐');
    route();
  }));
}

// Marcar una sesión como hecha pidiendo RPE y dolor
function abrirSesionHecha(id, fase) {
  const dlg = $('#dialog');
  const scale = (n, label) => `<label class="field"><span>${label}: <b id="v-${n}">3</b>/10</span>
    <input type="range" name="${n}" min="0" max="10" value="3" oninput="document.getElementById('v-${n}').textContent=this.value"></label>`;
  dlg.innerHTML = `<form class="form"><h2>✅ Sesión hecha</h2>
    ${scale('rpe', 'Esfuerzo percibido (RPE)')}${scale('dolor', 'Dolor')}
    <label class="field"><span>Observaciones</span><textarea name="observaciones" rows="2"></textarea></label>
    <div class="buttons"><button type="button" class="btn" id="cancel">Cancelar</button><button class="btn primary">Guardar</button></div></form>`;
  dlg.showModal();
  $('#cancel', dlg).onclick = () => dlg.close();
  $('form', dlg).onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = { realizada: true, rpe: Number(fd.get('rpe')), dolor: Number(fd.get('dolor')) };
    if (fd.get('observaciones')) data.observaciones = fd.get('observaciones');
    if (await save('sesion', data, { numero_sesion: id, id_fase: fase })) { dlg.close(); toast('Sesión registrada 💪'); route(); }
  };
}

// ---------- tablas (alta, edición y borrado) ----------
async function renderTable(name) {
  const cfg = TABLES[name];
  const [rows, refs] = await Promise.all([load(name), getRefs(name)]);
  const isPlayers = name === 'deportista';
  if (name === 'sesion' && vistaSesiones === 'calendario') return renderCalendario(cfg, rows, refs);

  main.innerHTML = `
    <div class="head"><h1>${cfg.icon} ${esc(isPlayers ? 'Jugadores' : cfg.title)}</h1>
      <div class="acts">${name === 'sesion' ? '<button class="btn" id="toCal">📅 Ver calendario</button>' : ''}<button class="btn primary" id="add">+ Añadir ${esc(isPlayers ? 'jugador' : cfg.single)}</button></div></div>
    <input id="search" class="search" placeholder="🔍 Buscar…">
    ${isPlayers ? `<div class="players">${rows.map(d => `<div class="player small-card" style="--c:${posColor(d.posicion)}" data-row>
        <a class="player-top" href="#ficha/${encodeURIComponent(d.dni)}">${avatar(d)}<div><b>${esc(d.nombre)} ${esc(d.apellidos)}</b>${posBadge(d.posicion)}</div></a>
        <p class="muted small">DNI ${esc(d.dni)} · ${esc(d.altura ?? '—')} m · ${esc(d.peso ?? '—')} kg</p>
        <div class="acts"><a class="btn small" href="#ficha/${encodeURIComponent(d.dni)}">Ver ficha</a>
          <button class="icon" data-edit="${rows.indexOf(d)}">✏️</button><button class="icon" data-del="${rows.indexOf(d)}">🗑️</button></div>
      </div>`).join('')}</div>` : `
    <div class="table-wrap"><table>
      <thead><tr>${cfg.fields.map(f => `<th>${esc(f.label)}</th>`).join('')}<th></th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr data-row>${cfg.fields.map(f => `<td data-label="${esc(f.label)}">${(name === 'ejercicio' && f.name === 'nombre') || (name === 'contiene' && f.name === 'id_ejercicio') ? `<span class="ex-name">${exImg(name === 'ejercicio' ? r.nombre : refs.ejercicio?.find(e => String(e.id_ejercicio) === String(r.id_ejercicio))?.nombre)}${fmt(f, r[f.name], refs)}</span>` : fmt(f, r[f.name], refs)}</td>`).join('')}
        <td class="actions"><button class="icon" data-edit="${i}" title="Editar">✏️</button><button class="icon" data-del="${i}" title="Borrar">🗑️</button></td></tr>`).join('')}
      </tbody></table></div>`}
    ${rows.length ? '' : '<p class="muted pad">No hay registros todavía.</p>'}`;

  $('#add').onclick = () => openForm(name);
  if ($('#toCal')) $('#toCal').onclick = () => { vistaSesiones = 'calendario'; route(); };
  $('#search').oninput = e => {
    const q = e.target.value.toLowerCase();
    main.querySelectorAll('[data-row]').forEach(el => (el.hidden = !el.textContent.toLowerCase().includes(q)));
  };
  main.querySelectorAll('[data-edit]').forEach(b => (b.onclick = () => openForm(name, rows[b.dataset.edit])));
  main.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => removeRow(name, rows[b.dataset.del])));
}

// ---------- calendario de sesiones ----------
let vistaSesiones = 'calendario';
let mesCal = null; // primer día del mes que se está viendo
const isoDia = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function renderCalendario(cfg, rows, refs) {
  if (!mesCal) { const h = new Date(); mesCal = new Date(h.getFullYear(), h.getMonth(), 1); }
  const hoy = isoDia(new Date());
  const porDia = {};
  rows.forEach((r, i) => { if (r.fecha) (porDia[r.fecha] ??= []).push(i); });
  Object.values(porDia).forEach(l => l.sort((a, b) => String(rows[a].hora ?? '').localeCompare(String(rows[b].hora ?? ''))));
  const sinFecha = rows.map((r, i) => i).filter(i => !rows[i].fecha);

  const campo = name => cfg.fields.find(f => f.name === name);
  const evento = i => {
    const r = rows[i];
    const extra = cfg.fields.filter(f => !['fecha', 'hora', 'numero_sesion', 'id_fase', 'realizada'].includes(f.name) && r[f.name] !== null && r[f.name] !== undefined && r[f.name] !== '');
    return `<div class="ev ${r.realizada ? 'hecha' : ''}" data-row>
      <div class="ev-top"><b>${r.hora ? fmt(campo('hora'), r.hora, refs) : 'Sin hora'}</b><span>${r.realizada ? '✅' : '⏳'}</span></div>
      <div class="ev-title">Sesión ${esc(r.numero_sesion)} · ${fmt(campo('id_fase'), r.id_fase, refs)}</div>
      ${extra.map(f => `<div class="ev-dato"><span>${esc(f.label)}:</span> ${fmt(f, r[f.name], refs)}</div>`).join('')}
      <div class="ev-acts"><button class="icon" data-edit="${i}" title="Editar">✏️</button><button class="icon" data-del="${i}" title="Borrar">🗑️</button></div>
    </div>`;
  };

  const inicio = new Date(mesCal);
  inicio.setDate(1 - ((mesCal.getDay() + 6) % 7)); // lunes de la primera semana
  const celdas = [];
  for (let d = new Date(inicio); celdas.length < 42; d.setDate(d.getDate() + 1)) {
    if (celdas.length >= 35 && d.getMonth() !== mesCal.getMonth()) break;
    const iso = isoDia(d);
    celdas.push(`<div class="dia ${d.getMonth() !== mesCal.getMonth() ? 'fuera' : ''} ${iso === hoy ? 'hoy' : ''}" data-dia="${iso}">
      <div class="dia-num"><span>${d.getDate()}</span><em class="dia-sem">${d.toLocaleDateString('es-ES', { weekday: 'long' })}</em><button class="icon add-dia" data-nuevo="${iso}" title="Añadir sesión este día">＋</button></div>
      ${(porDia[iso] ?? []).map(evento).join('')}</div>`);
  }
  const titulo = mesCal.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase());

  main.innerHTML = `
    <div class="head"><h1>${cfg.icon} ${esc(cfg.title)}</h1>
      <div class="acts"><button class="btn" id="toList">📋 Ver lista</button><button class="btn primary" id="add">+ Añadir ${esc(cfg.single)}</button></div></div>
    <div class="cal-bar">
      <button class="btn" id="prev" title="Mes anterior">‹</button>
      <h2 class="cal-mes">${esc(titulo)}</h2>
      <button class="btn" id="next" title="Mes siguiente">›</button>
      <button class="btn" id="today">Hoy</button>
      <input id="search" class="search" placeholder="🔍 Buscar…">
    </div>
    <div class="cal">
      ${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => `<div class="cal-dow">${d}</div>`).join('')}
      ${celdas.join('')}
    </div>
    ${sinFecha.length ? `<h2>Sesiones sin fecha</h2><div class="sin-fecha">${sinFecha.map(evento).join('')}</div>` : ''}`;

  const mover = n => { mesCal = new Date(mesCal.getFullYear(), mesCal.getMonth() + n, 1); route(); };
  $('#prev').onclick = () => mover(-1);
  $('#next').onclick = () => mover(1);
  $('#today').onclick = () => { mesCal = null; route(); };
  $('#toList').onclick = () => { vistaSesiones = 'lista'; route(); };
  $('#add').onclick = () => openForm('sesion');
  $('#search').oninput = e => {
    const q = e.target.value.toLowerCase();
    main.querySelectorAll('[data-row]').forEach(el => (el.hidden = !el.textContent.toLowerCase().includes(q)));
  };
  main.querySelectorAll('[data-nuevo]').forEach(b => (b.onclick = () => openForm('sesion', null, { fecha: b.dataset.nuevo })));
  main.querySelectorAll('[data-edit]').forEach(b => (b.onclick = () => openForm('sesion', rows[b.dataset.edit])));
  main.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => removeRow('sesion', rows[b.dataset.del])));
}

function inputFor(f, v, refs, locked) {
  v = v ?? '';
  const req = f.required ? 'required' : '';
  const dis = locked ? 'disabled' : '';
  if (f.type === 'fk') {
    return `<select name="${f.name}" ${req} ${dis}><option value="">— Elegir —</option>${refs[f.ref.table].map(r =>
      `<option value="${esc(r[f.ref.key])}" ${String(r[f.ref.key]) === String(v) ? 'selected' : ''}>${esc(f.ref.show(r))}</option>`).join('')}</select>`;
  }
  if (f.type === 'select') {
    return `<div class="chips">${f.options.map(o => `<label class="chip"><input type="radio" name="${f.name}" value="${esc(o)}" ${o === v ? 'checked' : ''} ${req}><span>${esc(o)}</span></label>`).join('')}</div>`;
  }
  if (f.type === 'bool') return `<label class="switch"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}><i></i> Sí</label>`;
  if (f.type === 'textarea') return `<textarea name="${f.name}" rows="3" ${req}>${esc(v)}</textarea>`;
  if (f.type === 'number' && f.min === 0 && f.max === 10) {
    return `<div class="range"><input type="range" name="${f.name}" min="0" max="10" step="${f.step ?? 1}" value="${esc(v === '' ? 0 : v)}" ${v === '' ? 'data-untouched' : ''}
      oninput="this.removeAttribute('data-untouched');this.nextElementSibling.textContent=this.value"><b>${v === '' ? '—' : esc(v)}</b></div>`;
  }
  const extra = ['step', 'min', 'max'].filter(a => f[a] !== undefined).map(a => `${a}="${f[a]}"`).join(' ');
  const val = f.type === 'time' ? String(v).slice(0, 5) : v;
  return `<input type="${f.type}" name="${f.name}" value="${esc(val)}" ${extra} ${req} ${dis}>`;
}

async function openForm(name, row = null, preset = {}) {
  const cfg = TABLES[name];
  const refs = await getRefs(name);
  const editing = !!row;
  const values = { ...preset, ...(row ?? {}) };
  const fields = cfg.fields.filter(f => !(f.auto && !editing) && f.type !== 'derived');
  const dlg = $('#dialog');
  dlg.innerHTML = `<form class="form">
    <h2>${cfg.icon} ${editing ? 'Editar' : nuevo(cfg.single)} ${esc(name === 'deportista' ? 'jugador' : cfg.single)}</h2>
    ${fields.map(f => `<label class="field"><span>${esc(f.label)}${f.required ? ' *' : ''}</span>
      ${f.auto ? `<input value="${esc(row[f.name])}" disabled>` : inputFor(f, values[f.name], refs, editing && cfg.pk.includes(f.name))}</label>`).join('')}
    <div class="buttons"><button type="button" class="btn" id="cancel">Cancelar</button>
    <button class="btn primary" type="submit">Guardar</button></div></form>`;
  dlg.showModal();
  $('#cancel', dlg).onclick = () => dlg.close();
  $('form', dlg).onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};
    for (const f of fields) {
      if (f.auto || (editing && cfg.pk.includes(f.name))) continue;
      if (f.type === 'bool') { data[f.name] = fd.has(f.name); continue; }
      const raw = e.target.elements[f.name]?.hasAttribute?.('data-untouched') ? '' : fd.get(f.name);
      data[f.name] = raw === '' || raw === null ? null : (f.type === 'number' ? Number(raw) : raw);
    }
    // claves compuestas: rellenar las columnas que salen de otra clave foránea
    for (const f of cfg.fields.filter(f => f.type === 'derived' && !(editing && cfg.pk.includes(f.name)))) {
      const src = refs[f.from.table]?.find(r => String(r[f.from.key]) === String(data[f.from.via] ?? row?.[f.from.via]));
      data[f.name] = src ? src[f.from.col] : null;
    }
    const match = editing ? Object.fromEntries(cfg.pk.map(k => [k, row[k]])) : null;
    if (!await save(name, data, match)) return;
    dlg.close();
    toast(editing ? 'Cambios guardados' : 'Registro añadido ✅');
    route();
  };
}

async function removeRow(name, row) {
  const cfg = TABLES[name];
  if (!confirm(`¿Borrar este registro de ${cfg.title.toLowerCase()}? También se borrarán los datos que dependen de él.`)) return;
  const { error } = await db.from(name).delete().match(Object.fromEntries(cfg.pk.map(k => [k, row[k]])));
  if (error) return toast(traducir(error), true);
  toast('Registro borrado');
  route();
}

$('#menu').onclick = () => document.body.classList.toggle('menu-open');
window.addEventListener('hashchange', route);
route();
