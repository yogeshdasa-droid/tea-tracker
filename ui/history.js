"use strict";
// ---------- History ----------
const weekStart = back => TeaLogic.weekStart(Date.now(), back);
const cups = n => n + (n === 1 ? " cup" : " cups");
const clock = at => new Date(at).toLocaleTimeString("en-GB", { hour:"2-digit", minute:"2-digit" });
const dayName = d => { const n = Math.round((startOfDay(Date.now()) - d) / DAY); return n === 0 ? "Today" : n === 1 ? "Yesterday" : new Date(d).toLocaleDateString("en-GB", { weekday:"long", day:"numeric", month:"long", ...(new Date(d).getFullYear() === new Date().getFullYear() ? {} : { year:"numeric" }) }); };
const localInput = at => new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const drunk = () => live("diary").map(([id, r]) => ({ ...r, id })).sort((a, b) => b.at - a.at); // newest first
const whoSelect = (now, attrs) => `<select ${attrs}><option value="">Who?</option>${[...new Set([...settings().people, now].filter(Boolean))].map(p => `<option${p === now ? " selected" : ""}>${esc(p)}</option>`).join("")}</select>`;
function calendar(month, days, first) {
  const now = Date.now(), d = new Date(month), blanks = (d.getDay() + 6) % 7, length = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), cells = [];
  for (let i = 1; i <= length; i++) {
    const day = +new Date(d.getFullYear(), d.getMonth(), i), n = (days.get(day) || []).length, today = day === startOfDay(now) ? " isnow" : ""; // not "today": that is the layout of the Today page
    cells.push(n ? `<button class="day${today}" data-day="${day}" aria-pressed="${ui.day === day}" aria-label="${esc(dayName(day))}, ${cups(n)}">${i}<b>${cups(n)}</b></button>` : `<span class="day${today}">${i}</span>`);
  }
  return `<div class="cal"><div class="calhead"><button class="btn small" data-month="-1" aria-label="Month before"${month <= monthStart(first) ? " disabled" : ""}>‹</button><h2 aria-live="polite">${d.toLocaleDateString("en-GB", { month:"long", year:"numeric" })}</h2><button class="btn small" data-month="1" aria-label="Month after"${month >= monthStart(now) ? " disabled" : ""}>›</button></div>
    <div class="days">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(x => `<span class="small soft">${x}</span>`).join("")}${"<span></span>".repeat(blanks)}${cells.join("")}</div></div>`;
}
const forgotForm = () => `<form class="forgot block" data-form="cup"><label>Which tea<select name="tea" required><option value="">Choose a tea</option>${shown().sort((a, b) => (a.brand + a.name).localeCompare(b.brand + b.name)).map(t => `<option value="${t.id}">${esc(t.brand)} ${esc(t.name)}</option>`).join("")}</select></label>
  ${settings().people.length ? `<label>Who had it${whoSelect("", 'name="who" required')}</label>` : ""}<label>Day and time<input type="datetime-local" name="at" required value="${localInput(Date.now())}" max="${localInput(Date.now())}"></label>
  <label class="check"><input type="checkbox" name="bag" checked> Take one bag off my count</label><div class="row"><button class="btn main">Add to history</button><button type="button" class="btn" data-forgot>Cancel</button></div></form>`;
function teaLog() {
  const every = drunk(), people = [...new Set([...settings().people, ...every.map(x => x.who)].filter(Boolean))]; if (!people.includes(ui.whose)) ui.whose = "";
  const all = every.filter(x => !ui.whose || x.who === ui.whose), first = all.length ? all[all.length - 1].at : Date.now(), between = (a, b) => all.filter(x => x.at >= a && x.at < b).length;
  const tally = {}, parts = [0, 0, 0, 0], days = new Map();
  for (const x of all) {
    const d = startOfDay(x.at); if (!days.has(d)) days.set(d, []); days.get(d).push(x);
    parts[partOf(x.at)]++; x.teas.forEach(id => { if (BY[id]) tally[id] = (tally[id] || 0) + 1; });
  }
  if (ui.day && !days.has(ui.day)) ui.day = null; // its last cup was removed
  const month = ui.month || monthStart(Date.now()), end = monthStart(month, 1), top = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 5), most = Math.max(...parts, 1);
  const list = [...days].filter(([d]) => ui.day ? d === ui.day : d >= month && d < end);
  main.innerHTML = `<div class="head"><div><h1>Tea history</h1><p class="soft">Every cup is written down with its day and time when you brew it from the app.</p></div>${ui.forgot ? "" : '<button class="btn" data-forgot>Add a cup I forgot</button>'}</div>${ui.forgot ? forgotForm() : ""}${people.length ? `<div class="row" role="group" aria-label="Whose cups">${["", ...people].map(p => `<button class="btn small who" data-whose="${esc(p)}" aria-pressed="${ui.whose === p}">${esc(p) || "Everyone"}</button>`).join("")}</div>` : ""}` + (all.length ? `<div class="facts"><div><b>${cups(between(weekStart(), Infinity))}</b><span>this week</span></div><div><b>${cups(between(weekStart(1), weekStart()))}</b><span>last week</span></div><div><b>${cups(all.length)}</b><span>since ${shortDate(first)}</span></div></div>
  <div class="columns"><section>${calendar(month, days, first)}${ui.day ? '<p class="block-title"><button class="btn small" data-day="">Show the whole month</button></p>' : ""}
  ${list.map(([d, xs]) => `<h2>${dayName(d)} <span class="small soft">${cups(xs.length)}</span></h2><div class="list">${xs.map(x => `<div class="entry"><time class="soft" datetime="${localInput(x.at)}">${clock(x.at)}</time><div>${x.mix ? `<b>${esc(x.mix)}</b><br>` : ""}${x.teas.map(id => BY[id] ? `<button class="link" data-open="${id}">${esc(BY[id].brand)} ${esc(BY[id].name)}</button>` : "A tea you deleted").join(" + ")}</div><div class="row">${people.length ? whoSelect(x.who, `data-whohad="${x.id}" aria-label="Who had it"`) : ""}<button class="btn small" data-deldiary="${x.id}" aria-label="Remove this cup">Remove</button></div></div>`).join("")}</div>`).join("") || '<p class="soft">No tea written down this month yet.</p>'}</section>
  <section><h2>Time of day</h2><div class="list">${PARTS.map(([name, hours], i) => `<div class="entry two"><div>${name} <span class="small soft">${hours}</span><div class="bar"><i style="width:${parts[i] / most * 100}%"></i></div></div><span>${cups(parts[i])}</span></div>`).join("")}</div>
  <h2>What you drink most</h2><div class="list">${top.map(([id, n]) => `<div class="entry two"><button class="link" data-open="${id}">${esc(BY[id].brand)} ${esc(BY[id].name)}</button><span>${cups(n)}</span></div>`).join("")}</div></section></div>` : `<p class="empty">${ui.whose ? `No cups for ${esc(ui.whose)} yet.` : "Nothing here yet. Brew any tea or mix from Today and it’s written down here."}</p>`);
}
const teaHistory = id => {
  const xs = drunk().filter(x => x.teas.includes(id)); if (!xs.length) return "";
  return `<div><h3>When you had it</h3><p class="small soft">${cups(xs.length)} so far.${xs.length > 5 ? " The last five:" : ""}</p>${xs.slice(0, 5).map(x => `<p>${dayName(startOfDay(x.at))}, ${clock(x.at)}${x.who ? `, <b>${esc(x.who)}</b>` : ""}${x.mix ? ` <span class="soft">(${esc(x.mix)})</span>` : ""}</p>`).join("")}</div>`;
};
