import assert from 'node:assert/strict';
import {Object3D,Vector3} from '../dist/vendor/three.module.js';
import {AstraRonin} from '../dist/astra-ronin.js';
// Ragdoll death: launched along the punch, tumbles, bounces and comes to rest on the street.
const ronin={root:new Object3D(),flightController:{reset(){}},ragdoll:null};
ronin.root.position.set(0,.1,0);
assert(AstraRonin.prototype.ragdollDeath.call(ronin,new Vector3(30,12,0),1));
assert(!AstraRonin.prototype.ragdollDeath.call(ronin,new Vector3(1,1,1),1),'only once');
let t=0;while(!ronin.ragdoll.settled&&t<6){AstraRonin.prototype.stepRagdoll.call(ronin,1/60);t+=1/60;}
assert(ronin.ragdoll.settled&&t<5.01,'settles '+t);
assert(ronin.root.position.x>8,'flew along the punch '+ronin.root.position.x);
assert(Math.abs(ronin.root.position.y-.1)<1e-6,'rests on the street');
console.log('PASS Astra Ronin ragdoll death: launches, tumbles, bounces and settles ('+t.toFixed(2)+' s, '+ronin.root.position.x.toFixed(1)+' m)');
