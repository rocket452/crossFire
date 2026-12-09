import fs from 'node:fs';
const s=fs.readFileSync(new URL('../dist/battle.js',import.meta.url),'utf8');
if(!s.includes('const SOLDIERS_PER_TEAM=mission2Mode?[3,2]:[5,4];'))throw new Error('soldiers not halved');
if(!s.includes('armyMission?(mission2Mode?3:6):4'))throw new Error('tanks not halved');
console.log('mission2 ally half ok');
