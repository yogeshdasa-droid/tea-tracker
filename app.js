"use strict";
const TEAS = window.TEAS, MIXES = window.MIXES, BY = Object.fromEntries(TEAS.map(t => [t.id, t]));
const OFFICIAL = new Set(window.PRODUCT_IMAGES || []);
const $ = s => document.querySelector(s), main = $("#main"), sheet = $("#sheet");
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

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
const AVOID = { caffeine:["Caffeine", t => t.caffeine !== "none"], liquorice:["Liquorice",/liquorice/i], chamomile:["Chamomile",/chamomile/i],
  hibiscus:["Hibiscus",/hibiscus/i], turmeric:["Turmeric",/turmeric/i], ashwagandha:["Ashwagandha",/ashwagandha/i], valerian:["Valerian",/valerian/i] };

// ---------- saved data (a file in the installed app, this browser otherwise) ----------
const pc = window.desktop; // only there in the installed app
const KEY = "tea-tracker-v1";
let store = load();
function clean(d) {
  const out = { teas:{}, avoid:[] }, num = v => Math.min(999, Math.max(0, Math.floor(Number(v)) || 0));
  for (const [id, s] of Object.entries(d && d.teas || {})) if (Object.hasOwn(BY, id) && s && typeof s === "object")
    out.teas[id] = { counted:!!s.counted, boxes:num(s.boxes), loose:num(s.loose), fav:!!s.fav, rating:Math.min(5, num(s.rating)),
      notes:typeof s.notes === "string" ? s.notes.slice(0, 2000) : "", last:Number(s.last) > 0 ? Number(s.last) : 0 };
  if (d && Array.isArray(d.avoid)) out.avoid = d.avoid.filter(k => Object.hasOwn(AVOID, k));
  return out;
}
function load() { try { return clean(JSON.parse(pc ? pc.load() : localStorage.getItem(KEY))); } catch { return clean(null); } }
function save() { try { const text = JSON.stringify(store); if (!pc) localStorage.setItem(KEY, text); else if (!pc.save(text)) throw 0; } catch { toast("That could not be saved. Download a backup from the Count page."); } }
const my = id => store.teas[id] || { counted:false, boxes:0, loose:0, fav:false, rating:0, notes:"", last:0 };
function update(id, change) { store.teas[id] = { ...my(id), ...change }; save(); }
const total = t => my(t.id).boxes * (t.pack || 0) + my(t.id).loose;
const inStock = t => !my(t.id).counted || total(t) > 0;
const bags = n => n + (n === 1 ? " bag" : " bags");
const leftText = t => !my(t.id).counted ? "Not counted" : total(t) ? bags(total(t)) + " left" : "Ran out";
const isLow = t => my(t.id).counted && total(t) <= 3;

function drink(ids) {
  const before = structuredClone(store.teas);
  let uncounted = false;
  for (const id of ids) {
    const s = my(id), t = BY[id], c = { last:Date.now() };
    if (!s.counted) uncounted = true;
    else if (s.loose > 0) c.loose = s.loose - 1;
    else if (s.boxes > 0) { c.boxes = s.boxes - 1; c.loose = t.pack - 1; }
    update(id, c);
  }
  render(); if (sheet.open) openTea(sheet.dataset.id);
  const msg = uncounted ? "Enjoy! Count your teas to keep track of what’s left." : "Enjoy! " + ids.map(id => BY[id].name + ": " + leftText(BY[id]).toLowerCase()).join(". ") + ".";
  toast(msg, () => { store.teas = before; save(); render(); if (sheet.open) openTea(sheet.dataset.id); });
}
let toastTimer;
function toast(msg, undo) {
  const el = $("#toast"); el.textContent = msg;
  if (undo) { const b = document.createElement("button"); b.textContent = "Undo"; b.onclick = () => { el.classList.remove("show"); undo(); }; el.append(b); }
  (sheet.open ? sheet : document.body).append(el);
  el.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 7000);
}

// ---------- small pieces ----------
const pic = t => `<img class="pic ${OFFICIAL.has(t.id) ? "" : "own"}" src="${OFFICIAL.has(t.id) ? "product-images" : "images"}/${t.id}.jpg" alt="" loading="lazy">`;
function cup(t) { // the cup fills up with the amount of caffeine
  const [label, fill] = CAFFEINE[t.caffeine], h = 13 * fill;
  return `<span class="cup small"><svg viewBox="0 0 22 20" aria-hidden="true"><clipPath id="c"><path d="M2 3h14v8a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5z"/></clipPath><rect x="2" y="${16 - h}" width="14" height="${h}" fill="var(--tea)" clip-path="url(#c)"/><path d="M2 3h14v8a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5zM16 5h1.500a3 3 0 0 1 0 6H16" fill="none" stroke="currentColor" stroke-width="1.500"/></svg>${label}</span>`;
}
const brew = t => t.brew ? { text:t.brew } : { general:true, text:{ Green:"About 80 °C, 2–3 min", White:"About 80 °C, 2–4 min", Black:"Freshly boiled water, 3–5 min", Coffee:"Just-boiled water, about 4 min, then squeeze the bag" }[t.type] || "Freshly boiled water, covered, 5–8 min" };
const cautions = t => window.CAUTIONS.filter(c => t.ingredients.some(i => c.match.test(i)));
const card = t => `<button class="card ${inStock(t) ? "" : "out"}" data-open="${t.id}">${pic(t)}<span class="txt"><span class="small soft">${esc(t.brand)}${my(t.id).fav ? ' <span class="fav" title="Favorite">♥</span>' : ""}</span><h3>${esc(t.name)}</h3><span class="foot small"><span class="left ${isLow(t) ? "low" : ""}">${leftText(t)}</span></span>${cup(t)}</span></button>`;
const allowed = t => store.avoid.every(k => { const test = AVOID[k][1]; return typeof test === "function" ? !test(t) : !t.ingredients.some(i => test.test(i)); });
const avoidBox = () => `<fieldset class="avoid small"><legend class="soft">Leave out teas with:</legend>${Object.entries(AVOID).map(([k, v]) => `<label><input type="checkbox" data-avoid="${k}" ${store.avoid.includes(k) ? "checked" : ""}>${v[0]}</label>`).join("")}</fieldset>`;
const moodButtons = (current, all) => `<div class="moods">${all ? `<button style="grid-column:1/-1" data-mood="" aria-pressed="${!current}">All mixes<span>Everything you can make</span></button>` : ""}${Object.entries(MOODS).map(([k, v]) => `<button data-mood="${k}" aria-pressed="${k === current}">${v[0]}<span>${v[1]}</span></button>`).join("")}</div>`;

// ---------- views ----------
const hour = new Date().getHours();
const ui = { tab:"shelf", q:"", type:"", mood:"", brand:"", stock:"", sort:"brand",
  pickMood: hour >= 20 || hour < 5 ? "night" : hour < 11 ? "energy" : hour < 16 ? "focus" : "calm", pick:null, mixMood:"", invented:null };

function shelf() {
  const counted = TEAS.filter(t => my(t.id).counted), opts = (list, cur) => list.map(x => `<option ${x === cur ? "selected" : ""}>${esc(x)}</option>`).join("");
  main.innerHTML = `<div class="head"><div><h1>My teas</h1><p class="soft">${TEAS.filter(inStock).length} kinds on the shelf${counted.length ? `, ${bags(counted.reduce((n, t) => n + total(t), 0))} counted` : ""}</p></div>
    ${counted.length < TEAS.length ? `<button class="btn" data-tab="count">Count ${counted.length ? "the other " + (TEAS.length - counted.length) : "my teas"}</button>` : ""}</div>
  <div class="filters"><input type="search" id="q" placeholder="Search name, brand or ingredient" aria-label="Search" value="${esc(ui.q)}">
    <select data-f="mood" aria-label="Good for"><option value="">Good for anything</option>${Object.entries(MOODS).map(([k, v]) => `<option value="${k}" ${k === ui.mood ? "selected" : ""}>${v[0]}</option>`).join("")}</select>
    <select data-f="type" aria-label="Type"><option value="">All types</option>${opts([...new Set(TEAS.map(t => t.type))].sort(), ui.type)}</select>
    <select data-f="brand" aria-label="Brand"><option value="">All brands</option>${opts([...new Set(TEAS.map(t => t.brand))].sort(), ui.brand)}</select>
    <select data-f="stock" aria-label="Show">${[["","Everything"],["in","In stock"],["low","Running low"],["out","Ran out"],["fav","Favorites"],["free","Caffeine-free"],["check","Not fully confirmed"]].map(([v, l]) => `<option value="${v}" ${v === ui.stock ? "selected" : ""}>${l}</option>`).join("")}</select>
    <select data-f="sort" aria-label="Sort">${[["brand","Sort by brand"],["name","Sort by name"],["caffeine","Most caffeine first"],["least","Fewest bags first"],["rating","Best rated first"]].map(([v, l]) => `<option value="${v}" ${v === ui.sort ? "selected" : ""}>${l}</option>`).join("")}</select></div>
  <div id="results"></div>`;
  results();
}
function results() {
  const words = ui.q.toLowerCase().split(/\s+/).filter(Boolean);
  const stock = { in:inStock, low:t => isLow(t) && total(t) > 0, out:t => !inStock(t), fav:t => my(t.id).fav, free:t => t.caffeine === "none", check:t => t.source === "check" };
  const list = TEAS.filter(t => {
    const text = [t.brand, t.name, t.type, ...t.ingredients].join(" ").toLowerCase();
    return words.every(w => text.includes(w)) && (!ui.type || t.type === ui.type) && (!ui.brand || t.brand === ui.brand) && (!ui.mood || t.moods[ui.mood]) && (!ui.stock || stock[ui.stock](t));
  });
  const left = t => my(t.id).counted ? total(t) : 1e6, sorts = { name:(a, b) => a.name.localeCompare(b.name), caffeine:(a, b) => CAFFEINE[b.caffeine][1] - CAFFEINE[a.caffeine][1], least:(a, b) => left(a) - left(b), rating:(a, b) => my(b.id).rating - my(a.id).rating };
  if (sorts[ui.sort]) list.sort(sorts[ui.sort]); else if (ui.mood) list.sort((a, b) => b.moods[ui.mood] - a.moods[ui.mood]);
  $("#results").innerHTML = list.length ? `<div class="grid">${list.map(card).join("")}</div>` : `<p class="empty">No teas match. Try a shorter search or clear a filter.</p>`;
}

function weighted(list, weight) {
  let r = Math.random() * list.reduce((n, x) => n + weight(x), 0);
  return list.find(x => (r -= weight(x)) <= 0) || list[list.length - 1];
}
const candidates = mood => TEAS.filter(t => t.moods[mood] && inStock(t) && allowed(t));
const weightFor = mood => t => t.moods[mood] ** 3 * (my(t.id).fav ? 1.6 : 1) * (my(t.id).rating ? my(t.id).rating / 3 : 1) * (Date.now() - my(t.id).last < 864e5 ? .3 : 1);
function choose(skip) {
  const all = candidates(ui.pickMood), list = all.length > 1 ? all.filter(t => t.id !== skip) : all;
  ui.pick = list.length ? weighted(list, weightFor(ui.pickMood)).id : null;
}
function pick() {
  const list = candidates(ui.pickMood);
  if (!list.some(t => t.id === ui.pick)) choose();
  const t = BY[ui.pick], strong = t ? cautions(t).filter(c => c.strong) : [];
  const others = list.filter(x => x !== t).sort((a, b) => b.moods[ui.pickMood] - a.moods[ui.pickMood] || (my(b.id).fav - my(a.id).fav)).slice(0, 6);
  main.innerHTML = `<h1>What should I drink?</h1>${moodButtons(ui.pickMood)}${avoidBox()}` + (t ? `
  <section class="hero">${pic(t)}<div class="body"><div><p class="soft">${esc(t.brand)}</p><h2>${esc(t.name)}</h2></div><p>${esc(t.about)}</p>
    <div class="row">${cup(t)}<span class="small left ${isLow(t) ? "low" : ""}">${leftText(t)}</span></div><p class="small"><b>Brew:</b> ${esc(brew(t).text)}</p>
    ${strong.length ? `<div class="warn">${strong.map(c => esc(c.text)).join("<br>")}</div>` : ""}
    <div class="row"><button class="btn main" data-drink="${t.id}">I’m having this</button><button class="btn" data-another>Pick another</button><button class="btn" data-open="${t.id}">Ingredients</button></div></div></section>
  ${others.length ? `<section class="also"><h2>Also good for this</h2><div class="grid">${others.map(card).join("")}</div></section>` : ""}` : `<p class="empty">Nothing in stock fits. Try another mood, or untick something above.</p>`);
}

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
  const list = TEAS.filter(t => !t.solo && inStock(t) && allowed(t)), out = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], m = mood || Object.keys(a.moods).find(k => a.moods[k] >= 2 && b.moods[k]);
    if (!m || !a.moods[m] || !b.moods[m] || a.moods[m] + b.moods[m] < 4) continue;
    if (has(a, /liquorice/i) && has(b, /liquorice/i)) continue;
    const key = pairKey(a, b);
    if (key && !MIXES.some(x => x.teas.includes(a.id) && x.teas.includes(b.id))) out.push({ mood:m, teas:[a.id, b.id], why:PAIRS[key], score:a.moods[m] + b.moods[m] });
  }
  return out;
}
const mixOk = m => m.teas.every(id => inStock(BY[id]) && allowed(BY[id]));
const mixCard = (m, invented) => `<article class="mix ${invented ? "invent" : ""}"><div><h2>${invented ? "Try this one" : esc(m.name)}</h2><p class="small soft">${MOODS[m.mood][0]}${m.teas.some(id => BY[id].caffeine !== "none") ? "" : ", no caffeine"}</p></div>
  <div class="pair">${m.teas.map(id => `<button data-open="${id}">${pic(BY[id])}<span>1 bag<br><b>${esc(BY[id].brand)} ${esc(BY[id].name)}</b></span></button>`).join("")}</div><p>${esc(m.why)}</p>${m.tip ? `<p class="small soft">${esc(m.tip)}</p>` : ""}
  <div class="row"><button class="btn ${invented ? "main" : ""}" data-drink="${m.teas.join(",")}">I’m making this</button>${invented ? '<button class="btn" data-invent>Another idea</button>' : ""}</div></article>`;
function mix() {
  const list = MIXES.filter(m => (!ui.mixMood || m.mood === ui.mixMood) && mixOk(m));
  if (ui.invented && !(mixOk(ui.invented) && (!ui.mixMood || ui.invented.mood === ui.mixMood))) ui.invented = null;
  main.innerHTML = `<div class="head"><div><h1>Try a mix</h1><p class="soft">Only uses teas you have. Put both bags in a big mug or small pot, about 400 ml.</p></div>${ui.invented ? "" : '<button class="btn main" data-invent>Invent one for me</button>'}</div>
  ${moodButtons(ui.mixMood, true)}${avoidBox()}${ui.invented ? mixCard(ui.invented, true) : ""}${list.length ? `<div class="mixes">${list.map(m => mixCard(m)).join("")}</div>` : `<p class="empty">No ready-made mixes fit. Try “Invent one for me”, or untick something above.</p>`}`;
}

const stepper = (t, field, label) => `<div class="step"><span class="lab">${label}</span><button data-step="-1" data-id="${t.id}" data-field="${field}" aria-label="One less, ${esc(t.name)}">−</button><input type="number" min="0" max="999" inputmode="numeric" data-id="${t.id}" data-field="${field}" aria-label="${field === "boxes" ? "Full boxes" : "Single bags"}, ${esc(t.brand)} ${esc(t.name)}" value="${my(t.id).counted ? my(t.id)[field] : ""}" placeholder="–"><button data-step="1" data-id="${t.id}" data-field="${field}" aria-label="One more, ${esc(t.name)}">+</button></div>`;
const steppers = t => (t.pack ? stepper(t, "boxes", `Full boxes<br>(${t.pack} bags)`) : "<span></span>") + stepper(t, "loose", "Single bags");
const countHead = () => { const c = TEAS.filter(t => my(t.id).counted); return `${c.length} of ${TEAS.length} counted, ${bags(c.reduce((n, t) => n + total(t), 0))} in total`; };
function count() {
  main.innerHTML = `<div class="head"><div><h1>Count my teas</h1><p class="soft">For an open box, count what’s left as single bags. Type 0 if you ran out.</p><p id="sum"><b>${countHead()}</b></p></div>
    <div class="row"><button class="btn" data-export>Download backup</button><button class="btn" data-import>Load backup</button><input type="file" id="file" accept=".json,application/json" hidden></div></div>
  <div class="list">${TEAS.map(t => `<div class="item">${pic(t)}<div><span class="small soft">${esc(t.brand)}</span><h3>${esc(t.name)}</h3></div>${steppers(t)}<span class="total small left" data-total="${t.id}">${leftText(t)}</span></div>`).join("")}</div>
  <p class="small soft" style="margin-top:16px">${pc ? "Counts, notes and ratings are saved on this computer and stay there when the app updates. Download a backup now and then." : "Counts, notes and ratings are saved in this browser on this computer. Download a backup now and then, and before clearing your browser data."}</p>${pc ? `<p class="small soft row" style="margin-top:8px"><span id="version">${versionText()}</span><button class="btn" data-check>Check for updates</button></p>` : ""}`;
}
function setCount(id, field, value) {
  update(id, { counted:true, [field]:Math.min(999, Math.max(0, Math.floor(Number(value)) || 0)) });
  document.querySelectorAll(`input[data-id="${id}"]`).forEach(i => { if (i !== document.activeElement || i.dataset.field !== field || value === "") i.value = my(id)[i.dataset.field]; });
  document.querySelectorAll(`[data-total="${id}"]`).forEach(e => { e.textContent = leftText(BY[id]); });
  if ($("#sum")) $("#sum").innerHTML = `<b>${countHead()}</b>`;
}

function openTea(id) {
  const t = BY[id], s = my(id), c = cautions(t), b = brew(t), mixes = MIXES.filter(m => m.teas.includes(id) && mixOk(m));
  const scroll = sheet.open && sheet.dataset.id === id ? sheet.scrollTop : 0;
  sheet.dataset.id = id;
  const src = { web:"Details found online. Recipes vary by country, so the pack has the final word.", label:"Read from the pack in your photo.", check:"Not fully confirmed." }[t.source];
  sheet.innerHTML = `<button class="x" data-close aria-label="Close">×</button><div class="detail">${pic(t)}<div class="body">
    <div><p class="soft">${esc(t.brand)}, ${t.type === "Coffee" ? "coffee" : esc(t.type.toLowerCase()) + (/brew/i.test(t.type) ? "" : " tea")}</p><h2 id="sheet-title">${esc(t.name)}</h2></div><p>${esc(t.about)}</p>
    <div class="row">${cup(t)}<span class="small soft">Good for: ${Object.entries(t.moods).sort((a, b) => b[1] - a[1]).map(([k]) => MOODS[k][0].toLowerCase()).join(", ")}</span></div>
    <div><h3>How many I have</h3><div class="row" style="gap:10px 24px">${steppers(t)}</div><p class="left" data-total="${id}" style="margin-top:8px">${leftText(t)}</p></div>
    <div class="row"><button class="btn main" data-drink="${id}">I’m having one</button><button class="btn" data-out="${id}">I ran out</button><button class="btn" data-fav="${id}" aria-pressed="${s.fav}">${s.fav ? "♥ Favorite" : "♡ Add to favorites"}</button></div>
    <div><h3>Ingredients</h3><p>${t.ingredients.map(esc).join(", ")}</p><p class="small soft" style="margin-top:6px">${src}${t.note ? " " + esc(t.note) : ""}${t.url ? ` <a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">See the source</a>` : ""}</p></div>
    <div><h3>How to brew</h3><p>${esc(b.text)}</p>${b.general ? '<p class="small soft">General guide for this type of tea.</p>' : ""}</div>
    ${c.length ? `<div class="warn"><h3>Good to know</h3><ul>${c.map(x => `<li>${esc(x.text)}</li>`).join("")}</ul></div>` : ""}
    ${mixes.length ? `<div><h3>Mixes well with</h3>${mixes.map(m => { const o = BY[m.teas.find(x => x !== id)]; return `<p>${esc(o.brand)} ${esc(o.name)} <span class="soft">(${esc(m.name)})</span></p>`; }).join("")}</div>` : ""}
    <div><h3>My rating</h3><div class="stars">${[1,2,3,4,5].map(n => `<button data-rate="${n}" class="${n <= s.rating ? "on" : ""}" aria-label="${n} out of 5" aria-pressed="${n === s.rating}">★</button>`).join("")}</div></div>
    <div><h3><label for="notes">My notes</label></h3><textarea id="notes" maxlength="2000" placeholder="Better with honey, bought in Spain…">${esc(s.notes)}</textarea></div>
    <p class="small soft">Uses described here are mostly traditional, not proven medicine, and the cautions are not a complete list. If you are pregnant, have a condition or take medicine, ask a pharmacist.</p></div></div>`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = scroll;
}

const VIEWS = { shelf, pick, mix, count };
function render() {
  document.querySelectorAll("nav button").forEach(b => b.dataset.tab === ui.tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  VIEWS[ui.tab]();
}
function go(tab) { ui.tab = tab; history.replaceState(null, "", "#" + tab); render(); scrollTo(0, 0); }

// ---------- clicks and typing ----------
document.addEventListener("click", e => {
  if (e.target === sheet) return sheet.close();
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset, id = sheet.dataset.id;
  if (d.tab) go(d.tab);
  else if (d.open) openTea(d.open);
  else if ("check" in d) pc.checkUpdates();
  else if ("install" in d) pc.installUpdate();
  else if ("close" in d) sheet.close();
  else if (d.drink) drink(d.drink.split(","));
  else if ("another" in d) { choose(ui.pick); render(); }
  else if ("mood" in d) { if (ui.tab === "pick") { ui.pickMood = d.mood; ui.pick = null; } else { ui.mixMood = d.mood; ui.invented = null; } render(); main.querySelector(`[data-mood="${d.mood}"]`).focus(); }
  else if ("invent" in d) {
    const all = possible(ui.mixMood), old = ui.invented && ui.invented.teas.join(), list = all.length > 1 ? all.filter(m => m.teas.join() !== old) : all;
    if (list.length) { ui.invented = weighted(list, m => m.score ** 2); render(); main.querySelector("[data-invent]").focus(); } else toast("Nothing left to combine for this. Try another mood.");
  }
  else if (d.step) setCount(d.id, d.field, my(d.id)[d.field] + Number(d.step));
  else if (d.out) { update(id, { counted:true, boxes:0, loose:0 }); openTea(id); }
  else if (d.fav) { update(id, { fav:!my(id).fav }); openTea(id); sheet.querySelector("[data-fav]").focus(); }
  else if (d.rate) { const n = Number(d.rate); update(id, { rating:my(id).rating === n ? 0 : n }); openTea(id); sheet.querySelector(`[data-rate="${n}"]`).focus(); }
  else if ("export" in d) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(store, null, 1)], { type:"application/json" }));
    a.download = "tea-tracker-backup-" + new Date().toLocaleDateString("sv") + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  else if ("import" in d) $("#file").click();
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
  else if (t.dataset.avoid) { store.avoid = t.checked ? [...store.avoid, t.dataset.avoid] : store.avoid.filter(k => k !== t.dataset.avoid); save(); render(); main.querySelector(`[data-avoid="${t.dataset.avoid}"]`).focus(); }
  else if (t.matches("input[data-field]")) t.value = my(t.dataset.id).counted ? my(t.dataset.id)[t.dataset.field] : "";
  else if (t.id === "file" && t.files[0]) {
    try {
      const data = JSON.parse(await t.files[0].text()); if (!data || typeof data.teas !== "object" || !data.teas) throw 0;
      const before = store; store = clean(data); save(); render(); toast("Backup loaded.", () => { store = before; save(); render(); });
    } catch { toast("That file isn’t a Tea Tracker backup."); }
    t.value = "";
  }
});
sheet.addEventListener("close", () => { document.body.append($("#toast")); render(); const c = main.querySelector(`[data-open="${sheet.dataset.id}"]`); if (c) c.focus({ preventScroll:true }); });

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
if (pc) { pc.onUpdate(showUpdate); pc.info().then(i => { info = i; showUpdate(i.update); }); }

if (Object.hasOwn(VIEWS, location.hash.slice(1))) ui.tab = location.hash.slice(1);
render();
