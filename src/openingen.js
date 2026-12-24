// dræd: deuren en ramen op het grondplan.
// verdieping.ramen: [richting "h"|"v", begin, einde, middellijn, dikte], zoals een muur.
// verdieping.deuren: hetzelfde, plus scharnier (0 = aan het begin, 1 = aan het einde) en draaikant (-1 = boven of links, 1 = onder of rechts).
// Oudere plannen hebben deuren en ramen enkel als tekening in de SVG (tools/plan_uit_muren.py). Die lezen we daaruit;
// pas bij de eerste wijziging komen ze als lijst in het project en herschrijven we de tekening.
let selOp=null, odrag=null; // selOp: {k:"ramen"|"deuren", i}
const OPBREEDTE={deuren:80,ramen:100}, isBouw=t=>t==="muur"||t==="deur"||t==="raam";
const RE_OP=/<g data-draed="openingen"[^>]*>[^]*?<\/g>/g, RE_RAMEN=/<g fill="#fff" stroke="#2B2F33" stroke-width="1\.6">([^]*?)<\/g>/g;
const RE_DEUR=/<rect x="[\d.-]+" y="[\d.-]+" width="[\d.]+" height="20" fill="#fff"\/><path d="M([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)" stroke="#2B2F33" stroke-width="3" fill="none"\/><path d="M[^"]*" stroke="#2B2F33" stroke-width="1\.2" stroke-dasharray="5 4" fill="none"\/>/g;
function leesOpeningen(F){
  if(F.ramen||F.deuren)return {ramen:F.ramen||[],deuren:F.deuren||[]};
  const p=(F.plan||"").replace(RE_OP,""), ramen=[], deuren=[]; if(!p.trim().startsWith("<svg"))return {ramen,deuren};
  for(const g of p.matchAll(RE_RAMEN))
    for(const m of g[1].matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"\/><line x1="[\d.-]+" y1="([\d.-]+)" x2="[\d.-]+" y2="([\d.-]+)"\/>/g)){
      const [x,y,w,h,y1,y2]=m.slice(1).map(Number); ramen.push(y1===y2?["h",x,x+w,y1,h+2]:["v",y,y+h,x+w/2,w+2]);}
  for(const m of p.matchAll(RE_DEUR)){
    const [x1,y1,x2,y2]=m.slice(1).map(Number), L=Math.round(Math.hypot(x2-x1,y2-y1)), rechts=x2>x1, a=rechts?x1:x1-L;
    const muur=(F.muren||[]).find(w=>w[0]==="h"&&Math.abs(w[3]-y1)<=3&&w[1]<a+L&&w[2]>a);
    deuren.push(["h",a,a+L,y1,muur?muur[4]:18,rechts?0:1,y2<y1?-1:1]);}
  return {ramen,deuren};
}
// Zet de ingelezen deuren en ramen als lijsten in het project, zodat ze bewerkt kunnen worden
function neemOpeningen(F){const o=leesOpeningen(F);F.ramen=o.ramen;F.deuren=o.deuren;return F;}
function openingenSvg(F){
  const S='stroke="#2B2F33"', o=[], r=v=>Math.round(v*10)/10;
  for(const [ax,a,b,c,t] of F.ramen||[]){const [x,y,w,h]=wallRect([ax,a,b,c,t-2]);
    o.push(`<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" fill="#fff" ${S} stroke-width="1.6"/>`+
      (ax==="h"?`<path d="M${r(a)} ${r(c)}H${r(b)}"`:`<path d="M${r(c)} ${r(a)}V${r(b)}"`)+` ${S} stroke-width="1.6" fill="none"/>`);}
  for(const [ax,a,b,c,t,sch,kant] of F.deuren||[]){const [x,y,w,h]=wallRect([ax,a,b,c,t+2]), L=b-a, s=sch?b:a, e=sch?a:b;
    const P=(langs,dwars)=>ax==="h"?`${r(langs)} ${r(dwars)}`:`${r(dwars)} ${r(langs)}`;
    const sweep=(ax==="h"?-1:1)*kant*(e-s)>0?1:0;
    o.push(`<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" fill="#fff"/><path d="M${P(s,c)}L${P(s,c+kant*L)}" ${S} stroke-width="3" fill="none"/>`+
      `<path d="M${P(s,c+kant*L)}A${r(L)} ${r(L)} 0 0 ${sweep} ${P(e,c)}" ${S} stroke-width="1.2" stroke-dasharray="5 4" fill="none"/>`);}
  return `<g data-draed="openingen">${o.join("")}</g>`;
}
// Muur onder (of vlak naast) een punt
function muurBij(F,x,y,max=24){
  let best=null,bd=max;
  for(const w of F.muren||[]){const [l,d]=w[0]==="h"?[x,y]:[y,x]; if(l<w[1]-4||l>w[2]+4)continue;
    const afst=Math.max(0,Math.abs(d-w[3])-w[4]/2); if(afst<bd){bd=afst;best=w;}}
  return best;
}
const opMuur=(o,w)=>o[0]===w[0]&&Math.abs(o[3]-w[3])<=3&&(o[1]+o[2])/2>=w[1]&&(o[1]+o[2])/2<=w[2];
// Een muur verdwijnt of verschuift: haar deuren en ramen volgen.
// Welke dat zijn, ligt vast zolang dezelfde muur gekozen is (renderWallEdit wist het): zo neemt een muur tijdens het
// typen van een nieuwe plaats niets mee van een andere muur waar ze even over schuift.
let volgers=null;
function openingenVolgen(F,oud,nieuw){
  if(!nieuw||!volgers){const O=leesOpeningen(F);volgers=["ramen","deuren"].flatMap(k=>O[k].flatMap((o,i)=>opMuur(o,oud)?[[k,i]]:[]));}
  const V=volgers; if(!nieuw)volgers=null; if(!V.length)return;
  neemOpeningen(F);
  if(nieuw)V.forEach(([k,i])=>{const o=F[k][i];if(o){o[3]=nieuw[3];o[4]=nieuw[4];}});
  else for(const k of ["ramen","deuren"])F[k]=F[k].filter((o,i)=>!V.some(v=>v[0]===k&&v[1]===i));
}
const gekozenOp=()=>{const F=floorById(floor);return selOp&&F?leesOpeningen(F)[selOp.k][selOp.i]:undefined;};
function changeOp(fn){const F=floorById(floor);if(!F)return;neemOpeningen(F);fn(F);syncPlanWalls(F);touch(false);}
function deleteOp(){if(!gekozenOp())return;const s=selOp;selOp=null;changeOp(F=>F[s.k].splice(s.i,1));renderEdit();}
function opLayer(F){
  const O=leesOpeningen(F);
  return `<g class="wlayer">`+["ramen","deuren"].flatMap(k=>O[k].map((o,i)=>{const [x,y,w,h]=wallRect(o);
    return `<rect class="wall opening ${selOp&&selOp.k===k&&selOp.i===i?"on":""}" data-op="${k}:${i}" x="${x-4}" y="${y-4}" width="${w+8}" height="${h+8}"/>`;})).join("")+`<rect id="wallPrev" class="wprev" width="0" height="0"/></g>`;
}
function opDown(e){
  const F=floorById(floor); if(!F)return; const s=svgPoint(e), hit=e.target.closest("[data-op]"); e.preventDefault();
  if(hit){const [k,i]=hit.dataset.op.split(":"); selOp={k,i:+i}; const o=gekozenOp();
    odrag={o:[...o],van:o[0]==="h"?s.x:s.y,d:0}; $("#planSvg").setPointerCapture(e.pointerId); renderPlan(); renderEdit(); return;}
  selOp=null; const w=muurBij(F,s.x,s.y);
  if(w){odrag={w,van:w[0]==="h"?s.x:s.y,nieuw:null}; $("#planSvg").setPointerCapture(e.pointerId);}
  renderPlan(); renderEdit();
  if(!w)$("#planHint").textContent=(F.muren||[]).length?"Klik op een muur om er een deur of raam in te zetten.":"Deze verdieping heeft nog geen muren. Teken eerst een muur met het gereedschap Muur.";
}
function opGrenzen(F,o){const w=(F.muren||[]).find(w=>opMuur(o,w));return w&&w[2]-w[1]>=o[2]-o[1]?[w[1],w[2]]:[0,o[0]==="h"?F.w:F.h];}
function opMove(e){
  const F=floorById(floor), s=svgPoint(e), l=(odrag.o||odrag.w)[0]==="h"?s.x:s.y;
  if(odrag.o){const o=odrag.o,[lo,hi]=opGrenzen(F,o); let d=l-odrag.van; if(!odrag.d&&Math.abs(d)<4)return;
    d=Math.max(lo-o[1],Math.min(hi-o[2],d)); odrag.d=Math.round(d); setWallPrev([o[0],o[1]+d,o[2]+d,o[3],o[4]]);return;}
  const w=odrag.w, k=v=>Math.max(w[1],Math.min(w[2],Math.round(v))), a=k(Math.min(odrag.van,l)), b=k(Math.max(odrag.van,l));
  odrag.nieuw=b-a>=10?[w[0],a,b,w[3],w[4]]:null; setWallPrev(odrag.nieuw);
}
function opUp(){
  const g=odrag; odrag=null; setWallPrev(null);
  if(g.o){if(g.d)changeOp(F=>{const o=F[selOp.k][selOp.i];o[1]+=g.d;o[2]+=g.d;});renderEdit();return;}
  const k=tool==="deur"?"deuren":"ramen", w=g.w; let n=g.nieuw;
  if(!n){const b=Math.min(OPBREEDTE[k],w[2]-w[1]), a=Math.round(Math.max(w[1],Math.min(w[2]-b,g.van-b/2))); n=[w[0],a,a+b,w[3],w[4]];}
  changeOp(F=>{F[k].push(k==="deuren"?[...n,0,1]:n);selOp={k,i:F[k].length-1};}); renderEdit();
}
function renderOpEdit(box){
  const o=gekozenOp(), F=floorById(floor); if(!o)return false;
  const deur=selOp.k==="deuren", h=o[0]==="h";
  box.innerHTML=`<h2>${deur?"Deur":"Raam"} ${selOp.i+1}</h2><p class="hint">${esc(F.naam)} · in een ${h?"horizontale":"verticale"} muur</p>
  <div class="fields">
    <label for="oPos">${h?"Begin (van links)":"Begin (van boven)"}<input id="oPos" type="number" step="1" data-o="pos" value="${Math.round(o[1])}"></label>
    <label for="oBr">Breedte<input id="oBr" type="number" step="1" min="10" data-o="breedte" value="${Math.round(o[2]-o[1])}"></label>
    ${deur?`<label for="oSch">Scharnier<select id="oSch" data-o="scharnier">${opt([["0",h?"Links":"Boven"],["1",h?"Rechts":"Onder"]],o[5])}</select></label>
    <label for="oKant">Draait naar<select id="oKant" data-o="kant">${opt([["-1",h?"Boven":"Links"],["1",h?"Onder":"Rechts"]],o[6])}</select></label>`:""}
  </div>
  <div class="actions"><button class="danger" id="oDel">Verwijder ${deur?"deur":"raam"}</button><button id="oDone">Klaar</button></div>
  <p class="hint">Sleep ${deur?"de deur":"het raam"} op het plan om ${deur?"ze":"het"} langs de muur te verschuiven. Delete verwijdert, Ctrl+Z zet terug.</p>`;
  return true;
}
document.addEventListener("click",e=>{
  if(e.target.id==="oDel")deleteOp();
  if(e.target.id==="oDone"){selOp=null;renderPlan();renderEdit();}
});
document.addEventListener("input",e=>{
  const k=e.target.dataset&&e.target.dataset.o, v=parseFloat(e.target.value); if(!k||!gekozenOp()||!isFinite(v)||(k==="breedte"&&v<10))return;
  changeOp(F=>{const o=F[selOp.k][selOp.i], b=o[2]-o[1];
    if(k==="pos"){o[1]=v;o[2]=v+b;} if(k==="breedte")o[2]=o[1]+v; if(k==="scharnier")o[5]=v; if(k==="kant")o[6]=v;});
});
