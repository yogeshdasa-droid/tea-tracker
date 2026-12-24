"use strict";
/* What the app knows: the saved data, the teas, and small questions about them. The other files in this folder draw the screens.
   They are plain scripts that share their names, loaded in the order of index.html. */
const { FLAVOURS, TYPES } = TeaStore, MIXES = window.MIXES;
const OFFICIAL = new Set(window.PRODUCT_IMAGES || []);
const pc = window.desktop;                                   // only there in the installed app
const onPhone = !pc && /^http:/.test(location.protocol);     // opened from the PC over Wi-Fi
const $ = /** @type {(s: string) => any} */ (s => document.querySelector(s)), $$ = /** @type {(s: string) => any[]} */ (s => [...document.querySelectorAll(s)]), main = $("#main"), sheet = $("#sheet");
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const { DAY, AVOID, PARTS, partOf, startOfDay, monthStart, nextMorning, brew, weighted, matches } = TeaLogic;

const MOODS = { night:"Night time", energy:"Energy", focus:"Focus", calm:"Calm down", food:"After food", throat:"Sore throat or cold", cozy:"Cozy", fresh:"Fresh and fruity" };
const CAFFEINE = { none:["No caffeine",0], trace:["Trace of caffeine",.1], low:["Low caffeine",.35], medium:["Medium caffeine",.65], high:["High caffeine",1] };

// ---------- saved data ----------
// Installed app: a file on the PC. Phone: the PC over Wi-Fi, with a copy here for when it is out of reach. Browser: this browser.
const KEY = "tea-tracker-v1", OUTBOX = "tea-tracker-outbox";
const readLocal = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const writeLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const fromPC = d => TeaStore.clean(d, onPhone ? Infinity : undefined); // the PC's times count, not the phone's clock
let store = fromPC(pc ? pc.load() : readLocal(KEY));
let outbox = onPhone ? fromPC(readLocal(OUTBOX)) : null;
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
  else if (onPhone) { // what still has to go to the PC matters most, so it gets the room first
    TeaStore.merge(outbox, patch); ok = writeLocal(OUTBOX, outbox); writeLocal(KEY, store);
    clearTimeout(syncTimer); syncTimer = setTimeout(phoneSync, 400);
  } else ok = writeLocal(KEY, store);
  if (pc) showSaving(ok);
  else if (!ok) toast(onPhone ? "This phone has no room to keep changes. Stay connected to your PC until this one is sent." : "That could not be saved. Download a backup from Settings.");
  rebuild();
}
const stamp = (kind, id, rec) => ({ ...rec, m:Math.max(Date.now(), (store[kind][id] ? store[kind][id].m : 0) + 1) });
const put = (kind, id, rec) => commit({ [kind]:{ [id]:stamp(kind, id, rec) } });
const drop = (kind, id) => put(kind, id, { gone:true });
const live = kind => Object.entries(store[kind]).filter(([, r]) => !r.gone);
const newId = p => p + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const remember = pairs => { const old = pairs.map(([k, id]) => [k, id, store[k][id] && structuredClone(store[k][id])]); return () => { const p = {}; for (const [k, id, r] of old) (p[k] ||= {})[id] = stamp(k, id, r || { gone:true }); commit(p); refresh(); }; };

const banner = text => { const e = $("#offline"); e.hidden = !text; if (e.textContent !== text) e.textContent = text; };
const showSaving = ok => banner(ok ? "" : "The file with your teas is busy, so the last changes aren’t saved yet. Trying again every few seconds; nothing is lost.");
const PHONE_TROUBLE = { 403:"The code was changed on your PC. Scan the new QR code in Tea Tracker, under Settings.", 503:"Your PC can’t save right now. Changes are kept here and sent again." };
const showPhoneState = why => banner(phoneOnline !== false ? "" : !phoneKey ? "Scan the QR code in Tea Tracker on your PC to connect." : PHONE_TROUBLE[why] || "Not connected to your PC. Changes are kept here and sent when it’s back.");
async function phoneSync() {
  if (!phoneKey) { phoneOnline = false; return showPhoneState(); }
  if (syncing) { clearTimeout(syncTimer); syncTimer = setTimeout(phoneSync, 700); return; }
  syncing = true; let why;
  try {
    const headers = { "X-Tea-Key":phoneKey }, waiting = TeaStore.KINDS.some(k => Object.keys(outbox[k]).length), signal = () => AbortSignal.timeout(12000);
    let r = await fetch("/rev", { headers, cache:"no-store", signal:signal() }); if (!r.ok) throw r.status;
    if (waiting || await r.text() !== phoneRev) {
      const sent = structuredClone(outbox);
      r = await fetch("/sync", { method:"POST", headers, body:JSON.stringify(sent), signal:signal() }); if (!r.ok) throw r.status;
      const d = await r.json(); phoneRev = String(d.rev);
      for (const k of TeaStore.KINDS) for (const [id, x] of Object.entries(sent[k])) if (outbox[k][id] && outbox[k][id].m === x.m) delete outbox[k][id];
      writeLocal(OUTBOX, outbox); adopt(d.store);
    }
    phoneOnline = true;
  } catch (err) { phoneOnline = false; why = err; }
  syncing = false; showPhoneState(why);
}
/* The phone shows what the PC has, plus what it still has to send. Joining by time alone would keep old counts when the two clocks differ. */
function adopt(other) {
  const next = fromPC(other); TeaStore.merge(next, outbox);
  if (JSON.stringify(next) === JSON.stringify(store)) return;
  store = next; writeLocal(KEY, store); rebuild(); refresh(true);
}
const arrived = other => { if (TeaStore.merge(store, TeaStore.clean(other))) { rebuild(); refresh(true); } }; // on the PC: something came from the phone

// ---------- teas: the built-in list plus your own ----------
let TEAS, BY;
function rebuild() {
  TEAS = [...window.TEAS, ...live("custom").map(([id, r]) => ({ ...r, id, custom:true, have:"box", source:"own", brew:r.minutes ? r.minutes + " min" : "", solo:r.ingredients.some(i => /ashwagandha|valerian|pennyroyal|poleo/i.test(i)) || /poleo/i.test(r.name) }))];
  BY = Object.assign(Object.create(null), Object.fromEntries(TEAS.map(t => [t.id, t])));
}
rebuild();
const BLANK = { counted:false, boxes:0, loose:0, fav:false, rating:0, ratings:{}, notes:"", last:0, best:null, hidden:false, photo:"" };
const my = id => { const r = store.teas[id]; return r && !r.gone ? r : BLANK; };
const update = (id, change) => put("teas", id, { ...my(id), ...change });
const settings = () => ({ avoid:[], caffeineUntil:0, people:[], noTimer:false, .../** @type {any} */ (store.settings).main });
const total = t => TeaLogic.total(my(t.id), t.pack);
const inStock = t => !my(t.id).hidden && (!my(t.id).counted || total(t) > 0);
const bags = n => n + (n === 1 ? " bag" : " bags");
const leftText = t => !my(t.id).counted ? "Not counted" : total(t) ? bags(total(t)) + " left" : "Ran out";
const isLow = t => my(t.id).counted && total(t) <= 3;

// ratings: one per person; without names there is a single shared one
const ratingOf = (rec, who) => rec.ratings[who] ?? rec.rating;
const ratingsOf = (rec, people = settings().people) => people.length ? people.map(p => ratingOf(rec, p)) : [rec.rating];
const liked = t => my(t.id).fav || ratingsOf(my(t.id)).some(n => n >= 4);
const average = rec => { const all = ratingsOf(rec).filter(Boolean); return all.length ? all.reduce((a, b) => a + b, 0) / all.length : 0; };
const ratingChange = (rec, who, n) => who ? { ratings:{ ...rec.ratings, [who]:n } } : { rating:n };
// who is having tea now: the phone remembers it, as it is usually the same person
let drinkers = onPhone && Array.isArray(readLocal("tea-who")) ? readLocal("tea-who") : [];
const drinking = () => settings().people.filter(p => drinkers.includes(p));
const setDrinkers = who => { drinkers = who; if (onPhone) writeLocal("tea-who", who); };

// best-before
const bestOf = t => my(t.id).best ?? t.best ?? "";
const daysLeft = t => TeaLogic.daysLeft(bestOf(t));
const useSoon = t => inStock(t) && daysLeft(t) <= 60;
const shortDate = d => new Date(d).toLocaleDateString("en-GB", { day:"numeric", month:"short", year:"numeric" });
const bestText = t => { const n = daysLeft(t); return n < 0 ? "Past best-before" : n === 0 ? "Best before today" : n === 1 ? "Best before tomorrow" : n <= 60 ? `Use within ${n} days` : ""; };

// caffeine cut-off
let anywayUntil = 0; // "Include it today" lasts until 5 in the morning
const pastCaffeine = () => TeaLogic.pastCaffeine(settings().caffeineUntil);
const isLate = () => pastCaffeine() && Date.now() >= anywayUntil;
const tooLate = t => isLate() && !["none", "trace"].includes(t.caffeine);
const allowed = t => TeaLogic.allowed(t, settings().avoid);
const fits = t => inStock(t) && allowed(t) && !tooLate(t);
