import * as CANNON from './vendor/cannon-es.js';
// Static architecture is spatially indexed; Cannon still solves all actual contacts.
// Keep static cells in Cannon world order so incremental edits preserve contact order.
export class CityBroadphase extends CANNON.Broadphase {
 constructor(){super();this.cells=new Map();this.planes=[];this.staticDirty=true;this.changed=new Set();this.membership=new WeakMap();this.useBoundingBoxes=true;this._movingCache=[];this._seen=new Set();this._empty=[];this._keys=[];}
 markStaticsDirty(body){
  if(!body||body.shapes.some(s=>s.type===CANNON.Shape.types.PLANE)){this.staticDirty=true;this.changed.clear();}
  else if(!this.staticDirty)this.changed.add(body);
 }
 bounds(body){if(body.aabbNeedsUpdate)body.updateAABB();return body.aabb;}
 keys(aabb){const lo=aabb.lowerBound,hi=aabb.upperBound,keys=this._keys;keys.length=0;for(let x=Math.floor(lo.x/6);x<=Math.floor(hi.x/6);x++)for(let y=Math.floor(lo.y/4);y<=Math.floor(hi.y/4);y++)for(let z=Math.floor(lo.z/6);z<=Math.floor(hi.z/6);z++)keys.push(((x+2048)*4096+(y+2048))*4096+(z+2048));return keys;}
 indexBody(body){
  if(body.type!==CANNON.Body.STATIC||body.collisionFilterMask===0)return;
  if(body.shapes.some(s=>s.type===CANNON.Shape.types.PLANE)){
   this.planes.push(body);
   return;
  }
  const keys=this.keys(this.bounds(body)).slice();
  this.membership.set(body,keys);
  for(const key of keys){
   let cell=this.cells.get(key);
   if(!cell)this.cells.set(key,cell=[]);
   let i=cell.length;
   while(i&&cell[i-1].index>body.index)i--;
   if(i===cell.length)cell.push(body);
   else cell.splice(i,0,body);
  }
 }
 rebuild(world){
  this.cells.clear();this.planes.length=0;this.changed.clear();this.membership=new WeakMap();
  for(const body of world.bodies)this.indexBody(body);
  this.staticDirty=false;
 }
 refresh(world){
  if(this.staticDirty)return this.rebuild(world);
  for(const body of this.changed){
   // A detached section may have moved before the next physics step.
   // Remove it using its original cells, never its new bounds.
   for(const key of this.membership.get(body)||this._empty){
    const cell=this.cells.get(key);
    cell.splice(cell.indexOf(body),1);
    if(!cell.length)this.cells.delete(key);
   }
   this.membership.delete(body);
   if(body.world===world)this.indexBody(body);
  }
  this.changed.clear();
 }
 collisionPairs(world,p1,p2){if(this.staticDirty||this.changed.size)this.refresh(world);const moving=this._movingCache;moving.length=0;for(const b of world.bodies)if(b.type!==CANNON.Body.STATIC)moving.push(b);const seen=this._seen;for(let i=0;i<moving.length;i++){const b=moving[i];seen.clear();for(const plane of this.planes)if(this.needBroadphaseCollision(b,plane))this.intersectionTest(b,plane,p1,p2);for(const key of this.keys(this.bounds(b))){for(const s of this.cells.get(key)||this._empty){if(seen.has(s.id))continue;seen.add(s.id);if(this.needBroadphaseCollision(b,s))this.intersectionTest(b,s,p1,p2);}}for(let j=i+1;j<moving.length;j++)if(this.needBroadphaseCollision(b,moving[j]))this.intersectionTest(b,moving[j],p1,p2);}}
 aabbQuery(world,aabb,result=[]){for(const b of world.bodies)if(b.collisionFilterMask!==0&&this.bounds(b).overlaps(aabb))result.push(b);return result;}
}
