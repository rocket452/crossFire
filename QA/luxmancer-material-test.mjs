import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {shadeLuxmancerWhites} from '../dist/luxmancer.js';

const root=new THREE.Group(),white=new THREE.MeshStandardMaterial({color:'#ffffff'}),warm=new THREE.MeshStandardMaterial({color:'#fff2d8'}),blue=new THREE.MeshStandardMaterial({color:'#8caeff'});
const first=new THREE.Mesh(new THREE.BoxGeometry(),[white,warm]),second=new THREE.Mesh(new THREE.BoxGeometry(),white),third=new THREE.Mesh(new THREE.BoxGeometry(),blue);
root.add(first,second,third);
shadeLuxmancerWhites(root);

assert.notEqual(first.material[0],white,'white materials are cloned rather than mutating the source');
assert.equal(first.material[0],second.material,'shared white materials reuse the same shaded clone');
assert(Math.abs(first.material[0].color.r-.9)<1e-6,'white material base color is slightly darkened');
assert.equal(first.material[1],warm,'warm ivory details keep their original color');
assert.equal(third.material,blue,'colored materials keep their original color');
console.log('PASS Luxmancer white materials darken slightly without altering ivory or colored materials');
