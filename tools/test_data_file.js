// my-teas.json when things go wrong: a busy file, a damaged file, a power cut, closing in the middle.
const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path");
const S = require("../store.js"), backup = require("../backup.js"), { openData, readPatiently, writeSafely } = require("../data-file.js");
const now = Date.now(), tea = (loose, m) => ({ counted:true, loose, m }), busy = () => { throw Object.assign(new Error("busy"), { code:"EBUSY" }); };
function place(t, content) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tea-data-")), file = path.join(dir, "my-teas.json"), backups = path.join(dir, "backups"), told = [], changes = [];
  t.after(() => fs.rmSync(dir, { recursive:true, force:true }));
  if (content !== undefined) fs.writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
  const io = { read:readPatiently, write:writeSafely };
  const open = () => { const d = openData({ file, backups, retryMs:15, read:(f, n) => io.read(f, n), write:(f, x) => io.write(f, x), onSaving:ok => told.push(ok), onChange:() => changes.push(1) }); d.load(); return d; };
  return { dir, file, backups, told, changes, io, open, disk:() => JSON.parse(fs.readFileSync(file, "utf8")), others:re => fs.readdirSync(dir).filter(f => re.test(f)) };
}
const until = async ok => { for (let i = 0; i < 200 && !ok(); i++) await new Promise(r => setTimeout(r, 10)); assert(ok(), "waited too long"); };

test("the first start, saving, and starting again", t => {
  const p = place(t), d = p.open(); assert.deepEqual(d.store, S.empty()); assert.equal(d.waiting, false);
  assert.deepEqual(d.apply({ teas:{ a:tea(5, now) } }), { changed:true, saved:true }); assert.deepEqual(d.apply({ teas:{ a:tea(1, now - 9) } }), { changed:false, saved:true });
  assert.equal(p.open().store.teas.a.loose, 5); assert.deepEqual(p.others(/tmp$/), []);
});
test("a save that fails is tried again and nothing is dropped", async t => {
  const p = place(t), d = p.open(); p.io.write = busy;
  assert.deepEqual(d.apply({ teas:{ a:tea(5, now) } }), { changed:true, saved:false }); assert.equal(d.waiting, true);
  assert.equal(d.apply({ teas:{ a:tea(5, now) } }).saved, false); // sent again by a phone: still not on the disk
  p.io.write = writeSafely; await until(() => !d.waiting); assert.equal(p.disk().teas.a.loose, 5); assert.deepEqual(p.told, [false, true]);
});
test("a failed save goes along with the next one", t => {
  const p = place(t), d = p.open(); p.io.write = busy; d.apply({ teas:{ a:tea(5, now) } }); p.io.write = writeSafely;
  assert.equal(d.apply({ teas:{ b:tea(1, now) } }).saved, true); assert.equal(p.disk().teas.a.loose, 5); assert.equal(p.disk().teas.b.loose, 1);
});
test("closed while it can't save: the next start picks it up", t => {
  const p = place(t, { ...S.empty(), teas:{ a:tea(9, now - 1000) } }), d = p.open(); p.io.write = busy; d.apply({ teas:{ a:tea(8, now) } }); d.flush();
  assert.equal(p.disk().teas.a.loose, 9); p.io.write = writeSafely; assert.equal(p.open().store.teas.a.loose, 8); assert.equal(p.disk().teas.a.loose, 8); assert.deepEqual(p.others(/tmp$/), []);
});
test("a leftover that is older or cut in half changes nothing", t => {
  for (const left of [JSON.stringify({ teas:{ a:tea(1, now - 5000) } }), '{"teas":{"a":{"cou']) {
    const p = place(t, { ...S.empty(), teas:{ a:tea(9, now) } }); fs.writeFileSync(p.file + ".tmp", left);
    assert.equal(p.open().store.teas.a.loose, 9); assert.deepEqual(p.others(/tmp$/), []);
  }
});
test("a file that is busy at the start is never written over with the older copy", async t => {
  const p = place(t, { ...S.empty(), teas:{ a:tea(3, now - 100), b:tea(7, now - 100) }, diary:{ d1:{ at:now, teas:["a"], m:now - 100 } } });
  backup.daily(p.backups, JSON.stringify({ ...S.empty(), teas:{ a:tea(9, now - 9e7) } }), "2026-01-01");
  p.io.read = busy; const d = p.open(); assert.equal(d.store.teas.a.loose, 9); assert.equal(d.unread, true); assert.equal(d.restored, "2026-01-01");
  assert.equal(d.apply({ teas:{ c:tea(1, now) } }).saved, false); assert.equal(p.disk().teas.b.loose, 7); assert.equal(d.dailyCopy("2026-01-02"), false);
  p.io.read = readPatiently; await until(() => !d.waiting); assert.deepEqual(["a", "b", "c"].map(x => p.disk().teas[x].loose), [3, 7, 1]); assert(p.disk().diary.d1); assert.equal(p.changes.length, 1); assert.deepEqual(p.others(/damaged/), []);
});
test("busy at the start and closed right away: both the file and the change survive", t => {
  const p = place(t, { ...S.empty(), teas:{ a:tea(3, now - 100) } }); p.io.read = busy; const d = p.open(); d.apply({ teas:{ c:tea(1, now) } }); d.flush();
  assert.equal(p.disk().teas.a.loose, 3); p.io.read = readPatiently; const again = p.open(); assert.equal(again.store.teas.a.loose, 3); assert.equal(again.store.teas.c.loose, 1);
});
test("a damaged file is kept and the newest good copy takes over", t => {
  for (const bad of ["", "\0\0\0\0\0\0", '{"teas":', "[]", "{}", "null"]) {
    const p = place(t, bad); backup.daily(p.backups, JSON.stringify({ ...S.empty(), teas:{ a:tea(4, now) } }), "2026-01-01");
    const d = p.open(); assert.equal(d.store.teas.a.loose, 4, JSON.stringify(bad)); assert.equal(d.restored, "2026-01-01"); assert.equal(p.disk().teas.a.loose, 4); assert.equal(p.others(/damaged/).length, 1);
  }
});
test("a version 1.0 file is kept as it was", t => {
  const old = { teas:{ a:{ counted:true, loose:2 } }, avoid:["caffeine"] }, p = place(t, old), d = p.open(); assert.equal(d.store.teas.a.loose, 2); assert.deepEqual(d.store.settings.main.avoid, ["caffeine"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(p.dir, "my-teas.version-1.json"), "utf8")), old);
});
test("copies: one a day, none of an empty app, and one before loading a backup", t => {
  const p = place(t), d = p.open(); assert.equal(d.dailyCopy("2026-01-01"), false); assert.equal(d.safetyCopy(), true); assert.equal(fs.existsSync(p.backups), false);
  d.apply({ teas:{ a:tea(5, now) } }); assert.equal(d.dailyCopy("2026-01-01"), true); assert.equal(d.dailyCopy("2026-01-01"), false); assert.equal(d.safetyCopy(), true); assert.equal(fs.readdirSync(p.backups).length, 2);
});
