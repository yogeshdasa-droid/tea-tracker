"use strict";
// ---------- one tea ----------
function openTea(id) {
  const t = BY[id]; if (!t) return sheet.open && sheet.close();
  const s = my(id), c = cautions(t), b = brew(t), mixes = MIXES.filter(m => m.teas.includes(id) && mixOk(m)), onList = shopItems().some(x => x.id === id);
  const scroll = sheet.open && sheet.dataset.id === id ? sheet.scrollTop : 0;
  sheet.dataset.id = id; sheet.dataset.mode = "tea";
  const src = { web:"Details found online. Recipes vary by country, so the pack has the final word.", label:"Read from the pack in your photo.", check:"Not fully confirmed.", own:"Added by you." }[t.source];
  const strong = c.filter(x => x.strong), good = Object.entries(t.moods).sort((a, b) => b[1] - a[1]).map(([k]) => MOODS[k].toLowerCase()).join(", ");
  paint(`<button class="x" data-close aria-label="Close">×</button><div class="detail"><div class="side">${pic(t)}<div class="row"><button class="btn small" data-photo>${s.photo ? "Change picture" : "Use my own picture"}</button>${s.photo ? '<button class="btn small" data-nophoto>Remove it</button>' : ""}</div></div><div class="body">
    <div class="title"><p class="soft">${esc(t.brand)}, ${t.type === "Coffee" ? "coffee" : esc(t.type.toLowerCase()) + (/brew/i.test(t.type) ? "" : " tea")}</p><h2 id="sheet-title">${esc(t.name)}</h2></div>${t.about ? `<p>${esc(t.about)}</p>` : ""}
    <div class="row wide-gap">${cup(t)}<span class="small left ${isLow(t) ? "low" : ""}" data-total="${id}">${leftText(t)}</span><span class="small soon" data-hurry="${id}">${bestText(t)}</span><span class="small soft">Good for: ${good || "any time"}</span></div>
    <div class="row"><button class="btn main" data-drink="${id}">I’m having one</button><button class="btn" data-fav aria-pressed="${s.fav}">${s.fav ? "♥ Favorite" : "♡ Add to favorites"}</button><button class="btn" data-tolist ${onList ? "disabled" : ""}>${onList ? "On the shopping list" : "Add to shopping list"}</button></div>
    ${strong.length ? `<div class="warn">${strong.map(x => esc(x.text)).join("<br>")}</div>` : ""}
    <div class="cards">
      <section><h3>How many I have</h3>${steppers(t)}<button class="btn small" data-out>I ran out</button></section>
      <section><h3>${settings().people.length ? "Ratings" : "My rating"}</h3>${starRows(s, id)}</section>
      <section><h3><label for="best">Best before</label></h3><div class="row">${dateField(t, 'id="best"')}<button class="btn small" data-nodate="${id}">No date</button></div><p class="small left" data-echo="${id}" aria-live="polite">${dateText(t)}</p><p class="small soft">As it is on the pack, the earliest if you have more. Dry tea is usually fine after it, just weaker, unless it smells musty or got damp.</p></section>
      <section><h3>How to brew</h3><p>${esc(b.text)}</p>${b.general ? '<p class="small soft">General guide for this type of tea.</p>' : ""}</section>
    </div>
    <div><h3>Ingredients</h3><p>${t.ingredients.map(esc).join(", ") || "Not filled in"}</p><p class="small soft">${src}${t.note ? " " + esc(t.note) : ""}${t.url ? ` <a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">See the source</a>` : ""}</p></div>
    ${c.length > strong.length ? `<div class="warn"><h3>Good to know</h3><ul>${c.filter(x => !x.strong).map(x => `<li>${esc(x.text)}</li>`).join("")}</ul></div>` : ""}
    <div><h3><label for="notes">My notes</label></h3><textarea id="notes" maxlength="2000" placeholder="Better with honey, bought in Spain…">${esc(s.notes)}</textarea></div>
    ${mixes.length ? `<div><h3>Mixes well with</h3>${mixes.map(m => { const o = BY[m.teas.find(x => x !== id)]; return `<p>${esc(o.brand)} ${esc(o.name)} <span class="soft">(${esc(m.name)})</span></p>`; }).join("")}</div>` : ""}
    ${teaHistory(id)}
    <div class="row">${t.custom ? '<button class="btn" data-edit>Edit this tea</button><button class="btn" data-deltea>Delete</button>' : ""}<button class="btn" data-hide>${s.hidden ? "Show it again" : "Hide: won’t buy again"}</button></div>
    <p class="small soft">Uses described here are mostly traditional, not proven medicine, and the cautions are not a complete list. If you are pregnant, have a condition or take medicine, ask a pharmacist.</p></div></div><input type="file" id="photo" accept="image/*" hidden>`, scroll);
}
/* Notes are saved when you pause, not at every letter: each save writes the whole file. */
let notesWaiting = null, notesTimer;
const typeNotes = (id, notes) => { notesWaiting = { id, notes }; clearTimeout(notesTimer); notesTimer = setTimeout(saveNotes, 600); };
function saveNotes() { clearTimeout(notesTimer); const n = notesWaiting; notesWaiting = null; if (n && BY[n.id] && my(n.id).notes !== n.notes) update(n.id, { notes:n.notes }); }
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
    <fieldset><legend>Good for</legend>${checks("moods", Object.entries(MOODS), v => t && t.moods[v])}<p class="small soft">Night time is only kept for teas with no caffeine.</p></fieldset>
    <fieldset><legend>Tastes</legend>${checks("flavours", FLAVOURS.map(f => [f, f[0].toUpperCase() + f.slice(1)]), v => t && t.flavours.includes(v))}<p class="small soft">Used to invent mixes.</p></fieldset>
    <div class="two"><label>Bags in a full box<input name="pack" type="number" min="1" max="200" value="${t && t.pack || ""}"></label><label>Brewing minutes<input name="minutes" type="number" min="1" max="30" value="${t && t.minutes || ""}"></label>
    ${t ? "" : '<label>Full boxes I have<input name="boxes" type="number" min="0" max="99"></label><label>Single bags I have<input name="loose" type="number" min="0" max="999"></label><label>Best before<input name="best" maxlength="30" inputmode="decimal" autocomplete="off" placeholder="03/2028"></label>'}</div>
    <div class="row"><button class="btn main">${t ? "Save changes" : "Add tea"}</button><button type="button" class="btn" data-close>Cancel</button></div></form><input type="file" id="photo" accept="image/*" hidden>`);
}
function saveForm(f) {
  const d = /** @type {any} */ (new FormData(f)), id = sheet.dataset.id || newId("my"), old = store.custom[id], isNew = !sheet.dataset.id, caffeine = d.get("caffeine");
  const moods = Object.fromEntries(d.getAll("moods").filter(m => m !== "night" || caffeine === "none").map(m => [m, old && old.moods && old.moods[m] || 2]));
  const rec = { name:d.get("name"), brand:d.get("brand"), type:d.get("type"), caffeine, moods, flavours:d.getAll("flavours"), ingredients:d.get("ingredients").split(/[,;\n]+/), pack:d.get("pack"), minutes:d.get("minutes"), about:old && old.about || "" };
  const patch = { custom:{ [id]:stamp("custom", id, rec) } };
  if (isNew) {
    let boxes = +d.get("boxes") || 0, loose = +d.get("loose") || 0; const counted = d.get("boxes") !== "" || d.get("loose") !== "";
    if (boxes && !+d.get("pack")) return toast("How many bags are in a full box? Fill that in to count boxes.");
    const typed = d.get("best").trim(), best = TeaStore.readDate(typed); if (typed && !best) return toast("That best-before date can’t be read. Type it like 03/2028 or 15.3.28.");
    patch.teas = { [id]:stamp("teas", id, { ...BLANK, counted, boxes, loose, best:best || null, photo:formPhoto }) };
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

// ---------- a question before something big ----------
let answer = null;
function askFirst(title, html, yes, then) {
  answer = then; sheet.dataset.id = ""; sheet.dataset.mode = "ask";
  paint(`<div class="question"><h2 id="sheet-title">${esc(title)}</h2>${html}<div class="row"><button class="btn main" data-yes>${esc(yes)}</button><button class="btn" data-close>Cancel</button></div></div>`);
  focusOn(sheet, "[data-close]");
}
