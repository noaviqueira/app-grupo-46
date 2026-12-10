import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, TABLES } from './config.js';

const db = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const main = $('#main');
const nav = $('#nav');
const refCache = {};

// ---------- utilidades ----------
function toast(msg, error = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show' + (error ? ' error' : '');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.className = 'toast'), 3000);
}

async function load(table, order) {
  const pk = TABLES[table]?.pk ?? [];
  let q = db.from(table).select('*');
  for (const c of (order ? [order] : pk)) q = q.order(c);
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

async function refRows(table) {
  if (!refCache[table]) refCache[table] = await load(table);
  return refCache[table];
}

function fmt(field, value, refs) {
  if (value === null || value === undefined || value === '') return '<span class="muted">—</span>';
  if (field.type === 'bool') return value ? '✅' : '❌';
  if (field.type === 'fk') {
    const row = refs[field.ref.table]?.find(r => String(r[field.ref.key]) === String(value));
    return esc(row ? field.ref.show(row) : value);
  }
  if (field.type === 'url') return `<a href="${esc(value)}" target="_blank" rel="noopener">Ver</a>`;
  if (field.type === 'time') return esc(String(value).slice(0, 5));
  return esc(value);
}

// ---------- navegación ----------
function renderNav(active) {
  const items = [['inicio', '🏠', 'Inicio'], ...Object.entries(TABLES).map(([k, t]) => [k, t.icon, t.title])];
  nav.innerHTML = items.map(([k, i, t]) =>
    `<a href="#${k}" class="${k === active ? 'active' : ''}"><span>${i}</span>${esc(t)}</a>`).join('');
}

async function route() {
  const [view, arg] = location.hash.slice(1).split('/');
  const v = view || 'inicio';
  renderNav(v === 'ficha' ? 'inicio' : v);
  document.body.classList.remove('menu-open');
  main.innerHTML = '<p class="muted">Cargando…</p>';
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
  const [dep, les, planes, fases, ses, tests] = await Promise.all(
    ['deportista', 'lesion', 'plan', 'fase', 'sesion', 'test_funcional'].map(t => load(t)));
  const stat = (n, l, h) => `<a class="stat" href="#${h}"><b>${n}</b><span>${l}</span></a>`;
  const rows = dep.map(d => {
    const ls = les.filter(l => l.dni === d.dni);
    const activa = ls.map(l => planes.find(p => p.numero_lesion === l.numero_lesion)).find(Boolean);
    const fs = activa ? fases.filter(f => f.id_plan === activa.id_plan) : [];
    const sup = fs.filter(f => f.estado === 'superada').length;
    const pct = fs.length ? Math.round((sup / fs.length) * 100) : 0;
    return `<a class="athlete" href="#ficha/${encodeURIComponent(d.dni)}">
      <div class="avatar">${esc(d.nombre[0])}</div>
      <div class="grow"><b>${esc(d.nombre)} ${esc(d.apellidos)}</b>
        <span class="muted">${esc(d.posicion ?? '')} · ${ls.length} lesión(es)</span>
        ${activa ? `<div class="bar"><i style="width:${pct}%"></i></div><span class="muted small">Plan ${activa.id_plan}: ${sup}/${fs.length} fases superadas</span>` : '<span class="muted small">Sin plan activo</span>'}
      </div><span class="chev">›</span></a>`;
  }).join('');
  main.innerHTML = `
    <h1>Recuperación de lesiones · Voleibol</h1>
    <div class="stats">
      ${stat(dep.length, 'Deportistas', 'deportista')}${stat(les.length, 'Lesiones', 'lesion')}
      ${stat(planes.length, 'Planes', 'plan')}${stat(ses.length, 'Sesiones', 'sesion')}
      ${stat(tests.length, 'Tests', 'test_funcional')}
    </div>
    <div class="head"><h2>Deportistas</h2><a class="btn" href="#deportista">Gestionar</a></div>
    <div class="list">${rows || '<p class="muted">Todavía no hay deportistas.</p>'}</div>`;
}

// ---------- ficha de un deportista ----------
async function renderFicha(dni) {
  const { data: d } = await db.from('deportista').select('*').eq('dni', dni).single();
  if (!d) { main.innerHTML = '<p>Deportista no encontrado.</p>'; return; }
  const { data: lesiones } = await db.from('lesion')
    .select('*, plan(*, fase(*, objetivo(*), sesion(*, sesion_ejercicio(*, ejercicio(nombre)))))')
    .eq('dni', dni).order('fecha_lesion', { ascending: false });
  const { data: tests } = await db.from('test_funcional')
    .select('*, fase(orden, id_plan), test_prueba(*, prueba(nombre, unidad))').eq('dni', dni).order('fecha');

  const estado = e => `<span class="pill ${esc((e ?? '').replace(' ', '-'))}">${esc(e ?? '—')}</span>`;
  const faseHtml = f => `
    <details class="fase" ${f.estado === 'en curso' ? 'open' : ''}>
      <summary><b>Fase ${f.orden}</b> · ${f.duracion_dias ?? '?'} días ${estado(f.estado)}</summary>
      <p class="muted">Criterio de paso: ${esc(f.criterio_paso ?? '—')}</p>
      <h4>🎯 Objetivos</h4>
      <ul>${f.objetivo.map(o => `<li>${o.cumplido ? '✅' : '⬜'} ${esc(o.descripcion)} <span class="muted">(${esc(o.valor_alcanzado ?? '—')} / ${esc(o.valor_meta ?? '—')})</span></li>`).join('') || '<li class="muted">Sin objetivos</li>'}</ul>
      <h4>📅 Sesiones</h4>
      <ul>${f.sesion.sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? '')).map(s => `<li>${s.realizada ? '✅' : '⬜'} ${esc(s.fecha ?? '')} ${esc((s.hora ?? '').slice(0, 5))} · RPE ${esc(s.rpe ?? '—')} · dolor ${esc(s.dolor ?? '—')}
        <div class="muted small">${s.sesion_ejercicio.map(se => `${esc(se.ejercicio?.nombre)} ${se.series ?? ''}×${se.repeticiones ?? '—'}`).join(' · ')}</div></li>`).join('') || '<li class="muted">Sin sesiones</li>'}</ul>
    </details>`;

  const lesHtml = lesiones.map(l => {
    const p = Array.isArray(l.plan) ? l.plan[0] : l.plan;
    return `<div class="card">
      <div class="head"><h3>🩹 ${esc(l.nombre_lesion)}</h3>${estado(l.gravedad)}</div>
      <p class="muted">${esc(l.zona_corporal ?? '')} ${esc(l.lado ?? '')} · ${esc(l.fecha_lesion ?? '')}</p>
      ${p ? `<p>📋 <b>Plan ${p.id_plan}</b>: ${esc(p.fecha_inicio ?? '?')} → vuelta prevista ${esc(p.fecha_vuelta_prevista ?? '?')}</p>
        ${p.fase.sort((a, b) => a.orden - b.orden).map(faseHtml).join('')}` : '<p class="muted">Sin plan de recuperación.</p>'}
    </div>`;
  }).join('');

  const testHtml = tests.map(t => `<div class="card">
      <div class="head"><h3>🧪 Test ${t.id_test} · ${esc(t.fecha ?? '')}</h3>${estado(t.decision)}</div>
      <p class="muted">Fase ${esc(t.fase?.orden)} del plan ${esc(t.fase?.id_plan)} · dolor medio ${esc(t.dolor_medio ?? '—')}</p>
      <ul>${t.test_prueba.map(tp => `<li>${tp.superada ? '✅' : '❌'} ${esc(tp.prueba?.nombre)}: ${esc(tp.resultado_obtenido)} ${esc(tp.unidad_registrada ?? tp.prueba?.unidad ?? '')} <span class="muted">(${esc(tp.lado_evaluado ?? '')}, ${esc(tp.num_intentos ?? '?')} intentos)</span></li>`).join('') || '<li class="muted">Sin pruebas</li>'}</ul>
    </div>`).join('');

  main.innerHTML = `
    <a href="#inicio" class="back">‹ Inicio</a>
    <div class="profile card">
      <div class="avatar big">${esc(d.nombre[0])}</div>
      <div><h1>${esc(d.nombre)} ${esc(d.apellidos)}</h1>
      <p class="muted">DNI ${esc(d.dni)} · ${esc(d.posicion ?? '')} · ${esc(d.anios_experiencia ?? '?')} años de experiencia<br>
      ${esc(d.altura ?? '?')} m · ${esc(d.peso ?? '?')} kg · ${esc(d.email ?? '')}</p></div>
    </div>
    <h2>Lesiones y planes</h2>${lesHtml || '<p class="muted">Sin lesiones registradas.</p>'}
    <h2>Tests funcionales</h2>${testHtml || '<p class="muted">Sin tests.</p>'}`;
}

// ---------- tablas (alta, edición y borrado) ----------
async function renderTable(name) {
  const cfg = TABLES[name];
  const fkTables = [...new Set(cfg.fields.filter(f => f.type === 'fk').map(f => f.ref.table))];
  for (const t of fkTables) delete refCache[t];
  const [rows, ...refList] = await Promise.all([load(name), ...fkTables.map(refRows)]);
  const refs = Object.fromEntries(fkTables.map((t, i) => [t, refList[i]]));

  main.innerHTML = `
    <div class="head"><h1>${cfg.icon} ${esc(cfg.title)}</h1>
      <button class="btn primary" id="add">+ Añadir ${esc(cfg.single)}</button></div>
    <input id="search" class="search" placeholder="Buscar…">
    <div class="table-wrap"><table>
      <thead><tr>${cfg.fields.map(f => `<th>${esc(f.label)}</th>`).join('')}<th></th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr data-i="${i}">${cfg.fields.map(f => `<td data-label="${esc(f.label)}">${fmt(f, r[f.name], refs)}</td>`).join('')}
        <td class="actions"><button class="icon" data-edit="${i}" title="Editar">✏️</button><button class="icon" data-del="${i}" title="Borrar">🗑️</button></td></tr>`).join('')}
      </tbody></table>
      ${rows.length ? '' : '<p class="muted pad">No hay registros todavía.</p>'}</div>`;

  $('#add').onclick = () => openForm(name, null, refs);
  $('#search').oninput = e => {
    const q = e.target.value.toLowerCase();
    main.querySelectorAll('tbody tr').forEach(tr => (tr.hidden = !tr.textContent.toLowerCase().includes(q)));
  };
  main.querySelectorAll('[data-edit]').forEach(b => (b.onclick = () => openForm(name, rows[b.dataset.edit], refs)));
  main.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => removeRow(name, rows[b.dataset.del])));
}

function inputFor(f, value, refs, editing) {
  const v = value ?? '';
  const req = f.required ? 'required' : '';
  const locked = editing && TABLES_PK_LOCK(f) ? 'disabled' : '';
  if (f.type === 'fk') {
    return `<select name="${f.name}" ${req} ${locked}><option value="">— Elegir —</option>${refs[f.ref.table].map(r =>
      `<option value="${esc(r[f.ref.key])}" ${String(r[f.ref.key]) === String(v) ? 'selected' : ''}>${esc(f.ref.show(r))}</option>`).join('')}</select>`;
  }
  if (f.type === 'select') {
    return `<select name="${f.name}" ${req}><option value="">—</option>${f.options.map(o =>
      `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  }
  if (f.type === 'bool') return `<label class="switch"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}> Sí</label>`;
  if (f.type === 'textarea') return `<textarea name="${f.name}" rows="3" ${req}>${esc(v)}</textarea>`;
  const extra = ['step', 'min', 'max'].filter(a => f[a] !== undefined).map(a => `${a}="${f[a]}"`).join(' ');
  const val = f.type === 'time' ? String(v).slice(0, 5) : v;
  return `<input type="${f.type}" name="${f.name}" value="${esc(val)}" ${extra} ${req} ${locked}>`;
}

let currentPk = [];
function TABLES_PK_LOCK(f) { return currentPk.includes(f.name); }

function openForm(name, row, refs) {
  const cfg = TABLES[name];
  currentPk = cfg.pk;
  const editing = !!row;
  const fields = cfg.fields.filter(f => !(f.auto && !editing));
  const dlg = $('#dialog');
  dlg.innerHTML = `<form method="dialog" class="form">
    <h2>${editing ? 'Editar' : 'Nuevo'} ${esc(cfg.single)}</h2>
    ${fields.map(f => `<label class="field"><span>${esc(f.label)}${f.required ? ' *' : ''}</span>
      ${f.auto ? `<input value="${esc(row[f.name])}" disabled>` : inputFor(f, row?.[f.name], refs, editing)}</label>`).join('')}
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
      const raw = fd.get(f.name);
      data[f.name] = raw === '' || raw === null ? null : (f.type === 'number' ? Number(raw) : raw);
    }
    const match = editing ? Object.fromEntries(cfg.pk.map(k => [k, row[k]])) : null;
    const { error } = editing ? await db.from(name).update(data).match(match) : await db.from(name).insert(data);
    if (error) return toast(traducir(error), true);
    dlg.close();
    toast(editing ? 'Cambios guardados' : 'Registro añadido');
    Object.keys(refCache).forEach(k => delete refCache[k]);
    renderTable(name);
  };
}

async function removeRow(name, row) {
  const cfg = TABLES[name];
  if (!confirm(`¿Borrar este registro de ${cfg.title.toLowerCase()}? También se borrarán los datos que dependen de él.`)) return;
  const { error } = await db.from(name).delete().match(Object.fromEntries(cfg.pk.map(k => [k, row[k]])));
  if (error) return toast(traducir(error), true);
  toast('Registro borrado');
  renderTable(name);
}

function traducir(e) {
  if (e.code === '23505') return 'Ya existe un registro con esa clave.';
  if (e.code === '23503') return 'El registro relacionado no existe.';
  if (e.code === '23514') return 'Algún valor está fuera del rango permitido.';
  if (e.code === '23502') return 'Falta un campo obligatorio.';
  return e.message;
}

$('#menu').onclick = () => document.body.classList.toggle('menu-open');
window.addEventListener('hashchange', route);
route();
