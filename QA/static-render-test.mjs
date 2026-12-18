import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {skipHiddenRootMatrices} from '../dist/scene-matrix-update.js';
import {SpatialChunkBatch} from '../dist/spatial-chunk-batch.js';

const scene=skipHiddenRootMatrices(new T.Scene()),fixed=new T.Group(),moving=new T.Group();
fixed.matrixAutoUpdate=false;fixed.position.x=2;fixed.updateMatrix();
scene.add(fixed,moving);scene.updateMatrixWorld();
let writes=0;
const mul=fixed.matrixWorld.multiplyMatrices;
fixed.matrixWorld.multiplyMatrices=function(...args){writes++;return mul.apply(this,args)};
moving.position.x=7;scene.updateMatrixWorld();
assert.equal(writes,0);
assert.equal(moving.matrixWorld.elements[12],7);
scene.position.x=4;
moving.getWorldPosition(new T.Vector3()); // updates just this parent chain
scene.updateMatrixWorld();
assert.equal(fixed.matrixWorld.elements[12],6);
fixed.visible=false;scene.position.x=8;scene.updateMatrixWorld();
fixed.visible=true;scene.updateMatrixWorld();
assert.equal(fixed.matrixWorld.elements[12],10);
scene.updateMatrixWorld(true);assert.equal(writes,3);

const sun=new T.DirectionalLight(),camera=new T.PerspectiveCamera();
sun.castShadow=true;sun.position.set(0,10,10);sun.updateMatrixWorld();
SpatialChunkBatch.shadowLight=sun;
let shadowUpdates=0,tests=0;
const update=sun.shadow.updateMatrices,frustum=sun.shadow.getFrustum(),intersects=frustum.intersectsObject;
sun.shadow.updateMatrices=function(...args){shadowUpdates++;return update.apply(this,args)};
frustum.intersectsObject=function(...args){tests++;return intersects.apply(this,args)};
const batches=Array.from({length:4},()=>{
 const b=new SpatialChunkBatch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial(),[{x:0,z:0},{x:100,z:100}]);
 b.setMatrixAt(0,new T.Matrix4());b.setMatrixAt(1,new T.Matrix4().makeTranslation(100,0,100));b.seal();
 return b;
});
const draw=(enabled=true)=>scene.onBeforeRender({shadowMap:{enabled}},scene,camera);
draw();
assert.equal(shadowUpdates,1);assert.equal(tests,8);
draw();assert.equal(tests,8);
const b=batches[0];
b.setColorAt(0,new T.Color('red'));b.instanceColor.needsUpdate=true;
draw();assert.equal(tests,8);
b.setMatrixAt(1,new T.Matrix4().makeTranslation(1,0,0));b.instanceMatrix.needsUpdate=true;
draw();assert.equal(tests,10);assert.equal(b.casterCount,2);
sun.position.x=5;sun.updateMatrixWorld();
draw(false);assert.equal(shadowUpdates,4);
draw();assert.equal(tests,18);
console.log('PASS fixed and moving roots, hidden/revealed buildings, shared sun, camera and debris invalidation');
