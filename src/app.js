// dræd: ongedaan maken, bestanden openen en bewaren, gebeurtenissen

// ---- ongedaan maken / opnieuw ----
let hist=[], fut=[], lastSnap=null, lastKey="", lastTime=0;
function snapNow(){return JSON.stringify(data);}
function record(){const s=snapNow(); if(lastSnap===null){lastSnap=s;return;} if(s===lastSnap)return;
  const key=(document.activeElement&&/INPUT|TEXTAREA/.test(document.activeElement.tagName))?document.activeElement.id:"";
  const now=Date.now(); const merge=key&&key===lastKey&&now-lastTime<1500;
  if(!merge){hist.push(lastSnap); if(hist.length>200)hist.shift();}
  fut=[]; lastSnap=s; lastKey=key; lastTime=now; undoState();}
function undoState(){$("#undoBtn").disabled=!hist.length;$("#redoBtn").disabled=!fut.length;}
function restore(s){data=JSON.parse(s);lastSnap=s;lastKey="";if(data.actief>=data.schemas.length)data.actief=0;
  if(sel&&!find(sel))sel=null; if(selPt&&!pts().some(q=>q.id===selPt))selPt=null; if(selWall!==null&&!((floorById(floor)||{}).muren||[])[selWall])selWall=null; if(selOp&&!gekozenOp())selOp=null; volgers=null;
  dirty=true;render();setState();undoState();
  keepDraft();}
function undo(){if(!hist.length)return;fut.push(snapNow());restore(hist.pop());}
function redo(){if(!fut.length)return;hist.push(snapNow());restore(fut.pop());}
function moveTargets(n,parent){
  const banned=new Set();walk(n,m=>banned.add(m.id));
  const out=[];walk(cur().root,(m,p,d)=>{
    if(banned.has(m.id)||m.status==="vervalt")return;
    const ok=m.soort==="diff"||m.soort==="kast"||m.soort==="scheider"||m.soort==="voeding";
    if(!ok)return;
    const lab=(m.code?m.code+" · ":"")+(m.naam||SOORTEN[m.soort])+(m.soort==="diff"&&m.idn&&!/mA/.test(m.naam||"")?` (${m.idn} mA)`:"");
    out.push([m.id,"\u00a0\u00a0".repeat(d)+lab]);});
  return `<option value="">Kies een plaats...</option>`+out.map(([id,l])=>`<option value="${id}" ${id===parent.id?"disabled":""}>${esc(l)}${id===parent.id?" (huidig)":""}</option>`).join("");
}
// ---- bestanden ----
// Een project is één JSON-bestand (*.draed.json). Het blijft op je eigen computer: de editor leest en schrijft
// het rechtstreeks (File System Access API in Chrome en Edge) of via openen en downloaden in andere browsers.
// Draait dræd op een eigen server, dan gaan Openen en Bewaren via src/server.js naar die server.
let fileHandle=null, fileName="", draftTimer=null;
const FORMAAT="draed", VERSIE=3; // 3: punten van de soort "kast", ramen en deuren per verdieping, en modules, rij en rijen bij toestellen en kasten (alle optioneel)
function migrate(d){
  if(!d||!Array.isArray(d.schemas)||!d.schemas.length)throw new Error("Dit is geen dræd-project: er staat geen lijst 'schemas' in.");
  d.formaat=FORMAAT; d.versie=VERSIE;
  if(!Array.isArray(d.verdiepingen))d.verdiepingen=[];
  if(typeof d.actief!=="number"||d.actief>=d.schemas.length)d.actief=0;
  if(!d.net)d.net="3 x 400V + N";
  d.schemas.forEach(s=>{s.punten=s.punten||[];});
  return d;
}
function newProject(){
  const id=uid();
  return {formaat:FORMAAT,versie:VERSIE,net:"3 x 400V + N",actief:0,
    verdiepingen:[{id:"v1",naam:"Gelijkvloers",w:1000,h:800,plan:"",muren:[],achtergrond:""}],
    schemas:[{id,naam:"Nieuw schema",bron:"",punten:[],root:{id:uid(),soort:"voeding",code:"",naam:"Aansluiting net",polen:"3N",In:"",curve:"",idn:"",difftype:"",kabel:"",plaatsing:"",fase:"",punten:"",status:"bestaand",opm:"",
      children:[{id:uid(),soort:"diff",code:"",naam:"Algemene differentieel",polen:"4P",In:"40",curve:"",idn:"300",difftype:"A",kabel:"",plaatsing:"",fase:"",punten:"",status:"bestaand",opm:"",children:[]}]}}]};
}
function keepDraft(){clearTimeout(draftTimer);autosave();
  const zet=server=>localStorage.setItem("draed-draft",JSON.stringify({fileName,server,data}));
  draftTimer=setTimeout(()=>{try{zet(server);}catch(e){try{zet(server&&{...server,basis:undefined});}catch(e2){}}},600);} // zonder basis als de opslag vol is
function clearDraft(){clearTimeout(draftTimer);try{localStorage.removeItem("draed-draft");}catch(e){}}
function load(d,name,handle){
  loadNr++; data=migrate(d); fileName=name||""; fileHandle=handle||null; server=null; sel=null; selPt=null; selWall=null; selOp=null; floorEdit=false; floor="";
  hist=[];fut=[];lastSnap=snapNow();dirty=false;render();setState();undoState();
  const db=$("#drawbox"); db.scrollTop=db.scrollHeight;
}
function touch(rerenderTree=true){dirty=true;record();setState();if(rerenderTree){const keep=document.activeElement&&document.activeElement.id;render();if(keep&&$("#"+keep))$("#"+keep).focus();}else{renderSummary();drawOnly();renderPlan();}
  keepDraft();}
function setState(msg,cls){
  const st=$("#state"); st.className="state "+(cls||(dirty?"dirty":""));
  $("#stateTxt").textContent=msg||(dirty?"Niet bewaard":(online?server:fileName)?(online?"Bewaard op de server":"Bewaard"):"Nog niet bewaard");
  $("#fileTxt").textContent=fileName||"Nieuw project";
  $("#saveBtn").disabled=false;
}
const canPick=()=>typeof window.showOpenFilePicker==="function"&&typeof window.showSaveFilePicker==="function";
const PICK={types:[{description:"dræd-project",accept:{"application/json":[".json"]}}]};
function suggested(){return server?server.naam+".draed.json":fileName||((cur().naam||"project").replace(/[^\w\- ]+/g,"").trim().replace(/\s+/g,"-").toLowerCase()||"project")+".draed.json";}
function openFile(){if(online)showProjects();else return openLocal();}
async function openLocal(){
  if(canPick()){try{const [h]=await showOpenFilePicker(PICK);const f=await h.getFile();load(JSON.parse(await f.text()),f.name,h);clearDraft();}
    catch(e){if(e&&e.name==="AbortError")return;setState(e.message||"Openen mislukt","err");}return;}
  $("#openInput").click();
}
function download(text,name,type){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},2000);}
async function saveFile(asNew){
  if(online){saveOnline(asNew);return;}
  const text=JSON.stringify(data,null,1);
  try{
    if(canPick()&&(asNew||!fileHandle)){fileHandle=await showSaveFilePicker({...PICK,suggestedName:suggested()});fileName=fileHandle.name;}
    if(canPick()&&fileHandle){const w=await fileHandle.createWritable();await w.write(text);await w.close();}
    else{fileName=suggested();download(text,fileName,"application/json");}
    dirty=false;clearDraft();setState();
  }catch(e){if(e&&e.name==="AbortError")return;setState("Bewaren mislukt: "+(e.message||e),"err");}
}
function fname(ext){return (cur().naam||"eendraadschema").replace(/[^\w\- ]+/g,"").trim().replace(/\s+/g,"-").toLowerCase()+"."+ext;}
function exportFile(text,name,kind){
  download(text,name,kind==="eds"?"text/plain":"image/svg+xml");
  const box=$("#exp"); box.hidden=false;
  $("#expMsg").innerHTML=kind==="eds"
    ?`${esc(name)} is gedownload. Open <b>eendraadschema.goethals-jacobs.be</b>, kies Bestand en Openen, en selecteer het bestand. De tool tekent het eendraadschema en de situatieschema's met de AREI-symbolen en maakt er een PDF van. Kringen die op "vervalt" staan, gaan niet mee.`
    :`${esc(name)} is gedownload: een werktekening van het eendraadschema. Voor de keuring gebruik je de .eds-export.`;
}
function confirmBox(text,yes,onYes){const box=$("#confirm");box.hidden=false;$("#confirmTxt").textContent=text;$("#confirmYes").textContent=yes;box._yes=onYes;}

// events
document.addEventListener("click",e=>{
  // Menu Meer: sluit bij een keuze of een klik ernaast
  const mm=$("#moreMenu"); if(mm.open&&!e.target.closest("#moreMenu summary"))mm.open=false;
  const add=e.target.closest("[data-add]");
  if(add){const g=find(add.dataset.add);if(g){const b={id:uid(),soort:"automaat",code:"",naam:"Nieuwe kring",polen:"2P",In:"",curve:"",idn:"",difftype:"",kabel:"",plaatsing:"",fase:"",punten:"",status:"gepland",opm:"",children:[]};(g.n.children=g.n.children||[]).push(b);sel=b.id;touch();}return;}
  const hit=e.target.closest("#drawbox [data-id],#kastbox [data-id]");
  if(hit){sel=hit.dataset.id;selPt=null;const hn=find(sel);if(hn&&hn.n.soort==="automaat")pKring=sel;render();if(innerWidth<=900)$("#edit").scrollIntoView({behavior:"smooth",block:"start"});return;}
  if(e.target.id==="vDraw"){setView("draw");return;} if(e.target.id==="vList"){setView("list");return;} if(e.target.id==="vKast"){setView("kast");return;}
  if(e.target.id==="vPlan"){const s=sel&&find(sel);if(s&&s.n.soort==="automaat")pKring=s.n.id;setView("plan");return;}
  const fl=e.target.closest("[data-floor]"); if(fl){floor=fl.dataset.floor;selPt=null;selWall=null;selOp=null;try{localStorage.setItem("draed-floor",floor);}catch(er){}renderPlan();renderEdit();return;}
  if(e.target.id==="floorAdd"){const n=floors().length+1,id="v"+uid();floors().push({id,naam:"Verdieping "+n,w:1000,h:800,plan:"",muren:[],achtergrond:""});floor=id;floorEdit=true;selPt=null;touch(false);renderPlan();renderEdit();$("#vNaam")?.select();return;}
  if(e.target.id==="floorManage"){floorEdit=!floorEdit;selPt=null;renderPlan();renderEdit();return;}
  if(e.target.id==="vDone"){floorEdit=false;renderPlan();renderEdit();return;}
  if(e.target.id==="vScanDel"){const F=floorById(floor);if(F){F.achtergrond="";touch(false);renderPlan();renderEdit();}return;}
  if(e.target.id==="vDel"){const b=e.target;if(!b.classList.contains("armed")){b.classList.add("armed");b.textContent="Zeker? Dit wist ook de punten";setTimeout(()=>{if(b.isConnected){b.classList.remove("armed");renderEdit();}},3500);return;}
    data.schemas.forEach(s=>{s.punten=(s.punten||[]).filter(p=>p.verdieping!==floor);});data.verdiepingen=floors().filter(f=>f.id!==floor);floor="";floorEdit=false;touch(false);renderPlan();renderEdit();return;}
  const tb=e.target.closest("[data-tool]"); if(tb){tool=tb.dataset.tool;selWall=null;selOp=null;if(isBouw(tool))selPt=null;if(tool==="kast"){selPt=null;pKring="";kiesKast();}renderPlan();renderEdit();return;}
  if(e.target.id==="wDel"){deleteWall();return;}
  if(e.target.id==="wDone"){selWall=null;renderPlan();renderEdit();return;}
  if(e.target.id==="qDone"){selPt=null;renderPlan();renderEdit();return;}
  if(e.target.id==="qDel"){const b=e.target;if(!b.classList.contains("armed")){b.classList.add("armed");b.textContent="Zeker?";setTimeout(()=>{if(b.isConnected){b.classList.remove("armed");b.textContent="Verwijder punt";}},3500);return;}
    cur().punten=pts().filter(q=>q.id!==selPt);selPt=null;touch(false);renderPlan();renderEdit();return;}
  if(e.target.id==="undoBtn"){undo();return;} if(e.target.id==="redoBtn"){redo();return;}
  if(e.target.id==="edsBtn"){exportFile(toEDS(cur(),floors(),data.net),fname("eds"),"eds");return;}
  if(e.target.id==="openBtn"){if(dirty)confirmBox("Je wijzigingen zijn nog niet bewaard. Toch een ander bestand openen?","Openen",openFile);else openFile();return;}
  if(e.target.id==="newBtn"){const go=()=>{load(newProject(),"",null);clearDraft();};if(dirty)confirmBox("Je wijzigingen zijn nog niet bewaard. Toch een nieuw project beginnen?","Nieuw project",go);else go();return;}
  if(e.target.id==="demoBtn"){const go=()=>loadDemo();if(dirty)confirmBox("Je wijzigingen zijn nog niet bewaard. Toch het voorbeeld openen?","Voorbeeld openen",go);else go();return;}
  if(e.target.id==="saveAsBtn"){saveFile(true);return;}
  if(e.target.id==="confirmYes"){const b=$("#confirm");b.hidden=true;b._yes&&b._yes();return;}
  if(e.target.id==="confirmNo"){$("#confirm").hidden=true;return;}
  if(e.target.id==="draftYes"){const d=window._draft;$("#draft").hidden=true;if(d){load(d.data,d.fileName||"",null);server=online&&d.server||null;dirty=true;keepDraft();setState();}return;}
  if(e.target.id==="draftNo"){$("#draft").hidden=true;clearDraft();return;}
  if(e.target.id==="svgBtn"){exportFile('<?xml version="1.0" encoding="UTF-8"?>\n'+drawSVG(cur(),PRINTC),fname("svg"),"svg");return;}
  if(e.target.id==="expClose"){$("#exp").hidden=true;return;}
  const row=e.target.closest(".row"); if(row){sel=row.dataset.id;selPt=null;const rn=find(sel);if(rn&&rn.n.soort==="automaat")pKring=sel;render();if(innerWidth<=900)$("#edit").scrollIntoView({behavior:"smooth",block:"start"});return;}
  const tab=e.target.closest(".tab[data-i]"); if(tab){data.actief=+tab.dataset.i;sel=null;render();return;}
  const id=e.target.id;
  if(id==="dupBtn"){const c=JSON.parse(JSON.stringify(cur()));c.id=uid();c.naam=(c.naam||"Schema")+" (kopie)";const mp={};walk(c.root,n=>{const o=n.id;n.id=uid();mp[o]=n.id;});(c.punten||[]).forEach(q=>{q.id=uid();q.kring=mp[q.kring]||q.kring;});data.schemas.push(c);data.actief=data.schemas.length-1;sel=null;touch();return;}
  if(id==="saveBtn"){saveFile(false);return;}
  if(id==="ioBtn"){$("#io").hidden=!$("#io").hidden;$("#ioText").value=JSON.stringify(data,null,1);$("#ioMsg").textContent="";return;}
  if(id==="ioClose"){$("#io").hidden=true;return;}
  if(id==="copyBtn"){const t=$("#ioText");t.value=JSON.stringify(data,null,1);
    navigator.clipboard?.writeText(t.value).then(()=>$("#ioMsg").textContent="Gekopieerd",()=>{t.select();$("#ioMsg").textContent="Geselecteerd: druk Ctrl+C";})??(t.select(),$("#ioMsg").textContent="Geselecteerd: druk Ctrl+C");return;}
  if(id==="importBtn"){try{const d=migrate(JSON.parse($("#ioText").value));data=d;sel=null;selPt=null;touch();$("#ioMsg").textContent="Geïmporteerd";}catch(err){$("#ioMsg").textContent=err.message&&/dræd/.test(err.message)?err.message:"Dit is geen geldige JSON.";}return;}
  const f=sel&&find(sel); if(!f)return; const {n,p}=f;
  const blank=()=>({id:uid(),soort:"automaat",code:"",naam:"Nieuwe kring",polen:"2P",In:"",curve:"",idn:"",difftype:"",kabel:"",plaatsing:"",fase:"",punten:"",status:"gepland",opm:"",children:[]});
  if(id==="aChild"){const b=blank();(n.children=n.children||[]).push(b);sel=b.id;touch();}
  if(!p)return; const arr=p.children, i=arr.indexOf(n);
  if(id==="aSib"){const b=blank();arr.splice(i+1,0,b);sel=b.id;touch();}
  if(id==="aUp"&&i>0){arr.splice(i,1);arr.splice(i-1,0,n);touch();$("#aUp")?.focus();}
  if(id==="aDown"&&i<arr.length-1){arr.splice(i,1);arr.splice(i+1,0,n);touch();$("#aDown")?.focus();}
  if(id==="aDup"){const c=JSON.parse(JSON.stringify(n));walk(c,m=>m.id=uid());arr.splice(i+1,0,c);sel=c.id;touch();}
  if(id==="aDel"){const b=e.target; if(!b.classList.contains("armed")){b.classList.add("armed");b.textContent=n.children?.length?"Ook alles eronder wissen?":"Zeker?";setTimeout(()=>{if(b.isConnected){b.classList.remove("armed");b.textContent="Verwijder";}},3500);return;}
    const gone=new Set();walk(n,m=>gone.add(m.id));cur().punten=pts().filter(q=>!gone.has(q.kring));
    arr.splice(i,1);sel=p.id;touch();}
});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&$("#moreMenu").open){$("#moreMenu").open=false;$("#moreMenu summary").focus();return;}
  const mod=e.ctrlKey||e.metaKey, inField=/INPUT|TEXTAREA/.test(e.target.tagName);
  if(mod&&(e.key==="s"||e.key==="S")){e.preventDefault();saveFile(e.shiftKey);return;}
  if(mod&&(e.key==="o"||e.key==="O")){e.preventDefault();$("#openBtn").click();return;}
  if(mod&&!inField&&(e.key==="z"||e.key==="Z")&&!e.shiftKey){e.preventDefault();undo();return;}
  if(mod&&!inField&&((e.key==="y"||e.key==="Y")||((e.key==="z"||e.key==="Z")&&e.shiftKey))){e.preventDefault();redo();return;}
  if(selWall!==null&&tool==="muur"&&(e.key==="Delete"||e.key==="Backspace")&&!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)){deleteWall();e.preventDefault();return;}
  if(selOp&&isBouw(tool)&&view==="plan"&&(e.key==="Delete"||e.key==="Backspace")&&!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)){deleteOp();e.preventDefault();return;}
  if(selPt&&(e.key==="Delete"||e.key==="Backspace")&&!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)){cur().punten=pts().filter(q=>q.id!==selPt);selPt=null;touch(false);renderPlan();renderEdit();e.preventDefault();return;}const row=e.target.closest&&e.target.closest(".row,.krow");if(row&&(e.key==="Enter"||e.key===" ")){e.preventDefault();row.click();}});
document.addEventListener("input",e=>{
  const t=e.target;
  if(t.id==="mNaam"){cur().naam=t.value;touch(false);document.querySelector(`.tab[data-i="${data.actief}"]`).textContent=t.value||"Naamloos";return;}
  if(t.id==="mBron"){cur().bron=t.value;touch(false);return;}
  if(t.id==="fMove"&&t.value&&sel){const f=find(sel),dst=find(t.value);if(f&&f.p&&dst){
      const arr=f.p.children;arr.splice(arr.indexOf(f.n),1);(dst.n.children=dst.n.children||[]).push(f.n);touch();}return;}
  if(t.id==="pKringNaam"||t.id==="qKringNaam"){const kid=t.id==="pKringNaam"?pKring:(pts().find(x=>x.id===selPt)||{}).kring;const k=kid&&find(kid);
    if(k){k.n.naam=t.value;touch(false);const r=document.querySelector(`.row[data-id="${kid}"] .nm`);if(r)r.textContent=t.value||"Kring";}return;}
  if(t.id==="pKring"&&tool==="kast"){pKast=t.value;renderPlan();return;}
  if(t.id==="pKring"){pKring=t.value;if(tool==="select")tool="stopcontact";renderPlan();return;}
  if(t.id==="kleurToggle"){kringKleur=t.checked;try{localStorage.setItem("draed-kringkleur",kringKleur?"1":"0");}catch(er){}renderPlan();return;}
  if(t.id==="scanToggle"){showScan=t.checked;try{localStorage.setItem("draed-scan",showScan?"1":"0");}catch(er){}renderPlan();return;}
  if(t.id==="vNaam"){const F=floorById(floor);if(F){F.naam=t.value;touch(false);const b=document.querySelector(`[data-floor="${floor}"]`);if(b)b.firstChild.textContent=t.value||"Verdieping";}return;}
  if(t.id==="wDikte"){wDikte=+t.value||18;return;}
  if(t.dataset&&t.dataset.w&&selWall!==null){const v=parseFloat(t.value);if(!isFinite(v))return;const k=+t.dataset.w;
    changeWallsKeep(M=>{const w=M[selWall];if(!w)return;const oud=[...w];w[k]=k===4?Math.max(1,v):v;if(w[1]>w[2])[w[1],w[2]]=[w[2],w[1]];if(k>2)openingenVolgen(floorById(floor),oud,w);});return;}
  if(t.id==="mNet"){data.net=t.value;touch(false);return;}
  if(t.type==="file")return;
  const q=t.dataset&&t.dataset.q;
  if(q&&selPt){const p=pts().find(x=>x.id===selPt);if(!p)return;p[q]=t.value;
    if(q==="soort"){p.variant=p.soort==="schakelaar"?"enkelpolig":p.soort==="toestel"?"Aansluitpunt":"";p.aantal="1";}
    if(q==="kring")pKring=p.kring;
    touch(false);renderPlan();renderEdit();return;}
  const k=t.dataset&&t.dataset.k; if(!k||!sel)return; const f=find(sel); if(!f)return;
  f.n[k]=t.value;
  if(t.tagName==="SELECT"&&(k==="soort"))touch(true);
  else{ // update the row in place, keep focus in the field
    touch(false);
    const row=document.querySelector(`.row[data-id="${sel}"]`);
    if(row){const n=f.n;
      row.querySelector(".nm").textContent=n.naam||SOORTEN[n.soort];row.querySelector(".spec").textContent=spec(n)||" ";
      if(t.tagName==="SELECT"||k==="code"){render();t.id&&$("#"+t.id)?.focus();}}
  }
});
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
document.addEventListener("change",e=>{
  const t=e.target;
  if(t.id==="vPlan"&&t.files[0]){importPlan(t.files[0],false);return;}
  if(t.id==="vScan"&&t.files[0]){importPlan(t.files[0],true);return;}
  if(t.id==="openInput"&&t.files[0]){const f=t.files[0];f.text().then(x=>{load(JSON.parse(x),f.name,null);clearDraft();}).catch(err=>setState(err.message||"Openen mislukt","err"));t.value="";}
});

// ---- opstarten ----
async function loadDemo(){
  try{const r=await fetch("voorbeeld/demo.draed.json",{cache:"no-store"});if(!r.ok)throw 0;load(await r.json(),"",null);
    fileName="";setState("Voorbeeld: bewaar als je eigen bestand om het te houden");}
  catch(e){load(newProject(),"",null);}
}
async function boot(){
  const ps=$("#planSvg");ps.addEventListener("pointerdown",planDown);ps.addEventListener("pointermove",planMove);ps.addEventListener("pointerup",planUp);ps.addEventListener("pointercancel",planUp);
  let draft=null; try{draft=JSON.parse(localStorage.getItem("draed-draft")||"null");}catch(e){}
  if(!await bootServer())await loadDemo();
  if(draft&&draft.data){window._draft=draft;$("#draft").hidden=false;$("#draftTxt").textContent=`Er zijn niet-bewaarde wijzigingen${draft.fileName?` aan ${draft.fileName}`:""} van een vorige sessie.`;}
}
boot();
