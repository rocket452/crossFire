// Tag fear (Digital Vampire Flyer): a scared enemy runs straight away from the hero for a few seconds.
// The engine has no general flee behaviour, so this is the one shared steering rule: it only reads the enemy's own
// position and the hero position it was given, a live Vector3 (never allies), and only enemy classes whose movement calls fearDirection() can flee.
// An enemy type opts out with `get resistsFear(){return true;}` (elites and bosses).
import * as THREE from './vendor/three.module.js';
const away=new THREE.Vector3();
export function canFear(enemy){return !!enemy&&!enemy.dead&&!enemy.resistsFear&&'fear' in enemy;}
export function startFear(enemy,from,seconds,speedScale=1){
 if(!canFear(enemy))return false;
 enemy.fear={from,remaining:seconds,speedScale};return true;
}
export function tickFear(enemy,dt){
 const f=enemy.fear;if(!f)return;f.remaining-=dt;if(f.remaining<=0||enemy.dead)enemy.fear=null;
}
// Unit vector (horizontal) from the hero toward the enemy, or null when the enemy is not afraid.
export function fearDirection(enemy){
 const f=enemy.fear;if(!f)return null;
 const p=enemy.root.position,h=f.from;away.set(p.x-h.x,0,p.z-h.z);
 if(away.lengthSq()<1e-6)away.set(Math.sin(enemy.root.rotation.y+Math.PI),0,Math.cos(enemy.root.rotation.y+Math.PI));
 return away.clone().normalize();
}
