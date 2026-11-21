import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const html=fs.readFileSync("index.html","utf8");
const original=fs.readFileSync("Posora-POS.html","utf8");
test("legacy POS remains embedded and JavaScript parses",()=>{
  assert.match(html,/OarkieOS · Offline POS/);
  assert.match(html,/<script type="module" src="\/business-suite.mjs"><\/script>/);
  assert.match(html,/href="\/business-suite.css"/);
  assert.match(html,/script-src 'self' 'unsafe-inline'/);
  assert.match(html,/if\(b.version===1&&Array.isArray\(b.suppliers\)/);
  assert.match(original,/Posora POS · Offline register/);
  const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)];
  let checked=0;
  for(const [,attributes,body] of scripts){
    if(/src\s*=|type\s*=\s*["']?text\/plain/i.test(attributes)) continue;
    new vm.Script(body);
    checked++;
  }
  assert.ok(checked>=2,"Both inline scripts should parse");
});
