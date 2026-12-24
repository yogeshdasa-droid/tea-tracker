"use strict";
// ---------- Settings ----------
const hours = [["0", "any time"], ...[12,13,14,15,16,17,18,19,20,21].map(h => [h, h + ":00"])];
const KEYS = [["Ctrl 1", "Today"], ["Ctrl 2", "Shelf"], ["Ctrl 3", "History"], ["Ctrl 4", "Shopping"], ["Ctrl ,", "Settings"], ["Ctrl F", "Search the shelf"], ["Ctrl +", "Bigger, Ctrl − smaller, Ctrl 0 normal"], ["Esc", "Close a tea"]];
function settingsView() {
  const s = settings(), where = pc ? "Everything is saved on this computer and stays there when the app updates." : onPhone ? "Everything is saved on your PC." : "Everything is saved in this browser on this computer.";
  main.innerHTML = `<h1>Settings</h1><div class="setgrid">
  <section class="box"><h2>What to suggest</h2><fieldset class="avoid"><legend>Leave out teas and mixes with</legend>${Object.entries(AVOID).map(([k, v]) => `<label><input type="checkbox" data-avoid="${k}" ${s.avoid.includes(k) ? "checked" : ""}>${v[0]}</label>`).join("")}</fieldset>
    <label class="row">Suggest caffeine until <select data-until>${optionList(hours, s.caffeineUntil)}</select></label></section>
  <section class="box"><h2>Who drinks tea here?</h2><p class="small soft">${s.people.length ? "The app asks who is having each tea, and each of you has your own ratings." : "Add names or letters. The app then asks who is having each tea, and each of you gets your own ratings."}</p>${s.people.length ? `<div class="row">${s.people.map(p => `<span class="person">${esc(p)} <button class="link small" data-unperson="${esc(p)}" aria-label="Remove ${esc(p)}">Remove</button></span>`).join("")}</div>` : ""}
    ${s.people.length < 6 ? '<form class="row" data-form="person"><input name="person" maxlength="20" required placeholder="Name" aria-label="Name"><button class="btn">Add</button></form>' : ""}</section>
  <section class="box"><h2>When the tea is ready</h2><p class="small soft">One of these sings for ${SONG} seconds. Press to listen.</p><div class="row">${Object.keys(window.BIRDS).map(id => `<button class="btn small" data-listen="${id}">${birdLabel(id)}</button>`).join("")}</div></section>
  <section class="box"><h2>Backup</h2><p class="small soft">${where} ${pc ? `A copy is also made by itself every day${info.lastBackup ? `, the latest on ${shortDate(info.lastBackup + "T12:00")}` : ""}, and the last 30 are kept. Loading a backup first keeps a copy of how it is now. Now and then, download one to keep somewhere else.` : "Download a backup now and then."}</p><div class="row"><button class="btn" data-export>Download backup</button><button class="btn" data-import>Load backup</button>${pc ? '<button class="btn" data-backups>Show the copies</button>' : ""}<input type="file" id="file" accept=".json,application/json" hidden></div></section>
  ${pc ? `<section class="box"><h2>Use it on your phone</h2><div id="phonebox" class="prose">${phoneBox()}</div></section><section class="box"><h2>When I close the window</h2><label class="tick"><input type="checkbox" data-keeprunning${info.keepRunning ? " checked" : ""}> Keep running next to the clock</label><p class="small soft">The timer keeps going and the phone stays connected. To stop it completely, right-click the cup next to the clock and choose Quit.</p></section><section class="box"><h2>Keyboard</h2><dl class="keys">${KEYS.map(([k, what]) => `<dt>${k.split(" ").map(x => `<kbd>${x}</kbd>`).join(" ")}</dt><dd>${what}</dd>`).join("")}</dl></section><section class="box"><h2>Version</h2><p id="version">${versionText()}</p><div class="row"><button class="btn" data-check>Check for updates</button></div></section>` : ""}</div>
  <p class="small soft credits">Bird recordings: “Réveil des oiseaux” by Joseph Sardin (CC0), and “Common Blackbird XC553259” by Marie-Lan Taÿ Pamart, shortened (CC BY-SA 4.0, creativecommons.org/licenses/by-sa/4.0). Both from Wikimedia Commons.</p>`;
}
function phoneBox() {
  const p = ui.phone;
  return `<p class="small soft">Your phone can show and change everything here while it’s on the same Wi-Fi and Tea Tracker is running on this PC. Nothing goes through the internet.</p>
  ${!p ? "<p>Loading…</p>" : !p.on ? `${p.error ? `<div class="warn">${esc(p.error)}</div>` : ""}<p class="small soft">Windows may ask for permission the first time. Allow it on <b>private networks</b>.</p><p><button class="btn main" data-phone="on">Turn on</button></p>`
  : (p.links.length ? `<ol><li>Connect the phone to your home Wi-Fi.</li><li>Scan this code with its camera and open the link.</li><li>In the browser menu, choose “Add to Home screen” to keep it as an icon.</li></ol>
    <div class="qrs">${p.links.map((l, i) => `<figure><img src="${l.qr}" alt="QR code for the phone" width="260" height="260">${p.links.length > 1 ? `<figcaption class="small">${i ? "If the first doesn’t work, try this one" : "Try this one first"}</figcaption>` : ""}</figure>`).join("")}</div>` : `<div class="warn">This PC isn’t connected to a home network right now. Connect it, then come back to this page.</div>`) +
    `<p class="small soft">Only show the code to people you trust: anyone on your Wi-Fi who has it can change your teas. If the phone stops connecting, scan the code again, as the PC’s address can change. In a shop, use “Copy the list” or its QR code from the Shopping list.</p>
    <p class="row"><button class="btn" data-phone="off">Turn off</button><button class="btn" data-phone="new-key">Make a new code</button></p>`}`;
}
async function phoneDo(what) { ui.phone = await pc.phone(what); if ($("#phonebox")) $("#phonebox").innerHTML = phoneBox(); }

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
