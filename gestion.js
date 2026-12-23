function icon(name) {
  const paths = {
    users:'M15 21v-2a6 5 0 0 0-12 0v2M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4q6 4 0 8m1 3q4 1 4 6',
    check:'M9 12l2 2 5-5', clock:'M12 7v5l3 2', no:'M9 9l6 6m0-6-6 6',
    mail:'M2 5h20v14H2zM2 6l10 7L22 6',
    link:'M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2',
    chart:'M4 20V10m8 10V4m8 16v-7'
  };
  return `<svg aria-hidden="true" viewBox="0 0 24 24">${['check','clock','no'].includes(name)?'<circle cx="12" cy="12" r="9"/>':''}<path d="${paths[name]}"/></svg>`;
}

export function openPanel(adminCode, data, helpers) {
const {byId, request, bind, greeting, attending, serviceUrl, services, exit} = helpers;
const template = document.createElement('template');
template.innerHTML = `<main id="gestion" hidden aria-labelledby="admin-titulo">
<header class="sky">
<nav class="wrap"><a class="brand" href="./">Laura <i>&amp;</i> Javi</a>
<div class="actions"><button type="button" id="reload">↻ Actualizar</button><button id="admin-logout" type="button">Cerrar sesión</button></div></nav>
<div class="wrap intro"><div class="eyebrow">18 septiembre 2027 · Puentedura</div>
<h1 id="admin-titulo" tabindex="-1">Panel de control</h1></div>
</header>
<div id="dashboard" class="wrap" hidden>
<div class="stats">
<div>${icon('users')}Invitados<strong id="total"></strong></div>
<div>${icon('check')}Confirmados<strong id="yes"></strong></div>
<div>${icon('clock')}Pendientes<strong id="pending"></strong></div>
<div>${icon('no')}Bajas<strong id="no"></strong></div>
</div>
<p id="totals" hidden></p>
<div class="tabs" role="group" aria-label="Secciones">
<button aria-controls="invites" aria-pressed="true">${icon('mail')}Invitaciones</button>
<button aria-controls="links" aria-pressed="false">${icon('link')}Enlaces</button>
<button aria-controls="reports" aria-pressed="false">${icon('chart')}Informes</button>
</div>
<p role="status" id="refresh-status"></p>
<section id="invites"><article class="card"><h2>Invitaciones personales</h2>
<form method="post" id="new-guest"><label>Nombre y apellidos<input name="name" maxlength="90" required></label><label>Cómo le llamáis (opcional)<input name="alias" maxlength="60" placeholder="Ej. Dani"></label><button>＋ Crear invitación</button></form>
<details id="lote"><summary>Crear varias invitaciones</summary>
<form method="post" id="batch">
<label>Pega la lista desde Excel, sin cabeceras<textarea rows="6" id="names" required placeholder="Daniel García López&#9;Dani&#10;María José Pérez&#9;María José"></textarea></label>
<small>Una persona por fila. Primera columna, nombre completo. Segunda columna opcional, nombre para el saludo. También puedes separarlas con punto y coma. Si dos personas se llaman igual, añade otro apellido para distinguirlas.</small>
<p id="resumen" role="status"></p><ol id="revision"></ol>
<button id="crear-lote" disabled>Crear invitaciones</button><p id="batch-status" role="status"></p></form></details>
<p id="panel-status" role="status"></p></article>
<details class="card" id="list" open><summary>Invitados y enlaces personales</summary>
<p>Los enlaces son personales y permiten ver y cambiar la respuesta. Comparte cada uno solo con su destinatario. «Renovar» anula el anterior.</p>
<div id="filtros"><label>Buscar invitado<input id="buscar" type="search"></label><label>Respuesta<select id="estado"><option value="">Todas</option><option>Pendiente</option><option>Sí, asistiré</option><option>No podré asistir</option></select></label></div>
<p><button id="exportar" type="button">Descargar enlaces privados · CSV</button></p><div id="people"></div></details></section><article class="card" id="links" hidden><h2>Enlaces de la celebración</h2>
<p>Los enlaces se muestran al abrir una invitación personal. Deja un campo vacío para retirar su enlace.</p>
<form method="post" id="service-links">
<div><label>Spotify<input type="url" name="spotify" placeholder="https://open.spotify.com/playlist/…" autocomplete="off"></label> <button type="button" data-preview="spotify">Probar Spotify</button></div>
<div><label>Google Fotos<input type="url" name="fotos" placeholder="https://photos.app.goo.gl/…" autocomplete="off"></label> <button type="button" data-preview="fotos">Probar Google Fotos</button></div>
<div><label>Kahoot<input type="url" name="kahoot" placeholder="https://kahoot.it/…" autocomplete="off"></label> <button type="button" data-preview="kahoot">Probar Kahoot</button></div>
<button>Guardar enlaces</button><p role="status" id="links-status"></p></form></article>
<div id="reports" class="cards" hidden></div><small class="note">La sesión se cerrará tras 20 minutos de inactividad. Cierra sesión al terminar.</small></div>
</main>`;
document.body.append(template.content);
const panel = byId('gestion');
const tabs = panel.querySelectorAll('.tabs button');
for (const tab of tabs) {
  tab.onclick = () => {
    for (const other of tabs) {
      other.setAttribute('aria-pressed',String(other === tab));
      byId(other.getAttribute('aria-controls')).hidden = other !== tab;
    }
  };
}
const categories = [
  { key: "confirmaciones", title: "Confirmaciones", columns: ["Invitación", "Respuesta", "Fecha UTC", "Autobús de ida", "Vuelta", "Alergias y dieta", "Preferencia de menú", "Observaciones"] },
  { key: "musica", title: "Propuestas musicales", columns: ["Invitación", "Canción y artista", "Fecha UTC"] },
  { key: "firmas", title: "Libro de firmas", columns: ["Invitación", "Dedicatoria", "Fecha UTC"] },
];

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
  const trips = [["Ida", 3, "Sí"], ["Primer turno · 00:00", 4, "00:00"], ["Segundo turno · 03:00", 4, "03:00"]];
  activity.autobuses = trips.map(([label, index, choice]) => [
    label, String(confirmed.filter((row) => row[index] === choice).length)
  ]);
  activity.confirmaciones = activity.confirmaciones.map(([code, answer, date, outbound, inbound, diet, menu, notes]) => [
    code, answer, date,
    answer === attending ? outbound || "Pendiente" : "No procede",
    answer === attending ? inbound || "Pendiente" : "No procede", diet, menu, notes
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


function renderPanel({guests, posts, links}, fill = false) {
  currentGuests = guests;
  renderPeople();
  review();
  const yes = guests.filter(g=>g.respuesta===attending).length;
  const pending = guests.filter(g=>!g.respuesta).length;
  byId('total').textContent = guests.length;
  byId('yes').textContent = yes;
  byId('pending').textContent = pending;
  byId('no').textContent = guests.length-yes-pending;
  byId('totals').textContent = guests.length+' invitados · '+yes+' confirmados · '+(guests.length-yes-pending)+' bajas · '+pending+' pendientes';
  const contributions = type => posts.filter(p=>p[1]===type).map(([name,,value,date])=>[name,value,date]);
  renderReports({
    confirmaciones:guests.map(g=>[g.nombre,g.respuesta||'Pendiente',g.fecha||'',g.ida||'',g.vuelta||'',g.dieta||'',g.menu||'',g.observaciones||'']),
    musica:contributions('music'), firmas:contributions('book')
  });
  if (fill) for (const service of Object.keys(services)) {
    editor.elements.namedItem(service).value = serviceUrl(service, links?.[service]);
  }
}
async function updatePanel(action,params,message) {
  const status = byId(action==='admin'?'refresh-status':'panel-status');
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
const personalUrl = g => new URL('./',location.href).href+'#inv='+g.codigo;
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
    const row = document.createElement('div');
    row.className = 'person';
    const label = document.createElement('div');
    label.className = 'person-label';
    label.textContent = g.nombre;
    const badge = document.createElement('small');
    badge.className = g.respuesta===attending ? 'yes' : g.respuesta ? 'no' : 'pending';
    badge.textContent = g.respuesta || 'Pendiente';
    label.append(badge);
    if (g.respuesta === attending) {
      const details = document.createElement('details');
      details.className = 'guest-answer';
      const summary = document.createElement('summary');
      summary.textContent = 'Ver respuesta';
      details.append(summary);
      for (const [title,value] of [['Bus de ida',g.ida],['Vuelta',g.vuelta],['Menú',g.menu],['Alergias y dieta',g.dieta],['Observaciones',g.observaciones]]) {
        const line = document.createElement('div');
        line.textContent = title+' · '+(value || 'Sin indicar');
        details.append(line);
      }
      label.append(details);
    }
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

renderPanel(data,true);
for (const id of ['inicio','publico','pie']) byId(id).hidden = true;
panel.hidden = byId('dashboard').hidden = false;
history.replaceState(null,'',location.pathname);
let timer, deadline;
function lock() {
  panel.hidden = true;
  adminCode = null;
  exit();
}
function resetTimer() {
  if (deadline && Date.now() >= deadline) return lock();
  deadline = Date.now()+1200000;
  clearTimeout(timer);
  timer = setTimeout(lock,1200000);
}
for (const event of ['pointerdown','keydown','scroll']) window.addEventListener(event,resetTimer,{passive:true});
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden && Date.now()>=deadline) lock();
});
window.addEventListener('pagehide',()=>{ panel.hidden = true; });
byId('admin-logout').onclick = lock;
resetTimer();
window.scrollTo(0,0);
byId('admin-titulo').focus({preventScroll:true});
}
