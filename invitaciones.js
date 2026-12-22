"use strict";

const byId = (id) => document.getElementById(id);
let guestCode = null;
const login = byId("login");
const guest = byId("guest");
const rsvp = byId("rsvp");
const music = byId("music");
const book = byId("book");
const attending = "Sí, asistiré";
function toggleTransport() {
  const active = rsvp.elements.namedItem("answer").value === attending;
  byId("bus-choices").disabled = !active;
  byId("bus-choices").hidden = !active;
}
rsvp.elements.namedItem("answer").addEventListener("change", toggleTransport);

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

function refreshLinks(saved) {
  for (const service of Object.keys(services)) {
    const url = serviceUrl(service, saved?.[service]);
    const link = byId(service + "-link");
    if (url) link.href = url;
    else link.removeAttribute("href");
    link.hidden = !url;
    byId(service + "-pending").hidden = Boolean(url);

  }
}

const api = 'https://ltxogmkizxxuopxhyqqm.supabase.co/rest/v1/rpc/invitacion';
const publicKey = 'sb_publishable_i6ZQbY-dVAfX6HmiHGVvcg_CeSNR19f';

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
  const manual = !fromLink && !code.includes('#inv=');
  try { data = await request(manual ? 'access' : 'guest',token); }
  catch (error) {
    fromLink = false;
    login.elements.namedItem('code').value = '';
    login.elements.namedItem('code').focus();
    throw error;
  }
  if (manual && Array.isArray(data.guests)) {
    login.reset();
    const {openPanel} = await import('./gestion.js?v=1');
    openPanel(token,data,{byId,request,bind,greeting,attending,serviceUrl,services,exit});
    return;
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
byId('logout').onclick = exit;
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
let fromLink = location.hash.startsWith('#inv=');
const preview = location.hash === '#ejemplo';
if (preview) {
  byId('aviso-ejemplo').hidden = false;
  showGuest({guest:{nombre:'Daniel',saludo:'Dani'},posts:[],links:{}},true);
  byId('guest-title').textContent = 'Dani · Vista previa sin guardado';

  byId('rsvp-status').textContent = 'Vista previa · No introduzcas datos reales.';
} else if (fromLink) {
  const code = location.hash.slice(5);
  history.replaceState(null,'',location.pathname);
  login.elements.namedItem('code').value = code;
  login.requestSubmit();
}

window.addEventListener('hashchange',()=>{ if (location.hash.startsWith('#inv=') || location.hash==='#ejemplo') location.reload(); });

