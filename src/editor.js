function drawOnly(){$("#drawbox").innerHTML=drawSVG(cur(),UIC);renderKasten();}
function setView(v){view=v;try{localStorage.setItem("draed-view",v);}catch(e){}
  $("#vDraw").setAttribute("aria-selected",v==="draw");$("#vList").setAttribute("aria-selected",v==="list");$("#vPlan").setAttribute("aria-selected",v==="plan");$("#vKast").setAttribute("aria-selected",v==="kast");
  $("#drawbox").hidden=v!=="draw";$("#drawbar").hidden=v!=="draw";$("#treebox").hidden=v!=="list";$("#planbox").hidden=v!=="plan";$("#kastbox").hidden=v!=="kast";
  $("#viewHint").textContent=v==="plan"?"":"Klik op een kring om ze te bewerken, op + om er een toe te voegen.";
  renderPlan();renderKasten();}
function walk(n,fn,parent=null,depth=0){fn(n,parent,depth);(n.children||[]).forEach(c=>walk(c,fn,n,depth+1));}
function find(id){let r=null;walk(cur().root,(n,p)=>{if(n.id===id)r={n,p};});return r;}

function render(){
  // tabs
  $("#tabs").innerHTML=data.schemas.map((s,i)=>`<button class="tab" role="tab" aria-selected="${i===data.actief}" data-i="${i}">${esc(s.naam||"Naamloos")}</button>`).join("")+
    `<button class="tab" id="dupBtn" title="Maak een kopie van dit schema">+ Kopie</button>`;
  $("#mNaam").value=cur().naam||""; $("#mBron").value=cur().bron||"";
  // tree
  const li=n=>{
    const kids=(n.children||[]).length?`<ul>${n.children.map(li).join("")}</ul>`:"";
    const f=n.fase?`<span class="fase ${n.fase==="3F"?"F3":esc(n.fase)}">${esc(n.fase)}</span>`:"";
    const pill=n.status&&n.status!=="bestaand"?`<span class="pill ${esc(n.status)}">${esc(n.status)}</span>`:"";
    return `<li><div class="row ${n.id===sel?"sel":""} ${n.status==="vervalt"?"vervalt":""}" tabindex="0" data-id="${n.id}">
      <span class="sym">${sym(n.soort)}</span>${n.code?`<span class="code">${esc(n.code)}</span>`:""}
      <span class="txt"><span class="nm">${esc(n.naam||SOORTEN[n.soort])}</span><br><span class="spec">${esc(spec(n))||"&nbsp;"}</span></span>${f}${pill}</div>${kids}</li>`;
  };
  $("#tree").innerHTML=li(cur().root);
  drawOnly(); setView(view);
  renderSummary(); renderEdit();
}
function renderSummary(){
  let kringen=0,contr=0,plan=0,leeg=0; const w=[];
  walk(cur().root,(n)=>{
    if(n.status==="vervalt")return;
    if(n.soort==="automaat"){kringen++; if(!n.In||(!n.kabel&&n.status!=="gepland"))leeg++;}
    if(n.status==="controleren")contr++; if(n.status==="gepland")plan++;
    if(n.soort==="diff"&&String(n.idn)==="30"){
      let c=0; walk(n,(m)=>{if(m!==n&&m.soort==="automaat"&&m.status!=="vervalt")c++;});
      if(c>8)w.push(`${esc(n.naam||"30 mA")}: ${c} kringen achter één 30 mA (AREI: maximaal 8).`);
    }
  });
  // AREI Boek 1, 3.1.2.3: het situatieplan duidt de plaats van de schakel- en verdeelborden aan
  if(pts().length)kasten().filter(k=>!kastPunt(k.id)).forEach(k=>w.push(`${esc(k.naam)} staat nog niet op het grondplan (AREI: verplicht op het situatieplan).`));
  $("#summary").innerHTML=`<span class="chip"><b>${kringen}</b> kringen</span><span class="chip"><b>${contr}</b> te controleren</span><span class="chip"><b>${plan}</b> gepland</span><span class="chip"><b>${leeg}</b> zonder kaliber of kabel</span>`;
  $("#warns").innerHTML=w.map(x=>`<li>${x}</li>`).join("");
}
function opt(list,v){return list.map(o=>{const [val,lab]=Array.isArray(o)?o:[o,o||"–"];return `<option value="${esc(val)}" ${String(v)===String(val)?"selected":""}>${esc(lab)}</option>`}).join("");}
function renderEdit(){
  const box=$("#edit"); if(selWall!==null&&view==="plan"&&tool==="muur"&&renderWallEdit(box))return; if(selOp&&view==="plan"&&isBouw(tool)&&renderOpEdit(box))return; if(selPt&&renderPointEdit(box))return; if(floorEdit&&view==="plan"&&renderFloorEdit(box))return; const f=sel&&find(sel);
  if(!f){box.innerHTML=`<h2>Niets gekozen</h2><p class="hint">Klik op een kring, differentieel of kast om ze te bewerken. Van daaruit voeg je ook kringen toe.</p>`;return;}
  const n=f.n, s=n.soort, isRoot=!f.p;
  const show=k=>({polen:s!=="kast"&&s!=="klem",In:["automaat","diff","scheider"].includes(s),curve:s==="automaat",idn:s==="diff",difftype:s==="diff",
    kabel:["automaat","voeding"].includes(s),plaatsing:s==="automaat",fase:["automaat","klem"].includes(s),punten:s==="automaat"})[k]!==false;
  box.innerHTML=`<h2>${esc(n.code?n.code+" · ":"")}${esc(n.naam||SOORTEN[s])}</h2>
  <div class="fields">
    <label for="fSoort">Soort<select id="fSoort" data-k="soort">${opt(Object.entries(SOORTEN),s)}</select></label>
    <label for="fStatus">Status<select id="fStatus" data-k="status">${opt(Object.entries(STATUS),n.status)}</select></label>
    <label for="fCode">Kringcode<input id="fCode" data-k="code" value="${esc(n.code)}" placeholder="bv. W"></label>
    <label for="fNaam" class="${s==="automaat"?"":"full"}">Omschrijving<input id="fNaam" data-k="naam" value="${esc(n.naam)}"></label>
    ${show("polen")?`<label for="fPolen">Polen<select id="fPolen" data-k="polen">${opt(["","1P","1P+N","2P","3P","3N","4P"],n.polen)}</select></label>`:""}
    ${show("In")&&["automaat","diff","scheider"].includes(s)?`<label for="fIn">Kaliber (A)<input id="fIn" data-k="In" inputmode="numeric" value="${esc(n.In)}" placeholder="bv. 20"></label>`:""}
    ${s==="automaat"?`<label for="fCurve">Curve<select id="fCurve" data-k="curve">${opt(["","B","C","D"],n.curve)}</select></label>`:""}
    ${s==="diff"?`<label for="fIdn">Gevoeligheid<select id="fIdn" data-k="idn">${opt([["",""],["30","30 mA"],["100","100 mA"],["300","300 mA"]],n.idn)}</select></label>
      <label for="fType">Type<select id="fType" data-k="difftype">${opt(["","A","AC","F","B"],n.difftype)}</select></label>`:""}
    ${["automaat","voeding"].includes(s)?`<label for="fKabel">Kabel<input id="fKabel" data-k="kabel" value="${esc(n.kabel)}" placeholder="bv. XVB 3G2,5"></label>`:""}
    ${s==="automaat"?`<label for="fPlaats">Plaatsing<input id="fPlaats" data-k="plaatsing" value="${esc(n.plaatsing)}" placeholder="buis in muur, op wand..."></label>`:""}
    ${["automaat","klem"].includes(s)?`<label for="fFase">Fase<select id="fFase" data-k="fase">${opt(["","L1","L2","L3","3F"],n.fase)}</select></label>`:""}
    ${s==="automaat"?`<label for="fPunten" class="full">Punten op de kring<input id="fPunten" data-k="punten" value="${esc(n.punten)}" placeholder="bv. 4 stopcontacten, 2 lichtpunten"></label>`:""}
    ${s==="kast"||isRoot?`<label for="fRij">Modules per rij<input id="fRij" data-k="rij" type="number" min="4" max="48" value="${esc(n.rij)}" placeholder="${RIJ}"></label><label for="fRijen">Rijen in de kast<input id="fRijen" data-k="rijen" type="number" min="1" max="12" value="${esc(n.rijen)}" placeholder="automatisch"></label>`
      :`<label for="fMod">Breedte (modules)<input id="fMod" data-k="modules" type="number" min="1" max="24" value="${esc(n.modules)}" placeholder="${breedte({...n,modules:""})}"></label>`}
    <label for="fOpm" class="full">Opmerking<textarea id="fOpm" data-k="opm">${esc(n.opm)}</textarea></label>
  </div>
  ${isRoot?"":`<label for="fMove">Verplaats naar<select id="fMove">${moveTargets(n,f.p)}</select></label>`}
  <div class="actions">
    <button id="aChild">+ Eronder</button>
    ${isRoot?"":`<button id="aSib">+ Ernaast</button><button id="aUp" aria-label="Omhoog">↑</button><button id="aDown" aria-label="Omlaag">↓</button><button id="aDup">Dupliceer</button><button class="danger" id="aDel">Verwijder</button>`}
  </div>
  <p class="hint">"Eronder" hangt een nieuwe kring achter dit toestel; "Ernaast" zet er een op hetzelfde niveau.</p>`;
}
