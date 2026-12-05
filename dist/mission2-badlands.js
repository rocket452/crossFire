// Mission 2 — the Desert Badlands. Pure layout data (no THREE): every formation is built from axis-aligned sandstone strata and a few
// tilted ramp slabs, so the existing physics sections, wall-running, Solar Blink tops and the Dreadnoughts' flight avoidance all keep
// working. Solids are {kind:'stone', tone, type:'wall'|'slab', x, y (centre), z, sx, sy, sz, cap?, ramp?, pitch?, yaw?}.
//   - 'wall' strata are cliff faces: they can be wall-run and wall-jumped.
//   - A thin 'slab' cap tops every stratum: flat stone to land on and mantle onto.
//   - Ramps are slabs tilted RAMP_DEGREES with a stepped sandstone wedge beneath, so the climb up a mesa is a run, not a jump.
// Geography (north is -z; the city and the heroes are at the south end):
//   Near field  z -80..-215  open ground with low outcrops for cover, the Sentinel Mesa (west) and the East Mesa (east), each a terraced
//                            plateau with ramps; a twin arch near the road and a rock bridge from the East Mesa to the East Table.
//   Mid field   z -215..-340 isolated flat-topped buttes, the Great Arch, the Red Plateau (east) split by a narrow slot and a rock bridge.
//   Far field   z -340..-470 the West Range and the Mid Ridge walling the Mountain Valley, with tall buttes on the horizon.
export const RAMP_DEGREES=20;
export const BADLANDS_CRUISE=46; // Dreadnought cruise height; formations taller than cruise + 10 force a ship to steer round
const TAN=Math.tan(RAMP_DEGREES*Math.PI/180),SIN=Math.sin(RAMP_DEGREES*Math.PI/180),COS=Math.cos(RAMP_DEGREES*Math.PI/180);
const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const rand=mulberry(4077);
const between=(a,b)=>a+(b-a)*rand();
// Sandstone strata: red at the base, orange through the body, tan on the caprock, with the odd band swapped.
const toneAt=y=>{const base=y<18?0:y<56?1:2;return rand()<.22?Math.max(0,Math.min(2,base+(rand()<.5?-1:1))):base;};

const out=[];
// One stratum: a cliff body with a thin walkable cap.
const LAYERS=[];
function layer(cx,cz,sx,sz,y0,h,tone=toneAt(y0+h/2)){
 const cap=Math.min(.5,h/3);LAYERS.push({cx,cz,sx,sz,y0,h,tone,cap,wall:out.length});
 out.push({kind:'stone',tone,type:'wall',x:cx,y:y0+(h-cap)/2,z:cz,sx,sy:h-cap,sz},
  {kind:'stone',tone,type:'slab',cap:true,x:cx,y:y0+h-cap/2,z:cz,sx,sy:cap,sz});
}
const rect=(minX,maxX,minZ,maxZ)=>({minX,maxX,minZ,maxZ,cx:(minX+maxX)/2,cz:(minZ+maxZ)/2,w:maxX-minX,d:maxZ-minZ});

// Flat-topped butte: a tall, weathered column with a broad caprock that overhangs a narrower neck; big ones get a buttress lobe.
function butte(x,z,w,d,h,{layers=5,lobe=w>=18,y0=0}={}){
 const weights=Array.from({length:layers},()=>between(.65,1.4)),sum=weights.reduce((a,b)=>a+b,0);
 let y=y0,wi=w,di=d,ox=0,oz=0;
 for(let i=0;i<layers;i++){
  const lh=(h-y0)*weights[i]/sum,last=i===layers-1;
  // Each level steps in well past the one below (the 45 degree slopes added at the end turn every step into a sloped shoulder); the top
  // is no longer an overhanging caprock, it is the narrowest level.
  if(i>0){wi*=between(.62,.8);di*=between(.64,.82);ox+=between(-.04,.04)*w;oz+=between(-.04,.04)*d;}
  layer(x+ox,z+oz,wi,di,y,lh);
  if(lobe&&i<2){const s=rand()<.5?-1:1,t=rand()<.5?-1:1;layer(x+ox+s*wi*.36,z+oz+t*di*.3,wi*.5,di*.5,y,lh*(i?.7:.9));}
  y+=lh;
 }
}
// Low outcrop for cover: a broad bench with a smaller block on top.
function outcrop(x,z,w,d,h){layer(x,z,w,d,0,h*.55);layer(x+w*.06,z-d*.05,w*.62,d*.62,h*.55,h*.45);}

// Ramp climbing onto a level whose rectangle is `r` (top at yTop) from `yBottom` below it, running out from the `side` edge.
// `at` is the offset along that edge from the rectangle's centre. Returns the ramp footprint for validation.
export const RAMPS=[];
function ramp(r,side,at,width,yTop,yBottom,tone,{deg=RAMP_DEGREES,register=true,fine=false}={}){
 const rad=deg*Math.PI/180,TAN=Math.tan(rad),SIN=Math.sin(rad),COS=Math.cos(rad),rise=yTop-yBottom,L=rise/TAN,dir={S:[0,1],N:[0,-1],E:[1,0],W:[-1,0]}[side],alongX=side==='S'||side==='N';
 const edge=side==='S'?r.maxZ:side==='N'?r.minZ:side==='E'?r.maxX:r.minX;
 const lat=(alongX?r.cx:r.cz)+at,t=1.4,yaw=Math.atan2(dir[0],dir[1]);
 const sIn=.8,len=(L+sIn)/COS,sMid=(L-sIn)/2; // slab runs 0.8 m into the cliff so there is no gap at the top
 const mid=edge+sMid*(alongX?dir[1]:dir[0]),yMid=yTop-sMid*TAN-t/2*COS,off=t/2*SIN;
 const px=alongX?lat:mid+0,pz=alongX?mid:lat;
 // The slab's normal leans outward (away from the rising side), so its centre is shifted back along the slope.
 const cxs=alongX?px:px-dir[0]*off,czs=alongX?pz-dir[1]*off:pz;
 out.push({kind:'stone',tone,type:'slab',ramp:true,x:cxs,y:yMid,z:czs,sx:width,sy:t,sz:len,pitch:rad,yaw,...(register?{}:{slope:true})});
 // Stepped sandstone wedge under the slope, so the ramp reads as a solid natural ramp from the side.
 const step=5.5;
 // (A slope laid on top of a stratum is sealed against its roof: no wedge of filler is needed beneath it.)
 for(let s=0;s<L&&!fine;s+=step){const s1=Math.min(L,s+step),top=yTop-s1*TAN-t/COS-.05,h=top-yBottom;if(h<.6)continue;
  const m=edge+(s+s1)/2*(alongX?dir[1]:dir[0]);
  out.push({kind:'stone',tone,type:'wall',filler:true,x:alongX?lat:m,y:yBottom+h/2,z:alongX?m:lat,sx:alongX?width:s1-s,sy:h,sz:alongX?s1-s:width});}
 const foot=alongX?{minX:lat-width/2,maxX:lat+width/2,minZ:Math.min(edge,edge+dir[1]*L),maxZ:Math.max(edge,edge+dir[1]*L)}:{minX:Math.min(edge,edge+dir[0]*L),maxX:Math.max(edge,edge+dir[0]*L),minZ:lat-width/2,maxZ:lat+width/2};
 if(register)RAMPS.push({side,yTop,yBottom,length:L,width,foot});return foot;
}

// Terraced mesa: stacked levels (each with its own rectangle and rise) joined by ramps. level.ramp = {side, at, width} climbs onto that level.
function mesa(levels){
 let y=0,prev=null;
 levels.forEach((lv,i)=>{
  const r=rect(...lv.rect);
  layer(r.cx,r.cz,r.w,r.d,y,lv.rise,lv.tone);
  // A broken ledge (visual and collidable) softens the cliff line.
  if(lv.bench)layer(...lv.bench(r,y));
  if(lv.ramp)ramp(r,lv.ramp.side,lv.ramp.at||0,lv.ramp.width||9,y+lv.rise,y,lv.tone??toneAt(y+lv.rise/2));
  y+=lv.rise;prev=r;
 });
}

// Mountain range: a continuous ridge of stepped strata along z; the `dir` side of xIn is the massif, xIn itself is the (vertical) valley face.
function range(xIn,dir,z0,z1,H,depth,{layers=6,segment=[44,76],y0=0}={}){
 let z=z0;
 while(z<z1-1){
  const len=Math.min(z1-z,between(...segment)),segH=H*between(.62,1),weights=Array.from({length:layers},()=>between(.7,1.3)),sum=weights.reduce((a,b)=>a+b,0);
  let y=y0;
  for(let i=0;i<layers;i++){
   const lh=segH*weights[i]/sum,w=depth*(1-.17*i)*between(.94,1),pad=1.5,zi=i*between(5,7);
   const minZ=Math.max(z0,z-pad+zi*(z>z0?1:0)),maxZ=Math.min(z1,z+len+pad-zi*(z+len<z1?1:0));
   let a=minZ,b=maxZ;if(b-a<8){const c=Math.min(z1-4,Math.max(z0+4,z+len/2));a=c-4;b=c+4;} // the crest narrows to a tower of at least 8 m
   layer(xIn+dir*w/2,(a+b)/2,w,b-a,y,lh);y+=lh;
  }
  z+=len;
 }
}

// Great arch: two stout stratified piers carrying a thick lintel with a tall run-under opening.
function arch(x,z,gap,h,{pier=12,depth=16,lintel=8,overhang=2}={}){
 const px=gap/2+pier/2;
 for(const s of [-1,1]){const a=h*between(.5,.6);layer(x+s*px,z,pier,depth,0,a);layer(x+s*px+s*.4,z+between(-.8,.8),pier*.86,depth*.9,a,h-a);}
 const span=gap+2*pier+overhang*2,a=lintel*.55;
 layer(x,z,span,depth*.8,h,a);layer(x+between(-1,1),z,span*.88,depth*.72,h+a,lintel-a);
}
// Rock bridge: a stone span with an open passage beneath, lying along x (or z when `alongZ`).
function bridge(a,b,c,top,width,thick,alongZ=false){
 const len=Math.abs(b-a),mid=(a+b)/2;
 if(alongZ)layer(c,mid,width,len,top-thick,thick);else layer(mid,c,len,width,top-thick,thick);
}

// ---- near field ------------------------------------------------------------------------------------------------------------
// Low outcrops for cover around the open ground in front of the city.
outcrop(-52,-84,18,12,6);outcrop(50,-82,16,14,7);outcrop(-34,-138,14,12,5.5);outcrop(28,-140,16,12,6.5);outcrop(-60,-232,16,12,8);outcrop(78,-224,18,14,7);
// Sentinel Mesa (west): a terraced plateau 28 m high. A ramp climbs from the south to the first terrace, a second climbs from the east to
// the second, and the crown (a further 8 m) is a wall-run or a jump from the second terrace.
mesa([
 {rect:[-150,-84,-158,-108],rise:10,tone:0,ramp:{side:'S',at:17,width:10}},
 {rect:[-148,-114,-154,-112],rise:10,tone:1,ramp:{side:'E',at:2,width:9}},
 {rect:[-146,-128,-150,-132],rise:8,tone:2}
]);
// East Mesa: 31 m tall with the longest ramps; its second terrace bridges east to the East Table.
mesa([
 {rect:[70,148,-206,-152],rise:11,tone:0,ramp:{side:'S',at:2,width:10}},
 {rect:[104,142,-200,-158],rise:11,tone:1,ramp:{side:'W',at:-6,width:9}},
 {rect:[124,142,-200,-176],rise:9,tone:2}
]);
// East Table: a free-standing flat-topped block, reached over the rock bridge (or a jump from the Mesa's terrace).
layer(166,-178,24,24,0,11,0);layer(166,-178,24,24,11,11,1);layer(166,-178,20,20,22,5,2);
bridge(140,158,-179,22,8,3);
// Twin arch beside the road: run through, wall-run the piers, land on the lintel.
arch(62,-106,14,18,{pier:7,depth:9,lintel:6,overhang:1});

// ---- mid field -------------------------------------------------------------------------------------------------------------
// Isolated flat-topped buttes: tall enough to out-range the fleet's cruise height; a few have a natural shelf and ramp, the rest need mobility.
butte(-25,-199,16,14,58);
{ // a butte with a ramped shelf: the climb takes you to a 12 m terrace
 layer(46,-204,26,22,0,12,0);butte(46,-204,14,12,44,{y0:12,layers:4});
 ramp(rect(33,59,-215,-193),'S',-4,8,12,0,0);
}
butte(134,-228,14,14,72);
butte(62,-336,20,18,92,{layers:6});
butte(130,-352,16,14,66);
// Great Arch: a monumental opening on the west side of the arena; its lintel is a 42 m crown.
arch(-62,-190,24,34,{pier:12,depth:16,lintel:8});
// Red Plateau (east): a broad plateau cut N-S by a narrow slot ravine; the west half is a terraced arena reached by a ramp, the east half only
// over the rock bridge across the slot, by a wall-run, or by flight.
mesa([
 {rect:[106,140,-336,-262],rise:16,tone:0,ramp:{side:'S',at:-8,width:10}},
 {rect:[108,138,-334,-302],rise:14,tone:1,ramp:{side:'S',at:0,width:9}}
]);
layer(163,-299,26,74,0,16,0);layer(165,-310,20,50,16,12,1);
bridge(138,152,-285,16,8,3);

// ---- far field -------------------------------------------------------------------------------------------------------------
// The Mountain Valley: two massifs walling a straight corridor (floor x -120..-64) that opens to the arena at z -250.
range(-120,-1,-462,-250,150,58,{layers:6});
// Mid Ridge: the valley's east wall, with terraced shelves facing the arena and a ramp up to the first.
mesa([
 {rect:[-64,-16,-380,-240],rise:12,tone:0,ramp:{side:'S',at:4,width:10}},
 {rect:[-64,-30,-376,-286],rise:14,tone:1,ramp:{side:'S',at:4,width:9}}
]);
range(-64,1,-462,-380,120,40,{layers:6});range(-64,1,-376,-286,118,32,{layers:5,y0:26});range(-64,1,-286,-242,130,30,{layers:5,y0:12});
// Horizon buttes behind the fleet's start.
butte(-34,-438,22,20,102,{layers:6,lobe:false});butte(104,-440,20,18,80,{layers:5});butte(160,-420,16,14,60);

// 45-degree slopes between levels: wherever a stratum stands on a larger one, the ledge around its foot becomes a 45 degree slope (rise = run)
// instead of a 90 degree step, so every terrace can be run up. Skipped where it would cut across a mesa ramp.
export const SLOPE_DEGREES=45;
{
 const eps=.02,MIN_GAP=.5,MIN_H=.5,MAX_H=14,boxOf=l=>({minX:l.cx-l.sx/2,maxX:l.cx+l.sx/2,minZ:l.cz-l.sz/2,maxZ:l.cz+l.sz/2});
 const hit=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
 const planned=LAYERS.slice(),covered=new Set();
 for(const U of planned){
  const ub=boxOf(U);
  const L=planned.filter(l=>l!==U&&Math.abs(l.y0+l.h-U.y0)<eps).map(l=>({l,b:boxOf(l)})).filter(({b})=>b.minX<=ub.minX+eps&&b.maxX>=ub.maxX-eps&&b.minZ<=ub.minZ+eps&&b.maxZ>=ub.maxZ-eps).sort((a,b)=>a.l.sx*a.l.sz-b.l.sx*b.l.sz)[0];
  if(!L)continue;
  for(const [side,gap] of [['S',L.b.maxZ-ub.maxZ],['N',ub.minZ-L.b.minZ],['E',L.b.maxX-ub.maxX],['W',ub.minX-L.b.minX]]){
   if(gap<MIN_GAP)continue;
   const h=Math.min(gap,U.h*.8,MAX_H);if(h<MIN_H)continue;
   const alongX=side==='S'||side==='N',width=(alongX?U.sx:U.sz)-.6;if(width<2)continue;
   // The 45 degree slope starts at the lower level's own edge (no flat ledge at its foot). When the ledge is wider than the slope can
   // climb, the slope runs up to a raised shoulder (a solid block of the same height) that meets the upper level's wall.
   const sgn=side==='S'||side==='E'?1:-1,wall=side==='S'?ub.maxZ:side==='N'?ub.minZ:side==='E'?ub.maxX:ub.minX,lowEdge=wall+sgn*gap,top=lowEdge-sgn*h,shoulder=Math.max(0,gap-h);
   const lo=Math.min(lowEdge,top),hi=Math.max(lowEdge,top);
   const foot=alongX?{minX:ub.minX,maxX:ub.maxX,minZ:lo,maxZ:hi}:{minX:lo,maxX:hi,minZ:ub.minZ,maxZ:ub.maxZ};
   if(RAMPS.some(r=>hit(foot,{minX:r.foot.minX-1.5,maxX:r.foot.maxX+1.5,minZ:r.foot.minZ-1.5,maxZ:r.foot.maxZ+1.5})))continue;
   const at={...ub,cx:U.cx,cz:U.cz};if(side==='S')at.maxZ=top;else if(side==='N')at.minZ=top;else if(side==='E')at.maxX=top;else at.minX=top;
   ramp(at,side,0,width,U.y0+h,U.y0,U.tone,{deg:SLOPE_DEGREES,register:false,fine:true});covered.add(L.l);
   if(shoulder>.4){const mid=(wall+top)/2;out.push({kind:'stone',tone:U.tone,type:'wall',filler:true,x:alongX?U.cx:mid,y:U.y0+h/2,z:alongX?mid:U.cz,sx:alongX?width:shoulder,sy:h,sz:alongX?shoulder:width});}
  }
 }
 // The slope now stands where the flat cap used to be, so a covered stratum absorbs its cap: one taller box, same walkable top.
 for(const l of covered){const w=out[l.wall];out[l.wall]={...w,y:l.y0+l.h/2,sy:l.h,capless:true};out[l.wall+1]=null;}

}

// Test structure of the OLD design (kept for comparison): a stack of plain boxes with 90 degree steps and flat caps, no slopes.
// Built after the slope pass so it stays square. It stands in the near field, west of the road.
export const LEGACY_TOWER=Object.freeze({x:-32,z:-104,levels:[[26,22,0,11],[21,18,11,11],[16,14,22,11],[11,10,33,11],[7,6,44,11]]});
for(const [w,d,y0,h] of LEGACY_TOWER.levels){const cap=.5,tone=y0<12?0:y0<34?1:2;
 out.push({kind:'stone',tone,type:'wall',legacy:true,x:LEGACY_TOWER.x,y:y0+(h-cap)/2,z:LEGACY_TOWER.z,sx:w,sy:h-cap,sz:d},
  {kind:'stone',tone,type:'slab',cap:true,legacy:true,x:LEGACY_TOWER.x,y:y0+h-cap/2,z:LEGACY_TOWER.z,sx:w,sy:cap,sz:d});}

export const BADLANDS=Object.freeze(out.filter(Boolean).map(Object.freeze));
export const BADLANDS_RAMPS=Object.freeze(RAMPS);
