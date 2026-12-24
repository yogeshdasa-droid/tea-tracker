"use strict";
// ---------- drawing ----------
const VIEWS = { today, shelf, history:teaLog, shop, settings:settingsView };
const OLD_TABS = { pick:"today", mix:"today", diary:"history", count:"shelf", phone:"settings" }; // icons made on a phone before 1.6
function render() {
  $$(".top [data-tab]").forEach(b => b.dataset.tab === ui.tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  const n = shopItems().length; $("#shopcount").textContent = n ? ` (${n})` : "";
  const moods = $("#moods"), at = moods && moods.dataset.at === ui.kind ? moods.scrollLeft : 0;
  main.dataset.tab = ui.tab; VIEWS[ui.tab](); showMood(at);
}
function showMood(at) { // on a phone the moods scroll sideways: keep the place, and the chosen one in view
  const el = $("#moods"), on = el && el.querySelector("[aria-pressed=true]"); if (!on) return;
  el.dataset.at = ui.kind; el.scrollLeft = at; const a = el.getBoundingClientRect(), b = on.getBoundingClientRect();
  if (b.left < a.left || b.right > a.right) el.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
}
/* Today follows the clock: another mood in the evening, the caffeine time, and "How was it?" after a cup. */
function freshen() { if (ui.tab === "today" && !sheet.open && !typing() && todayKey() !== shownKey) render(); }
const typing = () => { const e = /** @type {any} */ (document.activeElement); return /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && e.type !== "checkbox"; };
function refresh(fromOutside) { // changes from the other device wait while you are typing here
  if (fromOutside && typing()) return void document.activeElement.addEventListener("blur", () => setTimeout(() => refresh(true), 200), { once:true });
  render(); if (sheet.open && sheet.dataset.mode === "tea") openTea(sheet.dataset.id);
}
function go(tab) { ui.tab = tab; setHash(); render(); scrollTo(0, 0); if (pc && tab === "settings") phoneDo("info"); }

function replaceAll(target) { // load a backup: everything in it becomes the newest
  const patch = TeaStore.empty();
  for (const k of TeaStore.KINDS) for (const id of new Set([...Object.keys(store[k]), ...Object.keys(target[k])])) patch[k][id] = stamp(k, id, target[k][id] || { gone:true });
  commit(patch); refresh();
}
const inside = d => { const has = k => Object.values(d[k]).filter(r => !r.gone), n = has("teas").filter(r => r.counted).length; return `${n} ${n === 1 ? "tea" : "teas"} counted, ${cups(has("diary").length)} in the history`; };
function askToLoad(target, name) {
  askFirst("Load this backup?", `<p>It replaces everything that is here now.</p><dl class="keys"><dt>${esc(name)}</dt><dd>${inside(target)}</dd><dt>Here now</dt><dd>${inside(store)}</dd></dl>${pc ? '<p class="small soft">A copy of how it is now is kept first. You can find it in Settings, “Show the copies”.</p>' : ""}`, "Replace everything", async () => {
    if (pc && !await pc.safetyCopy()) return toast("The copy of how it is now could not be made, so nothing was changed.");
    const before = structuredClone(store); replaceAll(target); toast("Backup loaded.", () => replaceAll(before));
  });
}

// ---------- clicks and typing ----------
const focusOn = (root, sel) => { const e = root.querySelector(sel); if (e) e.focus({ preventScroll:true }); };
document.addEventListener("click", async (/** @type {any} */ e) => {
  saveNotes();
  if (e.target === sheet && sheet.dataset.mode === "tea") return sheet.close();
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset, id = sheet.dataset.id;
  if (d.tab) { ui.mode = ""; go(d.tab); }
  else if (d.open) openTea(d.open);
  else if ("check" in d) pc.checkUpdates();
  else if ("install" in d) pc.installUpdate();
  else if ("close" in d) sheet.close();
  else if (d.drink) prepare(d.drink.split(","), d.name);
  else if (d.kind) { ui.kind = d.kind; ui.pick = null; ui.invented = null; render(); focusOn(main, `[data-kind="${d.kind}"]`); }
  else if (d.swap) { const k = ui.pick.keys, i = ui.pick.keys.indexOf(keyOf(picked()[d.swap])); [k[0], k[i]] = [k[i], k[0]]; ui.invented = null; render(); focusOn(main, "[data-drink]"); $(".pickcard").scrollIntoView({ block:"nearest" }); }
  else if (d.for) {
    const now = drinking(); setDrinkers(now.includes(d.for) ? now.filter(p => p !== d.for) : [...now, d.for]);
    if (ui.kind === "one" && ui.pick && drinking().some(p => [1, 2].includes(ratingOf(my(ui.pick.keys[0]), p)))) choose(ui.pick.keys[0]); // not one they dislike
    render(); focusOn(main, `[data-for="${CSS.escape(d.for)}"]`);
  }
  else if (d.ask) { const x = store.diary[d.ask], t = x.teas[0], undo = remember([["teas", t]]), n = Number(d.rate); update(t, ratingChange(my(t), x.who, n)); render(); toast(`${x.who ? x.who + ": " : ""}${n} out of 5 for ${BY[t].name}.`, undo); }
  else if (d.skip) { put("diary", d.skip, { ...store.diary[d.skip], asked:true }); render(); }
  else if (d.buy) { const undo = remember([["shop", d.buy]]); put("shop", d.buy, { text:"", off:false }); render(); toast("Added to the shopping list.", undo); }
  else if (d.nobuy) { const undo = remember([["shop", d.nobuy]]); put("shop", d.nobuy, { text:"", off:true }); render(); toast("OK. It asks again only if you stock up on it.", undo); }
  else if ("allends" in d) { allEnds = true; render(); }
  else if (d.again) { const x = store.diary[d.again]; prepare(x.teas, x.mix, settings().people.includes(x.who) ? [x.who] : []); }
  else if ("stock" in d) { ui.stock = d.stock; render(); focusOn(main, `[data-stock="${d.stock}"]`); }
  else if ("panel" in d) { ui.panel = !ui.panel; render(); focusOn(main, ui.panel ? "[data-f]" : "[data-panel]"); }
  else if ("clear" in d) { Object.assign(ui, NO_FILTERS); render(); focusOn(main, "#q"); }
  else if (d.unfilter) { ui[d.unfilter] = ""; render(); focusOn(main, "#q"); }
  else if ("mode" in d) { const old = ui.mode; ui.mode = d.mode; if (d.mode === "dates") Object.assign(ui, NO_FILTERS, { panel:false }); go("shelf"); focusOn(main, d.mode === "dates" ? "[data-date]" : `[data-mode="${d.mode ? "" : old}"]`); }
  else if (d.nodate) { update(d.nodate, { best:"" }); const i = $(`[data-date="${d.nodate}"]`); i.value = ""; i.removeAttribute("aria-invalid"); showDate(d.nodate); nextField(i, "[data-date]"); }
  else if ("backups" in d) pc.openBackups();
  else if (d.min) { prep.min = Math.min(30, Math.max(1, prep.min + Number(d.min))); $("#mins").textContent = prep.min + " min"; }
  else if (d.who) { prep.who = prep.who.includes(d.who) ? prep.who.filter(p => p !== d.who) : [...prep.who, d.who]; b.setAttribute("aria-pressed", prep.who.includes(d.who)); $("[data-brew]").disabled = !prep.who.length; }
  else if ("brew" in d) { const x = prep; endPrep(); drink(x.ids, x.mixName, settings().noTimer ? 0 : x.min, x.who); }
  else if ("cancel" in d) endPrep();
  else if ("whose" in d) { ui.whose = d.whose; ui.month = 0; ui.day = null; render(); focusOn(main, `[data-whose="${CSS.escape(d.whose)}"]`); }
  else if (d.unperson) { const undo = remember([["settings", "main"]]); put("settings", "main", { ...settings(), people:settings().people.filter(p => p !== d.unperson) }); render(); toast("Removed. Cups already in the history keep the name.", undo); }
  else if ("more" in d) { timer.end = Math.max(timer.end, Date.now()) + 60000; timer.rings = 0; hush(); keepTimer(); tick(); }
  else if ("stop" in d) stopTimer();
  else if ("listen" in d) { if (singing === d.listen) hush(); else { wakeSound(); playSound(d.listen); } }
  else if ("another" in d) { choose(ui.pick.keys[0]); render(); focusOn(main, "[data-another]"); }
  else if ("anyway" in d) { anywayUntil = isLate() ? nextMorning() : 0; ui.pick = null; render(); focusOn(main, "[data-anyway]"); }
  else if (d.mood) { ui.chosen = { mood:d.mood, at:Date.now() }; ui.pick = null; ui.invented = null; render(); focusOn(main, `[data-mood="${d.mood}"]`); }
  else if ("invent" in d) {
    const all = possible(moodNow()), old = ui.invented && ui.invented.teas.join(), list = all.length > 1 ? all.filter(m => m.teas.join() !== old) : all;
    if (list.length) { ui.invented = weighted(list, m => m.score); render(); focusOn(main, "[data-invent]"); $(".pickcard").scrollIntoView({ block:"nearest" }); } else toast("Nothing left to combine for this. Try another mood.");
  }
  else if (d.step) setCount(d.id, d.field, my(d.id)[d.field] + Number(d.step));
  else if ("out" in d) { const undo = remember([["teas", id]]); update(id, { counted:true, boxes:0, loose:0 }); refresh(); toast("Marked as run out.", undo); }
  else if ("fav" in d) { update(id, { fav:!my(id).fav }); openTea(id); focusOn(sheet, "[data-fav]"); }
  else if (d.rate) {
    const n = Number(d.rate), rec = d.mix ? store.mixes[d.mix] : my(id), change = ratingChange(rec, d.person, (d.person ? ratingOf(rec, d.person) : rec.rating) === n ? 0 : n); // the same star again clears it
    if (d.mix) { put("mixes", d.mix, { ...rec, ...change }); render(); } else { update(id, change); openTea(id); }
    focusOn(d.mix ? main : sheet, `[data-key="${CSS.escape(d.key)}"][data-rate="${n}"]`);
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
  else if ("hide" in d) { const undo = remember([["teas", id]]), hidden = !my(id).hidden; update(id, { hidden }); refresh(); toast(hidden ? "Hidden. Find it on the Shelf: Sort and filter, then “Hidden”." : "Back on the shelf.", undo); }
  else if ("deltea" in d) { const undo = remember([["custom", id], ["teas", id], ["shop", id]]); sheet.close(); commit({ custom:{ [id]:stamp("custom", id, { gone:true }) }, teas:{ [id]:stamp("teas", id, { gone:true }) }, shop:{ [id]:stamp("shop", id, { gone:true }) } }); render(); toast("Tea deleted.", undo); }
  else if ("photo" in d) $("#photo").click();
  else if ("nophoto" in d) { const undo = remember([["teas", id]]); update(id, { photo:"" }); refresh(); toast("Picture removed.", undo); }
  else if (d.phone) phoneDo(d.phone);
  else if ("export" in d) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(store)], { type:"application/json" }));
    a.download = "tea-tracker-backup-" + new Date().toLocaleDateString("sv") + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  else if ("import" in d) $("#file").click();
  else if ("yes" in d) { const go = answer; answer = null; sheet.close(); if (go) go(); }
});
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const a = document.createElement("textarea"); a.value = text; document.body.append(a); a.select(); const ok = document.execCommand("copy"); a.remove(); if (!ok) return toast("Could not copy the list."); }
  toast("List copied. Paste it in WhatsApp or your notes.");
}
document.addEventListener("submit", (/** @type {any} */ e) => {
  e.preventDefault(); const f = e.target;
  if (f.dataset.form === "tea") saveForm(f);
  else if (f.dataset.form === "cup") { const at = +new Date(f.elements.at.value); if (!BY[f.elements.tea.value] || !(at > 0)) return; if (at > Date.now()) return toast("That time hasn’t come yet."); addForgotten(f.elements.tea.value, at, f.elements.bag.checked, f.elements.who ? f.elements.who.value : ""); }
  else if (f.dataset.form === "person") { const name = f.elements.person.value.trim(); if (name) { put("settings", "main", { ...settings(), people:[...new Set([...settings().people, name])] }); render(); focusOn(main, '[name="person"]'); } }
  else if (f.dataset.form === "shop") { const text = f.elements.text.value.trim(); if (text) { put("shop", newId("s"), { text, off:false }); render(); focusOn(main, '[name="text"]'); } }
  else if (f.dataset.form === "mix") { const m = ui.invented, name = f.elements.name.value.trim(); if (name) { put("mixes", newId("mix"), { name, teas:m.teas, mood:m.mood, why:m.why, rating:0, ratings:{} }); ui.invented = null; ui.pick = null; render(); toast("Saved in My mixes."); } }
});
document.addEventListener("input", (/** @type {any} */ e) => {
  const t = e.target;
  if (t.id === "q") { ui.q = t.value; results(); }
  else if (t.id === "notes") typeNotes(sheet.dataset.id, t.value);
  else if (t.matches("input[data-field]") && t.value !== "") setCount(t.dataset.id, t.dataset.field, t.value);
});
const nextField = (input, which) => { const all = [...main.querySelectorAll(which)], at = all.indexOf(input), n = at < 0 ? null : all[at + 1]; if (n) { n.focus({ preventScroll:true }); if (n.select) n.select(); n.closest(".item").scrollIntoView({ block:"center" }); } else if (at >= 0) input.blur(); };
document.addEventListener("keydown", (/** @type {any} */ e) => {
  const t = e.target;
  if (e.key === "Enter" && t.matches("[data-date]")) { e.preventDefault(); if (saveDate(t)) nextField(t, "[data-date]"); }
  else if (e.key === "Enter" && t.matches("input[data-field]")) { e.preventDefault(); nextField(t, "input[data-field]"); }
  else shortcut(e);
});
const TAB_KEYS = { 1:"today", 2:"shelf", 3:"history", 4:"shop", ",":"settings" };
function shortcut(e) {
  if (e.altKey || sheet.open) return;
  const ctrl = e.ctrlKey || e.metaKey, find = ctrl ? e.key.toLowerCase() === "f" : e.key === "/" && !typing();
  if (pc && ctrl && Object.hasOwn(TAB_KEYS, e.key)) { e.preventDefault(); ui.mode = ""; go(TAB_KEYS[e.key]); }
  else if (find && !(onPhone && ctrl)) { e.preventDefault(); if (ui.tab !== "shelf") go("shelf"); $("#q").focus(); $("#q").select(); }
}
document.addEventListener("change", async (/** @type {any} */ e) => {
  const t = e.target; if (t.id === "notes") return saveNotes();
  if (t.dataset.date) return void saveDate(t);
  if ("keeprunning" in t.dataset) { info = await pc.keepRunning(t.checked); return; }
  if (t.dataset.f) { ui[t.dataset.f] = t.value; render(); focusOn(main, `[data-f="${t.dataset.f}"]`); }
  else if (t.dataset.avoid) { const a = settings().avoid.filter(k => k !== t.dataset.avoid); put("settings", "main", { ...settings(), avoid:t.checked ? [...a, t.dataset.avoid] : a }); render(); focusOn(main, `[data-avoid="${t.dataset.avoid}"]`); }
  else if ("usetimer" in t.dataset) { put("settings", "main", { ...settings(), noTimer:!t.checked }); $("#setmins").hidden = !t.checked; if ($("#replaces")) $("#replaces").hidden = !t.checked; $("[data-brew]").textContent = t.checked ? "Start brewing" : "I’m having this"; }
  else if (t.dataset.whohad) { const x = t.dataset.whohad; put("diary", x, { ...store.diary[x], who:t.value }); render(); focusOn(main, `[data-whohad="${x}"]`); }
  else if ("until" in t.dataset) { anywayUntil = 0; put("settings", "main", { ...settings(), caffeineUntil:Number(t.value) }); render(); focusOn(main, "[data-until]"); }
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
      askToLoad(TeaStore.clean(data), t.files[0].name);
    } catch { toast("That file isn’t a Tea Tracker backup."); }
    t.value = "";
  }
});
addEventListener("pagehide", saveNotes); document.addEventListener("visibilitychange", () => { if (document.hidden) saveNotes(); });
sheet.addEventListener("close", () => { // Esc closes without leaving the field first, so what was typed is saved here
  saveNotes(); const typed = sheet.dataset.mode === "tea" && sheet.querySelector("[data-date]"); if (typed && BY[typed.dataset.date]) saveDate(typed);
  answer = null; floatHere();
  if (main.contains(document.activeElement) && typing()) return refresh(true); // this can come late: you may already be typing in the page
  render(); focusOn(main, `[data-open="${sheet.dataset.id}"]`);
});

// ---------- start
if (pc) { pc.onStore(arrived); pc.onSaving(showSaving); pc.onUpdate(showUpdate); pc.info().then(i => { info = i; showUpdate(i.update); showSaving(i.saving); if (ui.tab === "settings") render(); if (i.restored) toast(`The saved file was damaged, so the copy from ${shortDate(i.restored + "T12:00")} was loaded.`); }); }
if (onPhone) { phoneSync(); setInterval(() => { if (!document.hidden) phoneSync(); }, 5000); document.addEventListener("visibilitychange", () => { if (!document.hidden) phoneSync(); }); }

setInterval(freshen, 60000); addEventListener("focus", () => setTimeout(freshen, 500)); // not at once: the click that woke the window must still land
let wantedTab = location.hash.slice(1).split("&")[0]; if (wantedTab === "mix") ui.kind = "mix";
if (Object.hasOwn(OLD_TABS, wantedTab)) wantedTab = OLD_TABS[wantedTab];
if (Object.hasOwn(VIEWS, wantedTab)) ui.tab = wantedTab;
if (onPhone) setHash();
render(); if (pc && ui.tab === "settings") phoneDo("info");
resumeTimer();
