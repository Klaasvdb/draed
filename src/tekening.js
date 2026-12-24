// ---- Tekening: eendraadschema in de klassieke opbouw (rail horizontaal, kringen naar boven) ----
const COL=46, SW=40, GAP=30, PAD=24, INW=130;
const tw=(s,size=11)=>String(s||"").length*size*0.58;
const vis=a=>(a||[]).filter(n=>n.status!=="vervalt").flatMap(n=>n.soort==="klem"?vis(n.children):[n]);
function ptSummary(id){const P=(cur().punten||[]).filter(p=>p.kring===id&&p.soort!=="kast");if(!P.length)return"";
  const c={};P.forEach(p=>{const k={stopcontact:"stopc.",lichtpunt:"lichtp.",schakelaar:"schak.",toestel:"toest."}[p.soort];c[k]=(c[k]||0)+1;});
  return Object.entries(c).map(([k,v])=>v+" "+k).join(" ");}
const lbl=n=>[n.naam,ptSummary(n.id)||n.punten].filter(Boolean).join(", ");
function specLines(n){
  if(n.soort==="diff")return [`Δ${n.idn||"?"}mA`,[n.polen,n.In&&n.In+"A"].filter(Boolean).join(" - "),n.difftype&&"Type "+n.difftype].filter(Boolean);
  if(n.soort==="scheider")return [[n.polen,n.In&&n.In+"A"].filter(Boolean).join(" - ")].filter(Boolean);
  if(n.soort==="automaat")return [[n.polen,n.In&&(n.curve||"")+n.In+"A"].filter(Boolean).join(" - "),n.fase].filter(Boolean);
  return [];
}
function groupOf(n){
  if(n.soort==="kast")return {kast:n,kids:vis(n.children)};
  const k=vis(n.children);
  if(k.length===1&&k[0].soort==="kast")return {kast:k[0],kids:vis(k[0].children)};
  return k.length?{kast:null,kids:k}:null;
}
function lay(n,L){
  const g=groupOf(n);
  if(g){g.kids.forEach(c=>lay(c,L));
    const sum=g.kids.reduce((a,c)=>a+L.get(c.id).w,0);
    const w=Math.max(COL+60,sum+52,g.kast?tw(g.kast.naam,12)+110:0);
    const h=SW+GAP+Math.max(30,...g.kids.map(c=>L.get(c.id).h));
    L.set(n.id,{w,h,g});}
  else{const line=Math.max(74,tw(n.kabel)+34);
    L.set(n.id,{w:COL+16,h:SW+line+14+tw(lbl(n)),line});}
}
function swUp(cx,yb,kind){
  let s=`<line x1="${cx}" y1="${yb}" x2="${cx}" y2="${yb-8}"/><line x1="${cx}" y1="${yb-8}" x2="${cx-9}" y2="${yb-30}"/>`;
  if(kind!=="scheider")s+=`<line x1="${cx-8}" y1="${yb-27}" x2="${cx-12}" y2="${yb-35}" stroke-width="4"/>`;
  return s+`<line x1="${cx}" y1="${yb-32}" x2="${cx}" y2="${yb-SW}"/>`;
}
const vtxt=(x,y,t,C,extra="")=>`<text transform="translate(${x},${y}) rotate(-90)" font-size="10.5" fill="${C.fg}" ${extra}>${esc(t)}</text>`;
function drawNode(n,x,yb,L,C,out){
  const m=L.get(n.id), cx=x+COL/2, col=n.status==="gepland"?C.plan:C.fg;
  const top=yb-(m.g?SW:SW+m.line)-(m.g?0:tw(lbl(n))+10);
  if(C.ui&&n.id===sel)out.push(`<rect x="${x+2}" y="${top-4}" width="${m.g?COL+10:m.w-4}" height="${yb-top+8}" rx="6" fill="${C.sel}" stroke="${C.accent}" stroke-width="1.2"/>`);
  out.push(`<g stroke="${col}" fill="none" stroke-width="1.4" stroke-linecap="round">`);
  if(n.soort!=="kast")out.push(swUp(cx,yb,n.soort));
  out.push(`</g>`);
  if(n.code)out.push(`<text x="${cx-13}" y="${yb-4}" text-anchor="end" font-size="13" font-weight="700" fill="${col}">${esc(n.code)}</text>`);
  specLines(n).forEach((t,i)=>out.push(vtxt(cx+8+i*12,yb-2,t,{fg:col})));
  if(n.status==="controleren")out.push(`<circle cx="${cx-21}" cy="${yb-25}" r="3.5" fill="${C.warn}"/>`);
  if(m.g){
    const y2=yb-SW-GAP;
    out.push(`<line x1="${cx}" y1="${yb-SW}" x2="${cx}" y2="${y2}" stroke="${col}" stroke-width="1.4"/>`);
    out.push(`<line x1="${x+4}" y1="${y2}" x2="${x+m.w-(C.ui?30:10)}" y2="${y2}" stroke="${C.fg}" stroke-width="2.6"/>`);
    if(m.g.kast)out.push(`<text x="${cx+8+specLines(n).length*12+2}" y="${y2+14}" font-size="11.5" font-weight="700" fill="${C.fg}">${esc(m.g.kast.naam||"Bord")}</text>`);
    if(n.kabel&&m.g.kast)out.push(vtxt(cx-5,yb-SW-2,n.kabel,C));
    let cx2=x+18; for(const c of m.g.kids){drawNode(c,cx2,y2,L,C,out);cx2+=L.get(c.id).w;}
    if(C.ui)out.push(plus(x+m.w-30,y2,(m.g.kast||n).id,C));
    if(C.ui)out.push(`<rect data-id="${n.id}" x="${x}" y="${y2+4}" width="${COL+8}" height="${yb-y2-2}" fill="transparent" style="cursor:pointer"/>`);
    if(C.ui&&m.g.kast)out.push(`<rect data-id="${m.g.kast.id}" x="${cx+8+specLines(n).length*12}" y="${y2+2}" width="${tw(m.g.kast.naam,12)+12}" height="16" fill="transparent" style="cursor:pointer"/>`);
  }else{
    const ytop=yb-SW-m.line;
    out.push(`<line x1="${cx}" y1="${yb-SW}" x2="${cx}" y2="${ytop}" stroke="${col}" stroke-width="1.4"/>`);
    if(n.kabel)out.push(vtxt(cx+8,yb-SW-20,n.kabel,C,`fill-opacity=".8"`));
    out.push(`<text transform="translate(${cx+4},${ytop-6}) rotate(-90)" font-size="11" fill="${C.fg}">${esc(lbl(n))}</text>`);
    const lh=tw(lbl(n))+10;
    if(C.ui)out.push(`<rect data-id="${n.id}" x="${x}" y="${ytop-lh}" width="${m.w}" height="${yb-ytop+lh+2}" fill="transparent" style="cursor:pointer"/>`);
  }
}
function plus(x,y,id,C){return `<g data-add="${id}" style="cursor:pointer" role="button" aria-label="Kring toevoegen"><circle cx="${x+10}" cy="${y}" r="9" fill="${C.bg}" stroke="${C.accent}" stroke-width="1.3"/><path d="M${x+6} ${y}h8M${x+10} ${y-4}v8" stroke="${C.accent}" stroke-width="1.6"/></g>`;}
function drawSVG(schema,C){
  const root=schema.root, L=new Map();
  const top=vis(root.children), fold=top.length===1&&top[0].soort==="diff"?top[0]:null;
  const kids=fold?vis(fold.children):top;
  kids.forEach(c=>lay(c,L));
  const sum=kids.reduce((a,c)=>a+L.get(c.id).w,0);
  const maxh=Math.max(60,...kids.map(c=>L.get(c.id).h));
  const Y0=maxh+40, W=PAD+INW+sum+60, H=Y0+110, out=[];
  // aansluiting en hoofddifferentieel onder de rail
  const X=PAD+92;
  if(C.ui&&(sel===root.id||(fold&&sel===fold.id)))out.push(`<rect x="${PAD-6}" y="${Y0+4}" width="${INW}" height="96" rx="6" fill="${C.sel}" stroke="${C.accent}" stroke-width="1.2"/>`);
  out.push(`<g stroke="${C.fg}" fill="none" stroke-width="1.4" stroke-linecap="round">`);
  if(fold)out.push(`<line x1="${X}" y1="${Y0}" x2="${X}" y2="${Y0+8}"/><line x1="${X}" y1="${Y0+8}" x2="${X-9}" y2="${Y0+30}"/><line x1="${X-8}" y1="${Y0+27}" x2="${X-12}" y2="${Y0+35}" stroke-width="4"/><line x1="${X}" y1="${Y0+32}" x2="${X}" y2="${Y0+56}"/>`);
  else out.push(`<line x1="${X}" y1="${Y0}" x2="${X}" y2="${Y0+56}"/>`);
  out.push(`<path d="M${X} ${Y0+56}H${PAD+40}"/><rect x="${PAD}" y="${Y0+44}" width="40" height="26"/><line x1="${PAD}" y1="${Y0+52}" x2="${PAD+40}" y2="${Y0+52}"/><path d="M${PAD-14} ${Y0+60}H${PAD}"/></g>`);
  out.push(`<text x="${PAD+20}" y="${Y0+66}" text-anchor="middle" font-size="10" font-weight="700" fill="${C.fg}">kWh</text>`);
  if(fold)specLines(fold).forEach((t,i)=>out.push(vtxt(X+8+i*12,Y0+56,t,C)));
  if(root.kabel)out.push(`<text x="${PAD+48}" y="${Y0+86}" font-size="10.5" fill="${C.fg}">${esc(root.kabel)}</text>`);
  if(C.ui){out.push(`<rect data-id="${root.id}" x="${PAD-6}" y="${Y0+40}" width="56" height="60" fill="transparent" style="cursor:pointer"/>`);
    if(fold)out.push(`<rect data-id="${fold.id}" x="${X-20}" y="${Y0+4}" width="54" height="54" fill="transparent" style="cursor:pointer"/>`);}
  // hoofdrail
  out.push(`<line x1="${PAD-10}" y1="${Y0}" x2="${PAD+INW+sum+20}" y2="${Y0}" stroke="${C.fg}" stroke-width="3"/>`);
  out.push(`<text x="${PAD-8}" y="${Y0+15}" font-size="11.5" font-weight="700" fill="${C.fg}">Hoofdkast</text>`);
  let x=PAD+INW; for(const c of kids){drawNode(c,x,Y0,L,C,out);x+=L.get(c.id).w;}
  if(C.ui)out.push(plus(PAD+INW+sum+20,Y0,(fold||root).id,C));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif">${C.ui?"":`<rect width="${W}" height="${H}" fill="#fff"/>`}${out.join("")}</svg>`;
}
const UIC={ui:true,fg:"var(--fg)",plan:"var(--plan)",warn:"var(--warn)",accent:"var(--accent)",sel:"var(--accent-soft)",bg:"var(--panel)"};
const PRINTC={ui:false,fg:"#000",plan:"#000",warn:"#000",accent:"#000",sel:"none",bg:"#fff"};

