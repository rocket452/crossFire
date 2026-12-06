import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {Bastion} from '../dist/bastion.js';
import {UnitDamage} from '../dist/combat-collision.js';
const config=JSON.parse(fs.readFileSync('dist/bastion-config.json')),b=new Bastion(new THREE.Scene(),new UnitDamage(),config);b.reset();
b.player={position:new THREE.Vector3(0,0,30),phased:false};
const w=b.beamWalls;assert.deepEqual(w.minimapLines(),[],'no lines while idle');
w.begin();assert(w.running);for(let i=0;i<Math.ceil((config.beamWalls.chargeSeconds+3)*30);i++)w.update(1/30);
const lines=w.minimapLines();assert(lines.length>=2,'live wall = segments either side of the gap ('+lines.length+')');
const l=lines[0];assert(lines.every(x=>[x.x1,x.z1,x.x2,x.z2].every(Number.isFinite)));
// the two segments of one wall sit on the same line, with the gap between them
const a=lines.find(x=>x.id.endsWith('-0')),c=lines.find(x=>x.id===a.id.replace(/-0$/,'-1'));
assert(a&&c&&Math.hypot(a.x2-c.x1,a.z2-c.z1)>=config.beamWalls.gapWidth-.01,'gap between the segments');
w.reset();assert.deepEqual(w.minimapLines(),[]);
console.log('PASS Bastion laser barrier reports minimap line segments around each gap');
