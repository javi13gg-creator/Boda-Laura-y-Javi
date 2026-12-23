import { byId, request, bind, greeting, attending, serviceUrl, services, exit } from './comun.js?v=1';
let guestCode = null;

const guest = byId("guest");
const rsvp = byId("rsvp");
const music = byId("music");
const book = byId("book");
function toggleTransport() {
  const active = rsvp.elements.namedItem("answer").value === attending;
  byId("decline-info").hidden = rsvp.elements.namedItem("answer").value !== "No podré asistir";
  byId("bus-choices").disabled = !active;
  byId("bus-choices").hidden = !active;
}
rsvp.addEventListener("change", toggleTransport);
rsvp.addEventListener("input", () => {
  if (guestCode) byId("rsvp-status").textContent = "Cambios sin guardar.";
});
function fillResponse(g) {
  rsvp.reset();
  for (const [key,value] of Object.entries({answer:g.respuesta,outbound:g.ida,inbound:g.vuelta,diet:g.dieta,menu:g.menu,notes:g.observaciones})) {
    rsvp.elements.namedItem(key).value = value || '';
  }
  byId('save-rsvp').textContent = g.respuesta ? 'Guardar cambios' : 'Guardar respuesta';
  toggleTransport();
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
function showGuest(data) {
  for (const id of ['invitacion','participa','nav-inv','nav-part']) byId(id).hidden = false;
  byId('abrir').href = '#invitacion';
  byId('aviso').hidden = true;
  guest.hidden = music.hidden = book.hidden = false;
  const g = data.guest;

  byId('saludo').hidden = byId('bienvenida').hidden = false;
  byId('saludo').textContent = '¡Hola, ' + greeting(g) + '!';
  byId('abrir').textContent = g.respuesta ? 'Revisar mi respuesta' : 'Confirmar asistencia';
  byId('guest-title').textContent = greeting(g) + ', ¿contamos contigo?';
  fillResponse(g);
  showPosts(data.posts);
  refreshLinks(data.links);

}
byId('logout').onclick = exit;
bind(rsvp,'rsvp-status',async fields => {
  if (fields.answer !== attending) fields = {answer:fields.answer};
  const groups = rsvp.querySelectorAll('fieldset.choices, #bus-choices');
  for (const group of groups) group.disabled = true;
  try {
    const {guest:saved} = await request('rsvp',guestCode,fields);
    fillResponse(saved);
  } finally {
    for (const group of groups) group.disabled = false;
    toggleTransport();
  }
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

async function openInvitation(token) {
  const aviso = byId('aviso');
  aviso.hidden = false;
  aviso.textContent = 'Abriendo tu invitación…';
  try {
    const data = await request('guest',token);
    guestCode = token;
    showGuest(data);
  } catch (error) {
    aviso.textContent = error.constructor === Error ? error.message : 'No hemos podido abrir tu invitación. Comprueba tu conexión y vuelve a abrir el enlace.';
  }
}
if (location.hash === '#ejemplo') {
  byId('aviso-ejemplo').hidden = false;
  showGuest({guest:{nombre:'Daniel',saludo:'Dani'},posts:[],links:{}});
  byId('guest-title').textContent = 'Dani · Vista previa sin guardado';
  byId('rsvp-status').textContent = 'Vista previa · No introduzcas datos reales.';
} else if (location.hash.startsWith('#inv=')) {
  const token = location.hash.slice(5);
  history.replaceState(null,'',location.pathname);
  openInvitation(token);
}
window.addEventListener('hashchange',()=>{ if (location.hash.startsWith('#inv=') || location.hash==='#ejemplo') location.reload(); });
