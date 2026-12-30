// Controleert het samenvoegen van wijzigingen van twee kanten: node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({ document: { querySelector: () => null, addEventListener() {} }, window: { addEventListener() {} }, localStorage: { getItem: () => null, setItem() {} }, setInterval() {}, console });
for (const f of ["core", "tekening", "muren", "openingen", "export-eds", "grondplan", "kasten", "editor", "server"]) vm.runInContext(readFileSync(new URL(`../src/${f}.js`, import.meta.url), "utf8"), ctx, { filename: f + ".js" });
const demo = readFileSync(new URL("../voorbeeld/demo.draed.json", import.meta.url), "utf8");
// Past mijn en hun wijziging toe op het voorbeeld en voegt samen
function samen(mijn, hun) {
  const [b, m, t] = [0, 0, 0].map(() => JSON.parse(demo)); mijn(m); hun(t);
  ctx.in_ = JSON.stringify([b, m, t]);
  return JSON.parse(vm.runInContext("JSON.stringify(voegSamen(...JSON.parse(in_)))", ctx));
}
const S = d => d.schemas[0], kring = (d, i = 0) => { const uit = []; (function w(n) { if (n.soort === "automaat") uit.push(n); (n.children || []).forEach(w); })(S(d).root); return uit[i]; };

test("wijzigingen op verschillende plaatsen blijven allebei", () => {
  const n = S(JSON.parse(demo)).punten.length, weg = S(JSON.parse(demo)).punten[2].id;
  const r = samen(
    m => { S(m).punten[0].x += 5; S(m).punten.splice(2, 1); S(m).punten.push({ ...S(m).punten[0], id: "mijn" }); m.actief = 0; },
    t => { kring(t).opm = "van de server"; S(t).punten[1].y += 7; S(t).punten.push({ ...S(t).punten[0], id: "hun" }); });
  const o = JSON.parse(demo), ids = S(r).punten.map(p => p.id);
  assert.equal(S(r).punten[0].x, S(o).punten[0].x + 5); assert.equal(S(r).punten[1].y, S(o).punten[1].y + 7);
  assert.equal(kring(r).opm, "van de server");
  assert.equal(ids.length, n + 1); assert.ok(ids.includes("mijn") && ids.includes("hun") && !ids.includes(weg));
});

test("enkel aan één kant gewijzigd neemt die kant over", () => {
  const nieuw = JSON.parse(demo); kring(nieuw).naam = "Nieuw";
  assert.deepEqual(samen(() => {}, t => { kring(t).naam = "Nieuw"; }), nieuw);
  assert.deepEqual(samen(m => { kring(m).naam = "Nieuw"; }, () => {}), nieuw);
});

test("een echte botsing geeft null", () => {
  assert.equal(samen(m => { kring(m).naam = "A"; }, t => { kring(t).naam = "B"; }), null);
  assert.equal(samen(m => { S(m).punten[0].x++; }, t => { S(t).punten.shift(); }), null, "gewist en gewijzigd");
  const id = kring(JSON.parse(demo)).id;
  assert.equal(samen(m => { (function w(n) { n.children = (n.children || []).filter(c => c.id !== id); n.children.forEach(w); })(S(m).root); S(m).punten = S(m).punten.filter(p => p.kring !== id); },
    t => { S(t).punten.push({ ...S(t).punten[0], id: "hun", kring: id }); }), null, "punt op een gewiste kring");
});
