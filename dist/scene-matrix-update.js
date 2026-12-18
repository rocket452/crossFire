// The renderer recomputes every object's matrices each frame, hidden or not. Most of the scene is hidden at any
// moment (pooled enemies, inactive heroes, bosses waiting for their phase), so hidden top-level groups are
// skipped and flagged. A flagged group recomputes its whole subtree on the first update after it is shown.
// Hidden objects inside visible groups still update as before. Object3D.localToWorld, getWorldPosition and
// updateWorldMatrix remain exact for hidden objects because they update their own parent chain.
export function skipHiddenRootMatrices(scene){
 // Keep the last propagated transform separate from matrixWorld: a call
 // to getWorldPosition can refresh the parent chain before the scene pass.
 const propagated=scene.matrixWorld.clone();
 scene.addEventListener('childadded',e=>{e.child.matrixWorldNeedsUpdate=true;});
 scene.updateMatrixWorld=function(force){
  if(this.matrixAutoUpdate)this.updateMatrix();
  if(this.matrixWorldNeedsUpdate||force){
   // updateMatrix marks the scene dirty even for an unchanged identity
   // transform. Preserve explicit force and manual world-matrix updates.
   if(this.matrixWorldAutoUpdate===true){
    this.matrixWorld.copy(this.matrix);
    if(!propagated.equals(this.matrix)){propagated.copy(this.matrix);force=true;}
   }else force=true;
   this.matrixWorldNeedsUpdate=false;
  }
  const children=this.children;
  for(let i=0;i<children.length;i++){
   const child=children[i];
   if(child.visible)child.updateMatrixWorld(force);
   else child.matrixWorldNeedsUpdate=true;
  }
 };
 return scene;
}
