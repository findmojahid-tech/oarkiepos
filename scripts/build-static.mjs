import fs from "node:fs";
import path from "node:path";
const publicDir = path.resolve("public");
fs.mkdirSync(publicDir, {recursive:true});
for (const name of ["index.html", "pos.html", "business-core.mjs", "business-backup.mjs", "business-reports.mjs", "invoice-render.mjs", "business-suite.mjs", "pos-nav.mjs", "business-suite.css", "invoice-template.css", "pos-monochrome.css", "Posora-POS.html", "sw.js", "manifest.webmanifest", "icon.svg"]) {
  if(!fs.existsSync(name)) throw new Error("Missing deployment asset: "+name);
  fs.copyFileSync(name,path.join(publicDir,name));
}
console.log("Built static OarkieOS app in ./public");
