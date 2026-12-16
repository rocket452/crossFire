import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {ArmorWear,wearStage} from '../dist/armor-wear.js';
import {HitReact,contactShape} from '../dist/hit-react.js';
import {impactTier,component,broken} from '../dist/combat-impact.js';
import * as Alerts from '../dist/combat-alerts.js';
const {bearing}=Alerts;

const vec=(...args)=>new T.Vector3(...args);
const camera=new T.PerspectiveCamera(),scene=new T.Scene(),root=new T.Group(),arm=new T.Group();
const material=new T.MeshStandardMaterial(),mesh=new T.Mesh(new T.BoxGeometry(),material),other=mesh.clone();
scene.add(root,other);root.add(arm);arm.add(mesh);
const shape={part:'plate',bone:'arm',center:vec(0,2,0),rotation:new T.Quaternion(),half:vec(1,1,1)};
const unit={alive:true,kind:'robot',entity:{root,bones:{arm}},health:75,maxHealth:100,
 shapes:[{...shape,bone:'head',center:vec(0,6,0)},shape]};
const point=vec(0,2,1);
assert.equal(contactShape(unit,'plate',point),shape);
const react=new HitReact(),from=vec(-5,2,0);
react.hit(unit,from,1,shape,true);
const first=react.active.get(unit);
react.hit(unit,from,1,shape,true);
assert.equal(react.active.get(unit),first);
react.begin(.1);
assert.ok(vec(0,1,0).applyQuaternion(arm.quaternion).x>0,'leans away from the attacker');
assert.equal(root.quaternion.w,1);
react.end();assert.ok(arm.quaternion.equals(new T.Quaternion()));
react.begin(.5);assert.equal(react.active.size,0);
assert.deepEqual([impactTier('beam',120),impactTier('slash',15),impactTier('thunder-punch',45),
 impactTier('beam',1,false,true),impactTier('beam',1,true,true)],[0,1,2,3,4]);
const engine={id:'port',health:4};
unit.entity.engines=[engine];
const part=component(unit,'port');
assert.equal(broken(part),false);engine.health=0;assert.ok(broken(part));

assert.deepEqual([1,.76,.75,.5,.25,.1].map(wearStage),[0,0,1,2,3,4]);
const sparks=[],wear=new ArmorWear(p=>sparks.push(p.clone()));
wear.hit(unit,'plate',point);wear.update(.1,[unit],1);wear.begin(camera);
const state=wear.states.get(unit),copy=mesh.material;
assert.notEqual(copy,material);assert.equal(other.material,material);
wear.end();assert.equal(mesh.material,material);
mesh.material=material.clone();wear.begin(camera);assert.equal(state.copies.size,1);wear.end();
mesh.material.dispose();mesh.material=material;
unit.health=25;wear.hit(unit,'plate',point);wear.hit(unit,'plate',point);
assert.equal(state.spots.length,2);
shape.center.x=3;shape.rotation.setFromAxisAngle(vec(0,1,0),Math.PI/2);
wear.update(.1,[unit],2);
assert.equal(sparks.length,1);assert.ok(sparks[0].distanceTo(vec(4,2,0))<1e-6);
unit.shapes.pop();wear.update(.1,[unit],2.1);assert.ok(state.marks.value[0].x>1000);
let disposed=false;copy.addEventListener('dispose',()=>disposed=true);
wear.update(.1,[],3);assert.ok(disposed);assert.equal(wear.states.size,0);

const hero={root:new T.Group()},feet=hero.root.position;
assert.ok(bearing(camera,feet,vec(1,0,1))>Math.PI/2);
assert.ok(bearing(camera,feet,vec(-1,0,1))< -Math.PI/2);
assert.equal(Alerts.collectThreats,undefined,'attack labels are gone: no threat collection remains');
console.log('PASS directional reactions, impact tiers, reversible armor wear, and no attack labels');
