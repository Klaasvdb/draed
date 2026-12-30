// dræd: projecten op een eigen server (server/draed.py). Zonder die server, zoals op GitHub Pages,
// blijft `online` onwaar en werkt dræd met bestanden op je eigen toestel.
let online=false, server=null, saving=false, loadNr=0; // server: {naam, etag, basis} van het geopende project, basis is de inhoud zoals die op de server staat; loadNr telt elke keer dat er een project geladen wordt
const apiUrl=naam=>"api/projecten"+(naam?"/"+encodeURIComponent(naam):"");
async function api(naam,opt={}){
  let r; try{r=await fetch(apiUrl(naam),{cache:"no-store",redirect:"manual",...opt});}
  catch(e){throw new Error("de server is niet bereikbaar");}
  if(r.type==="opaqueredirect"||r.status===401||r.status===403)throw new Error("je login is verlopen. Meld je aan in een nieuw tabblad en probeer opnieuw");
  return r;
}
async function apiFout(r){let t="";try{t=(await r.json()).fout;}catch(e){} return new Error(t||"fout "+r.status);}
async function serverList(){const r=await api();if(!r.ok)throw await apiFout(r);return r.json();}
async function openServer(naam){
  const r=await api(naam); if(!r.ok)throw await apiFout(r);
  const d=await r.json(); load(d,naam,null); server={naam,etag:r.headers.get("ETag"),basis:snapNow()}; pauze=false; setState();
}
// Caddy kan bij compressie een achtervoegsel of W/ toevoegen; de server vergelijkt met de oorspronkelijke waarde
const cleanTag=t=>{const m=/[0-9a-f]{32}/.exec(t||"");return m?`"${m[0]}"`:null;};
async function saveServer(naam,etag,auto){
  if(saving)return; saving=true; clearTimeout(autoTimer); if(!auto)pauze=false; setState("Bewaren...");
  const nr=loadNr, snap=snapNow();
  try{
    const r=await api(naam,{method:"PUT",body:snap,headers:{"Content-Type":"application/json",...(etag?{"If-Match":cleanTag(etag)}:{}),...(auto?{"Draed-Auto":"1"}:{})}});
    if(r.status===412){
      const nu=(await r.json()).etag; if(nr!==loadNr)return;
      if(nu&&etag&&server&&server.naam===naam){const ok=await haalBij(); if(nr!==loadNr)return; if(ok!==false){autosave(ok?0:1500);return;}}
      if(server&&server.naam===naam){pauze=true;setState("Niet bewaard: elders gewijzigd","err");}else setState();
      if(nu)confirmBox(etag?`"${naam}" is intussen op een ander toestel of in een ander tabblad gewijzigd, op dezelfde plaats als bij jou. Toch overschrijven met jouw versie? De andere versie blijft als oude versie op de server staan.`
        :`Er bestaat al een project "${naam}" op de server. Overschrijven? De vorige inhoud blijft als oude versie op de server staan.`,"Overschrijven",()=>saveServer(naam,nu));
      else confirmBox(`"${naam}" staat niet meer op de server. Opnieuw bewaren?`,"Bewaren",()=>saveServer(naam,null));
      return;
    }
    if(!r.ok)throw await apiFout(r);
    if(nr!==loadNr)return; // intussen een ander project geopend
    server={naam,etag:r.headers.get("ETag"),basis:snap}; pauze=false; fileName=naam; fileHandle=null;
    dirty=snapNow()!==snap; if(dirty)keepDraft();else clearDraft(); setState();
  }catch(e){setState("Bewaren mislukt: "+e.message,"err");if(auto)autosave(10000);}
  finally{saving=false;}
}

// ---- automatisch bewaren en bijwerken ----
// Elke wijziging gaat vanzelf naar de server, en wijzigingen van elders komen vanzelf binnen. Is er aan beide
// kanten gewijzigd, dan voegt voegSamen() ze samen; enkel bij een echte botsing komt er een vraag (pauze).
let autoTimer=null, pauze=false, kijkt=false, stuk=false;
const bezig=()=>!!(drag||odrag||wdraw);
function autosave(ms=1500){
  clearTimeout(autoTimer); if(!online||!server||pauze)return;
  autoTimer=setTimeout(()=>{if(!dirty||!server||pauze)return; if(saving||bezig())return autosave(); saveServer(server.naam,server.etag,true);},ms);
}
// Driewegsamenvoeging: b = gedeelde basis, m = mijn versie, t = versie op de server. Geeft null bij een botsing.
function voegSamen(b,m,t){
  const js=JSON.stringify, BOTST={}, isO=x=>x&&typeof x==="object"&&!Array.isArray(x), metId=a=>Array.isArray(a)&&a.every(x=>isO(x)&&x.id);
  const rond=(b,m,t)=>{
    const M=js(m), T=js(t), B=js(b);
    if(M===T||T===B)return m; if(M===B)return t;
    if(isO(b)&&isO(m)&&isO(t)){const r={};for(const k of new Set([...Object.keys(t),...Object.keys(m)])){const v=rond(b[k],m[k],t[k]);if(v!==undefined)r[k]=v;}return r;}
    if(metId(b)&&metId(m)&&metId(t)){
      const op=a=>new Map(a.map(x=>[x.id,x])), Bm=op(b), Mm=op(m), Tm=op(t);
      const orde=a=>js(a.map(x=>x.id).filter(i=>Bm.has(i)&&Mm.has(i)&&Tm.has(i)));
      const [eerst,dan]=(orde(m)!==orde(b)?[m,t]:[t,m]).map(a=>a.map(x=>x.id));
      dan.forEach((id,i)=>{if(!eerst.includes(id))eerst.splice(i?eerst.indexOf(dan[i-1])+1:0,0,id);});
      return eerst.map(id=>rond(Bm.get(id),Mm.get(id),Tm.get(id))).filter(x=>x!==undefined);
    }
    throw BOTST;
  };
  // Een kring die aan één kant verplaatst is, mag niet dubbel staan, en een punt mag zijn kring niet kwijtraken
  const los=d=>{let n=0;for(const s of d.schemas){const ids=new Set();walk(s.root,x=>{if(ids.has(x.id))throw BOTST;ids.add(x.id);});n+=(s.punten||[]).filter(p=>p.kring&&!ids.has(p.kring)).length;}return n;};
  try{const r=rond({...b,actief:0},{...m,actief:0},{...t,actief:0}); if(los(r)>Math.max(los(m),los(t)))return null; r.actief=m.actief<r.schemas.length?m.actief:0; return r;}
  catch(e){if(e===BOTST)return null;throw e;}
}
// Haalt de versie van de server binnen, met behoud van wat hier nog niet bewaard is. true: gelukt, false: botsing, null: nu niet
async function haalBij(){
  const s=server, nr=loadNr, r=await api(s.naam); if(!r.ok)throw await apiFout(r);
  const t=migrate(await r.json()), basis=JSON.stringify(t);
  if(nr!==loadNr||server!==s||bezig())return null;
  const d=s.basis?voegSamen(JSON.parse(s.basis),data,t):null; if(!d)return false;
  const vuil=JSON.stringify({...d,actief:0})!==JSON.stringify({...t,actief:0});
  server={naam:s.naam,etag:r.headers.get("ETag"),basis};
  const a=document.activeElement, id=a&&a.id, plek=a&&/^(text|textarea)$/.test(a.type)?[a.selectionStart,a.selectionEnd]:null;
  hist=[];fut=[]; restore(JSON.stringify(d)); // ongedaan maken mag de wijzigingen van elders niet terugdraaien
  const e=id&&document.getElementById(id); if(e&&e!==document.activeElement){e.focus();if(plek&&e.setSelectionRange)e.setSelectionRange(...plek);}
  dirty=vuil; if(!vuil)clearDraft(); setState(); return true;
}
async function kijkBij(){
  if(!online||!server||dirty||saving||kijkt||document.hidden||bezig())return;
  kijkt=true; const s=server;
  try{
    const r=await api(s.naam,{method:"HEAD"}); if(server!==s||dirty||saving)return;
    if(r.status===404){stuk=true;setState("Dit project staat niet meer op de server","err");return;}
    if(!r.ok)throw await apiFout(r);
    const tag=cleanTag(r.headers.get("ETag"));
    if(tag&&tag!==cleanTag(s.etag))await haalBij();
    if(stuk){stuk=false;if(!saving)setState();}
  }catch(e){stuk=true;if(server===s&&!dirty)setState("Niet bijgewerkt: "+e.message,"err");}
  finally{kijkt=false;}
}
function meteenBij(){if(dirty)autosave(0);else kijkBij();}
setInterval(kijkBij,5000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden||dirty)meteenBij();});
window.addEventListener("online",meteenBij);
async function showProjects(){
  const box=$("#projects"), ul=$("#projList"); $("#saveName").hidden=true; box.hidden=false; ul.textContent="Laden...";
  try{const l=await serverList();
    ul.innerHTML=l.length?l.map(p=>`<button data-project="${esc(p.naam)}"><b>${esc(p.naam)}</b> <span class="hint">${esc(new Date(p.gewijzigd).toLocaleString("nl-BE",{dateStyle:"medium",timeStyle:"short"}))}</span></button>`).join(""):"Er staan nog geen projecten op de server.";
  }catch(e){ul.textContent="Ophalen mislukt: "+e.message;}
}
function askName(){
  $("#projects").hidden=true; $("#saveName").hidden=false;
  const i=$("#projName"); i.value=(server?server.naam+" kopie":(fileName||cur().naam||"project").replace(/(\.draed)?\.json$/,"")).replace(/[^\p{L}\p{N}_ \-]+/gu," ").replace(/\s+/g," ").trim().slice(0,60); i.focus(); i.select();
}
function saveOnline(asNew){if(server&&!asNew)saveServer(server.naam,server.etag);else askName();}
document.addEventListener("click",e=>{
  const p=e.target.closest("[data-project]");
  if(p){$("#projects").hidden=true;$("#draft").hidden=true;openServer(p.dataset.project).then(clearDraft).catch(er=>setState("Openen mislukt: "+er.message,"err"));return;}
  if(e.target.id==="projFile"){$("#projects").hidden=true;openLocal();}
  if(e.target.id==="projClose")$("#projects").hidden=true;
  if(e.target.id==="nameNo")$("#saveName").hidden=true;
  if(e.target.id==="localBtn")download(JSON.stringify(data,null,1),suggested(),"application/json");
});
document.addEventListener("submit",e=>{if(e.target.id!=="saveName")return;e.preventDefault();
  const naam=$("#projName").value.trim(); if(!naam)return; $("#saveName").hidden=true; saveServer(naam,null);});
// Bij het opstarten: is er een server, open dan het laatst gewijzigde project
async function bootServer(){
  let l; try{const r=await fetch(apiUrl(),{cache:"no-store",redirect:"manual"});if(!r.ok)return false;l=await r.json();if(!Array.isArray(l))return false;}catch(e){return false;}
  online=true; $("#localBtn").hidden=false;
  if(!l.length)return false;
  try{await openServer(l[0].naam);return true;}catch(e){await loadDemo();setState("Openen mislukt: "+e.message,"err");return true;}
}
