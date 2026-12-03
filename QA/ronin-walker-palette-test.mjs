// Astra Ronin's SIEGE WALKER paint: the texel classes the textured body's shader repaints.
// Run: node QA/ronin-walker-palette-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {classifyRoninTexel,RONIN_WALKER_PALETTE}=await import('../dist/ronin-walker-palette.js');
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const cases={plate:['#dfe3ea','#a3aab8','#ffffff','#202124'],trim:['#f2a019','#c8902e'],cloth:['#2a3a6a','#1a2a70'],jewel:['#e8001e','#d0142f'],neon:['#19e3ff','#ff2bd6']};
for(const [want,list] of Object.entries(cases))for(const h of list)assert.equal(classifyRoninTexel(...hex(h)),want,h+' is '+want);
// The Walker's own colours: greys for the plates, its orange for the lights.
const P=RONIN_WALKER_PALETTE;for(const k of['plateDark','plateLight','cloth'])assert.equal(classifyRoninTexel(...hex(P[k])),'plate',k+' is a neutral grey');
assert.equal(P.glow,'#ff6b17','glow matches the Walker idle glow');
assert(fs.readFileSync(new URL('../dist/siege-walker.js',import.meta.url),'utf8').includes("'#ff6b17'"),'Walker idle glow colour still #ff6b17');
assert(/applyRoninWalkerPalette\(texturedMaterial/.test(fs.readFileSync(new URL('../dist/ronin-textured.js',import.meta.url),'utf8')),'textured Ronin uses the palette');
console.log('PASS Ronin Walker palette');
