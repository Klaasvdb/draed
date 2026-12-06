// dræd: basis (toestand, hulpfuncties, symbolen in de lijst)
const $=s=>document.querySelector(s);
// Gedeelde toestand van de editor. Alle bronbestanden zijn gewone scripts en delen deze variabelen.
let data=null, sel=null, dirty=false, view="draw";
try{view=localStorage.getItem("draed-view")||"draw";}catch(e){}

const SOORTEN={voeding:"Voeding",diff:"Differentieel",scheider:"Lastscheider",automaat:"Automaat (kring)",kast:"Kast / bord",klem:"Klemmen / verdeling"};
const STATUS={bestaand:"Bestaand",controleren:"Te controleren",gepland:"Gepland",vervalt:"Vervalt"};
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const uid=()=>"n"+Math.random().toString(36).slice(2,9);
const cur=()=>data.schemas[data.actief]||data.schemas[0];
const floors=()=>(data.verdiepingen=data.verdiepingen||[]);
const floorById=id=>floors().find(f=>f.id===id);

function sym(s){
  const st='fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"';
  const m={
    voeding:`<path d="M16 3v8M9 11h14l-7 10z" ${st}/><path d="M16 21v8" ${st}/>`,
    diff:`<path d="M16 3v7M16 22v7M16 10l6-6" ${st}/><circle cx="16" cy="16" r="6" ${st}/><path d="M10 16h12" ${st}/>`,
    scheider:`<path d="M16 3v9M16 20v9M16 12l7-6" ${st}/><path d="M13 20h6" ${st}/>`,
    automaat:`<path d="M16 3v9M16 21v8M16 12l7-6" ${st}/><rect x="13" y="16" width="6" height="5" ${st}/>`,
    kast:`<rect x="5" y="6" width="22" height="20" rx="1.5" ${st}/><path d="M5 12h22" ${st}/>`,
    klem:`<path d="M16 3v26" ${st}/><circle cx="16" cy="11" r="3" ${st}/><circle cx="16" cy="21" r="3" ${st}/>`
  };
  return `<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">${m[s]||m.automaat}</svg>`;
}
function spec(n){
  const p=[];
  if(n.soort==="automaat"){ if(n.polen)p.push(n.polen); if(n.In)p.push((n.curve||"")+n.In+" A"); }
  if(n.soort==="diff"){ if(n.polen)p.push(n.polen); if(n.In)p.push(n.In+" A"); if(n.idn)p.push(n.idn+" mA"); if(n.difftype)p.push("type "+n.difftype); }
  if(n.soort==="scheider"){ if(n.polen)p.push(n.polen); if(n.In)p.push(n.In+" A"); }
  if(n.kabel)p.push(n.kabel); if(n.plaatsing)p.push(n.plaatsing); if(n.punten)p.push(n.punten);
  return p.join(" · ");
}
