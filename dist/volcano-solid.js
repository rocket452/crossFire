// Mission 3: the risen volcano is solid. A stepped stack of indestructible sections follows the cone upward as it rises (and
// back down as it sinks), so heroes can climb it and stand on the flat crater rim; its heat burns anyone on or near it.
const MARGIN=.78;   // the boxes sit inside the visible rock so a hero never seems to hover off the slope
export class VolcanoSolid{
 constructor(physics,volcano,{tiers=24,capThickness=.4}={}){
  this.volcano=volcano;this.tiers=[];
  const stepH=volcano.height/tiers;
  for(let k=0;k<tiers;k++){
   const t=(k+.5)/tiers,r=(volcano.baseRadius+(volcano.topRadius-volcano.baseRadius)*t)*MARGIN,top=(k+1)*stepH,size=2*r;
   const pieces=[
    {type:'wall',name:'ROCK',x:volcano.center.x,y:volcano.groundY+top-stepH/2-capThickness/2,z:volcano.center.z,size:[size,stepH-capThickness,size]},
    {type:'slab',name:'CAP',x:volcano.center.x,y:volcano.groundY+top-capThickness/2,z:volcano.center.z,size:[size,capThickness,size]}
   ].map(p=>{
    const c=physics.addChunk({type:p.type,building:'MISSION-3-VOLCANO-'+p.name+'-'+k,floor:0,x:p.x,y:p.y,z:p.z,yaw:0,size:p.size,scale:[1,1,1],tint:'#ffffff',indestructible:true});
    c.bounds={min:{x:p.x-p.size[0]/2,y:p.y-p.size[1]/2,z:p.z-p.size[2]/2},max:{x:p.x+p.size[0]/2,y:p.y+p.size[1]/2,z:p.z+p.size[2]/2}};
    c.volcanoMask=c.body.collisionFilterMask;return c;
   });
   this.tiers.push({top,pieces,on:null,r});
  }
  this.apply(0);
 }
 // The highest solid surface at (x,z), or null when the point is off the mountain.
 surfaceAt(x,z){
  let best=null;
  for(const t of this.tiers){if(!t.on)continue;const dx=Math.abs(x-this.volcano.center.x),dz=Math.abs(z-this.volcano.center.z);if(dx<=t.r&&dz<=t.r)best=this.volcano.groundY+t.top;}
  return best;
 }
 apply(raise){
  const reach=this.volcano.height*raise+.01;
  for(const t of this.tiers){
   const on=t.top<=reach;if(on===t.on)continue;t.on=on;
   for(const c of t.pieces){c.collisionDisabled=!on;c.body.collisionFilterMask=on?c.volcanoMask:0;c.body.aabbNeedsUpdate=true;}
  }
 }
 update(){this.apply(this.volcano.raise||0);}
}
