"use strict";

const byId = (id) => document.getElementById(id);
const storageKey = "laura-javi-demo-v1";
const guests = new Map([["DEMO-01", "Invitación ficticia 1"], ["DEMO-02", "Invitación ficticia 2"]]);
const categories = [
  { key: "confirmaciones", title: "Confirmaciones", columns: ["Invitación", "Respuesta", "Fecha UTC", "Autobús de ida", "Vuelta"] },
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

function readActivity() {
  const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
  return Object.fromEntries(categories.map(({ key }) => [key, saved[key] ?? []]));
}

function readableActivity() {
  try {
    return readActivity();
  } catch {
    return null;
  }
}

function handleForm(form, callback) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    callback(new FormData(form));
  });
}

const attending = "Sí, asistiré";
function toggleTransport() {
  const active = rsvp.elements.namedItem("answer").value === attending;
  byId("bus-choices").disabled = !active;
  byId("bus-choices").hidden = !active;
}
rsvp.elements.namedItem("answer").addEventListener("change", toggleTransport);

function updateGuest() {
  const signedIn = guestCode !== null;
  login.hidden = signedIn;
  guest.hidden = !signedIn;
  music.hidden = !signedIn;
  book.hidden = !signedIn;
  if (signedIn) {
    byId("guest-title").textContent = guests.get(guestCode);
    const previous = readableActivity()?.confirmaciones.find(([code]) => code === guestCode);
    rsvp.elements.namedItem("answer").value = previous?.[1] ?? "";
    rsvp.elements.namedItem("outbound").value = previous?.[3] ?? "";
    rsvp.elements.namedItem("inbound").value = previous?.[4] ?? "";
    toggleTransport();
    byId("guest-title").focus();
  } else {
    login.reset();
    music.reset();
    book.reset();
    for (const id of ["login-status", "rsvp-status", "music-status", "book-status"]) {
      byId(id).textContent = "";
    }
    login.elements.namedItem("code").focus();
  }
}

handleForm(login, (fields) => {
  const code = fields.get("code").trim().toUpperCase();
  if (!guests.has(code)) {
    byId("login-status").textContent = "Código de prueba incorrecto. Prueba DEMO-01 o DEMO-02.";
    return;
  }
  guestCode = code;
  updateGuest();
});

byId("logout").addEventListener("click", () => {
  guestCode = null;
  updateGuest();
});

function saveEntry(key, value, status, message, extra = []) {
  if (!guestCode) return false;
  if (!value) {
    status.textContent = "Escribe un texto de prueba antes de guardar.";
    return false;
  }

  try {
    const activity = readActivity();
    if (key === "confirmaciones") {
      activity[key] = activity[key].filter(([code]) => code !== guestCode);
    }
    activity[key].push([guestCode, value, new Date().toISOString(), ...extra]);
    localStorage.setItem(storageKey, JSON.stringify(activity));
  } catch {
    status.textContent = "No se pudo guardar. Comprueba que el navegador permita el almacenamiento local.";
    return false;
  }

  status.textContent = message;
  renderEntries();
  if (!dashboard.hidden) renderReports();
  return true;
}

handleForm(rsvp, (fields) => {
  const answer = fields.get("answer");
  const choices = answer === attending ? [fields.get("outbound"), fields.get("inbound")] : ["", ""];
  saveEntry("confirmaciones", answer, byId("rsvp-status"), "Confirmación de prueba guardada.", choices);
});
handleForm(music, (fields) => {
  if (saveEntry("musica", fields.get("song").trim(), byId("music-status"), "Propuesta de prueba guardada.")) {
    music.reset();
  }
});
handleForm(book, (fields) => {
  if (saveEntry("firmas", fields.get("note").trim(), byId("book-status"), "Dedicatoria de prueba guardada.")) {
    book.reset();
  }
});

function renderEntries() {
  const signatures = readableActivity()?.firmas ?? [];
  const entries = byId("entries");
  byId("book-empty").hidden = signatures.length > 0;
  entries.replaceChildren();
  for (const [code, note] of signatures.slice().reverse()) {
    const item = document.createElement("li");
    item.className = "entry";
    item.textContent = guests.get(code) + " · " + note;
    entries.append(item);
  }
}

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
  link.download = "boda-demo-" + key + ".csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderReports() {
  const reports = byId("reports");
  reports.replaceChildren();
  const activity = readableActivity();
  if (!activity) {
    reports.textContent = "No se pudo leer el almacenamiento local.";
    return;
  }

  const confirmed = activity.confirmaciones.filter((row) => row[1] === attending);
  const trips = [["Ida", 3, "Sí"], ["Vuelta 00:00", 4, "00:00"], ["Vuelta 03:00", 4, "03:00"]];
  activity.autobuses = trips.map(([label, index, choice]) => [
    label, String(confirmed.filter((row) => row[index] === choice).length)
  ]);
  activity.confirmaciones = activity.confirmaciones.map(([code, answer, date, outbound, inbound]) => [
    code, answer, date,
    answer === attending ? outbound || "Pendiente" : "No procede",
    answer === attending ? inbound || "Pendiente" : "No procede"
  ]);
  const busReport = { key: "autobuses", title: "Plazas de autobús", columns: ["Trayecto", "Personas"] };
  for (const { key, title, columns } of [busReport, ...categories]) {
    const rows = activity[key];
    const card = document.createElement("article");
    card.className = "card";
    const heading = document.createElement("h3");
    heading.textContent = title;
    const count = document.createElement("p");
    count.textContent = rows.length + (rows.length === 1 ? " registro de prueba" : " registros de prueba");
    if (key === "autobuses") count.textContent = "Personas con asistencia confirmada en este navegador.";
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

handleForm(adminLogin, (fields) => {
  if (fields.get("code").trim().toUpperCase() !== "ADMIN-DEMO") {
    byId("admin-status").textContent = "Código de prueba incorrecto. Prueba ADMIN-DEMO.";
    return;
  }
  adminLogin.hidden = true;
  dashboard.hidden = false;
  refreshLinks(true);
  byId("links-status").textContent = "";
  renderReports();
  byId("admin-logout").focus();
});

byId("admin-logout").addEventListener("click", () => {
  dashboard.hidden = true;
  byId("reports").replaceChildren();
  adminLogin.hidden = false;
  adminLogin.reset();
  byId("admin-status").textContent = "";
  adminLogin.elements.namedItem("code").focus();
});

window.addEventListener("storage", (event) => {
  if (event.key !== storageKey && event.key !== null) return;
  renderEntries();
  if (!dashboard.hidden) renderReports();
});

renderEntries();
const linksKey = "laura-javi-demo-links-v1";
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

function refreshLinks(fillEditor = false) {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(linksKey)); } catch { saved = null; }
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
    if (!field.value.trim()) field.setCustomValidity("Introduce primero un enlace de prueba.");
    if (!field.reportValidity()) {
      field.setCustomValidity("");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  });
}

handleForm(editor, () => {
  const saved = {};
  for (const service of Object.keys(services)) {
    const { field, url } = checkedField(service);
    if (!field.reportValidity()) return;
    if (url) saved[service] = url;
  }
  try {
    localStorage.setItem(linksKey, JSON.stringify(saved));
    refreshLinks(true);
    byId("links-status").textContent = "Enlaces guardados en este navegador.";
  } catch {
    byId("links-status").textContent = "El navegador no ha podido guardar los enlaces.";
  }
});
window.addEventListener("storage", (event) => {
  if (event.key === linksKey || event.key === null) refreshLinks();
});
refreshLinks();
