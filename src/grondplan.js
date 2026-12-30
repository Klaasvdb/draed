// ---- Grondplan: punten per kring op de plannen van de verdiepingen ----
// Een verdieping: {id, naam, w, h, plan, muren, achtergrond}. plan is een SVG-tekst of een data-URL van een afbeelding;
// achtergrond is een optionele hulplaag (bv. een oude scan) die je kan tonen of verbergen.
const PSOORT={stopcontact:"Stopcontact",lichtpunt:"Lichtpunt",schakelaar:"Schakelaar",toestel:"Toestel"};
const SCHAK=[["enkelpolig","Enkelpolig"],["wissel_enkel","Wissel"],["dubbelaansteking","Dubbele aansteking"],["dubbelpolig","Dubbelpolig"],["kruis_enkel","Kruis"],["dimschakelaar","Dimmer"],["rolluikschakelaar","Rolluik"]];
const TOESTEL=[["Elektrische oven","Oven"],["Kookfornuis","Kookplaat / fornuis"],["Boiler","Boiler"],["Koelkast","Koelkast"],["Diepvriezer","Diepvriezer"],["Vaatwasmachine","Vaatwas"],["Wasmachine","Wasmachine"],["Droogkast","Droogkast"],["Microgolfoven","Microgolf"],["Verwarmingstoestel","Verwarming"],["Ketel","Cv-ketel"],["Aansluitpunt","Aansluitpunt"]];
let floor="", tool="select", pKring="", selPt=null, showScan=false, drag=null, floorEdit=false;
let selWall=null, wdraw=null, wDikte=18; // muurgereedschap: index van de gekozen muur, muur in aanmaak, dikte voor nieuwe muren
try{floor=localStorage.getItem("draed-floor")||"";showScan=localStorage.getItem("draed-scan")==="1";}catch(e){}
let kringKleur=false; try{kringKleur=localStorage.getItem("draed-kringkleur")==="1";}catch(e){}
// Kleur per kring: donker genoeg op wit, en opeenvolgende kringen verschillen sterk. De letter van de kring blijft altijd bepalend.
const KRINGKLEUR=["#1D5FD1","#C2410C","#15803D","#A3229A","#8A6A00","#0E7C86","#BE123C","#5B3FC4","#4D7C0F","#B4236B","#0369A1","#92400E","#047857","#7E22CE","#A16207","#334E9C","#9F1239","#3F6212","#6B4A3A","#475569"];
function kringKleuren(){const m=new Map(), met=new Set(pts().map(p=>p.kring)); // enkel kringen met punten tellen mee, zo blijven de kleuren het langst uniek
  walk(cur().root,n=>{if(n.soort==="automaat"&&met.has(n.id))m.set(n.id,KRINGKLEUR[m.size%KRINGKLEUR.length]);}); return m;}
let soortLegende="";
function renderLegend(P,kl){
  const el=$("#planLegend"); soortLegende=soortLegende||el.innerHTML;
  if(!kl){if(el.dataset.kring){el.innerHTML=soortLegende;delete el.dataset.kring;}return;}
  const hier=new Set(P.map(p=>p.kring)), kortNm=s=>s.length>22?s.slice(0,21).trim()+"…":s;
  el.dataset.kring="1";
  el.innerHTML=[...kl].filter(([id])=>hier.has(id)).map(([id,c])=>{const n=find(id).n;return `<span style="--pt:${c}" title="${esc(n.naam)}">${n.code?`<b>${esc(n.code)}</b> `:""}${esc(kortNm(n.naam||"Kring"))}</span>`;}).join("")+
    (P.some(p=>p.soort==="kast")?`<span class="s-kast">Kast</span>`:"")||"Nog geen punten op deze verdieping";
}
const planCache=new Map();
function planHref(src){ if(!src)return ""; if(!src.trim().startsWith("<svg"))return src;
  if(!planCache.has(src))planCache.set(src,"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(src)); return planCache.get(src);}
const pts=()=>(cur().punten=cur().punten||[]);
function kringen(){const r=[];walk(cur().root,n=>{if(n.soort==="automaat"&&n.status!=="vervalt")r.push(n);});return r;}
function ptNr(p){return pts().filter(q=>q.kring===p.kring).indexOf(p)+1;}
function ptLabel(p){if(p.soort==="kast")return kastNaam(p.kring);const k=find(p.kring);const c=k&&k.n.code?k.n.code:"?";return c+(/\d$/.test(c)?".":"")+ptNr(p);} // N1 + punt 3 wordt N1.3, niet N13
function symbol(p,wall){
  const a=Math.max(1,Math.min(4,+p.aantal||1));
  if(p.soort==="lichtpunt")return `<path d="M-11 -11L11 11M-11 11L11 -11"/>`+(a>1?`<text x="12" y="-8" font-size="15" stroke="none" fill="currentColor">x${a}</text>`:"");
  if(p.soort==="schakelaar"){let s=(wall?`<path d="M-16 0H-5"/>`:"")+`<circle r="5"/><path d="M4 -4L14 -16l5 4"/>`;
    if(p.variant==="wissel_enkel")s+=`<path d="M-4 4L-14 16l-5 -4"/>`;
    if(p.variant==="dubbelaansteking")s+=`<path d="M8 -8l5 4"/>`;
    if(p.variant==="dimschakelaar")s+=`<path d="M-2 -12l6 0l-3 -6z" fill="currentColor"/>`;
    return s;}
  if(p.soort==="toestel")return `<rect x="-13" y="-13" width="26" height="26"/><text y="6" text-anchor="middle" font-size="15" stroke="none" fill="currentColor">${esc((TOESTEL.find(t=>t[0]===p.variant)||["","T"])[1][0])}</text>`;
  if(p.soort==="kast")return `<path d="M-16 0H-9M7 -12H13M7 -4H13M7 4H13M7 12H13"/><rect x="-9" y="-17" width="16" height="34"/>`;
  let s=`<path d="M-16 0H-6"/>`;for(let i=0;i<a;i++)s+=`<path d="M${4+i*8} -12A12 12 0 0 0 ${4+i*8} 12"/>`;return s;
}
function renderPlan(){
  const box=$("#planbox"); if(!box||box.hidden)return;
  const FL=floors(); const F=FL.find(f=>f.id===floor)||FL[0];
  $("#floors").innerHTML=FL.map(f=>{const c=pts().filter(p=>p.verdieping===f.id).length;
    return `<button class="vbtn" data-floor="${f.id}" aria-selected="${!!F&&f.id===F.id}">${esc(f.naam)}${c?` <span class="cnt">${c}</span>`:""}</button>`;}).join("")+
    `<button class="vbtn" id="floorAdd">+ Verdieping</button>`+(F?`<button class="vbtn" id="floorManage" aria-pressed="${floorEdit}" title="Naam, grondplan en scan van deze verdieping">Beheren</button>`:"");
  const empty=$("#planEmpty");
  if(!F){$("#planSvg").innerHTML="";$("#planSvg").removeAttribute("viewBox");empty.hidden=false;empty.textContent="Dit project heeft nog geen verdiepingen. Voeg er een toe met + Verdieping.";return;}
  floor=F.id;
  empty.hidden=!!F.plan; if(!F.plan)empty.textContent="Nog geen grondplan voor deze verdieping. Kies Verdieping beheren en importeer een SVG, PNG of JPG. Je kan intussen al punten plaatsen.";
  $("#scanToggle").checked=showScan; $("#scanToggle").parentElement.hidden=!F.achtergrond;
  const ks=kringen(); if(pKring&&!ks.some(k=>k.id===pKring))pKring="";
  if(tool==="kast"){if(!kasten().some(k=>k.id===pKast))kiesKast();
    $("#pKring").innerHTML=kasten().map(k=>`<option value="${k.id}" ${k.id===pKast?"selected":""}>${esc(k.naam)}${kastPunt(k.id)?" (staat op het plan)":""}</option>`).join("");}
  else $("#pKring").innerHTML=`<option value="">Kies een kring</option>`+ks.map(k=>`<option value="${k.id}" ${k.id===pKring?"selected":""}>${esc(k.code||"–")} · ${esc(k.naam||"Kring")}</option>`).join("");
  document.querySelectorAll("[data-tool]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.tool===tool));
  $("#planHint").textContent=tool==="muur"?"Sleep om een muur te tekenen; ze lijnt uit op bestaande muren. Klik op een muur om ze aan te passen of te verwijderen."
    :isBouw(tool)?`Klik op een muur om er een ${tool} in te zetten, of sleep om de breedte te kiezen. Klik op een bestaande deur of een bestaand raam om te bewerken.`
    :tool==="kast"?`Klik op het plan om ${kastNaam(pKast)} ${kastPunt(pKast)?"te verplaatsen":"te zetten"}.`
    :tool==="select"?"Sleep een punt om het te verplaatsen, klik om het te bewerken."
    :(pKring?`Klik op het plan om een ${PSOORT[tool].toLowerCase()} op kring ${(find(pKring)?.n.code)||""} te zetten.`:"Kies eerst de kring waarop het punt komt.");
  const P=pts().filter(p=>p.verdieping===F.id);
  const spots=labelSpots(F.id,P,ptLabel,10.5,18), kl=kringKleur?kringKleuren():null;
  $("#kleurToggle").checked=kringKleur; renderLegend(P,kl);
  const items=P.map(p=>{const on=p.id===selPt, mine=p.kring===pKring, fit=fitPoint(F.id,p), b=spots[p.id].box;
    return `<g class="pt s-${p.soort} ${on?"on":""} ${mine?"mine":""}" data-pt="${p.id}" ${kl&&kl.has(p.kring)?`style="--pt:${kl.get(p.kring)}"`:""} transform="translate(${p.x},${p.y})">
      <circle class="halo" r="24"/><circle class="dot" r="15"/><g class="sym" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" transform="rotate(${fit.rot})">${symbol(p,fit.wall)}</g>
      <text class="plbl" x="${(b[0]-p.x+2).toFixed(1)}" y="${(b[3]-p.y-3).toFixed(1)}" font-size="17">${esc(ptLabel(p))}</text></g>`;}).join("");
  const kn=$("#pKringNaam"), kk=pKring&&find(pKring);
  kn.disabled=!kk; if(document.activeElement!==kn)kn.value=kk?kk.n.naam||"":"";
  $("#planSvg").setAttribute("viewBox",`0 0 ${F.w} ${F.h}`);
  $("#planSvg").innerHTML=`${showScan&&F.achtergrond?`<image href="${F.achtergrond}" width="${F.w}" height="${F.h}" opacity=".35"/>`:""}
    ${F.plan?`<image class="walls" href="${planHref(F.plan)}" width="${F.w}" height="${F.h}"/>`:`<rect x="1" y="1" width="${F.w-2}" height="${F.h-2}" fill="none" stroke="#C9D1D9" stroke-width="2" stroke-dasharray="10 8"/>`}<rect class="hitbg" width="${F.w}" height="${F.h}" fill="transparent"/>${items}${tool==="muur"?wallLayer(F):isBouw(tool)?opLayer(F):""}`;
  $("#planSvg").classList.toggle("wallmode",isBouw(tool));
  $("#planSvg").classList.toggle("haskring",!!pKring&&!isBouw(tool));
  $("#planSvg").style.cursor=tool==="select"?"default":"crosshair";
  document.querySelectorAll(".kringtool").forEach(el=>el.hidden=isBouw(tool)||(tool==="kast"&&el.htmlFor==="pKringNaam"));
  $("#wDikteL").hidden=tool!=="muur"; $("#wDikte").value=String(wDikte);
}
function svgPoint(e){const s=$("#planSvg"),pt=s.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const r=pt.matrixTransform(s.getScreenCTM().inverse());return {x:Math.round(r.x),y:Math.round(r.y)};}
// Muurlaag in het muurgereedschap: elke muur klikbaar, de gekozen muur gemarkeerd, plus de voorvertoning tijdens het slepen
function wallLayer(F){
  return `<g class="wlayer">`+(F.muren||[]).map((w,i)=>{const [x,y,wd,ht]=wallRect(w);
    return `<rect class="wall ${i===selWall?"on":""}" data-wall="${i}" x="${x-3}" y="${y-3}" width="${wd+6}" height="${ht+6}"/>`;}).join("")+
    `<rect id="wallPrev" class="wprev" width="0" height="0"/></g>`;
}
function setWallPrev(w){const r=$("#wallPrev");if(!r)return;const [x,y,wd,ht]=w?wallRect(w):[0,0,0,0];
  r.setAttribute("x",x);r.setAttribute("y",y);r.setAttribute("width",wd);r.setAttribute("height",ht);}
function changeWalls(fn){const F=floorById(floor);if(!F)return;F.muren=F.muren||[];fn(F.muren);syncPlanWalls(F);touch(false);renderPlan();renderEdit();}
function deleteWall(){if(selWall===null)return;const i=selWall;selWall=null;changeWalls(M=>{openingenVolgen(floorById(floor),M[i],null);M.splice(i,1);});}
function wallDown(e){
  const s=svgPoint(e), hit=e.target.closest("[data-wall]");
  wdraw={start:wallSnap(floor,s.x,s.y),raw:s,hit:hit?+hit.dataset.wall:null,wall:null};
  $("#planSvg").setPointerCapture(e.pointerId);e.preventDefault();
}
function wallMove(e){
  const s=svgPoint(e); if(Math.hypot(s.x-wdraw.raw.x,s.y-wdraw.raw.y)<6&&!wdraw.wall)return;
  wdraw.wall=makeWall(floor,wdraw.start,wallSnap(floor,s.x,s.y),wDikte); setWallPrev(wdraw.wall);
}
function wallUp(){
  const d=wdraw; wdraw=null; if(!d)return;
  const w=d.wall; setWallPrev(null);
  if(w&&w[2]-w[1]>=10){changeWalls(M=>{M.push(w);selWall=M.length-1;});return;}
  selWall=d.hit; renderPlan(); renderEdit(); // gewoon een klik: muur kiezen of keuze wissen
}
function renderWallEdit(box){
  volgers=null;
  const F=floorById(floor), w=F&&(F.muren||[])[selWall]; if(!w)return false;
  const h=w[0]==="h", f=(k,lbl)=>`<label for="w${k}">${lbl}<input id="w${k}" type="number" step="1" data-w="${k}" value="${w[k]}"></label>`;
  box.innerHTML=`<h2>Muur ${selWall+1} · ${h?"horizontaal":"verticaal"}</h2>
  <p class="hint">${esc(F.naam)} · lengte ${Math.round(w[2]-w[1])}, dikte ${w[4]}</p>
  <div class="fields">
    ${f(1,h?"Van x":"Van y")}${f(2,h?"Tot x":"Tot y")}${f(3,h?"Middellijn y":"Middellijn x")}${f(4,"Dikte")}
  </div>
  <div class="actions"><button class="danger" id="wDel">Verwijder muur</button><button id="wDone">Klaar</button></div>
  <p class="hint">Delete wist de gekozen muur. Ctrl+Z zet ze terug.</p>`;
  return true;
}
function planDown(e){
  if(tool==="muur"){wallDown(e);return;}
  if(isBouw(tool)){opDown(e);return;}
  const g=e.target.closest("[data-pt]");
  if(g){const p=pts().find(q=>q.id===g.dataset.pt);if(!p)return;selPt=p.id;sel=null;pKring=p.soort==="kast"?"":p.kring;
    const s=svgPoint(e);drag={p,dx:s.x-p.x,dy:s.y-p.y,moved:false};$("#planSvg").setPointerCapture(e.pointerId);renderPlan();renderEdit();e.preventDefault();return;}
  if(tool==="select"){selPt=null;renderPlan();renderEdit();return;}
  if(tool==="kast"){zetKast(svgPoint(e));return;}
  if(!pKring){$("#pKring").focus();return;}
  const s=svgPoint(e);
  const p={id:uid(),kring:pKring,soort:tool,aantal:"1",variant:tool==="schakelaar"?"enkelpolig":tool==="toestel"?"Aansluitpunt":"",verdieping:floor,x:s.x,y:s.y};
  pts().push(p);if(snapPoint(floor,p))spreadPoint(floor,p,pts());selPt=p.id;sel=null;touch(false);renderPlan();renderEdit();
}
function planMove(e){if(odrag){opMove(e);return;}if(wdraw){wallMove(e);return;}if(!drag)return;const s=svgPoint(e);drag.p.x=s.x-drag.dx;drag.p.y=s.y-drag.dy;drag.moved=true;
  const g=document.querySelector(`[data-pt="${drag.p.id}"]`);if(g)g.setAttribute("transform",`translate(${drag.p.x},${drag.p.y})`);}
function planUp(){if(odrag){opUp();return;}if(wdraw){wallUp();return;}if(drag&&drag.moved){const p=drag.p;if(snapPoint(p.verdieping,p))spreadPoint(p.verdieping,p,pts());touch(false);}drag=null;}
function renderPointEdit(box){
  const p=pts().find(q=>q.id===selPt); if(!p)return false;
  if(p.soort==="kast"){renderKastPuntEdit(box,p);return true;}
  const ks=kringen(), F=floorById(p.verdieping);
  const vopts=p.soort==="schakelaar"?SCHAK:p.soort==="toestel"?TOESTEL:null;
  box.innerHTML=`<h2>${esc(ptLabel(p))} · ${esc(PSOORT[p.soort])}</h2>
  <p class="hint">${esc(F?F.naam:"")} · punt ${ptNr(p)} van kring ${esc((find(p.kring)?.n.code)||"?")}</p>
  <div class="fields">
    <label for="qSoort">Soort<select id="qSoort" data-q="soort">${opt(Object.entries(PSOORT),p.soort)}</select></label>
    <label for="qKringNaam" class="full">Naam van kring ${esc((find(p.kring)?.n.code)||"")}<input id="qKringNaam" value="${esc(find(p.kring)?.n.naam||"")}"></label>
    <label for="qKring">Kring<select id="qKring" data-q="kring">${ks.map(k=>`<option value="${k.id}" ${k.id===p.kring?"selected":""}>${esc(k.code||"–")} · ${esc(k.naam||"")}</option>`).join("")}</select></label>
    ${p.soort==="stopcontact"||p.soort==="lichtpunt"?`<label for="qAantal">Aantal<select id="qAantal" data-q="aantal">${opt(["1","2","3","4"],p.aantal)}</select></label>`:""}
    ${vopts?`<label for="qVar" class="${p.soort==="toestel"?"":""}">${p.soort==="schakelaar"?"Type schakelaar":"Toestel"}<select id="qVar" data-q="variant">${opt(vopts,p.variant)}</select></label>`:""}
  </div>
  <div class="actions"><button class="danger" id="qDel">Verwijder punt</button><button id="qDone">Klaar</button></div>
  <p class="hint">Nummering volgt de volgorde waarin je de punten van een kring plaatst, zoals in de tool.</p>`;
  return true;
}
// ---- Beheer van de actieve verdieping: naam, grondplan, achtergrond, verwijderen ----
function renderFloorEdit(box){
  const F=floorById(floor); if(!F)return false;
  const n=pts().filter(p=>p.verdieping===F.id).length;
  box.innerHTML=`<h2>${esc(F.naam)}</h2>
  <div class="fields">
    <label for="vNaam" class="full">Naam<input id="vNaam" value="${esc(F.naam)}"></label>
    <label for="vPlan" class="full">Grondplan (SVG, PNG of JPG)<input id="vPlan" type="file" accept=".svg,image/svg+xml,image/png,image/jpeg"></label>
    <label for="vScan" class="full">Achtergrond, bv. een oude scan (PNG of JPG)<input id="vScan" type="file" accept="image/png,image/jpeg"></label>
  </div>
  <p class="hint" id="vMsg">${F.plan?`Plan van ${F.w} x ${F.h}. `:""}${(F.muren||[]).length?`${F.muren.length} muren gekend: stopcontacten en schakelaars sluiten er automatisch op aan.`:"Geen muren gekend: punten blijven staan waar je ze zet."}</p>
  <div class="actions">${F.achtergrond?`<button id="vScanDel">Achtergrond weghalen</button>`:""}<button class="danger" id="vDel">Verwijder verdieping${n?` en ${n} punten`:""}</button><button id="vDone">Klaar</button></div>`;
  return true;
}
function readFileAs(file,how){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);how==="text"?r.readAsText(file):r.readAsDataURL(file);});}
function imgSize(src){return new Promise(res=>{const i=new Image();i.onload=()=>res({w:i.naturalWidth,h:i.naturalHeight});i.onerror=()=>res(null);i.src=src;});}
async function importPlan(file,asBackground){
  const F=floorById(floor); if(!F||!file)return;
  let src,size=null;
  try{
    if(/svg/.test(file.type)||/\.svg$/i.test(file.name)){src=await readFileAs(file,"text");
      const doc=new DOMParser().parseFromString(src,"image/svg+xml").documentElement;
      if(doc.nodeName!=="svg")throw new Error("geen svg");
      const vb=(doc.getAttribute("viewBox")||"").split(/[\s,]+/).map(Number);
      size={w:parseFloat(doc.getAttribute("width"))||vb[2]||1000,h:parseFloat(doc.getAttribute("height"))||vb[3]||800};}
    else{src=await readFileAs(file,"url");size=await imgSize(src);}
  }catch(e){size=null;}
  if(!size){const m=$("#vMsg");if(m)m.textContent="Dit bestand kon niet als grondplan gelezen worden. Gebruik een SVG, PNG of JPG.";return;}
  if(asBackground){F.achtergrond=src;showScan=true;}
  else{
    // Een nieuw plan met andere afmetingen: punten schalen mee, zodat ze op dezelfde plek in de woning blijven
    if(F.plan&&F.w&&F.h){const sx=size.w/F.w, sy=size.h/F.h;
      if(sx!==1||sy!==1)pts().forEach(p=>{if(p.verdieping===F.id){p.x=Math.round(p.x*sx);p.y=Math.round(p.y*sy);}});}
    F.plan=src;F.w=Math.round(size.w);F.h=Math.round(size.h);F.muren=[];delete F.ramen;delete F.deuren;}
  touch(false);renderPlan();renderEdit();
}

// Zoals changeWalls, maar zonder het bewerkpaneel te herschrijven: de focus blijft in het veld waarin je typt
function changeWallsKeep(fn){const F=floorById(floor);if(!F)return;F.muren=F.muren||[];fn(F.muren);syncPlanWalls(F);touch(false);renderPlan();}
