import {arcadeSounds,attackFallbacks} from './arcade-sounds.js?v=titan-step-1';
import {audioOptions,legacySound} from './audio-options.js?v=legion-1';
// Sound effects (Kenney Sci-Fi Sounds, CC0). One shared WebAudio player: clips are fetched and decoded on first use, played from
// buffers with random variant/pitch, attenuated by distance from the listener (the camera) and panned left/right, with a cap
// on simultaneous voices and a minimum gap per sound so a burst of explosions cannot turn into noise. Everything is optional:
// missing files, a blocked AudioContext or a muted game simply play nothing.
export const SFX_BANK={
 laserSmall:5,laserRetro:5,laserLarge:5,explosionCrunch:5,lowFrequency_explosion:2,forceField:5,impactMetal:5,doorOpen:3,computerNoise:2,
 spaceEngineLarge:2,thrusterFire:1
};
// Per-sound defaults: gain, how far it carries (metres), minimum seconds between plays, random pitch spread.
const DEFAULTS={
 laserSmall:{volume:.22,range:140,gap:.045,spread:.12},laserRetro:{volume:.3,range:180,gap:.05,spread:.1},laserLarge:{volume:.4,range:260,gap:.1,spread:.08},
 explosionCrunch:{volume:.55,range:320,gap:.07,spread:.12},lowFrequency_explosion:{volume:.8,range:420,gap:.4,spread:.05},
 forceField:{volume:.4,range:240,gap:.2,spread:.06},impactMetal:{volume:.45,range:150,gap:.05,spread:.1},doorOpen:{volume:.4,range:200,gap:.2,spread:.05},
 computerNoise:{volume:.3,range:0,gap:.5,spread:0},spaceEngineLarge:{volume:.35,range:300,gap:0,spread:0},thrusterFire:{volume:.2,range:120,gap:0,spread:0}
};
// Recorded/synth clips shipped with the private build under ./audio/sfx/ (git-ignored, like the music). Each name lists its variants.
export const SFX_FILES={
 uiFocus:['ui_focus.wav'],uiConfirm:['ui_confirm.wav'],uiBack:['ui_back.wav'],
 missionVictory:['mission_victory.wav'],missionDefeat:['mission_defeat.wav'],
 footstep:['step_1.wav','step_2.wav'],jumpTakeoff:['jump.wav'],playerLand:['land.wav'],
 tankCannon:['tank_cannon_shot_04_recorded.ogg'],
 eyeLaser:['gunfire_single_02.wav'], // Siege Walker eye bolts
 droneGun:['gatling_gun_burst_02.wav'], // combat drone gunfire: one 1.25 s burst clip per second of fire
 heavyCannon:['tank_cannon_shot_02_heavy.wav','tank_cannon_shot_05_recorded.ogg','tank_cannon_shot_06_recorded.ogg'],
 // The Dreadnought's photon torpedo reuses the heavy cannon report from the supplied Google Drive audio set.
 photonTorpedo:['photon_torpedo_launch.mp3'], // Dreadnought photon torpedo launch (supplied futuristic grenade launcher)
 missileLaunch:['missile_launch_01.wav','missile_launch_03_rocket.ogg'],
 gatlingShot:['gatling_gun_loop_grain_01.wav','gatling_gun_loop_grain_02.wav','gatling_gun_loop_grain_03.wav'],
 bastionShot:['bastion_shot.wav'], // Bastion forearm gatling shot (supplied)
 gatlingBurst:['gatling_gun_burst_02.wav','gatling_gun_burst_01.wav'],
 beamCannon:['beam_cannon_01.ogg','beam_cannon_02.ogg','beam_cannon_03.wav','beam_cannon_04.ogg'],
 walkerBeam:['walker_beam_02.wav'], // Siege Walker's beam cannon firing: one 7 s clip, started when the beam fires
 walkerBeamCharge:['walker_beam_charge.wav'], // 4 s charge-up, started with the targeting charge phase
 helicopterRotor:['helicopter_rotor_dragon.mp3'],
 helicopterGun:['helicopter_gun_burst_01.wav'],
 infantryGun:['infantry_gun_shot_echo.mp3'], // rifle fire from the infantry crowd (battle.js makeTroops onShot)
 shurikenCharge:['shuriken_charge_glitch.mp3'], // Digital Shuriken charge: a looped glitch that swells with the charge (laser-shuriken.js sound())
 // Digital Shuriken wind-up: a user-supplied riser trimmed to the 0.8 s charge that ends as the star launches.
 shurikenWind:['shuriken_wind_01.wav'],
 // Digital Shuriken release and recall: one user-supplied glitch clip, with the return using a reversed runtime copy.
 shurikenThrow:['shuriken_throw_01.wav'],
 shurikenReturn:['shuriken_return_01.wav'],
 kunaiThrow:['kunai_throw_whoosh.mp3'], // Kage's kunai release (kage-attacks.js)
 dreadnoughtEngine:['dreadnought_engine.mp3'], // Dreadnought's growling engine: a quiet 1-minute loop while it is active
 luxLance:['lux_lance_ping.mp3'], // Sunlance release (user-chosen ping)
 electricHit:['electric_hit_confirmation.wav'], // basic-attack hit confirmation (user-supplied electricHitConfirmation.wav)
 luxLanceImpact:['energy_hit_confirmation.wav'], // Sunlance hit confirmation (user-supplied energyHitConfirmation.wav)
 missileAlarm:['missile_incoming_alarm.wav'], // Mission 2: a Dreadnought launches a heavy missile at the bunker
 energyHitConfirmation:['energy_hit_confirmation.wav'], // Sunlance hit-confirm key used by luxmancer.js
 luxBlink:['lux_blink_portal_jump.mp3'], // Luxmancer Solar Blink teleport (out and back)
 healthPickup:['health_pickup_recharge.wav'], // health powerup collected (mission-hero-health.js)
 voltShock:['volt_rush_shock_electricity.mp3'], // Volt Rush Shock (Overload stun) cast
 voltArc:['volt_rush_arcing.mp3'], // Volt Rush crackle while charge is above 50%, louder toward 100%
 voltBeam:['volt_rush_electric_shock.mp3'], // Volt Rush primary fire (Lightning Beam): looped while the beam fires (speedster.js)
 // Volt Rush's rescue dash: a user-supplied electric-speedster clip, trimmed to a 1.5 s full-volume slice.
 voltDash:['volt_dash_01.wav'],
 // Volt Rush dash hum for the time spent dashing: a 2.6 s crossfaded loop of the steady middle of the supplied clip.
 voltDashLoop:['volt_dash_loop.wav'],
 sniperCannon:['sniper_laser_beamer.mp3'], // Siege Walker sniper round (supplied laser beamer; the earlier cannon-shot file sniper_cannon_shot.mp3 is kept as a spare)
 kageDash:['kage_dash_cut.mp3'], // Kage's Shift dash (a sword cut)
 kageSlash:['kage_slash_swipe.mp3'], // Kage's sword slash (R)
 roninSlash:['ronin_sword_slash.mp3'], // Astra Ronin sword swing / dash slash
 // Pyroclast's thrown fireball: a user-supplied clip (Fireball Spell), trimmed to the 1.06 s that carries sound.
 pyroclastFireball:['pyroclast_fireball_01.wav'],
 // Pyroclast's flame tornadoes: the supplied 15 s high-speed tornado roar, played once when the funnels rise.
 pyroclastTornado:['pyroclast_tornado_01.wav'],
 heroHurt:['hero_hurt.mp3'], // the controlled hero loses health (flat, not positional)
 roninStep:['ronin_step.wav'], // Astra Ronin footfall (one per planted foot)
 titanStep:['titan_step.wav'], // Titan footfall
 pyroTornadoCharge:['fire_tornado_charge.wav'], // Fire Tornado windup build-up (looped call, cut off when the tornadoes appear)
 volcanoQuake:['volcano_earthquake.wav'], // Pyroclast raising the volcano: the looping earthquake rumble
 // Volt Rush's ball lightning: a user-supplied clip, its 2.9 s of leading silence trimmed away.
 voltOrb:['volt_orb_01.wav'],
 // Volt Rush Sky Strike: the supplied gathering-electricity swell, its last 3 s (the strike delay) ending on the peak as the bolt lands.
 voltStrikeBuild:['volt_sky_strike_build.wav'],
 // Volt Rush electric bomb throw: the supplied thrown ball of lightning, normalized (the source peaks at 0.23), 1.5 s.
 voltBombThrow:['volt_bomb_throw.wav'],
 // Combat drone hover: the supplied hovering rocket-pod recording, 14 s with its ends crossfaded so it loops seamlessly (speedster-quiet source, normalized).
 droneEngine:['drone_engine_loop.wav'],
 // Luxmancer Light Volley: a magic ping every time a target lock lands (first 1.1 s of the supplied clip).
 luxLockPing:['lux_lock_ping.wav'],
 // Luxmancer Sunburst spray: the supplied weak-laser blip, first 0.4 s, normalized (the source peaks at 0.08).
 luxSunburst:['lux_sunburst_01.wav'],
 // Volt Rush electric bomb detonation: the supplied lightning-bomb blast, 4 s from the hit.
 voltBombBlast:['volt_bomb_blast.wav'],
 // Volt Rush Sky Strike bolt: the supplied lightning strike, first 3.6 s (peak at the hit, then the rolling decay).
 voltStrikeBolt:['volt_sky_strike_bolt.wav'],
 // The closing meteor of Pyroclast's meteor shower: a user-supplied 5.6 s impact-and-rumble clip.
 pyroclastMeteorFinale:['pyroclast_meteor_finale.mp3'],
 // Pyroclast's ordinary meteors: the supplied strike, trimmed to start on its impact transient.
 pyroclastMeteor:['pyroclast_meteor_strike.wav'],
 // Luxmancer's Light Volley release: a user-supplied 4 s solar burst, trimmed to its 3.25 s of cast and fan roar.
 luxVolley:['luxmancer_volley_02.wav'],
 // Luxmancer Solar Cannon charge: a user-supplied 8 s swell, trimmed to its 7.65 s of audible rise and fall.
 luxCannonCharge:['solar_cannon_charge.wav'],
 // Luxmancer Solar Cannon detonation: the user-supplied 8 s divine blast, trimmed to its 6.8 s of impact and tail.
 luxCannonImpact:['luxmancer_solar_cannon_impact.wav'],
 // Luxmancer Light Volley comet detonation: the user-supplied 3 s spell strike, trimmed to its 1.8 s hit and fizzle.
 luxVolleyImpact:['luxmancer_volley_impact.wav'],
 gunShot:['gunfire_single_01.wav','gunfire_single_02.wav','gunfire_single_03_recorded.ogg'],
 shotgun:['gunfire_shotgun_01.wav'],
 electricZap:['electric_shock_01.ogg','electric_shock_02.ogg','electric_shock_03.ogg'],
 // Volt Rush rapid-fire lightning bolt: two supplied clips played in turn, one per shot (speedster.js picks the variant).
 voltBolt:['volt_bolt_01.wav','volt_bolt_02.wav']
};
// Keep chosen recordings first. Generated takes are alternatives on failure,
// never random variants competing with supplied audio.
const generated={
 luxLance:'luxmancer_sunlance_fire.wav',
 luxLanceImpact:'luxmancer_sunlance_impact.wav',energyHitConfirmation:'luxmancer_sunlance_impact.wav'
};
const engineFallback={volcanoQuake:'spaceEngineLarge',pyroTornadoCharge:'pyroVortex',helicopterRotor:'spaceEngineLarge',dreadnoughtEngine:'spaceEngineLarge',droneEngine:'thrusterFire'};
Object.assign(DEFAULTS,{
 uiFocus:{volume:.12,range:0,gap:.105,spread:0},uiConfirm:{volume:.27,range:0,gap:.075,spread:0},
 uiBack:{volume:.23,range:0,gap:.09,spread:0},
 missionVictory:{volume:.48,range:0,gap:.8,spread:0},missionDefeat:{volume:.44,range:0,gap:.8,spread:0},
 footstep:{volume:.24,range:48,gap:.135,spread:.045},jumpTakeoff:{volume:.32,range:65,gap:.14,spread:.035},
 playerLand:{volume:.38,range:72,gap:.15,spread:.05},
 tankCannon:{volume:.7,range:420,gap:.2,spread:.04},eyeLaser:{volume:.45,range:420,gap:.09,spread:.05},droneGun:{volume:.5,range:260,gap:1.1,spread:0},heavyCannon:{volume:.85,range:520,gap:.2,spread:.05},photonTorpedo:{volume:.5,range:320,gap:.08,spread:.08},
 missileLaunch:{volume:.5,range:320,gap:.07,spread:.08},gatlingShot:{volume:.3,range:260,gap:.05,spread:.1},bastionShot:{volume:.5,range:300,gap:.05,spread:.04},gatlingBurst:{volume:.5,range:300,gap:.4,spread:.04},
 beamCannon:{volume:.6,range:480,gap:.2,spread:.05},helicopterRotor:{volume:.35,range:320,gap:0,spread:0},helicopterGun:{volume:.5,range:300,gap:.5,spread:.03},
 walkerBeam:{volume:.8,range:560,gap:1,spread:0},walkerBeamCharge:{volume:.8,range:560,gap:1,spread:0},
 infantryGun:{volume:.3,range:200,gap:.3,spread:.08},
 shurikenCharge:{volume:.4,range:400,gap:0,spread:0},
 shurikenWind:{volume:1,range:260,gap:.5,spread:.03},
 shurikenThrow:{volume:.8,range:320,gap:.2,spread:.03},
 shurikenReturn:{volume:.75,range:320,gap:.2,spread:.02},
 kunaiThrow:{volume:.6,range:220,gap:.06,spread:.06},
 missileAlarm:{volume:.7,range:9999,gap:0,spread:0},
 dreadnoughtEngine:{volume:.12,range:700,gap:0,spread:0},luxLance:{volume:.8,range:520,gap:.1,spread:.03},energyHitConfirmation:{volume:.85,range:520,gap:.08,spread:0},luxBlink:{volume:.8,range:360,gap:.15,spread:0},voltShock:{volume:.8,range:360,gap:.2,spread:.03},healthPickup:{volume:.8,range:200,gap:.1,spread:0},
 voltArc:{volume:.3,range:200,gap:0,spread:0},
 voltBeam:{volume:.55,range:300,gap:0,spread:0},
 voltDashLoop:{volume:.5,range:300,gap:0,spread:0},voltDash:{volume:.7,range:300,gap:.35,spread:.04},
 sniperCannon:{volume:.9,range:560,gap:.3,spread:.03},
 kageDash:{volume:.7,range:260,gap:.25,spread:.05},kageSlash:{volume:.7,range:260,gap:.2,spread:.05},roninSlash:{volume:.7,range:260,gap:.2,spread:.06},
 gunShot:{volume:.35,range:220,gap:.05,spread:.1},shotgun:{volume:.5,range:240,gap:.2,spread:.06},electricZap:{volume:.4,range:200,gap:.08,spread:.1},voltBolt:{volume:.55,range:260,gap:.03,spread:.12},
 pyroclastFireball:{volume:.6,range:320,gap:.12,spread:.1},
 // The whole 15 s funnel roar carries across the arena and is not culled mid-play.
 pyroclastTornado:{volume:.7,range:480,gap:.5,spread:.02},volcanoQuake:{volume:.9,range:520,gap:0,spread:0},pyroTornadoCharge:{volume:.85,range:480,gap:0,spread:0},titanStep:{volume:.7,range:200,gap:.18,spread:.04},roninStep:{volume:.6,range:150,gap:.2,spread:.05},heroHurt:{volume:.7,range:0,gap:.12,spread:.03},
 // Only the finale is this loud: it is the close of the shower and must survive the voice cap.
 pyroclastMeteorFinale:{volume:.7,range:520,gap:1,spread:.03},
 // Small rocks land about five times a second, so the strike stays short and modest.
 pyroclastMeteor:{volume:.825,range:380,gap:.15,spread:.03},
 luxVolley:{volume:.75,range:300,gap:.25,spread:.05},
 luxCannonCharge:{volume:.7,range:320,gap:0,spread:0},
 luxCannonImpact:{volume:.9,range:400,gap:.2,spread:.04},
 luxVolleyImpact:{volume:.8,range:300,gap:.06,spread:.05},
 electricHit:{volume:.5,range:9999,gap:.07,spread:0},
 luxLanceImpact:{volume:.88,range:440,gap:.08,spread:.025},
 droneEngine:{volume:.22,range:140,gap:0,spread:0},luxLockPing:{volume:.7,range:300,gap:.12,spread:.03},luxSunburst:{volume:.7,range:260,gap:.06,spread:.04},voltBombThrow:{volume:.85,range:300,gap:.3,spread:.03},voltBombBlast:{volume:.95,range:420,gap:.3,spread:.03},voltStrikeBolt:{volume:.95,range:420,gap:.5,spread:.03},voltStrikeBuild:{volume:.85,range:320,gap:.5,spread:.03},voltOrb:{volume:.7,range:280,gap:.5,spread:.04}
});
Object.assign(DEFAULTS,arcadeSounds);
export const SFX_DEFAULTS=DEFAULTS;
const known=name=>Object.hasOwn(DEFAULTS,name);
export class Sfx {
 constructor({base='./sfx/',maxVoices=28}={}){
  this.base=base;this.maxVoices=maxVoices;this.enabled=true;this.muted=false;this.worldMuted=false;this.master=.9;this.ctx=null;this.out=null;this.buffers=new Map();this.pending=new Map();
  this.noiseSeed=0x48c210;this.epoch=0;this.voices=new Set();this.last=new Map();this.loops=new Map();this.listener=null;this.camPos={x:0,y:0,z:0};this.camRight={x:1,y:0,z:0};
 }
 // Call from a user gesture (pointer/key). Safe to call repeatedly.
 unlock(){
  try{
   if(!this.ctx){const A=globalThis.AudioContext||globalThis.webkitAudioContext;if(!A)return;this.ctx=new A();this.out=this.ctx.createGain();this.out.gain.value=this.master*audioOptions.sfx;audioOptions.onChange(k=>{if(k==='sfx'&&this.out)this.out.gain.value=this.master*audioOptions.sfx;});this.out.connect(this.ctx.destination);}
   if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});
  }catch{}
 }
 get ready(){return !!this.ctx&&this.ctx.state==='running';}
 // `camera` is a THREE camera (or anything with position and quaternion); read every frame via update().
 setListener(camera){this.listener=camera;}
 update(){
  const c=this.listener;if(!c?.position)return;this.camPos=c.position;
  if(c.matrixWorld?.elements){const e=c.matrixWorld.elements;this.camRight={x:e[0],y:e[1],z:e[2]};}
  for(const [key,l] of this.loops)this.stepLoop(key,l);
  const t=this.ctx?.currentTime??0;
  for(const v of this.voices){const k=v.track;if(!k)continue;const sp=this.spatial(k.at,k.range);v.g.gain.setTargetAtTime(k.base*sp.gain,t,.1);if(v.pan)v.pan.pan.setTargetAtTime(sp.pan,t,.1);}
 }
 file(name,variant){
  if(arcadeSounds[name])return this.base+'arcade/'+arcadeSounds[name].clip+'.mp3';
  const f=SFX_FILES[name];if(f)return './audio/sfx/'+f[variant%f.length];return this.base+name+'_'+String(variant).padStart(3,'0')+'.mp3';}
 clip(name,variant){
  const primary=this.load(this.file(name,variant));
  const fallback=attackFallbacks[name],engine=engineFallback[name];
  if(!fallback&&!engine)return primary;
  return primary.then(async buf=>{
   if(!buf&&generated[name])buf=await this.load('./audio/sfx/'+generated[name]);
   if(buf)return buf;
   return this.load(engine?this.file(engine,0):this.base+'arcade/'+fallback+'.mp3');
  });
 }
 load(url){
  if(this.buffers.has(url))return Promise.resolve(this.buffers.get(url));
  if(this.pending.has(url))return this.pending.get(url);
  const p=fetch(url).then(r=>r.ok?r.arrayBuffer():Promise.reject(new Error('missing'))).then(b=>this.ctx.decodeAudioData(b)).then(buf=>{this.buffers.set(url,buf);this.pending.delete(url);return buf;}).catch(()=>{this.pending.delete(url);this.buffers.set(url,null);return null;});
  this.pending.set(url,p);return p;
 }
 // Distance gain (0..1) and stereo pan (-1..1) for a world point; no point means a flat, centred sound.
 spatial(at,range){
  if(!at||!range)return {gain:1,pan:0};
  const dx=at.x-this.camPos.x,dy=at.y-this.camPos.y,dz=at.z-this.camPos.z,d=Math.hypot(dx,dy,dz);
  const k=Math.max(0,1-d/range),gain=k*k;
  const pan=d>1?Math.max(-1,Math.min(1,(dx*this.camRight.x+dy*this.camRight.y+dz*this.camRight.z)/d))*.8:0;
  return {gain,pan};
 }
 // Pitch and variant choices must not advance gameplay's random sequence.
 jitter(){
  this.noiseSeed=(Math.imul(1664525,this.noiseSeed)+1013904223)>>>0;
  return this.noiseSeed/4294967296;
 }
 // Plays one clip. opts: at (a Vector3-like), volume (multiplier), rate (playback rate multiplier), variant (fixed index).
 play(name,opts={}){
  if(!this.enabled||this.muted||(this.worldMuted&&!opts.ui)||!this.ready||!known(name))return null;
  const D=DEFAULTS[name]||{},now=this.ctx.currentTime;
  if(D.gap&&now-(this.last.get(name)??-1e9)<D.gap)return null;
  const sp=this.spatial(opts.at,opts.range??D.range);if(sp.gain<.01)return null;
  if(this.voices.size>=this.maxVoices&&!opts.priority)return null;
  this.last.set(name,now);
  const n=SFX_FILES[name]?.length??SFX_BANK[name]??1,v=opts.variant??Math.floor(this.jitter()*n),epoch=this.epoch;
  const gain=(opts.volume??1)*(D.volume??.3)*sp.gain,rate=(opts.rate??1)*(1+((this.jitter()-.5)*2)*(D.spread||0));
  this.clip(name,v).then(buf=>{
   if(!buf||epoch!==this.epoch||this.muted||!this.enabled||!this.ready)return;
   // Several decodes can finish together. Enforce the limit at playback
   // too, letting a priority warning replace one ordinary one-shot.
   if(!this.room(opts.priority))return;
   const voice=this.start(buf,gain,rate,sp.pan,false);voice.priority=!!opts.priority;
   // opts.trimEnd: cut the clip this many seconds before it would end (a short fade avoids a click).
   if(opts.trimEnd>0){const t=this.ctx.currentTime,stopAt=t+Math.max(.05,buf.duration/rate-opts.trimEnd);try{voice.g.gain.setValueAtTime(gain,Math.max(t,stopAt-.08));voice.g.gain.linearRampToValueAtTime(0,stopAt);voice.src.stop(stopAt);}catch{}}
   // Long clips (a 7 s beam cannon, a rumble) keep following the distance to their source while they play, not just the distance at the start.
   if(opts.at&&buf.duration>1)voice.track={at:opts.at,range:opts.range??D.range,base:(opts.volume??1)*(D.volume??.3)};});
  return true;
 }
 room(priority=false){
  if(this.voices.size<this.maxVoices)return true;
  if(priority)for(const voice of this.voices){
   if(voice.src.loop||voice.priority)continue;
   this.voices.delete(voice);voice.src.stop();return true;
  }
  return false;
 }
 start(buf,gain,rate,pan,loop){
  const c=this.ctx,src=c.createBufferSource(),g=c.createGain();src.buffer=buf;src.playbackRate.value=rate;src.loop=loop;g.gain.value=gain;
  let tail=g;if(c.createStereoPanner){const p=c.createStereoPanner();p.pan.value=pan;g.connect(p);tail=p;}
  src.connect(g);tail.connect(this.out);const voice={src,g,pan:tail===g?null:tail};this.voices.add(voice);
  src.onended=()=>{this.voices.delete(voice);try{src.disconnect();g.disconnect();voice.pan?.disconnect();}catch{}};src.start();return voice;
 }
 // A looping sound tied to a key (for example an engine). Call every frame while it should sound: loop(key,name,{at,volume}).
 // It fades out by itself shortly after the calls stop (or call stopLoop).
 loop(key,name,opts={}){
  if(!this.enabled||this.muted||this.worldMuted||!this.ready||!known(name))return;
  let l=this.loops.get(key);
  if(!l){l={name,voice:null,loading:false,last:0,opts};this.loops.set(key,l);}
  l.opts=opts;l.last=this.ctx.currentTime;
  if(!l.voice&&!l.loading&&!l.missing&&(opts.priority||this.voices.size<this.maxVoices)){
   l.loading=true;
   this.clip(name,opts.variant??0).then(buf=>{
    l.loading=false;l.missing=!buf;
    if(!buf||!this.enabled||this.muted||this.loops.get(key)!==l||this.ctx.currentTime-l.last>.25||!this.room(l.opts.priority))return;
    l.voice=this.start(buf,0,opts.rate??1,0,true);l.voice.priority=!!l.opts.priority;this.stepLoop(key,l);
   });
  }
 }
 stepLoop(key,l){
  const now=this.ctx?.currentTime??0;
  if(!l.voice){if(now-l.last>.6&&!l.loading)this.loops.delete(key);return;}
  const alive=now-l.last<.25&&this.enabled&&!this.muted,D=DEFAULTS[l.name]||{},sp=this.spatial(l.opts.at,l.opts.range??D.range);
  const target=alive?(l.opts.volume??1)*(D.volume??.3)*sp.gain*this.duckLevel():0;
  l.voice.g.gain.setTargetAtTime(target,now,.12);if(l.voice.pan)l.voice.pan.pan.setTargetAtTime(sp.pan,now,.12);
  if(l.opts.rate)l.voice.src.playbackRate.setTargetAtTime(l.opts.rate,now,.2);
  if(!alive&&now-l.last>1){try{l.voice.src.stop();}catch{}this.loops.delete(key);}
 }
 // Synthesized one-shot (no file): a short enveloped oscillator, never spatial. Used for hit-confirm ticks and low thumps.
 tone({freq=1000,to=freq,dur=.05,type='sine',gain=.2,attack=.003,tail=0}={}){
  if(!this.enabled||this.muted||this.worldMuted||!this.ready)return null;
  const c=this.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,to),t+dur+tail);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+attack);g.gain.setValueAtTime(gain,t+dur);g.gain.exponentialRampToValueAtTime(.0001,t+dur+tail+.02);
  o.connect(g);g.connect(this.out);o.start(t);o.stop(t+dur+tail+.05);o.onended=()=>{try{o.disconnect();g.disconnect();}catch{}};return true;
 }
 // Synthesized rocket lift-off (no clip needed): a rising ignition crackle, a roar that peaks as the rocket clears the pad, then a fading rumble.
 // Returns {stop()}; stopAll() (title/mute) stops it too.
 rocketLaunch({duration=12.6,ignition=4.2,volume=1}={}){
  if(!this.enabled||this.muted||this.worldMuted||!this.ready)return null;
  const c=this.ctx,t=c.currentTime,len=c.sampleRate*2,buf=c.createBuffer(1,len,c.sampleRate),d=buf.getChannelData(0);
  let last=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.04*w)/1.04;d[i]=w*.5+last*9;}   // white hiss plus a brown-noise body
  const src=c.createBufferSource();src.buffer=buf;src.loop=true;
  const lp=c.createBiquadFilter();lp.type='lowpass';lp.Q.value=.7;
  lp.frequency.setValueAtTime(160,t);lp.frequency.exponentialRampToValueAtTime(700,t+ignition);lp.frequency.exponentialRampToValueAtTime(2600,t+ignition+1.6);lp.frequency.exponentialRampToValueAtTime(450,t+duration);
  const g=c.createGain(),peak=.9*volume;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.22*peak,t+ignition);g.gain.linearRampToValueAtTime(peak,t+ignition+.5);g.gain.setValueAtTime(peak,t+ignition+2.5);g.gain.exponentialRampToValueAtTime(.001,t+duration);
  const sub=c.createOscillator();sub.type='sawtooth';sub.frequency.setValueAtTime(34,t);sub.frequency.linearRampToValueAtTime(62,t+ignition+1);sub.frequency.linearRampToValueAtTime(40,t+duration);
  const sl=c.createBiquadFilter();sl.type='lowpass';sl.frequency.value=140;const sg=c.createGain();sg.gain.setValueAtTime(0,t);sg.gain.linearRampToValueAtTime(.35*volume,t+ignition+.5);sg.gain.exponentialRampToValueAtTime(.001,t+duration);
  src.connect(lp);lp.connect(g);g.connect(this.out);sub.connect(sl);sl.connect(sg);sg.connect(this.out);
  src.start(t);sub.start(t);src.stop(t+duration+.1);sub.stop(t+duration+.1);
  const voice={src:{stop:()=>{try{g.gain.cancelScheduledValues(c.currentTime);g.gain.setTargetAtTime(0,c.currentTime,.05);sg.gain.cancelScheduledValues(c.currentTime);sg.gain.setTargetAtTime(0,c.currentTime,.05);src.stop(c.currentTime+.3);sub.stop(c.currentTime+.3);}catch{}}},g,pan:null};
  this.voices.add(voice);src.onended=()=>this.voices.delete(voice);
  setTimeout(()=>{this.play('lowFrequency_explosion',{volume:1.1,rate:.6});},ignition*1000);   // the recorded boom, when the pack is installed
  return{stop:()=>voice.src.stop()};
 }
 // Lower every continuous loop for a moment so a big hit cuts through (db is negative; hold and release in seconds).
 duck(db=-7,hold=.15,release=.3){if(!this.ctx)return;this.duckUntil=this.ctx.currentTime+hold;this.duckRelease=release;this.duckGain=Math.min(this.duckGain??1,10**(db/20));}
 duckLevel(){
  if(!this.ctx)return 1;const now=this.ctx.currentTime;if(this.duckGain===undefined||this.duckGain>=1)return 1;
  if(now<this.duckUntil)return this.duckGain;
  const k=(now-this.duckUntil)/(this.duckRelease||.3);if(k>=1){this.duckGain=1;return 1;}
  return this.duckGain+(1-this.duckGain)*k;
 }
 stopLoop(key){const l=this.loops.get(key);if(l)l.last=-9;}
 // Keep title navigation audible while suppressing the world simulation until a
 // mission starts. This is separate from the player's own sound preference (`enabled`).
 setWorldMuted(value){
  this.worldMuted=!!value;legacySound.mute(value);
  if(value)this.stopAll();
 }
 setMuted(value=true){const muted=!!value;if(muted===this.muted)return;this.muted=muted;if(muted)this.stopAll();}
 stopAll(){this.epoch++;for(const [key,l] of this.loops){this.stopLoop(key);l.voice=null;}for(const v of [...this.voices])try{v.src.stop();}catch{}}
}
export const sfx=new Sfx();
// First user gesture unlocks audio (browsers block it before that).
if(typeof window!=='undefined'){const go=()=>sfx.unlock();for(const e of ['pointerdown','keydown','touchstart'])window.addEventListener(e,go,{passive:true});}
