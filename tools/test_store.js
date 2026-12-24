// Run with: node tools/test_store.js   Checks saving, merging and the phone server.
const assert = require("assert"), path = require("path"), S = require("../store.js"), phone = require("../phone-server.js"), backup = require("../backup.js"), fs = require("fs"), os = require("os");
const now = Date.now();
// version 1.0 data still loads
const v1 = S.clean({ teas:{ "yogi-rose":{ counted:true, boxes:0, loose:2, notes:"hi", rating:4, fav:true, last:5 } }, avoid:["caffeine", "pennyroyal"] });
assert.equal(v1.teas["yogi-rose"].loose, 2); assert.equal(v1.teas["yogi-rose"].best, null); assert.deepEqual(v1.settings.main.avoid, ["caffeine"]);
// newest wins, in any order; deleted things stay deleted
const rec = (loose, m) => S.clean({ teas:{ a:{ counted:true, loose, m } } }), a = rec(1, 10), b = rec(2, 20), c = S.clean({ mixes:{ x:{ gone:true, m:30 } } });
assert(S.merge(a, b)); assert.equal(a.teas.a.loose, 2); assert(!S.merge(a, rec(9, 15))); assert.equal(a.teas.a.loose, 2);
S.merge(a, c); assert(!S.merge(a, S.clean({ mixes:{ x:{ name:"n", teas:["a", "b"], m:25 } } }))); assert(a.mixes.x.gone);
// bad input is cleaned: clock in the future, odd ids, pictures that aren't pictures, caffeine at night
const bad = S.clean({ teas:{ a:{ m:9e13, photo:"javascript:alert(1)", best:"2026-99-99" }, "__proto__":{ loose:1 }, 'x"y':{ loose:1 } }, custom:{ t:{ name:"T", caffeine:"high", moods:{ night:3, energy:2 } }, u:{ name:" " } }, settings:{ main:{ caffeineUntil:99 } } });
assert(bad.teas.a.m <= now + 61000 + 1000 && bad.teas.a.photo === "" && bad.teas.a.best === ""); assert.deepEqual(Object.keys(bad.teas), ["a"]);
assert.deepEqual(bad.custom.t.moods, { energy:2 }); assert(!bad.custom.u); assert.equal(bad.settings.main.caffeineUntil, 22);
// who had it, and the people of the house
const w = S.clean({ diary:{ d:{ at:now, teas:["a"], who:" W " }, e:{ at:now, teas:["a"], who:{} } }, settings:{ main:{ noTimer:1, people:["W", "W", " F ", 3, ""] } } });
assert.equal(w.diary.d.who, "W"); assert.equal(w.diary.e.who, ""); assert.deepEqual(w.settings.main.people, ["W", "F"]); assert.equal(w.settings.main.noTimer, true);
// stars per person, next to the shared ones from before 1.6
const st = S.clean({ teas:{ a:{ rating:3, ratings:{ W:9, " F ":2, "":4, G:"x" } }, b:{ ratings:"no" } }, mixes:{ x:{ name:"n", teas:["a", "b"], ratings:{ W:4 } } }, diary:{ d:{ at:now, teas:["a"], asked:1 } } });
assert.deepEqual(st.teas.a.ratings, { W:5, F:2, G:0 }); assert.equal(st.teas.a.rating, 3); assert.deepEqual(st.teas.b.ratings, {}); assert.deepEqual(st.mixes.x.ratings, { W:4 }); assert.equal(st.diary.d.asked, true); assert.equal(w.diary.d.asked, false);
// best-before dates as printed on packs
for (const [text, want] of Object.entries({ "15.03.2028":"2028-03-15", "15/3/28":"2028-03-15", "03/2028":"2028-03-31", "3 28":"2028-03-31", "2/28":"2028-02-29", "MAR 2028":"2028-03-31", "15 mar 28":"2028-03-15", "Best before: 31 DIC 2027":"2027-12-31", "2028-03-15":"2028-03-15", "2028/03":"2028-03-31",
  "150328":"2028-03-15", "032028":"2028-03-31", "15032028":"2028-03-15", "0328":"2028-03-31", "":"", "tea":"", "31.02.2028":"", "13/2028":"", "15.13.28":"", "5":"", "1.2.3.4":"", "00/28":"" })) assert.equal(S.readDate(text), want, text);
// daily copies: one a day, 30 kept, other files left alone, a damaged copy is passed over
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tea-")), day = i => new Date(Date.UTC(2027, 0, i)).toISOString().slice(0, 10);
fs.writeFileSync(path.join(dir, "mine.json"), "x"); assert.equal(backup.newest(dir), null);
for (let i = 1; i <= 35; i++) assert(backup.daily(dir, JSON.stringify({ teas:{}, i }), day(i))); assert(!backup.daily(dir, "{}", day(35)));
assert.equal(backup.list(dir).length, 30); assert.equal(backup.newest(dir).data.i, 35); assert(fs.existsSync(path.join(dir, "mine.json")));
fs.writeFileSync(path.join(dir, `my-teas-${day(35)}.json`), "{half"); assert.equal(backup.newest(dir).day, day(34)); assert.deepEqual(backup.list(path.join(dir, "no")), []); fs.rmSync(dir, { recursive:true });
for (const x of [null, 5, "x", [], { teas:[1, null] }]) S.clean(x);
// a phone whose clock is five minutes slow: its change is still the newest, on the phone and on the PC
{
  const pc = S.clean({ teas:{ a:{ counted:true, loose:9, m:now } } }), slow = now - 3e5, onPhone = S.clean(pc, Infinity); assert.equal(onPhone.teas.a.m, now); assert(S.clean(pc, slow + 6e4).teas.a.m < now);
  const edit = S.clean({ teas:{ a:{ ...onPhone.teas.a, loose:8, m:Math.max(slow, onPhone.teas.a.m + 1) } } }); assert(S.merge(pc, edit)); assert.equal(pc.teas.a.loose, 8);
}
// before loading a backup: ten copies kept, and never counted as a daily one
const safe = fs.mkdtempSync(path.join(os.tmpdir(), "tea-")); backup.daily(safe, "{}", day(1)); for (let i = 0; i < 12; i++) backup.beforeLoading(safe, "{}", new Date(now + i * 1000));
assert.equal(fs.readdirSync(safe).filter(f => f.startsWith("before-loading-")).length, 10); assert.deepEqual(backup.list(safe), [day(1)]); fs.rmSync(safe, { recursive:true });
(async () => {
  const store = S.empty(), key = "a".repeat(32); let rev = 1, blocked = false;
  const srv = await phone.start({ root:path.join(__dirname, ".."), port:0, key, getStore:() => store, getRev:() => rev, apply:p => { if (blocked) throw Error("busy"); if (S.merge(store, S.clean(p))) rev++; } });
  const u = "http://127.0.0.1:" + srv.address().port, get = (p, h) => fetch(u + p, { headers:h }).then(r => r.status), h = { "X-Tea-Key":key };
  assert.deepEqual(await Promise.all([get("/"), get("/ui/app.js"), get("/store.js"), get("/product-images/qi-white.jpg"), get("/main.js"), get("/package.json"), get("/..%2fpackage.json"), get("/images/../main.js"), get("/data-file.js"), get("/ui/tsconfig.json"), get("/rev"), get("/rev", { "X-Tea-Key":"b".repeat(32) }), get("/rev", h)]), [200,200,200,200,404,404,404,404,404,404,403,403,200]);
  const post = (body, head) => fetch(u + "/sync", { method:"POST", headers:head, body });
  assert.equal((await post("{}", {})).status, 403); assert.equal((await post("nope", h)).status, 400);
  const d = await (await post(JSON.stringify({ teas:{ a:{ counted:true, loose:4, m:now } } }), h)).json(); assert.equal(d.store.teas.a.loose, 4); assert.equal(d.rev, 2);
  // everything the page asks for is served to the phone and packed into the installer
  const root = path.join(__dirname, ".."), wants = [...fs.readFileSync(path.join(root, "index.html"), "utf8").matchAll(/(?:src|href)="([a-z][^":]*)"/g)].map(m => m[1]), packed = require("../package.json").build.files;
  assert(wants.length > 12); for (const f of wants) { assert.equal(await get("/" + f), 200, f); assert(packed.some(p => path.matchesGlob(f, p)), f + " is not packed"); }
  for (const m of fs.readFileSync(path.join(root, "main.js"), "utf8").matchAll(/require\("\.\/(.+?)"\)/g)) assert(packed.includes(m[1]), m[1] + " is not packed");
  // a second visit downloads nothing again
  const first = await fetch(u + "/data/birds.js"), tag = first.headers.get("etag"); assert(tag); assert.equal(await get("/data/birds.js", { "If-None-Match":tag }), 304); assert.equal(await get("/data/teas.js", { "If-None-Match":tag }), 200);
  // the PC can't write: the phone hears about it, keeps its change, and sending it again works
  blocked = true; const later = JSON.stringify({ teas:{ a:{ counted:true, loose:3, m:now + 5 } } }); assert.equal((await post(later, h)).status, 503); blocked = false; assert.equal((await post(later, h)).status, 200);
  srv.close(); srv.closeAllConnections(); console.log("Store and phone server: all good");
})().catch(e => { console.error(e); process.exit(1); });
