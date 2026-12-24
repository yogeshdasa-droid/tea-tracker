"use strict";
// ---------- drinking ----------
const brewPlan = ids => TeaLogic.brewPlan(ids.map(id => BY[id]));
/* First the kettle: nothing is counted and no time runs until you press Start brewing. A timer that is already running goes on. */
let prep = null;
function prepare(ids, mixName, who = drinking()) {
  ids = ids.filter(id => BY[id]); if (!ids.length) return;
  if (prep) endPrep(); // another tea was being prepared: this one instead
  const plan = brewPlan(ids), { people, noTimer:off } = settings(); if (!plan && (!people.length || who.length)) return drink(ids, mixName, 0, who); // cold brew and instant coffee
  if (timer && timer.end <= Date.now()) stopTimer(); // that one was ready
  prep = { ids, mixName, min:plan ? plan.min : 0, who:[...who] };
  const el = $("#prep"); el.hidden = false; floatHere();
  el.innerHTML = `<div class="prep"><b>${plan ? "Ready to brew: " : ""}${esc(mixName || BY[ids[0]].name)}</b>${plan ? `<span class="small">${esc(plan.how)}. ${plan.why}</span>` : ""}</div>
    ${people.length ? `<div class="row" role="group" aria-label="Who is having it?"><span>Who is having it?</span>${people.map(p => `<button class="btn who" data-who="${esc(p)}" aria-pressed="${who.includes(p)}">${esc(p)}</button>`).join("")}<span class="small soft">Pick everyone who wants a cup, one bag each.</span></div>` : ""}
    <div class="row">${plan ? `<label class="tick"><input type="checkbox" data-usetimer${off ? "" : " checked"}> Timer</label><span class="row" id="setmins"${off ? " hidden" : ""}><button class="btn" data-min="-1" aria-label="One minute less">−</button><b id="mins" aria-live="polite">${plan.min} min</b><button class="btn" data-min="1" aria-label="One minute more">+</button></span>` : ""}<button class="btn main" data-brew${people.length && !who.length ? " disabled" : ""}>${plan && !off ? "Start brewing" : "I’m having this"}</button><button class="btn" data-cancel>Cancel</button></div>
    ${plan && timer ? `<p class="small soft" id="replaces"${off ? " hidden" : ""}>A new timer takes the place of the one for ${esc(timer.name)}.</p>` : ""}`;
  focusOn(el, people.length && !who.length ? "[data-who]" : "[data-brew]");
}
function endPrep() { prep = null; $("#prep").hidden = true; $("#prep").innerHTML = ""; }
/* Takes bags off the count, one per cup: single bags first, then a new box is opened. */
function takeBag(id, at, n = 1) {
  const s = { ...my(id) }, t = BY[id]; s.last = Math.max(s.last, at);
  return stamp("teas", id, s.counted ? { ...s, ...TeaLogic.takeBags(s, t.pack, n) } : s);
}
function addForgotten(id, at, bag, who) {
  const entry = newId("d"), undo = remember([["teas", id], ["diary", entry]]);
  commit({ teas:{ [id]:bag ? takeBag(id, at) : stamp("teas", id, { ...my(id), last:Math.max(my(id).last, at) }) }, diary:{ [entry]:stamp("diary", entry, { at, teas:[id], mix:"", who }) } });
  ui.forgot = false; ui.month = monthStart(at); ui.day = null; ui.whose = ""; render(); toast("Added to the history.", undo);
}
/* One cup in the history, and one bag of each tea, for every person having it. */
function drink(ids, mixName, min, who = []) {
  ids = ids.filter(id => BY[id]); if (!ids.length) return;
  const at = Date.now(), entries = (who.length ? who : [""]).map(p => [newId("d"), p]), undo = remember([...ids.map(id => ["teas", id]), ...entries.map(([e]) => ["diary", e])]), patch = { teas:{}, diary:{} };
  for (const [e, p] of entries) patch.diary[e] = stamp("diary", e, { at, teas:ids, mix:mixName || "", who:p });
  const uncounted = ids.some(id => !my(id).counted);
  for (const id of ids) patch.teas[id] = takeBag(id, at, entries.length);
  commit(patch); setDrinkers(onPhone ? who : []); ui.pick = null;
  const before = timer && { end:timer.end, name:timer.name };
  if (min) startTimer(Date.now() + min * 60000, mixName || BY[ids[0]].name);
  refresh();
  toast(uncounted ? "Enjoy! Count your teas to keep track of what’s left." : "Enjoy! " + ids.map(id => BY[id].name + ": " + leftText(BY[id]).toLowerCase()).join(". ") + ".", () => { if (min) { stopTimer(); if (before && before.end > Date.now()) startTimer(before.end, before.name); } undo(); });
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
const showSinging = id => { singing = id; $$("[data-listen]").forEach(b => b.textContent = birdLabel(b.dataset.listen)); };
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
/* The timer is also written down, so it goes on after a restart, an update, or a phone that dropped the page. */
const TIMER = "tea-timer", keepTimer = () => writeLocal(TIMER, timer && { end:timer.end, name:timer.name });
function startTimer(end, name) {
  wakeSound(); hush();
  clearInterval(timer && timer.tick);
  timer = { end, name, rings:0, tick:setInterval(tick, 500) }; keepTimer(); $("#timer").hidden = true; tick(); // hidden, so it is drawn again with its own name
}
function resumeTimer() {
  const t = readLocal(TIMER); if (!t || typeof t.name !== "string" || !(t.end > Date.now() - 6e5) || t.end > Date.now() + 864e5) return; // forgotten after ten minutes
  startTimer(t.end, t.name); addEventListener("pointerdown", wakeSound, { once:true }); // a phone only plays sound after a touch
}
function stopTimer() { if (timer) clearInterval(timer.tick); timer = null; keepTimer(); hush(); $("#timer").hidden = true; document.title = "Tea Tracker"; }
function tick() {
  const left = Math.ceil((timer.end - Date.now()) / 1000), el = $("#timer"), done = left <= 0, clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  if (el.hidden || el.dataset.done !== String(done)) {
    el.dataset.done = done; el.hidden = false; floatHere();
    el.innerHTML = `<span><b id="clock"></b> <span>${esc(timer.name)}</span></span><button class="btn" data-more>+1 min</button><button class="btn" data-stop>${done ? "OK" : "Stop"}</button>`;
  }
  const text = done ? "Your tea is ready!" : clock; if ($("#clock").textContent !== text) $("#clock").textContent = text;
  document.title = done ? "Tea is ready!" : clock + " Tea Tracker";
  if (done && timer.rings < 3 && Date.now() - timer.end >= timer.rings * 18000) { // up to three times
    if (!timer.rings) { timer.song = pickBird(); if (pc) { pc.teaReady(); try { const n = new Notification("Your tea is ready", { body:timer.name, silent:true }); n.onclick = () => pc.show(); } catch {} } if (navigator.vibrate) navigator.vibrate([300, 150, 300]); }
    timer.rings++; playSound(timer.song);
  }
}
