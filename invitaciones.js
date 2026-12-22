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
  if (preview && ['rsvp','music','book'].includes(accion)) throw new Error('Vista previa · No se ha guardado ningún dato.');
  const res = await fetch(api, {
    method: 'POST', headers: {apikey: publicKey, 'Content-Type': 'application/json'},
    body: JSON.stringify({accion, clave, datos}), signal: AbortSignal.timeout?.(20000)
  });
  const result = await res.json();
  if (!res.ok) {
    if (result.code === '23505') throw new Error('Nombre repetido. No se ha creado ninguna invitación. Actualiza el panel y revisa los nombres.');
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
  const token = code.trim().split('#inv=').pop();
  let data;
  try { data = await request('guest',token); }
  catch (error) {
    login.elements.namedItem('code').value = '';
    login.elements.namedItem('code').focus();
    throw error;
  }
  guestCode = token;
  showGuest(data, fromLink);
});
function greeting(g) { return g.saludo || g.nombre; }
function showGuest(data, automatic) {
  login.reset();
  login.hidden = true;
  guest.hidden = music.hidden = book.hidden = false;
  const g = data.guest;
  byId('instrucciones').hidden = true;
  byId('saludo').hidden = byId('bienvenida').hidden = false;
  byId('saludo').textContent = '¡Hola, ' + greeting(g) + '!';
  byId('abrir').textContent = g.respuesta ? 'Revisar mi respuesta' : 'Confirmar asistencia';
  byId('guest-title').textContent = greeting(g) + ', ¿contamos contigo?';
  for (const [key,value] of Object.entries({answer:g.respuesta,outbound:g.ida,inbound:g.vuelta,diet:g.dieta})) {
    rsvp.elements.namedItem(key).value = value || '';
  }
  toggleTransport();
  showPosts(data.posts);
  refreshLinks(data.links);
  if (!automatic) byId('guest-title').focus();
  fromLink = false;
}
function exit() { history.replaceState(null,'',location.pathname); location.reload(); }
byId('logout').onclick = byId('admin-logout').onclick = exit;
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
bind(rsvp,'rsvp-status',async fields => {
  if (fields.answer !== attending) fields = {answer:fields.answer};
  await request('rsvp',guestCode,fields);
  if (fields.answer !== attending) rsvp.elements.diet.value = '';
  byId('abrir').textContent = 'Revisar mi respuesta';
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
  currentGuests = guests;
  renderPeople();
  review();
  const yes = guests.filter(g=>g.respuesta===attending).length;
  const pending = guests.filter(g=>!g.respuesta).length;
  byId('totals').textContent = guests.length+' invitados · '+yes+' confirmados · '+(guests.length-yes-pending)+' bajas · '+pending+' pendientes';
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
bind(byId('new-guest'),'panel-status',async ({name,alias})=>{
  if (!name.trim()) return 'Escribe el nombre del invitado.';
  renderPanel(await request('create',adminCode,{name:name.trim(),alias:alias?.trim()}));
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
let currentGuests = [];
const normalize = s => String(s || '').trim().replace(/\s+/g,' ').toLowerCase();
const personalUrl = g => location.origin+location.pathname+'#inv='+g.codigo;
function renderPeople() {
  const people = byId('people');
  people.replaceChildren();
  const search = normalize(byId('buscar').value);
  const state = byId('estado').value;
  const filtered = currentGuests.filter(g => normalize(g.nombre+' '+greeting(g)).includes(search) &&
    (!state || state === (g.respuesta || 'Pendiente')));
  if (!filtered.length) people.textContent = 'No hay invitados que mostrar.';
  byId('exportar').disabled = !filtered.length;
  byId('exportar').onclick = () => {
    if (confirm('El archivo incluirá '+filtered.length+' enlaces personales de los invitados visibles. Guárdalo de forma privada.')) {
      downloadReport('enlaces',['Nombre','Saludo','Respuesta','Enlace personal'],
        filtered.map(g=>[g.nombre,greeting(g),g.respuesta || 'Pendiente',personalUrl(g)]));
    }
  };
  for (const g of filtered) {
    const row = document.createElement('p');
    const label = document.createElement('span');
    label.textContent = g.nombre+' · '+(g.respuesta || 'Pendiente');
    const copy = document.createElement('button');
    copy.textContent = 'Copiar enlace';
    copy.onclick = async () => {
      const url = personalUrl(g);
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
    const message = document.createElement('button');
    message.textContent = 'Copiar mensaje';
    message.onclick = async () => {
      const body = '¡Hola, '+greeting(g)+'! 💛 El 18 de septiembre de 2027 nos casamos y nos encantaría celebrarlo contigo en Sabinares del Arlanza.\n\nAquí tienes tu invitación personal para confirmar asistencia y elegir autobús. Guarda el enlace para cambiar tu respuesta y no lo reenvíes.\n\n'+personalUrl(g)+'\n\nUn abrazo, Laura y Javi';
      try { await navigator.clipboard.writeText(body); message.textContent = 'Mensaje copiado'; }
      catch { prompt('Copia el mensaje personal',body); }
    };
    row.append(label,copy,message,rotate);
    people.append(row);
  }
}
byId('buscar').addEventListener('input',renderPeople);
byId('estado').addEventListener('change',renderPeople);
function review() {
  const seen = new Set(currentGuests.map(g=>normalize(g.nombre)));
  const rows = (byId('names').value || '').split(/\r?\n/).filter(line=>line.trim());
  const list = byId('revision');
  list.replaceChildren();
  const batch = [];
  let errors = 0;
  for (const line of rows.slice(0,300)) {
    const [name,alias='',...extra] = line.split(/[\t;]/).map(v=>v.trim().replace(/\s+/g,' '));
    const key = normalize(name);
    let issue = '';
    if (!name || name.length>90 || alias.length>60 || extra.length) issue = 'Revisa las columnas o la longitud';
    else if (seen.has(key)) issue = 'Nombre repetido';
    seen.add(key);
    if (issue) errors++;
    const li = document.createElement('li');
    li.textContent = name+' · '+(issue || '¡Hola, '+(alias||name)+'!');
    if (issue) li.style.color = '#932f21';
    list.append(li);
    batch.push({name,alias});
  }
  byId('resumen').textContent = rows.length>300 ? 'Máximo 300 personas por lote.' :
    errors ? errors+' filas por corregir antes de crear los enlaces.' : rows.length+' invitaciones listas. No se enviará ningún mensaje.';
  const invalid = errors>0 || !rows.length || rows.length>300;
  byId('crear-lote').disabled = invalid;
  return invalid ? [] : batch;
}
byId('names').addEventListener('input',()=>{byId('batch-status').textContent='';review();});
byId('batch').addEventListener('submit',async e=>{
  e.preventDefault();
  const field = byId('names');
  if (field.disabled) return;
  const rows = review();
  if (!rows.length || !confirm('¿Crear '+rows.length+' invitaciones personales?')) return;
  field.disabled = byId('crear-lote').disabled = true;
  const status = byId('batch-status');
  status.textContent = 'Creando enlaces…';
  try {
    const data = await request('batch',adminCode,rows);
    field.value = byId('buscar').value = byId('estado').value = '';
    renderPanel(data);
    byId('list').open = true;
    status.textContent = rows.length+' invitaciones creadas. Ya puedes copiar los mensajes.';
  } catch (error) {
    status.textContent = error.constructor===Error ? error.message : 'Actualiza el panel para comprobar si se guardaron los enlaces.';
  } finally {field.disabled=false;review();}
});
let fromLink = location.hash.startsWith('#inv=');
const preview = location.hash === '#ejemplo';
if (preview) {
  byId('aviso-ejemplo').hidden = false;
  showGuest({guest:{nombre:'Daniel',saludo:'Dani'},posts:[],links:{}},true);
  byId('guest-title').textContent = 'Dani · Vista previa sin guardado';
  byId('administracion').hidden = true;
  byId('rsvp-status').textContent = 'Vista previa · No introduzcas datos reales.';
} else if (fromLink) {
  const code = location.hash.slice(5);
  history.replaceState(null,'',location.pathname);
  login.elements.namedItem('code').value = code;
  login.requestSubmit();
}

window.addEventListener('hashchange',()=>{ if (location.hash.startsWith('#inv=') || location.hash==='#ejemplo') location.reload(); });
