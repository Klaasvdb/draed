// dræd: weergave Kasten. Per schakel- en verdeelbord het vooraanzicht (modules op DIN-rail) en de kringlijst.
// Een kast is de hoofdkast (de voeding, met de id van de wortel) of een toestel van de soort "kast".
// Op het grondplan is ze een punt {soort:"kast", kring:<id van de kast>}; AREI Boek 1, 3.1.2.3 vraagt die plaats op het situatieplan.
const RIJ=18, MODW=34, MODH=104;
const DIFFKLEUR=["#4F86C6","#5AA17A","#C08A3E","#8C78C9","#C46A76","#4E9FA6"];
let pKast=""; // gekozen kast in het gereedschap Kast op het grondplan
function kasten(){
  const root=cur().root, r=[{id:root.id,n:root,naam:"Hoofdkast",via:null,diff:null}];
  const go=(n,via,diff)=>{for(const c of n.children||[]){ if(c.status==="vervalt")continue;
    if(c.soort==="kast")r.push({id:c.id,n:c,naam:c.naam||"Kast",via,diff});
    go(c,c.soort==="kast"||c.soort==="klem"?via:c,c.soort==="diff"?c:diff);}};
  go(root,null,null); return r;
}
const kastNaam=id=>(kasten().find(k=>k.id===id)||{naam:find(id)?.n.naam||"Kast"}).naam;
const kastPunt=id=>pts().find(p=>p.soort==="kast"&&p.kring===id);
// Alles wat in deze kast zelf zit: een kast die erachter hangt telt niet mee, haar voeding wel
function kastInhoud(K){
  const out=[], go=(n,diff)=>{for(const c of n.children||[]){ if(c.status==="vervalt"||c.soort==="kast")continue;
    out.push({n:c,diff:c.soort==="diff"?c:diff}); go(c,c.soort==="diff"?c:diff);}};
  go(K.n,K.diff); return out;
}
const heel=(v,min,max)=>{const n=parseInt(v,10);return n>=min?Math.min(n,max):0;};
const breedte=n=>heel(n.modules,1,24)||({"1P":1,"1P+N":2,"2P":2,"3P":3,"3N":4,"4P":4})[n.polen]||(n.soort==="klem"?1:2);
function kastRijen(K,inhoud){
  const per=heel(K.n.rij,4,48)||RIJ, rijen=[[]]; let vol=0, gebruikt=0;
  for(const t of inhoud){const b=breedte(t.n); if(vol+b>per&&vol){rijen.push([]);vol=0;} rijen[rijen.length-1].push({...t,b,x:vol}); vol+=b; gebruikt+=b;}
  const nodig=rijen.length, echt=heel(K.n.rijen,1,12); while(rijen.length<echt)rijen.push([]);
  return {per:Math.max(per,...inhoud.map(t=>breedte(t.n))),rijen,nodig,echt,gebruikt,vrij:rijen.length*per-gebruikt};
}
// Naam in korte regels die op een module passen
function kort(s,tekens,regels){
  const out=[]; let r="";
  for(let w of String(s||"").split(/\s+/)){ if((r+" "+w).trim().length<=tekens){r=(r+" "+w).trim();continue;} if(r)out.push(r); r=w.length>tekens?w.slice(0,tekens-1)+"…":w; }
  if(r)out.push(r); if(out.length>regels){out.length=regels; out[regels-1]=out[regels-1].slice(0,tekens-1).replace(/…$/,"")+"…";} return out;
}
function kastSVG(K,R,kleur){
  const rh=MODH+30, W=R.per*MODW+24, H=R.rijen.length*rh+14, o=[];
  o.push(`<rect x="1" y="1" width="${W-2}" height="${H-2}" rx="10" fill="var(--bg)" stroke="var(--line)" stroke-width="1.5"/>`);
  R.rijen.forEach((rij,i)=>{const y=i*rh+22;
    o.push(`<rect x="12" y="${y+MODH/2-9}" width="${R.per*MODW}" height="18" fill="var(--line)"/>`);
    for(const t of rij){const n=t.n,x=12+t.x*MODW,w=t.b*MODW-3,cx=x+w/2,on=n.id===sel, col=n.status==="gepland"?"var(--plan)":"var(--fg)";
      const spc=n.soort==="diff"?`${n.idn||"?"} mA`:n.In?(n.curve||"")+n.In+" A":"";
      const kop=n.code||(n.soort==="diff"?"Δ":n.soort==="scheider"?"S":n.soort==="klem"?"K":"");
      const regels=kort(n.naam||SOORTEN[n.soort],Math.max(3,Math.floor(w/5.6)),3);
      o.push(`<g data-id="${n.id}" style="cursor:pointer"><title>${esc([n.code,n.naam||SOORTEN[n.soort],spec(n)].filter(Boolean).join(" · "))}</title>
        <rect x="${x}" y="${y}" width="${w}" height="${MODH}" rx="4" fill="${on?"var(--accent-soft)":"var(--panel)"}" stroke="${on?"var(--accent)":n.status==="gepland"?col:"#BDB6AB"}" stroke-width="${on?2:1.2}" ${n.status==="gepland"?`stroke-dasharray="5 3"`:""}/>
        ${t.diff?`<rect x="${x+3}" y="${y+3}" width="${w-6}" height="5" rx="2" fill="${kleur(t.diff)}"/>`:""}
        <text x="${cx}" y="${y+27}" text-anchor="middle" font-size="16" font-weight="700" fill="${col}">${esc(kop)}</text>
        <text x="${cx}" y="${y+42}" text-anchor="middle" font-size="11" fill="${col}">${esc(spc)}</text>
        ${regels.map((r,j)=>`<text x="${cx}" y="${y+59+j*11.5}" text-anchor="middle" font-size="9.5" fill="var(--muted)">${esc(r)}</text>`).join("")}
        ${n.fase?`<text x="${cx}" y="${y+MODH-6}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${n.fase==="3F"?"var(--accent)":`var(--${esc(n.fase)})`}">${esc(n.fase)}</text>`:""}
        ${n.status==="controleren"?`<circle cx="${x+w-7}" cy="${y+15}" r="3.5" fill="var(--warn)"/>`:""}</g>`);}
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px" font-family="Arial, Helvetica, sans-serif" role="img" aria-label="Vooraanzicht ${esc(K.naam)}">${o.join("")}</svg>`;
}
function renderKasten(){
  const box=$("#kastbox"); if(!box||box.hidden)return;
  const diffs=[]; walk(cur().root,n=>{if(n.soort==="diff"&&n.status!=="vervalt")diffs.push(n.id);});
  const kleur=d=>DIFFKLEUR[diffs.indexOf(d.id)%DIFFKLEUR.length];
  box.innerHTML=kasten().map(K=>{
    const T=kastInhoud(K), R=kastRijen(K,T), p=kastPunt(K.id), F=p&&floorById(p.verdieping), v=K.via;
    const chips=[`<b>${T.filter(t=>t.n.soort==="automaat").length}</b> kringen`,`<b>${R.gebruikt}</b> modules gebruikt`,
      R.echt&&R.nodig>R.echt?`<b>past niet</b> in ${R.echt} ${R.echt===1?"rij":"rijen"} van ${R.per}`:`<b>${R.vrij}</b> vrij`];
    return `<section class="kast"><header><h2><button class="kastnaam" data-id="${K.id}" title="Gegevens van deze kast bewerken">${esc(K.naam)}</button></h2>
      <div class="summary">${chips.map(c=>`<span class="chip">${c}</span>`).join("")}</div>
      <button class="kastplan" data-kastplan="${K.id}">${F?`Op het plan: ${esc(F.naam)}`:"Zet op het grondplan"}</button></header>
      ${v?`<p class="hint">Gevoed via ${esc([v.code,v.naam||SOORTEN[v.soort]].filter(Boolean).join(" · "))}${spec(v)?` (${esc(spec(v))})`:""}</p>`:""}
      ${T.length?`${kastSVG(K,R,kleur)}
      <div class="kasttabel"><table><thead><tr><th>Kring</th><th>Omschrijving</th><th>Toestel</th><th>Kabel</th><th>Fase</th><th>Differentieel</th></tr></thead><tbody>${T.map(({n,diff})=>
        `<tr class="krow ${n.id===sel?"sel":""}" tabindex="0" data-id="${n.id}"><td><b>${esc(n.code)}</b></td><td>${esc(n.naam||SOORTEN[n.soort])}</td><td>${esc([n.polen,n.In&&(n.curve||"")+n.In+" A",n.soort==="diff"&&n.difftype&&"type "+n.difftype].filter(Boolean).join(" · "))}</td><td>${esc(n.kabel)}</td><td>${esc(n.fase)}</td><td>${diff?`<i style="background:${kleur(diff)}"></i>${esc(diff.idn||"?")} mA`:"geen"}</td></tr>`).join("")}</tbody></table></div>`
      :`<p class="hint">Deze kast is nog leeg.</p>`}</section>`;}).join("")+
    `<p class="hint">De toestellen staan in de volgorde van het schema, dat is niet noodzakelijk hun echte plaats in de kast. De breedte volgt uit het aantal polen; pas ze aan bij het toestel als ze niet klopt. Een kast toevoegen: voeg een toestel toe en kies als soort Kast / bord.</p>`;
}
// Kast op het grondplan: elke kast staat er één keer op
function kiesKast(id){const L=kasten(); pKast=id||(L.some(k=>k.id===pKast)&&!kastPunt(pKast)?pKast:(L.find(k=>!kastPunt(k.id))||L[0]).id);}
function zetKast(s){
  let p=kastPunt(pKast); if(!p){p={id:uid(),kring:pKast,soort:"kast",aantal:"1",variant:"",verdieping:floor,x:0,y:0};pts().push(p);}
  Object.assign(p,{verdieping:floor,x:s.x,y:s.y}); if(snapPoint(floor,p))spreadPoint(floor,p,pts());
  selPt=p.id;sel=null;tool="select";touch(false);renderPlan();renderEdit();
}
function renderKastPuntEdit(box,p){
  const F=floorById(p.verdieping);
  box.innerHTML=`<h2>${esc(kastNaam(p.kring))}</h2><p class="hint">Schakel- en verdeelbord · ${esc(F?F.naam:"")}</p>
  <div class="actions"><button data-kasttoon="${p.kring}">Toon de inhoud</button><button class="danger" id="qDel">Verwijder punt</button><button id="qDone">Klaar</button></div>
  <p class="hint">Je haalt de kast hiermee enkel van het plan, niet uit het schema. Het AREI vraagt de plaats van elk verdeelbord op het situatieplan.</p>`;
}
document.addEventListener("click",e=>{
  const a=e.target.closest("[data-kastplan]"), b=e.target.closest("[data-kasttoon]");
  if(a){const p=kastPunt(a.dataset.kastplan); sel=null; selWall=null; floorEdit=false; pKring="";
    if(p&&floorById(p.verdieping)){floor=p.verdieping;selPt=p.id;tool="select";}else{selPt=null;tool="kast";kiesKast(a.dataset.kastplan);}
    setView("plan");renderEdit();}
  if(b){sel=b.dataset.kasttoon;selPt=null;view="kast";render();document.querySelector(`.kastnaam[data-id="${sel}"]`)?.scrollIntoView({block:"start"});}
});
