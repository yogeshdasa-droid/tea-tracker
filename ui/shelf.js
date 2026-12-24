"use strict";
// ---------- Shelf ----------
const shown = () => TEAS.filter(t => !my(t.id).hidden);
const STOCK = { in:["In stock", inStock], low:["Running low", t => isLow(t) && total(t) > 0], soon:["Use soon", useSoon], out:["Ran out", t => my(t.id).counted && !total(t)], free:["No caffeine", t => t.caffeine === "none"], fav:["Favorites", t => my(t.id).fav],
  check:["Not fully confirmed", t => t.source === "check"], hidden:["Hidden", t => my(t.id).hidden] };
const noDate = t => my(t.id).best === null && !t.best; // "" means you said the pack has none
const undated = () => TEAS.filter(t => inStock(t) && noDate(t));
const sumText = () => { if (ui.mode === "dates") { const n = undated().length; return n ? `${n} ${n === 1 ? "tea has" : "teas have"} no date yet` : "Every tea has its date"; } const all = shown(), counted = all.filter(t => my(t.id).counted), left = all.length - counted.length; return `${all.length} teas, ${bags(counted.reduce((n, t) => n + total(t), 0))}${left ? `, ${left} not counted yet` : ""}`; };
const NO_FILTERS = { q:"", type:"", mood:"", brand:"", stock:"", amount:"" };
const AMOUNTS = [["", "Any amount left"], ["3", "Less than 3 bags"], ["5", "Less than 5 bags"], ["10", "Less than 10 bags"], ["more", "10 bags or more"]];
const HOW = { count:"For an open box, count what’s left as single bags. Type 0 if you ran out. Enter goes to the next one, and everything is saved as you go.",
  dates:"Type the date as it is on the pack, like 03/2028 or 15.3.28, and press Enter for the next tea. With more than one pack, use the earliest." };
/* On a wide window the filters stay open on the left. On a small one they are behind the "Sort and filter" button. */
function shelf() {
  const all = shown(), names = f => [...new Set(TEAS.map(f))].sort((a, b) => a.localeCompare(b)).map(x => [x, x]), used = ["type", "mood", "brand", "amount"].filter(k => ui[k]).length + (["check", "hidden", "in"].includes(ui.stock) ? 1 : 0) + (ui.sort === "brand" ? 0 : 1);
  main.innerHTML = `<div class="ask"><div><h1>${{ count:"Count my teas", dates:"Best-before dates" }[ui.mode] || "Shelf"}</h1><p class="soft" id="sum">${sumText()}</p></div><div class="row">${ui.mode ? `<button class="btn main" data-mode="">Done</button>` : '<button class="btn" data-mode="count">Count</button><button class="btn" data-mode="dates">Add dates</button><button class="btn main" data-new>Add a tea</button>'}</div></div>
  <div class="shelf"><section class="find" aria-label="Search and filter">
    <div class="shelfbar"><input type="search" id="q" placeholder="Search teas" aria-label="Search by name, brand, ingredient, mood or your notes" value="${esc(ui.q)}"><button class="btn" data-panel aria-expanded="${ui.panel}">Sort and filter${used ? ` (${used})` : ""}</button></div>
    <div class="chips scroll" role="group" aria-label="Quick filters">${chip('data-stock=""', !ui.stock, "All", all.length)}${["low", "soon", "out", "free", "fav"].map(k => [k, all.filter(STOCK[k][1]).length]).filter(([k, n]) => n || k === ui.stock).map(([k, n]) => chip(`data-stock="${k}"`, ui.stock === k, STOCK[k][0], n)).join("")}</div>
    <div class="filters${ui.panel ? " open" : ""}"><select data-f="sort" aria-label="Sort">${optionList([["brand","Sort by brand"],["name","Sort by name"],["best","Best-before first"],["caffeine","Most caffeine first"],["least","Fewest bags first"],["rating","Best rated first"]], ui.sort)}</select>
    <select data-f="mood" aria-label="Good for">${optionList([["", "Good for anything"], ...Object.entries(MOODS)], ui.mood)}</select>
    <select data-f="type" aria-label="Type">${optionList([["", "All types"], ...names(t => t.type)], ui.type)}</select>
    <select data-f="brand" aria-label="Brand">${optionList([["", "All brands"], ...names(t => t.brand)], ui.brand)}</select>
    <select data-f="amount" aria-label="Bags left">${optionList(AMOUNTS, ui.amount)}</select>
    <select data-f="stock" aria-label="Show">${optionList([["", "In stock or not"], ...Object.entries(STOCK).map(([k, v]) => [k, v[0]])], ui.stock)}</select></div></section>
  <section class="found">${ui.mode ? `<p class="soft">${HOW[ui.mode]}</p>` : ""}<div id="results"></div></section></div>`;
  results();
}
/* What is filtering the list right now, each with its own way out. */
function activeFilters() {
  const on = [ui.q.trim() && ["q", "“" + ui.q.trim() + "”"], ui.stock && ["stock", STOCK[ui.stock][0]], ui.mood && ["mood", MOODS[ui.mood]], ui.type && ["type", ui.type], ui.brand && ["brand", ui.brand], ui.amount && ["amount", AMOUNTS.find(([v]) => v === ui.amount)[1]]].filter(Boolean);
  return on.map(([k, label]) => `<button class="chip off" data-unfilter="${k}" aria-label="Remove the filter ${esc(label)}">${esc(label)} <span aria-hidden="true">×</span></button>`).join("") + (on.length > 1 ? '<button class="link" data-clear>Clear all</button>' : "");
}
const searchText = t => [t.brand, t.name, t.type, ...t.ingredients, ...Object.keys(t.moods).map(m => MOODS[m]), my(t.id).notes].join(" ");
function results() {
  const enough = t => { const n = total(t); return my(t.id).counted && n > 0 && (ui.amount === "more" ? n >= 10 : n < Number(ui.amount)); }; // only counted teas
  let list = TEAS.filter(t => my(t.id).hidden === (ui.stock === "hidden") && matches(ui.q, searchText(t)) && (!ui.type || t.type === ui.type) && (!ui.brand || t.brand === ui.brand) && (!ui.mood || t.moods[ui.mood]) && (!ui.stock || STOCK[ui.stock][1](t)) && (!ui.amount || enough(t)));
  const left = t => my(t.id).counted ? total(t) : 1e6, date = t => bestOf(t) || "9999";
  const sorts = { name:(a, b) => a.name.localeCompare(b.name), caffeine:(a, b) => CAFFEINE[b.caffeine][1] - CAFFEINE[a.caffeine][1], least:(a, b) => left(a) - left(b), rating:(a, b) => average(my(b.id)) - average(my(a.id)), best:(a, b) => date(a).localeCompare(date(b)) };
  if (sorts[ui.sort]) list.sort(sorts[ui.sort]); else if (ui.mood) list.sort((a, b) => b.moods[ui.mood] - a.moods[ui.mood]);
  if (ui.mode === "dates") { list = list.filter(t => inStock(t)); list.sort((a, b) => Number(noDate(b)) - Number(noDate(a))); } // the missing ones first
  const uncounted = ui.amount ? shown().filter(t => !my(t.id).counted).length : 0, active = activeFilters();
  $("#results").innerHTML = (active ? `<div class="active"><span class="soft" role="status">${list.length} of ${shown().length} teas</span>${active}</div>` : "") + (uncounted ? `<p class="small soft">${uncounted} ${uncounted === 1 ? "tea isn’t" : "teas aren’t"} counted yet, so ${uncounted === 1 ? "it isn’t" : "they aren’t"} shown here.</p>` : "")
    + (!list.length ? '<p class="empty">No teas match. Try a shorter search or take a filter away.</p>' : ui.mode ? `<div class="list">${list.map(ui.mode === "count" ? countRow : dateRow).join("")}</div>` : `<div class="dense">${list.map(tile).join("")}</div>`);
}

// ---------- Count ----------
const stepper = (t, field, label) => `<div class="step"><span class="lab">${label}</span><button type="button" data-step="-1" data-id="${t.id}" data-field="${field}" aria-label="One less, ${esc(t.name)}">−</button><input type="number" min="0" max="999" inputmode="numeric" data-id="${t.id}" data-field="${field}" aria-label="${field === "boxes" ? "Full boxes" : "Single bags"}, ${esc(t.brand)} ${esc(t.name)}" value="${my(t.id).counted ? my(t.id)[field] : ""}" placeholder="–"><button type="button" data-step="1" data-id="${t.id}" data-field="${field}" aria-label="One more, ${esc(t.name)}">+</button></div>`;
const steppers = t => (t.pack ? stepper(t, "boxes", `Full boxes<br>(${t.pack} bags)`) : "<span></span>") + stepper(t, "loose", "Single bags");
const dateText = t => bestOf(t) ? shortDate(bestOf(t) + "T12:00") : noDate(t) ? "" : "No date on the pack";
const dateField = (t, attrs = "") => `<input data-date="${t.id}" ${attrs} inputmode="decimal" enterkeyhint="next" autocomplete="off" maxlength="30" placeholder="03/2028" aria-label="Best before, ${esc(t.brand)} ${esc(t.name)}" value="${bestOf(t).split("-").reverse().join(".")}">`;
const dateRow = t => `<div class="item date">${pic(t)}<div><span class="small soft">${esc(t.brand)}</span><h3>${esc(t.name)}</h3></div>${dateField(t)}<span class="small left" data-echo="${t.id}" aria-live="polite">${dateText(t)}</span><button class="btn small" data-nodate="${t.id}" aria-label="No date on the pack of ${esc(t.name)}">No date</button></div>`;
function showDate(id) { // after a change, on the dates list or the open tea
  $$(`[data-echo="${id}"]`).forEach(e => { e.classList.remove("low"); e.textContent = dateText(BY[id]); });
  $$(`[data-hurry="${id}"]`).forEach(e => { e.textContent = bestText(BY[id]); });
  if ($("#sum")) $("#sum").textContent = sumText();
}
/* Saves what was typed. Says no if it can't be read, so nothing wrong is kept and the old date stays. */
function saveDate(input) {
  const id = input.dataset.date, typed = input.value.trim(), best = typed ? TeaStore.readDate(typed) : null, echo = $(`[data-echo="${id}"]`), bad = !!typed && !best;
  input.setAttribute("aria-invalid", bad); if (bad) { echo.classList.add("low"); echo.textContent = "Not a date"; return false; }
  if ((typed || bestOf(BY[id])) && my(id).best !== best) update(id, { best }); // passing over an empty field keeps "no date on the pack"
  showDate(id); return true;
}
const countRow = t => `<div class="item">${pic(t)}<div><span class="small soft">${esc(t.brand)}</span><h3>${esc(t.name)}</h3></div>${steppers(t)}<span class="total small left ${isLow(t) ? "low" : ""}" data-total="${t.id}">${leftText(t)}</span></div>`;
function setCount(id, field, value) {
  const change = { counted:true, [field]:Math.min(999, Math.max(0, Math.floor(Number(value)) || 0)) }, s = { ...my(id), ...change };
  update(id, change);
  if (s.boxes * (BY[id].pack || 0) + s.loose > 3 && store.shop[id] && store.shop[id].off) drop("shop", id); // restocked, so it may be listed again next time
  $$(`input[data-field][data-id="${id}"]`).forEach(i => { if (i !== document.activeElement || i.dataset.field !== field) i.value = my(id)[i.dataset.field]; });
  $$(`[data-total="${id}"]`).forEach(e => { e.textContent = leftText(BY[id]); e.classList.toggle("low", isLow(BY[id])); });
  if ($("#sum")) $("#sum").textContent = sumText();
}
