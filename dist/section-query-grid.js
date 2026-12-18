// Conservative broad phase for gameplay rays. Exact box intersection still decides every hit.
export class SectionQueryGrid {
 constructor(size=16){this.size=size;this.padding=4;this.cells=new Map();this.moved=new Set();this.nextOrder=0;this.stamp=0;this.queries=0;this.candidates=0;this._visited=new Set();}
 add(section){section.queryOrder=this.nextOrder++;const sz=section.size,r=Math.sqrt(sz[0]*sz[0]+sz[1]*sz[1]+sz[2]*sz[2])/2,p=section.body.position,s=this.size;section.queryRadius=r;section.queryMinY=p.y-r;section.queryMaxY=p.y+r;for(let x=Math.floor((p.x-r-this.padding)/s);x<=Math.floor((p.x+r+this.padding)/s);x++)for(let z=Math.floor((p.z-r-this.padding)/s);z<=Math.floor((p.z+r+this.padding)/s);z++){const key=(x+2048)*4096+(z+2048);let cell=this.cells.get(key);if(!cell)this.cells.set(key,cell=[]);cell.push(section);}}
 release(section){this.moved.add(section);}
 reset(){this.moved.clear();}
 // With `stop`, each candidate is offered to stop(c) in walk order and the walk ends at the first true: query then returns
 // whether any candidate stopped it. Same candidates and filters as the plain query, for yes/no tests (line of sight).
 query(from,to,radius=0,impact=false,stop=null){
  const s=this.size,result=[],stamp=++this.stamp;let stopped=false;
  const minY=Math.min(from.y,to.y)-radius,maxY=Math.max(from.y,to.y)+radius;
  const minX=Math.min(from.x,to.x),maxX=Math.max(from.x,to.x);
  const minZ=Math.min(from.z,to.z),maxZ=Math.max(from.z,to.z);
  const add=(c,moved=false)=>{
   if(c.queryStamp===stamp||c.hidden||c.collisionDisabled)return;
   if(!moved&&(c.queryMaxY<minY||c.queryMinY>maxY))return;
   c.queryStamp=stamp;
   // Only narrow traceImpact's input. Movement and area attacks rely on
   // cell padding. Detached pieces must use their current body position.
   if(impact){
    // Expand by a rounding guard for sqrt vs Math.hypot in segmentBoxFraction.
    const p=c.body.position,r=c.queryRadius+radius+1e-7;
    if(maxX<p.x-r||minX>p.x+r||maxZ<p.z-r||minZ>p.z+r||
       (moved&&(maxY<p.y-c.queryRadius-1e-7||minY>p.y+c.queryRadius+1e-7)))return;
   }
   if(stop){if(stop(c))stopped=true;return;}
   result.push(c);
  };
  const visited=this._visited;
  if(radius>this.padding)visited.clear();
  const visit=(x,z)=>{
   const key=(x+2048)*4096+(z+2048);
   // Straight grid walks never revisit a cell unless expanding neighbours.
   if(neighbors){if(visited.has(key))return;visited.add(key);}
   const cell=this.cells.get(key);
   if(!cell)return;
   for(const c of cell){if(!this.moved.size||!this.moved.has(c))add(c);if(stopped)return;}
  };
  let x=Math.floor(from.x/s),z=Math.floor(from.z/s);const endX=Math.floor(to.x/s),endZ=Math.floor(to.z/s),dx=to.x-from.x,dz=to.z-from.z,sx=Math.sign(dx),sz=Math.sign(dz),neighbors=Math.ceil(Math.max(0,radius-this.padding)/s),deltaX=dx?s/Math.abs(dx):Infinity,deltaZ=dz?s/Math.abs(dz):Infinity;let tx=dx?((sx>0?(x+1)*s:x*s)-from.x)/dx:Infinity,tz=dz?((sz>0?(z+1)*s:z*s)-from.z)/dz:Infinity;
  for(let steps=0;steps<=Math.abs(endX-Math.floor(from.x/s))+Math.abs(endZ-Math.floor(from.z/s))+2;steps++){for(let ox=-neighbors;ox<=neighbors&&!stopped;ox++)for(let oz=-neighbors;oz<=neighbors&&!stopped;oz++)visit(x+ox,z+oz);if(stopped||x===endX&&z===endZ)break;if(tx<tz){x+=sx;tx+=deltaX;}else if(tz<tx){z+=sz;tz+=deltaZ;}else{x+=sx;z+=sz;tx+=deltaX;tz+=deltaZ;}}

  // Detached pieces can travel outside their original cells, even after settling.
  if(!stopped)for(const c of this.moved){add(c,true);if(stopped)break;}this.queries++;this.candidates+=result.length;return stop?stopped:result;
 }
}
