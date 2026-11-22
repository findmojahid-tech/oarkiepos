import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const workspace=fs.readFileSync("index.html","utf8");
const pos=fs.readFileSync("pos.html","utf8");
const original=fs.readFileSync("Posora-POS.html","utf8");
test("OarkieOS homepage is a visible business workspace",()=>{
  assert.match(workspace,/<html lang="en" data-oarkie-workspace="1"/);
  assert.match(workspace,/Business Workspace/);
  assert.match(workspace,/src="\/business-suite.mjs"/);
  assert.match(workspace,/href="\/pos.html"/);
  assert.match(workspace,/manifest.webmanifest/);
});
test("full original POS is preserved behind the POS counter route",()=>{
  assert.match(pos,/OarkieOS · Offline POS/);
  assert.match(pos,/<script type="module" src="\/business-suite.mjs"><\/script>/);
  assert.match(pos,/script-src 'self' 'unsafe-inline'/);
  assert.match(pos,/if\(b.version===1&&Array.isArray\(b.suppliers\)/);
  assert.match(pos,/method:N\.enum\(\["Cash","bKash","Nagad","Card","Bank","Split","Due"\]\),tender:ya,change:ya/);
  assert.match(pos,/href="\/pos-monochrome\.css"/);
  assert.match(fs.readFileSync("business-suite.mjs","utf8"),/Advanced Checkout/);
  assert.match(fs.readFileSync("invoice-render.mjs","utf8"),/DELIVERY CHALLAN/);
  assert.match(original,/Posora POS · Offline register/);
  const scripts=[...pos.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)];
  let checked=0;
  for(const [,attributes,body] of scripts){
    if(/src\s*=|type\s*=\s*["']?text\/plain/i.test(attributes))continue;
    new vm.Script(body);checked++;
  }
  assert.ok(checked>=2,"Legacy POS must retain both embedded runtime scripts");
});
test("PWA assets include secure offline shell",()=>{
  const sw=fs.readFileSync("sw.js","utf8");
  const manifest=JSON.parse(fs.readFileSync("manifest.webmanifest","utf8"));
  assert.match(sw,/\/pos.html/);
  assert.match(sw,/\/business-suite.mjs/);
  assert.equal(manifest.start_url,"/");
  assert.equal(manifest.display,"standalone");
});
