import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const html = fs.readFileSync(new URL("../Posora-POS.html", import.meta.url), "utf8");
assert.match(html, /<!doctype html>/i);
assert.match(html, /<title>Posora POS/i);
assert.match(html, /id="app"/);
assert.match(html, /window\.__POSORA_ASSETS__=/);
assert.match(html, /connect-src 'none'/);
assert.doesNotMatch(html, /<script[^>]*\bsrc\s*=|<link[^>]*\bhref\s*=\s*["']https?:/i);

let executable = 0;
for (const [, attrs, source] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)) {
  if (/\btype\s*=\s*["']?text\/plain/i.test(attrs)) continue;
  new vm.Script(source, { filename: "posora-" + (++executable) + ".js" });
}
assert.ok(executable >= 2);
console.log("PASS: Posora POS offline HTML bundle, " + executable + " executable scripts");
