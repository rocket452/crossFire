// Evac rocket HUD: hull bar + slowly filling takeoff bar replace the percent text.
import fs from 'node:fs';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const src=fs.readFileSync(new URL('../dist/battle.js',import.meta.url),'utf8');
const m=src.match(/function setRocketBars[\s\S]*?\n\}\n/);
if(!m)throw new Error('setRocketBars missing');
if(/EVAC ROCKET · '\+Math\.ceil\(100/.test(src+fs.readFileSync(new URL('../dist/mission4-battle.js',import.meta.url),'utf8')))throw new Error('percent text still present');
const b=await chromium.launch({args:['--use-gl=swiftshader','--no-sandbox']}),p=await b.newPage();
await p.setContent('<div id="h"></div>');
const r=await p.evaluate(code=>{eval(code+';window.f=setRocketBars');const h=document.getElementById('h');
 f(h,'EVAC ROCKET · Defend',.25,.4);const a=[h.querySelector('.rocket-hp i').style.width,h.querySelector('.rocket-takeoff i').style.width,h.querySelector('.rocket-hp').classList.contains('is-low'),h.textContent.includes('%')];
 f(h,'x',null,0);return [a,h.querySelector('.rocket-hp').hidden];},m[0]);
await b.close();
if(r[0][0]!=='25%'||r[0][1]!=='40%'||!r[0][2]||r[0][3]||!r[1])throw new Error(JSON.stringify(r));
console.log('PASS rocket HUD bars');
