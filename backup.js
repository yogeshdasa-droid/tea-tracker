"use strict";
/* A copy of the saved data for every day the app is used, so a damaged file or a mistake is never the end.
   Only files with our own name pattern are ever counted, read or cleared away. */
const fs = require("fs"), path = require("path");
const NAME = /^my-teas-(\d{4}-\d\d-\d\d)\.json$/;

function list(dir) { // the days, newest first
  try { return fs.readdirSync(dir).map(f => (f.match(NAME) || [])[1]).filter(Boolean).sort().reverse(); } catch { return []; }
}
const file = (dir, day) => path.join(dir, `my-teas-${day}.json`);
/* Keeps today's copy if there is none yet. Says if it made one. */
function daily(dir, text, day, keep = 30) {
  if (fs.existsSync(file(dir, day))) return false;
  fs.mkdirSync(dir, { recursive:true });
  fs.writeFileSync(file(dir, day) + ".tmp", text, "utf8"); fs.renameSync(file(dir, day) + ".tmp", file(dir, day));
  for (const old of list(dir).slice(keep)) try { fs.unlinkSync(file(dir, old)); } catch {}
  return true;
}
/* The newest copy that can still be read: { day, data }, or null. */
function newest(dir) {
  for (const day of list(dir)) try { const data = JSON.parse(fs.readFileSync(file(dir, day), "utf8")); if (data && data.teas) return { day, data }; } catch {}
  return null;
}
/* How it was just before a backup is loaded over it. The last ten are kept; they have their own name, so they never push out a daily copy. */
const BEFORE = /^before-loading-[\d-]+\.json$/;
function beforeLoading(dir, text, now = new Date(), keep = 10) {
  fs.mkdirSync(dir, { recursive:true });
  const name = `before-loading-${now.toISOString().slice(0, 23).replace(/\D/g, "-")}.json`;
  fs.writeFileSync(path.join(dir, name), text, "utf8");
  for (const old of fs.readdirSync(dir).filter(f => BEFORE.test(f)).sort().reverse().slice(keep)) try { fs.unlinkSync(path.join(dir, old)); } catch {}
  return true;
}
module.exports = { daily, list, newest, beforeLoading };
