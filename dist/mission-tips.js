// Tips shown on the mission-defeat screens (the Hero down screen and the mission-loss report), keyed by the scene id.
export const MISSION_TIPS=Object.freeze({
 'mission-1':[
  'Go for the Siege Walker\'s weapons first: the beam arm, rocket pod and sniper cannon each break separately, and the boss bar tracks them.',
  'Break line of sight behind buildings when the red sniper laser brightens or the beam charges, then move before it fires.',
  'Green orbs from defeated robots heal you. Clear Bruisers and Drones near cover so you can pick them up safely.',
  'The second force hunts you directly. Fight it with your back to a building and keep moving; do not stand in the open.'],
 'mission-2':[
  'Only the heavy missiles can hurt the civilian bunker. The Dreadnoughts pound it with every weapon, but those shots break harmlessly on its shielding: ignore them.',
  'A Dreadnought launches a heavy missile at the bunker right at the start, then another every 30 to 60 seconds (more often on harder difficulties). Shoot each one down before it arrives: every hit costs the bunker 1,800 health.',
  'Fire at the ship\'s hardware: turrets, gatlings and the keel cannon flash red as they take damage. Destroying them weakens the ship.',
  'Watch the red keel-cannon sight and the torpedo warnings, and keep moving. Buildings and rock towers block both.',
  'Standing on a Dreadnought\'s deck is risky: its deck guns and missile rain target you there. Hit it and get back off.'],
 'mission-3':[
  'Pyroclast repeats fireballs, a flame tornado, fireballs, then meteors. Learn the order and use the gaps to attack.',
  'Flame tornadoes now show a longer warning. Step out of the ring early; they only roam at street level.',
  'The final meteor aims at where you are when it launches and sends out a slow ground shockwave. Jump over the ring.',
  'Static city fires hurt, so keep out of the flames. Pyroclast flinches when you hit him, which is a good time to press the attack.'],
 'mission-4':[
  'Protect the rocket and keep Mireguards from swarming it. Take out the closest threats first.',
  'Mireguards die fast to focused fire; two strong shots can finish one. Use cover and break their line of fire.',
  'Pick up green orbs dropped by defeated robots to recover health between waves.',
  'Lower the difficulty from the mission select screen if you need more room to learn the waves.'],
 default:[
  'Keep moving, use cover, and pick up the green health orbs that defeated robots drop.',
  'Lower the difficulty on the mission select screen if you want more room to learn the fight.']
});
export const tipsFor=(scene)=>MISSION_TIPS[scene]||MISSION_TIPS.default;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const tipsHtml=(scene)=>`<section class="mission-tips" aria-label="Tips"><h3>Tips to win</h3><ul>${tipsFor(scene).map(t=>`<li>${esc(t)}</li>`).join('')}</ul></section>`;
