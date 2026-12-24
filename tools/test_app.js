// Run with: npm run test:app   Opens the real app off-screen, with its own throwaway data, and uses it like a person would.
// The parts don't depend on each other, so they run at the same time.
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("node:assert/strict");
const PARTS = ["screens", "brewing", "saving", "phone"];

if (!process.versions.electron) {
  const { spawn } = require("child_process"), electron = /** @type {any} */ (require("electron"));
  Promise.all(PARTS.map(part => new Promise(done => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tea-app-")), env = { ...process.env, TEA_TRACKER_DATA:dir }; delete env.ELECTRON_RUN_AS_NODE;
    const run = spawn(electron, [__filename, part], { env }), said = []; for (const s of [run.stdout, run.stderr]) s.on("data", x => said.push(x));
    const limit = setTimeout(() => { said.push("took longer than a minute\n"); run.kill(); }, 60000);
    run.on("close", code => { clearTimeout(limit); try { fs.rmSync(dir, { recursive:true, force:true, maxRetries:5 }); } catch {} console.log(`${code === 0 ? "ok    " : "FAILED"} ${part}`); if (code !== 0) console.log(Buffer.concat(said.map(x => Buffer.from(x))).toString()); done(code === 0); });
  }))).then(all => process.exit(all.every(Boolean) ? 0 : 1));
} else {
  const { app, BrowserWindow } = require("electron"), S = require("../store.js"), phone = require("../phone-server.js");
  const part = process.argv[2], dir = process.env.TEA_TRACKER_DATA, file = path.join(dir, "my-teas.json"), now = Date.now(), problems = [];
  const sleep = ms => new Promise(r => setTimeout(r, ms)), disk = () => S.clean(JSON.parse(fs.readFileSync(file, "utf8")));
  const until = async (ok, what) => { for (let i = 0; i < 150; i++) { if (await ok()) return; await sleep(60); } throw new Error("waited too long for: " + what); };
  const tea = (boxes, loose, more) => ({ counted:true, boxes, loose, m:now - 1e6, ...more });
  fs.writeFileSync(path.join(dir, "window.json"), '{"keepRunning":false,"told":true}');
  fs.writeFileSync(file, JSON.stringify({ ...S.empty(), settings:{ main:{ people:["A", "B"], m:1 } }, diary:{ d1:{ at:now - 6e4, teas:["yogi-rose"], who:"A", m:1 } },
    teas:{ "yogi-rose":tea(1, 1, { best:"2028-03-31" }), "hb-peppermint":tea(0, 1), "hb-nettle":tea(0, 9), "yogi-breathe-deep":tea(1, 0), "tipson-matcha":tea(0, 0) } }));
  BrowserWindow.prototype.show = function () { this.setPosition(-5000, 0); this.showInactive(); }; BrowserWindow.prototype.focus = function () {}; // out of the way of whoever is at the PC

  const watch = w => w.webContents.on("console-message", e => { if (e.level === "error") problems.push(e.message); });
  const use = w => {
    const js = code => w.webContents.executeJavaScript(`(async () => { ${code} })()`, true);
    return { js, click:sel => js(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error("not there: " + ${JSON.stringify(sel)}); e.click();`), text:sel => js(`const e = document.querySelector(${JSON.stringify(sel)}); return e && !e.closest("[hidden]") ? e.textContent : null;`),
      type:async (sel, text) => { await js(`const e = document.querySelector(${JSON.stringify(sel)}); e.focus(); e.select();`); w.webContents.insertText(text); await sleep(80); },
      key:async (keyCode, modifiers = []) => { w.webContents.sendInputEvent({ type:"keyDown", keyCode, modifiers }); w.webContents.sendInputEvent({ type:"keyUp", keyCode, modifiers }); await sleep(150); } };
  };
  const tests = {
    async screens(w, { js, click, text, type, key }) {
      for (const [width, height] of [[1700, 950], [1200, 800], [1000, 700], [420, 800]]) {
        w.setContentSize(width, height); await sleep(120);
        for (const what of ['go("today")', 'go("shelf")', 'ui.panel = true; render()', 'ui.panel = false; ui.mode = "count"; render()', 'ui.mode = "dates"; render()', 'ui.mode = ""; go("history")', 'ui.forgot = true; render()', 'ui.forgot = false; go("shop")', 'go("settings")', 'go("today"); ui.kind = "mix"; ui.pick = null; render()', 'ui.kind = "one"; ui.pick = null; render()', 'openTea("yogi-rose")', "sheet.close(); teaForm()", "sheet.close()"]) {
          await js(what); const wide = await js("return [document.documentElement.scrollWidth - document.documentElement.clientWidth, sheet.open ? sheet.scrollWidth - sheet.clientWidth : 0]"); assert.deepEqual(wide, [0, 0], `${what} is too wide at ${width}`);
        }
      }
      w.setContentSize(1300, 850); await sleep(300); await js('go("history")');
      assert.equal(await js('return getComputedStyle(document.querySelector(".day.isnow")).display'), "block"); // was squashed by the layout of the Today page
      if (w.webContents.isFocused()) { await key("2", ["control"]); assert.equal(await js("return ui.tab"), "shelf"); await key("1", ["control"]); assert.equal(await js("return ui.tab"), "today"); }
      await js('openTea("yogi-rose"); sheet.close(); document.body.dispatchEvent(new KeyboardEvent("keydown", { key:"f", ctrlKey:true, bubbles:true })); sheet.dispatchEvent(new Event("close"))'); assert.equal(await js("return document.activeElement.id"), "q");
      await type("#q", "mint"); const n = await js('return document.querySelectorAll("#results [data-open]").length'); assert(n > 0 && n < 55); assert.match(await text(".active"), new RegExp(`^${n} of 55 teas`));
      await click('[data-stock="low"]'); await click('[data-unfilter="q"]'); assert.equal(await js("return ui.q + ui.stock"), "low"); await click('[data-unfilter="stock"]'); assert.equal(await js('return document.querySelectorAll("#results [data-open]").length'), 55);
      await click('[data-mode="count"]'); await js('document.querySelector("input[data-field]").focus(); document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key:"Enter", bubbles:true }))'); assert.equal(await js('return [...document.querySelectorAll("input[data-field]")].indexOf(document.activeElement)'), 1);
    },
    async brewing(w, { js, click, text, type }) {
      await js('openTea("yogi-rose")'); await click("#sheet [data-drink]"); await click('#prep [data-who="A"]'); await click("[data-brew]");
      assert.match(await text("#timer"), /Rose/); assert.equal(disk().teas["yogi-rose"].loose, 0); assert.equal(Object.keys(disk().diary).length, 2);
      await js('openTea("yogi-breathe-deep")'); await click("#sheet [data-drink]"); assert.match(await text("#replaces"), /Rose/); await click("[data-cancel]"); // changed my mind: the first timer goes on
      assert.equal(await text("#prep b"), null); assert.match(await text("#timer"), /Rose/);
      await click("#sheet [data-drink]"); await click('#prep [data-who="A"]'); await click('#prep [data-who="B"]'); await click("[data-brew]"); assert.match(await text("#timer"), /Breathe/); assert.deepEqual([disk().teas["yogi-breathe-deep"].boxes, disk().teas["yogi-breathe-deep"].loose], [0, 15]);
      await click("#toast button"); assert.match(await text("#timer"), /Rose/); assert.equal(disk().teas["yogi-breathe-deep"].boxes, 1); // Undo also brings the first timer back
      const end = await js("return timer.end"); w.webContents.reload(); await until(() => js('return typeof timer !== "undefined" && !!timer').catch(() => false), "the timer after a restart"); assert.equal(await js("return timer.end"), end);
      await js("timer.end = Date.now() - 1; tick()"); assert.match(await text("#timer"), /ready/i); await click("#timer [data-stop]"); assert.equal(await js('return localStorage.getItem("tea-timer")'), "null");
      await js('prepare(["yogi-rose"], ""); prepare(["london-nootropics-mojo"], "", ["A"])'); assert.equal(await text("#prep b"), null); // instant coffee has nothing to prepare
      // the best-before date and the notes
      const best = () => disk().teas["yogi-rose"].best; await js('openTea("yogi-rose")');
      await type("#best", "31.02"); await js("document.activeElement.blur()"); assert.equal(best(), "2028-03-31"); assert.equal(await text("#sheet [data-echo]"), "Not a date");
      await type("#best", "04/2029"); await js("document.activeElement.blur()"); assert.equal(best(), "2029-04-30");
      await click("#sheet [data-nodate]"); assert.equal(best(), ""); await js("sheet.close()"); await sleep(100); assert.equal(best(), ""); await js('openTea("yogi-rose")');
      await type("#best", "05/2029"); await type("#notes", "With honey"); await js("sheet.close()"); await until(() => disk().teas["yogi-rose"].notes === "With honey", "the notes"); assert.equal(best(), "2029-05-31");
    },
    async saving(w, { js, click, text }) {
      fs.chmodSync(file, 0o444); await js('update("hb-nettle", { loose:4 })'); assert.match(await text("#offline"), /busy/); assert.equal(disk().teas["hb-nettle"].loose, 9);
      await js('update("hb-peppermint", { loose:0 })'); fs.chmodSync(file, 0o666); await until(async () => await text("#offline") === null, "saving to work again"); assert.equal(disk().teas["hb-nettle"].loose, 4); assert.equal(disk().teas["hb-peppermint"].loose, 0);
      // loading a backup asks first and keeps a copy
      const load = 'askToLoad(TeaStore.clean({ teas:{ "yogi-rose":{ counted:true, loose:7, m:5 } } }), "old.json")', copies = () => fs.readdirSync(path.join(dir, "backups")).filter(f => f.startsWith("before-loading-"));
      await js(load); assert.match(await text("#sheet"), /1 tea counted, 0 cups/); await click("#sheet .row [data-close]"); await sleep(200); assert.equal(disk().teas["hb-nettle"].loose, 4); assert.deepEqual(copies(), []);
      await js(load); await click("[data-yes]"); await until(() => disk().teas["yogi-rose"].loose === 7, "the backup"); assert(disk().teas["hb-nettle"].gone); assert.equal(copies().length, 1);
      await until(() => js('return document.querySelector("#toast").classList.contains("show")'), "Undo"); await click("#toast button"); assert.equal(disk().teas["hb-nettle"].loose, 4);
      assert.equal(await js('return Notification.permission'), "granted"); assert.equal((await js('return (await navigator.permissions.query({ name:"geolocation" })).state')), "denied");
    },
    async phone() {
      const pc = S.clean({ teas:{ "hb-nettle":tea(0, 9) } }), key = "c".repeat(32); let rev = 1, blocked = false;
      const server = await phone.start({ root:path.join(__dirname, ".."), port:0, key, getStore:() => pc, getRev:() => rev, apply:p => { if (blocked) throw Error("busy"); if (S.merge(pc, S.clean(p))) rev++; } });
      const w = new BrowserWindow({ width:420, height:800, x:-5000, y:0, show:false }); watch(w); const { js, text } = use(w), left = () => js('return my("hb-nettle").loose');
      await w.loadURL(`http://127.0.0.1:${/** @type {any} */ (server.address()).port}/#k=${key}`); await until(async () => await left() === 9, "the first look at the PC");
      for (const minutes of [-5, 5]) { // a clock that is slow, then fast
        await js(`window.realNow ||= Date.now.bind(Date); Date.now = () => realNow() + ${minutes * 60000}`);
        S.merge(pc, { teas:{ "hb-nettle":{ ...pc.teas["hb-nettle"], loose:6, m:Math.max(Date.now(), pc.teas["hb-nettle"].m + 1) } } }); rev++; await js("await phoneSync()"); assert.equal(await left(), 6, `PC to phone, ${minutes} min`);
        await js('update("hb-nettle", { loose:5 })'); await until(() => pc.teas["hb-nettle"].loose === 5, `phone to PC, ${minutes} min`);
        S.merge(pc, { teas:{ "hb-nettle":{ ...pc.teas["hb-nettle"], loose:2, m:Math.max(Date.now(), pc.teas["hb-nettle"].m + 1) } } }); rev++; await js("await phoneSync()"); assert.equal(await left(), 2, `PC to phone again, ${minutes} min`);
      }
      const clean = problems.splice(0); assert.deepEqual(clean, []);
      blocked = true; await js('update("hb-nettle", { loose:1 })'); await until(async () => /can’t save/.test(await text("#offline") || ""), "the message"); blocked = false; await until(() => pc.teas["hb-nettle"].loose === 1, "sending it again"); problems.length = 0; // the refused request is logged as an error, as it should be
      server.close(); server.closeAllConnections(); w.destroy();
    },
  };
  let begun = false;
  app.on("browser-window-created", (_e, w) => {
    if (begun) return; begun = true; w.setSkipTaskbar(true); watch(w);
    w.webContents.once("did-finish-load", async () => {
      let code = 0;
      try { await sleep(300); await tests[part](w, use(w)); assert.deepEqual(problems, []); } catch (err) { code = 1; console.log(err, problems); }
      app.exit(code);
    });
  });
  require("../main.js");
}
