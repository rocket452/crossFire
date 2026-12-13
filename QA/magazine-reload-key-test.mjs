// R reloads Volt's Magazine/Sidearm: the speedster's own key handler must turn R into a reload (not Shock) whenever an ammo-bar
// variant is equipped, and the controls layer must route R to controls.reload. Run: node QA/magazine-reload-key-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
const speedster=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
const controls=fs.readFileSync(new URL('../dist/controls.js',import.meta.url),'utf8');
assert(/if\(k==='r'&&!e\.__xf&&this\.usesAmmoBar\(\)\)\{if\(!e\.repeat&&!this\.isPaused\(\)\)this\.reloadPending=true;return;\}/.test(speedster),'speedster maps R to a reload for ammo-bar variants');
assert(/abilityControls\.reload=\(\)=>\{if\(this\.active&&this\.usesAmmoBar\(\)&&!this\.isPaused\(\)\)this\.reloadPending=true;\}/.test(speedster));
assert(/ctx\.hero==='volt'&&e\.code==='KeyR'/.test(controls)&&/controls\.reload\?\.\(\)/.test(controls));
// The reload branch comes before R is added to the held keys (which would fire Shock).
assert(speedster.indexOf("k==='r'&&this.usesAmmoBar()")<speedster.indexOf("this.keys.add(k);if(k==='f'"));
console.log('PASS R reloads the Magazine / Sidearm instead of firing Shock');
// The bolt slow must cover sprinting too: Shift uses motion.boostSpeed, not runSpeed.
assert(/this\.motion\.boostSpeed=this\.baseBoostSpeed\*slow/.test(speedster)&&/this\.motion\.runSpeed=this\.baseRunSpeed\*this\.momentum\.speedScale\*slow/.test(speedster));
console.log('PASS firing bolts slows both run and sprint speed');
{const src=(await import('node:fs')).readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
 assert(src.includes('abilityControls.reload=')&&!/[^.a-zA-Z]controls\.reload=/.test(src),'reload hook is set on the controls module, not the constructor argument that shadows it');console.log('PASS reload hook targets the controls module');}
{const src=(await import('node:fs')).readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
 assert(src.includes("k==='r'&&!e.__xf&&this.usesAmmoBar()"),'only the physical R key reloads; the remapped Shock button (a synthetic R) still fires Shock');console.log('PASS remapped Shock is not mistaken for the reload key');}
