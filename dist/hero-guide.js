import {HEROES} from './hero-roster.js?v=merge-3';
// F1 hero guide: a pause-and-read card about the character the player is controlling (controls, what the hero is good at),
// plus a small always-on reminder of the hotkey. Any key (or a click/tap) closes it and the game resumes.
// The text is written from the real bindings (ninja-hero.js, speedster.js, luxmancer.js); heroes without a manual-control
// guide show their roster card text and say they act on their own.
export const GUIDES=Object.freeze({
 ferro:{name:'Cyber Painter',role:'Rail skating',
  goal:'Build speed on the street, carve a route above the fight and jump between rails.',
  controls:[['Shift','Hold to paint a rail and grind'],['W / S','Push / brake'],['A / D','Carve left / right'],
   ['↑ / ↓','Ramp up / down'],['Q / E','Lean left / right into turns'],['C','Crouch downhill and release uphill to pump'],
   ['Space','Jump. Release Shift, then press it again on descent to catch a rail.'],
   ['R','Face the camera direction on foot'],['Left-click / F','Fire ink while skating']],
  tips:['Build speed before a steep climb. Steer early because the rail forms ahead of you.',
   'Lean into tight turns to keep your balance. Line up with the rail before landing.']},
 vampire:{name:'Vampire Flyer',role:'Blood predator · aerial hunter',
  goal:'Latch onto isolated enemies to feed. Escape before the crowd closes in. Turn altitude into speed for a precise Crimson Harpoon shot.',
  controls:[['W A S D','Move · in flight throttle, brake and strafe'],['Alt','Sprint or boost'],['Space / Ctrl','Jump or climb / descend'],
   ['Left-click','Pounce from range or claw up close. In flight hold to gather blood and release to fire along your heading.'],
   ['Right-click','Lunge and latch, even immediately after firing Harpoon'],['Shift','Bat Burst · redirect speed with WASD or rise with Space'],['C / E','Take off / release prey or land'],
   ['Q','Dive Bomb · 10 blood. Direct hits latch. Ground impacts stagger nearby enemies and leave you exposed for 0.4s.'],['R','While feeding, spend 25 blood to tear away with Crimson Reversal. Steer with WASD.'],['V','Predator Vision']],
  tips:['Feeding heals you while you claw. You still take damage. Heavy knockback can tear you loose.','Flight is free. Harpoon spends 32 blood and returns 8 on a hit. Lunge, pounce or dive onto marked prey within 7 seconds for 60 extra damage.']},
 ninja:{name:'Kage',role:'Precision ninja · aerial assassin',
  goal:'Get high, pick a target, land a precise hit, then use movement or a takedown to reposition and chain into the next one.',
  controls:[['W A S D','Move'],['Space','Jump · press again in the air to double jump · jump at a wall to wall-jump'],
   ['Shift','Dash toward the reticle (kills reset the dash)'],['F','Throw a kunai (hold to store more)'],['G','Laser star: hold to charge, release to throw, tap to stop it, tap again to recall'],['R','Slash']],
  tips:['No energy bar: every ability runs on its own cooldown, and kills and clean hits feed his tempo.','The most vertical hero: double jumps and wall jumps give long air time, but he is weak on open ground.']},
 volt:{name:'Volt Rush',role:'Speedster · electric burst',
  goal:'Run to build charge, pick your moment, spend it as lightning, reposition and repeat. Standing still starves him.',
  controls:[['W A S D','Move'],['Shift','Sprint boost: run straight at a building and you keep going up its wall, then over the roof (wall-running)'],['Space','Jump'],['Left-click','Click or hold to fire rapid lightning bolts at your crosshair; they halve your run speed while you hold fire, but you can still shoot while running, jumping, dashing and wall-running'],
   ['Right-click','Thunder Punch: hold to charge, release to punch; a blast sphere around the fist hits every robot in it, bigger the more charge'],['C','Electric Bomb: costs 40 energy; lobbed up and slightly forward, marks its blast circle on the ground, then explodes where it lands. Stay out of the circle: if Volt is caught in his own blast he is stunned'],['Tab','Hero settings']],
  tips:['Charge builds while you run on a surface, and every attack spends or drains it. It does not regenerate on its own.','The fastest hero on the ground (boost, wall running, long jumps), and fragile when caught still.']},
 lux:{name:'Luxmancer',role:'Solar artillery',
  goal:'A long-range solar caster with the heaviest firepower and the slowest feet: hold ground and pick targets from a distance.',
  controls:[['W A S D','Move'],['Space','Jump'],['Shift','Sprint'],['Hold left-click','Sunlance'],['Q','Sunburst'],['Hold right-click','Zoom in'],['Hold E','Light Volley'],['Z','Celestial Judgment: costs 75 energy; marks a large circle where you aim, and after a short delay a celestial being strikes it, hitting everything in the whole column above that circle'],['X','Solar Blink: costs 25 energy; teleport to the aimed spot, press again to return (free)'],['V','Sunfall (when charged)']],
  tips:['Aim Solar Blink (X) at a rooftop to teleport onto the building and shoot down from above; press X again to return.','The Sunlance pierces down a street; Light Volley marks and scatters light across a squad.','Spend Solar Energy deliberately: the biggest shots are also the slowest to line up.']}
});
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export function guideFor(id){
 if(GUIDES[id])return GUIDES[id];
 const h=HEROES.find(x=>x.id===id);if(!h)return null;
 return{name:h.name,role:h.role,goal:h.detail,controls:[],tips:['This hero acts on its own in this mission ('+h.control+'). Choose Kage, Volt Rush or the Luxmancer under Choose heroes to take direct control.']};
}
export class HeroGuide {
 constructor({getHeroId,canOpen=()=>true,onOpen=()=>{},onClose=()=>{},mount=document.body}){
  Object.assign(this,{getHeroId,canOpen,onOpen,onClose,isOpen:false,openedAt:0});
  this.hint=document.createElement('button');this.hint.type='button';this.hint.className='guide-hint';this.hint.setAttribute('aria-label','Open the hero guide (F1)');this.hint.innerHTML='<kbd>F1</kbd> Hero guide';
  this.panel=document.createElement('div');this.panel.className='guide-overlay';this.panel.hidden=true;this.panel.setAttribute('role','dialog');this.panel.setAttribute('aria-modal','true');this.panel.setAttribute('aria-label','Hero guide');
  mount.append(this.hint,this.panel);
  this.hint.addEventListener('click',e=>{e.stopPropagation();this.open();});
  this.panel.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();});
  this.panel.addEventListener('click',e=>{e.stopPropagation();this.close();});
  // Capture phase: the key that opens or closes the guide never reaches the game.
  window.addEventListener('keydown',e=>{
   if(this.isOpen){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat&&performance.now()-this.openedAt>250)this.close();return;}
   if(e.key==='F1'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)this.open();}
  },true);
  window.addEventListener('keyup',e=>{if(this.isOpen)e.stopImmediatePropagation();},true);
 }
 render(id){
  const g=guideFor(id);if(!g)return false;
  this.panel.innerHTML=`<div class="guide-card"><p class="guide-eyebrow">HERO GUIDE · ${esc(g.role)}</p><h2>${esc(g.name)}</h2><p class="guide-goal">${esc(g.goal)}</p>`
   +(g.controls.length?`<div class="guide-controls">${g.controls.map(([k,d])=>`<div class="guide-row"><span class="guide-keys">${k.split(' ').map(x=>x==='/'?'<span class="guide-or">or</span>':`<kbd>${esc(x)}</kbd>`).join('')}</span><span>${esc(d)}</span></div>`).join('')}</div>`:'')
   +(g.tips.length?`<ul class="guide-tips">${g.tips.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:'')
   +`<p class="guide-close"><b>Press any key</b> to resume · F1 opens this guide again</p></div>`;
  return true;
 }
 open(){if(this.isOpen||!this.canOpen())return false;if(!this.render(this.getHeroId()))return false;this.isOpen=true;this.openedAt=performance.now();this.panel.hidden=false;this.hint.hidden=true;this.onOpen();return true;}
 close(){if(!this.isOpen)return;this.isOpen=false;this.panel.hidden=true;this.hint.hidden=false;this.onClose();}
 setAvailable(on){this.hint.hidden=!on||this.isOpen;}
}
