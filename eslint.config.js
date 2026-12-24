"use strict";
const js = require("@eslint/js"), globals = require("globals");
const rules = { ...js.configs.recommended.rules, "no-empty":["error", { allowEmptyCatch:true }], "no-unused-vars":["error", { argsIgnorePattern:"^_", caughtErrors:"none" }], eqeqeq:["error", "smart"], "no-var":"error", "prefer-const":["error", { destructuring:"all" }], "no-eval":"error", "no-implied-eval":"error" };

/* The files in ui/ are plain scripts that share their top-level names, which ESLint can't follow from file to file.
   Unknown names there are found by the typecheck instead (ui/tsconfig.json). */
const shared = { ...rules, "no-undef":"off", "prefer-const":"off", "no-unused-vars":["error", { vars:"local", argsIgnorePattern:"^_", caughtErrors:"none" }] };

module.exports = [
  { ignores:["node_modules/", "dist/", "bin/", "Pictures/", "data/birds.js"] },
  { files:["*.js", "tools/*.js"], languageOptions:{ ecmaVersion:2024, sourceType:"commonjs", globals:{ ...globals.node, window:"writable" } }, rules },
  { files:["ui/*.js", "data/*.js"], languageOptions:{ ecmaVersion:2024, sourceType:"script", globals:globals.browser }, rules:shared },
];
