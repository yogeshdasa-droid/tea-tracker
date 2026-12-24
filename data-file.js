"use strict";
/* my-teas.json on the disk. The rule here: a change is never dropped, and a good file is never written over with older data.
   - A file that is busy when saving: the change stays in memory and is tried again until it works.
   - A file that is busy when starting: the newest daily copy is shown, and the real file is joined in before anything is written.
   - A damaged file: it is kept next to the real one, and the newest daily copy takes over.
   - Closed while still waiting: everything is left in my-teas.json.tmp and picked up at the next start. */
const fs = require("fs"), path = require("path"), S = require("./store.js"), backup = require("./backup.js");

const BUSY = ["EBUSY", "EPERM", "EACCES", "EMFILE", "ENFILE"]; // a virus scanner or a sync tool can hold a file for a moment
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function readPatiently(file, tries = 15) {
  for (let i = 1; ; i++) try { return fs.readFileSync(file, "utf8"); } catch (err) { if (err.code === "ENOENT" || i >= tries) throw err; nap(200); }
}
/* Writes next to it, makes sure it is really on the disk, then swaps. A crash or a power cut leaves the old file or the new one, never half. */
function writeSafely(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const fd = fs.openSync(file + ".tmp", "w");
  try { fs.writeFileSync(fd, text, "utf8"); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  for (let i = 1; ; i++) try { return fs.renameSync(file + ".tmp", file); } catch (err) { if (!BUSY.includes(err.code) || i >= 5) throw err; nap(40); }
}
function parse(text) {
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== "object" || !raw.teas || typeof raw.teas !== "object") throw new SyntaxError("not our data");
  return raw;
}

/* onChange(store): the data changed by itself, after joining. onSaving(ok): saving started to fail, or works again. */
function openData({ file, backups, read = readPatiently, write = writeSafely, retryMs = 5000, onChange = (_store) => {}, onSaving = (_ok) => {} }) {
  const store = S.empty(), tmp = file + ".tmp";
  let rev = Date.now(), restored = "", unread = false, waiting = false, timer = null;
  const text = () => JSON.stringify(store);
  const keepDamaged = () => { try { fs.copyFileSync(file, file + ".damaged-" + Date.now()); } catch {} };

  function load() {
    try {
      const raw = parse(read(file)), first = path.join(path.dirname(file), "my-teas.version-1.json");
      if (!raw.settings && !fs.existsSync(first)) fs.copyFileSync(file, first);
      S.merge(store, S.clean(raw));
    } catch (err) {
      if (err.code !== "ENOENT") {
        const last = backup.newest(backups), damaged = err instanceof SyntaxError;
        if (last) { S.merge(store, S.clean(last.data)); restored = last.day; }
        if (damaged) { keepDamaged(); if (last) save(); } else { unread = true; later(); }
      }
    }
    pickUp();
  }
  function pickUp() { // what could not be put in place when the app was closed
    let left; try { left = fs.readFileSync(tmp, "utf8"); } catch { return; }
    try { if (S.merge(store, S.clean(parse(left)))) { rev++; save(); } } catch {} // half a file: nothing to use
    if (!waiting) try { fs.rmSync(tmp, { force: true }); } catch {}
  }
  function join() { // the file could not be read at the start; says if it can now
    let raw = null;
    try { raw = parse(read(file, 1)); } catch (err) { if (err instanceof SyntaxError) keepDamaged(); else if (err.code !== "ENOENT") return false; }
    unread = false; restored = "";
    if (raw && S.merge(store, S.clean(raw))) { rev++; onChange(store); }
    return true;
  }
  function later() {
    if (!waiting) { waiting = true; onSaving(false); }
    if (!timer) { timer = setTimeout(save, retryMs); timer.unref(); }
    return false;
  }
  function save() { // says if everything is on the disk now
    clearTimeout(timer); timer = null;
    if (unread && !join()) return later();
    try { write(file, text()); } catch { return later(); }
    if (waiting) { waiting = false; onSaving(true); }
    return true;
  }
  function apply(patch) {
    const changed = S.merge(store, S.clean(patch)); if (changed) rev++;
    return { changed, saved: changed || waiting ? save() : true };
  }
  function flush() { // when quitting: one more try, or leave it for the next start
    if (!waiting || save()) return true;
    clearTimeout(timer); timer = null;
    try { fs.writeFileSync(tmp, text(), "utf8"); return true; } catch { return false; }
  }
  const isEmpty = () => !Object.keys(store.teas).length && !Object.keys(store.diary).length;
  return {
    load, apply, flush,
    get store() { return store; }, get rev() { return rev; }, get restored() { return restored; }, get waiting() { return waiting; }, get unread() { return unread; },
    dailyCopy(day) { if (unread || isEmpty()) return false; try { return backup.daily(backups, text(), day); } catch { return false; } }, // never from an older copy
    safetyCopy() { try { return isEmpty() || backup.beforeLoading(backups, text()); } catch { return false; } },
  };
}
module.exports = { openData, readPatiently, writeSafely };
