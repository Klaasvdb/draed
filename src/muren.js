// Muurgeometrie per verdieping (verdieping.muren): [richting "h"|"v", begin, einde, middellijn, dikte] in plancoördinaten.
// Stopcontacten en schakelaars zoeken de dichtstbijzijnde muur; labels ontwijken muren en symbolen.
const wallsOf=f=>(floorById(f)||{}).muren||[];
const STEM=16, WALLTYPES={stopcontact:1,schakelaar:1};
function nearestWall(f,x,y,maxd){
  let best=null;
  for(const [ax,a,b,c,t] of wallsOf(f)){
    if(ax==="h"){ if(x<a-4||x>b+4)continue; const d=Math.abs(y-c)-t/2; if(d<-t/2)continue;
      if(d<=maxd&&(!best||d<best.d))best={d,ax,c,t,side:c>y?"down":"up"}; }
    else{ if(y<a-4||y>b+4)continue; const d=Math.abs(x-c)-t/2; if(d<-t/2)continue;
      if(d<=maxd&&(!best||d<best.d))best={d,ax,c,t,side:c>x?"right":"left"}; }
  }
  return best;
}
const ROT={left:0,up:90,right:180,down:270};
// Rotatie van het symbool: het aansluitlijntje wijst naar de dichtstbijzijnde muur
function fitPoint(f,p){
  if(!WALLTYPES[p.soort])return {rot:0,wall:null};
  const w=nearestWall(f,p.x,p.y,70); if(!w)return {rot:0,wall:null};
  return {rot:ROT[w.side],wall:w};
}
// Zet een punt met zijn aansluitlijntje tegen de muur
function snapPoint(f,p){
  const r=fitPoint(f,p),w=r.wall; if(!w)return false;
  if(w.side==="down")p.y=Math.round(w.c-w.t/2-STEM);
  if(w.side==="up")p.y=Math.round(w.c+w.t/2+STEM);
  if(w.side==="right")p.x=Math.round(w.c-w.t/2-STEM);
  if(w.side==="left")p.x=Math.round(w.c+w.t/2+STEM);
  return true;
}
// Schuif een punt langs de muur als het over een ander punt zou vallen
function spreadPoint(f,p,P){
  const r=fitPoint(f,p); if(!r.wall)return;
  for(let i=0;i<6;i++){
    const q=P.find(o=>o!==p&&o.verdieping===f&&Math.hypot(o.x-p.x,o.y-p.y)<28); if(!q)return;
    if(r.wall.ax==="h")p.x+=(p.x>=q.x?30:-30); else p.y+=(p.y>=q.y?30:-30);
  }
}
// Labelplaats zoeken die niet over een muur, symbool of ander label valt
function labelSpots(f,P,labelOf,charW,h){
  const rects=[];
  for(const [ax,a,b,c,t] of wallsOf(f))rects.push(ax==="h"?[a,c-t/2,b,c+t/2]:[c-t/2,a,c+t/2,b]);
  for(const p of P)rects.push([p.x-17,p.y-17,p.x+17,p.y+17]);
  const hit=(r)=>rects.some(q=>r[0]<q[2]&&r[2]>q[0]&&r[1]<q[3]&&r[3]>q[1]);
  const out={};
  for(const p of P){
    const txt=labelOf(p), w=txt.length*charW+4, fit=fitPoint(f,p);
    const away={0:"rechts",90:"onder",180:"links",270:"boven"}[fit.rot];
    const order=fit.wall?[away,"rechts","onder","boven","links"]:["rechts","onder","boven","links","rechtsboven","rechtsonder"];
    const box=s=>({rechts:[p.x+20,p.y-h/2,p.x+20+w,p.y+h/2],links:[p.x-20-w,p.y-h/2,p.x-20,p.y+h/2],
      boven:[p.x-w/2,p.y-22-h,p.x+w/2,p.y-22],onder:[p.x-w/2,p.y+22,p.x+w/2,p.y+22+h],
      rechtsboven:[p.x+14,p.y-18-h,p.x+14+w,p.y-18],rechtsonder:[p.x+14,p.y+18,p.x+14+w,p.y+18+h]})[s];
    let pick=null; for(const s of order){if(!hit(box(s))){pick=s;break;}}
    if(!pick)pick=order[0];
    const b=box(pick); rects.push(b); out[p.id]={side:pick,box:b};
  }
  return out;
}


