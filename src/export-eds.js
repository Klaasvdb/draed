// Zet een schema uit de editor om naar het EDS-formaat (versie 4, ongecomprimeerd) van eendraadschema.goethals-jacobs.be
function toEDS(schema,verdiepingen,net){
  verdiepingen=verdiepingen||[]; const P=schema.punten||[], ptEl={};
  const data=[],active=[],ids=[];let next=1;
  const add=(props,parent,indent)=>{const id=next++;data.push({id,parent,indent,collapsed:false,props});active.push(true);ids.push(id);return id;};
  const pol=p=>({"1P":"1","1P+N":"2","2P":"2","3P":"3","3N":"4","4P":"4"})[p]||"";
  const live=a=>(a||[]).filter(n=>n.status!=="vervalt");
  const plaats=s=>{s=(s||"").toLowerCase();
    if(s.includes("grond"))return"Ondergronds"; if(s.includes("lucht"))return"Luchtleiding";
    if(s.includes("op wand")||s.includes("opbouw"))return"Op wand"; if(s.includes("wand")||s.includes("muur")||s.includes("inbouw"))return"In wand"; return"N/A";};
  const kring=o=>Object.assign({type:"Kring",nr:"",naam:"",aantal_polen:"2",bescherming:"automatisch",amperage:"",type_kabel:"",
    differentieel_delta_amperage:"300",tekst:"",kabel_locatie:"N/A",type_differentieel:"",curve_automaat:"",kabel_is_in_buis:false,
    differentieel_is_selectief:false,kortsluitvermogen:"",huishoudelijk:true,fase:"",normaalGesloten:false,sturing:"",adres:"",
    newPage:false,kabel_is_aanwezig:true,autoKringNaam:"manueel",autonr:"manueel"},o);
  const tekst=t=>({type:"Vrije tekst",tekst:t,vrije_tekst_type:"zonder kader",horizontale_uitlijning:"links",
    heeft_automatische_breedte:"automatisch",breedte:"",is_vet:false,is_cursief:false,adres:""});
  const bord=(naam,geaard)=>({type:"Bord",is_geaard:geaard,naam:naam||"",adres:""});
  const dtype=t=>(t==="A"||t==="B")?t:"";
  const fase=f=>["L1","L2","L3"].includes(f)?f:"";

  // Kringen achter een differentieel of schakelaar komen, zoals in de tool, op een eigen (naamloos) bordje
  function group(n,id,indent){
    const kids=live(n.children); if(!kids.length)return;
    if(kids.length===1&&kids[0].soort==="kast"){emit(kids,id,indent+1);return;}
    const b=add(bord("",false),id,indent+1); emit(kids,b,indent+2);
  }
  function punt(p){const a=String(p.aantal||"1");
    if(p.soort==="stopcontact")return {type:"Contactdoos",is_geaard:true,is_kinderveilig:true,aantal:a,adres:"",aantal_fases_indien_meerfasig:"3",heeft_ingebouwde_schakelaar:false,is_halfwaterdicht:false,is_meerfasig:false,heeft_nul_indien_meerfasig:false,in_verdeelbord:false,autonr:"auto",nr:""};
    if(p.soort==="lichtpunt")return {type:"Lichtpunt",aantal:a,aantal_buizen_indien_TL:"1",adres:"",type_lamp:"standaard",type_noodverlichting:"Geen",is_wandlamp:false,is_halfwaterdicht:false,heeft_ingebouwde_schakelaar:false,autonr:"auto",nr:""};
    if(p.soort==="schakelaar")return {type:"Schakelaars",aantal_schakelaars:"1",type_schakelaar:p.variant||"enkelpolig",adres:"",heeft_signalisatielampje:false,is_halfwaterdicht:false,heeft_verklikkerlampje:false,is_trekschakelaar:false,normaalGesloten:false,sturing:"",autonr:"auto",nr:""};
    return {type:p.variant||"Aansluitpunt",adres:"",heeft_accumulatie:false,autonr:"auto",nr:""};
  }
  // een kast op het grondplan verwijst naar het bord zelf, met haar naam als label
  const kastLbl={};
  function kastEl(id,el,naam){for(const p of P)if(p.soort==="kast"&&p.kring===id){ptEl[p.id]=el;kastLbl[p.id]=naam||"Kast";}}
  function emit(nodes,parent,indent){
    for(const n of live(nodes)){
      if(n.soort==="klem"){emit(n.children,parent,indent);continue;}
      if(n.soort==="kast"){const b=add(bord(n.naam,false),parent,indent);kastEl(n.id,b,n.naam);emit(n.children,b,indent+1);continue;}
      if(n.soort==="diff"){
        const id=add(kring({naam:n.code||"",bescherming:"differentieel",aantal_polen:pol(n.polen)||"2",amperage:String(n.In||""),
          differentieel_delta_amperage:String(n.idn||"30"),type_differentieel:dtype(n.difftype),kabel_is_aanwezig:false}),parent,indent);
        group(n,id,indent);continue;}
      if(n.soort==="scheider"){
        const id=add(kring({naam:n.code||"",bescherming:"contact",aantal_polen:pol(n.polen)||"2",amperage:String(n.In||""),kabel_is_aanwezig:false}),parent,indent);
        group(n,id,indent);continue;}
      // automaat (en alles wat geen eigen symbool heeft)
      const id=add(kring({naam:n.code||"",aantal_polen:pol(n.polen)||"2",amperage:String(n.In||""),curve_automaat:n.curve||"",
        type_kabel:n.kabel||"",kabel_locatie:plaats(n.plaatsing),kabel_is_in_buis:/buis/i.test(n.plaatsing||""),fase:fase(n.fase)}),parent,indent);
      const kids=live(n.children), mine=P.filter(p=>p.kring===n.id);
      if(kids.length)emit(kids,id,indent+1);
      else if(mine.length){
        data[data.length-1].props.tekst=n.naam||"";
        for(const p of mine){const pid=add(punt(p),id,indent+1);ptEl[p.id]=pid;}}
      else{const t=[n.naam,n.punten].filter(Boolean).join(", ");if(t)add(tekst(t),id,indent+1);}
    }
  }

  const root=schema.root;
  const top=live(root.children);
  const fold=top.length===1&&top[0].soort==="diff"?top[0]:null;
  const aans={type:"Aansluiting",nr:"",naam:"",aantal_polen:pol(root.polen)||"4",bescherming:fold?"differentieel":"geen",
    amperage:fold?String(fold.In||""):"",type_kabel_na_teller:root.kabel||"",type_kabel_voor_teller:"",
    differentieel_delta_amperage:fold?String(fold.idn||"300"):"300",type_differentieel:fold?dtype(fold.difftype):"",curve_automaat:"",
    differentieel_is_selectief:false,kortsluitvermogen:"",adres:"",huishoudelijk:true,fase:"",normaalGesloten:false,newPage:false,autonr:"manueel"};
  const a=add(aans,0,0);
  const b=add(bord("Hoofdkast",true),a,1);
  kastEl(root.id,b,"Hoofdkast");
  emit(fold?fold.children:top,b,2);

  // situatieschema: een pagina per verdieping met het grondplan als achtergrond
  const TOOLSTEM=14;
  // De grondplannen worden geschaald zodat ze op een A4 liggend passen in de tool.
  const M=30;
  const els=[];
  verdiepingen.forEach((F,i)=>{
    const f=F.id,w=F.w,h=F.h,S=Math.min(600/w,760/h),plan=F.plan||"";
    if(plan)els.push({page:i+1,posx:M+w*S/2,posy:M+h*S/2,sizex:w,sizey:h,labelposx:M+w*S/2,labelposy:M+h*S/2,labelfontsize:11,
      adrestype:"manueel",adres:"",adreslocation:"rechts",rotate:0,scale:S,movable:false,
      svg:plan.trim().startsWith("<svg")?plan:`<svg width="${w}" height="${h}"><image href="${plan}" width="${w}" height="${h}"/></svg>`,electroItemId:null});
    const FP=P.filter(p=>p.verdieping===f&&ptEl[p.id]);
    const geo=typeof fitPoint==="function", spots=geo?labelSpots(f,FP,p=>kastLbl[p.id]||"X.00",10.5,18):{};
    for(const p of FP){
      let x=M+p.x*S,y=M+p.y*S,rot=0,loc="rechts";
      if(geo){const r=fitPoint(f,p);rot=r.rot;const sd=spots[p.id].side;loc={rechts:"rechts",links:"links",boven:"boven",onder:"onder",rechtsboven:"rechts",rechtsonder:"rechts"}[sd];
        // het symbool van de tool is groter: schuif het centrum weg van de muur zodat het lijntje de muur raakt
        if(r.wall){const extra=(p.soort==="schakelaar"?5:TOOLSTEM)-16*S;const dx={0:1,90:0,180:-1,270:0}[rot],dy={0:0,90:1,180:0,270:-1}[rot];x+=dx*extra;y+=dy*extra;}}
      let lx=x+18,ly=y; if(geo){const b=spots[p.id].box;lx=M+(b[0]+b[2])/2*S;ly=M+(b[1]+b[3])/2*S;}
      els.push({page:i+1,posx:x,posy:y,labelposx:lx,labelposy:ly,labelfontsize:11,adrestype:kastLbl[p.id]?"manueel":"auto",adres:kastLbl[p.id]||null,adreslocation:loc,
        rotate:rot,scale:0.7,movable:true,svg:"",electroItemId:ptEl[p.id]});}
  });
  const out={length:data.length,data,active,id:ids,curid:next,sitplanjson:{numPages:Math.max(1,verdiepingen.length),activePage:1,defaults:{fontsize:11,scale:0.7,rotate:0},elements:els},
    properties:{filename:(schema.naam||"eendraadschema").replace(/[^\w\- ]+/g,"").trim()+".eds",owner:"",installer:"",control:"",
      info:(net||"3 x 400V + N")+" ~50 Hz",dpi:300,currentView:null,disableEDSCompression:true,legacySchakelaars:false}};
  return "TXT0040000"+JSON.stringify(out);
}


