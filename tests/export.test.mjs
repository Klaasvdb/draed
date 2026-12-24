// Controleert de .eds-export zonder browser: node --test tests/*.test.mjs
// De bronbestanden zijn gewone browserscripts; we laden ze in één gedeelde context.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({ document: { querySelector: () => null, addEventListener() {} }, localStorage: { getItem: () => null, setItem() {} }, console });
for (const f of ["core", "muren", "openingen", "export-eds"]) vm.runInContext(readFileSync(new URL(`../src/${f}.js`, import.meta.url), "utf8"), ctx, { filename: f + ".js" });
const demo = JSON.parse(readFileSync(new URL("../voorbeeld/demo.draed.json", import.meta.url), "utf8"));
ctx.data = demo;
vm.runInContext("data=globalThis.data", ctx);

test("deuren en ramen worden uit de SVG gelezen en zonder dubbels herschreven", () => {
  const r = JSON.parse(vm.runInContext(`(()=>{const F=JSON.parse(JSON.stringify(floors()[0])), uit=leesOpeningen(F);
    neemOpeningen(F); syncPlanWalls(F); const een=F.plan; syncPlanWalls(F); const G={...F}; delete G.ramen; delete G.deuren;
    const labels=(F.plan.match(/<text/g)||[]).length; openingenVolgen(F,F.muren[0],null);
    return JSON.stringify({uit,stabiel:een===F.plan,groepen:F.plan.split('data-draed="openingen"').length-1,rest:leesOpeningen(G),labels,na:F.ramen.length});})()`, ctx));
  assert.deepEqual(r.uit.ramen, [["h", 120, 320, 30, 18], ["h", 560, 800, 30, 18], ["h", 650, 830, 670, 18], ["v", 120, 260, 870, 18]]);
  assert.deepEqual(r.uit.deuren, [["h", 223, 300, 670, 18, 1, -1]]);
  assert.ok(r.stabiel); assert.equal(r.groepen, 1); assert.deepEqual(r.rest, { ramen: [], deuren: [] });
  assert.equal(r.labels, 5); assert.equal(r.na, 2);
});

test("een kast op het grondplan verwijst naar het bord en krijgt haar naam", () => {
  const { j, kast } = vm.runInContext(`(()=>{const s=JSON.parse(JSON.stringify(cur()));
    s.root.children[0].children.push({id:"k1",soort:"kast",naam:"Keukenkast",status:"bestaand",children:[]});
    s.punten.push({id:"pk",kring:"k1",soort:"kast",verdieping:floors()[0].id,x:300,y:300});
    const j=JSON.parse(toEDS(s,floors(),data.net).slice(10));
    return {j,kast:j.sitplanjson.elements.filter(e=>j.data.find(d=>d.id===e.electroItemId)?.props.type==="Bord")};})()`, ctx);
  assert.deepEqual([...kast.map(e => e.adres)].sort(), ["Hoofdkast", "Keukenkast"]);
  for (const e of kast) assert.equal(j.data.find(d => d.id === e.electroItemId).props.naam, e.adres);
});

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
