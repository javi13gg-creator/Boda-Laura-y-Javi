const byId = (id) => document.getElementById(id);
const attending = "Sí, asistiré";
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

const api = 'https://ltxogmkizxxuopxhyqqm.supabase.co/rest/v1/rpc/invitacion';
const publicKey = 'sb_publishable_i6ZQbY-dVAfX6HmiHGVvcg_CeSNR19f';

async function request(accion, clave, datos = {}) {
  if (!clave && ['rsvp','music','book'].includes(accion)) throw new Error('Vista previa · No se ha guardado ningún dato.');
  const res = await fetch(api, {
    method: 'POST', headers: {apikey: publicKey, 'Content-Type': 'application/json'},
    body: JSON.stringify({accion, clave, datos}), signal: AbortSignal.timeout?.(20000)
  });
  const result = await res.json();
  if (!res.ok) {
    if (result.code === '23505') throw new Error('Nombre repetido. No se ha creado ninguna invitación. Actualiza el panel y revisa los nombres.');
    if (result.code === '42501') throw new Error(accion === 'admin' ? 'Clave incorrecta.' : 'El enlace ya no es válido. Pídenos uno nuevo.');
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
function greeting(g) { return g.saludo || g.nombre; }
function exit() { history.replaceState(null,'',location.pathname); location.reload(); }
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });

export { byId, request, bind, greeting, attending, serviceUrl, services, exit };
