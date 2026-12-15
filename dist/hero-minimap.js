const NS='http://www.w3.org/2000/svg';
export const MINIMAP=Object.freeze({range:117,radius:82,refreshSeconds:.05,structureSeconds:.5});
export function projectMinimap(point,center,yaw,range=MINIMAP.range){
 const dx=point.x-center.x,dz=point.z-center.z,distance=Math.hypot(dx,dz),scale=MINIMAP.radius/Math.max(range,distance||1),c=Math.cos(yaw),s=Math.sin(yaw);
 return{x:(-dx*c+dz*s)*scale,y:(-dx*s-dz*c)*scale,distance,edge:distance>range};
}
export function civilianClusters(people,radius=4){
 const groups=[];for(const p of people){let group=groups.find(g=>Math.hypot(g.x-p.x,g.z-p.z)<=radius);if(!group){groups.push({id:p.id,x:p.x,z:p.z,count:1,targeted:!!p.targeted});continue;}group.x=(group.x*group.count+p.x)/(group.count+1);group.z=(group.z*group.count+p.z)/(group.count+1);group.count++;group.targeted||=!!p.targeted;}return groups;
}
function svg(name,attributes={},parent=null){const node=document.createElementNS(NS,name);for(const[k,v]of Object.entries(attributes))node.setAttribute(k,v);parent?.append(node);return node;}
export class HeroMinimap {
 constructor(root,{getSnapshot,getStructureAlive=()=>true}){
  Object.assign(this,{root,getSnapshot,getStructureAlive});this.svg=root.querySelector('svg');this.nodes=new Map();this.structures=[];this.staticMarkers=[];this.timer=this.structureTimer=0;this.visible=false;this.heading=0;this.center={x:0,z:0};this.counts={civilians:0,enemies:0};
  const defs=svg('defs',{},this.svg),clip=svg('clipPath',{id:'hero-minimap-clip'},defs);svg('circle',{r:88},clip);
  svg('circle',{r:94,class:'minimap-back'},this.svg);const clipped=svg('g',{'clip-path':'url(#hero-minimap-clip)'},this.svg);
  this.world=svg('g',{},clipped);this.markers=svg('g',{},this.svg);this.topMarkers=svg('g',{},this.svg);
  svg('path',{d:'M0 0L-19 -31Q0 -39 19 -31Z',class:'minimap-cone'},clipped);
  svg('circle',{r:91,class:'minimap-ring'},this.svg);this.north=svg('text',{class:'minimap-north','text-anchor':'middle','dominant-baseline':'central'},this.svg);this.north.textContent='N';
  svg('path',{d:'M0 -6L4.8 4L0 2L-4.8 4Z',class:'minimap-player'},this.svg);
  this.activeWaves=[];this.enemyCount=root.querySelector('[data-minimap-enemies]');
 }
 setWorld({bounds,buildings,subways=[],landing=null,roadLanes=[-48,-24,0,24,48],roadExtent=60,route=null,roadSegments=[]}){
  this.clearWaveAlerts();this.world.replaceChildren();this.laser?.clear();this.structures=[];
  svg('rect',{x:bounds.minX,y:bounds.minZ,width:bounds.maxX-bounds.minX,height:bounds.maxZ-bounds.minZ,class:'minimap-ground'},this.world);
  for(const lane of roadLanes){
   svg('path',{d:`M${bounds.minX} ${lane}H${bounds.maxX}M${lane} ${bounds.minZ}V${roadExtent}`,class:'minimap-road'},this.world);
  }
  for(const r of roadSegments)svg('rect',{x:r.x-r.width/2,y:r.z-r.depth/2,width:r.width,height:r.depth,fill:'#14242e',stroke:'none',class:'minimap-street'},this.world);
  if(landing&&bounds.maxZ>60)svg('path',{d:`M${landing.x} 54V${bounds.maxZ}`,class:'minimap-approach'},this.world);
  for(const b of buildings){const width=b.footprint??10;const rect=svg('rect',{x:b.x-width/2,y:b.z-width/2,width,height:width,class:'minimap-building'},this.world);this.structures.push({id:b.id,node:rect});}
  this.staticMarkers=subways.map((p,i)=>({...p,id:'subway-'+i,kind:'subway',label:'Subway entrance'}));if(landing)this.staticMarkers.push({...landing,id:'evac-zone',kind:'landing',label:'Evacuation landing zone'});
  if(route)svg('path',{d:route.map((p,i)=>(i?'L':'M')+p[0]+' '+p[1]).join(' '),class:'minimap-convoy-route'},this.world);
  this.timer=this.structureTimer=0;
 }
 refresh(){
  const data=this.getSnapshot(),people=data.civilians||[],enemies=data.enemies||[];
  this.counts={civilians:data.civilianTotal??people.length,enemies:enemies.length};this.enemyCount.textContent=enemies.length;
  this.activeWaves=data.waves||[];const waveEnemies=new Set(this.activeWaves.flatMap(w=>w.enemyIds||[])),latest=this.activeWaves.at(-1);this.root.classList.toggle('has-wave-alert',!!latest);if(latest)this.root.style.setProperty('--wave-pulse',String(.5+.5*Math.sin(latest.age*10)));
  const entries=[...this.activeWaves.map(w=>({...w,id:'alert-'+w.id,kind:'wave',label:'Enemy wave: '+w.count+' Bruiser'+(w.count===1?'':'s')+' from the '+w.edge+' edge'})),...this.staticMarkers.map(e=>e.kind==='subway'?{...e,warning:!!data.spawnWarning?.active&&e.id==='subway-'+data.spawnWarning.entrance,warningTime:data.spawnWarning?.time||0,warningHz:data.spawnWarning?.hz||2.5,closed:!!data.spawnWarning?.ended,label:data.spawnWarning?.ended?'Civilian spawn closed':data.spawnWarning?.active?'Civilian spawn incoming in '+Math.ceil(data.spawnWarning.remaining)+' seconds':'Civilian spawn · subway'}:e),...civilianClusters(people).map(g=>({...g,id:'group-'+g.id,kind:'civilian',label:g.count+' civilians'+(g.targeted?' — targeted by enemy attack':'')})),...enemies.map(e=>({...e,kind:e.boss||e.mini?'boss':'enemy',label:e.name||(e.mini?'Miniboss':e.boss?'Siege Walker':'Robot drone')})),...(data.allies||[]).map(a=>({...a,kind:'ally',label:'Allied hero'}))];
  for(const p of data.plasma||[])entries.push({...p,id:'impact-'+p.id,kind:'plasma',label:(p.sniper?'Sniper shot in ':'Plasma impact in ')+Math.max(0,p.eta).toFixed(1)+' seconds'});
  for(const m of data.missiles||[])entries.push({...m,kind:'missile',label:'Large missile targeting the bunker'});
  for(const b of data.buses||[])entries.push({...b,kind:'bus',label:'Evacuation bus'});for(const p of data.pickups||[])entries.push({...p,kind:'pickup'});
  for(const o of data.healthOrbs||[])entries.push({...o,id:o.id,kind:'health',label:'Health orb'});
  this.drawLaserWalls(data.laserWalls||[]);
  if(data.exit)entries.push({...data.exit,kind:'exit',label:'Convoy evacuation exit'});
  if(data.dropship)entries.push({...data.dropship,id:'bastion-dropship',kind:'dropship',label:'Bastion dropship incoming'});
  if(data.helicopter)entries.push({...data.helicopter,id:'evac-helicopter',kind:'helicopter',label:'Evacuation helicopter'});
  if(data.relay)entries.push({...data.relay,kind:'relay',label:'Evacuation rocket · protect the launch'});
  const live=new Set(entries.map(e=>e.id));for(const[id,m]of this.nodes)if(!live.has(id)){m.node.remove();this.nodes.delete(id);}
  for(const entry of entries){let marker=this.nodes.get(entry.id);if(!marker){marker=this.makeMarker(entry);this.nodes.set(entry.id,marker);}marker.entry=entry;marker.title.textContent=entry.label;marker.node.classList.toggle('new-wave',entry.kind==='enemy'&&waveEnemies.has(entry.id));marker.node.classList.toggle('targeted',entry.kind==='civilian'&&!!entry.targeted);marker.node.setAttribute('data-targeted',String(!!entry.targeted));}
  this.root.setAttribute('aria-label',`Rotating hero minimap. ${people.length} civilians on the ground; ${enemies.length} enemies. Small yellow circles show civilian groups; flashing red circles warn of targeted groups; red diamonds show enemies; flashing yellow dots show heavy missiles; red crosshairs show impending plasma impacts; green H marks evacuation. Up follows the camera. Distant groups stay at the rim; arrows mark other distant units.${data.relay?' The magenta rocket marks the launch pad.':''}${latest?' Enemy wave incoming: '+latest.count+' Bruiser'+(latest.count===1?'':'s')+' from '+latest.edge+'.':''}`);
 }
 // The Bastion's laser barrier: pink lines drawn in world space (so they scroll and rotate with the map) that move as the walls advance.
 drawLaserWalls(walls){this.laser??=new Map();const live=new Set(walls.map(w=>w.id));for(const[id,node]of this.laser)if(!live.has(id)){node.remove();this.laser.delete(id);}
  for(const w of walls){let node=this.laser.get(w.id);if(!node){node=svg('line',{class:'minimap-laser'},this.world);this.laser.set(w.id,node);}node.setAttribute('x1',w.x1);node.setAttribute('y1',w.z1);node.setAttribute('x2',w.x2);node.setAttribute('y2',w.z2);}}
 makeMarker(entry){
  const parent=entry.kind==='wave'||entry.kind==='dropship'||entry.kind==='subway'?this.topMarkers:this.markers;
  const node=svg('g',{'data-kind':entry.kind,'data-id':entry.id,class:'minimap-marker '+entry.kind},parent),title=svg('title',{},node);title.textContent=entry.label;
  const arrow=entry.kind==='civilian'||entry.kind==='wave'||entry.kind==='health'?null:svg('path',{d:'M0 -13L4 -7H-4Z',class:'minimap-edge-arrow'},node);
  let waveChevron=null;if(entry.kind==='wave'){waveChevron=svg('path',{d:'M0 -16L11 -3H5V14H-5V-3H-11Z',class:'minimap-wave-arrow'},node);}
  else if(entry.kind==='subway'){svg('circle',{r:12,class:'minimap-spawn-ring'},node);svg('rect',{x:-8,y:-8,width:16,height:16,rx:3,class:'minimap-symbol'},node);const text=svg('text',{'text-anchor':'middle','dominant-baseline':'central',class:'minimap-map-label'},node);text.textContent='S';}
  else if(entry.kind==='civilian')svg('circle',{r:4,class:'minimap-symbol'},node);
  else if(entry.kind==='health'){svg('circle',{r:entry.large?4.6:3.4,class:'minimap-health-dot'},node);}
  else if(entry.kind==='boss'){node.classList.add(entry.mini&&!entry.boss?'miniboss':'bigboss');svg('circle',{r:entry.mini&&!entry.boss?8:11,class:'minimap-boss-ring'},node);svg('circle',{r:entry.mini&&!entry.boss?5.5:8,class:'minimap-boss-dot'},node);}   // bosses and minibosses: larger flashing red dots
  else if(entry.kind==='enemy'){svg('path',{d:'M0 -5.5L5.5 0L0 5.5L-5.5 0Z',class:'minimap-symbol'},node);svg('circle',{r:1.2,class:'minimap-enemy-core'},node);}
  else if(entry.kind==='plasma'){const d='M-10 0H-3M3 0H10M0 -10V-3M0 3V10M5.5 0A5.5 5.5 0 1 0 -5.5 0A5.5 5.5 0 1 0 5.5 0';svg('path',{d,class:'minimap-plasma-outline'},node);svg('path',{d,class:'minimap-plasma-crosshair'},node);}
  else if(entry.kind==='missile'){svg('circle',{r:8.5,class:'minimap-missile-halo'},node);svg('circle',{r:4.7,class:'minimap-missile-dot'},node);svg('circle',{r:1.4,class:'minimap-missile-core'},node);}
  else if(entry.kind==='bus')svg('rect',{x:-3,y:-5,width:6,height:10,rx:1},node);
  else if(entry.kind==='pickup'){svg('circle',{r:5,fill:'#24392e',stroke:'#e5c874'},node);const number=svg('text',{class:'minimap-pickup-number'},node);number.textContent=entry.number||'';}
  else if(entry.kind==='exit')svg('path',{d:'M-4 6V-7H6L2 -2H-4Z'},node);
  else if(entry.kind==='relay'){
   svg('circle',{r:12,fill:'#102831',stroke:'#ff73b6','stroke-width':2},node);
   svg('path',{d:'M0-9Q5-5 4 3L7 8 2 6 0 10-2 6-7 8-4 3Q-5-5 0-9Z',fill:'#ffc0df'},node);
  }
  else if(entry.kind==='ally')svg('circle',{r:2.6,class:'minimap-symbol'},node);
  else if(entry.kind==='dropship'){svg('circle',{r:14,fill:'none',stroke:'#ff9299','stroke-width':2},node);svg('circle',{r:11,fill:'#ff1836',stroke:'#650715','stroke-width':1.5},node);}
  else if(entry.kind==='helicopter')svg('path',{d:'M-5 0H5M0 -4V4M-6 -4H6',class:'minimap-helicopter'},node);
  else{svg('rect',{x:-5.5,y:-5.5,width:11,height:11,rx:2,class:'minimap-symbol'},node);const text=svg('text',{'text-anchor':'middle','dominant-baseline':'central',class:'minimap-map-label'},node);text.textContent=entry.kind==='landing'?'H':'S';}
  return{node,arrow,title,entry,waveChevron};
 }
 clearWaveAlerts(){this.activeWaves=[];this.root.classList.remove('has-wave-alert');for(const [id,m]of this.nodes){m.node.classList.remove('new-wave');if(m.entry?.kind==='wave'){m.node.remove();this.nodes.delete(id);}}}
 update(dt,pose){
  const active=!!pose;if(this.visible!==active)this.root.hidden=!active;if(!active){for(const[id,m]of this.nodes)if(m.entry.kind==='dropship'){m.node.remove();this.nodes.delete(id);}this.clearWaveAlerts();this.visible=false;this.timer=this.structureTimer=0;return;}
  this.visible=true;this.center={x:pose.position.x,z:pose.position.z};if(Number.isFinite(pose.yaw))this.heading=pose.yaw;
  this.timer-=Math.max(0,dt);this.structureTimer-=Math.max(0,dt);if(this.timer<=0){this.refresh();this.timer=MINIMAP.refreshSeconds;}
  if(this.structureTimer<=0){for(const b of this.structures)b.node.classList.toggle('rubble',!this.getStructureAlive(b.id));this.structureTimer=MINIMAP.structureSeconds;}
  const turn=(this.heading-Math.PI)*180/Math.PI,scale=MINIMAP.radius/MINIMAP.range;
  const worldTx=`rotate(${turn}) scale(${scale}) translate(${-this.center.x} ${-this.center.z})`;
  if(this._worldTx!==worldTx){this._worldTx=worldTx;this.world.setAttribute('transform',worldTx);}
  const nx=String(-Math.sin(this.heading)*99),ny=String(Math.cos(this.heading)*99);
  if(this._nx!==nx){this._nx=nx;this.north.setAttribute('x',nx);}
  if(this._ny!==ny){this._ny=ny;this.north.setAttribute('y',ny);}
  for(const marker of this.nodes.values()){
   const p=projectMinimap(marker.entry,this.center,this.heading);marker.projected=p;
   const tx=`translate(${p.x} ${p.y})`;
   if(marker._tx!==tx){marker._tx=tx;marker.node.setAttribute('transform',tx);}
   if(marker._edge!==p.edge){marker._edge=p.edge;marker.node.classList.toggle('at-edge',p.edge);}
   if(marker.waveChevron){
    const age=marker.entry.age||0,wRot=`rotate(${Math.atan2(p.y,p.x)*180/Math.PI+90})`,wOp=String(.3+.7*(.5+.5*Math.sin(age*10)));
    if(marker._wRot!==wRot){marker._wRot=wRot;marker.waveChevron.setAttribute('transform',wRot);}
    if(marker._wOp!==wOp){marker._wOp=wOp;marker.waveChevron.setAttribute('opacity',wOp);}
   }
   if(marker.entry.kind==='dropship'){
    const dOp=String(.25+.75*(.5+.5*Math.sin((marker.entry.time||0)*Math.PI*6)));
    if(marker._dOp!==dOp){marker._dOp=dOp;marker.node.setAttribute('opacity',dOp);}
   }
   if(marker.entry.kind==='subway'){
    const e=marker.entry,warn=!!e.warning,closed=!!e.closed,pulse=warn?String(.5+.5*Math.sin(e.warningTime*Math.PI*2*e.warningHz)):'0';
    if(marker._warn!==warn){marker._warn=warn;marker.node.classList.toggle('spawn-warning',warn);}
    if(marker._closed!==closed){marker._closed=closed;marker.node.classList.toggle('spawn-closed',closed);}
    if(marker._pulse!==pulse){marker._pulse=pulse;marker.node.style.setProperty('--spawn-pulse',pulse);}
   }
   if(marker.arrow){
    const aRot=`rotate(${Math.atan2(p.y,p.x)*180/Math.PI+90})`;
    if(marker._aRot!==aRot){marker._aRot=aRot;marker.arrow.setAttribute('transform',aRot);}
   }
  }
 }
 diagnostics(){return{waves:this.activeWaves.map(w=>({...w})),visible:this.visible,heading:this.heading,center:{...this.center},range:MINIMAP.range,counts:{...this.counts},markers:[...this.nodes.values()].map(m=>({id:m.entry.id,kind:m.entry.kind,count:m.entry.count||1,targeted:!!m.entry.targeted,eta:m.entry.eta,blastRadius:m.entry.blastRadius,world:{x:m.entry.x,z:m.entry.z},...m.projected}))};}
}
