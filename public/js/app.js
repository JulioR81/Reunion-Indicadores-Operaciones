const { createClient } = window.supabase;
import { SUPABASE_URL, SUPABASE_KEY, META_AUDITORIA, REGISTRO_ABIERTO } from './config.js';
import { TABLAS, GRUPOS } from './tablas.js';

// Enlace de invitación o de cambio de contraseña: se lee antes de que Supabase limpie la dirección.
const TIPO_ENLACE = new URLSearchParams(location.hash.slice(1)).get('type');
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (s) => document.querySelector(s);
const RANGO = { lector: 1, editor: 2, admin: 3 };
const S = { user: null, perfil: null, cache: {}, resumen: [], obs: [], plan: [], tipos: [] };

/* ---------------- utilidades ---------------- */
function el(tag, props = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  hijos.flat().forEach((h) => h != null && e.append(h instanceof Node ? h : document.createTextNode(String(h))));
  return e;
}
const fmtN = (v, d = 0) => (v == null || v === '' || !isFinite(v) ? '—' : Number(v).toLocaleString('es-PE', { minimumFractionDigits: d, maximumFractionDigits: d }));
const soles = (v, d = 0) => (v == null || !isFinite(v) ? '—' : 'S/ ' + fmtN(v, d));
const pct = (v) => (v == null || !isFinite(v) ? '—' : fmtN(v, 1) + '%');
const varTxt = (v) => (v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + fmtN(v, 1) + '%');
const varCls = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
const audCls = (v) => (v == null ? '' : v >= META_AUDITORIA ? 'ok' : 'bad');
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const fmtMes = (s) => (s ? MESES[+String(s).slice(5, 7) - 1] + ' ' + String(s).slice(0, 4) : '—');
const fmtFecha = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '—');
const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const puede = (min) => S.perfil && RANGO[S.perfil.rol] >= RANGO[min];

const ENLACE_OK = /^(https:\/\/|\\\\|[A-Za-z]:\\)/;
function abrirArchivo(url, ev) {
  if (ev) { ev.preventDefault(); ev.stopPropagation(); }
  if (!url || !ENLACE_OK.test(url)) return;
  if (url.startsWith('https://')) { window.open(url, '_blank', 'noopener'); return; }
  const listo = () => toast('Ruta copiada. Pégala en el Explorador de Windows (Win+E, barra de dirección).');
  if (navigator.clipboard) navigator.clipboard.writeText(url).then(listo, () => prompt('Copia esta ruta y pégala en el Explorador de Windows:', url));
  else prompt('Copia esta ruta y pégala en el Explorador de Windows:', url);
}
function linkArchivo(url, texto, titulo) {
  return el('a', { href: url.startsWith('https://') ? url : '#', class: 'lnk', target: '_blank', rel: 'noopener', title: titulo || (url.startsWith('https://') ? 'Abrir archivo de auditoría' : 'Copiar ruta del archivo: ' + url), onclick: (e) => abrirArchivo(url, e) }, texto);
}
function toast(msg, err) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => (t.hidden = true), err ? 6000 : 3000);
}
function errMsg(e) {
  if (!e) return 'Error desconocido.';
  const m = String(e.message || e);
  if (e.code === '23505') return 'Ya existe un registro con esos mismos datos (tienda, fecha o mes repetidos).';
  if (e.code === '23503') return m.includes('delete') || m.includes('still referenced') ? 'No se puede eliminar: hay otros registros que dependen de este.' : 'Uno de los valores elegidos no existe en su tabla de origen.';
  if (e.code === '23514') return 'Algún valor no cumple las reglas de la base de datos (rango, formato o coherencia).';
  if (e.code === '23502') return 'Falta completar un campo obligatorio.';
  if (e.code === '42501' || m.includes('row-level security')) return 'No tienes permiso para esta acción.';
  if (m.includes('Invalid login')) return 'Correo o contraseña incorrectos.';
  if (m.includes('Email not confirmed')) return 'Aún no confirmas tu correo. Revisa tu bandeja (y spam).';
  if (m.includes('already registered')) return 'Ese correo ya está registrado. Usa "Ingresar".';
  if (m.includes('Failed to fetch')) return 'Sin conexión con el servidor. Revisa tu internet.';
  return m;
}
function confirmar(titulo, texto) {
  const d = $('#conf');
  $('#conf-tit').textContent = titulo; $('#conf-txt').textContent = texto;
  d.returnValue = ''; d.showModal();
  return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue === 'si'), { once: true }));
}

/* ---------------- acceso ---------------- */
let modoRegistro = false, recuperando = ['invite', 'recovery'].includes(TIPO_ENLACE);
if (!REGISTRO_ABIERTO) $('#b-modo').hidden = true;
function pedirClave(invitado) {
  vista('#v-login'); $('#f-login').hidden = true; $('#f-nueva').hidden = false;
  $('#nueva-txt').textContent = invitado ? 'Bienvenido. Crea tu contraseña para entrar (mínimo 8 caracteres).' : 'Escribe tu nueva contraseña (mínimo 8 caracteres).';
}
if (recuperando) pedirClave(TIPO_ENLACE === 'invite');
function vista(id) { ['#v-login', '#v-espera', '#v-app'].forEach((v) => ($(v).hidden = v !== id)); }

$('#b-modo').addEventListener('click', () => {
  modoRegistro = !modoRegistro;
  $('#l-nombre').hidden = !modoRegistro;
  $('#b-login').textContent = modoRegistro ? 'Solicitar acceso' : 'Ingresar';
  $('#b-modo').textContent = modoRegistro ? 'Ya tengo cuenta' : 'Solicitar acceso';
  $('#login-msg').textContent = '';
});
$('#f-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, msg = $('#login-msg');
  msg.className = 'msg err';
  if (!f.checkValidity()) { msg.textContent = 'Escribe un correo válido y una contraseña de al menos 8 caracteres.'; return; }
  const email = f.email.value.trim(), password = f.password.value;
  $('#b-login').disabled = true;
  try {
    if (modoRegistro) {
      const nombre = f.nombre.value.trim();
      if (nombre.length < 3) { msg.textContent = 'Escribe tu nombre y cargo.'; return; }
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { nombre }, emailRedirectTo: location.origin } });
      if (error) throw error;
      msg.className = 'msg ok';
      msg.textContent = data.session ? 'Cuenta creada.' : 'Te enviamos un correo para confirmar tu cuenta. Luego un administrador aprobará tu acceso.';
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (err) { msg.textContent = errMsg(err); } finally { $('#b-login').disabled = false; }
});
$('#b-olvide').addEventListener('click', async () => {
  const email = $('#f-login').email.value.trim(), msg = $('#login-msg');
  if (!email) { msg.className = 'msg err'; msg.textContent = 'Escribe primero tu correo.'; return; }
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
  msg.className = error ? 'msg err' : 'msg ok';
  msg.textContent = error ? errMsg(error) : 'Si el correo existe, te llegará un enlace para cambiar la contraseña.';
});
$('#f-nueva').addEventListener('submit', async (e) => {
  e.preventDefault();
  const p = e.target.password.value;
  if (p.length < 8) { $('#nueva-msg').textContent = 'Mínimo 8 caracteres.'; return; }
  const { error } = await sb.auth.updateUser({ password: p });
  if (error) { $('#nueva-msg').className = 'msg err'; $('#nueva-msg').textContent = errMsg(error); return; }
  recuperando = false; $('#f-nueva').hidden = true; $('#f-login').hidden = false; toast('Contraseña actualizada.'); iniciar();
});
const salir = async () => { await sb.auth.signOut(); location.hash = ''; vista('#v-login'); };
$('#b-salir').addEventListener('click', salir);
$('#b-salir2').addEventListener('click', salir);

sb.auth.onAuthStateChange((ev, session) => {
  if (ev === 'PASSWORD_RECOVERY') { recuperando = true; pedirClave(false); return; }
  if (ev === 'SIGNED_IN' && (!S.user || S.user.id !== session.user.id)) setTimeout(iniciar, 0);
  if (ev === 'SIGNED_OUT') { S.user = null; S.perfil = null; }
});

async function iniciar() {
  if (recuperando) return;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { vista('#v-login'); return; }
  S.user = session.user;
  const { data: perfil } = await sb.from('perfiles').select('*').eq('user_id', S.user.id).maybeSingle();
  S.perfil = perfil;
  if (!perfil || !perfil.activo) { vista('#v-espera'); return; }
  vista('#v-app');
  $('#u-nombre').textContent = perfil.nombre || perfil.correo;
  $('#u-rol').textContent = perfil.rol;
  document.querySelectorAll('[data-min]').forEach((n) => (n.hidden = !puede(n.dataset.min)));
  const { data: tipos } = await sb.from('tipos_auditoria').select('*').order('orden');
  S.tipos = tipos || [];
  ir(location.hash.slice(1) || 'tablero');
}

/* ---------------- navegación ---------------- */
function ir(v) {
  const btn = document.querySelector(`#nav [data-v="${v}"]`);
  if (!btn || btn.hidden) v = 'tablero';
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  document.querySelectorAll('.vista').forEach((s) => (s.hidden = s.id !== 's-' + v));
  history.replaceState(null, '', '#' + v);
  ({ tablero: cargarTablero, datos: abrirDatos, importar: abrirImportar, usuarios: cargarUsuarios, historial: cargarHistorial })[v]();
}
document.querySelectorAll('#nav button').forEach((b) => b.addEventListener('click', () => ir(b.dataset.v)));

/* ---------------- TABLERO ---------------- */
$('#meta').textContent = META_AUDITORIA + '%';
async function cargarTablero() {
  const [r, o, p, rs, ln] = await Promise.all([
    sb.from('v_resumen_tienda').select('*').order('cod'),
    sb.from('auditoria_observaciones').select('*').order('mes', { ascending: false }),
    sb.from('plan_acciones').select('*, tipos_auditoria(nombre)').neq('estado', 'Cumplido').order('fecha_compromiso'),
    sb.from('v_respaldo').select('*').order('tienda_cod').order('nivel_siguiente', { ascending: false }).order('nombre'),
    sb.from('auditoria_notas').select('tienda_cod, mes, archivo_url, tipos_auditoria(nombre)').not('archivo_url', 'is', null).order('mes', { ascending: false }),
  ]);
  if (r.error) { toast(errMsg(r.error), true); return; }
  S.resumen = r.data; S.obs = o.data || []; S.plan = p.data || []; S.resp = rs.data || [];
  const nResp = {}; S.resp.forEach((x) => (nResp[x.tienda_cod] = (nResp[x.tienda_cod] || 0) + 1));
  S.resumen.forEach((x) => (x.respaldo = nResp[x.cod] || 0));
  const TIPO_K = { Calidad: 'aud_calidad', Operativa: 'aud_operativa', 'Experiencia de Cliente': 'aud_experiencia', 'TER Total': 'aud_ter' };
  S.links = {};
  (ln.data || []).forEach((n) => {
    const x = S.resumen.find((y) => y.cod === n.tienda_cod), k = TIPO_K[n.tipos_auditoria?.nombre];
    if (x && k && n.mes === x.aud_mes && !S.links[x.cod + '|' + k]) S.links[x.cod + '|' + k] = n.archivo_url;
  });
  (S.obs || []).forEach((o) => { const x = S.resumen.find((y) => y.cod === o.tienda_cod); if (x && o.archivo_url && o.mes === x.aud_mes && !S.links[x.cod + '|informe']) S.links[x.cod + '|informe'] = o.archivo_url; });
  llenarSelector();
  pintarTablero();
}
function grupos() {
  const marcas = [...new Map(S.resumen.map((x) => [x.marca, x.marca_nombre])).entries()];
  const sups = [...new Map(S.resumen.filter((x) => x.supervisor_id).map((x) => [x.supervisor_id, x.supervisor])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  return { marcas, sups };
}
function llenarSelector() {
  const sel = $('#f-sel'), val = sel.value || 'TOTAL', { marcas, sups } = grupos();
  const og = (l, ops) => el('optgroup', { label: l }, ops.map(([v, t]) => el('option', { value: v, text: t })));
  sel.replaceChildren(
    og('Totales', [['TOTAL', 'Total Mambrino'], ...marcas.map(([c, n]) => ['M:' + c, 'Total ' + n])]),
    og('Supervisores', sups.map(([id, n]) => ['S:' + id, n])),
    ...marcas.map(([c, n]) => og(n, S.resumen.filter((x) => x.marca === c).map((x) => ['T:' + x.cod, x.restaurante]))),
  );
  sel.value = [...sel.options].some((o) => o.value === val) ? val : 'TOTAL';
}
$('#f-sel').addEventListener('change', pintarTablero);
function filasDe(sel) {
  if (sel === 'TOTAL') return S.resumen;
  const [t, v] = [sel.slice(0, 1), sel.slice(2)];
  return S.resumen.filter((x) => (t === 'M' ? x.marca === v : t === 'S' ? String(x.supervisor_id) === v : x.cod === v));
}
function agregar(rows) {
  const sum = (k, f = () => true) => rows.filter(f).reduce((a, x) => a + (+x[k] || 0), 0);
  const conAA = (k) => (x) => x[k + '_aa'] != null && x[k] != null;
  const vr = (k) => { const aa = sum(k + '_aa', conAA(k)); return aa ? (sum(k, conAA(k)) / aa - 1) * 100 : null; };
  const tkp = (v, c) => { const cc = sum(c); return cc ? sum(v) / cc : null; };
  const tkpAA = (v, c) => { const f = (x) => x[v + '_aa'] != null && x[c + '_aa']; const cc = sum(c + '_aa', f); return cc ? sum(v + '_aa', f) / cc : null; };
  const tkpCmp = (v, c) => { const f = (x) => x[v + '_aa'] != null && x[c + '_aa']; const cc = sum(c, f); const now = cc ? sum(v, f) / cc : null; const aa = tkpAA(v, c); return now && aa ? (now / aa - 1) * 100 : null; };
  const prom = (k) => { const l = rows.map((x) => x[k]).filter((v) => v != null).map(Number); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null; };
  return {
    venta_dia: sum('venta_dia'), venta_mes: sum('venta_mes'), clientes_dia: sum('clientes_dia'), clientes_mes: sum('clientes_mes'),
    var_venta_dia: vr('venta_dia'), var_venta_mes: vr('venta_mes'), var_clientes_dia: vr('clientes_dia'), var_clientes_mes: vr('clientes_mes'),
    tkp_dia: tkp('venta_dia', 'clientes_dia'), tkp_mes: tkp('venta_mes', 'clientes_mes'),
    var_tkp_dia: tkpCmp('venta_dia', 'clientes_dia'), var_tkp_mes: tkpCmp('venta_mes', 'clientes_mes'),
    aud_calidad: prom('aud_calidad'), aud_operativa: prom('aud_operativa'), aud_experiencia: prom('aud_experiencia'), aud_ter: prom('aud_ter'),
    preguntas: sum('preguntas_penalizadas'), respaldo: sum('respaldo'),
    fecha: rows.map((x) => x.fecha_corte).filter(Boolean).sort().pop(), aud_mes: rows.map((x) => x.aud_mes).filter(Boolean).sort().pop(),
  };
}
function pintarTablero() {
  const sel = $('#f-sel').value, rows = filasDe(sel), a = agregar(rows);
  $('#t-titulo').textContent = $('#f-sel').selectedOptions[0]?.textContent || 'Total Mambrino';
  const t1 = rows.length === 1 ? rows[0] : null;
  $('#t-sub').textContent = (t1 && t1.supervisor ? `Supervisor: ${t1.supervisor} · Tlf. ${t1.telefono || '—'} · ` : `${rows.length} tiendas · `) +
    `Venta al ${fmtFecha(a.fecha)} (día anterior y acumulado del mes)`;
  const set = (id, txt, cls) => { const n = $(id); n.textContent = txt; n.className = n.className.replace(/\b(up|down)\b/g, '').trim() + (cls ? ' ' + cls : ''); };
  set('#k-vd', soles(a.venta_dia)); set('#k-vdv', varTxt(a.var_venta_dia), varCls(a.var_venta_dia));
  set('#k-vm', soles(a.venta_mes)); set('#k-vmv', varTxt(a.var_venta_mes), varCls(a.var_venta_mes));
  set('#k-cd', fmtN(a.clientes_dia)); set('#k-cdv', varTxt(a.var_clientes_dia), varCls(a.var_clientes_dia));
  set('#k-cm', fmtN(a.clientes_mes)); set('#k-cmv', varTxt(a.var_clientes_mes), varCls(a.var_clientes_mes));
  set('#k-td', soles(a.tkp_dia, 1)); set('#k-tdv', varTxt(a.var_tkp_dia), varCls(a.var_tkp_dia));
  set('#k-tm', soles(a.tkp_mes, 1)); set('#k-tmv', varTxt(a.var_tkp_mes), varCls(a.var_tkp_mes));
  $('#aud-mes').textContent = a.aud_mes ? '· última nota: ' + fmtMes(a.aud_mes) + (rows.length > 1 ? ' (promedio de tiendas)' : '') : '';
  $('#aud-cards').replaceChildren(...[['aud_ter', 'Nota TER (40% Operativa + 60% Calidad)'], ['aud_calidad', 'Calidad'], ['aud_operativa', 'Operativa'], ['aud_experiencia', 'Experiencia de Cliente']].map(([k, t]) => {
    const v = a[k], url = t1 && (S.links[t1.cod + '|' + k] || S.links[t1.cod + '|informe']);
    return el('div', { class: 'card' }, el('h3', { text: t }), url ? linkArchivo(url, '📄 Ver archivo de auditoría') : '',
      el('div', { class: 'kpi' }, el('b', { text: pct(v) }), el('span', { class: 'lbl ' + audCls(v), text: v == null ? '' : v >= META_AUDITORIA ? '✓ Cumple' : '✗ ' + fmtN(META_AUDITORIA - v, 1) + ' pts debajo' })),
      el('div', { class: 'meter' }, el('i', { style: `width:${Math.max(0, Math.min(100, v || 0))}%;background:var(--${v >= META_AUDITORIA ? 'ok' : 'bad'})` }), el('s', { style: `left:${META_AUDITORIA}%` })));
  }));
  pintarComparativo(sel);
  pintarRespaldo(rows);
  pintarObs(rows);
  pintarPlan(rows);
}
function pintarComparativo(sel) {
  const { marcas, sups } = grupos(), cuerpo = [];
  const fila = (nombre, sup, a, clave, cls) => {
    const tr = el('tr', { class: 'click ' + (cls || '') + (clave === sel ? ' sel' : ''), onclick: () => { $('#f-sel').value = clave; pintarTablero(); } },
      el('td', { text: nombre }), el('td', { text: sup || '' }),
      el('td', { class: 'n', text: soles(a.venta_dia) }), el('td', { class: 'n ' + varCls(a.var_venta_dia), text: varTxt(a.var_venta_dia) }),
      el('td', { class: 'n', text: soles(a.venta_mes) }), el('td', { class: 'n ' + varCls(a.var_venta_mes), text: varTxt(a.var_venta_mes) }),
      el('td', { class: 'n', text: fmtN(a.clientes_mes) }), el('td', { class: 'n ' + varCls(a.var_clientes_mes), text: varTxt(a.var_clientes_mes) }),
      el('td', { class: 'n', text: soles(a.tkp_mes, 1) }), el('td', { class: 'n ' + varCls(a.var_tkp_mes), text: varTxt(a.var_tkp_mes) }),
      ...['aud_calidad', 'aud_operativa', 'aud_experiencia', 'aud_ter'].map((k) => {
        const url = clave.startsWith('T:') && (S.links[clave.slice(2) + '|' + k] || S.links[clave.slice(2) + '|informe']);
        return el('td', { class: 'n ' + audCls(a[k]) }, url ? linkArchivo(url, pct(a[k]) + ' ↗') : pct(a[k]));
      }),
      el('td', { class: 'n', text: fmtN(a.preguntas) }), el('td', { class: 'n', text: fmtN(a.respaldo) }));
    cuerpo.push(tr);
  };
  marcas.forEach(([c, n]) => {
    const rs = S.resumen.filter((x) => x.marca === c);
    rs.forEach((x) => fila(x.restaurante, x.supervisor, agregar([x]), 'T:' + x.cod));
    fila('Total ' + n, '', agregar(rs), 'M:' + c, 'marca');
  });
  fila('Total Mambrino', '', agregar(S.resumen), 'TOTAL', 'tot');
  sups.forEach(([id, n]) => fila('Supervisor: ' + n, '', agregar(S.resumen.filter((x) => x.supervisor_id === id)), 'S:' + id, 'sup'));
  $('#t-comp tbody').replaceChildren(...cuerpo);
}
function pintarRespaldo(rows) {
  const cods = new Set(rows.map((r) => r.cod));
  const lista = (S.resp || []).filter((x) => cods.has(x.tienda_cod));
  $('#r-total').textContent = fmtN(lista.length);
  const conR = new Set(lista.map((x) => x.tienda_cod)).size;
  $('#r-sub').textContent = rows.length > 1 ? `${conR} de ${rows.length} tiendas tienen al menos uno` : (lista.length ? '' : 'Sin colaboradores de respaldo');
  const porPuesto = d3group(lista, (x) => x.puesto_siguiente);
  $('#r-puestos').replaceChildren(...(porPuesto.length ? porPuesto.map(([p, l]) => el('div', { class: 'kpi sm' }, el('span', { text: p }), el('b', { text: fmtN(l.length) })))
    : [el('p', { class: 'muted', text: 'No hay colaboradores registrados para esta selección.' })]));
  const tb = $('#t-resp tbody');
  if (!lista.length) { tb.replaceChildren(el('tr', {}, el('td', { colSpan: 5, class: 'muted', text: 'Sin colaboradores de respaldo. Se cargan en Importar (archivo de RRHH) o en Mantenimiento › Personas.' }))); return; }
  tb.replaceChildren(...lista.map((x) => el('tr', {}, el('td', { text: x.restaurante }), el('td', { text: x.nombre }), el('td', { text: x.puesto_actual }),
    el('td', { text: x.puesto_siguiente }), el('td', { text: fmtFecha(x.fecha_identificacion) }))));
}
function d3group(lista, f) {
  const m = new Map(); lista.forEach((x) => { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
}
function pintarObs(rows) {
  const box = $('#obs');
  if (rows.length > 3) { box.replaceChildren(el('p', { class: 'muted', text: 'Elige una tienda (o un supervisor con pocas tiendas) para ver lo que escribió el auditor.' })); return; }
  const lista = rows.map((r) => S.obs.find((o) => o.tienda_cod === r.cod)).filter(Boolean);
  if (!lista.length) { box.replaceChildren(el('p', { class: 'muted', text: 'No hay observaciones registradas para esta selección.' })); return; }
  const ul = (t, txt) => el('div', {}, el('span', { class: 'lbl', text: t }), el('ul', {}, String(txt || '—').split('\n').filter(Boolean).map((l) => el('li', { text: l }))));
  box.replaceChildren(...lista.map((o) => el('div', { class: 'card obs' },
    el('h4', { text: o.tienda_cod + ' · ' + fmtMes(o.mes) + ' ' }, o.archivo_url ? linkArchivo(o.archivo_url, '📄 Ver informe') : ''),
    el('span', { class: 'lbl', text: `Encargado de turno: ${o.encargado_turno || '—'} · Encargado de cocina: ${o.encargado_cocina || '—'}` }),
    ul('Hallazgos', o.hallazgos), ul('Puntos a tomar en cuenta', o.tomar_en_cuenta), ul('Entrenamiento', o.entrenamiento))));
}
function pintarPlan(rows) {
  const cods = new Set(rows.map((r) => r.cod)), h = hoy();
  const lista = S.plan.filter((p) => cods.has(p.tienda_cod));
  const box = $('#plan-ab');
  if (!lista.length) { box.replaceChildren(el('p', { class: 'muted', text: 'Sin acciones abiertas para esta selección.' })); return; }
  box.replaceChildren(...lista.slice(0, 12).map((p) => el('div', { class: 'plan-it' },
    el('b', { text: `${p.tienda_cod} · ${p.tipos_auditoria?.nombre || ''} · ${p.estado}` }), el('br'),
    el('span', { text: p.accion }), el('br'),
    el('span', { class: 'lbl ' + (p.fecha_compromiso < h ? 'bad' : ''), text: `Responsable: ${p.responsable} · Compromiso: ${fmtFecha(p.fecha_compromiso)}${p.fecha_compromiso < h ? ' (vencida)' : ''}` }))),
  lista.length > 12 ? el('p', { class: 'muted', text: `y ${lista.length - 12} más en Mantenimiento › Plan de acción.` }) : '');
}

/* ---------------- MANTENIMIENTO (CRUD genérico) ---------------- */
const D = { tabla: 'plan_acciones', pag: 0, tam: 50, orden: null, total: 0, filas: [] };
async function catalogo(ref, force) {
  if (!S.cache[ref] || force) {
    const t = TABLAS[ref];
    const { data, error } = await sb.from(ref).select('*').order(t ? t.orden[0] : 'id', { ascending: true }).limit(2000);
    if (error) throw error;
    S.cache[ref] = data;
  }
  return S.cache[ref];
}
function etiquetaFk(c, v) {
  if (v == null || v === '') return '—';
  const r = (S.cache[c.ref] || []).find((x) => String(x[c.refKey]) === String(v));
  return r ? c.refLabel(r) : String(v);
}
function abrirDatos() {
  const sel = $('#d-tabla');
  if (!sel.options.length) {
    sel.replaceChildren(...GRUPOS.map(([g, ts]) => el('optgroup', { label: g }, ts.map((t) => el('option', { value: t, text: TABLAS[t].titulo })))));
    sel.value = D.tabla;
  }
  cargarDatos();
}
$('#d-tabla').addEventListener('change', (e) => { D.tabla = e.target.value; D.pag = 0; D.orden = null; $('#d-buscar').value = ''; cargarDatos(); });
let tBuscar;
$('#d-buscar').addEventListener('input', () => { clearTimeout(tBuscar); tBuscar = setTimeout(() => { D.pag = 0; cargarDatos(); }, 350); });
$('#d-tienda').addEventListener('change', () => { D.pag = 0; cargarDatos(); });
$('#d-prev').addEventListener('click', () => { if (D.pag > 0) { D.pag--; cargarDatos(); } });
$('#d-next').addEventListener('click', () => { if ((D.pag + 1) * D.tam < D.total) { D.pag++; cargarDatos(); } });

function consulta(cfg, conCount) {
  let q = sb.from(D.tabla).select('*', conCount ? { count: 'exact' } : undefined);
  const txt = $('#d-buscar').value.trim().replace(/[,()*%"\\]/g, ' ').trim();
  if (txt) q = q.or(cfg.buscar.map((k) => `${k}.ilike."*${txt}*"`).join(','));
  const ti = $('#d-tienda').value;
  if (cfg.porTienda && ti) q = q.eq('tienda_cod', ti);
  const [col, asc] = D.orden || cfg.orden;
  q = q.order(col, { ascending: asc, nullsFirst: false });
  if (cfg.pk !== col) q = q.order(cfg.pk, { ascending: false });
  return q;
}
async function cargarDatos() {
  const cfg = TABLAS[D.tabla];
  $('#d-titulo').textContent = cfg.titulo;
  try {
    await Promise.all(cfg.campos.filter((c) => c.t === 'fk').map((c) => catalogo(c.ref)));
    const ts = await catalogo('tiendas');
    const st = $('#d-tienda');
    st.hidden = !cfg.porTienda;
    if (st.options.length !== ts.length + 1) {
      const v = st.value;
      st.replaceChildren(el('option', { value: '', text: 'Todas las tiendas' }), ...ts.map((t) => el('option', { value: t.cod, text: t.cod + ' ' + t.nombre })));
      st.value = v;
    }
    const { data, count, error } = await consulta(cfg, true).range(D.pag * D.tam, D.pag * D.tam + D.tam - 1);
    if (error) throw error;
    D.filas = data; D.total = count || 0;
  } catch (e) { toast(errMsg(e), true); return; }
  const cols = cfg.campos.filter((c) => c.lista);
  const [oc, oa] = D.orden || cfg.orden;
  $('#d-tbl thead').replaceChildren(el('tr', {}, cols.map((c) => el('th', {
    class: 'sort' + (['int', 'num', 'pct'].includes(c.t) ? ' n' : ''), text: c.l + (oc === c.k ? (oa ? ' ▲' : ' ▼') : ''), title: 'Ordenar',
    onclick: () => { D.orden = [c.k, oc === c.k ? !oa : true]; cargarDatos(); },
  })), el('th', { class: 'acc', text: '' })));
  const tb = $('#d-tbl tbody');
  if (!D.filas.length) { tb.replaceChildren(el('tr', {}, el('td', { colSpan: cols.length + 1, class: 'muted', text: 'No hay registros con este filtro.' }))); }
  else tb.replaceChildren(...D.filas.map((r) => el('tr', {}, cols.map((c) => celda(c, r[c.k])), el('td', { class: 'acc' }, acciones(cfg, r)))));
  const desde = D.total ? D.pag * D.tam + 1 : 0;
  $('#d-pag').textContent = `${desde}–${Math.min(D.total, (D.pag + 1) * D.tam)} de ${D.total}`;
  $('#d-info').textContent = puede('editor') ? 'Puedes agregar y modificar registros' + (puede('admin') ? ' y eliminarlos.' : '.') : 'Solo lectura.';
}
function celda(c, v) {
  const n = ['int', 'num', 'pct'].includes(c.t);
  let txt;
  if (v == null || v === '') txt = '—';
  else if (c.t === 'fk') txt = etiquetaFk(c, v);
  else if (c.t === 'bool') txt = v ? 'Sí' : 'No';
  else if (c.t === 'month') txt = fmtMes(v);
  else if (c.t === 'date') txt = fmtFecha(v);
  else if (c.t === 'int') txt = fmtN(v);
  else if (c.t === 'num') txt = fmtN(v, 2);
  else if (c.t === 'pct') txt = fmtN(v, 1) + '%';
  else if (c.t === 'time') txt = String(v).slice(0, 5);
  else if (c.t === 'enlace') return el('td', {}, linkArchivo(String(v), String(v).startsWith('https://') ? '📄 Abrir' : '📄 Copiar ruta'));
  else txt = String(v).length > 160 ? String(v).slice(0, 160) + '…' : String(v);
  const td = el('td', { class: n ? 'n' : c.t === 'textarea' ? 'pre' : '', text: txt });
  if (c.t === 'color' && v) td.prepend(el('span', { style: `display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;background:${/^#[0-9a-f]{6}$/i.test(v) ? v : '#fff'}` }));
  return td;
}
function puedeBorrar(r) {
  if (puede('admin')) return true;
  return puede('editor') && ['plan_acciones', 'reuniones'].includes(D.tabla) && r.created_by === S.user.id;
}
function acciones(cfg, r) {
  const out = [];
  out.push(el('button', { class: 'btn2', text: puede('editor') ? 'Editar' : 'Ver', onclick: () => formulario(cfg, r) }));
  if (puedeBorrar(r)) out.push(el('button', { class: 'btn2 err', text: 'Eliminar', onclick: () => eliminar(cfg, r) }));
  return out;
}
$('#d-nuevo').addEventListener('click', () => formulario(TABLAS[D.tabla], null));
$('#d-csv').addEventListener('click', async () => {
  const cfg = TABLAS[D.tabla];
  const { data, error } = await consulta(cfg, false).limit(10000);
  if (error) { toast(errMsg(error), true); return; }
  const cols = cfg.campos;
  const esc = (v) => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = [cols.map((c) => esc(c.l)).join(';'), ...data.map((r) => cols.map((c) => esc(c.t === 'fk' ? etiquetaFk(c, r[c.k]) : r[c.k])).join(';'))].join('\n');
  const a = el('a', { href: URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })), download: `${D.tabla}_${hoy()}.csv` });
  document.body.append(a); a.click(); a.remove();
});

function control(c, v, soloVer) {
  const id = 'f_' + c.k;
  const comun = { id, name: c.k, required: !!c.req, disabled: soloVer };
  let inp;
  if (c.t === 'textarea') inp = el('textarea', { ...comun, maxLength: 4000, minLength: c.minLen }, v ?? '');
  else if (c.t === 'bool') inp = el('input', { ...comun, type: 'checkbox', checked: v == null ? !!c.def : !!v, required: false });
  else if (c.t === 'select' || c.t === 'fk') {
    const ops = c.t === 'fk'
      ? (S.cache[c.ref] || []).filter((r) => r.activo !== false || String(r[c.refKey]) === String(v)).map((r) => [r[c.refKey], c.refLabel(r)])
      : c.opciones.map((o) => [o, o]);
    inp = el('select', comun, el('option', { value: '', text: c.req ? 'Elige…' : '(ninguno)' }), ops.map(([k, t]) => el('option', { value: k, text: t })));
    inp.value = v ?? c.def ?? '';
  } else {
    if (c.t === 'enlace') {
      inp = el('input', { ...comun, type: 'text', value: v ?? '', maxLength: 1000, pattern: '^(https://|\\\\\\\\|[A-Za-z]:\\\\).+', placeholder: 'https://… o W:\\AUDITORIAS\\…' });
      return el('label', { class: 'wide', for: id }, el('span', { class: c.req ? 'req' : '', text: c.l }), inp, c.ayuda ? el('span', { class: 'ayuda', text: c.ayuda }) : '');
    }
    const tipo = { int: 'number', num: 'number', pct: 'number', date: 'date', month: 'month', email: 'email', color: 'color', time: 'time' }[c.t] || 'text';
    let val = v ?? c.def ?? '';
    if (c.t === 'month' && val) val = String(val).slice(0, 7);
    if (c.t === 'time' && val) val = String(val).slice(0, 5);
    if (c.t === 'color' && !val) val = '#5B0623';
    inp = el('input', { ...comun, type: tipo, value: val, step: c.t === 'int' ? '1' : ['num', 'pct'].includes(c.t) ? '0.01' : null,
      min: c.min, max: c.max, pattern: c.pattern, maxLength: tipo === 'text' ? (c.max || 200) : null });
    if (c.t === 'date') { inp.min = '2020-01-01'; inp.max = '2035-12-31'; }
  }
  if (c.fijo && v != null) inp.disabled = true;
  const wide = c.t === 'textarea';
  if (c.t === 'bool') return el('label', { class: 'chk' + (wide ? ' wide' : '') }, inp, c.l);
  return el('label', { class: wide ? 'wide' : '', for: id }, el('span', { class: c.req ? 'req' : '', text: c.l }), inp, c.ayuda ? el('span', { class: 'ayuda', text: c.ayuda }) : '');
}
function leerForm(cfg, form) {
  const o = {};
  for (const c of cfg.campos) {
    const n = form.elements[c.k];
    if (!n || n.disabled) continue;
    let v = c.t === 'bool' ? n.checked : n.value.trim();
    if (c.t !== 'bool' && v === '') v = null;
    else if (['int', 'num', 'pct'].includes(c.t)) v = Number(v);
    else if (c.t === 'fk' && v != null && /^\d+$/.test(v) && c.refKey === 'id') v = Number(v);
    else if (c.t === 'month' && v) v = v + '-01';
    o[c.k] = v;
  }
  return o;
}
let guardando = false;
function formulario(cfg, r) {
  const soloVer = !puede('editor');
  const d = $('#dlg'), form = $('#dlg-form');
  $('#dlg-tit').textContent = (r ? (soloVer ? 'Ver' : 'Modificar') : 'Nuevo') + ' · ' + cfg.titulo;
  $('#dlg-err').textContent = '';
  $('#dlg-campos').replaceChildren(...cfg.campos.map((c) => control(c, r ? r[c.k] : null, soloVer)));
  if (!r && cfg.porTienda && $('#d-tienda').value && form.elements.tienda_cod) form.elements.tienda_cod.value = $('#d-tienda').value;
  $('#dlg-ok').hidden = soloVer;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (guardando) return;
    let bad = null;
    [...form.elements].forEach((n) => { if (n.name) { const ok = n.checkValidity(); n.setAttribute('aria-invalid', String(!ok)); if (!ok && !bad) bad = n; } });
    if (bad) {
      const c = cfg.campos.find((x) => x.k === bad.name), v = bad.validity, nom = c ? c.l : bad.name;
      $('#dlg-err').textContent = v.valueMissing ? `Falta completar: ${nom}.` : v.rangeUnderflow || v.rangeOverflow ? `${nom}: valor fuera del rango permitido.`
        : v.tooShort ? `${nom}: escribe un texto más completo.` : `${nom}: formato no válido.${c && c.ayuda ? ' ' + c.ayuda : ''}`;
      bad.focus(); return;
    }
    const o = leerForm(cfg, form);
    const completo = r ? { ...r, ...o } : o;
    const msg = cfg.validar && cfg.validar(completo);
    if (msg) { $('#dlg-err').textContent = msg; return; }
    guardando = true; $('#dlg-ok').disabled = true;
    try {
      let res;
      if (r) res = await sb.from(D.tabla).update(o).eq(cfg.pk, r[cfg.pk]).select();
      else res = await sb.from(D.tabla).insert(o).select();
      if (res.error) throw res.error;
      if (!res.data || !res.data.length) throw { code: '42501', message: 'row-level security' };
      d.close(); toast(r ? 'Cambios guardados.' : 'Registro creado.');
      if (S.cache[D.tabla]) delete S.cache[D.tabla];
      cargarDatos();
    } catch (err) { $('#dlg-err').textContent = errMsg(err); } finally { guardando = false; $('#dlg-ok').disabled = false; }
  };
  d.showModal();
}
$('#dlg-cancel').addEventListener('click', () => $('#dlg').close());
async function eliminar(cfg, r) {
  const resumen = cfg.campos.filter((c) => c.lista).slice(0, 3).map((c) => celda(c, r[c.k]).textContent).join(' · ');
  const dep = { tiendas: 'Se eliminarán también sus ventas, notas, preguntas, observaciones y acciones del plan.', supervisores: 'Las tiendas asignadas quedarán sin supervisor.' }[D.tabla] || '';
  if (!(await confirmar('¿Eliminar este registro?', `${resumen}. ${dep} Esta acción no se puede deshacer (queda en el historial).`))) return;
  const { data, error } = await sb.from(D.tabla).delete().eq(cfg.pk, r[cfg.pk]).select();
  if (error) { toast(errMsg(error), true); return; }
  if (!data.length) { toast('No tienes permiso para eliminar este registro.', true); return; }
  toast('Registro eliminado.');
  delete S.cache[D.tabla];
  cargarDatos();
}

/* ---------------- IMPORTAR ---------------- */
const I = { filas: [], plan: null };
const AYUDA = {
  preguntas: 'Columnas: cod, mes (AAAA-MM), auditoria (Operativa/Calidad), area, pregunta, conformidad, puntaje, puntos_perdidos, comentario, critico. Si eres administrador, se reemplazan las preguntas que ya existan para la misma tienda y mes.',
  notas: 'Columnas: cod, auditoria (Calidad, Operativa, Experiencia de Cliente, TER Total), nota, y mes o fecha (AAAA-MM). Si la nota ya existe para esa tienda, tipo y mes, se actualiza.',
  ventas: 'Columnas: cod, venta_dia, venta_dia_aa, venta_mes, venta_mes_aa, clientes_dia, clientes_dia_aa, clientes_mes, clientes_mes_aa. Indica la fecha de corte. Si ya existe para esa tienda y fecha, se actualiza.',
  respaldo: 'Archivo de RRHH (Excel, CSV o JSON) con columnas: tienda (código, p. ej. BT-01), nombre, puesto_actual, puesto_siguiente y, si las tiene, fecha_identificacion y observaciones. Los puestos que no existan se crean solos en el catálogo. Si el colaborador ya estaba registrado para esa misma posición, se actualiza.',
  generico: 'La primera fila (CSV) o las claves (JSON) deben llamarse como las columnas de la tabla. Separador CSV: coma, punto y coma o tabulación.',
};
function abrirImportar() {
  const st = $('#i-tabla');
  if (!st.options.length) st.replaceChildren(...Object.entries(TABLAS).map(([k, t]) => el('option', { value: k, text: t.titulo })));
  if (!$('#i-fecha').value) { const d = new Date(Date.now() - 864e5 - new Date().getTimezoneOffset() * 60000); $('#i-fecha').value = d.toISOString().slice(0, 10); }
  tipoImport();
}
function tipoImport() {
  const t = $('#i-tipo').value;
  $('#i-tabla-l').hidden = t !== 'generico';
  $('#i-fecha-l').hidden = t !== 'ventas';
  $('#i-ayuda').textContent = AYUDA[t];
  $('#i-res').replaceChildren(); $('#i-ok').disabled = true; $('#i-msg').textContent = ''; $('#i-archivo').value = '';
}
$('#i-tipo').addEventListener('change', tipoImport);
$('#i-tabla').addEventListener('change', () => { $('#i-archivo').value = ''; $('#i-res').replaceChildren(); $('#i-ok').disabled = true; });

function parseCSV(txt) {
  const linea1 = txt.split(/\r?\n/)[0];
  const sep = [';', '\t', ','].map((s) => [s, linea1.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const filas = []; let f = [], c = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) { if (ch === '"' && txt[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { f.push(c); c = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; f.push(c); filas.push(f); f = []; c = ''; }
    else c += ch;
  }
  if (c !== '' || f.length) { f.push(c); filas.push(f); }
  const [h, ...rs] = filas.filter((r) => r.some((x) => x.trim() !== ''));
  const head = h.map((x) => x.trim().replace(/^﻿/, ''));
  return rs.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] === undefined || r[i].trim() === '' ? null : r[i].trim()])));
}
const numero = (v) => (v == null || v === '' ? null : Number(String(v).replace(/\s/g, '').replace(/,(\d{1,2})$/, '.$1').replace(/,/g, '')));
const aMes = (v) => { const m = String(v || '').match(/^(\d{4})-(\d{2})/); return m && +m[2] >= 1 && +m[2] <= 12 ? `${m[1]}-${m[2]}-01` : null; };
const normConf = (v) => { const s = String(v || '').toLowerCase(); return s.includes('parcial') ? 'Cumple Parcialmente' : s.includes('no') ? 'No Cumple' : null; };
const siNo = (v) => v === true || /^(s[ií]|true|1|x)$/i.test(String(v ?? '').trim());

const normClave = (k) => String(k).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
async function prepararFilas(t, crudo, fecha, tabla) {
  crudo = crudo.map((x) => Object.fromEntries(Object.entries(x || {}).map(([k, v]) => [normClave(k), v])));
  const tiendas = new Set((await catalogo('tiendas', true)).map((t) => t.cod));
  const tipos = Object.fromEntries(S.tipos.map((t) => [t.nombre.toLowerCase(), t.id]));
  const errores = [], ok = [];
  crudo.forEach((x, i) => {
    const fila = i + 1, falla = (m) => errores.push(`Fila ${fila}: ${m}`);
    const cod = String(x.cod || x.tienda_cod || x.tienda || x.restaurante || '').trim().toUpperCase().slice(0, 5);
    if (t !== 'generico' && !tiendas.has(cod)) return falla(`tienda "${cod || 'vacía'}" no existe`);
    if (t === 'preguntas') {
      const tipo = tipos[String(x.auditoria || '').toLowerCase()], mes = aMes(x.mes || x.fecha), conf = normConf(x.conformidad);
      const perdidos = numero(x.puntos_perdidos); let puntaje = numero(x.puntaje);
      if (!tipo) return falla(`auditoría "${x.auditoria}" no reconocida`);
      if (!mes) return falla('mes no válido');
      if (!x.pregunta) return falla('pregunta vacía');
      if (!conf) return falla(`resultado "${x.conformidad}" no reconocido`);
      if (perdidos == null || isNaN(perdidos) || perdidos < 0) return falla('puntos perdidos no válidos');
      if (puntaje != null && (isNaN(puntaje) || puntaje < perdidos)) puntaje = null;
      ok.push({ tienda_cod: cod, tipo_id: tipo, mes, area: x.area || x.seccion || null, pregunta: String(x.pregunta), conformidad: conf, puntaje, puntos_perdidos: perdidos, comentario: x.comentario || null, critico: siNo(x.critico) });
    } else if (t === 'notas') {
      const tipo = tipos[String(x.auditoria || '').toLowerCase()], mes = aMes(x.mes || x.fecha), nota = numero(x.nota);
      if (!tipo) return falla(`auditoría "${x.auditoria}" no reconocida`);
      if (!mes) return falla('mes no válido');
      if (nota == null || isNaN(nota) || nota < 0 || nota > 100) return falla('nota fuera de 0–100');
      const o = { tienda_cod: cod, tipo_id: tipo, mes, nota };
      const url = x.archivo_url || x.archivo || x.enlace || x.link || null;
      if (url) { if (!ENLACE_OK.test(String(url).trim())) return falla('enlace no válido (use https://… o W:\\…)'); o.archivo_url = String(url).trim(); }
      ok.push(o);
    } else if (t === 'respaldo') {
      const nombre = String(x.nombre || x.colaborador || x.trabajador || '').trim().replace(/\s+/g, ' ');
      const pa = String(x.puesto_actual || x.puesto || '').trim(), ps = String(x.puesto_siguiente || x.siguiente_posicion || x.posicion_siguiente || '').trim();
      if (nombre.length < 3) return falla('falta el nombre');
      if (!pa) return falla('falta el puesto actual');
      if (!ps) return falla('falta la siguiente posición');
      if (pa.toLowerCase() === ps.toLowerCase()) return falla('la siguiente posición es igual al puesto actual');
      const f = x.fecha_identificacion || x.fecha || null;
      const fi = f ? String(f).slice(0, 10).replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1') : null;
      if (fi && !/^\d{4}-\d{2}-\d{2}$/.test(fi)) return falla('fecha no válida (use AAAA-MM-DD o DD/MM/AAAA)');
      ok.push({ tienda_cod: cod, nombre, _pa: pa, _ps: ps, fecha_identificacion: fi, observaciones: x.observaciones || null, activo: true });
    } else if (t === 'ventas') {
      const o = { tienda_cod: cod, fecha_corte: fecha };
      if (!o.fecha_corte) return falla('falta la fecha de corte');
      for (const k of ['venta_dia', 'venta_dia_aa', 'venta_mes', 'venta_mes_aa', 'clientes_dia', 'clientes_dia_aa', 'clientes_mes', 'clientes_mes_aa']) {
        const v = numero(x[k]);
        if (v != null && (isNaN(v) || v < 0)) return falla(`${k} no válido`);
        o[k] = k.startsWith('clientes') && v != null ? Math.round(v) : v;
      }
      if (o.venta_dia == null || o.venta_mes == null) return falla('falta venta del día o del mes');
      o.clientes_dia ??= 0; o.clientes_mes ??= 0;
      if (o.venta_mes < o.venta_dia) return falla('venta del mes menor que la del día');
      ok.push(o);
    } else {
      const cfg = TABLAS[tabla], o = {};
      for (const c of cfg.campos) {
        let v = x[c.k];
        if (v === undefined) continue;
        if (v === '' || v == null) v = null;
        else if (['int', 'num', 'pct'].includes(c.t)) { v = numero(v); if (isNaN(v)) return falla(`${c.l} no es número`); }
        else if (c.t === 'bool') v = siNo(v);
        else if (c.t === 'month') { v = aMes(v); if (!v) return falla(`${c.l} no es un mes válido`); }
        o[c.k] = v;
      }
      const falta = cfg.campos.find((c) => c.req && (o[c.k] == null || o[c.k] === ''));
      if (falta) return falla(`falta ${falta.l}`);
      if (o.tienda_cod && !tiendas.has(o.tienda_cod)) return falla(`tienda "${o.tienda_cod}" no existe`);
      const m = cfg.validar && cfg.validar(o);
      if (m) return falla(m);
      ok.push(o);
    }
  });
  return { ok, errores };
}
const DESTINO = { preguntas: 'auditoria_preguntas', notas: 'auditoria_notas', ventas: 'ventas_diarias', respaldo: 'colaboradores_respaldo' };
const CONFLICTO = { notas: 'tienda_cod,tipo_id,mes', ventas: 'tienda_cod,fecha_corte', respaldo: 'tienda_cod,nombre,puesto_siguiente_id' };
async function resolverPuestos(filas) {
  const norm = (v) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  let ps = await catalogo('puestos', true);
  const buscar = (n) => ps.find((p) => norm(p.nombre) === norm(n) || (p.sigla && norm(p.sigla) === norm(n)));
  const faltan = [...new Set(filas.flatMap((r) => [r._pa, r._ps]).filter((n) => !buscar(n)))];
  if (faltan.length) {
    const { error } = await sb.from('puestos').insert(faltan.map((n) => ({ nombre: n, nivel: 1 })));
    if (error) throw error;
    ps = await catalogo('puestos', true);
  }
  const unicos = new Map();
  filas.forEach(({ _pa, _ps, ...r }) => { const o = { ...r, puesto_actual_id: buscar(_pa).id, puesto_siguiente_id: buscar(_ps).id }; unicos.set(o.tienda_cod + '|' + o.nombre.toLowerCase() + '|' + o.puesto_siguiente_id, o); });
  return [...unicos.values()];
}
async function grabarFilas(t, filas, tabla, avance) {
  const destino = DESTINO[t] || tabla, conflicto = CONFLICTO[t];
  if (t === 'respaldo') filas = await resolverPuestos(filas);
  if (t === 'preguntas' && puede('admin')) {
    const pares = [...new Set(filas.map((r) => r.tienda_cod + '|' + r.mes))];
    for (const p of pares) {
      const [cod, mes] = p.split('|');
      const { error } = await sb.from('auditoria_preguntas').delete().eq('tienda_cod', cod).eq('mes', mes);
      if (error) throw error;
    }
  }
  let hechos = 0;
  for (let i = 0; i < filas.length; i += 500) {
    const lote = filas.slice(i, i + 500);
    const { error } = await (conflicto ? sb.from(destino).upsert(lote, { onConflict: conflicto, defaultToNull: false }) : sb.from(destino).insert(lote));
    if (error) throw error;
    hechos += lote.length; if (avance) avance(hechos);
  }
  return hechos;
}

$('#i-archivo').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  $('#i-ok').disabled = true; $('#i-msg').textContent = '';
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) { toast('El archivo supera 20 MB.', true); return; }
  let crudo;
  try {
    if (/\.xlsx?$/i.test(file.name)) {
      if (!window.XLSX) await new Promise((ok, mal) => document.head.append(el('script', { src: 'js/vendor/xlsx-0.18.5.min.js', onload: ok, onerror: () => mal(new Error('no se pudo cargar el lector de Excel')) })));
      const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      crudo = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null, raw: false, dateNF: 'yyyy-mm-dd' });
    } else {
    const txt = await file.text();
    if (/^\s*[[{]/.test(txt)) { const j = JSON.parse(txt); crudo = Array.isArray(j) ? j : j.rows || j.data || []; }
    else crudo = parseCSV(txt);
    }
  } catch (err) { toast('No se pudo leer el archivo: ' + err.message, true); return; }
  const { ok, errores } = await prepararFilas($('#i-tipo').value, crudo, $('#i-fecha').value, $('#i-tabla').value);
  I.filas = ok;
  const nT = new Set(ok.map((r) => r.tienda_cod)).size, meses = [...new Set(ok.map((r) => r.mes).filter(Boolean))].sort().map(fmtMes);
  $('#i-res').replaceChildren(
    el('p', {}, el('b', { text: `${ok.length} filas válidas` }), ` de ${crudo.length} · ${nT} tiendas` + (meses.length ? ' · meses: ' + meses.join(', ') : '')),
    errores.length ? el('div', { class: 'err' }, el('b', { text: `${errores.length} filas con error (no se grabarán):` }), el('ul', {}, errores.slice(0, 15).map((m) => el('li', { text: m }))), errores.length > 15 ? el('span', { text: `… y ${errores.length - 15} más.` }) : '') : '');
  $('#i-ok').disabled = !ok.length;
});
$('#i-ok').addEventListener('click', async () => {
  const t = $('#i-tipo').value, filas = I.filas, msg = $('#i-msg');
  if (!filas.length) return;
  const destino = DESTINO[t] || $('#i-tabla').value;
  if (!(await confirmar('¿Grabar la importación?', `Se grabarán ${filas.length} filas en "${TABLAS[destino].titulo}".` + (t === 'preguntas' && puede('admin') ? ' Se reemplazarán las preguntas existentes de las mismas tiendas y meses.' : '')))) return;
  $('#i-ok').disabled = true; msg.className = 'msg'; msg.textContent = 'Grabando…';
  try {
    const hechos = await grabarFilas(t, filas, $('#i-tabla').value, (n) => (msg.textContent = `Grabando… ${n}/${filas.length}`));
    msg.className = 'msg ok'; msg.textContent = `Listo: ${hechos} filas grabadas.`;
    I.filas = []; $('#i-archivo').value = '';
  } catch (err) { msg.className = 'msg err'; msg.textContent = 'Se detuvo: ' + errMsg(err) + ' (lo ya grabado queda guardado).'; $('#i-ok').disabled = false; }
});

/* ---------------- CARGA AUTOMÁTICA (tareas programadas) ----------------
   Uso desde la consola de la app con sesión de editor:
   await cargaAutomatica('ventas', filas, 'AAAA-MM-DD')   filas = contenido de ventas.json de Qlik
   await cargaAutomatica('notas', filas)                   filas = auditorias_hist.json o auditorias.json
   await cargaAutomatica('estado')                         resumen de lo que hay en la base */
window.cargaAutomatica = async (tipo, filas, fecha) => {
  if (!S.perfil || !S.perfil.activo) return { ok: false, error: 'No hay sesión iniciada en la app.' };
  if (tipo === 'estado') {
    const [v, n] = await Promise.all([
      sb.from('ventas_diarias').select('fecha_corte').order('fecha_corte', { ascending: false }).limit(1),
      sb.from('auditoria_notas').select('mes', { count: 'exact' }).order('mes', { ascending: false }).limit(1),
    ]);
    return { ok: true, usuario: S.perfil.correo, rol: S.perfil.rol, ultima_venta: v.data?.[0]?.fecha_corte || null, ultimo_mes_notas: n.data?.[0]?.mes || null, total_notas: n.count };
  }
  if (!puede('editor')) return { ok: false, error: 'El usuario conectado no tiene rol de editor.' };
  if (!['ventas', 'notas'].includes(tipo)) return { ok: false, error: 'Tipo no permitido: use ventas, notas o estado.' };
  if (!Array.isArray(filas) || !filas.length) return { ok: false, error: 'No llegaron filas.' };
  if (tipo === 'ventas' && !/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) return { ok: false, error: 'Falta la fecha de corte AAAA-MM-DD.' };
  const { ok, errores } = await prepararFilas(tipo, filas, fecha, null);
  if (!ok.length) return { ok: false, error: 'Ninguna fila válida.', errores: errores.slice(0, 10) };
  try {
    const grabadas = await grabarFilas(tipo, ok, null);
    return { ok: true, recibidas: filas.length, grabadas, con_error: errores.length, errores: errores.slice(0, 10) };
  } catch (err) { return { ok: false, error: errMsg(err) }; }
};

/* ---------------- USUARIOS ---------------- */
$('#f-invitar').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, msg = $('#inv-msg');
  msg.className = 'msg err';
  if (!f.checkValidity()) { msg.textContent = 'Escribe un correo válido y el nombre (mínimo 3 letras).'; return; }
  $('#b-invitar').disabled = true; msg.className = 'msg'; msg.textContent = 'Enviando…';
  try {
    const { data, error } = await sb.functions.invoke('invitar-usuario', { body: { email: f.email.value.trim(), nombre: f.nombre.value.trim(), rol: f.rol.value, redirect: location.origin } });
    if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch (_) {} throw new Error(m); }
    msg.className = 'msg ok'; msg.textContent = data.mensaje || 'Invitación enviada.';
    f.reset(); cargarUsuarios();
  } catch (err) { msg.className = 'msg err'; msg.textContent = errMsg(err); } finally { $('#b-invitar').disabled = false; }
});
async function cargarUsuarios() {
  const { data, error } = await sb.from('perfiles').select('*').order('created_at');
  if (error) { toast(errMsg(error), true); return; }
  $('#u-tbl tbody').replaceChildren(...data.map((u) => {
    const yo = u.user_id === S.user.id;
    const nom = el('input', { value: u.nombre || '', maxLength: 80, 'aria-label': 'Nombre' });
    const rol = el('select', { disabled: yo, 'aria-label': 'Rol' }, ['lector', 'editor', 'admin'].map((r) => el('option', { value: r, text: { lector: 'Lector', editor: 'Editor', admin: 'Administrador' }[r] })));
    rol.value = u.rol;
    const act = el('input', { type: 'checkbox', checked: u.activo, disabled: yo, 'aria-label': 'Activo' });
    const btn = el('button', { class: 'btn2', text: 'Guardar', onclick: async () => {
      btn.disabled = true;
      const cambios = yo ? { nombre: nom.value.trim() } : { nombre: nom.value.trim(), rol: rol.value, activo: act.checked };
      const { data: d, error: e } = await sb.from('perfiles').update(cambios).eq('user_id', u.user_id).select();
      btn.disabled = false;
      if (e || !d.length) toast(e ? errMsg(e) : 'No se pudo guardar.', true); else toast('Usuario actualizado.');
    } });
    return el('tr', {}, el('td', { text: u.correo }), el('td', {}, nom), el('td', {}, rol), el('td', {}, act), el('td', { text: fmtFecha(u.created_at) }), el('td', {}, btn));
  }));
}

/* ---------------- HISTORIAL ---------------- */
$('#h-tabla').append(...Object.entries(TABLAS).map(([k, t]) => el('option', { value: k, text: t.titulo })), el('option', { value: 'perfiles', text: 'Usuarios' }));
$('#h-tabla').addEventListener('change', cargarHistorial);
async function cargarHistorial() {
  let q = sb.from('historial_cambios').select('*').order('fecha', { ascending: false }).limit(200);
  if ($('#h-tabla').value) q = q.eq('tabla', $('#h-tabla').value);
  const { data, error } = await q;
  if (error) { toast(errMsg(error), true); return; }
  const OP = { INSERT: 'Alta', UPDATE: 'Modificación', DELETE: 'Eliminación' };
  $('#h-tbl tbody').replaceChildren(...data.map((h) => {
    let det = '';
    if (h.operacion === 'UPDATE') {
      det = Object.keys(h.datos_despues || {}).filter((k) => !['updated_at'].includes(k) && JSON.stringify(h.datos_antes[k]) !== JSON.stringify(h.datos_despues[k]))
        .map((k) => `${k}: ${h.datos_antes[k] ?? '—'} → ${h.datos_despues[k] ?? '—'}`).join('\n');
    } else {
      const d = h.datos_despues || h.datos_antes || {};
      det = Object.entries(d).filter(([k]) => !['created_at', 'updated_at', 'created_by', 'id'].includes(k)).slice(0, 5).map(([k, v]) => `${k}: ${String(v ?? '—').slice(0, 60)}`).join('\n');
    }
    return el('tr', {}, el('td', { text: new Date(h.fecha).toLocaleString('es-PE') }), el('td', { text: h.usuario_correo || '(sistema)' }),
      el('td', { text: TABLAS[h.tabla]?.titulo || h.tabla }), el('td', { text: OP[h.operacion] }), el('td', { text: h.registro_id || '' }), el('td', { class: 'pre', text: det }));
  }));
}

iniciar();
