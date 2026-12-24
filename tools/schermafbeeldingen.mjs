// Maakt de schermafbeeldingen voor de README uit de verzonnen voorbeeldwoning (voorbeeld/demo.draed.json).
// Gebruik: start een lokale server in de hoofdmap (python -m http.server 8000) en draai dan
//   node tools/schermafbeeldingen.mjs [url] [browser]
// url standaard http://localhost:8000/, browser standaard Microsoft Edge of Google Chrome.
// Gebruik nooit een echt projectbestand: de afbeeldingen komen in de publieke repo.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const URL_ = process.argv[2] || "http://localhost:8000/";
const KANDIDATEN = [process.argv[3], "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].filter(Boolean);
const BROWSER = KANDIDATEN.find(p => existsSync(p));
if (!BROWSER) { console.error("Geen Edge of Chrome gevonden; geef het pad als tweede argument."); process.exit(1); }
const UIT = join(dirname(fileURLToPath(import.meta.url)), "..", "docs");
mkdirSync(UIT, { recursive: true });

const W = 1440, H = 860, PORT = 9333;
const proc = spawn(BROWSER, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "draed-"))}`,
  "--no-first-run", "--hide-scrollbars", `--window-size=${W},${H}`, "about:blank"], { stdio: "ignore" });
const wacht = ms => new Promise(r => setTimeout(r, ms));

let ws, id = 0; const open = new Map();
function cdp(method, params = {}) {
  return new Promise((res, rej) => { const i = ++id; open.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params }));
    setTimeout(() => { if (open.delete(i)) rej(new Error("Geen antwoord op " + method)); }, 15000); });
}
async function js(expr) {
  const r = await cdp("Runtime.evaluate", { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || "fout in de pagina");
  return r.result.value;
}
async function foto(naam) {
  await wacht(400);
  const { data } = await cdp("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(UIT, naam), Buffer.from(data, "base64")); console.log("docs/" + naam);
}

try {
  let tabs;
  for (let i = 0; i < 150 && !tabs; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); } catch { await wacht(200); } }
  ws = new WebSocket(tabs.find(t => t.type === "page").webSocketDebuggerUrl);
  ws.onmessage = e => { const m = JSON.parse(e.data); const p = open.get(m.id); if (p) { open.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } };
  await new Promise(r => ws.onopen = r);
  await cdp("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1.5, mobile: false });
  await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await cdp("Page.enable");
  await cdp("Page.navigate", { url: URL_ });
  for (let i = 0; i < 50; i++) { if (await js("return typeof data!=='undefined'&&!!data.schemas&&!!document.querySelector('#tree .row')").catch(() => false)) break; await wacht(200); }
  await wacht(800); // lettertypes
  const klaar = await js("return typeof renderPlan==='function'&&typeof setView==='function'");
  if (!klaar) throw new Error("De pagina is niet volledig geladen: " + await js("return location.href"));

  // 1. Grondplan met de kleurencode
  await js(`setView("plan"); tool="select"; pKring=""; selPt=null; sel=null; renderPlan(); renderEdit();`);
  await foto("grondplan.png");
  // 2. Grondplan met een gekozen kring en een geselecteerd punt
  await js(`const p=pts().find(q=>q.soort==="stopcontact")||pts()[0]; pKring=p.kring; selPt=p.id; renderPlan(); renderEdit();`);
  await foto("grondplan-kring.png");
  // 3. Muren tekenen
  await js(`selPt=null; pKring=""; tool="muur"; selWall=0; renderPlan(); renderEdit();`);
  await foto("muren.png");
  // 4. Eendraadschema met een gekozen kring
  await js(`tool="select"; selWall=null; const ks=kringen(); sel=(ks[2]||ks[0]).id; setView("draw"); render();`);
  await foto("tekening.png");
  // 5. Lijst
  await js(`setView("list"); render();`);
  await foto("lijst.png");
  // 6. Kasten
  await js(`setView("kast"); render();`);
  await foto("kasten.png");
} finally {
  // Edge start eigen kindprocessen: sluit de browser via het protocol, niet alleen het startproces
  try { const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); const b = new WebSocket(v.webSocketDebuggerUrl);
    await new Promise(r => { b.onopen = () => { b.send(JSON.stringify({ id: 1, method: "Browser.close" })); setTimeout(r, 500); }; b.onerror = r; }); } catch {}
  try { ws?.close(); } catch {}
  proc.kill();
}
