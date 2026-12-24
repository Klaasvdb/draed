// dræd: projecten op een eigen server (server/draed.py). Zonder die server, zoals op GitHub Pages,
// blijft `online` onwaar en werkt dræd met bestanden op je eigen toestel.
let online=false, server=null, saving=false, loadNr=0; // server: {naam, etag} van het geopende project; loadNr telt elke keer dat er een project geladen wordt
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
  const d=await r.json(); load(d,naam,null); server={naam,etag:r.headers.get("ETag")}; setState();
}
// Caddy kan bij compressie een achtervoegsel of W/ toevoegen; de server vergelijkt met de oorspronkelijke waarde
const cleanTag=t=>{const m=/[0-9a-f]{32}/.exec(t||"");return m?`"${m[0]}"`:null;};
async function saveServer(naam,etag){
  if(saving)return; saving=true; setState("Bewaren...");
  const nr=loadNr, snap=snapNow();
  try{
    const r=await api(naam,{method:"PUT",body:snap,headers:{"Content-Type":"application/json",...(etag?{"If-Match":cleanTag(etag)}:{})}});
    if(r.status===412){
      const nu=(await r.json()).etag; if(nr!==loadNr)return; setState();
      if(nu)confirmBox(etag?`"${naam}" is intussen op een ander toestel of in een ander tabblad gewijzigd. Toch overschrijven met jouw versie? De andere versie blijft als oude versie op de server staan.`
        :`Er bestaat al een project "${naam}" op de server. Overschrijven? De vorige inhoud blijft als oude versie op de server staan.`,"Overschrijven",()=>saveServer(naam,nu));
      else confirmBox(`"${naam}" staat niet meer op de server. Opnieuw bewaren?`,"Bewaren",()=>saveServer(naam,null));
      return;
    }
    if(!r.ok)throw await apiFout(r);
    if(nr!==loadNr)return; // intussen een ander project geopend
    server={naam,etag:r.headers.get("ETag")}; fileName=naam; fileHandle=null;
    dirty=snapNow()!==snap; if(dirty)keepDraft();else clearDraft(); setState();
  }catch(e){setState("Bewaren mislukt: "+e.message,"err");}
  finally{saving=false;}
}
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
