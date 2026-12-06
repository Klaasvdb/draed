// Controleert de .eds-export zonder browser: node --test tests/*.test.mjs
// De bronbestanden zijn gewone browserscripts; we laden ze in één gedeelde context.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({ document: { querySelector: () => null }, localStorage: { getItem: () => null, setItem() {} }, console });
for (const f of ["core", "muren", "export-eds"]) vm.runInContext(readFileSync(new URL(`../src/${f}.js`, import.meta.url), "utf8"), ctx, { filename: f + ".js" });
const demo = JSON.parse(readFileSync(new URL("../voorbeeld/demo.draed.json", import.meta.url), "utf8"));
ctx.data = demo;
vm.runInContext("data=globalThis.data", ctx);

test("export heeft de EDS-header en geldige JSON", () => {
  const eds = vm.runInContext("toEDS(cur(), floors(), data.net)", ctx);
  assert.ok(eds.startsWith("TXT0040000"));
  const j = JSON.parse(eds.slice(10));
  assert.equal(j.length, j.data.length);
  assert.equal(j.data[0].props.type, "Aansluiting");
});

test("elk punt van het voorbeeld staat in het situatieschema", () => {
  const j = JSON.parse(vm.runInContext("toEDS(cur(), floors(), data.net)", ctx).slice(10));
  const punten = j.sitplanjson.elements.filter(e => e.electroItemId !== null);
  assert.equal(punten.length, demo.schemas[0].punten.length);
  assert.equal(j.sitplanjson.numPages, demo.verdiepingen.length);
});

test("kringen op 'vervalt' gaan niet mee", () => {
  const s = structuredClone(demo.schemas[0]);
  s.root.children[0].children[0].status = "vervalt";
  ctx.s = s;
  const j = JSON.parse(vm.runInContext("toEDS(s, floors(), data.net)", ctx).slice(10));
  assert.ok(!j.data.some(d => d.props.naam === "A"));
});
