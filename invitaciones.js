"use strict";

const byId = (id) => document.getElementById(id);
const categories = [
  { key: "confirmaciones", title: "Confirmaciones", columns: ["Invitación", "Respuesta", "Fecha UTC", "Autobús de ida", "Vuelta", "Menú y alergias"] },
  { key: "musica", title: "Propuestas musicales", columns: ["Invitación", "Canción y artista", "Fecha UTC"] },
  { key: "firmas", title: "Libro de firmas", columns: ["Invitación", "Dedicatoria", "Fecha UTC"] },
];

let guestCode = null;
const login = byId("login");
const guest = byId("guest");
const rsvp = byId("rsvp");
const music = byId("music");
const book = byId("book");
const adminLogin = byId("admin-login");
const dashboard = byId("dashboard");

const attending = "Sí, asistiré";
function toggleTransport() {
  const active = rsvp.elements.namedItem("answer").value === attending;
  byId("bus-choices").disabled = !active;
  byId("bus-choices").hidden = !active;
}
rsvp.elements.namedItem("answer").addEventListener("change", toggleTransport);

function csvCell(value) {
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function downloadReport(key, columns, rows) {
  const csv = [columns, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n");
  const file = new Blob(["\uFEFF", csv, "\r\n"], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "boda-" + key + ".csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderReports(activity) {
  const reports = byId("reports");
  reports.replaceChildren();
  const confirmed = activity.confirmaciones.filter((row) => row[1] === attending);
  const trips = [["Ida", 3, "Sí"], ["Vuelta 00:00", 4, "00:00"], ["Vuelta 03:00", 4, "03:00"]];
  activity.autobuses = trips.map(([label, index, choice]) => [
    label, String(confirmed.filter((row) => row[index] === choice).length)
  ]);
  activity.confirmaciones = activity.confirmaciones.map(([code, answer, date, outbound, inbound, diet]) => [
    code, answer, date,
    answer === attending ? outbound || "Pendiente" : "No procede",
    answer === attending ? inbound || "Pendiente" : "No procede", diet
  ]);
  const busReport = { key: "autobuses", title: "Plazas de autobús", columns: ["Trayecto", "Personas"] };
  for (const { key, title, columns } of [busReport, ...categories]) {
    const rows = activity[key];
    const card = document.createElement("article");
    card.className = "card";
    const heading = document.createElement("h3");
    heading.textContent = title;
    const count = document.createElement("p");
    count.textContent = rows.length + (rows.length === 1 ? " registro" : " registros");
    if (key === "autobuses") count.textContent = "Personas con asistencia confirmada.";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Descargar CSV · " + title;
    button.addEventListener("click", () => downloadReport(key, columns, rows));
    card.append(heading, count, button);

    if (rows.length) {
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Ver registros";
      const tableScroll = document.createElement("div");
      tableScroll.className = "table-scroll";
      const table = document.createElement("table");
      table.setAttribute("aria-label", title);
      const header = table.createTHead().insertRow();
      for (const column of columns) {
        const cell = document.createElement("th");
        cell.scope = "col";
        cell.textContent = column;
        header.append(cell);
      }
      const body = table.createTBody();
      for (const row of rows) {
        const cells = body.insertRow();
        for (const value of row) cells.insertCell().textContent = value;
      }
      tableScroll.append(table);
      details.append(summary, tableScroll);
      details.open = key === "autobuses";
      card.append(details);
    }
    reports.append(card);
  }
}

const editor = byId("service-links");
const services = {
  spotify: ["open.spotify.com", "spotify.link"],
  fotos: ["photos.app.goo.gl", "photos.google.com"],
  kahoot: ["kahoot.it", "www.kahoot.it", "play.kahoot.it", "create.kahoot.it"]
};

function serviceUrl(service, value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
        services[service].includes(url.hostname)) return url.href;
  } catch {
    // A partial address is common while editing.
  }
  return "";
}

function refreshLinks(saved, fillEditor = false) {
  for (const service of Object.keys(services)) {
    const url = serviceUrl(service, saved?.[service]);
    const link = byId(service + "-link");
    if (url) link.href = url;
    else link.removeAttribute("href");
    link.hidden = !url;
    byId(service + "-pending").hidden = Boolean(url);
    if (fillEditor) editor.elements.namedItem(service).value = url;
  }
}

function checkedField(service) {
  const field = editor.elements.namedItem(service);
  const value = field.value.trim();
  const url = serviceUrl(service, value);
  field.setCustomValidity(value && !url ? "Usa un enlace HTTPS de " + services[service].join(" o ") + "." : "");
  return { field, url };
}

editor.addEventListener("input", (event) => {
  event.target.setCustomValidity("");
  byId("links-status").textContent = "";
});
for (const button of editor.querySelectorAll("[data-preview]")) {
  button.addEventListener("click", () => {
    const { field, url } = checkedField(button.dataset.preview);
    if (!field.value.trim()) field.setCustomValidity("Introduce primero un enlace.");
    if (!field.reportValidity()) {
      field.setCustomValidity("");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  });
}


const api = 'https://ltxogmkizxxuopxhyqqm.supabase.co/rest/v1/rpc/invitacion';
const publicKey = 'sb_publishable_i6ZQbY-dVAfX6HmiHGVvcg_CeSNR19f';
let adminCode = null;
async function request(accion, clave, datos = {}) {
  const res = await fetch(api, {
    method: 'POST', headers: {apikey: publicKey, 'Content-Type': 'application/json'},
    body: JSON.stringify({accion, clave, datos}), signal: AbortSignal.timeout?.(20000)
  });
  const result = await res.json();
  if (!res.ok) {
    if (result.code === '42501') throw new Error('Código incorrecto o caducado.');
    if (result.code === 'P0001') throw new Error('Has alcanzado el límite de aportaciones.');
    throw new Error('No se pudo completar la operación. Revisa los datos e inténtalo de nuevo.');
  }
  return result;
}
function bind(form, statusId, callback) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const status = byId(statusId);
    const button = form.querySelector('button:not([type=button])');
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = 'Un momento…';
    try {
      status.textContent = await callback(Object.fromEntries(new FormData(form))) || '';
    } catch (error) {
      status.textContent = error.constructor === Error ? error.message : 'Sin confirmación del servidor. Comprueba tu conexión y vuelve a intentarlo.';
    } finally { button.disabled = false; }
  });
}
function showPosts(posts) {
  byId('entries').replaceChildren();
  byId('songs').replaceChildren();
  for (const [type, value] of posts) {
    const item = document.createElement('li');
    item.className = 'entry';
    item.textContent = value;
    byId(type === 'book' ? 'entries' : 'songs').append(item);
  }
  byId('book-empty').hidden = !!byId('entries').childElementCount;
}
bind(login, 'login-status', async ({code}) => {
  const data = await request('guest',code.trim());
  guestCode = code.trim();
  login.reset();
  login.hidden = true;
  guest.hidden = music.hidden = book.hidden = false;
  const g = data.guest;
  byId('guest-title').textContent = '¡Hola, ' + g.nombre + '!';
  for (const [key,value] of Object.entries({answer:g.respuesta,outbound:g.ida,inbound:g.vuelta,diet:g.dieta})) {
    rsvp.elements.namedItem(key).value = value || '';
  }
  toggleTransport();
  showPosts(data.posts);
  refreshLinks(data.links);
  byId('guest-title').focus();
});
function exit() { history.replaceState(null,'',location.pathname); location.reload(); }
byId('logout').onclick = byId('admin-logout').onclick = exit;
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
bind(rsvp,'rsvp-status',async fields => {
  if (fields.answer !== attending) fields = {answer:fields.answer};
  await request('rsvp',guestCode,fields);
  if (fields.answer !== attending) rsvp.elements.diet.value = '';
  return 'Respuesta guardada. Puedes volver a cambiarla con tu enlace.';
});
for (const form of [book,music]) {
  bind(form,form.id+'-status',async fields => {
    const value = (fields.note || fields.song || '').trim();
    if (!value) return 'Escribe algo antes de guardar.';
    const data = await request(form.id,guestCode,{value});
    showPosts(data.posts);
    form.reset();
    return form === music ? '¡Canción guardada!' : '¡Gracias por tu dedicatoria!';
  });
}
function renderPanel({guests, posts, links}, fill = false) {
  const people = byId('people');
  people.replaceChildren();
  const yes = guests.filter(g=>g.respuesta===attending).length;
  const pending = guests.filter(g=>!g.respuesta).length;
  byId('totals').textContent = guests.length+' invitados · '+yes+' confirmados · '+(guests.length-yes-pending)+' bajas · '+pending+' pendientes';
  for (const g of guests) {
    const row = document.createElement('p');
    const label = document.createElement('span');
    label.textContent = g.nombre+' · '+(g.respuesta || 'Pendiente');
    const copy = document.createElement('button');
    copy.textContent = 'Copiar enlace';
    copy.onclick = async () => {
      const url = location.origin+location.pathname+'#inv='+g.codigo;
      try { await navigator.clipboard.writeText(url); copy.textContent = 'Copiado'; }
      catch { prompt('Copia este enlace personal',url); }
    };
    const rotate = document.createElement('button');
    rotate.textContent = 'Renovar';
    rotate.onclick = () => {
      if (confirm('¿Invalidar el enlace anterior de '+g.nombre+'? Se conservarán sus respuestas.')) {
        updatePanel('rotate',{id:g.id},'Enlace renovado.');
      }
    };
    row.append(label,copy,rotate);
    people.append(row);
  }
  const contributions = type => posts.filter(p=>p[1]===type).map(([name,,value,date])=>[name,value,date]);
  renderReports({
    confirmaciones:guests.map(g=>[g.nombre,g.respuesta||'Pendiente',g.fecha||'',g.ida||'',g.vuelta||'',g.dieta||'']),
    musica:contributions('music'), firmas:contributions('book')
  });
  if (fill) refreshLinks(links,true);
}
bind(adminLogin,'admin-status',async ({code})=>{
  const data = await request('admin',code.trim());
  adminCode = code.trim();
  adminLogin.reset();
  renderPanel(data,true);
  adminLogin.hidden = true;
  dashboard.hidden = false;
  byId('admin-logout').focus();
});
async function updatePanel(action,params,message) {
  const status = byId('panel-status');
  status.textContent = 'Actualizando…';
  try {
    renderPanel(await request(action,adminCode,params),action==='admin');
    status.textContent = message;
  } catch { status.textContent = 'No se pudo actualizar. Vuelve a abrir el panel.'; }
}
byId('reload').onclick = () => updatePanel('admin',{},'Panel actualizado.');
bind(byId('new-guest'),'panel-status',async ({name})=>{
  if (!name.trim()) return 'Escribe el nombre del invitado.';
  renderPanel(await request('create',adminCode,{name:name.trim()}));
  byId('new-guest').reset();
  byId('list').open = true;
  return 'Invitación creada para '+name+'. Copia su enlace personal en la lista.';
});
bind(editor,'links-status',async ()=>{
  const links = {};
  for (const key of Object.keys(services)) {
    const {field,url} = checkedField(key);
    if (!field.reportValidity()) return;
    if (url) links[key] = url;
  }
  renderPanel(await request('links',adminCode,links),true);
  return 'Enlaces guardados para los invitados.';
});
if (location.hash.startsWith('#inv=')) {
  const code = location.hash.slice(5);
  history.replaceState(null,'',location.pathname+'#invitacion');
  login.elements.code.value = code;
  login.requestSubmit();
}
