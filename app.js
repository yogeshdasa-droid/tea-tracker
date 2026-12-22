"use strict";
const { MOODS:MOOD_KEYS, FLAVOURS, TYPES } = TeaStore, MIXES = window.MIXES;
const OFFICIAL = new Set(window.PRODUCT_IMAGES || []);
const pc = window.desktop;                                   // only there in the installed app
const onPhone = !pc && /^http:/.test(location.protocol);     // opened from the PC over Wi-Fi
const $ = s => document.querySelector(s), main = $("#main"), sheet = $("#sheet");
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const DAY = 864e5;

const MOODS = {
  night:  ["Night time", "Sleepy, no caffeine"],
  energy: ["Energy", "Wake me up"],
  focus:  ["Focus", "Work or study"],
  calm:   ["Calm down", "After a stressful day"],
  food:   ["After food", "Full or bloated"],
  throat: ["Sore throat or cold", "Warm and soothing"],
  cozy:   ["Cozy", "Spice and blankets"],
  fresh:  ["Fresh and fruity", "Light, good iced"]
};
const CAFFEINE = { none:["No caffeine",0], trace:["Trace of caffeine",.1], low:["Low caffeine",.35], medium:["Medium caffeine",.65], high:["High caffeine",1] };
const AVOID = { caffeine:["Caffeine", t => t.caffeine !== "none"], liquorice:["Liquorice",/liquorice|licorice|regaliz|alcaçuz/i], chamomile:["Chamomile",/chamomile|camomile|manzanilla|camomila/i],
  hibiscus:["Hibiscus",/hibiscus|hibisco|karkad/i], turmeric:["Turmeric",/turmeric|curcuma|cúrcuma/i], ashwagandha:["Ashwagandha",/ashwagandha/i], valerian:["Valerian",/valerian/i] };

// ---------- saved data ----------
// Installed app: a file on the PC. Phone: the PC over Wi-Fi, with a copy here for when it is out of reach. Browser: this browser.
const KEY = "tea-tracker-v1", OUTBOX = "tea-tracker-outbox";
const readLocal = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const writeLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
let store = TeaStore.clean(pc ? pc.load() : readLocal(KEY));
let outbox = onPhone ? TeaStore.clean(readLocal(OUTBOX)) : null;
let phoneKey = "", phoneRev = "", phoneOnline = null, syncing = false, syncTimer;
if (onPhone) {
  const m = location.hash.match(/k=([a-f0-9]{32})/);
  if (m) writeLocal("tea-key", m[1]);
  phoneKey = readLocal("tea-key") || "";
}
// on the phone the key stays in the address, so an icon on the home screen keeps working
const setHash = () => history.replaceState(null, "", "#" + ui.tab + (phoneKey ? "&k=" + phoneKey : ""));
function commit(patch) { // patch: { kind: { id: record } }
  TeaStore.merge(store, patch);
  let ok;
  if (pc) ok = pc.save(patch);
  else { ok = writeLocal(KEY, store); if (onPhone) { TeaStore.merge(outbox, patch); writeLocal(OUTBOX, outbox); clearTimeout(syncTimer); syncTimer = setTimeout(phoneSync, 400); } }
  if (!ok && !onPhone) toast("That could not be saved. Download a backup from the Count page.");
  rebuild();
}
const stamp = (kind, id, rec) => ({ ...rec, m:Math.max(Date.now(), (store[kind][id] ? store[kind][id].m : 0) + 1) });
const put = (kind, id, rec) => commit({ [kind]:{ [id]:stamp(kind, id, rec) } });
const drop = (kind, id) => put(kind, id, { gone:true });
const live = kind => Object.entries(store[kind]).filter(([, r]) => !r.gone);
const newId = p => p + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const remember = pairs => { const old = pairs.map(([k, id]) => [k, id, store[k][id] && structuredClone(store[k][id])]); return () => { const p = {}; for (const [k, id, r] of old) (p[k] ||= {})[id] = stamp(k, id, r || { gone:true }); commit(p); refresh(); }; };

function showPhoneState() { const e = $("#offline"); e.hidden = phoneOnline !== false; e.textContent = phoneKey ? "Not connected to your PC. Changes are kept here and sent when it’s back." : "Scan the QR code in Tea Tracker on your PC to connect."; }
async function phoneSync() {
  if (!phoneKey) { phoneOnline = false; return showPhoneState(); }
  if (syncing) { clearTimeout(syncTimer); syncTimer = setTimeout(phoneSync, 700); return; }
  syncing = true;
  try {
    const headers = { "X-Tea-Key":phoneKey }, waiting = TeaStore.KINDS.some(k => Object.keys(outbox[k]).length), signal = () => AbortSignal.timeout(12000);
    let r = await fetch("/rev", { headers, cache:"no-store", signal:signal() }); if (!r.ok) throw r.status;
    if (waiting || await r.text() !== phoneRev) {
      const sent = structuredClone(outbox);
      r = await fetch("/sync", { method:"POST", headers, body:JSON.stringify(sent), signal:signal() }); if (!r.ok) throw r.status;
      const d = await r.json(); phoneRev = String(d.rev);
      for (const k of TeaStore.KINDS) for (const [id, x] of Object.entries(sent[k])) if (outbox[k][id] && outbox[k][id].m === x.m) delete outbox[k][id];
      writeLocal(OUTBOX, outbox); arrived(d.store);
    }
    phoneOnline = true;
  } catch { phoneOnline = false; }
  syncing = false; showPhoneState();
}
function arrived(other) { if (TeaStore.merge(store, TeaStore.clean(other))) { if (!pc) writeLocal(KEY, store); rebuild(); refresh(true); } }

// ---------- teas: the built-in list plus your own ----------
let TEAS, BY;
function rebuild() {
  TEAS = [...window.TEAS, ...live("custom").map(([id, r]) => ({ ...r, id, custom:true, have:"box", source:"own", brew:r.minutes ? r.minutes + " min" : "", solo:r.ingredients.some(i => /ashwagandha|valerian|pennyroyal|poleo/i.test(i)) || /poleo/i.test(r.name) }))];
  BY = Object.assign(Object.create(null), Object.fromEntries(TEAS.map(t => [t.id, t])));
}
rebuild();
const BLANK = { counted:false, boxes:0, loose:0, fav:false, rating:0, notes:"", last:0, best:null, hidden:false, photo:"" };
const my = id => { const r = store.teas[id]; return r && !r.gone ? r : BLANK; };
const update = (id, change) => put("teas", id, { ...my(id), ...change });
const settings = () => ({ avoid:[], caffeineUntil:0, people:[], noTimer:false, ...store.settings.main });
const total = t => my(t.id).boxes * (t.pack || 0) + my(t.id).loose;
const inStock = t => !my(t.id).hidden && (!my(t.id).counted || total(t) > 0);
const bags = n => n + (n === 1 ? " bag" : " bags");
const leftText = t => !my(t.id).counted ? "Not counted" : total(t) ? bags(total(t)) + " left" : "Ran out";
const isLow = t => my(t.id).counted && total(t) <= 3;
const liked = t => my(t.id).fav || my(t.id).rating >= 4;

// best-before
const bestOf = t => my(t.id).best ?? t.best ?? "";
const daysLeft = t => { const b = bestOf(t); return b ? Math.round((new Date(b + "T12:00") - new Date().setHours(12, 0, 0, 0)) / DAY) : Infinity; };
const useSoon = t => inStock(t) && daysLeft(t) <= 60;
const shortDate = d => new Date(d).toLocaleDateString("en-GB", { day:"numeric", month:"short", year:"numeric" });
const bestText = t => { const n = daysLeft(t); return n < 0 ? "Past best-before" : n === 0 ? "Best before today" : n === 1 ? "Best before tomorrow" : n <= 60 ? `Use within ${n} days` : ""; };

// caffeine cut-off
let caffeineAnyway = false;
const isLate = () => { const until = settings().caffeineUntil, h = new Date().getHours(); return !!until && !caffeineAnyway && (h >= until || h < 5); };
const tooLate = t => isLate() && !["none", "trace"].includes(t.caffeine);
const allowed = t => settings().avoid.every(k => { const test = AVOID[k][1]; return typeof test === "function" ? !test(t) : !test.test(t.name) && !t.ingredients.some(i => test.test(i)); });
const fits = t => inStock(t) && allowed(t) && !tooLate(t);

// ---------- drinking ----------
const minutesFor = t => {
  if (t.type === "Cold brew" || /cold water/i.test(t.brew || "")) return 0;
  const m = brew(t).text.match(/(\d+)(?:–(\d+))?\s*min/); return m ? Math.round((+m[1] + +(m[2] || m[1])) / 2) : 0; // instant coffee needs no timer
};
const isReal = t => ["Green", "Black", "White"].includes(t.type);
/* How long to brew: the middle of the time the brand gives, or the usual time for that type of tea.
   In a mix, real tea turns bitter, so its shortest time wins; with only herbs it is the longest. */
function brewPlan(ids) {
  const teas = ids.map(id => BY[id]), mins = teas.map(minutesFor).filter(Boolean), t = teas[0];
  if (!mins.length) return null;
  if (teas.length === 1) return { min:mins[0], how:brew(t).text, why:brew(t).general ? "Usual time for this type of tea." : t.custom ? "The time you set for this tea." : "Time given by the brand." };
  const real = teas.some(isReal), cool = teas.some(t => ["Green", "White"].includes(t.type));
  return { min:real ? Math.min(...mins) : Math.max(...mins), how:cool ? "Water at about 80 °C" : "Freshly boiled water", why:real ? "Shortest time in the mix, so the tea doesn’t turn bitter." : "Longest time in the mix, so every herb gets enough." };
}
/* First the kettle: nothing is counted and no time runs until you press Start brewing. */
function prepare(ids, mixName) {
  ids = ids.filter(id => BY[id]); if (!ids.length) return;
  const plan = brewPlan(ids), { people, noTimer:off } = settings(); if (!plan && !people.length) return drink(ids, mixName); // cold brew and instant coffee
  stopTimer();
  timer = { ready:true, ids, mixName, min:plan ? plan.min : 0, who:[] };
  const el = $("#timer"); el.dataset.done = "ready"; el.hidden = false; floatHere();
  el.innerHTML = `<div class="prep"><b>${plan ? "Ready to brew: " : ""}${esc(mixName || BY[ids[0]].name)}</b>${plan ? `<span class="small">${esc(plan.how)}. ${plan.why}</span>` : ""}</div>
    ${people.length ? `<div class="row" role="group" aria-label="Who is having it?"><span>Who is having it?</span>${people.map(p => `<button class="btn who" data-who="${esc(p)}" aria-pressed="false">${esc(p)}</button>`).join("")}<span class="small soft">Pick everyone who wants a cup, one bag each.</span></div>` : ""}
    <div class="row">${plan ? `<label class="tick"><input type="checkbox" data-usetimer${off ? "" : " checked"}> Timer</label><span class="row" id="setmins"${off ? " hidden" : ""}><button class="btn" data-min="-1" aria-label="One minute less">−</button><b id="mins" aria-live="polite">${plan.min} min</b><button class="btn" data-min="1" aria-label="One minute more">+</button></span>` : ""}<button class="btn main" data-brew${people.length ? " disabled" : ""}>${plan && !off ? "Start brewing" : "I’m having this"}</button><button class="btn" data-stop>Cancel</button></div>`;
  focusOn(el, people.length ? "[data-who]" : "[data-brew]");
}
/* Takes bags off the count, one per cup: single bags first, then a new box is opened. */
function takeBag(id, at, n = 1) {
  const s = { ...my(id) }, t = BY[id]; s.last = Math.max(s.last, at);
  if (s.counted) while (n-- > 0) {
    if (s.loose > 0) s.loose--;
    else if (s.boxes > 0 && t.pack) { s.boxes--; s.loose = t.pack - 1; }
  }
  return stamp("teas", id, s);
}
function addForgotten(id, at, bag, who) {
  const entry = newId("d"), undo = remember([["teas", id], ["diary", entry]]);
  commit({ teas:{ [id]:bag ? takeBag(id, at) : stamp("teas", id, { ...my(id), last:Math.max(my(id).last, at) }) }, diary:{ [entry]:stamp("diary", entry, { at, teas:[id], mix:"", who }) } });
  ui.forgot = false; ui.month = monthStart(at); ui.day = null; ui.who = ""; render(); toast("Added to the history.", undo);
}
/* One cup in the history, and one bag of each tea, for every person having it. */
function drink(ids, mixName, min, who = []) {
  ids = ids.filter(id => BY[id]); if (!ids.length) return;
  const at = Date.now(), entries = (who.length ? who : [""]).map(p => [newId("d"), p]), undo = remember([...ids.map(id => ["teas", id]), ...entries.map(([e]) => ["diary", e])]), patch = { teas:{}, diary:{} };
  for (const [e, p] of entries) patch.diary[e] = stamp("diary", e, { at, teas:ids, mix:mixName || "", who:p });
  const uncounted = ids.some(id => !my(id).counted);
  for (const id of ids) patch.teas[id] = takeBag(id, at, entries.length);
  commit(patch);
  if (min) startTimer(min, mixName || BY[ids[0]].name);
  refresh();
  toast(uncounted ? "Enjoy! Count your teas to keep track of what’s left." : "Enjoy! " + ids.map(id => BY[id].name + ": " + leftText(BY[id]).toLowerCase()).join(". ") + ".", () => { stopTimer(); undo(); });
}
let toastTimer;
function toast(msg, undo) {
  const el = $("#toast"); el.textContent = msg;
  if (undo) { const b = document.createElement("button"); b.textContent = "Undo"; b.onclick = e => { e.stopPropagation(); el.classList.remove("show"); undo(); }; el.append(b); }
  floatHere(); el.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 7000);
}
const floatHere = () => (sheet.open ? sheet : document.body).append($("#float")); // an open dialog covers everything else

// ---------- brewing timer ----------
let timer = null, sound, hush = () => {};
const wakeSound = () => { try { sound ||= new AudioContext(); sound.resume(); } catch {} }; // only allowed after a click
const pickBird = () => { const birds = Object.keys(window.BIRDS); return birds[Math.floor(Math.random() * birds.length)]; };
const SONG = 5; // seconds a bird sings, fading out at the end
const decoded = {}; // each recording is unpacked once
const recording = id => decoded[id] ||= sound.decodeAudioData(Uint8Array.from(atob(window.BIRDS[id].mp3), c => c.charCodeAt(0)).buffer);
let singing = ""; // which bird
const birdLabel = id => (singing === id ? "■ Stop " : "▶ ") + window.BIRDS[id].name;
const showSinging = id => { singing = id; document.querySelectorAll("[data-listen]").forEach(b => b.textContent = birdLabel(b.dataset.listen)); };
async function playSound(id) { // the chime is only for when a recording can't play
  hush(); if (!sound) return;
  let stopped = false, node = null;
  const stop = hush = () => { if (stopped) return; stopped = true; if (node) node.stop(); showSinging(""); };
  showSinging(id);
  try {
    const buffer = await recording(id); if (stopped) return;
    node = sound.createBufferSource(); node.buffer = buffer; const fade = sound.createGain(), at = sound.currentTime; node.connect(fade); fade.connect(sound.destination);
    fade.gain.setValueAtTime(1, at + SONG - .6); fade.gain.linearRampToValueAtTime(0, at + SONG); node.onended = stop; node.start(at, 0, SONG);
  } catch { delete decoded[id]; if (!stopped) { stop(); chime(); } }
}
function chime() {
  for (let i = 0; i < 3; i++) {
    const o = sound.createOscillator(), g = sound.createGain(), at = sound.currentTime + i * .28;
    o.frequency.value = [660, 784, 988][i]; o.connect(g); g.connect(sound.destination);
    g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(.3, at + .02); g.gain.exponentialRampToValueAtTime(.0001, at + .26); o.start(at); o.stop(at + .28);
  }
}
function startTimer(min, name) {
  wakeSound(); hush();
  clearInterval(timer && timer.tick);
  timer = { end:Date.now() + min * 60000, name, rings:0, tick:setInterval(tick, 500) }; tick();
}
function stopTimer() { if (timer) clearInterval(timer.tick); timer = null; hush(); $("#timer").hidden = true; document.title = "Tea Tracker"; }
function tick() {
  const left = Math.ceil((timer.end - Date.now()) / 1000), el = $("#timer"), done = left <= 0, clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  if (el.hidden || el.dataset.done !== String(done)) {
    el.dataset.done = done; el.hidden = false; floatHere();
    el.innerHTML = `<span><b id="clock"></b> <span>${esc(timer.name)}</span></span><button class="btn" data-more>+1 min</button><button class="btn" data-stop>${done ? "OK" : "Stop"}</button>`;
  }
  const text = done ? "Your tea is ready!" : clock; if ($("#clock").textContent !== text) $("#clock").textContent = text;
  document.title = done ? "Tea is ready!" : clock + " Tea Tracker";
  if (done && timer.rings < 3 && Date.now() - timer.end >= timer.rings * 18000) { // up to three times
    if (!timer.rings) { timer.song = pickBird(); if (pc) { pc.teaReady(); try { new Notification("Your tea is ready", { body:timer.name, silent:true }); } catch {} } if (navigator.vibrate) navigator.vibrate([300, 150, 300]); }
    timer.rings++; playSound(timer.song);
  }
}

// ---------- small pieces ----------
function pic(t) {
  const own = my(t.id).photo;
  if (!own && t.custom) return `<span class="pic none" aria-hidden="true">${cupIcon(CAFFEINE[t.caffeine][1])}</span>`;
  const official = !own && OFFICIAL.has(t.id);
  return `<img class="pic ${official ? "" : "own"}" src="${own || (official ? "product-images" : "images") + "/" + t.id + ".jpg"}" alt="" loading="lazy">`;
}
const cupIcon = fill => `<svg viewBox="0 0 22 20" aria-hidden="true"><clipPath id="c"><path d="M2 3h14v8a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5z"/></clipPath><rect x="2" y="${16 - 13 * fill}" width="14" height="${13 * fill}" fill="var(--tea)" clip-path="url(#c)"/><path d="M2 3h14v8a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5zM16 5h1.500a3 3 0 0 1 0 6H16" fill="none" stroke="currentColor" stroke-width="1.500"/></svg>`;
const cup = t => `<span class="cup small">${cupIcon(CAFFEINE[t.caffeine][1])}${CAFFEINE[t.caffeine][0]}</span>`; // the cup fills up with the amount of caffeine
const brew = t => t.brew ? { text:t.brew } : { general:true, text:{ Green:"About 80 °C, 2–3 min", White:"About 80 °C, 2–4 min", Black:"Freshly boiled water, 3–5 min", Coffee:"Just-boiled water, about 4 min, then squeeze the bag", "Cold brew":"Cold water; leave it until it tastes right" }[t.type] || "Freshly boiled water, covered, 5–8 min" };
const cautions = t => window.CAUTIONS.filter(c => t.ingredients.some(i => c.match.test(i)) || (t.custom && c.match.test(t.name)));
const bestBadge = t => inStock(t) && bestText(t) ? `<span class="small soon">${bestText(t)}</span>` : "";
const card = t => `<button class="card ${inStock(t) ? "" : "out"}" data-open="${t.id}">${pic(t)}<span class="txt"><span class="small soft">${esc(t.brand)}${my(t.id).fav ? ' <span class="fav" title="Favorite">♥</span>' : ""}</span><h3>${esc(t.name)}</h3><span class="foot small"><span class="left ${isLow(t) ? "low" : ""}">${my(t.id).hidden ? "Hidden" : leftText(t)}</span></span>${bestBadge(t)}${cup(t)}</span></button>`;
const optionList = (pairs, cur) => pairs.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? "selected" : ""}>${esc(l)}</option>`).join("");
const hours = [["0", "any time"], ...[12,13,14,15,16,17,18,19,20,21].map(h => [h, h + ":00"])];
const avoidBox = () => `<div class="rules small"><fieldset class="avoid"><legend class="soft">Leave out teas with:</legend>${Object.entries(AVOID).map(([k, v]) => `<label><input type="checkbox" data-avoid="${k}" ${settings().avoid.includes(k) ? "checked" : ""}>${v[0]}</label>`).join("")}</fieldset>
  <label class="soft">Suggest caffeine until <select data-until>${optionList(hours, settings().caffeineUntil)}</select></label>
  <div class="row"><span class="soft">When the tea is ready, one of these sings:</span>${Object.keys(window.BIRDS).map(id => `<button class="btn small" data-listen="${id}">${birdLabel(id)}</button>`).join("")}</div>
  ${isLate() ? `<p>It’s past your caffeine time, so those teas are left out. <button class="link" data-anyway>Show them anyway</button></p>` : ""}</div>`;
const moodButtons = (current, all) => `<div class="moods">${all ? `<button class="wide" data-mood="" aria-pressed="${!current}">All mixes<span>Everything you can make</span></button>` : ""}${Object.entries(MOODS).map(([k, v]) => `<button data-mood="${k}" aria-pressed="${k === current}">${v[0]}<span>${v[1]}</span></button>`).join("")}</div>`;
const stars = (n, attr) => `<div class="stars">${[1,2,3,4,5].map(i => `<button data-rate="${i}" ${attr} class="${i <= n ? "on" : ""}" aria-label="${i} out of 5" aria-pressed="${i === n}">★</button>`).join("")}</div>`;

// ---------- My teas ----------
const hour = new Date().getHours();
const ui = { tab:"shelf", q:"", type:"", mood:"", brand:"", stock:"", amount:"", sort:"brand",
  pickMood: hour >= 20 || hour < 5 ? "night" : hour < 11 ? "energy" : hour < 16 ? "focus" : "calm", pick:null, mixMood:"", invented:null, month:0, day:null, forgot:false, who:"", phone:null };
const shown = () => TEAS.filter(t => !my(t.id).hidden);

function shelf() {
  const all = shown(), counted = all.filter(t => my(t.id).counted), names = f => [...new Set(TEAS.map(f))].sort((a, b) => a.localeCompare(b)).map(x => [x, x]);
  main.innerHTML = `<div class="head"><div><h1>My teas</h1><p class="soft">${TEAS.filter(inStock).length} kinds on the shelf${counted.length ? `, ${bags(counted.reduce((n, t) => n + total(t), 0))} counted` : ""}</p></div>
    <div class="row">${counted.length < all.length ? `<button class="btn" data-tab="count">Count ${counted.length ? "the other " + (all.length - counted.length) : "my teas"}</button>` : ""}<button class="btn main" data-new>Add a tea</button></div></div>
  <div class="filters"><input type="search" id="q" placeholder="Search name, brand or ingredient" aria-label="Search" value="${esc(ui.q)}">
    <select data-f="mood" aria-label="Good for">${optionList([["", "Good for anything"], ...Object.entries(MOODS).map(([k, v]) => [k, v[0]])], ui.mood)}</select>
    <select data-f="type" aria-label="Type">${optionList([["", "All types"], ...names(t => t.type)], ui.type)}</select>
    <select data-f="brand" aria-label="Brand">${optionList([["", "All brands"], ...names(t => t.brand)], ui.brand)}</select>
    <select data-f="stock" aria-label="Show">${optionList([["","Everything"],["in","In stock"],["soon","Use soon"],["low","Running low"],["out","Ran out"],["fav","Favorites"],["free","Caffeine-free"],["check","Not fully confirmed"],["hidden","Hidden"]], ui.stock)}</select>
    <select data-f="amount" aria-label="Bags left">${optionList([["", "Any amount left"], ["3", "Less than 3 bags"], ["5", "Less than 5 bags"], ["10", "Less than 10 bags"], ["more", "10 bags or more"]], ui.amount)}</select>
    <select data-f="sort" aria-label="Sort">${optionList([["brand","Sort by brand"],["name","Sort by name"],["best","Best-before first"],["caffeine","Most caffeine first"],["least","Fewest bags first"],["rating","Best rated first"]], ui.sort)}</select></div>
  <div id="results"></div>`;
  results();
}
function results() {
  const words = ui.q.toLowerCase().split(/\s+/).filter(Boolean);
  const stock = { in:inStock, soon:useSoon, low:t => isLow(t) && total(t) > 0, out:t => my(t.id).counted && !total(t), fav:t => my(t.id).fav, free:t => t.caffeine === "none", check:t => t.source === "check", hidden:t => my(t.id).hidden };
  const enough = t => { const n = total(t); return my(t.id).counted && n > 0 && (ui.amount === "more" ? n >= 10 : n < Number(ui.amount)); }; // only counted teas
  const list = TEAS.filter(t => {
    const text = [t.brand, t.name, t.type, ...t.ingredients].join(" ").toLowerCase();
    return my(t.id).hidden === (ui.stock === "hidden") && words.every(w => text.includes(w)) && (!ui.type || t.type === ui.type) && (!ui.brand || t.brand === ui.brand) && (!ui.mood || t.moods[ui.mood]) && (!ui.stock || stock[ui.stock](t)) && (!ui.amount || enough(t));
  });
  const left = t => my(t.id).counted ? total(t) : 1e6, date = t => bestOf(t) || "9999";
  const sorts = { name:(a, b) => a.name.localeCompare(b.name), caffeine:(a, b) => CAFFEINE[b.caffeine][1] - CAFFEINE[a.caffeine][1], least:(a, b) => left(a) - left(b), rating:(a, b) => my(b.id).rating - my(a.id).rating, best:(a, b) => date(a).localeCompare(date(b)) };
  if (sorts[ui.sort]) list.sort(sorts[ui.sort]); else if (ui.mood) list.sort((a, b) => b.moods[ui.mood] - a.moods[ui.mood]);
  const uncounted = ui.amount ? shown().filter(t => !my(t.id).counted).length : 0;
  $("#results").innerHTML = (uncounted ? `<p class="small soft">${uncounted} ${uncounted === 1 ? "tea isn’t" : "teas aren’t"} counted yet, so ${uncounted === 1 ? "it isn’t" : "they aren’t"} shown here.</p>` : "") + (list.length ? `<div class="grid">${list.map(card).join("")}</div>` : `<p class="empty">No teas match. Try a shorter search or clear a filter.</p>`);
}

// ---------- What should I drink? ----------
function weighted(list, weight) {
  let r = Math.random() * list.reduce((n, x) => n + weight(x), 0);
  return list.find(x => (r -= weight(x)) <= 0) || list[list.length - 1];
}
const candidates = mood => TEAS.filter(t => t.moods[mood] && fits(t) && !(mood === "night" && t.caffeine !== "none"));
const taste = t => [1, .1, .4, 1, 2, 3][my(t.id).rating] * (my(t.id).fav ? 1.6 : 1);
const hurry = t => { const n = daysLeft(t); return n <= 30 ? 3 : n <= 90 ? 1.8 : 1; };
const weightFor = mood => t => t.moods[mood] ** 3 * taste(t) * hurry(t) * (Date.now() - my(t.id).last < DAY ? .3 : 1);
function choose(skip) {
  const all = candidates(ui.pickMood), list = all.length > 1 ? all.filter(t => t.id !== skip) : all;
  ui.pick = list.length ? weighted(list, weightFor(ui.pickMood)).id : null;
}
function pick() {
  const list = candidates(ui.pickMood);
  if (!list.some(t => t.id === ui.pick)) choose();
  const t = BY[ui.pick], strong = t ? cautions(t).filter(c => c.strong) : [], w = weightFor(ui.pickMood);
  const others = list.filter(x => x !== t).sort((a, b) => w(b) - w(a)).slice(0, 6);
  const soon = TEAS.filter(x => useSoon(x) && allowed(x) && !tooLate(x) && x !== t).sort((a, b) => daysLeft(a) - daysLeft(b)).slice(0, 6);
  main.innerHTML = `<h1>What should I drink?</h1>${moodButtons(ui.pickMood)}${avoidBox()}` + (t ? `
  <section class="hero">${pic(t)}<div class="body"><div><p class="soft">${esc(t.brand)}</p><h2>${esc(t.name)}</h2></div><p>${esc(t.about || t.ingredients.join(", "))}</p>
    <div class="row">${cup(t)}<span class="small left ${isLow(t) ? "low" : ""}">${leftText(t)}</span>${bestBadge(t)}</div><p class="small"><b>Brew:</b> ${esc(brew(t).text)}</p>
    ${strong.length ? `<div class="warn">${strong.map(c => esc(c.text)).join("<br>")}</div>` : ""}
    <div class="row"><button class="btn main" data-drink="${t.id}">I’m having this</button><button class="btn" data-another>Pick another</button><button class="btn" data-open="${t.id}">Ingredients</button></div></div></section>` : `<p class="empty">Nothing in stock fits. Try another mood, or change what’s left out above.</p>`) +
  (soon.length ? `<section class="also"><h2>Use these first</h2><div class="grid">${soon.map(card).join("")}</div></section>` : "") +
  (others.length ? `<section class="also"><h2>Also good for this</h2><div class="grid">${others.map(card).join("")}</div></section>` : "");
}

// ---------- Try a mix ----------
const PAIRS = {
  "grassy+mint":"Mint takes the bitter edge off green, grassy flavours, like Moroccan tea.", "floral+mint":"Mint wakes up soft flowers so they don’t taste flat.",
  "citrus+mint":"Citrus and mint are both bright, so together they taste extra clean.", "fruit+mint":"Cool mint balances tart fruit. Try it iced.",
  "malty+spice":"Strong black tea can carry spice. That’s the whole idea of chai.", "fruit+spice":"Fruit and warm spice taste like something from the oven.",
  "roasted+spice":"Toasty tea makes spice taste baked.", "citrus+spice":"Citrus lifts warm spice so it doesn’t feel heavy.",
  "citrus+floral":"Lemony notes keep flowers light and fresh.", "citrus+grassy":"Lemon brightens green flavours and hides bitterness.",
  "floral+grassy":"Flowers and green tea are a classic, like jasmine tea.", "floral+fruit":"Soft flowers round off tart fruit.",
  "citrus+earthy":"Citrus freshens up earthy roots and herbs.", "earthy+mint":"Mint lightens deep, earthy flavours.",
  "citrus+malty":"Black tea with lemon, done with a second bag.", "roasted+sweet":"Toasty and sweet, a bit like caramel.",
  "spice+sweet":"Sweetness softens the heat of the spice.", "honey+spice":"Honeyed notes calm down strong spice.", "citrus+honey":"Honey and lemon, without the jar.", "floral+spice":"Soft flowers mellow warm spice."
};
const pairKey = (a, b) => { for (const x of a.flavours) for (const y of b.flavours) { const k = [x, y].sort().join("+"); if (x !== y && PAIRS[k]) return k; } };
const has = (t, re) => t.ingredients.some(i => re.test(i));
function possible(mood) {
  const list = TEAS.filter(t => !t.solo && fits(t)), out = [], known = [...MIXES, ...live("mixes").map(x => x[1])];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], m = mood || Object.keys(a.moods).find(k => a.moods[k] >= 2 && b.moods[k]);
    if (!m || !a.moods[m] || !b.moods[m] || a.moods[m] + b.moods[m] < 4) continue;
    if (m === "night" && (a.caffeine !== "none" || b.caffeine !== "none")) continue;
    if (has(a, AVOID.liquorice[1]) && has(b, AVOID.liquorice[1])) continue;
    const key = pairKey(a, b);
    if (key && !known.some(x => x.teas.includes(a.id) && x.teas.includes(b.id))) out.push({ mood:m, teas:[a.id, b.id], why:PAIRS[key], score:(a.moods[m] + b.moods[m]) ** 2 * taste(a) * taste(b) * hurry(a) * hurry(b) });
  }
  return out;
}
const mixOk = m => m.teas.every(id => BY[id] && fits(BY[id]));
const pairHtml = m => `<div class="pair">${m.teas.map(id => BY[id] ? `<button data-open="${id}">${pic(BY[id])}<span>1 bag<br><b>${esc(BY[id].brand)} ${esc(BY[id].name)}</b></span></button>` : `<p class="small soft">A tea you deleted</p>`).join("")}</div>`;
const mixSub = m => MOODS[m.mood][0] + (m.teas.some(id => !BY[id] || BY[id].caffeine !== "none") ? "" : ", no caffeine");
const mixCard = (m, invented) => `<article class="mix ${invented ? "invent" : ""}"><div><h2>${invented ? "Try this one" : esc(m.name)}</h2><p class="small soft">${mixSub(m)}</p></div>${pairHtml(m)}<p>${esc(m.why)}</p>${m.tip ? `<p class="small soft">${esc(m.tip)}</p>` : ""}
  <div class="row"><button class="btn ${invented ? "main" : ""}" data-drink="${m.teas.join(",")}" data-name="${esc(m.name || "")}">I’m making this</button>${invented ? '<button class="btn" data-invent>Another idea</button>' : ""}</div>
  ${invented ? `<form class="row" data-form="mix"><input name="name" maxlength="60" required placeholder="Name it to keep it" aria-label="Name for this mix"><button class="btn">Save this mix</button></form>` : ""}</article>`;
const myMixCard = ([id, m]) => { const missing = m.teas.filter(x => !BY[x] || !inStock(BY[x]));
  return `<article class="mix"><div><h2>${esc(m.name)}</h2><p class="small soft">${mixSub(m)}</p></div>${pairHtml(m)}<p>${esc(m.why)}</p>${missing.length ? `<p class="small soon">You’re out of ${missing.map(x => BY[x] ? esc(BY[x].name) : "a deleted tea").join(" and ")}.</p>` : ""}${stars(m.rating, `data-mix="${id}" data-key="${id}"`)}
  <div class="row"><button class="btn" data-drink="${m.teas.join(",")}" data-name="${esc(m.name)}" ${missing.length ? "disabled" : ""}>I’m making this</button><button class="btn" data-delmix="${id}">Delete</button></div></article>`; };
function mix() {
  const list = MIXES.filter(m => (!ui.mixMood || m.mood === ui.mixMood) && mixOk(m)), mine = live("mixes").filter(([, m]) => !ui.mixMood || m.mood === ui.mixMood).sort((a, b) => b[1].rating - a[1].rating);
  if (ui.invented && !(mixOk(ui.invented) && (!ui.mixMood || ui.invented.mood === ui.mixMood))) ui.invented = null;
  main.innerHTML = `<div class="head"><div><h1>Try a mix</h1><p class="soft">Only suggests teas you have. Put both bags in a big mug or small pot, about 400 ml.</p></div>${ui.invented ? "" : '<button class="btn main" data-invent>Invent one for me</button>'}</div>
  ${moodButtons(ui.mixMood, true)}${avoidBox()}${ui.invented ? mixCard(ui.invented, true) : ""}
  ${mine.length ? `<section class="block"><h2>My mixes</h2><div class="mixes">${mine.map(myMixCard).join("")}</div></section><h2 class="block-title">Ready-made mixes</h2>` : ""}
  ${list.length ? `<div class="mixes">${list.map(m => mixCard(m)).join("")}</div>` : `<p class="empty">No ready-made mixes fit. Try “Invent one for me”, or change what’s left out above.</p>`}`;
}

// ---------- History ----------
const startOfDay = d => new Date(d).setHours(0, 0, 0, 0);
const weekStart = (back = 0) => { const d = new Date(startOfDay(Date.now())); d.setDate(d.getDate() - (d.getDay() + 6) % 7 - 7 * back); return +d; };
const monthStart = (d, add = 0) => { const x = new Date(d); return +new Date(x.getFullYear(), x.getMonth() + add, 1); };
const cups = n => n + (n === 1 ? " cup" : " cups");
const clock = at => new Date(at).toLocaleTimeString("en-GB", { hour:"2-digit", minute:"2-digit" });
const dayName = d => { const n = Math.round((startOfDay(Date.now()) - d) / DAY); return n === 0 ? "Today" : n === 1 ? "Yesterday" : new Date(d).toLocaleDateString("en-GB", { weekday:"long", day:"numeric", month:"long", ...(new Date(d).getFullYear() === new Date().getFullYear() ? {} : { year:"numeric" }) }); };
const localInput = at => new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const PARTS = [["Morning", "5:00 to 12:00", 5, 12], ["Afternoon", "12:00 to 17:00", 12, 17], ["Evening", "17:00 to 22:00", 17, 22], ["Night", "22:00 to 5:00", 22, 5]];
const partOf = at => { const h = new Date(at).getHours(); return PARTS.findIndex(([, , a, b]) => a < b ? h >= a && h < b : h >= a || h < b); };
const drunk = () => live("diary").map(([id, r]) => ({ ...r, id })).sort((a, b) => b.at - a.at); // newest first
const whoSelect = (now, attrs) => `<select ${attrs}><option value="">Who?</option>${[...new Set([...settings().people, now].filter(Boolean))].map(p => `<option${p === now ? " selected" : ""}>${esc(p)}</option>`).join("")}</select>`;
const peopleForm = () => { const people = settings().people; return `<h2>Who drinks tea here?</h2><div class="list people"><p class="small soft">${people.length ? "The app asks who is having each tea." : "Add names or letters and the app asks who is having each tea."}</p>${people.length ? `<div class="row">${people.map(p => `<span class="person">${esc(p)} <button class="link small" data-unperson="${esc(p)}" aria-label="Remove ${esc(p)}">Remove</button></span>`).join("")}</div>` : ""}
  ${people.length < 6 ? '<form class="row" data-form="person"><input name="person" maxlength="20" required placeholder="Name" aria-label="Name"><button class="btn">Add</button></form>' : ""}</div>`; };
function calendar(month, days, first) {
  const now = Date.now(), d = new Date(month), blanks = (d.getDay() + 6) % 7, length = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), cells = [];
  for (let i = 1; i <= length; i++) {
    const day = +new Date(d.getFullYear(), d.getMonth(), i), n = (days.get(day) || []).length, today = day === startOfDay(now) ? " today" : "";
    cells.push(n ? `<button class="day${today}" data-day="${day}" aria-pressed="${ui.day === day}" aria-label="${esc(dayName(day))}, ${cups(n)}">${i}<b>${cups(n)}</b></button>` : `<span class="day${today}">${i}</span>`);
  }
  return `<div class="cal"><div class="calhead"><button class="btn small" data-month="-1" aria-label="Month before"${month <= monthStart(first) ? " disabled" : ""}>‹</button><h2 aria-live="polite">${d.toLocaleDateString("en-GB", { month:"long", year:"numeric" })}</h2><button class="btn small" data-month="1" aria-label="Month after"${month >= monthStart(now) ? " disabled" : ""}>›</button></div>
    <div class="days">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(x => `<span class="small soft">${x}</span>`).join("")}${"<span></span>".repeat(blanks)}${cells.join("")}</div></div>`;
}
const forgotForm = () => `<form class="forgot block" data-form="cup"><label>Which tea<select name="tea" required><option value="">Choose a tea</option>${shown().sort((a, b) => (a.brand + a.name).localeCompare(b.brand + b.name)).map(t => `<option value="${t.id}">${esc(t.brand)} ${esc(t.name)}</option>`).join("")}</select></label>
  ${settings().people.length ? `<label>Who had it${whoSelect("", 'name="who" required')}</label>` : ""}<label>Day and time<input type="datetime-local" name="at" required value="${localInput(Date.now())}" max="${localInput(Date.now())}"></label>
  <label class="check"><input type="checkbox" name="bag" checked> Take one bag off my count</label><div class="row"><button class="btn main">Add to history</button><button type="button" class="btn" data-forgot>Cancel</button></div></form>`;
function teaLog() {
  const every = drunk(), people = [...new Set([...settings().people, ...every.map(x => x.who)].filter(Boolean))]; if (!people.includes(ui.who)) ui.who = "";
  const all = every.filter(x => !ui.who || x.who === ui.who), first = all.length ? all[all.length - 1].at : Date.now(), between = (a, b) => all.filter(x => x.at >= a && x.at < b).length;
  const tally = {}, parts = [0, 0, 0, 0], days = new Map();
  for (const x of all) {
    const d = startOfDay(x.at); if (!days.has(d)) days.set(d, []); days.get(d).push(x);
    parts[partOf(x.at)]++; x.teas.forEach(id => { if (BY[id]) tally[id] = (tally[id] || 0) + 1; });
  }
  if (ui.day && !days.has(ui.day)) ui.day = null; // its last cup was removed
  const month = ui.month || monthStart(Date.now()), end = monthStart(month, 1), top = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 5), most = Math.max(...parts, 1);
  const list = [...days].filter(([d]) => ui.day ? d === ui.day : d >= month && d < end);
  main.innerHTML = `<div class="head"><div><h1>Tea history</h1><p class="soft">Every cup is written down with its day and time when you press “I’m having this”.</p></div>${ui.forgot ? "" : '<button class="btn" data-forgot>Add a cup I forgot</button>'}</div>${ui.forgot ? forgotForm() : ""}${people.length ? `<div class="row" role="group" aria-label="Whose cups">${["", ...people].map(p => `<button class="btn small who" data-whose="${esc(p)}" aria-pressed="${ui.who === p}">${esc(p) || "Everyone"}</button>`).join("")}</div>` : ""}` + (all.length ? `<div class="facts"><div><b>${cups(between(weekStart(), Infinity))}</b><span>this week</span></div><div><b>${cups(between(weekStart(1), weekStart()))}</b><span>last week</span></div><div><b>${cups(all.length)}</b><span>since ${shortDate(first)}</span></div></div>
  <div class="columns"><section>${calendar(month, days, first)}${ui.day ? '<p class="block-title"><button class="btn small" data-day="">Show the whole month</button></p>' : ""}
  ${list.map(([d, xs]) => `<h2>${dayName(d)} <span class="small soft">${cups(xs.length)}</span></h2><div class="list">${xs.map(x => `<div class="entry"><time class="soft" datetime="${localInput(x.at)}">${clock(x.at)}</time><div>${x.mix ? `<b>${esc(x.mix)}</b><br>` : ""}${x.teas.map(id => BY[id] ? `<button class="link" data-open="${id}">${esc(BY[id].brand)} ${esc(BY[id].name)}</button>` : "A tea you deleted").join(" + ")}</div><div class="row">${people.length ? whoSelect(x.who, `data-whohad="${x.id}" aria-label="Who had it"`) : ""}<button class="btn small" data-deldiary="${x.id}" aria-label="Remove this cup">Remove</button></div></div>`).join("")}</div>`).join("") || '<p class="soft">No tea written down this month yet.</p>'}</section>
  <section><h2>Time of day</h2><div class="list">${PARTS.map(([name, hours], i) => `<div class="entry two"><div>${name} <span class="small soft">${hours}</span><div class="bar"><i style="width:${parts[i] / most * 100}%"></i></div></div><span>${cups(parts[i])}</span></div>`).join("")}</div>
  <h2>What you drink most</h2><div class="list">${top.map(([id, n]) => `<div class="entry two"><button class="link" data-open="${id}">${esc(BY[id].brand)} ${esc(BY[id].name)}</button><span>${cups(n)}</span></div>`).join("")}</div>${peopleForm()}</section></div>` : `<p class="empty">${ui.who ? `No cups for ${esc(ui.who)} yet.` : "Nothing here yet. Press “I’m having this” on any tea or mix and it’s written down here."}</p><section class="narrow">${peopleForm()}</section>`);
}
const teaHistory = id => {
  const xs = drunk().filter(x => x.teas.includes(id)); if (!xs.length) return "";
  return `<div><h3>When I had it</h3><p class="small soft">${cups(xs.length)} so far.${xs.length > 5 ? " The last five:" : ""}</p>${xs.slice(0, 5).map(x => `<p>${dayName(startOfDay(x.at))}, ${clock(x.at)}${x.who ? `, <b>${esc(x.who)}</b>` : ""}${x.mix ? ` <span class="soft">(${esc(x.mix)})</span>` : ""}</p>`).join("")}</div>`;
};

// ---------- Shopping list ----------
function shopItems() {
  const rec = id => { const r = store.shop[id]; return r && !r.gone ? r : null; };
  const auto = TEAS.filter(t => !my(t.id).hidden && liked(t) && isLow(t) && !rec(t.id)).map(t => ({ id:t.id, tea:t, auto:true }));
  return [...auto, ...live("shop").filter(([id, r]) => !r.off && (BY[id] || r.text)).map(([id, r]) => ({ id, tea:BY[id], text:r.text }))];
}
const shopText = () => "Tea shopping list\n" + shopItems().map(x => "- " + (x.tea ? x.tea.brand + " " + x.tea.name : x.text)).join("\n");
function shop() {
  const items = shopItems();
  main.innerHTML = `<div class="head"><div><h1>Shopping list</h1><p class="soft">Favorites and teas you rated 4 or 5 are added when 3 bags or fewer are left.</p></div>${items.length ? `<div class="row"><button class="btn" data-copy>Copy the list</button>${pc ? '<button class="btn" data-listqr>Show as QR code</button>' : ""}</div>` : ""}</div>
  <form class="row block" data-form="shop"><input name="text" maxlength="80" required placeholder="Something else to buy" aria-label="Something else to buy"><button class="btn">Add</button></form><div id="listqr"></div>
  ${items.length ? `<div class="list">${items.map(x => `<div class="item shop">${x.tea ? pic(x.tea) : "<span></span>"}<div>${x.tea ? `<span class="small soft">${esc(x.tea.brand)}</span><h3>${esc(x.tea.name)}</h3><span class="small soft">${leftText(x.tea)}${x.auto ? ", added automatically" : ""}</span>` : `<h3>${esc(x.text)}</h3>`}</div><div class="row"><button class="btn" data-bought="${x.id}">${x.tea && x.tea.pack ? "Bought a box" : "Bought"}</button><button class="btn" data-offlist="${x.id}">Remove</button></div></div>`).join("")}</div>` : `<p class="empty">Nothing to buy. Open any tea and press “Add to shopping list”.</p>`}`;
}

// ---------- Count ----------
const stepper = (t, field, label) => `<div class="step"><span class="lab">${label}</span><button type="button" data-step="-1" data-id="${t.id}" data-field="${field}" aria-label="One less, ${esc(t.name)}">−</button><input type="number" min="0" max="999" inputmode="numeric" data-id="${t.id}" data-field="${field}" aria-label="${field === "boxes" ? "Full boxes" : "Single bags"}, ${esc(t.brand)} ${esc(t.name)}" value="${my(t.id).counted ? my(t.id)[field] : ""}" placeholder="–"><button type="button" data-step="1" data-id="${t.id}" data-field="${field}" aria-label="One more, ${esc(t.name)}">+</button></div>`;
const steppers = t => (t.pack ? stepper(t, "boxes", `Full boxes<br>(${t.pack} bags)`) : "<span></span>") + stepper(t, "loose", "Single bags");
const countHead = () => { const a = shown(), c = a.filter(t => my(t.id).counted); return `${c.length} of ${a.length} counted, ${bags(c.reduce((n, t) => n + total(t), 0))} in total`; };
function count() {
  const where = pc ? "Everything is saved on this computer and stays there when the app updates." : onPhone ? "This is saved on your PC." : "Everything is saved in this browser on this computer.";
  main.innerHTML = `<div class="head"><div><h1>Count my teas</h1><p class="soft">For an open box, count what’s left as single bags. Type 0 if you ran out.</p><p id="sum"><b>${countHead()}</b></p></div>
    <div class="row"><button class="btn" data-export>Download backup</button><button class="btn" data-import>Load backup</button><input type="file" id="file" accept=".json,application/json" hidden></div></div>
  <div class="list">${shown().map(t => `<div class="item">${pic(t)}<div><span class="small soft">${esc(t.brand)}</span><h3>${esc(t.name)}</h3></div>${steppers(t)}<span class="total small left" data-total="${t.id}">${leftText(t)}</span></div>`).join("")}</div>
  <p class="small soft gap">${where} Download a backup now and then.</p>${pc ? `<p class="small soft row gap"><span id="version">${versionText()}</span><button class="btn" data-check>Check for updates</button></p>` : ""}
  <p class="small soft gap">Bird recordings: “Réveil des oiseaux” by Joseph Sardin (CC0), and “Common Blackbird XC553259” by Marie-Lan Taÿ Pamart, shortened (CC BY-SA 4.0, creativecommons.org/licenses/by-sa/4.0). Both from Wikimedia Commons.</p>`;
}
function setCount(id, field, value) {
  const change = { counted:true, [field]:Math.min(999, Math.max(0, Math.floor(Number(value)) || 0)) }, s = { ...my(id), ...change };
  update(id, change);
  if (s.boxes * (BY[id].pack || 0) + s.loose > 3 && store.shop[id] && store.shop[id].off) drop("shop", id); // restocked, so it may be listed again next time
  document.querySelectorAll(`input[data-field][data-id="${id}"]`).forEach(i => { if (i !== document.activeElement || i.dataset.field !== field) i.value = my(id)[i.dataset.field]; });
  document.querySelectorAll(`[data-total="${id}"]`).forEach(e => { e.textContent = leftText(BY[id]); });
  if ($("#sum")) $("#sum").innerHTML = `<b>${countHead()}</b>`;
}

// ---------- Phone ----------
function phoneView() {
  const p = ui.phone;
  main.innerHTML = `<h1>Use it on your phone</h1><div class="prose"><p>Your phone can show and change everything here while it’s on the same Wi-Fi and Tea Tracker is open on this PC. Nothing goes through the internet.</p>
  ${!p ? "<p>Loading…</p>" : !p.on ? `${p.error ? `<div class="warn">${esc(p.error)}</div>` : ""}<p>Windows may ask for permission the first time. Allow it on <b>private networks</b>.</p><p><button class="btn main" data-phone="on">Turn on</button></p>`
  : (p.links.length ? `<ol><li>Connect the phone to your home Wi-Fi.</li><li>Scan this code with its camera and open the link.</li><li>In the browser menu, choose “Add to Home screen” to keep it as an icon.</li></ol>
    <div class="qrs">${p.links.map((l, i) => `<figure><img src="${l.qr}" alt="QR code for the phone" width="260" height="260">${p.links.length > 1 ? `<figcaption class="small">${i ? "If the first doesn’t work, try this one" : "Try this one first"}</figcaption>` : ""}</figure>`).join("")}</div>` : `<div class="warn">This PC isn’t connected to a home network right now. Connect it, then come back to this page.</div>`) +
    `<p class="small soft">Only show the code to people you trust: anyone on your Wi-Fi who has it can change your teas. If the phone stops connecting, scan the code again, as the PC’s address can change. In a shop, use “Copy the list” or its QR code from the Shopping list.</p>
    <p class="row"><button class="btn" data-phone="off">Turn off</button><button class="btn" data-phone="new-key">Make a new code</button></p>`}</div>`;
}
async function phoneDo(what) { ui.phone = await pc.phone(what); if (ui.tab === "phone") phoneView(); }

// ---------- one tea ----------
function openTea(id) {
  const t = BY[id]; if (!t) return sheet.open && sheet.close();
  const s = my(id), c = cautions(t), b = brew(t), mixes = MIXES.filter(m => m.teas.includes(id) && mixOk(m)), onList = shopItems().some(x => x.id === id);
  const scroll = sheet.open && sheet.dataset.id === id ? sheet.scrollTop : 0;
  sheet.dataset.id = id; sheet.dataset.mode = "tea";
  const src = { web:"Details found online. Recipes vary by country, so the pack has the final word.", label:"Read from the pack in your photo.", check:"Not fully confirmed.", own:"Added by you." }[t.source];
  paint(`<button class="x" data-close aria-label="Close">×</button><div class="detail"><div class="side">${pic(t)}<div class="row"><button class="btn small" data-photo>${s.photo ? "Change picture" : "Use my own picture"}</button>${s.photo ? '<button class="btn small" data-nophoto>Remove it</button>' : ""}</div></div><div class="body">
    <div><p class="soft">${esc(t.brand)}, ${t.type === "Coffee" ? "coffee" : esc(t.type.toLowerCase()) + (/brew/i.test(t.type) ? "" : " tea")}</p><h2 id="sheet-title">${esc(t.name)}</h2></div>${t.about ? `<p>${esc(t.about)}</p>` : ""}
    <div class="row">${cup(t)}<span class="small soft">Good for: ${Object.entries(t.moods).sort((a, b) => b[1] - a[1]).map(([k]) => MOODS[k][0].toLowerCase()).join(", ") || "any time"}</span></div>
    <div><h3>How many I have</h3><div class="row wide-gap">${steppers(t)}</div><p class="left" data-total="${id}">${leftText(t)}</p></div>
    <div><h3><label for="best">Best before</label></h3><div class="row"><input type="date" id="best" value="${bestOf(t)}" min="2000-01-01" max="2099-12-31"><span class="small soon">${bestText(t)}</span></div><p class="small soft">With more than one pack, use the earliest date. Dry tea is usually fine after it, just weaker, unless it smells musty or got damp.</p></div>
    <div class="row"><button class="btn main" data-drink="${id}">I’m having one</button><button class="btn" data-fav aria-pressed="${s.fav}">${s.fav ? "♥ Favorite" : "♡ Add to favorites"}</button><button class="btn" data-tolist ${onList ? "disabled" : ""}>${onList ? "On the shopping list" : "Add to shopping list"}</button><button class="btn" data-out>I ran out</button></div>
    <div><h3>Ingredients</h3><p>${t.ingredients.map(esc).join(", ") || "Not filled in"}</p><p class="small soft">${src}${t.note ? " " + esc(t.note) : ""}${t.url ? ` <a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">See the source</a>` : ""}</p></div>
    <div><h3>How to brew</h3><p>${esc(b.text)}</p>${b.general ? '<p class="small soft">General guide for this type of tea.</p>' : ""}</div>
    ${c.length ? `<div class="warn"><h3>Good to know</h3><ul>${c.map(x => `<li>${esc(x.text)}</li>`).join("")}</ul></div>` : ""}
    ${mixes.length ? `<div><h3>Mixes well with</h3>${mixes.map(m => { const o = BY[m.teas.find(x => x !== id)]; return `<p>${esc(o.brand)} ${esc(o.name)} <span class="soft">(${esc(m.name)})</span></p>`; }).join("")}</div>` : ""}
    <div><h3>My rating</h3>${stars(s.rating, `data-key="${id}"`)}</div>
    ${teaHistory(id)}
    <div><h3><label for="notes">My notes</label></h3><textarea id="notes" maxlength="2000" placeholder="Better with honey, bought in Spain…">${esc(s.notes)}</textarea></div>
    <div class="row">${t.custom ? '<button class="btn" data-edit>Edit this tea</button><button class="btn" data-deltea>Delete</button>' : ""}<button class="btn" data-hide>${s.hidden ? "Show it again" : "Hide: won’t buy again"}</button></div>
    <p class="small soft">Uses described here are mostly traditional, not proven medicine, and the cautions are not a complete list. If you are pregnant, have a condition or take medicine, ask a pharmacist.</p></div></div><input type="file" id="photo" accept="image/*" hidden>`, scroll);
}
function paint(html, scroll = 0) {
  document.body.append($("#float")); // keep the timer and messages when the dialog is redrawn
  sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); floatHere(); sheet.scrollTop = scroll;
}

// ---------- add or edit your own tea ----------
let formPhoto = "";
function teaForm(id) {
  const t = id ? BY[id] : null, checks = (name, pairs, on) => `<div class="checks">${pairs.map(([v, l]) => `<label><input type="checkbox" name="${name}" value="${v}" ${on(v) ? "checked" : ""}>${l}</label>`).join("")}</div>`;
  formPhoto = ""; sheet.dataset.id = id || ""; sheet.dataset.mode = "form";
  paint(`<button class="x" data-close aria-label="Close">×</button><form class="teaform" data-form="tea"><h2 id="sheet-title">${t ? "Edit this tea" : "Add a tea"}</h2>
    <div class="two"><label>Name<input name="name" required maxlength="80" value="${t ? esc(t.name) : ""}"></label><label>Brand<input name="brand" maxlength="40" list="brands" value="${t ? esc(t.brand) : ""}"></label><datalist id="brands">${[...new Set(TEAS.map(x => x.brand))].map(b => `<option value="${esc(b)}">`).join("")}</datalist>
    <label>Type<select name="type">${optionList(TYPES.map(x => [x, x]), t ? t.type : "Herbal")}</select></label><label>Caffeine<select name="caffeine">${optionList(Object.entries(CAFFEINE).map(([k, v]) => [k, v[0]]), t ? t.caffeine : "none")}</select></label></div>
    ${t ? "" : '<div class="row"><button type="button" class="btn" data-photo>Add a picture</button><span id="preview" class="small soft">Optional</span></div>'}
    <label>Ingredients, separated by commas<textarea name="ingredients" maxlength="2000" placeholder="Peppermint, liquorice root, ginger">${t ? esc(t.ingredients.join(", ")) : ""}</textarea></label><p class="small soft">These also decide which warnings you see, so copy them from the pack if you can.</p>
    <fieldset><legend>Good for</legend>${checks("moods", Object.entries(MOODS).map(([k, v]) => [k, v[0]]), v => t && t.moods[v])}<p class="small soft">Night time is only kept for teas with no caffeine.</p></fieldset>
    <fieldset><legend>Tastes</legend>${checks("flavours", FLAVOURS.map(f => [f, f[0].toUpperCase() + f.slice(1)]), v => t && t.flavours.includes(v))}<p class="small soft">Used to invent mixes.</p></fieldset>
    <div class="two"><label>Bags in a full box<input name="pack" type="number" min="1" max="200" value="${t && t.pack || ""}"></label><label>Brewing minutes<input name="minutes" type="number" min="1" max="30" value="${t && t.minutes || ""}"></label>
    ${t ? "" : '<label>Full boxes I have<input name="boxes" type="number" min="0" max="99"></label><label>Single bags I have<input name="loose" type="number" min="0" max="999"></label><label>Best before<input name="best" type="date" max="2099-12-31"></label>'}</div>
    <div class="row"><button class="btn main">${t ? "Save changes" : "Add tea"}</button><button type="button" class="btn" data-close>Cancel</button></div></form><input type="file" id="photo" accept="image/*" hidden>`);
}
function saveForm(f) {
  const d = new FormData(f), id = sheet.dataset.id || newId("my"), old = store.custom[id], isNew = !sheet.dataset.id, caffeine = d.get("caffeine");
  const moods = Object.fromEntries(d.getAll("moods").filter(m => m !== "night" || caffeine === "none").map(m => [m, old && old.moods && old.moods[m] || 2]));
  const rec = { name:d.get("name"), brand:d.get("brand"), type:d.get("type"), caffeine, moods, flavours:d.getAll("flavours"), ingredients:d.get("ingredients").split(/[,;\n]+/), pack:d.get("pack"), minutes:d.get("minutes"), about:old && old.about || "" };
  const patch = { custom:{ [id]:stamp("custom", id, rec) } };
  if (isNew) {
    let boxes = +d.get("boxes") || 0, loose = +d.get("loose") || 0; const counted = d.get("boxes") !== "" || d.get("loose") !== "";
    if (boxes && !+d.get("pack")) return toast("How many bags are in a full box? Fill that in to count boxes.");
    patch.teas = { [id]:stamp("teas", id, { ...BLANK, counted, boxes, loose, best:d.get("best") || null, photo:formPhoto }) };
  }
  const ready = TeaStore.clean(patch); if (!ready.custom[id]) return toast("Give the tea a name first.");
  commit(ready); refresh(); openTea(id); toast(isNew ? "Added to your teas." : "Saved.");
}
async function shrink(file) { // small JPEG on white, so the data file stays light
  const img = await createImageBitmap(file, { imageOrientation:"from-image" }), k = Math.min(1, 640 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  for (const q of [.82, .65, .45]) { const url = c.toDataURL("image/jpeg", q); if (url.length < 200000 || q === .45) return url; }
}

// ---------- drawing ----------
const VIEWS = { shelf, pick, mix, diary:teaLog, shop, count, ...(pc ? { phone:phoneView } : {}) };
function render() {
  document.querySelectorAll("nav button").forEach(b => b.dataset.tab === ui.tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  const nav = document.querySelector("nav"), on = nav.querySelector("[aria-current]"); // on a phone the tabs scroll sideways
  nav.scrollLeft += on.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - on.offsetWidth) / 2;
  const n = shopItems().length; $("#shopcount").textContent = n ? ` (${n})` : "";
  VIEWS[ui.tab]();
}
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && document.activeElement.type !== "checkbox";
function refresh(fromOutside) { // changes from the other device wait while you are typing here
  if (fromOutside && typing()) return void document.activeElement.addEventListener("blur", () => setTimeout(() => refresh(true), 200), { once:true });
  render(); if (sheet.open && sheet.dataset.mode === "tea") openTea(sheet.dataset.id);
}
function go(tab) { ui.tab = tab; setHash(); render(); scrollTo(0, 0); if (tab === "phone") phoneDo("info"); }

function replaceAll(target) { // load a backup: everything in it becomes the newest
  const patch = TeaStore.empty();
  for (const k of TeaStore.KINDS) for (const id of new Set([...Object.keys(store[k]), ...Object.keys(target[k])])) patch[k][id] = stamp(k, id, target[k][id] || { gone:true });
  commit(patch); refresh();
}

// ---------- clicks and typing ----------
const focusOn = (root, sel) => { const e = root.querySelector(sel); if (e) e.focus({ preventScroll:true }); };
document.addEventListener("click", async e => {
  if (e.target === sheet && sheet.dataset.mode === "tea") return sheet.close();
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset, id = sheet.dataset.id;
  if (d.tab) go(d.tab);
  else if (d.open) openTea(d.open);
  else if ("check" in d) pc.checkUpdates();
  else if ("install" in d) pc.installUpdate();
  else if ("close" in d) sheet.close();
  else if (d.drink) prepare(d.drink.split(","), d.name);
  else if (d.min) { timer.min = Math.min(30, Math.max(1, timer.min + Number(d.min))); $("#mins").textContent = timer.min + " min"; }
  else if (d.who) { timer.who = timer.who.includes(d.who) ? timer.who.filter(p => p !== d.who) : [...timer.who, d.who]; b.setAttribute("aria-pressed", timer.who.includes(d.who)); $("[data-brew]").disabled = !timer.who.length; }
  else if ("brew" in d) { const x = timer, min = settings().noTimer ? 0 : x.min; if (!min) stopTimer(); drink(x.ids, x.mixName, min, x.who); }
  else if ("whose" in d) { ui.who = d.whose; ui.month = 0; ui.day = null; render(); focusOn(main, `[data-whose="${CSS.escape(d.whose)}"]`); }
  else if (d.unperson) { const undo = remember([["settings", "main"]]); put("settings", "main", { ...settings(), people:settings().people.filter(p => p !== d.unperson) }); render(); toast("Removed. Cups already in the history keep the name.", undo); }
  else if ("more" in d) { timer.end = Math.max(timer.end, Date.now()) + 60000; timer.rings = 0; hush(); tick(); }
  else if ("stop" in d) stopTimer();
  else if ("listen" in d) { if (singing === d.listen) hush(); else { wakeSound(); playSound(d.listen); } }
  else if ("another" in d) { choose(ui.pick); render(); focusOn(main, "[data-another]"); }
  else if ("anyway" in d) { caffeineAnyway = true; render(); }
  else if ("mood" in d) { if (ui.tab === "pick") { ui.pickMood = d.mood; ui.pick = null; } else { ui.mixMood = d.mood; ui.invented = null; } render(); focusOn(main, `[data-mood="${d.mood}"]`); }
  else if ("invent" in d) {
    const all = possible(ui.mixMood), old = ui.invented && ui.invented.teas.join(), list = all.length > 1 ? all.filter(m => m.teas.join() !== old) : all;
    if (list.length) { ui.invented = weighted(list, m => m.score); render(); focusOn(main, "[data-invent]"); } else toast("Nothing left to combine for this. Try another mood.");
  }
  else if (d.step) setCount(d.id, d.field, my(d.id)[d.field] + Number(d.step));
  else if ("out" in d) { const undo = remember([["teas", id]]); update(id, { counted:true, boxes:0, loose:0 }); refresh(); toast("Marked as run out.", undo); }
  else if ("fav" in d) { update(id, { fav:!my(id).fav }); openTea(id); focusOn(sheet, "[data-fav]"); }
  else if (d.rate) {
    const n = Number(d.rate), rec = d.mix ? store.mixes[d.mix] : my(id), rating = rec.rating === n ? 0 : n;
    if (d.mix) { put("mixes", d.mix, { ...rec, rating }); render(); } else { update(id, { rating }); openTea(id); }
    focusOn(d.mix ? main : sheet, `[data-key="${d.key}"][data-rate="${n}"]`);
  }
  else if ("tolist" in d) { put("shop", id, { text:"", off:false }); refresh(); toast("Added to the shopping list."); }
  else if (d.offlist) { const undo = remember([["shop", d.offlist]]); if (BY[d.offlist]) put("shop", d.offlist, { text:"", off:true }); else drop("shop", d.offlist); render(); toast("Removed from the list.", undo); }
  else if (d.bought) {
    const x = d.bought, t = BY[x], undo = remember([["shop", x], ["teas", x]].slice(0, t ? 2 : 1));
    if (t) { drop("shop", x); if (t.pack && my(x).counted) update(x, { boxes:my(x).boxes + 1 }); refresh(); openTea(x); toast(t.pack && my(x).counted ? "Added a full box. Check the best-before date too." : "Fill in how many you have now.", undo); }
    else { drop("shop", x); render(); toast("Done.", undo); }
  }
  else if ("copy" in d) copyText(shopText());
  else if ("listqr" in d) { const el = $("#listqr"); if (el.innerHTML) el.innerHTML = ""; else { try { el.innerHTML = `<figure class="qr"><img src="${await pc.qr(shopText())}" width="300" height="300" alt="QR code with the shopping list"><figcaption class="small">Scan it with your phone’s camera to get the list as text.</figcaption></figure>`; } catch { toast("The list is too long for a QR code. Copy it instead."); } } }
  else if (d.delmix) { const undo = remember([["mixes", d.delmix]]); drop("mixes", d.delmix); render(); toast("Mix deleted.", undo); }
  else if (d.deldiary) { const undo = remember([["diary", d.deldiary]]); drop("diary", d.deldiary); render(); toast("Removed from the history. Your count didn’t change.", undo); }
  else if (d.month) { ui.month = monthStart(ui.month || Date.now(), Number(d.month)); ui.day = null; render(); focusOn(main, `[data-month="${d.month}"]`); }
  else if ("day" in d) { const day = Number(d.day); ui.day = day && ui.day !== day ? day : null; render(); if (day) focusOn(main, `[data-day="${day}"]`); }
  else if ("forgot" in d) { ui.forgot = !ui.forgot; render(); focusOn(main, ui.forgot ? '[name="tea"]' : "[data-forgot]"); }
  else if ("new" in d) teaForm();
  else if ("edit" in d) teaForm(id);
  else if ("hide" in d) { const undo = remember([["teas", id]]), hidden = !my(id).hidden; update(id, { hidden }); refresh(); toast(hidden ? "Hidden. Find it under “Hidden” in My teas." : "Back on the shelf.", undo); }
  else if ("deltea" in d) { const undo = remember([["custom", id], ["teas", id], ["shop", id]]); sheet.close(); commit({ custom:{ [id]:stamp("custom", id, { gone:true }) }, teas:{ [id]:stamp("teas", id, { gone:true }) }, shop:{ [id]:stamp("shop", id, { gone:true }) } }); render(); toast("Tea deleted.", undo); }
  else if ("photo" in d) $("#photo").click();
  else if ("nophoto" in d) { const undo = remember([["teas", id]]); update(id, { photo:"" }); refresh(); toast("Picture removed.", undo); }
  else if (d.phone) phoneDo(d.phone);
  else if ("export" in d) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(store)], { type:"application/json" }));
    a.download = "tea-tracker-backup-" + new Date().toLocaleDateString("sv") + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  else if ("import" in d) $("#file").click();
});
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const a = document.createElement("textarea"); a.value = text; document.body.append(a); a.select(); const ok = document.execCommand("copy"); a.remove(); if (!ok) return toast("Could not copy the list."); }
  toast("List copied. Paste it in WhatsApp or your notes.");
}
document.addEventListener("submit", e => {
  e.preventDefault(); const f = e.target;
  if (f.dataset.form === "tea") saveForm(f);
  else if (f.dataset.form === "cup") { const at = +new Date(f.elements.at.value); if (!BY[f.elements.tea.value] || !(at > 0)) return; if (at > Date.now()) return toast("That time hasn’t come yet."); addForgotten(f.elements.tea.value, at, f.elements.bag.checked, f.elements.who ? f.elements.who.value : ""); }
  else if (f.dataset.form === "person") { const name = f.elements.person.value.trim(); if (name) { put("settings", "main", { ...settings(), people:[...new Set([...settings().people, name])] }); render(); focusOn(main, '[name="person"]'); } }
  else if (f.dataset.form === "shop") { const text = f.elements.text.value.trim(); if (text) { put("shop", newId("s"), { text, off:false }); render(); focusOn(main, '[name="text"]'); } }
  else if (f.dataset.form === "mix") { const m = ui.invented, name = f.elements.name.value.trim(); if (name) { put("mixes", newId("mix"), { name, teas:m.teas, mood:m.mood, why:m.why, rating:0 }); ui.invented = null; render(); toast("Saved in My mixes."); } }
});
document.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "q") { ui.q = t.value; results(); }
  else if (t.id === "notes") update(sheet.dataset.id, { notes:t.value });
  else if (t.matches("input[data-field]") && t.value !== "") setCount(t.dataset.id, t.dataset.field, t.value);
});
document.addEventListener("change", async e => {
  const t = e.target;
  if (t.dataset.f) { ui[t.dataset.f] = t.value; results(); }
  else if (t.dataset.avoid) { const a = settings().avoid.filter(k => k !== t.dataset.avoid); put("settings", "main", { ...settings(), avoid:t.checked ? [...a, t.dataset.avoid] : a }); render(); focusOn(main, `[data-avoid="${t.dataset.avoid}"]`); }
  else if ("usetimer" in t.dataset) { put("settings", "main", { ...settings(), noTimer:!t.checked }); $("#setmins").hidden = !t.checked; $("[data-brew]").textContent = t.checked ? "Start brewing" : "I’m having this"; }
  else if (t.dataset.whohad) { const x = t.dataset.whohad; put("diary", x, { ...store.diary[x], who:t.value }); render(); focusOn(main, `[data-whohad="${x}"]`); }
  else if ("until" in t.dataset) { caffeineAnyway = false; put("settings", "main", { ...settings(), caffeineUntil:Number(t.value) }); render(); focusOn(main, "[data-until]"); }
  else if (t.id === "best") { if (t.value === "" || t.validity.valid) { update(sheet.dataset.id, { best:t.value }); const s = sheet.querySelector(".soon"); if (s) s.textContent = bestText(BY[sheet.dataset.id]); } }
  else if (t.matches("input[data-field]")) t.value = my(t.dataset.id).counted ? my(t.dataset.id)[t.dataset.field] : "";
  else if (t.id === "photo" && t.files[0]) {
    const id = sheet.dataset.id, form = sheet.dataset.mode === "form";
    try { const url = await shrink(t.files[0]); if (form) { formPhoto = url; $("#preview").innerHTML = `<img src="${url}" alt="Your picture" height="80">`; } else { update(id, { photo:url }); refresh(); } }
    catch { toast("That picture couldn’t be opened. Try a JPG or PNG."); }
    t.value = "";
  }
  else if (t.id === "file" && t.files[0]) {
    try {
      const data = JSON.parse(await t.files[0].text()); if (!data || typeof data.teas !== "object" || !data.teas) throw 0;
      const before = structuredClone(store); replaceAll(TeaStore.clean(data)); toast("Backup loaded.", () => replaceAll(before));
    } catch { toast("That file isn’t a Tea Tracker backup."); }
    t.value = "";
  }
});
sheet.addEventListener("close", () => { floatHere(); render(); focusOn(main, `[data-open="${sheet.dataset.id}"]`); });

// ---------- updates (installed app only) ----------
let info = { version:"", update:{ state:"idle" } };
function versionText() {
  const u = info.update, say = { checking:"Checking for updates…", downloading:`Downloading version ${esc(u.version)}…`, ready:`Version ${esc(u.version)} is ready.`, none:"You have the latest version.", error:"Could not check for updates." };
  return `Version ${esc(info.version)}${info.packaged ? "" : " (test run)"}. ${say[u.state] || ""}`;
}
function showUpdate(u) {
  info.update = u; $("#update").hidden = u.state !== "ready";
  if ($("#version")) $("#version").innerHTML = versionText();
}
if (pc) { $("#phonetab").hidden = false; pc.onStore(arrived); pc.onUpdate(showUpdate); pc.info().then(i => { info = i; showUpdate(i.update); }); }
if (onPhone) { phoneSync(); setInterval(() => { if (!document.hidden) phoneSync(); }, 5000); document.addEventListener("visibilitychange", () => { if (!document.hidden) phoneSync(); }); }

const wantedTab = location.hash.slice(1).split("&")[0];
if (Object.hasOwn(VIEWS, wantedTab)) ui.tab = wantedTab;
if (onPhone) setHash();
render(); if (ui.tab === "phone") phoneDo("info");
