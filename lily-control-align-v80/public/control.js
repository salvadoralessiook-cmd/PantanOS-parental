const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const installedApps = [
  ['pond', 'Y', 'El Pantano'], ['voice', 'YZ', 'Voice Mimic'], ['draw', 'YZ', 'Dibujar'],
  ['camera', 'Y', 'Camara'], ['music', 'YZ', 'Musica'], ['notes', 'Y', 'Notas'],
  ['games', 'Y', 'Juegos'], ['files', 'Y', 'Archivos'], ['calendar', 'Y', 'Calendario'],
  ['clock', 'Y', 'Reloj'], ['browser', 'Y', 'Navegador'], ['settings', 'as', 'Ajustes']
];

const backendKey = 'lilyControlBackendUrl';
function normalizeBackendUrl(value) {
  let url = String(value || '').trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  return url.replace(/\/$/, '');
}
let backendUrl = normalizeBackendUrl(localStorage.getItem(backendKey) || 'https://lilyts.onrender.com');
function apiTarget(path) { return backendUrl ? `${backendUrl}${path}` : path; }
function socketTarget() { return backendUrl || undefined; }
function requireBackendUrl() { if (!backendUrl) backendUrl = 'https://lilyts.onrender.com'; return true; }
async function testBackendUrl(url) {
  const res = await fetch(`${url}/api/health`, { cache:'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error('Ese link no parece ser Lilypad OS.');
  return data;
}

const parentId = (() => {
  const key = 'lilyParentPhoneId';
  let value = localStorage.getItem(key);
  if (!value) {
    value = (crypto.randomUUID ? crypto.randomUUID() : `parent-${Date.now()}-${Math.random().toString(16).slice(2)}`).replace(/[^a-zA-Z0-9_-]/g, '');
    localStorage.setItem(key, value);
  }
  return value;
})();
const authKey = `lilyParentAuth:${parentId}`;
const todayKey = () => new Date().toISOString().slice(0, 10);
const state = { data: null, screen: 'home', socket: null, parentAuthed: localStorage.getItem(authKey) === 'yes', authPromptShown: false, activityPeriod: localStorage.getItem('lilyActivityPeriod') || 'today', activityDate: localStorage.getItem('lilyActivityDate') || todayKey() };
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const fmtTime = ts => ts ? new Date(ts).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' }) : '--:--';
const fmtMins = mins => `${Math.floor((mins || 0) / 60)} h ${String((mins || 0) % 60).padStart(2, '0')} min`;
const control = () => state.data?.control || {};
const isLinked = () => !!control().linked;

async function api(url, options = {}) {
  if (!requireBackendUrl()) throw new Error('Primero conecta Lily Control con el link de Lilypad OS.');
  let res;
  try {
    res = await fetch(apiTarget(url), { ...options, headers: { 'Content-Type': 'application/json', 'X-Parent-Id': parentId, ...(options.headers || {}) } });
  } catch (err) {
    throw new Error('No pude conectar con Lilypad OS. Revisa que pegaste el link de Render correcto y que Lilypad OS ya fue actualizado.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'No se pudo completar la accion.');
  return data;
}

async function load() {
  try { state.data = await api('/api/parent/summary', { cache:'no-store' }); render(); }
  catch (err) { renderOffline(err); }
}

async function patchControl(patch) {
  await api('/api/parent/control', { method:'PATCH', body: JSON.stringify(patch) });
  await load();
}

function applyControlSettings() {
  const c = control();
  document.documentElement.lang = c.language || 'es';
  document.body.dataset.theme = c.theme || 'light';
  document.body.dataset.linked = c.linked ? 'yes' : 'no';
}

function selected() { return state.data?.selected || null; }
function tabletArt() {
  return `<div class="tablet-art"><div>&#128056;</div></div>`;
}

function linkedLilypadName() {
  const c = control();
  const d = selected();
  return c.linkedDevice?.name || d?.name || 'Lilypad';
}
function renderDeviceCard() {
  const d = selected();
  if (!isLinked() || !d) {
    $('#deviceCard').innerHTML = `${tabletArt()}<div><h3>Sin Lilypad vinculada</h3><div class="status-line battery">&#9648; 0%</div><div class="status-line"><span class="dot off"></span>Sin conexiAn</div><small>Genera un codigo para enlazar una tablet.</small></div><button class="icon-btn" data-action="link">i</button>`;
    return;
  }
  $('#deviceCard').innerHTML = `${tabletArt()}<div><h3>${esc(linkedLilypadName())}</h3><div class="status-line battery">&#9648; ${d.battery || 0}%</div><div class="status-line"><span class="dot ${d.status === 'online' ? '' : 'off'}"></span>${d.status === 'online' ? 'En lAnea' : 'Sin conexiAn'}</div><small>Wi-Fi: ${esc(d.wifi || control().wifi || 'No detectada')}</small></div><button class="icon-btn" data-screen="device">a</button>`;
}
function renderSummary() {
  const s = state.data?.summary || {};
  const rows = [
    ['a', 'Tiempo de uso', fmtMins(s.useMinutes || 0), `Restante: ${fmtMins(Math.max(0, (s.limitMinutes || 0) - (s.useMinutes || 0)))}`],
    ['a', 'Apps usadas', s.appsUsed || 0, `Permitidas: ${state.data?.allowedApps || 0}`],
    ['Y', 'Mensajes', s.chatMessages || 0, control().chatEnabled ? 'Chat activo' : 'Chat desactivado'],
    ['Y', 'Alertas', s.unlocks || 0, 'Hoy']
  ];
  $('#summaryGrid').innerHTML = rows.map(([icon, label, value, sub], i) => `<button class="metric" data-action="${['limit','apps','chat','activity'][i]}"><span class="metric-icon" style="background:${['#56aa46','#42a5f5','#8c6be8','#ffc42e'][i]}">${icon}</span><span><small>${label}</small><b>${value}</b><small>${sub}</small></span></button>`).join('');
}

function renderAlert() {
  const latest = state.data?.latest;
  const linked = isLinked();
  const isBad = latest && latest.level !== 'info';
  $('#alertCard').className = `alert-card ${isBad ? 'danger' : ''}`;
  $('#alertCard').innerHTML = `<div><h3>${fmtTime(latest?.createdAt || Date.now())}</h3><p>${!linked ? 'Aun no hay Lilypad vinculada. Todo esta en 0 hasta enlazar una tablet.' : latest ? esc(latest.text) : 'Todo esta bajo control. No hay actividades malas ni intentos bloqueados.'}</p></div><div class="alert-frog">${!linked ? 'Y' : isBad ? '!' : 'ok'}</div>`;
}

function webLabel(value) { return value === 'blocked' ? 'Bloqueado' : value === 'wifi' ? 'Solo Wi-Fi' : 'Wi-Fi y datos'; }

function renderDevice() {
  const d = selected();
  const c = control();
  $('#deviceTitle').textContent = isLinked() ? linkedLilypadName() : 'Vincular Lilypad';
  if (!isLinked() || !d) $('#deviceHero').innerHTML = `${tabletArt()}<div><h3>Sin tablet enlazada</h3><div class="meta-line battery">&#9648; 0%</div><div class="meta-line"><span class="dot off"></span>Sin conexiAn</div><div class="meta-line">Ultima sincronizaciAn: nunca</div></div>`;
  else $('#deviceHero').innerHTML = `${tabletArt()}<div><h3>${esc(linkedLilypadName())}</h3><div class="meta-line battery">&#9648; ${d.battery || 0}%</div><div class="meta-line"><span class="dot ${d.status === 'online' ? '' : 'off'}"></span>${d.status === 'online' ? 'En lAnea' : 'Sin conexiAn'}</div><div class="meta-line">Wi-Fi: ${esc(d.wifi || c.wifi || 'No detectada')}</div><div class="meta-line">Ultima sincronizaciAn:<br>${fmtTime(d.lastConnection)}</div></div>`;

  const rows = [
    ['rename-device', '&#9998;', '#55a946', 'Nombre de la Lilypad', linkedLilypadName(), 'Cambiar nombre visible.'],
    ['limit', 'a', '#55a946', 'Tiempo de uso', `${fmtMins(state.data?.summary?.useMinutes || 0)} hoy.`, `LAmite diario: ${fmtMins(c.dailyLimit || 0)}`],
    ['apps', 'a', '#42a5f5', 'Aplicaciones', `${state.data?.allowedApps || 0} permitidas.`, 'Las bloqueadas quedan grises y no abren.'],
    ['chat', 'Y', '#8c6be8', 'Chat', c.chatEnabled ? 'Activado.' : 'Desactivado.', 'El Pantano queda bloqueado si se apaga.'],
    ['internet', 'Y', '#ff9f1c', 'Internet', `${webLabel(c.internet)}.`, 'Controla cAmo se conecta la Lilypad.'],
    ['location', 'Y', '#ec5d91', 'Ubicacion', c.location?.city || 'Sin ubicacion', `${c.location?.accuracy || 0}% precisiAn`],
    ['bedtime', 'Y', '#45bdc9', 'Hora de dormir', `${c.bedtime?.start || '21:00'} - ${c.bedtime?.end || '07:00'}`, c.bedtime?.enabled ? 'Activada' : 'Desactivada'],
    ['study', 'Ys', '#55a946', 'Modo estudio', c.studyMode?.enabled ? 'Activado' : 'Desactivado', 'Solo apps elegidas.'],
    ['profile', 'Y', '#ffc42e', 'Perfil infantil', c.childProfile?.name || 'Sin nombre', 'Nombre, edad y avatar.'],
    ['screenshot', 'Y', '#42a5f5', 'Ver pantalla', c.screenshot ? 'Captura disponible' : 'Solicitar captura', 'Una imagen, no vAdeo.'],
    ['settings', 'as', '#6f7b86', 'ConfiguraciAn', 'Idioma, tema y seguridad.', '']
  ];
  $('#controlList').innerHTML = rows.map(row => `<button class="control-row" data-action="${row[0]}"><span class="round-icon" style="background:${row[2]}">${row[1]}</span><span><b>${row[3]}</b><small>${row[4]}</small>${row[5] ? `<small>${row[5]}</small>` : ''}</span><span class="chev">a</span></button>`).join('');
  $('.pause-btn').textContent = c.paused ? 'a Reanudar Lilypad' : 'a Pausar Lilypad';
}
function selectedActivityRange() {
  const selected = new Date(`${state.activityDate || todayKey()}T00:00:00`);
  const end = new Date(selected); end.setHours(23, 59, 59, 999);
  const start = new Date(selected);
  if (state.activityPeriod === 'week') start.setDate(start.getDate() - 6);
  if (state.activityPeriod === 'month') start.setDate(start.getDate() - 29);
  start.setHours(0, 0, 0, 0);
  return { start: start.getTime(), end: end.getTime() };
}

function activityInRange() {
  const { start, end } = selectedActivityRange();
  return (state.data?.activity || []).filter(item => item.createdAt >= start && item.createdAt <= end);
}

function currentPeriodSummary(items) {
  const s = state.data?.summary || {};
  const selectedToday = state.activityDate === todayKey();
  const liveToday = state.activityPeriod === 'today' && selectedToday;
  return {
    useMinutes: liveToday ? (s.useMinutes || 0) : 0,
    limitMinutes: s.limitMinutes || control().dailyLimit || 0,
    alerts: items.filter(item => item.level && item.level !== 'info').length
  };
}

function periodLabel() {
  const date = new Date(`${state.activityDate || todayKey()}T00:00:00`);
  const label = date.toLocaleDateString([], { day:'2-digit', month:'short', year:'numeric' });
  if (state.activityPeriod === 'week') return `7 dias hasta ${label}`;
  if (state.activityPeriod === 'month') return `30 dias hasta ${label}`;
  return state.activityDate === todayKey() ? 'Hoy' : label;
}

function renderActivity() {
  $$('.period-tabs button').forEach(btn => btn.classList.toggle('active', btn.dataset.period === state.activityPeriod));
  const items = activityInRange();
  const s = currentPeriodSummary(items);
  const pct = Math.min(100, Math.round(((s.useMinutes || 0) / Math.max(1, s.limitMinutes || 1)) * 100));
  const barCount = state.activityPeriod === 'month' ? 30 : state.activityPeriod === 'week' ? 7 : 12;
  const bars = Array.from({ length: barCount }, (_, i) => `<span class="bar" title="${i + 1}" style="height:0%"></span>`).join('');
  $('#usageCard').innerHTML = `<div><small>${periodLabel()}</small><small>Tiempo de uso</small><b>${fmtMins(s.useMinutes || 0)}</b><small>de ${fmtMins(s.limitMinutes || 0)} limite</small></div><div class="ring" style="--p:${pct}%"><span>${pct}%</span></div><div class="chart">${bars}</div>`;
  const showTopApps = state.activityPeriod === 'today' && state.activityDate === todayKey();
  const topRows = showTopApps ? (state.data?.topApps || []).map(app => `<div class="app-row"><span class="app-icon">${app.icon || 'Y'}</span><span><b>${esc(app.name)}</b><div class="progress"><span style="width:${Math.min(100, (app.minutes || 0) * 2)}%"></span></div></span><small>${app.minutes || 0} min a</small></div>`).join('') : '';
  $('#appsCard').innerHTML = `<h3>Aplicaciones mAs usadas</h3>${topRows || '<p>Sin uso en este periodo.</p>'}`;
  $('#activityFeed').innerHTML = `<h3>Actividad del periodo</h3>${items.slice(0, 12).map(item => `<div class="activity-row ${item.level || 'info'}"><span class="app-icon">${item.level === 'danger' ? 'asi' : item.level === 'warn' ? 'Y' : 'Y'}</span><span><b>${fmtTime(item.createdAt)}</b><small>${esc(item.text)}</small></span><small>a</small></div>`).join('') || '<p>No hay actividad en este periodo.</p>'}`;
}
function showScreen(name) {
  state.screen = name;
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === `${name}Screen`));
  $$('.bottom-nav button').forEach(b => b.classList.toggle('active', b.dataset.screen === name));
}

function render() {
  if (!state.data) return;
  applyControlSettings();
  renderDeviceCard(); renderSummary(); renderAlert(); renderDevice(); renderActivity();
  if (!state.authPromptShown && (!state.parentAuthed || !control().parentPasswordSet)) setTimeout(() => requireParentAuth(), 60);
}

function renderOffline(err) {
  const card = $('#alertCard');
  if (!card) return;
  card.className = 'alert-card danger';
  card.innerHTML = `<div><h3>${backendUrl ? 'Sin conexion' : 'Conectar Lilypad OS'}</h3><p>${err?.message || (backendUrl ? 'No se pudo conectar con el servidor de Lilypad OS.' : 'Pega el link de Render donde esta Lilypad OS para controlar esa tablet.')}</p></div><button class="add-btn" data-action="backend-url">Configurar link</button>`;
}

function openBackendModal() {
  openModal('Conectar con Lilypad OS', `<p>Pega el link de Render de Lilypad OS. Ejemplo: https://mi-lilypad.onrender.com</p><label class="field">Link de Lilypad OS<input id="backendUrlInput" value="${esc(backendUrl)}" placeholder="https://tu-lilypad.onrender.com"></label>`, '<button class="add-btn" data-action="save-backend-url">Probar y guardar</button>');
}

function openModal(title, body, actions = '') {
  const layer = $('#modalLayer');
  layer.classList.remove('hidden');
  layer.innerHTML = `<section class="modal-card"><header><h3>${title}</h3><button class="icon-btn" data-action="close-modal">A</button></header><div class="modal-body">${body}</div>${actions ? `<footer>${actions}</footer>` : ''}</section>`;
}
function closeModal() { $('#modalLayer').classList.add('hidden'); $('#modalLayer').innerHTML = ''; }
function ensureLinked() { if (isLinked()) return true; openLinkModal(); return false; }
function openParentPasswordModal() {
  state.authPromptShown = true;
  const first = !control().parentPasswordSet;
  openModal(first ? 'Crear contrasena' : 'Contrasena de adulto', '<p>' + (first ? 'Crea una contrasena para Lily Control. Esa misma contrasena se escribe en la tablet para vincularla.' : 'Escribe la contrasena de Lily Control para cambiar ajustes.') + '</p><label class="field">Contrasena<input id="parentPasswordInput" type="password" minlength="4" placeholder="minimo 4 caracteres"></label>', '<button class="add-btn" data-action="save-parent-password">Continuar</button>');
}
function requireParentAuth() { if (state.parentAuthed && control().parentPasswordSet) return true; openParentPasswordModal(); return false; }

async function openLinkModal() {
  if (!requireParentAuth()) return;
  openModal('Vincular nueva Lilypad', '<p>En la tablet abre Ajustes, toca Vincular con Lily Control y escribe esta misma contrasena de adulto.</p><div class="link-code">****</div><small>No necesitas link, correo ni codigo.</small>', '');
}

function openRenameDeviceModal() {
  const c = control();
  const name = linkedLilypadName();
  openModal('Cambiar nombre', `<label class="field">Nombre de esta Lilypad<input id="linkedDeviceName" maxlength="32" value="${esc(name)}" placeholder="Lilypad de casa"></label>`, '<button class="add-btn" data-action="save-device-name">Guardar nombre</button>');
}
function openCalendarModal() {
  openModal('Elegir fecha', `<p>Selecciona el dia final del informe. Los botones Hoy, 7 dias y 30 dias usan esta fecha como referencia.</p><label class="field">Fecha<input id="activityDateInput" type="date" value="${state.activityDate || todayKey()}"></label>`, '<button class="add-btn" data-action="save-activity-date">Ver informe</button>');
}
function openLimitModal() { const current = control().dailyLimit || 180; openModal('Editar limite', `<div class="choice-grid">${[[30,'30 min'],[60,'1 h'],[120,'2 h']].map(([v,l])=>`<button data-limit="${v}" class="choice ${current===v?'active':''}">${l}</button>`).join('')}</div><label class="field">Personalizado (min)<input id="customLimit" type="number" min="5" max="720" value="${current}"></label>`, '<button class="add-btn" data-action="save-limit">Guardar limite</button>'); }
function openAppsModal(study = false) { const c = control(); const blocked = new Set(c.blockedApps || []); const studyApps = new Set(c.studyMode?.apps || []); openModal(study ? 'Modo estudio' : 'Aplicaciones', `<p>${study ? 'Elige las apps que quedan abiertas durante estudio.' : 'Si bloqueas una app, queda gris en el escritorio infantil y no puede abrirse.'}</p><div class="app-switches">${installedApps.map(([id, icon, name]) => { const checked = study ? studyApps.has(id) : !blocked.has(id); return `<label class="switch-row"><span>${icon} ${name}</span><input type="checkbox" data-app-toggle="${id}" ${checked ? 'checked' : ''}><i></i></label>`; }).join('')}</div>${study ? `<label class="switch-row strong"><span>Activar modo estudio</span><input type="checkbox" id="studyEnabled" ${c.studyMode?.enabled ? 'checked' : ''}><i></i></label>` : ''}`, `<button class="add-btn" data-action="${study ? 'save-study' : 'save-apps'}">Guardar</button>`); }
function openInternetModal() { const value = control().internet || 'wifi-data'; openModal('Internet', `<div class="choice-grid vertical">${[['blocked','Bloquear Internet'],['wifi','Solo Wi-Fi'],['wifi-data','Wi-Fi y datos']].map(([v,l])=>`<button data-internet="${v}" class="choice ${value===v?'active':''}">${l}</button>`).join('')}</div>`); }
function openLocationModal() { const loc = control().location || {}; openModal('Ubicacion', `<p><b>${esc(loc.city || 'Sin ubicacion')}</b></p><p>Precision: ${loc.accuracy || 0}%</p><p>Ultima vez vista: ${loc.updatedAt ? fmtTime(loc.updatedAt) : 'nunca'}</p>`, '<button class="add-btn" data-action="update-location">Actualizar ubicacion</button>'); }
function openBedtimeModal() { const bed = control().bedtime || {}; openModal('Hora de dormir', `<label class="switch-row strong"><span>Bloqueo automatico</span><input type="checkbox" id="bedEnabled" ${bed.enabled ? 'checked' : ''}><i></i></label><label class="field">Inicio<input id="bedStart" type="time" value="${bed.start || '21:00'}"></label><label class="field">Fin<input id="bedEnd" type="time" value="${bed.end || '07:00'}"></label>`, '<button class="add-btn" data-action="save-bedtime">Guardar</button>'); }
function openProfileModal() { const p = control().childProfile || {}; openModal('Perfil infantil', `<label class="field">Nombre<input id="childName" value="${esc(p.name || '')}" placeholder="Nombre"></label><label class="field">Edad<input id="childAge" type="number" min="1" max="15" value="${esc(p.age || '')}"></label><label class="field">Avatar<select id="childAvatar"><option value="frog">Ranita</option><option value="lily">Nenufar</option><option value="star">Estrella</option></select></label><label class="field">Color favorito<input id="childColor" type="color" value="${p.color || '#4CAF50'}"></label>`, '<button class="add-btn" data-action="save-profile">Guardar perfil</button>'); $('#childAvatar').value = p.avatar || 'frog'; }
async function openScreenshotModal() { if (!ensureLinked()) return; await api('/api/parent/request-screenshot', { method:'POST', body:'{}' }); openModal('Ver pantalla', '<p>Solicitando captura de la Lilypad...</p><div class="empty-shot">Y</div>', '<button class="add-btn" data-action="screenshot">Actualizar captura</button>'); setTimeout(async () => { try { const data = await api('/api/parent/screenshot', { cache:'no-store' }); if (data.image) $('.modal-body').innerHTML = `<p>Captura actual de la Lilypad.</p><img class="screen-shot" src="${data.image}" alt="Captura de Lilypad">`; } catch {} }, 900); }
function openNotificationsModal() { const n = control().notifications || {}; const items = [['lowBattery','Bateria baja'],['blockedApp','Intento de app bloqueada'],['timeUp','Se agoto el tiempo'],['offline','Se desconecto de Internet'],['inactive','Mucho tiempo sin usarse']]; openModal('Notificaciones', `<div class="app-switches">${items.map(([id,name])=>`<label class="switch-row"><span>${name}</span><input type="checkbox" data-notify="${id}" ${n[id] ? 'checked' : ''}><i></i></label>`).join('')}</div>`, '<button class="add-btn" data-action="save-notifications">Guardar</button>'); }
function openSettingsModal() { const c = control(); openModal('Configuracion', '<label class="field">Idioma<select id="language"><option value="es">Espanol</option><option value="en">English</option></select></label><label class="field">Tema<select id="theme"><option value="light">Claro</option><option value="dark">Oscuro</option></select></label><label class="field">Nueva contrasena<input id="parentPasswordSettings" type="password" minlength="4" placeholder="dejar vacio para no cambiar"></label><button class="danger-link" data-action="unlink">Desvincular tablet</button><button class="danger-link" data-action="restore">Restaurar configuracion</button>', '<button class="add-btn" data-action="save-settings">Guardar</button>'); $('#language').value = c.language || 'es'; $('#theme').value = c.theme || 'light'; }


async function handleAction(action, target) {
  if (target?.dataset?.screen) return showScreen(target.dataset.screen);
  if (action === 'close-modal') return closeModal();
  if (action === 'backend-url') return openBackendModal();
  if (action === 'save-backend-url') { const nextUrl = normalizeBackendUrl(document.querySelector('#backendUrlInput')?.value || ''); await testBackendUrl(nextUrl); backendUrl = nextUrl; localStorage.setItem(backendKey, backendUrl); closeModal(); if (state.socket) { state.socket.disconnect(); state.socket = null; } initSocket(); return load(); }
  if (action === 'save-parent-password') { const password = (document.querySelector('#parentPasswordInput')?.value || '').trim(); const endpoint = control().parentPasswordSet ? '/api/parent/verify-password' : '/api/parent/password'; const saved = await api(endpoint, { method:'POST', body: JSON.stringify({ password }) }); if (saved.parentPasswordSet !== undefined) state.data.control = saved; state.parentAuthed = true; localStorage.setItem(authKey, 'yes'); closeModal(); await load(); return; }
  if (action === 'refresh') { closeModal(); await load(); return; }
  if (action === 'menu') return openModal('Menu', '<p>Lily Control esta listo. Crea una contrasena y escribela en la tablet para vincular.</p>');
  if (action === 'notifications') { if (!requireParentAuth()) return; return openNotificationsModal(); }
  if (action === 'link') return openLinkModal();
  if (action === 'activity') return showScreen('activity');
  if (action === 'calendar') return openCalendarModal();
  if (action === 'rename-device') return openRenameDeviceModal();
  if (action === 'save-device-name') { const name = (document.querySelector('#linkedDeviceName')?.value || 'Lilypad').trim().slice(0, 32); const c = control(); closeModal(); return patchControl({ linkedDevice: { ...(c.linkedDevice || {}), name } }); }
  if (action === 'save-activity-date') { state.activityDate = document.querySelector('#activityDateInput')?.value || todayKey(); localStorage.setItem('lilyActivityDate', state.activityDate); closeModal(); renderActivity(); return; }
  if (['rename-device','limit','apps','chat','internet','location','bedtime','study','profile','screenshot','settings','pause'].includes(action) && !requireParentAuth()) return;
  if (['rename-device','limit','apps','chat','internet','location','bedtime','study','profile','screenshot','pause'].includes(action) && !ensureLinked()) return;
  if (action === 'limit') return openLimitModal();
  if (action === 'apps') return openAppsModal(false);
  if (action === 'chat') return patchControl({ chatEnabled: !control().chatEnabled });
  if (action === 'internet') return openInternetModal();
  if (action === 'location') return openLocationModal();
  if (action === 'bedtime') return openBedtimeModal();
  if (action === 'study') return openAppsModal(true);
  if (action === 'profile') return openProfileModal();
  if (action === 'screenshot') return openScreenshotModal();
  if (action === 'settings') return openSettingsModal();
  if (action === 'pause') return patchControl({ paused: !control().paused });
  if (action === 'save-limit') { const value = Number($('#customLimit')?.value || 180); closeModal(); return patchControl({ dailyLimit: Math.max(5, value) }); }
  if (action === 'save-apps') { const blockedApps = $('[data-app-toggle]').filter(i => !i.checked).map(i => i.dataset.appToggle); closeModal(); return patchControl({ blockedApps }); }
  if (action === 'save-study') { const apps = $('[data-app-toggle]').filter(i => i.checked).map(i => i.dataset.appToggle); const enabled = $('#studyEnabled')?.checked; closeModal(); return patchControl({ studyMode: { enabled, apps } }); }
  if (action === 'save-bedtime') { const enabled = $('#bedEnabled')?.checked; const start = $('#bedStart')?.value || '21:00'; const end = $('#bedEnd')?.value || '07:00'; closeModal(); return patchControl({ bedtime: { enabled, start, end } }); }
  if (action === 'save-profile') { const childProfile = { name: $('#childName')?.value || '', age: $('#childAge')?.value || '', avatar: $('#childAvatar')?.value || 'frog', color: $('#childColor')?.value || '#4CAF50' }; closeModal(); return patchControl({ childProfile }); }
  if (action === 'save-notifications') { const notifications = {}; $('[data-notify]').forEach(i => notifications[i.dataset.notify] = i.checked); closeModal(); return patchControl({ notifications }); }
  if (action === 'save-settings') { const language = $('#language')?.value || 'es'; const theme = $('#theme')?.value || 'light'; const password = (document.querySelector('#parentPasswordSettings')?.value || '').trim(); closeModal(); if (password) { const saved = await api('/api/parent/password', { method:'POST', body: JSON.stringify({ password }) }); state.data.control = saved; state.parentAuthed = true; localStorage.setItem(authKey, 'yes'); } return patchControl({ language, theme }); }
  if (action === 'unlink') { closeModal(); return patchControl({ linked:false, paused:false, linkedDevice:null }); }
  if (action === 'restore') { closeModal(); return patchControl({ paused:false, blockedApps:[], chatEnabled:true, internet:'wifi-data', dailyLimit:180, bedtime:{enabled:false,start:'21:00',end:'07:00'}, studyMode:{enabled:false,apps:['notes','camera','calendar']} }); }
  if (action === 'update-location') return patchControl({ location:{ city:'Ubicacion actual', accuracy:0, updatedAt:Date.now() } }).then(closeModal);
}

function initSocket() {
  if (!window.io) return;
  if (!backendUrl) return;
  state.socket = io(socketTarget());
  ['parent:update', 'users:update', 'presence:update', 'message:new', 'notification', 'parent:activity'].forEach(event => state.socket.on(event, () => load()));
}

document.addEventListener('click', event => {
  const screenBtn = event.target.closest('[data-screen]');
  if (screenBtn) return showScreen(screenBtn.dataset.screen);
  const actionBtn = event.target.closest('[data-action]');
  if (actionBtn) return handleAction(actionBtn.dataset.action, actionBtn).catch(err => openModal('Ups', `<p>${esc(err.message)}</p>`));
  const choice = event.target.closest('[data-limit],[data-internet]');
  if (choice?.dataset.limit) { $('#customLimit').value = choice.dataset.limit; $$('.choice').forEach(b => b.classList.remove('active')); choice.classList.add('active'); }
  if (choice?.dataset.internet) patchControl({ internet: choice.dataset.internet }).then(closeModal);
  const period = event.target.closest('[data-period]');
  if (period) { state.activityPeriod = period.dataset.period; localStorage.setItem('lilyActivityPeriod', state.activityPeriod); renderActivity(); }
});

initSocket();
load();
setInterval(load, 4000);