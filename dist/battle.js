import {controls as abilityControls} from './controls.js?v=flare-1';
import {legacySound} from './audio-options.js?v=flare-1';
import {crushWalkerContacts} from './walker-fall.js?v=merge-4';
import {alertEnemiesToAttacker,inFrontOfEnemy} from './enemy-alert.js?v=421';
// Per-frame scratch objects: reused instead of allocating in the hot combat loop.
const projEnd=new THREE.Vector3(),projRedirect=new THREE.Vector3(),traceTargetScratch=[],NO_TARGETS=[];
const tankFrom=new THREE.Vector3(),heliFrom=new THREE.Vector3(),heliRoute=new THREE.Vector3(),shapeOffset=new THREE.Vector3();
const TANK_SHAPE_HALF={x:1.75,y:1.05,z:2.3},HELI_BODY_HALF={x:1.1,y:1.05,z:2.25},HELI_TAIL_HALF={x:.40,y:.5,z:1.8};
import {BattleParticles} from './particle-batch.js';
const damagedUnitScratch=[];
import {Luxmancer,LuxPlayer} from './luxmancer.js?v=merge-4';
import {VampireFlyer,VampirePlayer,predatorColor} from './vampire-flyer.js?v=merge-4';
import {Ferro} from './ferro.js?v=merge-4';
let vampire=null,ferro=null;
import {RiftPlayer} from './rift-player.js?v=merge-4';
import {VioletPlayer} from './violet-player.js?v=r378x';
import {MissionStats,MissionReport} from './mission-report.js?v=merge-4';
import {DefenseTitle} from './defense-title.js?v=flare-1';
import {kageDashCanFinish} from './kage-attacks.js?v=merge-4';
import {NINJA} from './ninja-motion.js?v=merge-4';
import {AssetCityLighting} from './asset-city-lighting.js?v=merge-4';
import {ASSET_CITY} from './asset-city-config.js?v=311';
import {AssetCity} from './asset-city.js?v=merge-4';
import {modelOptions} from './model-options.js?v=r378x';
import {ModelStrip} from './model-strip.js?v=r378x';
import {HeroGuide} from './hero-guide.js?v=merge-4';
import {PauseMenu} from './pause-menu.js?v=merge-4';
import {RUNNER_BEAM} from './runner-beam.js?v=r378x';
import {WELDING_BEAM,weldStun} from './runner-welder.js?v=em-1';
import {VOLT_STORM} from './runner-storm.js?v=merge-4';
import {massContacts,CRITICAL_MASS} from './critical-mass.js?v=mass-charge-369';
import {WALKER_WEAPON_HEALTH_SCALE} from './walker-weapons.js?v=r378x';
import {EmbercatHero,EMBERCAT} from './embercat-hero.js?v=merge-4';
import {AxolotlHero,AXO} from './axolotl-hero.js?v=uploaded-309';
import {MIREGUARD} from './mireguard-config.js?v=mireguard-direct-275';
import {viewportPixelRatio,applyRenderScale} from './render-budget.js?v=r378x';
import {PRESETS,onApply,initQuality} from './quality-presets.js?v=r378x';
import {perfTradeoffs,lodFocus,lodTick,trimShadows} from './perf-tradeoffs.js?v=r378x';
import {graphicsUpgrades,shadowSettings,buildEnvironment,ENV_REFLECTIONS} from './graphics-upgrades.js?v=r378x';
import {SpatialChunkBatch} from './spatial-chunk-batch.js?v=merge-4';
import {ShadowFocus} from './shadow-focus.js?v=475';
import {EffectLightPool} from './effect-light-pool.js?v=r378x';
import {skipHiddenRootMatrices} from './scene-matrix-update.js?v=merge-4';
import {ARCOLOGY} from './liberation-arcology.js?v=488';
import {districtHeroUnits} from './district-hero-units.js?v=r378x';
import {EvacuationBastionCinematic} from './evacuation-bastion-cinematic.js?v=merge-4';
import {EvacuationBastionReinforcement,furthestWall} from './evacuation-bastion-reinforcement.js?v=wall-1';
import {BastionTesting} from './bastion-testing.js?v=merge-4';
import {evacuationCityBuildings,mission1CityBuildings,mission1LaneBuildings,EVAC_CITY_ROADS,MISSION1_CITY_ROADS,MISSION1_HERO_START,addEvacuationDistrictRoads,MISSION1_MAP,mission1MovementBounds,insideMission1Map,clipRoads} from './evac-city-map.js?v=tall-lane';
import {guardHeroInSmoke} from './kage-smoke.js?v=390';
import {EVACUATION_CONFIG,EVACUATION_ENTRANCES,EVACUATION_LANDING} from './evacuation-config.js?v=compact-evac-237';
import {PrismwingHero,PRISMWING} from './prismwing-hero.js?v=merge-4';
import {BuildingSmoke} from './building-smoke.js?v=building-smoke-155';
import {COMBAT_ARENA} from './combat-arena-config.js?v=argus-sustained-205';
import {EnemySeparation} from './enemy-separation.js?v=r378x';
import {HeroEnemyContact} from './hero-enemy-contact.js?v=solid-1';
import {CombatTesting} from './combat-testing.js?v=merge-4';
import {ActorSilhouettes} from './actor-silhouettes.js?v=r378x';
import {RAIDER_COMBAT} from './evac-raider.js?v=merge-4';
import {targetedCivilianGroups} from './civilian-targeting.js?v=415';
import {NinjaHero} from './ninja-hero.js?v=merge-4';
import {RobotDeathEffects} from './robot-death-effects.js?v=r378x';
import {shieldBeamIntersection,frontBarrierHit,absorbDirectionalBarrier} from './hero-defense.js?v=390';
import {EnemyDamageFlash} from './enemy-damage-flash.js?v=npc-1';
import {TitanBars} from './titan-bars.js?v=merge-4';
import {HeroMinimap} from './hero-minimap.js?v=r378x';
import {inputMode} from './input-mode.js?v=device-controls-59';
import {projectileSilhouette} from './projectile-silhouette.js?v=charged-shuriken-130';
import {EVAC_ROCKET} from './defense-rocket.js?v=427';
import {WaveDefense,DEFENSE_UPGRADES,RELAY,RELAY_INTRO,WAVE_DEFENSE_HERO_START,WAVE_DEFENSE_BOUNDS,WAVE_DEFENSE_HIGHWAYS,waveDefenseBuildings,waveDefenseRoads} from './wave-defense.js?v=merge-4';
import {MissionEnemyWaves} from './mission-enemy-waves.js?v=merge-4';
import {ESCORT_APPROACH,escortMovementBounds,addEscortApproach} from './evac-approach.js?v=393';
import {MochiHero,MOCHI} from './mochi-hero.js?v=merge-4';
import {VOLT_STUN,VIOLET_BEAM,VIOLET_ORB} from './hero-powers.js?v=428';
import {RobotStunEffect} from './hero-power-effects.js?v=mochi-56';
import * as THREE from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {OrbitControls} from './vendor/OrbitControls.js';
import {damageRoninBuildings} from './ronin-building-damage.js?v=r378x';
import {DestructionWorld} from './destruction.js?v=merge-4';
import {InfantryCrowd} from './infantry.js?v=clean-1';
import {HelicopterPilot,HELICOPTER_PILOT_ENABLED} from './helicopter-pilot.js?v=560';
import {traceImpact,UnitDamage} from './combat-collision.js?v=merge-4';
import {SiegeWalker} from './siege-walker.js?v=merge-4';
import {WalkerBeamImpact} from './walker-beam-impact.js?v=392';
import {EnergyBeamEffect} from './energy-beam.js?v=runner-6';
import {BeamCombat} from './beam-combat.js?v=merge-4';
import {VioletHero} from './violet-hero.js?v=merge-4';
import {Speedster} from './speedster.js?v=merge-4';
import {CityLife,citySky,lightCity} from './mission-life.js?v=nopa-1';
import {MapBackdrop} from './map-backdrop.js?v=b131';
import {CriticalHitFx} from './critical-hit-fx.js?v=r378x';
import {addCityBarrier} from './city-barrier.js?v=r378x';
import {Mission1Battle} from './mission1-battle.js?v=merge-4';
import {tipsHtml} from './mission-tips.js?v=tips-1';
import {MissionHeroHealth} from './mission-hero-health.js?v=merge-4';
import {Mission2Battle} from './mission2-battle.js?v=merge-4';
import {Mission3Battle} from './mission3-battle.js?v=merge-4';
import {Mission4Battle} from './mission4-battle.js?v=merge-4';
import {MissionDialogue} from './mission-dialogue.js?v=mission2-shield-dialogue-1';
import {showMissionTitleCard} from './mission-title-card.js?v=r378x';
import {Mission2Terrain,MISSION2_MAP,MISSION2_HERO_START,MISSION2_ALLY_Z,MISSION2_CITY_EDGE,mission2CityBuildings,mission2MovementBounds} from './mission2-map.js?v=gm-1';
import {RobotMissiles,WALKER_SALVO_SIZE,WALKER_MISSILE_BLAST_RADIUS,WALKER_MISSILE_UNIT_BLAST_RADIUS} from './robot-missiles.js?v=merge-4';
import {MissileExplosions} from './missile-explosions.js?v=r378x';
import {PortalHero} from './portal-hero.js?v=merge-4';
import {SolaraHero} from './solara-hero.js?v=merge-4';
import {HeroRoster,HEROES as ROSTER_HEROES} from './hero-roster.js?v=merge-3';
import {getDifficulty} from './mission-difficulty.js?v=bast-1';
import {telemetry} from './telemetry.js?v=r378x';
import {EvacuationBriefing,evacuationTeam,MISSIONS as BRIEFING_MISSIONS} from './evacuation-briefing.js?v=merge-4';
import {segmentBoxFraction} from './combat-collision.js?v=merge-4';
import {WalkerSniper,WALKER_SNIPER} from './walker-sniper.js?v=merge-4';
import {RobotEyeBeams} from './robot-eye-beams.js?v=charged-shuriken-130';
import {RobotArsenal} from './robot-arsenal.js?v=relay-targeting-385';
import {setTerrainMoundsEnabled,terrainHeight,traceTerrain} from './runner-motion.js?v=merge-4';
import {HeroRagdoll} from './hero-ragdoll.js?v=r378x';
import {sfx} from './sfx.js?v=merge-4';
import {installMenuFeedback,MovementFeedback} from './feedback-sounds.js?v=feedback1';
installMenuFeedback(document,sfx);
const movementFeedback=new MovementFeedback(sfx);
import {juice,JUICE} from './juice.js?v=merge-4';
import {hitReact} from './hit-react.js?v=feedback-1';
import {ArmorWear} from './armor-wear.js?v=feedback-2';
import {CombatAlerts} from './combat-alerts.js?v=feedback-2';
import {CombatImpact,component,broken} from './combat-impact.js?v=merge-4';
import {scorch} from './scorch-marks.js?v=r378x';
import {PracticeArena} from './practice-arena.js?v=2';
import {menuMusic} from './menu-music.js?v=flare-1';
import {MissionMusic} from './mission-music.js?v=flare-1';
import {embeddedMission,signalMissionReady,stopParentMenuMusic,setHeroReceiver,returnToMissionSelect} from './mission-handoff.js?v=music-stop-1';
import {ActionBar} from './action-bar.js?v=merge-3';
const testingMode=(new URLSearchParams(location.search).get('scene')||'mission-1')==='testing';legacySound.set(!testingMode); // the training arena plays only the recorded effects, not the old synthesized cues
const practiceMode=testingMode&&new URLSearchParams(location.search).has('practice');let testingArena=null,assetCity=null,testingLoadout=null,testingLoadoutUI=null,testingLoadoutScreen=null,practiceArena=null;
function activeRaiders(){return testingArena||evacuation?.raider||missionRaiders;}
const evacuationMode=false;let evacuation=null,evacuationHelicopterStrike=null,evacuationReinforcement=null,evacuationCinematic=null;
const convoyMode=false;let convoy=null,convoyHUD=null,argus=null,convoyResults=null,resultsPause=false;
const convoyConfig=null;
// City Liberation Loadout: the City Liberation city, enemies and bosses with a pre-deployment build instead of the
// roguelike run progression. liberationMode covers both; loadoutMode switches the progression.
const loadoutMode=false;
const liberationMode=false;
const mission4Mode=new URLSearchParams(location.search).get('scene')==='mission-4';   // Mission 4 reuses the wave-defense map and rocket
const port=mission4Mode?await import('./mission4-port.js?v=1'):null;
const defenseMode=mission4Mode||(new URLSearchParams(location.search).get('scene')||'mission-1')==='wave-defense';
// Mission 2 (the Dreadnought fleet at the city's northern edge) runs on Mission 1's army-battle setup with its own map.
const mission2Mode=new URLSearchParams(location.search).get('scene')==='mission-2';
const mission3Mode=new URLSearchParams(location.search).get('scene')==='mission-3';
const mission1Mode=liberationMode||defenseMode||mission2Mode||mission3Mode||(new URLSearchParams(location.search).get('scene')||'mission-1')==='mission-1';
document.querySelector('.viewer')?.classList.toggle('is-mission',mission1Mode||mission4Mode);document.querySelector('.viewer')?.classList.toggle('is-mission4',mission4Mode);
// Mission 1 (the EDF-style city battle): the scene=mission-1 option only, not City Liberation or Wave Defense.
const armyMission=mission2Mode||mission3Mode||(new URLSearchParams(location.search).get('scene')||'mission-1')==='mission-1';
const {LoadoutStore,debugUnlocked,debugNoCooldown}=loadoutMode||armyMission||mission4Mode?await import('./loadout-store.js?v=flare-1'):{};
const loadoutStore=loadoutMode?new LoadoutStore():null;
// Missions: after the hero is chosen, the hero's loadout (saved progress, mission points) is picked and applied in the
// field through the same wrapper Combat Testing uses.
const [missionLoadoutKit,missionLoadoutUiKit,missionCatalog]=armyMission||mission4Mode?await Promise.all([import('./testing-loadout.js?v=merge-4'),import('./loadout-ui.js?v=merge-4'),import('./loadout-catalog.js?v=flare-1')]):[];
// The two towers on the sightline between the player's start (0, 96) and the Walker (0, 0) that are farthest from the player.
// B02 and B03 stand directly behind the Walker's street: with them gone a 60 m wide lane runs from the Walker north to the map edge, where the second force arrives.
const MISSION1_CLEARED_TOWERS=['EVAC-ROUTE-TOWER-1','EVAC-ROUTE-TOWER-2','B02','B03'];
const districtMode=evacuationMode||mission1Mode;
// The opening score starts with the page and runs through the title, mission select, hero select and loadout.
if(!embeddedMission()&&(districtMode||practiceMode))menuMusic.start();
setTerrainMoundsEnabled(!defenseMode&&!mission2Mode);
const districtHeroStart=defenseMode?WAVE_DEFENSE_HERO_START:mission2Mode?MISSION2_HERO_START:MISSION1_HERO_START;
const districtBounds=defenseMode?WAVE_DEFENSE_BOUNDS:mission2Mode?MISSION2_MAP:armyMission?MISSION1_MAP:ESCORT_APPROACH;
function districtMovementBounds(inset=4){
 if(mission2Mode)return mission2MovementBounds(inset);
 if(armyMission)return mission1MovementBounds(inset);
 if(!defenseMode)return escortMovementBounds(inset);
 const {minX,maxX,minZ,maxZ}=districtBounds;
 return {minX:minX+inset,maxX:maxX-inset,minZ:minZ+inset,maxZ:maxZ-inset};
}
const districtRoads=defenseMode?waveDefenseRoads(MISSION1_CITY_ROADS):mission1Mode?(armyMission?clipRoads(MISSION1_CITY_ROADS,mission2Mode?{...MISSION2_MAP,minZ:MISSION2_CITY_EDGE}:undefined):MISSION1_CITY_ROADS):EVAC_CITY_ROADS;
const cyberpunkCity=districtMode;
const missionHeroTargets=new Map();
let missionRaiders=null,mission3ClearedBuildings=[];
function civilianScene(){return convoy||evacuation;}
const $=id=>document.getElementById(id),viewport=$('viewport');
const minimap=new HeroMinimap($('hero-minimap'),{getSnapshot:minimapSnapshot,getStructureAlive:id=>physics?.buildings.get(id)?.chunks.some(c=>c.state==='intact'&&c.hp>0)??true});
let renderer;
// Cyberpunk-city scenes draw the world into NeonBloom's float target, never into the canvas, so a multisampled
// canvas would only cost memory and a resolve. Other scenes, or devices without float targets, keep MSAA.
const bloomTargets=cyberpunkCity&&(()=>{try{const gl=document.createElement('canvas').getContext('webgl2'),ok=!!gl?.getExtension('EXT_color_buffer_float');gl?.getExtension('WEBGL_lose_context')?.loseContext();return ok;}catch{return false;}})();
try{renderer=new THREE.WebGLRenderer({stencil:true,antialias:!bloomTargets,powerPreference:'high-performance'});}catch(e){$('loading').innerHTML='<b>WebGL is unavailable.</b><span>Open this scene in a current Safari or Chrome browser.</span>';throw e;}
// Render-resolution cap: the largest single GPU saving on dense screens. ?pixelratio=1.35 restores the old sharper cap.
const PIXEL_RATIO_CAP=Math.min(2,Math.max(.75,+new URLSearchParams(location.search).get('pixelratio')||1.15));let renderPixelRatio=Math.min(devicePixelRatio,PIXEL_RATIO_CAP);renderer.setPixelRatio(renderPixelRatio);renderer.setClearColor('#a5b2b0');renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;viewport.prepend(renderer.domElement);renderer.domElement.tabIndex=0;renderer.domElement.setAttribute('aria-label','City battle observer. Drag to orbit, pinch or scroll to zoom, two fingers or right drag to pan.');
const scene=skipHiddenRootMatrices(new THREE.Scene());scene.background=new THREE.Color('#a5b2b0');scene.fog=new THREE.Fog('#a5b2b0',testingMode?200:districtMode?160:100,testingMode?450:districtMode?520:240);const camera=new THREE.PerspectiveCamera(47,1,.2,testingMode||districtMode?700:450);sfx.setListener(camera);camera.position.set(77,68,85);
const combatAlerts=new CombatAlerts(viewport),combatImpact=new CombatImpact(emitParticle);
const armorWear=new ArmorWear((at,stage)=>{
 if(camera.position.distanceToSquared(at)<135*135){emitParticle('spark',at,stage-1,.36+stage*.12);emitParticle('smoke',at,1,.5+stage*.1);}
});
scorch.attach(scene);const robotDeathEffects=new RobotDeathEffects(scene);const heroEnemyContact=new HeroEnemyContact();const enemyDamageFlash=new EnemyDamageFlash();const criticalFx=new CriticalHitFx(scene);const enemySeparation=new EnemySeparation({canMove:(e,a,b,r)=>{if(e.type==='mireguard')return e.isPathClear(a,b);const radius=Math.min(r,1.45*RAIDER_COMBAT.modelScale);return !traceImpact(new THREE.Vector3(a.x,a.y+radius+.15,a.z),new THREE.Vector3(b.x,b.y+radius+.15,b.z),{sections:physics.chunks,ground:false,radius});}});const missileExplosions=new MissileExplosions(scene,{cyberpunk:cyberpunkCity});const robotStunEffect=new RobotStunEffect(scene);
const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,6,0);controls.enableDamping=true;controls.dampingFactor=.09;controls.maxPolarAngle=Math.PI*.49;controls.minDistance=4;controls.maxDistance=testingMode?390:districtMode?430:190;controls.screenSpacePanning=true;controls.zoomSpeed=.8;controls.panSpeed=.9;
const skyLight=new THREE.HemisphereLight('#e4e9de','#6b736c',2.1);scene.add(skyLight);const sun=new THREE.DirectionalLight('#ffe2b8',2.8);sun.position.set(testingMode?-90:-45,testingMode?180:90,testingMode?70:35);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:testingMode?-135:districtMode?-95:-65,right:testingMode?135:districtMode?95:65,top:testingMode?135:districtMode?95:65,bottom:testingMode?-135:districtMode?-95:-65,near:1,far:testingMode?400:200});sun.shadow.normalBias=.08;sun.shadow.bias=-.0003;if(districtMode){const middle=(districtBounds.minZ+districtBounds.maxZ)/2;const centerX=(districtBounds.minX+districtBounds.maxX)/2;sun.position.set(centerX-90,180,middle+70);sun.target.position.set(centerX,0,middle);Object.assign(sun.shadow.camera,{left:-202,right:202,top:202,bottom:-202,far:500});scene.add(sun.target);}scene.add(sun);
const cityMission=mission4Mode?4:mission3Mode?3:mission2Mode?2:armyMission?1:0;
let cityLife=null;
const cityLighting=cyberpunkCity?new AssetCityLighting(scene,renderer,skyLight,sun,districtMode?{fogDensity:.0048,skyMaterial:port?port.portSky:armyMission?h=>citySky(cityMission,h):null}:undefined):null;
if(cityMission)lightCity(cityMission,scene,skyLight,sun);
// District scenes keep the sun's shadow box over the view and cull the city's shadow casters to it.
const shadowFocus=districtMode?new ShadowFocus(sun):null;if(shadowFocus)SpatialChunkBatch.shadowLight=sun;
// Quality presets: every applier is registered before initQuality() runs at the end of this module.
const qualityFogNear=scene.fog?.near??0;let qualityPreset=null,adaptivePixelCap=Infinity;
onApply(p=>{
 qualityPreset=p;adaptivePixelCap=Infinity;
 applyRenderScale(renderer,p,viewport.clientWidth,viewport.clientHeight);
 applyShadowSize();
 applyPerfView();
});
// Graphics upgrade "sharper shadows" (graphics-upgrades.js) raises the shadow-map size and tightens the shadow box.
function applyShadowSize(){
 if(!qualityPreset)return;const size=shadowSettings(qualityPreset).mapSize;
 const changed=sun.shadow.mapSize.x!==size;
 sun.shadow.mapSize.set(size,size);
 if(changed&&sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}
}
// Graphics upgrade "environment reflections": a prefiltered sky map for glossy and metal surfaces, built once on first use.
const hemisphereIntensity=skyLight.intensity;let environmentMap=null;
function applyReflections(){
 const on=graphicsUpgrades.reflections;
 if(on&&!environmentMap)environmentMap=buildEnvironment(renderer,cityLighting?{sky:cityLighting.sky}:{ground:'#6b736c',panels:[{color:'#ffe2b8',power:3,at:[-25,40,20],size:[22,12]}]});
 scene.environment=on?environmentMap:null;scene.environmentIntensity=ENV_REFLECTIONS.intensity;
 skyLight.intensity=hemisphereIntensity*(on?ENV_REFLECTIONS.hemisphereScale:1);
}
applyReflections();
graphicsUpgrades.onChange(id=>{if(id==='sharpShadows'){applyShadowSize();applyPerfView();}else if(id==='reflections')applyReflections();});
// Performance trade-off switches (perf-tradeoffs.js) that reshape the view: 1 caps the shadow distance, 8b shortens the draw distance.
const qualityFogDensity=scene.fog?.density;
function applyPerfView(){
 const p=qualityPreset;if(!p)return;
 const shadowDistance=shadowSettings(p).distance;if(shadowFocus)shadowFocus.distance=perfTradeoffs.shadows?Math.min(80,shadowDistance):shadowDistance;
 const far=perfTradeoffs.viewDistance?Math.min(350,p.cameraFar):p.cameraFar,fogFar=perfTradeoffs.viewDistance?Math.min(p.fogFar,330):p.fogFar;
 camera.far=far;camera.updateProjectionMatrix();
 // The sky dome is centred on the camera and drawn without depth, so shrinking it inside the far plane looks identical but stops the far plane clipping it away.
 if(cityLighting?.sky)cityLighting.sky.scale.setScalar(Math.min(580,far*.9));
 if(scene.fog){if(scene.fog.isFogExp2)scene.fog.density=perfTradeoffs.viewDistance?Math.max(qualityFogDensity,.0062):qualityFogDensity;else{scene.fog.far=fogFar;scene.fog.near=Math.min(qualityFogNear,fogFar*.5);}}
}
let perfShadowsWereOn=false,perfShadowClock=0;
// Per frame: where distant-unit LOD measures from, and (a few times a second) the shadow trim of switch 1.
function perfFrame(now){
 lodTick();const p=controlledHero()?.root?.position||controls.target;lodFocus.copy(p);
 if((perfTradeoffs.shadows||perfShadowsWereOn)&&now>=perfShadowClock){perfShadowClock=now+250;
  trimShadows(scene,lodFocus,(unitDamage?.units||[]).map(u=>u.entity?.root).filter(r=>r?.isObject3D));perfShadowsWereOn=perfTradeoffs.shadows;}
}
perfTradeoffs.onChange(id=>{if(id==='shadows'||id==='viewDistance')applyPerfView();if(id==='pixelRatio'){adaptivePixelCap=Infinity;resize();}});
let effectLights=null,arcology=null;
const simple=(color,options={})=>new THREE.MeshStandardMaterial({color,roughness:1,...options});const asphalt=simple('#49565a'),groundMat=simple('#7c887e'),pavement=simple('#a3aaa0'),roadPaint=simple('#c0bba2'),dark=simple('#394947'),orange=simple('#d4854e'),teal=simple('#619fa0');
if(cyberpunkCity){
 asphalt.color.set('#343951'); groundMat.color.set('#393d54');
 pavement.color.set('#5d6180'); roadPaint.color.set('#9192a5');
}
const dummy=new THREE.Object3D(),unitBox=new THREE.BoxGeometry(1,1,1),v3=new THREE.Vector3(),q=new THREE.Quaternion();
function mesh(g,m,x,y,z,sx=1,sy=1,sz=1){let o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o;}
function instanced(g,m,items){const o=new THREE.InstancedMesh(g,m,items.length);items.forEach((p,i)=>{dummy.position.set(...p.p);dummy.rotation.set(0,p.yaw||0,0);dummy.scale.set(...(p.s||[1,1,1]));dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix)});o.castShadow=true;o.receiveShadow=true;scene.add(o);return o;}
mesh(unitBox,groundMat,convoyMode?(convoyConfig.map.bounds.minX+convoyConfig.map.bounds.maxX)/2:districtMode?(districtBounds.minX+districtBounds.maxX)/2:0,-.5,districtMode?(districtBounds.minZ+districtBounds.maxZ)/2:0,testingMode?COMBAT_ARENA.size:convoyMode?convoyConfig.map.bounds.maxX-convoyConfig.map.bounds.minX:districtMode?districtBounds.maxX-districtBounds.minX:120,1,testingMode?COMBAT_ARENA.size:districtMode?districtBounds.maxZ-districtBounds.minZ:120).name='City ground';if(districtMode){
 const approach={x:EVACUATION_LANDING.x,bounds:districtBounds,surfaces:{road:asphalt,pavement,paint:roadPaint}};
 if(defenseMode){
  for(const highway of WAVE_DEFENSE_HIGHWAYS)addEscortApproach(scene,{...approach,...highway,roadY:.029});
 }else addEscortApproach(scene,approach);
 if(armyMission)addEscortApproach(scene,{...approach,fromZ:mission2Mode?MISSION2_CITY_EDGE:-54,toZ:(mission2Mode?MISSION2_MAP:MISSION1_MAP).minZ});
 // Scenery past the map edge (visual only, no shadows or physics) so the board reads as part of a larger world.
 if(armyMission)new MapBackdrop(scene,{kind:mission2Mode?'outskirts':'city',bounds:mission2Mode?MISSION2_MAP:MISSION1_MAP,roadX:mission2Mode?0:EVACUATION_LANDING.x,ground:groundMat,road:asphalt,pavement});
 // A short concrete barrier on the edges that touch the city, so the movement bounds are a visible wall.
 if(armyMission)addCityBarrier(scene,{bounds:mission2Mode?MISSION2_MAP:MISSION1_MAP,cityEdgeZ:mission2Mode?MISSION2_CITY_EDGE:null});
 if(mission4Mode)addCityBarrier(scene,{bounds:WAVE_DEFENSE_BOUNDS});   // the same concrete wall as Mission 1 round the whole Mission 4 map
 addEvacuationDistrictRoads(scene,asphalt,districtRoads.filter(road=>!road.highway));
}if(convoyMode){const b=convoyConfig.map.bounds;mesh(unitBox,asphalt,(b.minX+b.maxX)/2,.025,0,b.maxX-b.minX+24,.04,convoyConfig.map.roadHalfWidth*2);}
const roadLanes=testingMode?COMBAT_ARENA.roadLanes:[-24,0,24],roadLength=testingMode?COMBAT_ARENA.roadLength:110;const roads=[];for(const a of roadLanes){roads.push({p:[a,.015,0],s:[11,.035,roadLength]},{p:[0,.02,a],s:[roadLength,.035,11]});}instanced(unitBox,asphalt,roads);
const paint=[];for(const a of roadLanes)for(let t=testingMode?-111:-51;t<(testingMode?112:52);t+=5){if(roadLanes.some(c=>Math.abs(c-t)<7))continue;paint.push({p:[a,.055,t],s:[.13,.025,2.3]},{p:[t,.055,a],s:[2.3,.025,.13]});}for(const x of roadLanes)for(const z of roadLanes)for(let j=-3;j<=3;j++){paint.push({p:[x+j*.8,.06,z+7],s:[.35,.025,2.1]},{p:[x+j*.8,.06,z-7],s:[.35,.025,2.1]},{p:[x+7,.065,z+j*.8],s:[2.1,.025,.35]},{p:[x-7,.065,z+j*.8],s:[2.1,.025,.35]});}instanced(unitBox,roadPaint,paint);
let seed=57;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
let droneImpactShake=0;
// Assault Sentinel ground slam: camera kick that fades with distance.
const sentinelSlamShake=(p)=>{const near=1-Math.min(1,camera.position.distanceTo(p)/40);if(near>0)droneImpactShake=Math.max(droneImpactShake,.7*near);};
let loaded=false,paused=false,speed=1,simTime=0,frameClock=0,view='overview',slowSeconds=0;let kit={},layout,physics,soldierCrowd,soldierParts,soldierMotion,humanoidModel,pilot,unitDamage,robot,beamEffect,beamCombat,hero,runner,robotMissiles,arsenal,portalHero,walkerSniper,solara,eyeBeams,mochi,ninja,prism,axo,ember,lux;let projectileSequence=0;let playerMissiles=0,playerHits=0,playerBuildingHits=0,playerUnitHits=0;let lastPlayerDamage=null;const buildingRecords=new Map(),chunkBatches={},tanks=[],helicopters=[],troops=[],projectiles=[],particles=[],tracers=[];let shotsFired=0;const weaponImpacts={shell:0,rocket:0,pulse:0,beam:0,electric:0,plasma:0};
let rosterPause=false;
const soloRoster=testingMode||mission1Mode;
const roster=new HeroRoster({ferroAvailable:inputMode.desktop&&(testingMode||defenseMode||armyMission),luxAvailable:defenseMode||liberationMode||testingMode||armyMission,vampireAvailable:testingMode||defenseMode||armyMission,maxHeroes:soloRoster?1:3,...(soloRoster?{storage:null}:{}),onOpen:()=>{hero?.player?.exit();portalHero?.player?.exit();lux?.player.exit();vampire?.player.exit();ferro?.player.exit();ninja?.exit();runner?.exit();pilot?.exit();rosterPause=paused;paused=true;keys.clear();heightInput=0;},onClose:()=>{paused=rosterPause;$('pause').textContent=paused?'▶':'Ⅱ';$('pause').setAttribute('aria-label',paused?'Resume simulation':'Pause simulation');},onApply:()=>{telemetry.track('roster_set',{heroes:[...roster.active]});if(!loaded)return;if(roster.storage&&modelOptions.pendingReload().some(id=>roster.active.includes(id))){location.reload();return;}if(testingMode)$('test-hero').value=roster.active[0];configureHeroes();refreshModelStrips();$('reset').click();setView(roster.has('ember')?'ember':roster.has('axo')?'axo':roster.has('prism')?'prism':roster.has('mochi')?'mochi':roster.has('rift')?'portal':roster.has('solara')?'solara':roster.has('violet')?'hero':'overview');updateStats();}});roster.bind();
// Model strips: the hero dialog shows the looks of the heroes being picked and the enemies in this scene; the testing
// panel shows the chosen hero and enemy. Both refill themselves whenever the selection changes.
const sceneEnemyIds=()=>testingMode?[{ronin:'ronin',pyroclast:'pyroclast'}[$('test-enemy-preset')?.value]].filter(Boolean):liberationMode?['ronin','pyroclast']:mission3Mode?['pyroclast']:mission2Mode?[]:armyMission?['ronin']:[];
const modelActor=id=>mission3Mode&&id==='pyroclast'?missionRaiders?.pyro:activeRaiders()?.[id];
const modelAvailable=(id,value)=>{try{const a=modelActor(id);if(!a)return true;if(id==='ronin'){const m=a.model;return value==='textured'?!!m.textured:value.startsWith('vanguard')?!!m.vanguard:true;}if(id==='pyroclast')return value!=='textured'||a.texturedAvailable;}catch{}return true;};
const modelStrips=[];
for(const [root,heroIds,note] of [[$('hero-model-options'),()=>roster.draft,''],[$('test-model-options'),()=>[$('test-hero')?.value],'Enemy looks switch at once; hero looks load with the battle.']])if(root)modelStrips.push(new ModelStrip(root,{options:modelOptions,heroIds,enemyIds:sceneEnemyIds,available:modelAvailable,note}));
const refreshModelStrips=()=>{for(const strip of modelStrips)strip.refresh();};
{const refreshCards=roster.refresh;roster.refresh=()=>{refreshCards();refreshModelStrips();};}
for(const id of ['test-enemy-preset','test-hero'])$(id)?.addEventListener('change',refreshModelStrips);
// Mission 1: F1 opens a pause-and-read guide for the hero being played (any key resumes); a small reminder shows the hotkey.
// The guide captures keyup. Drop held actions even when there is no pointer lock to release.
function clearGuideInput(){
 const h=controlledHero();
 h?.player?.clear?.();
 h?.clearInput?.();
 h?.heldAbilityKeys?.clear();
 keys.clear();heightInput=0;
}
let guidePause=false,guideLocked=false;
const heroGuide=armyMission?new HeroGuide({
 getHeroId:()=>{const current=controlledHero();const id=current?[[lux,'lux'],[vampire,'vampire'],[ferro,'ferro'],[runner,'volt'],[hero,'violet'],[portalHero,'rift'],[mochi,'mochi'],[ninja,'ninja'],[prism,'prism'],[ember,'ember']].find(([h])=>h===current)?.[1]:null;return id||roster.active[0];},
 canOpen:()=>loaded&&!document.querySelector('dialog[open]'),
 onOpen:()=>{guideLocked=!!document.pointerLockElement;guidePause=paused;paused=true;clearGuideInput();document.exitPointerLock?.();$('pause').textContent='▶';$('pause').setAttribute('aria-label','Resume simulation');},
 onClose:()=>{clearGuideInput();paused=guidePause;$('pause').textContent=paused?'▶':'Ⅱ';$('pause').setAttribute('aria-label',paused?'Resume simulation':'Pause simulation');
  // The closing key is a user gesture, so the mouse can be re-locked straight away.
  if(guideLocked)try{renderer.domElement.requestPointerLock?.()?.catch?.(()=>{});}catch{}}
}):null;
// Escape during a mission opens a pause menu with Resume and Quit (quit returns to the start of the game).
let menuPause=false,menuLocked=false;
const pauseMenu=armyMission||liberationMode||defenseMode||testingMode?new PauseMenu({
 actionBar:()=>actionBar,
 loadout:()=>{const id=ninja?.active?'ninja':runner?.active?'volt':lux?.active?'lux':vampire?.active?'vampire':null;return id&&typeof LoadoutStore!=='undefined'?{hero:id,build:new LoadoutStore().loadout(id)}:null;},
 canOpen:()=>loaded&&!heroGuide?.isOpen&&!runner?.settingsOpen&&!document.querySelector('dialog[open]')&&![...document.querySelectorAll('.skip-hint')].some(el=>el.offsetParent!==null),
 onOpen:()=>{menuLocked=!!document.pointerLockElement;menuPause=paused;paused=true;keys.clear();heightInput=0;document.exitPointerLock?.();$('pause').textContent='▶';$('pause').setAttribute('aria-label','Resume simulation');},
 onClose:({quitting})=>{if(quitting)return;paused=menuPause;$('pause').textContent=paused?'▶':'Ⅱ';$('pause').setAttribute('aria-label',paused?'Resume simulation':'Pause simulation');if(menuLocked)try{renderer.domElement.requestPointerLock?.()?.catch?.(()=>{});}catch{}},
 onQuit:()=>{feedbackMissionEnd('quit',null);try{sessionStorage.setItem('crossfire.quietTitle','1');}catch{}const url=new URL(location.href);url.search='';location.assign(url);},
 onRestart:restartMission
}):null;
// Enemy looks apply to the running actor; hero looks load with the battle (the strip offers the reload).
modelOptions.onChange(({id,value,apply})=>{if(apply!=='live')return;const actor=modelActor(id);if(id==='ronin')actor?.setModelVariant?.(value);else if(id==='pyroclast')actor?.setModelLook?.(value);});
const viewer=document.querySelector('.viewer');
const missionDialogue=new MissionDialogue({host:viewport});
let desktopPlayStarted=false,fullscreenWanted=false,wasGamePointerLocked=false;
function expandGameViewport(expanded){
 viewer.classList.toggle('game-viewport-expanded',expanded);
 document.body.classList.toggle('game-viewport-lock',expanded);
}
function gameIsFullscreen(){
 return !!document.fullscreenElement||viewer.classList.contains('game-viewport-expanded');
}
function setGameFullscreen(enabled){
 fullscreenWanted=enabled;
 if(!enabled){
  expandGameViewport(false);
  if(document.pointerLockElement===renderer.domElement)document.exitPointerLock();
  if(document.fullscreenElement)document.exitFullscreen?.()?.catch(()=>{});
  return;
 }
 // The whole page goes fullscreen (not just the viewer) so modal dialogs (menus, pause) stay visible; the expanded class keeps the viewer rules.
 expandGameViewport(true);
 if(!document.fullscreenElement){
  if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{if(fullscreenWanted)expandGameViewport(true);});
  else expandGameViewport(true);
 }
}
function startDesktopPlay(){
 if(!inputMode.desktop||desktopPlayStarted||!navigator.userActivation?.isActive)return;
 desktopPlayStarted=true;
 if(!gameIsFullscreen())setGameFullscreen(true);
}
// Only Volt and Kage set .is-running, so any other hero (Lux, Vampire Flyer, Solara...) would never see or use the spawn key.
const heroPlaying=()=>!!document.querySelector('.viewer.is-running')||[lux,vampire,ferro,hero,portalHero,pilot].some(h=>h?.active);
// Training arena: U drops a random Bruiser or drone at the centre of the map (the hint badge tells the player).
if(practiceMode){
 const hint=document.createElement('div');hint.className='practice-hint';hint.innerHTML='<kbd>U</kbd> Spawn a random Bruiser or Drone at the center of the map';viewport.append(hint);
 window.addEventListener('keydown',event=>{if(event.code!=='KeyU'||event.repeat||paused||event.ctrlKey||event.metaKey||event.altKey||document.querySelector('dialog[open]'))return;if(!heroPlaying())return;
  spawnTraining();});
 const spawnTraining=()=>{const kind=testingArena?.spawnRandom?.();if(kind){feed?.('Training: '+(kind==='drone'?'Drone':'Bruiser')+' spawned at the center.');}};
 const spawnBtn=document.createElement('button');spawnBtn.type='button';spawnBtn.className='practice-spawn';spawnBtn.textContent='Spawn enemy';spawnBtn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(paused||!heroPlaying())return;spawnTraining();});viewport.append(spawnBtn);
}
// I toggles fullscreen from anywhere in the game (not while typing in a field).
window.addEventListener('keydown',event=>{
 if(event.code!=='KeyI'||event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
 event.preventDefault();event.stopImmediatePropagation();setGameFullscreen(!gameIsFullscreen());
},true);
window.addEventListener('keydown',event=>{
 if(pauseMenu&&event.key==='Escape'&&!document.querySelector('dialog[open]')&&!runner?.settingsOpen&&!heroGuide?.isOpen){
  // During a skippable intro the menu is unavailable. Escape must still be
  // consumed here or the windowed hero controller treats it as an exit.
  event.preventDefault();
  event.stopImmediatePropagation();
  if(!event.repeat&&pauseMenu.canOpen())pauseMenu.open();
  return;
 }
 if(event.key!=='Escape'||!gameIsFullscreen()||document.querySelector('dialog[open]')||runner?.settingsOpen)return;
 event.preventDefault();
 event.stopImmediatePropagation();
 if(!event.repeat)setGameFullscreen(false);
},true);
// Browsers may reserve the first Escape for pointer lock and omit the page's key event.
// Entering fullscreen (or deploying a hero) makes the browser drop pointer lock; that is not the player pressing Esc, so it must not open the pause menu.
let pauseGraceUntil=0;document.addEventListener('fullscreenchange',()=>{pauseGraceUntil=performance.now()+1200;});
document.addEventListener('pointerlockchange',()=>{
 const locked=document.pointerLockElement===renderer.domElement;
 if(wasGamePointerLocked&&!locked&&performance.now()>pauseGraceUntil&&inputMode.desktop&&gameIsFullscreen()&&document.hasFocus()
  &&controlledHero()&&!runner?.settingsOpen&&!document.querySelector('dialog[open]')&&missionHealth?.screen?.hidden!==false){if(pauseMenu)pauseMenu.open();else setGameFullscreen(false);}
 wasGamePointerLocked=locked;
});
// Mission 1 report: kills, damage dealt and taken, and a score for speed and low damage taken.
const missionStats=armyMission||mission4Mode?new MissionStats():null;
// Mission 1 / 2 hero health: 120 HP pool, big health bar, green orbs from defeated robots, Hero down screen (mission-hero-health.js).
const missionHealth=armyMission||mission4Mode?new MissionHeroHealth({viewer:viewport,scene,groundHeight:(x,z)=>terrainHeight(x,z),onDown:()=>heroDeathSequence(),onRestart:restartMission}):null;const actionBar=new ActionBar(viewport);if(missionHealth)actionBar.adopt(missionHealth.bar.el);function actionBarHero(){return !inputMode.desktop?null:ferro?.active?'ferro':ninja?.active?'ninja':runner?.active?'volt':lux?.active?'lux':vampire?.active?'vampire':null;}
function actionBarLoadout(id){return testingLoadout?.active&&testingLoadout.heroId===id?testingLoadout.loadout:null;}
function actionBarCooldown(id){
 switch(id){
  case 'shadow-strike':return ninja.motion?.cooldown;case 'kunai':return ninja.throwTimer;case 'laser-star':return ninja.laserStar?.cd;case 'slash':return ninja.attacks?.slashCooldown;case 'shadow-legion':return ninja.legion?.cooldown;case 'thousand-cuts':return ninja.ultimate?.run?0:ninja.ultimate?.cooldown;
  case 'sunlance':return lux.cool?.lance;case 'sunburst':return lux.cool?.spray;case 'comet':return lux.cool?.comet;case 'solar-flare':return lux.cool?.flare;case 'sunfall':return lux.liberation?.cooldownOf?lux.liberation.cooldownOf('sunfall'):lux.judgment?.cooldown;case 'solar-cannon':return lux.liberation?.cooldownOf?.('solar-cannon');case 'blink':return lux.player?.blinkCooldown;
  case 'ball-lightning':return runner.storm?.ultimateCooldown;case 'volt-bomb':return runner.bomb?.cooldown;case 'thunder-punch':return runner.punchCooldown;case 'charged-orb':return runner.orbShot?.cooldown;
  case 'vclaw':return vampire?.form==='air'?vampire.harpoonCooldown:vampire?.swingLock;case 'vdive':return vampire?.diveCooldown;case 'vbite':return vampire?.lungeCooldown;case 'vmist':return vampire?.mistCooldown;default:return 0;}
}
// Debug option "No ability cooldowns": every hero's cooldown timers are wiped each frame, right after the abilities have run.
function clearDebugCooldowns(){
 if(!debugNoCooldown?.())return;
 const z=(o,k)=>{if(o&&o[k]>0)o[k]=0;};
 if(ninja){z(ninja.motion,'cooldown');z(ninja,'throwTimer');z(ninja.laserStar,'cd');z(ninja.attacks,'slashCooldown');if(!ninja.ultimate?.run)z(ninja.ultimate,'cooldown');z(ninja.legion,'cooldown');z(ninja.bombs,'cooldown');z(ninja.smoke,'cooldown');}
 if(lux){for(const k of ['lance','spray','comet','flare'])z(lux.cool,k);z(lux.judgment,'cooldown');z(lux.player,'blinkCooldown');lux.liberation?.clearCooldowns?.();}
 if(runner){z(runner.storm,'ultimateCooldown');z(runner.bomb,'cooldown');z(runner,'punchCooldown');z(runner.orbShot,'cooldown');}
 if(vampire){for(const k of ['harpoonCooldown','diveCooldown','lungeCooldown','mistCooldown'])z(vampire,k);}
}
function updateActionBar(){const id=actionBarHero();actionBar.update(id,id==='volt'?{value:runner.energy.amount,max:100,surging:!!runner.momentum?.surging,second:runner.secondaryMeters()}:id==='lux'?{value:lux.energy,max:lux.energyMax}:id==='vampire'?{value:vampire.fuel,max:100}:id==='ninja'&&ninja.motion.stockedDash()?(st=>({value:ninja.motion.dashCharges+(ninja.motion.dashCharges<st.max?(ninja.motion.dashTimer||0)/st.recharge*.999:0),max:st.max}))(ninja.motion.stockedDash()):null,id?actionBarCooldown:null,id?actionBarLoadout(id):null,id==='ninja'?slot=>slot==='shadow-arrival'&&!ninja.kunaiMarks?.ready():null);}let pendingMissionReport=null,heroDamageTracked=false;
// The last mission in the mission list ends with a "you won" screen and survey (final-thanks.js); every other mission goes back to the list.
const finalMissionScene=BRIEFING_MISSIONS.filter(m=>m.select&&/^mission-\d+$/.test(m.scene||'')).pop()?.scene||'mission-3';
const finalMissionMode=(new URLSearchParams(location.search).get('scene')||'mission-1')===finalMissionScene;
let finalVictoryReport=null;
const missionReport=armyMission||mission4Mode?new MissionReport({host:document.querySelector('.viewer')||document.body,onContinue:()=>finalVictoryReport?openFinalThanks():returnToMissions()}):null;
function trackHeroDamage(){
 if(heroDamageTracked||!missionHealth)return;heroDamageTracked=true;
 for(const h of [runner,ninja,hero,portalHero,lux,vampire,ferro,solara,mochi,prism,axo,ember]){
  if(!h||typeof h.receiveEyeHit!=='function')continue;
  // Invincible while ragdolled and for the get-up grace afterwards (HERO_RAGDOLL.grace): enemies skip the hero and hits are ignored.
  if(armyMission&&h.ragdoll){const prior=h.isDamageProtected?.bind(h);h.isDamageProtected=()=>!!prior?.()||heroDowned(h);}
  const original=h.receiveEyeHit.bind(h);
  h.receiveEyeHit=(point,power,...rest)=>{
   const hp=missionHealth.hp,protectedNow=h.isDamageProtected?.(),result=original(point,power,...rest);
   if(result!==false&&!protectedNow&&h.active)missionStats?.taken(power);
   // Only show the damage bearing for a confirmed loss of HP (no dodge, shield or grace hits).
   if(h.active&&missionHealth.hp<hp){combatAlerts.damaged(rest[1]||point,h);sfx.play('heroHurt',{priority:true});}
   return result;
  };
 }
}
const heroDowned=h=>!!h?.ragdoll&&(h.ragdoll.active||h.ragdoll.grace>0);
// Dying still banks mission points, at a 75% penalty (a quarter of what the run would have scored).
const DEATH_POINT_FRACTION=.25;
// Death: the hero ragdolls as the music fades out; after DEATH_SCREEN_DELAY the game pauses and the mission-loss screen appears.
const DEATH_SCREEN_DELAY=4;
const sceneKey=()=>new URLSearchParams(location.search).get('scene')||'mission-1';
function heroDeathSequence(){
 bankDeathPoints();feedbackHeroDown();feedbackMissionEnd('defeat',deathReport);keys.clear();
 for(const m of [missionRaiders?.music,missionRaiders?.bastionMusic,missionRaiders?.volcanoMusic])try{m?.stop(DEATH_SCREEN_DELAY-.5);}catch{}
 const h=controlledHero();
 if(h===vampire)vampire.onDeath();
 if(h===ferro&&ferro)ferro.dead=true;
 if(h?.knockdown){const yaw=h.root?.rotation?.y||0;try{h.knockdown(new THREE.Vector3(-Math.sin(yaw)*4,3.5,-Math.cos(yaw)*4));if(h.ragdoll?.active)h.ragdoll.stayDown=true;}catch(error){console.warn('Death ragdoll failed',error);}}
 setTimeout(()=>{paused=true;keys.clear();document.exitPointerLock?.();if(deathReport)missionReport.show(deathReport,{tips:tipsHtml(sceneKey()),onRestart:()=>restartMission(),...offerCheckpoint(),...spendOption(),onQuit:()=>{try{sessionStorage.setItem('crossfire.quietTitle','1');}catch{}const u=new URL(location.href);u.search='';location.assign(u);}});else{missionHealth?.setTips(tipsHtml(sceneKey()));missionHealth?.setCheckpoint(latestCheckpoint()?.label||null,restartFromCheckpoint);missionHealth?.showScreen();}},DEATH_SCREEN_DELAY*1000);
}
let deathReport=null;
function bankDeathPoints(){
 deathReport=null;
 try{const report=missionStats?.finish(simTime);if(report){const kept=Math.round(report.total*DEATH_POINT_FRACTION);const award=Math.max(0,kept-(missionStats.banked||0));if(award>0)new LoadoutStore().awardPoints(award);missionStats.banked=Math.max(missionStats.banked||0,kept);report.defeat={penalty:1-DEATH_POINT_FRACTION,kept,lost:report.total-kept};deathReport=report;}}catch(error){console.warn('Mission points could not be banked',error);}
}
const campaignMission=mission4Mode?4:mission3Mode?3:mission2Mode?2:1;
const missionCompleted=()=>{new LoadoutStore().completeMission(campaignMission);sfx.stopLoop('volt-arc');missionHealth?.reset();pendingMissionReport=missionStats?.finish(simTime)||null;feedbackMissionEnd('victory',pendingMissionReport);};
const missionFailed=(message='The civilian evacuation bunker was destroyed.')=>{pauseMenu?.close();sfx.stopLoop('volt-arc');const report=mission4Mode?(bankDeathPoints(),deathReport):(missionStats?.finish(simTime)||null);feedbackMissionEnd('defeat',report);paused=true;keys.clear();pauseGraceUntil=performance.now()+1500;document.exitPointerLock?.();if(mission4Mode){if(deathReport){missionReport.show(deathReport,{tips:tipsHtml(sceneKey()),onRestart:()=>restartMission(),...offerCheckpoint(),...spendOption(),onQuit:()=>{try{sessionStorage.setItem('crossfire.quietTitle','1');}catch{}const u=new URL(location.href);u.search='';location.assign(u);}});return;}}if(missionHealth){missionHealth.setTips(tipsHtml(sceneKey()));missionHealth.setCheckpoint(latestCheckpoint()?.label||null,restartFromCheckpoint);missionHealth.showScreen('Mission failed',message);}};
const missionReportDue=()=>{if(!pendingMissionReport)return;const report=pendingMissionReport;pendingMissionReport=null;
 try{const wallet=new LoadoutStore();report.banked=report.total;report.wallet=wallet.awardPoints(report.total);}catch(error){console.warn('Mission points could not be banked',error);}
 document.exitPointerLock?.();if(finalMissionMode)finalVictoryReport=report;missionReport.show(report,{...(finalMissionMode?{continueLabel:'Continue'}:{}),...spendOption()});};
function returnToMissions(){
 if(returnToMissionSelect())return;
 missionReport?.hide();finalVictoryReport=null;pendingMissionReport=null;
 if(evacuationBriefing){resetDistrict();menuMusic.start();evacuationBriefing.open('missions');return;}
 const url=new URL(location.href);url.searchParams.delete('hero');url.searchParams.delete('select');url.searchParams.delete('embed');location.assign(url.href);
}
// Final mission won: congratulations, then the survey (only when feedback is set up). Any failure falls back to the mission list.
let titleCardActive=false;
function openFinalThanks(){
 if(titleCardActive)return;titleCardActive=true;
 showMissionTitleCard({host:viewer,seconds:5,onDone:()=>{titleCardActive=false;showFinalThanks();}});
}
function showFinalThanks(){
 import('./final-thanks.js?v=r378x').then(m=>{
  const snapshot=feedbackSafe(()=>{const s=telemetry.snapshot(),r=finalVictoryReport;
   // The mission is over, so the live counters are gone: use the totals from its report.
   if(r){s.context.stats={kills:r.kills,damageDealt:r.damageDealt,damageTaken:r.damageTaken};s.context.missionSeconds=r.seconds;}
   return s;})||null;
  const goBack=()=>returnToMissions();
  missionReport.hide();
  m.showFinalThanks({host:document.querySelector('.viewer')||document.body,snapshot,onDone:goBack,
   missionName:BRIEFING_MISSIONS.find(x=>x.scene===finalMissionScene)?.name||'',
   heroes:ROSTER_HEROES.filter(h=>(h.id!=='lux'||roster.luxAvailable)&&(h.id!=='vampire'||roster.vampireAvailable)&&(h.id!=='ferro'||roster.ferroAvailable)).map(h=>({id:h.id,name:h.name}))});
 }).catch(error=>{console.warn('Final screen unavailable',error);returnToMissions();});
}
// Feedback box and anonymous play data (feedback.js, telemetry.js, source/FEEDBACK.md). The context is read when the box opens or an event
// fires. Every hook is wrapped so a telemetry problem can never reach the game, and all of it is inert while FEEDBACK_ENDPOINT is empty.
function feedbackSafe(fn){try{return fn();}catch(error){console.warn('Feedback hook failed',error);return undefined;}}
const feedbackHeroTable=()=>[[lux,'lux'],[vampire,'vampire'],[ferro,'ferro'],[runner,'volt'],[hero,'violet'],[portalHero,'rift'],[mochi,'mochi'],[ninja,'ninja'],[prism,'prism'],[ember,'ember']];
const feedbackHeroObject=id=>feedbackHeroTable().find(([,key])=>key===id)?.[0]||null;
let feedbackMissionHero='';
function feedbackLoadout(id){
 const live=feedbackHeroObject(id)?.liberation?.loadout||(testingLoadout?.active&&testingLoadout.heroId===id?testingLoadout.session:null);
 return live?.describe?.()||null;
}
function feedbackContext(){
 const current=controlledHero(),id=current?feedbackHeroTable().find(([h])=>h===current)?.[1]||'':'';
 const build=missionRaiders?.build,mission=missionStats?.active?missionStats:null,store=LoadoutStore?new LoadoutStore():null,snapshot=store&&id?store.snapshot(id):null;
 const select=$('scene-select'),scene=new URLSearchParams(location.search).get('scene')||'mission-1';
 return{
  scene,level:select?.selectedOptions?.[0]?.textContent?.trim()||scene,district:'',
  hero:{id,name:id?ROSTER_HEROES.find(h=>h.id===id)?.name||id:'none (watching)'},roster:[...roster.active],
  loadout:feedbackLoadout(id||feedbackMissionHero),difficulty:getDifficulty().id,
  health:missionHealth?.active?{hp:missionHealth.hp,max:missionHealth.maxHP,shield:missionHealth.shield}:build?{hp:build.hp,max:build.maxHP,shield:build.shield}:{},
  stats:mission?{kills:mission.kills,damageDealt:mission.damageDealt,damageTaken:mission.damageTaken}:{kills:build?.kills},
  missionSeconds:mission?simTime-mission.startTime:null,
  points:store?store.points:null,unlocked:snapshot?{variants:snapshot.variants.size,passives:snapshot.passives.size}:null,
  unlockAll:typeof debugUnlocked==='function'?debugUnlocked():null
 };
}
function feedbackMissionStart(id){feedbackSafe(()=>{
 feedbackMissionHero=id;const c=feedbackContext();
 telemetry.startMission({hero:id,loadout:feedbackLoadout(id),difficulty:c.difficulty,roster:c.roster,level:c.level});
});}
function feedbackHeroDown(){feedbackSafe(()=>{
 const c=feedbackContext();
 telemetry.track('hero_down',{seconds:c.missionSeconds,kills:c.stats.kills,difficulty:c.difficulty,hero:feedbackMissionHero||c.hero.id});
});}
// outcome: 'victory' | 'defeat' | 'quit'. `report` is the MissionStats score report when there is one. Only missions with MissionStats (1 to 3) end this way.
function feedbackMissionEnd(outcome,report){feedbackSafe(()=>{
 const c=feedbackContext();
 telemetry.endMission(outcome,{seconds:report?.seconds??c.missionSeconds,kills:report?.kills??c.stats.kills,damageDealt:report?.damageDealt??c.stats.damageDealt,
  damageTaken:report?.damageTaken??c.stats.damageTaken,score:report?.total,grade:report?.grade,
  points:outcome==='defeat'?report?.defeat?.kept:outcome==='victory'?report?.total:null,hero:feedbackMissionHero,difficulty:c.difficulty});
});}
// While the feedback box is open: pause the simulation and release the pointer, the same way the pause menu does.
let feedbackPause=false,feedbackLocked=false;
telemetry.setContext(feedbackContext);
telemetry.setHooks({
 onOpen:()=>{feedbackLocked=!!document.pointerLockElement;feedbackPause=paused;paused=true;keys.clear();heightInput=0;document.exitPointerLock?.();$('pause').textContent='▶';$('pause').setAttribute('aria-label','Resume simulation');},
 onClose:()=>{paused=feedbackPause;$('pause').textContent=paused?'▶':'Ⅱ';$('pause').setAttribute('aria-label',paused?'Resume simulation':'Pause simulation');if(feedbackLocked)try{renderer.domElement.requestPointerLock?.()?.catch?.(()=>{});}catch{}feedbackLocked=false;}
});
const loadoutScreen=loadoutMode?new LoadoutScreen({store:loadoutStore,inputMode,heroPicker:true,onDeploy:()=>{}}):null;
const missionLoadoutScreen=armyMission||mission4Mode?new missionLoadoutUiKit.LoadoutScreen({store:new LoadoutStore(),inputMode,onDeploy:()=>{},mission:campaignMission,eyebrow:'Mission '+campaignMission+' · pre-deployment'}):null;
const missionLoadoutFx=[]; // mission loadout ring/arc strokes (declared early: the render loop reads it)
const missionLoadoutHeroes=armyMission||mission4Mode?Object.keys(missionCatalog.HEROES):[];
let lastMissionStart=null;
// Glowing report button that opens the variant-unlock screen for the hero just played.
const spendOption=()=>missionLoadoutScreen&&lastMissionStart&&missionLoadoutHeroes.includes(lastMissionStart.id)?{onSpend:()=>missionLoadoutScreen.openSpend(lastMissionStart.id)}:{};
// Restart keeps the same hero and loadout: remember them across the reload and redeploy straight into the mission, skipping title and hero select.
function restartMission(checkpoint=null){try{if(lastMissionStart)sessionStorage.setItem('crossfire.restart',JSON.stringify({...lastMissionStart,href:location.href,checkpoint:checkpoint===true?checkpointPayload():null}));}catch{}location.reload();}
// Mid-mission checkpoints (mission-checkpoints.js): the latest one reached, with the run's stats at that moment.
const latestCheckpoint=()=>missionRaiders?.checkpoints?.latest||null;
function checkpointPayload(){const p=missionRaiders?.checkpoints?.payload();if(!p)return null;p.stats={...(p.stats||{}),banked:missionStats?.banked||0};return p;}
const restartFromCheckpoint=()=>restartMission(true);
let pendingResume=null;
function showCheckpointToast(label){const el=document.createElement('div');el.className='checkpoint-toast';el.setAttribute('role','status');el.innerHTML='<b>Checkpoint reached</b><span></span>';el.querySelector('span').textContent=label;viewport.append(el);setTimeout(()=>el.classList.add('is-leaving'),3200);setTimeout(()=>el.remove(),4000);}
function offerCheckpoint(){const cp=latestCheckpoint();return cp?{onRestartCheckpoint:restartFromCheckpoint,checkpointLabel:cp.label}:{};}
function takeRestart(){try{const raw=sessionStorage.getItem('crossfire.restart');sessionStorage.removeItem('crossfire.restart');const r=raw&&JSON.parse(raw);return r&&r.href===location.href&&r.id?r:null;}catch{return null;}}
const evacuationBriefing=districtMode||practiceMode?new EvacuationBriefing({
 inputMode,defenseMode,liberationMode,armyMission,mission3Mode,practice:practiceMode,combatOnly:mission1Mode,loadout:loadoutScreen,heroLoadout:missionLoadoutScreen,hasLoadout:id=>missionLoadoutHeroes.includes(id),
 onStart:(id,build)=>{
  lastMissionStart={id,build};pauseGraceUntil=performance.now()+1500;menuMusic.stop();MissionMusic.stopMenu();stopParentMenuMusic(0);openingTitle?.finish();
  if(practiceMode){const pick=$('test-hero');if(pick){pick.value=id;pick.dispatchEvent(new Event('change'));}$('test-play').click();return;}
  roster.apply(mission1Mode?[id]:evacuationTeam(id,roster.active),{persist:false});
  setView('overview');
  const mobileDefense=(defenseMode||liberationMode)&&!inputMode.desktop;
  if(!mobileDefense&&!gameIsFullscreen())viewport.scrollIntoView({block:'center'});
  const player=id==='ferro'?ferro.player:id==='vampire'?vampire.player:id==='lux'?lux.player:id==='violet'?hero.player:id==='rift'?portalHero.player:id==='ninja'?ninja:runner;
  player.enter(defenseMode?RELAY_INTRO:id==='lux'?{yaw:Math.PI}:undefined);
  const startHero=id==='ferro'?ferro:id==='lux'?lux:id==='vampire'?vampire:player;
  if(liberationMode)missionRaiders.start(id,startHero,build);
  if(armyMission){missionRaiders.start(id,startHero);{const q=player.position||startHero.position||startHero.root?.position;if(q)missionRaiders.playerStart={x:q.x,z:q.z};}applyMissionLoadout(id,build);missionStats.start(simTime);trackHeroDamage();missionReport.hide();missionHealth.start();if(pendingResume){const cp=pendingResume;pendingResume=null;missionRaiders.resume?.(cp.id);missionStats.restore({...cp.stats,restarts:cp.resumed||0},simTime);missionRaiders.checkpoints?.restore(cp,(cp.resumed||0)+1);}for(const a of [runner,ninja,lux,vampire,ferro])if(a)a.onLiberationHit=power=>a.active?(heroDowned(a)?false:missionHealth.hit(power)):true;}
  if(mission4Mode){missionStats.start(simTime);missionReport.hide();trackHeroDamage();missionRaiders.music.play({fadeIn:1.4});applyMissionLoadout(id,build);missionHealth.start();for(const a of [runner,ninja,lux,vampire,ferro])if(a)a.onLiberationHit=power=>a.active?(heroDowned(a)?false:missionHealth.hit(power)):true;}
  cityLife?.deploy(simTime);
  feedbackMissionStart(id);
  if(mobileDefense)setGameFullscreen(true);
  else startDesktopPlay();
 }
}):null;
if(evacuationBriefing)setHeroReceiver(id=>evacuationBriefing.preselectHero(id));
const TITLE_WALK_SECONDS=4;
// Opening cinematic (title card over a CPU battle with the Walker) shared by Wave Defense and City
// Liberation. The CPU heroes patrol the district centre, so both stage the Walker there; Liberation hides
// its central supply depot until the mission starts.
// City Liberation's centre is the indestructible Zenith Arcology, so its title stages the fight at the Walker's
// boss home on the avenue between the arcology and the hero start, with every hero on an open street.
// The CPU heroes' patrols (Volt's street loop, Violet's orbit, Rift's rooftop hops) centre on it there too.
const TITLE_STAGE=liberationMode?{walker:{x:0,z:48},violet:[-17,31,54],ground:{x:3,y:.1,z:68},groundYaw:Math.PI,rift:[-3,.1,30],
 patrol:{x:0,z:48},runnerRoute:[{x:0,z:72},{x:24,z:72},{x:24,z:24},{x:-24,z:24},{x:-24,z:72}]}
 :{walker:{x:0,z:0},violet:[-17,31,6],ground:{x:12,y:.1,z:17},groundYaw:Math.PI,rift:[12,.1,-15]};
let heroPatrolCenter={x:0,z:0},defaultRunnerRoute=null;
function setHeroPatrol(stage){
 defaultRunnerRoute??=runner.ai.route;heroPatrolCenter=stage?.patrol||{x:0,z:0};
 hero.patrolCenter=stage?.patrol||null;runner.ai.route=stage?.runnerRoute||defaultRunnerRoute;runner.ai.index=0;
}
const setDepotVisible=on=>{const depot=liberationMode?missionRaiders?.options?.ui?.depot:null;if(depot)depot.visible=on;};
const openingTitle=defenseMode||liberationMode||(armyMission&&!mission2Mode&&!mission3Mode)?new DefenseTitle({
 openingDelay:TITLE_WALK_SECONDS,subtitle:liberationMode?'City Liberation':armyMission?'':'Wave Defense',music:'./audio/title-theme.mp3?v=1',musicThroughMenus:armyMission,
 // Liberation's wide shots look up the avenue from the hero-start side: towers flank the Walker's home, and the
 // arcology stays behind it rather than in front of the camera.
 orbitSpan:liberationMode?.6:null,
 actors:()=>({walker:robot,heroes:[runner,hero,portalHero]}),
 obstruction:(a,b)=>traceImpact(a,b,{sections:physics.chunks,ground:false,radius:.25}),
 rebuild:()=>resetDistrict(),
 leave:()=>{
  const url=new URL(location.href);
  url.searchParams.set('scene','battle');
  location.assign(url);
 },
 startRound:()=>{
  setDepotVisible(false);
  for(const actor of [runner,hero,portalHero])actor.setEnabled(true);
  ninja.setEnabled(false);
  const stage=TITLE_STAGE,violetStart=new THREE.Vector3(...stage.violet);
  setHeroPatrol(stage);robot.spawnOrigin={...stage.walker};robot.reset({yaw:Math.atan2(violetStart.x-stage.walker.x,violetStart.z-stage.walker.z)});
  robot.root.visible=true;robot.dead=false;robot.combatUnit.alive=true;
  robot.combatUnit.health=robot.combatUnit.maxHealth;
  positionGroundHeroes(stage.ground,stage.groundYaw);
  // Stage Violet in the opening shot and let the Walker patrol before it aims.
  hero.root.position.copy(violetStart);portalHero.root.position.set(...stage.rift);
  robot.weapon.reset({startupSeconds:TITLE_WALK_SECONDS});
  arsenal.reset({openingBeam:true});refreshUnitShapes();
 },
 enter:inMenus=>{if(inMenus){evacuationBriefing.open();return;}sfx.setWorldMuted(false);if(defenseMode)menuMusic.stop();setHeroPatrol(null);setDepotVisible(true);configureHeroes();setView('overview');evacuationBriefing.open();},
 fullscreen:()=>{if(inputMode.desktop&&armyMission&&!gameIsFullscreen()){desktopPlayStarted=true;setGameFullscreen(true);}}
}):null;
if(openingTitle)openingTitle.leaveMenus=()=>{sfx.setWorldMuted(false);setHeroPatrol(null);setDepotVisible(true);configureHeroes();setView('overview');};
function configureHeroes(){
 if($('play-lux'))$('play-lux').hidden=!roster.has('lux');
 if($('play-rift'))$('play-rift').hidden=!roster.has('rift');
 if($('play-violet'))$('play-violet').hidden=!roster.has('violet');
 lux?.setEnabled(roster.has('lux'));vampire?.setEnabled(roster.has('vampire'));ferro?.setEnabled(roster.has('ferro'));
 ninja.setEnabled(roster.has('ninja'));runner.setEnabled(roster.has('volt'));hero.setEnabled(roster.has('violet'));portalHero.setEnabled(roster.has('rift'));solara.setEnabled(roster.has('solara'));mochi.setEnabled(roster.has('mochi'));prism.setEnabled(roster.has('prism'));axo.setEnabled(roster.has('axo'));ember.setEnabled(roster.has('ember'));if(testingMode)positionTestingHeroes();
 else if(mission1Mode&&!loaded)positionDistrictHeroes();
 for(const b of document.querySelectorAll('[data-view]')){const id={hero:'violet',runner:'volt',portal:'rift',solara:'solara',mochi:'mochi',ninja:'ninja',prism:'prism',axo:'axo',ember:'ember'}[b.dataset.view];b.disabled=!!id&&!roster.has(id);}
 $('play-ninja').disabled=!roster.has('ninja');$('play-ninja').hidden=!roster.has('ninja');for(const b of document.querySelectorAll('[data-play-ninja]'))b.disabled=!roster.has('ninja');document.querySelector('.viewer').classList.toggle('has-rift',roster.has('rift'));$('play-runner').disabled=!roster.has('volt');for(const b of document.querySelectorAll('[data-play-runner]'))b.disabled=!roster.has('volt');
 $('portal-readout').hidden=!roster.has('rift');$('solara-readout').hidden=!roster.has('solara');$('hero-readout').hidden=!roster.has('violet');$('mochi-readout').hidden=!roster.has('mochi');document.querySelector('.viewer').classList.toggle('has-mochi',roster.has('mochi'));
}
const particleRenderer=new BattleParticles(scene);
const walkerBeamImpact=new WalkerBeamImpact(scene);
const tracerPositions=new Float32Array(240*6),tracerGeo=new THREE.BufferGeometry();tracerGeo.setAttribute('position',new THREE.BufferAttribute(tracerPositions,3));tracerGeo.setDrawRange(0,0);const tracerLines=new THREE.LineSegments(tracerGeo,new THREE.LineBasicMaterial({color:'#ffcc81',transparent:true,opacity:.7}));scene.add(tracerLines);
const projectileGeo=new THREE.SphereGeometry(.12,6,4),rocketGeo=new THREE.ConeGeometry(.075,.8,6),projectileMat=new THREE.MeshBasicMaterial({color:'#ffe4b1'}),heliRocketMat=new THREE.MeshBasicMaterial({color:'#ff9a3c',toneMapped:false}),tankShellMat=new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false}),whiteHotGlowGeo=new THREE.SphereGeometry(.3,10,8),whiteHotGlowMat=new THREE.MeshBasicMaterial({color:'#ffe2b0',transparent:true,opacity:.5,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}); // tank shells and helicopter rockets: white-hot cores with a glow halo
function feed(){} // the on-screen observation feed (and its message log) was removed; callers stay harmless
const buildingSmoke=new BuildingSmoke({getBuildings:()=>physics?.buildings||[],emit:(point,intensity)=>{if(particles.length>=320)return;const life=5+rand();particles.push({kind:'buildingSmoke',buildingSmoke:true,p:new THREE.Vector3(point.x,point.y,point.z),v:new THREE.Vector3(.15+point.outwardX*.65+(rand()-.5)*.35,1.5+rand()*1.2,point.outwardZ*.65+(rand()-.5)*.35),life,max:life,size:.65+rand()*.35,scale:2.2+intensity*1.3});}});
function extract(g){g.scene.updateMatrixWorld(true);for(const name of ['wall_module','slab_module','column_module','rubble_module','tank_hull','tank_turret','helicopter_body','main_rotor','tail_rotor','parked_car']){const o=g.scene.getObjectByName(name);if(!o?.isMesh)throw Error('Missing Blender mesh '+name);kit[name]={geometry:o.geometry.clone().applyMatrix4(o.matrixWorld),material:o.material.clone()};}}
function teamGeometry(name,team){const geo=kit[name].geometry.clone(),c=geo.getAttribute('color');if(c){for(let i=0;i<c.count;i++){const r=c.getX(i),g=c.getY(i),b=c.getZ(i);if(r>.10&&r<.24&&g>.23&&g<.36&&b>.22&&b<.36)c.setXYZ(i,...(team===0?[.16,.36,.39]:[.61,.28,.13]));}c.needsUpdate=true;}return geo;}
function asset(name,team=null){const proto=kit[name];return new THREE.Mesh(team===null?proto.geometry:teamGeometry(name,team),proto.material);}
let mission2Terrain=null;
function addChunks(){
 if(mission2Mode)mission2Terrain=new Mission2Terrain(scene,physics);
 if(assetCity){assetCity.install(scene,physics,layout.buildings,chunkBatches,buildingRecords);
  if(cityMission)cityLife=new CityLife(scene,cityMission,layout.buildings,physics,districtRoads,districtBounds,viewport,chunkBatches,sfx);
  // City Liberation's indestructible landmark over the (0, 0) crossroads.
  if(liberationMode)arcology=new LiberationArcology(scene,physics);
  return;}
 const templates={wall:{geo:'wall_module',base:[2.5,3,.32]},slab:{geo:'slab_module',base:[2.5,.325,2.5]},column:{geo:'column_module',base:[.48,3,.48]}};const specs={wall:[],slab:[],column:[]};
 for(const b of layout.buildings){buildingRecords.set(b.id,b);mesh(unitBox,pavement,b.x,.06,b.z,12,.18,12);
  for(let f=0;f<b.floors;f++){
   for(let side=0;side<4;side++)for(let j=0;j<4;j++){const a=side*Math.PI/2,u=(j-1.5)*2.5;specs.wall.push({type:'wall',building:b.id,floor:f,x:b.x+5*Math.sin(a)+u*Math.cos(a),y:f*3+1.5,z:b.z+5*Math.cos(a)-u*Math.sin(a),yaw:a,size:[2.5,2.72,.32],tint:b.tint});}
   for(let x=0;x<3;x++)for(let z=0;z<3;z++)specs.slab.push({type:'slab',building:b.id,floor:f,x:b.x+(x-1)*10/3,y:(f+1)*3,z:b.z+(z-1)*10/3,yaw:0,size:[10/3,.28,10/3],tint:b.tint});
   for(const x of [-4.78,4.78])for(const z of [-4.78,4.78])specs.column.push({type:'column',building:b.id,floor:f,x:b.x+x,y:f*3+1.5,z:b.z+z,yaw:0,size:[.48,2.72,.48],tint:b.tint});
  }
 }
 for(const [type,list]of Object.entries(specs)){const tmpl=templates[type],o=new SpatialChunkBatch(scene,kit[tmpl.geo].geometry,kit[tmpl.geo].material,list,{buildingPosition:section=>buildingRecords.get(section.building)});o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);chunkBatches[type]=o;
  list.forEach((spec,i)=>{spec.index=i;spec.scale=spec.size.map((n,j)=>n/tmpl.base[j]);const c=physics.addChunk(spec);dummy.position.set(c.x,c.y,c.z);dummy.rotation.set(0,c.yaw,0);dummy.scale.set(...c.scale);dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix);o.setColorAt(i,new THREE.Color(c.tint));const hx=(c.yaw%(Math.PI)===0?c.size[0]:c.size[2])/2,hz=(c.yaw%(Math.PI)===0?c.size[2]:c.size[0])/2;c.bounds=new THREE.Box3(new THREE.Vector3(c.x-hx,c.y-c.size[1]/2,c.z-hz),new THREE.Vector3(c.x+hx,c.y+c.size[1]/2,c.z+hz));});o.seal?.();
 }
}
// Tint per instance: no extra materials or draw calls; retain scorching on debris.
function applyChunkTint(c){
 const batch=chunkBatches[c.visualKey||c.type];
 if(!batch)return;
 const tint=new THREE.Color(c.tint).multiplyScalar(Math.min(c.hasDetached ? .78 : 1,1-c.scorch));
 batch.setColorAt(c.index,tint);
 batch.instanceColor.needsUpdate=true;
}
function syncChunkColor(c){
 applyChunkTint(c);
 assetCity?.syncAttachments(c);
 if(c.hasDetached)cityLife?.sync(c);
}
function buildingDamaged(chunk){
 syncChunkColor(chunk);
}
function updateRelayFlash(dt){
 if(defenseMode)missionRaiders?.updateRelayFlash(dt);
}
function syncChunk(c){const o=chunkBatches[c.visualKey||c.type];if(!o)return;dummy.position.set(c.body.position.x,c.body.position.y,c.body.position.z);dummy.quaternion.set(c.body.quaternion.x,c.body.quaternion.y,c.body.quaternion.z,c.body.quaternion.w);dummy.scale.set(...c.scale);dummy.updateMatrix();o.setMatrixAt(c.index,dummy.matrix);o.instanceMatrix.needsUpdate=true;assetCity?.syncAttachments(c);}
// The tank turret is one mesh. Split its cannon (the triangles reaching past z=2 m) into a child pivoted at the breech
// so only the cannon elevates; the turret body just turns.
const TANK_BARREL={pivot:[0,.13,1.05],maxUp:.62,maxDown:.1,muzzle:2.35};
function splitTankCannon(turret){
 const g=turret.geometry,pos=g.attributes.position,index=g.index;if(!index)return null;
 const body=[],barrel=[];
 for(let i=0;i<index.count;i+=3){const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2),front=Math.max(pos.getZ(a),pos.getZ(b),pos.getZ(c))>2;(front?barrel:body).push(a,b,c);}
 if(!barrel.length)return null;
 const make=(ids,offset)=>{const out=new THREE.BufferGeometry();for(const [name,attr] of Object.entries(g.attributes)){const size=attr.itemSize,arr=new attr.array.constructor(ids.length*size);ids.forEach((v,i)=>{for(let k=0;k<size;k++)arr[i*size+k]=attr.array[v*size+k];});out.setAttribute(name,new THREE.BufferAttribute(arr,size,attr.normalized));}if(offset)out.translate(...offset);return out;};
 turret.geometry=make(body);
 const pivot=new THREE.Group(),cannon=new THREE.Mesh(make(barrel,TANK_BARREL.pivot.map(v=>-v)),turret.material);cannon.castShadow=cannon.receiveShadow=true;
 pivot.position.set(...TANK_BARREL.pivot);pivot.rotation.order='XYZ';pivot.add(cannon);turret.add(pivot);return pivot;
}
// Switch 8a (fewer units) halves the allied army in the missions; read when the mission loads.
const fewerAllies=armyMission&&perfTradeoffs.fewerUnits,allyCount=n=>fewerAllies?Math.ceil(n/2):n;
function makeTanks(){for(let team=0;team<(armyMission?1:2);team++)for(let i=0;i<allyCount(armyMission?(mission2Mode?3:6):4);i++){
 const root=new THREE.Group(),hull=asset('tank_hull',team),turret=asset('tank_turret',team);hull.castShadow=turret.castShadow=true;hull.receiveShadow=turret.receiveShadow=true;root.add(hull);turret.position.y=1.52;root.add(turret);const stripe=new THREE.Mesh(new THREE.BoxGeometry(.8,.07,.4),team===0?teal:orange);stripe.position.set(0,.49,.3);turret.add(stripe);scene.add(root);const side=team===0?-1:1;root.position.set(side*(42+i*2.5),.1,[-2.8,2.8,-26.8,26.8][i]);root.rotation.y=team===0?Math.PI/2:-Math.PI/2;tanks.push({team,i,root,turret,barrel:splitTankCannon(turret),start:root.position.clone(),cooldown:1.1+i*.65+team*.6,speed:.5+rand()*.2});
 }}
function makeHelicopters(){for(let team=0;team<(armyMission?1:2);team++)for(let i=0;i<allyCount(armyMission?4:2);i++){
 const root=new THREE.Group(),body=asset('helicopter_body',team),rotor=asset('main_rotor',team),tail=asset('tail_rotor',team);root.add(body,rotor,tail);rotor.position.y=1.25;tail.position.set(.18,.85,-4.7);tail.rotation.z=Math.PI/2;body.castShadow=true;const stripe=new THREE.Mesh(new THREE.BoxGeometry(.06,.5,1.4),team===0?teal:orange);stripe.position.set(1,.0,0);root.add(stripe);scene.add(root);helicopters.push({team,i,root,rotor,tail,phase:team*Math.PI+i*.7,cooldown:2.0+team+i*1.5,previous:new THREE.Vector3()});
 }}
function makeTroops(){soldierCrowd=new InfantryCrowd(scene,soldierParts,soldierMotion,{characterModel:humanoidModel,viewer:()=>camera,perTeam:armyMission?SOLDIERS_PER_TEAM.map(allyCount):18,random:rand,uniformTeam:armyMission,requireTarget:armyMission,getTarget:s=>armyMission?allyTarget(new THREE.Vector3(s.x,1.5,s.z),s.i):robot?.combatUnit?.alive?robot.aimPoint(new THREE.Vector3(s.x,1.5,s.z),s.i):null,onShot:(from,to,team,soldier)=>{if(!armyMission&&!robot?.combatUnit?.alive)return;sfx.play('infantryGun',{at:from,volume:1});const collision=traceWorld(from,to,{allied:true});const end=collision?new THREE.Vector3(collision.point.x,collision.point.y,collision.point.z):to;tracers.push({from,to:end,life:.10});particles.push({kind:'flash',p:from.clone(),v:new THREE.Vector3(),life:.075,max:.075,size:.13,scale:1});if(collision?.section)physics.impact(end,.35,.25,collision.section,{source:soldier?.combatUnit?.id||'infantry'});if(collision?.unit===robot.combatUnit||armyMission&&collision?.unit?.kind==='robot'&&collision.unit.alive){damageRobotHit(collision,2.2,'infantry',false,team);emitParticle('spark',end,1,.7);}}});for(const s of soldierCrowd.soldiers)s.damageFlash=(seconds)=>soldierCrowd.damageFlash(s,seconds);if(armyMission){const crowd=soldierCrowd,resetCrowd=crowd.reset.bind(crowd);crowd.reset=()=>{resetCrowd();layoutAllies();};}troops.push(...soldierCrowd.soldiers);}
function addProps(){const cars=[];for(const b of layout.buildings){if(rand()>.55)cars.push({p:[b.x+6.3,.12,b.z+2],yaw:0,s:[.85,.85,.85]});}instanced(kit.parked_car.geometry,kit.parked_car.material,cars);
 const poles=[],arms=[],lamps=[];for(const x of [-24,0,24])for(const z of [-24,0,24])for(const s of [-1,1]){poles.push({p:[x+6.4*s,2.7,z+7],s:[.12,5.4,.12]});arms.push({p:[x+5.5*s,5.32,z+7],s:[1.9,.10,.10]});lamps.push({p:[x+4.7*s,5.2,z+7],s:[.6,.18,.36]});}instanced(unitBox,dark,poles);instanced(unitBox,dark,arms);instanced(unitBox,simple('#d8d2b1'),lamps);
 const blocks=[];for(const side of [-1,1])for(let i=0;i<5;i++)blocks.push({p:[side*8,.5,(i-2)*1.8],s:[.6,1,1.35],yaw:.1*side});if(!convoyMode)instanced(unitBox,simple('#7c8475'),blocks);
}
function addTerrain(){
 if(defenseMode)return;
 physics.addTerrainPyramid({x:50,z:39,height:3.8,slopeX:.6,slopeZ:.28});physics.addTerrainPyramid({x:-50,z:-39,height:3.2,slopeX:.55,slopeZ:.27});
 for(const sign of [-1,1]){const positions=[],colors=[],indices=[],xs=[];for(let x=43;x<=57;x++)xs.push(sign*x);const zs=[];for(let z=25;z<=53;z++)zs.push(sign*z);for(let j=0;j<zs.length;j++)for(let i=0;i<xs.length;i++){const x=xs[i],z=zs[j],y=terrainHeight(x,z);positions.push(x,y,z);const c=new THREE.Color(y>.5?'#849378':'#79887c');colors.push(c.r,c.g,c.b);if(i<xs.length-1&&j<zs.length-1){const n=j*xs.length+i;indices.push(n,n+xs.length,n+1,n+1,n+xs.length,n+xs.length+1);}}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();const o=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide,flatShading:true}));o.receiveShadow=true;scene.add(o);}
}
function bastionTest(){return evacuationReinforcement?.adapter.enabled?evacuationReinforcement.adapter:testingArena?.bastion?.enabled?testingArena.bastion:null;}
let traversalSections=null,traversalBoss=null,traversalCity=null;
function arenaSections(){const boss=bastionTest()?.boss;if(!boss||boss.dead)return physics.chunks;if(traversalBoss!==boss||traversalCity!==physics.chunks){traversalBoss=boss;traversalCity=physics.chunks;traversalSections=[...physics.chunks,...boss.sections];traversalSections.querySegment=(a,b,r)=>physics.chunks.querySegment(a,b,r).concat(boss.sections);}return traversalSections;}
function heroPlatforms(){
 const decks=bastionTest()?.boss.walkableDecks()||[];
 if(!convoyMode&&robot)decks.push(...robot.walkableDecks());
 for(const drone of activeRaiders()?.flightDrones||[]){
  if(drone.deck.isActive())decks.push(drone.deck);
 }
 // The DREADNOUGHT's upper hull is a walkable, moving deck (Combat Testing and City Liberation).
 const ship=activeRaiders()?.dreadnought;if(ship?.walkableDecks)decks.push(...ship.walkableDecks());
 for(const fleetShip of activeRaiders()?.dreadnoughts||[])decks.push(...fleetShip.walkableDecks());
 return decks;
}
// The Bastion's dropship does not track the player: it lands the Bastion facing the map wall furthest from the landing spot.
function furthestWallPoint(from){return furthestWall(from,mission1MovementBounds(0));}
function heroRobot(){return argus||(evacuationReinforcement?.adapter.enabled&&!evacuationReinforcement.adapter.boss.dead?evacuationReinforcement.adapter.boss:null)||activeRaiders()?.getTarget()||robot;}
// Mission 1: the allied tanks, soldiers and helicopters shoot the nearest enemy robot (the Walker, Bruisers, Drones, Ronin,
// Skitters) and the enemy shoots them back. Positions sit on the 24 m street grid around the Walker at the origin.
// The battle is 30% wider than the original layout; every position is spread out from the Walker and then moved to open
// street if it landed on a building.
const MISSION1_SPREAD=1.3;
function openSpot(x,z,taken=[],clear=7){
 const free=(px,pz)=>!layout.buildings.some(b=>!physics.buildings.get(b.id)?.collisionDisabled&&Math.abs(px-b.x)<clear&&Math.abs(pz-b.z)<clear)&&!taken.some(t=>Math.hypot(px-t.x,pz-t.z)<1.7);
 if(free(x,z))return{x,z};
 for(let r=1.5;r<=36;r+=1.5)for(let k=0;k<16;k++){const a=k/16*Math.PI*2+r,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;if(free(px,pz))return{x:px,z:pz};}
 return{x,z};
}
// Nine allied soldiers: five in the first crowd team, four in the second.
const SOLDIERS_PER_TEAM=mission2Mode?[3,2]:[5,4];
// The allied force stands in one line across the street south of the Walker, tanks spread evenly with soldiers between them.
const ALLY_ROW=Object.freeze({z:mission2Mode?MISSION2_ALLY_Z:50,halfWidth:54});
function alliedUnits(){return unitDamage?.units.filter(u=>u.alive&&u.shapes.length&&(u.kind==='tank'||u.kind==='helicopter'||u.kind==='infantry'))||[];}
function allyTarget(from,index=0){
 if(!unitDamage||!robot||!missionRaiders?.started)return null;
 let best=null,bestD=160*160;
 for(const u of unitDamage.units){if(!u.alive||u.kind!=='robot'||!u.shapes.length||u.dashPhased||u.hidden||u.entity===argus||u.entity?.dead||u.entity?.dying||u.entity?.spawned===false)continue;const c=u.shapes[0].center,d=(c.x-from.x)**2+(c.y-from.y)**2+(c.z-from.z)**2;if(d<bestD){best=u;bestD=d;}}
 if(!best)return null;
 if(best===robot.combatUnit)return robot.aimPoint(from,index);
 const c=best.shapes[0].center;return new THREE.Vector3(c.x,c.y,c.z);
}
function layoutAllies(){
 const soldiers=soldierCrowd?.soldiers||[],count=tanks.length+soldiers.length;if(!count)return;
 const tankSlots=new Set(tanks.map((_,k)=>Math.round((k+.5)*count/tanks.length-.5)));let nextTank=0,nextSoldier=0;
 for(let slot=0;slot<count;slot++){
  const x=count>1?-ALLY_ROW.halfWidth+slot*ALLY_ROW.halfWidth*2/(count-1):0;
  if((tankSlots.has(slot)||nextSoldier>=soldiers.length)&&nextTank<tanks.length){const t=tanks[nextTank++];t.root.position.set(x,.1,ALLY_ROW.z);t.root.rotation.y=Math.PI;t.start=t.root.position.clone();}
  else if(nextSoldier<soldiers.length){const s=soldiers[nextSoldier++];s.x=x;s.z=ALLY_ROW.z;s.stopDistance=Math.abs(x)+5;}
 }
}
function chooseTarget(team,from,heli=false){
 if(armyMission)return allyTarget(from,team+(heli?1:0));
 if(robot?.combatUnit?.alive)return robot.aimPoint(from,team+(heli?1:0));
 return null;

}
const particleUp=new THREE.Vector3(0,1,0);
function emitParticle(kind,pos,count,scale=1,direction=null){for(let i=0;i<count;i++){if(particles.length>340)particles.shift();const smoke=kind==='smoke';particles.push({kind,p:pos.clone(),v:new THREE.Vector3((rand()-.5)*(smoke?2:7),smoke?1.3+rand()*2:rand()*5,(rand()-.5)*(smoke?2:7)).addScaledVector(direction||particleUp, direction?4+rand()*7:0),life:smoke?2+rand()*1.2:.30+rand()*.4,max:smoke?3.2:.7,size:smoke?.45+rand()*.55:.07+rand()*.10,scale});}}
function visibleBossHealthUnit(){
 const miniBoss=missionRaiders?.miniBossActive?missionRaiders.miniBoss:null;
 const armyRonin=armyMission&&robot.dead&&missionRaiders?.ronin?.spawned&&missionRaiders.ronin.combatUnit?.alive?missionRaiders.ronin:null;
 const boss=argus||bastionTest()?.boss||(testingArena?.pyroclast?.spawned?testingArena.pyroclast:null)||(testingArena?.titan?.spawned?testingArena.titan:null)||(testingArena?.dreadnought?.spawned?testingArena.dreadnought:null)||miniBoss||armyRonin||(mission3Mode&&missionRaiders?.bossHud?missionRaiders.bossHud():null)||(mission2Mode&&missionRaiders?.fleetHud?missionRaiders.fleetHud():null)||robot;
 return document.querySelector('.boss-health-hud')?.hidden?null:boss?.combatUnit||null;
}
function registerUnits(){unitDamage=new UnitDamage(disableUnit,(unit,damage,point,part,npc)=>{if(defenseMode&&unit===missionRaiders?.relay)missionRaiders.flashRelay();if(unit.kind==='civilian')unit.entity.silhouetteHitUntil=simTime+.9;const section=unit===robot.combatUnit?robot.lastWeaponHitPart:part;
 enemyDamageFlash.hit(unit,damage,section,{npc});
 if(unit.kind==='robot')armorWear.hit(unit,section,point);});unitDamage.onCritical=(u,p,part,mult)=>{juice.markWeak();criticalFx.burst(p,mult,{boss:u===visibleBossHealthUnit()});};unitDamage.canDamage=(u,p)=>{if(openingTitle?.active&&(u===missionRaiders?.relay||u===robot.combatUnit&&robot.weapon.bursts===0))return false;if(ninja?.smoke.protectsUnit(u)){ninja.smoke.absorb();return false;}return true;};for(const t of tanks)unitDamage.add('tank-'+t.team+'-'+t.i,'tank',t,armyMission?420:undefined);for(const h of helicopters)unitDamage.add('helicopter-'+h.team+'-'+h.i,'helicopter',h,armyMission?320:undefined);for(const t of troops)unitDamage.add('infantry-'+t.team+'-'+t.i,'infantry',t,armyMission?60:undefined);unitDamage.add('siege-walker','robot',robot,robot.weapons.maxHealth);refreshUnitShapes();}
function refreshUnitShapes(){if(!unitDamage)return;for(const u of unitDamage.units){if((defenseMode||liberationMode||mission2Mode)&&u===robot.combatUnit&&!robot.root.visible){u.shapes=[];continue;}if(testingArena&&u===robot.combatUnit&&!testingArena.walkerEnabled){u.shapes=[];continue;}if(u.hidden&&u.kind!=='robot'){u.shapes=[];continue;}if(u.entity.evac)continue;if(u.kind==='orb')continue;const e=u.entity,old=u.shapes;let next=[];if(u.kind==='robot')next=robot.shapes();else if(u.kind==='infantry'){const crouched=e.clip.includes('Crouch'),height=(crouched?(e.character?1.64:1.47):1.86)*e.scale;if(e.disabled)next=[{center:{x:e.x,y:.30,z:e.z+(e.team===0?1:-1)*.65},half:{x:.38,y:.30,z:1.0},rotation:{x:0,y:0,z:0,w:1}}];else next=[{center:{x:e.x,y:e.y+height/2,z:e.z},half:{x:.32*e.scale,y:height/2,z:.48*e.scale},rotation:{x:0,y:Math.sin((e.team===0?1:-1)*Math.PI/4),z:0,w:Math.cos(Math.PI/4)}}];}else{e.root.updateWorldMatrix(true,false);const box=(x,y,z,half)=>{const c=e.root.localToWorld(shapeOffset.set(x,y,z));return{center:{x:c.x,y:c.y,z:c.z},half,rotation:{x:e.root.quaternion.x,y:e.root.quaternion.y,z:e.root.quaternion.z,w:e.root.quaternion.w}};};next=u.kind==='tank'?[box(0,1.05,0,TANK_SHAPE_HALF)]:[box(0,.10,.1,HELI_BODY_HALF),box(0,.55,-3.8,HELI_TAIL_HALF)];}next.forEach((shape,i)=>{const previous=shape.part?old.find(s=>(s.colliderId||s.part)===(shape.colliderId||shape.part)):old[i];shape.previousCenter=u.dashSweep?.[i]||previous?.center||shape.center;});u.shapes=next;}}
// A shot-down helicopter blows up, throws its main and tail rotors as spinning debris, tumbles down trailing fire and
// smoke, and explodes again when it hits the ground.
// Destroyed tanks and helicopters used to stay for the rest of the mission: smoking, drawn, collidable and simulated. After a while they are
// removed (hull, wreck body, loose parts, hit boxes) like the robot wrecks are.
const WRECK_CLEANUP_SECONDS=25;
function cleanupWreck(u){
 const e=u.entity;e.cleaned=true;u.hidden=true;u.shapes=[];e.root.visible=false;
 if(e.wreck){physics.removeWreck(e.wreck);e.wreck=null;}
 for(const d of e.debris||[]){d.mesh.visible=false;physics.removeWreck(d.body);}
}
function explodeTank(t){
 // A destroyed tank blows up: fireball, sparks, smoke, a shockwave flash and a crunch, leaving a charred hull behind.
 const origin=t.root.position.clone().add(new THREE.Vector3(0,1,0));
 robotDeathEffects.explode(origin,{large:true});emitParticle('spark',origin,28,2);emitParticle('smoke',origin,12,1.5);
 particles.push({kind:'flash',p:origin.clone(),v:new THREE.Vector3(),life:.4,max:.4,size:7,scale:1});
 sfx.play('explosionCrunch',{at:origin,volume:1.2,rate:.8});
}
function crashHelicopter(h){
 h.crashed=false;h.fireTimer=0;h.debris=[];
 const origin=h.root.position.clone().add(new THREE.Vector3(0,.5,0));
 robotDeathEffects.explode(origin,{large:true,secondary:true});emitParticle('spark',origin,36,2.2);emitParticle('smoke',origin,14,1.6);
 particles.push({kind:'flash',p:origin.clone(),v:new THREE.Vector3(),life:.45,max:.45,size:8,scale:1});
 h.root.updateMatrixWorld(true);
 for(const [part,size,speed] of [[h.rotor,[6,.2,.7],9],[h.tail,[.25,1.4,.25],7]]){
  const pos=new THREE.Vector3(),quat=new THREE.Quaternion();part.getWorldPosition(pos);part.getWorldQuaternion(quat);
  scene.attach(part);
  const body=physics.addWreck({position:pos,quaternion:quat,size,mass:240});
  body.velocity.set((rand()-.5)*speed*1.8,5+rand()*6,(rand()-.5)*speed*1.8);body.angularVelocity.set(rand()*10-5,rand()*16-8,rand()*10-5);
  h.debris.push({mesh:part,body});
 }
 h.wreck.velocity.set((rand()-.5)*7,2,(rand()-.5)*7);h.wreck.angularVelocity.set((rand()-.5)*3,(rand()-.5)*3,(rand()-.5)*5);
}
function restoreHelicopterParts(h){
 for(const d of h.debris||[]){d.mesh.visible=true;h.root.add(d.mesh);}h.debris=[];h.crashed=false;
 h.rotor.position.set(0,1.25,0);h.rotor.rotation.set(0,0,0);h.tail.position.set(.18,.85,-4.7);h.tail.rotation.set(0,0,Math.PI/2);
}
function charUnit(root,restore=false){root.traverse(o=>{if(!o.isMesh)return;if(restore&&o.userData.originalCombatMaterial){o.material.dispose();o.material=o.userData.originalCombatMaterial;delete o.userData.originalCombatMaterial;}else if(!restore&&!o.userData.originalCombatMaterial){o.userData.originalCombatMaterial=o.material;o.material=o.material.clone();o.material.color.multiplyScalar(.25);}});}
function disableUnit(unit,point){missionHealth?.dropFor(unit);if(missionStats&&(unit.kind==='robot'||unit.entity===evacuationReinforcement?.adapter.boss))missionStats.kill(unit);if(unit.entity===evacuationReinforcement?.adapter.boss){unit.entity.defeat();return;}if(argus?.disable(unit)||convoy?.disable(unit)||testingArena?.disable(unit)||evacuation?.disable(unit)||missionRaiders?.disable(unit)||practiceArena?.disable(unit))return;if(unit.kind==='robot'){robot.destroy();evacuation?.endEvacuation();feed(evacuation?'Siege Walker destroyed · Chinook withdrawing.':liberationMode||defenseMode?'Siege Walker defeated.':mission1Mode?'Siege Walker defeated. Watch for reinforcements.':'Siege Walker weapons destroyed. Both divisions hold fire.');return;}const e=unit.entity;if(unit.kind==='infantry')soldierCrowd.disable(e);else{charUnit(e.root);e.smokeTimer=0;e.deadAt=simTime;e.cleaned=false;if(unit.kind==='tank')explodeTank(e);if(unit.kind==='helicopter'){e.returning=null;e.root.visible=true;e.wreck=physics.addWreck({position:e.root.position,quaternion:e.root.quaternion,size:[2.0,1.6,4.2],mass:2800});crashHelicopter(e);}}feed(unit.kind.toUpperCase()+' disabled.');}
// Feedback-only hit proxies; hero health/death and movement remain owned by their existing controllers.
const playerHitProxies=new WeakMap();
function playerHitTargets(){const h=ferro?.active?ferro:runner?.active?runner:ninja?.active?ninja:hero?.active?hero:lux?.active?lux:portalHero?.active?portalHero:null;if(!h||h.enabled===false||h.dash?.active||h.motion?.dash)return[];h.root.updateWorldMatrix(true,false);const center=h.root.localToWorld(new THREE.Vector3(0,1.3,0));let u=playerHitProxies.get(h);if(!u){u={id:'controlled-'+(h===ferro?'ferro':h===runner?'volt':h===hero?'violet':h===lux?'lux':h===portalHero?'rift':'kage'),kind:'hero',entity:h,alive:true,shapes:[],time:-1};playerHitProxies.set(h,u);}const old=u.shapes[0];let previous=old?.previousCenter||center;if(u.time!==simTime){previous=old?.center||center;u.time=simTime;}if(new THREE.Vector3().copy(previous).distanceTo(center)>8)previous=center;u.shapes=[{center,previousCenter:previous,half:{x:.55,y:1.1,z:.5},rotation:h.root.quaternion.clone()}];return[u];}
function playerBlastFeedback(point,radius,power,direct=null){
 for(const u of playerHitTargets()){
  if(mochi?.protects(u))continue;
  const s=u.shapes[0],directHit=u.entity===direct?.entity;
  if(!directHit&&segmentBoxFraction(point,point,s.center,s.half,s.rotation,radius)===null)continue;
  const delta=s.center.clone().sub(new THREE.Vector3().copy(point));
  const start=new THREE.Vector3().copy(point).addScaledVector(delta.clone().normalize(),.04);
  if(!directHit&&traceImpact(start,s.center,{sections:physics.chunks.filter(c=>c.state==='intact'),ground:false,radius:0}))continue;
  const damage=directHit?power:power*.65*Math.max(0,1-Math.max(0,delta.length()-Math.max(s.half.x,s.half.y,s.half.z))/radius);
  if(damage>0&&!absorbDirectionalBarrier(u.entity,point,s.center,damage))u.entity.receiveEyeHit(point,damage);
 }
}
function argusOwner(owner){return owner==='argus'||!!owner?.startsWith('argus-');}
function traceWorld(from,to,{radius=0,owner=null,moving=false,allied=false,includeMissiles=true,livingOnly=false,ignoreEnemies=false,skipUnits=null,includeVoltOrb=false,extraTargets=NO_TARGETS}={}){const targets=traceTargetScratch;targets.length=0;for(const u of unitDamage?.units||[])if((!livingOnly||u.alive)&&!skipUnits?.has(u)&&(!argusOwner(owner)||u.kind!=='robot')&&(!ignoreEnemies||u.kind!=='robot')&&(!allied||u.kind==='robot'))targets.push(u);if(owner==='siege-walker'||argusOwner(owner))for(const u of playerHitTargets())targets.push(u);for(const u of extraTargets)targets.push(u);const hit=traceImpact(from,to,{sections:physics.chunks,targets,ignoreUnit:owner,radius,movingTargets:moving}),terrain=traceTerrain(from,to,radius);let nearest=terrain&&(!hit||terrain.t<hit.t)?terrain:hit;const orb=!owner||!owner.startsWith('siege-walker')&&!owner.startsWith('evac-raider')&&!argusOwner(owner)?bastionTest()?.boss.projectiles.trace(from,to,radius):null;if(orb&&(!nearest||orb.t<nearest.t))nearest=orb;const missile=includeMissiles?robotMissiles?.trace(from,to,radius):null;if(missile&&(!nearest||missile.t<nearest.t))nearest=missile;const bunkerMissile=mission2Mode?missionRaiders?.traceMissile(from,to,radius):null;if(bunkerMissile&&(!nearest||bunkerMissile.t<nearest.t))nearest=bunkerMissile;const friendly=includeVoltOrb?runner?.storm?.trace(from,to,radius):null;if(friendly&&(!nearest||friendly.t<nearest.t))nearest=friendly;if(owner==='siege-walker'||owner?.startsWith('evac-raider')||argusOwner(owner))nearest=mochi?.blockTrace(from,to,nearest,radius)||nearest;const bunkerShield=mission2Mode?missionRaiders?.traceBunkerShield(from,to,radius):null;if(moving&&bunkerShield&&(!nearest||bunkerShield.t<nearest.t))missionRaiders.hitBunkerShield(bunkerShield.point,.85);return nearest;}
// The Mission 2 heavy missile as a target for the Vampire's attacks (claw, harpoon, lunge, latch, bite, tag). It reads as a robot with one
// box around the warhead; damage goes straight to the missile and nothing about it (speed, route) is touched, so latching never slows it.
const vampireMissileTargets=new Map();
function vampireUnits(){
 const base=unitDamage.units,live=mission2Mode?(missionRaiders?.missiles||[]).filter(m=>m.alive):null;
 if(!live?.length)return base;
 const extra=[];
 for(const missile of live){let target=vampireMissileTargets.get(missile.id);if(!target){target={id:missile.id,kind:'robot',hidden:false,missile,get alive(){return this.missile.alive;},get shapes(){const m=this.missile,center=m.position.clone().addScaledVector(m.direction,4*(m.scale||1)),r=Math.max(3.2,m.radius*3);return[{part:'missile',center,half:{x:r,y:r,z:r}}];}};vampireMissileTargets.set(missile.id,target);}else target.missile=missile;extra.push(target);}
 return base.concat(extra);
}
function hurtAnyMissile(m,power,hero='other'){return m?.id?.startsWith('mission2-bunker-missile-')?missionRaiders?.hurtMissile(m,power):robotMissiles.hurt(m,power,hero);}
function raiderHeroTargets(){const units=baseRaiderHeroTargets(),clones=ninja?.legion?.units?.()||[];return clones.length?[...units,...clones]:units;}
// Shadow Legion clones join the hero targets above: enemies attack them like heroes (they cannot be hurt).
function baseRaiderHeroTargets(){
 if(testingArena)return testingArena.heroUnits();
 const heroes=[runner,hero,solara,portalHero,mochi,ninja,prism,axo,ember];if(lux)heroes.push(lux);if(vampire)heroes.push(vampire);if(ferro)heroes.push(ferro);
 if(evacuation)return evacuation.heroUnits(heroes);
 if(armyMission)return[...districtHeroUnits(missionHeroTargets,heroes),...alliedUnits()];
 return mission1Mode?districtHeroUnits(missionHeroTargets,heroes):[];
}
let defenseUpgradePanel=null;
function closeDefenseUpgrade(){
 defenseUpgradePanel?.remove();
 defenseUpgradePanel=null;
 hero?.player?.clear();portalHero?.player?.clear();lux?.player.clear();vampire?.player.clear();ferro?.player.clear();runner?.clearInput();ninja?.clearInput();keys.clear();
}
function openDefenseUpgrade(mission){
 const panel=document.createElement('dialog');
 panel.className='evac-briefing defense-upgrade';
 panel.setAttribute('aria-labelledby','defense-upgrade-title');
 panel.innerHTML='<div class="evac-briefing-inner"><h2 id="defense-upgrade-title">Choose an upgrade</h2><p data-upgrade-countdown hidden></p><div class="defense-upgrade-options"></div></div>';
 const choices=panel.querySelector('.defense-upgrade-options');
 const heroId=roster.has('volt')?'volt':roster.has('ninja')?'ninja':roster.has('violet')?'violet':null;
 for(const option of DEFENSE_UPGRADES){
  if(option.hero&&option.hero!==heroId)continue;
  const button=document.createElement('button');
  button.innerHTML='<strong>'+option.title+'</strong><span>'+option.detail+'</span>';
  button.disabled=mission.upgrades.has(option.id);
  if(button.disabled)button.append(' · Equipped');
  button.onclick=()=>{
   if(!mission.chooseUpgrade(option.id,heroId))return;
   closeDefenseUpgrade();
   feed(option.title+' selected.');
   if(runner?.active)runner.requestMouseLock();
   if(ninja?.active)ninja.requestLock();if(hero?.active)hero.player.lock();if(portalHero?.active)portalHero.player.lock();if(lux?.active)lux.player.lock();if(vampire?.active)vampire.player.lock();if(ferro?.active)ferro.player.lock();
   defenseStatus(mission);
  };
  choices.append(button);
 }
 const skip=document.createElement('button');
 skip.textContent='Skip upgrade';
 skip.onclick=()=>{
  mission.upgradePending=false;
  closeDefenseUpgrade();
  if(runner?.active)runner.requestMouseLock();
  if(ninja?.active)ninja.requestLock();if(hero?.active)hero.player.lock();if(portalHero?.active)portalHero.player.lock();if(lux?.active)lux.player.lock();if(vampire?.active)vampire.player.lock();if(ferro?.active)ferro.player.lock();
 };
 choices.append(skip);
 panel.addEventListener('cancel',event=>{event.preventDefault();skip.click();});
 document.querySelector('.viewer').append(panel);
 defenseUpgradePanel=panel;
 hero?.player?.clear();portalHero?.player?.clear();lux?.player.clear();vampire?.player.clear();ferro?.player.clear();runner?.clearInput();ninja?.clearInput();keys.clear();
 if(document.pointerLockElement)document.exitPointerLock();
 panel.showModal();
}
function setRocketBars(hud,text,hp,takeoff){
 let ui=hud._ui;
 if(!ui){
  hud.textContent='';hud.classList.add('rocket-hud');
  const mk=(cls,label)=>{const row=document.createElement('div');row.className='rocket-bar '+cls;const l=document.createElement('span');l.textContent=label;const track=document.createElement('div');track.className='rocket-track';track.setAttribute('role','progressbar');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');const fill=document.createElement('i');track.appendChild(fill);row.append(l,track);return {row,fill,track};};
  const title=document.createElement('div');title.className='rocket-title';
  ui=hud._ui={title,hp:mk('rocket-hp','HULL'),takeoff:mk('rocket-takeoff','LAUNCH')};
  ui.hp.track.setAttribute('aria-label','Evac rocket health');ui.takeoff.track.setAttribute('aria-label','Evac rocket takeoff progress');
  hud.append(title,ui.hp.row,ui.takeoff.row);
 }
 if(ui.title.textContent!==text)ui.title.textContent=text;
 ui.hp.row.hidden=ui.takeoff.row.hidden=hp===null;
 if(hp!==null){
  const h=Math.round(hp*100),t=Math.round(Math.min(1,takeoff)*100);
  ui.hp.fill.style.width=h+'%';ui.hp.track.setAttribute('aria-valuenow',h);ui.hp.row.classList.toggle('is-low',hp<.3);
  ui.takeoff.fill.style.width=(Math.min(1,takeoff)*100).toFixed(2)+'%';ui.takeoff.track.setAttribute('aria-valuenow',t);
 }
}
let titanBars=null,dreadBars=null;
function defenseStatus(mission){
 const hud=$('defense-hud'),timer=$('defense-countdown');
 if(mission4Mode){titanBars??=new TitanBars(document.querySelector('.viewer')||document.body);titanBars.update(mission.stage==='fight'||mission.stage==='titans'?(mission.titans||[]).slice(0,mission.activeTitanCount||0):[]);}
 hud.hidden=false;
 const custom=mission.hud?.();
 const state=mission.phase==='waiting'?'Preparing':mission.phase==='launching'?(mission.launchElapsed<EVAC_ROCKET.ignition?'Thrusters igniting':'Liftoff'):'Wave '+mission.wave+' / 3';
 const text=custom?custom.text:mission.phase==='reinforcements'
  ?'ROCKET CLEAR · '+(mission.victoryRemaining!==null?'BASTION DEFEATED':evacuationReinforcement?.adapter.enabled?'DEFEAT THE BASTION':'BASTION INBOUND')
  :'EVAC ROCKET · '+state;
 const rocketBars=mission.phase!=='reinforcements'&&mission.relay&&mission.relay.maxHealth>0;
 const walkerHP=mission.wave===3&&mission.walker?.combatUnit?1-Math.max(0,mission.walker.combatUnit.health)/mission.walker.combatUnit.maxHealth:0;
 const takeoff=custom?.takeoff!==undefined?custom.takeoff:mission.phase==='launching'?1:Math.min(.99,((mission.wave||1)-1)/3+(mission.wave===3?walkerHP/3:0));
 setRocketBars(hud,text,rocketBars?Math.max(0,mission.relay.health/mission.relay.maxHealth):null,takeoff);
 timer.hidden=mission.ended||(custom?!custom.countdown:mission.remaining<=0);
 const countdown=custom?custom.countdown:mission.nextWaveLabel+' in '+Math.ceil(mission.remaining)+'s';
 if(timer.textContent!==countdown)timer.textContent=countdown;
 const bossHUD=document.querySelector('.boss-health-hud');
 const bastion=evacuationReinforcement?.adapter.enabled;
 const walkerPresent=mission.wave===3&&!mission.walker.dead&&mission.walker.root.visible;
 document.querySelector('.robot-readout').hidden=!walkerPresent;
 bossHUD.hidden=mission.phase==='reinforcements'?!bastion:!walkerPresent;
 if(custom){bossHUD.hidden=true;document.querySelector('.robot-readout').hidden=true;}
 const bossLabel=bastion?'THE BASTION':'SIEGE WALKER · WEAPONS';
 if(bossHUD.querySelector('b').textContent!==bossLabel)bossHUD.querySelector('b').textContent=bossLabel;
 if(mission.upgradePending&&!defenseUpgradePanel)openDefenseUpgrade(mission);
 else if(!mission.upgradePending&&defenseUpgradePanel)closeDefenseUpgrade();
 const modalTimer=defenseUpgradePanel?.querySelector('[data-upgrade-countdown]');
 if(modalTimer&&mission.phase==='intermission'){
  modalTimer.hidden=false;
  if(modalTimer.textContent!==countdown)modalTimer.textContent=countdown;
 }
}
function defenseResult(won){
 // Mission 4 won: the same mission report as the other missions (it banks the points and completes the mission).
 if(won&&mission4Mode&&missionStats?.active&&missionReport){
  hero?.player?.exit();portalHero?.player?.exit();lux?.player.exit();vampire?.player.exit();ferro?.player.exit();runner?.exit();ninja?.exit();
  missionCompleted();missionReportDue();return;
 }
 if(won&&mission4Mode)new LoadoutStore().completeMission(4);
 sfx.play(won?'missionVictory':'missionDefeat',{priority:true});
 if(!won)robotDeathEffects.explode(new THREE.Vector3(RELAY.x,6,RELAY.z),{large:true});
 hero?.player?.exit();portalHero?.player?.exit();lux?.player.exit();vampire?.player.exit();ferro?.player.exit();runner?.exit();ninja?.exit();
 const panel=document.createElement('dialog');
 panel.id='defense-result';panel.className='evac-briefing';
 panel.innerHTML='<div class="evac-briefing-inner"><h2>'+(won?'Evacuation secured':'Evacuation rocket destroyed')+'</h2><p>'+(won?'The rocket escaped and the Bastion was defeated.':'The evacuation rocket was lost before it cleared the city.')+'</p><button>Play again</button></div>';
 document.querySelector('.viewer').append(panel);
 panel.addEventListener('cancel',e=>e.preventDefault());
 panel.querySelector('button').onclick=()=>{
  if(won){location.reload();return;}
  panel.close();
  setView('overview');
  evacuationBriefing.open('choose');
  menuMusic.start();
  resetDistrict();
 };
 panel.showModal();
}
function districtVisible(a,b){
 return !traceImpact(a,b,{sections:physics.chunks,ground:false})&&!traceTerrain(a,b);
}
// Climbable building boxes for wall-crawling enemies: axis-aligned bounds of each building's intact sections
// and its roof (top of the highest intact slab), cached for a second of simulation time.
let buildingBoxCache=null,buildingBoxTime=-Infinity;
function climbableBuildingBoxes(){
 if(buildingBoxCache&&simTime-buildingBoxTime<1)return buildingBoxCache;
 buildingBoxTime=simTime;buildingBoxCache=[];
 for(const [id,record]of physics?.buildings||[]){
  if(id===ARCOLOGY.id)continue; // overhanging decks and stairs are not a climbable box
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,top=-Infinity,slabTop=-Infinity,bottom=Infinity,count=0;
  for(const c of record.chunks){if(c.state!=='intact'||c.hasDetached||c.collisionDisabled||c.hidden)continue;const p=c.body.position,yaw=c.yaw||0,cos=Math.abs(Math.cos(yaw)),sin=Math.abs(Math.sin(yaw)),ex=c.size[0]/2*cos+c.size[2]/2*sin,ez=c.size[0]/2*sin+c.size[2]/2*cos;
   minX=Math.min(minX,p.x-ex);maxX=Math.max(maxX,p.x+ex);minZ=Math.min(minZ,p.z-ez);maxZ=Math.max(maxZ,p.z+ez);top=Math.max(top,p.y+c.size[1]/2);bottom=Math.min(bottom,p.y-c.size[1]/2);if(c.type==='slab')slabTop=Math.max(slabTop,p.y+c.size[1]/2);count++;}
  if(count&&top-bottom>3)buildingBoxCache.push({id,minX,maxX,minZ,maxZ,top:Number.isFinite(slabTop)?slabTop:top,bottom});
 }
 return buildingBoxCache;
}
function isRooftopHero(unit){
 const feet=unit.entity?.root?.position;
 if(!feet||feet.y<terrainHeight(feet.x,feet.z)+2.6)return false;
 const from=feet.clone().addScaledVector(new THREE.Vector3(0,1,0),.12),to=feet.clone();
 to.y-=4;
 const sections=physics.chunks.querySegment(from,to,0).filter(c=>c.type==='slab'&&c.state==='intact'&&!c.hasDetached);
 return !!traceImpact(from,to,{sections,ground:false,radius:0});
}
function walkerAware(unit){
 return unit.kind!=='hero'||robot.isAlertedTo(unit.entity)||inFrontOfEnemy(robot.root,unit.shapes[0]?.center);
}
function missionWalkerTargets(weapon='beam'){
 if(armyMission&&!missionRaiders?.started&&!openingTitle?.active)return [];
 const origin=robot.root.position.clone().add(new THREE.Vector3(0,18,0));
 if(openingTitle?.active){
  if(openingTitle.time<TITLE_WALK_SECONDS)return [];
  const targets=raiderHeroTargets();
  const violet=targets.find(u=>u.entity===hero);
  return robot.weapon.bursts===0&&violet?[violet]:targets;
 }
 if(defenseMode){
  const player=controlledHero();
  const nearbyPlayer=player&&(robot.isAlertedTo(player)||inFrontOfEnemy(robot.root,player.root.position));
  return missionRaiders.walkerTargets(origin,EVACUATION_CONFIG.walkerTargetRange,weapon,nearbyPlayer?player.root.position:null,weapon==='plasma'?WALKER_SNIPER.range:undefined,walkerAware);
 }
 return raiderHeroTargets().filter(walkerAware).filter(u=>origin.distanceTo(u.shapes[0].center)<=(weapon==='plasma'?WALKER_SNIPER.range:EVACUATION_CONFIG.walkerTargetRange)&&districtVisible(origin,u.shapes[0].center));
}
let lastGrandExplosion=-9;
// The finale for the biggest machines (Siege Walker, Bastion): a stack of large blasts at staggered heights, a flash, a
// column of sparks and smoke, screen shake and a deep crunch. Guarded so overlapping death calls fire it once.
// Bias the collapse toward a standing facade within a few strides of
// the current course. Never spin a disabled Walker around to chase a tower.
function fallTargetBuilding(from,forward){
 let best=null,bestScore=-Infinity;
 for(const b of layout.buildings){
  const dx=b.x-from.x,dz=b.z-from.z,d=Math.hypot(dx,dz),radius=(b.footprint||12)/2;
  const tower=physics.buildings.get(b.id);
  if(!tower||tower.collisionDisabled||!(b.floors>=5)||d<6||d-radius>41)continue;
  const facing=(forward.x*dx+forward.z*dz)/d;
  if(facing<.32)continue;
  const score=30*facing+Math.min(12,b.floors)-.7*Math.abs(d-radius-26);
  if(score>bestScore){bestScore=score;best={x:b.x,z:b.z,id:b.id,floors:b.floors,radius};}
 }
 return best;
}
// The Walker lands on its target: a rolling dust wall, flung sparks, a flash and a hard camera shake.
function walkerBuildingImpact(t,contact){
 const at=contact.clone();
 for(let i=0;i<7;i++){const a=i/7*Math.PI*2,q=at.clone().add(new THREE.Vector3(Math.cos(a)*t.radius,-at.y+2+(i%3)*3,Math.sin(a)*t.radius));setTimeout(()=>{emitParticle('smoke',q,22,5);emitParticle('spark',q,14,3);},i*90);}
 emitParticle('smoke',at,40,7);emitParticle('spark',at,50,4);
 particles.push({kind:'flash',p:at.clone(),v:new THREE.Vector3(),life:.6,max:.6,size:30,scale:1});
 juice.trauma?.(.9);juice.ring?.(2.2);feed('The Siege Walker crashes into '+t.id+'.');
}
function grandExplosion(point){
 if(simTime-lastGrandExplosion<2)return;lastGrandExplosion=simTime;
 for(let i=0;i<5;i++){const a=i/5*Math.PI*2,q=point.clone().add(new THREE.Vector3(Math.cos(a)*(i?7:0),(i%3)*3.5-1,Math.sin(a)*(i?7:0)));setTimeout(()=>{robotDeathEffects.explode(q,{large:true});emitParticle('spark',q,30,3);emitParticle('smoke',q,16,4);},i*140);}
 emitParticle('spark',point,70,4);emitParticle('smoke',point,32,6);
 particles.push({kind:'flash',p:point.clone(),v:new THREE.Vector3(),life:.7,max:.7,size:24,scale:1});
 if(point.distanceTo(camera.position)<220)droneImpactShake=Math.max(droneImpactShake,1.2);
 sfx.play('lowFrequency_explosion',{at:point,volume:1.6,rate:.7});sfx.play('explosionCrunch',{at:point,volume:1.5,rate:.6});
}
function bastionDeathBlast(point,options){
 robotDeathEffects.explode(point,options);if(options.large&&options.ground&&!options.secondary)grandExplosion(point);
 emitParticle('spark',point,options.ground?36:18,options.ground?3:1.7);
 if(options.ground){
  emitParticle('smoke',point,24,5);
  if(point.distanceTo(camera.position)<120)droneImpactShake=Math.max(droneImpactShake,.85);
 }
}
function registerRobotWreck(wreck){
 if(wreck.smoke!==false)robotDeathEffects.part(wreck);
 physics.trackRobotWreck(wreck.body,()=>{
  robotDeathEffects.removePart(wreck.body);
  wreck.group?.removeFromParent();
 },{grounded:wreck.grounded});
}
function droneCombatOptions(){
 return {
  physics,particle:emitParticle,audio:()=>runner?.feedback.audio,groundHeight:terrainHeight,
  visible:(a,b)=>defenseMode?districtVisible(a,b):!traceImpact(a,b,{sections:physics.chunks,ground:false}),
  roof:(a,b)=>traceImpact(a,b,{sections:physics.chunks,ground:false})?.point,
  trace:traceDroneRound,redirect:(p,a,b)=>portalHero?.redirect(p,a,b),
  onRoundHit:droneRoundHit,onWreck:registerRobotWreck,
  onRemoveSmoke:body=>robotDeathEffects.removePart(body),
  burst:(p,scale,air)=>missileExplosions.burst(p,{scale,air}),
  cameraImpact:(p,speed)=>{if(p.distanceTo(camera.position)<52)droneImpactShake=Math.min(1,speed*.056);}
 };
}
function traceDroneRound(a,b,_owner,radius){
 const active=controlledHero();
 const targets=raiderHeroTargets().filter(u=>u.entity!==active).concat(playerHitTargets());
 if(defenseMode&&missionRaiders?.relay.alive)targets.push(missionRaiders.relay);
 let hit=traceImpact(a,b,{sections:physics.chunks,targets,radius,movingTargets:true});
 {const blocked=shipBlock(a,b,radius,null);if(blocked&&(!hit||blocked.t<hit.t))hit=blocked;}
 const terrain=traceTerrain(a,b,radius);
 if(terrain&&(!hit||terrain.t<hit.t))hit=terrain;
 for(const barrier of hero?.barriers()||[]){
  const shield=shieldBeamIntersection(a,b,barrier,radius);
  if(shield&&(!hit||shield.t<hit.t))hit={kind:'shield',barrier,...shield};
 }
 return mochi?.blockTrace(a,b,hit,radius)||hit;
}
function shipBlock(a,b,radius,owner){
 if(!mission2Mode||!unitDamage||owner?.startsWith?.('evac-raider-dreadnought'))return null;
 const ships=unitDamage.units.filter(u=>u.alive&&u.id.startsWith('evac-raider-dreadnought')&&u.shapes?.length);
 const hit=ships.length?traceImpact(a,b,{targets:ships,radius,ground:false}):null;
 return hit?{kind:'ally-robot',point:hit.point,t:hit.t}:null;
}
function droneRoundHit(hit,power,from){
 const point=new THREE.Vector3().copy(hit.point);
 if(hit.barrier)hit.barrier.onHit?.(point,power);
 else if(defenseMode&&hit.unit===missionRaiders?.relay)unitDamage.hurt(hit.unit,power,point);
 else if(hit.unit?.alive&&unitDamage.canDamage(hit.unit,point))hit.unit.entity.receiveEyeHit?.(point,power,undefined,from);
 if(hit.section)physics.damageChunk(hit.section,power*.12,{source:'combat-drone'});
 // Machine-gun impacts need to read at a distance: a bright flash, a spray of sparks and a puff of dust at every hit.
 emitParticle('spark',point,9,1.2);
 particles.push({kind:'flash',p:point.clone(),v:new THREE.Vector3(),life:.13,max:.13,size:2.6,scale:1});
 if(rand()<.35)emitParticle('smoke',point,1,.45);
}
function traceVioletBarrier(a,b,hit,radius){
 for(const barrier of hero?.barriers()||[]){
  const shield=frontBarrierHit(a,b,barrier,radius);
  if(shield&&(!hit||shield.t<hit.t))hit={kind:'shield',...shield};
 }
 return hit;
}
// The Bastion fires only at the player: its shots pass through allied heroes, soldiers and vehicles.
function bastionOnlyPlayerTargets(){const me=controlledHero();return[...playerHitTargets(),...raiderHeroTargets().filter(u=>me&&u.entity===me)];}
function traceRaiderProjectile(a,b,owner,radius=RAIDER_COMBAT.projectileRadius){
 let hit=traceImpact(a,b,{sections:physics.chunks,targets:owner==='bastion'?bastionOnlyPlayerTargets():[...unitDamage.units.filter(u=>u.alive&&!u.id.startsWith('evac-raider')&&(!mission1Mode||!u.id.startsWith('combat-drone-'))&&(!(evacuationReinforcement?.adapter.enabled||mission1Mode)||u.kind!=='robot')),...raiderHeroTargets(),...(mission2Mode&&missionRaiders?.bunkerAssault&&missionRaiders.assaultTarget?[missionRaiders.assaultTarget]:[])],ignoreUnit:owner,radius});
 const bunkerShield=mission2Mode?missionRaiders?.traceBunkerShield(a,b,radius):null;if(bunkerShield&&(!hit||bunkerShield.t<hit.t))hit=bunkerShield;
 const blocked=shipBlock(a,b,radius,owner);if(blocked&&(!hit||blocked.t<hit.t))hit=blocked;
 if(owner==='bastion'||owner==='evac-raider-titan-06'||owner?.startsWith?.('evac-raider-dreadnought'))hit=traceVioletBarrier(a,b,hit,radius);
 else for(const barrier of hero?.barriers()||[]){
  const shield=shieldBeamIntersection(a,b,barrier,radius);
  if(shield&&(!hit||shield.t<hit.t))hit={kind:'shield',barrier,...shield};
 }
 return mochi?.blockTrace(a,b,hit,radius)||hit;
}
function absorbBubble(hit,p){if(hit?.kind!=='bubble-shield')return false;hit.barrier.onHit(p);mochi.sparkle(new THREE.Vector3(p.x,p.y,p.z),12);return true;}
// Precise direct hits route to the armor part and its independent weapon durability.
function ninjaHit(hit,power,kind,player=false){
 if(hit.orb)return{damage:bastionTest().boss.applyHit(hit,power,kind),killed:true};
 const target=hit.missile||hit.unit,alive=!!target?.alive;let damage=0;
 if(hit.missile)damage=hurtAnyMissile(hit.missile,power,'ninja');
 else if((hit.unit?.kind==='robot'||hit.unit?.kind==='orb')&&alive)damage=damageRobotHit(hit,power,kind,player);
 else if(hit.section)physics.impact(new THREE.Vector3().copy(hit.point),kind==='ninja-dash'?6:1,.5,hit.section,{source:'kage'});
 return{damage,killed:alive&&!target.alive};
}
function alertAfterPlayerHit(unit,attacker){
 alertEnemiesToAttacker(unit,attacker,unitDamage.units);
}
function droneEngineHealth(hit){
 return hit.unit?.entity?.engines?.find(engine=>engine.id===hit.part)?.health;
}
// The run whose loadout/evolution combat layer sees the player's hits: City Liberation, or a Combat Testing loadout.
function loadoutRun(){return liberationMode?missionRaiders:testingLoadout?.active?testingLoadout:null;}
// Attack controls: the first basic is the Primary attack, the second the Secondary attack, plus the ultimate key (controls.js, rebindable in Options).
abilityControls.provider=()=>{try{for(const [id,h] of [['volt',runner],['ninja',ninja],['lux',lux]]){if(!h?.active)continue;const L=h.liberation?.loadout?.loadout;return L?{hero:id,basics:L.basics,ultimate:L.ultimate}:null;}}catch{}return null;};
// The boss health bar flashes red when the PLAYER damages the unit it shows (never for ally or enemy damage).
let hudBossUnit=null;
function flashBossBar(unit){titanBars?.flash(unit);dreadBars?.flash(unit);if(!unit||unit!==hudBossUnit)return;const hud=document.querySelector('.boss-health-hud');if(!hud||hud.hidden)return;hud.classList.remove('is-hit-flash');void hud.offsetWidth;hud.classList.add('is-hit-flash');}
function damageRobotHit(hit,power,kind,player=false,team=null,{comet=false,direction=null}={}){
 const bastion=bastionTest()?.boss;
 if(player&&loadoutRun())power=loadoutRun().attackPower(hit,power,kind);
 // Light Volley: three comets destroy any Dreadnought hardpoint, whatever its health.
 if(comet){const full=hit.unit?.entity?.hardpointHealth?.(hit.part)||0;if(full>0)power=Math.max(power,full/3+.01);}
 // ...and two comets destroy a Bruiser (a headshot only adds to that).
 if(comet){const n=hit.unit?.entity?.cometsToKill;if(n&&hit.unit.alive)power=Math.max(power,hit.unit.maxHealth/n+.01);}
 const bastionHit=hit.orb||bastion&&hit.unit?.entity===bastion;
 const engineHealth=droneEngineHealth(hit);
 const impact=player&&hit.unit?.entity?.type==='mireguard'?{source:controlledHero()?.root.position,direction}:null;
 const section=player?component(hit.unit,hit.part):null,wasBroken=broken(section);
 const damage=bastionHit
  ?bastion.applyHit(hit,power,kind+'-'+(kind==='electric'?'dash-'+runner.dash.dashes:simTime),!player)
  :unitDamage.hurt(hit.unit,power,hit.point,hit.part,{criticalFx:player,impact,npc:!player});
 if(player&&missionStats)missionStats.dealt(damage);
 if(player&&damage>0)flashBossBar(hit.unit);
 if(player&&damage>0&&mission2Mode&&hit.unit?.kind==='robot')missionRaiders?.playerAttackedDreadnought(hit.unit,controlledHero());
 if(player&&(damage>0||(!wasBroken&&broken(section)))){
  const source=controlledHero()?.root.position||camera.position;
  combatImpact.play(hit,kind,damage,source,camera,!wasBroken&&broken(section));
 }
 if(player&&(damage>0||droneEngineHealth(hit)<engineHealth))alertAfterPlayerHit(hit.unit,controlledHero());
 if(player&&loadoutRun())loadoutRun().onHit(hit,damage);
 if(!bastionHit)hit.unit.entity.recordHit(kind,team,damage);
 if(kind==='laser-grind'&&damage>0&&hit.unit){
  enemyDamageFlash.emphasize(hit.unit,hit.unit.entity===robot?robot.lastWeaponHitPart:hit.part);
 }
 return damage;
}

function violetSplash(origin,radius,direct=null){
 return massContacts(origin,unitDamage.units,radius).filter(({unit,point})=>{
  if(unit===direct)return false;
  const start=origin.clone().addScaledVector(point.clone().sub(origin).normalize(),.04);
  return !traceImpact(start,point,{sections:physics.chunks,ground:false,radius:0});
 });
}

function violetOrbImpact(hit,point,{damage,radius}){
 const contacts=violetSplash(point,radius,hit.unit);
 let dealt=0;
 if(hit.orb||hit.unit?.kind==='robot'||hit.unit?.kind==='orb')dealt+=damageRobotHit(hit,damage,'force',hero.active);
 if(hit.missile)dealt+=hurtAnyMissile(hit.missile,damage,'violet');
 for(const target of contacts){
  dealt+=damageRobotHit(target,damage*.65*(1-target.distance/radius),'force-splash',hero.active);
 }
 if(hit.section){
  const charge=THREE.MathUtils.inverseLerp(VIOLET_ORB.minDamage,VIOLET_ORB.maxDamage,damage);
  const buildingPower=THREE.MathUtils.lerp(VIOLET_ORB.minBuildingDamage,VIOLET_ORB.maxBuildingDamage,charge);
  physics.impact(point,buildingPower,radius,hit.section,{player:hero.active,source:'violet-sentinel'});
  emitParticle('smoke',point,3,.4);
 }
 return dealt;
}

function violetPowerHit(hit,point,power){
 if(hit.orb||hit.unit?.kind==='robot'||hit.unit?.kind==='orb')return damageRobotHit(hit,power,'force-beam',hero.active);
 if(hit.missile)return hurtAnyMissile(hit.missile,power,'violet');
 const section=hit.section;
 if(!section||section.collisionDisabled||section.state!=='intact')return 0;
 const before=section.hp;
 physics.damageChunk(section,power*VIOLET_BEAM.buildingDamageScale,{source:'violet-sentinel'});
 if(before>0&&section.hp<=0){
  physics.queueDetach(section,point,1.5,'beam');
  physics.checkSupports(section.building);
  emitParticle('spark',point,8,1);
 }
 return before-section.hp;
}

// Thunder Punch blast: robots inside the sphere around the fist (other than the one the punch already hit), with clear line of sight.
function thunderBlastTargets(origin,radius,skip){
 const hits=[];for(const contact of massContacts(origin,unitDamage.units,radius)){
  if(contact.unit===skip||contact.unit.kind!=='robot'||!contact.unit.alive)continue;
  const point=contact.point,direction=point.clone().sub(origin),start=origin.clone().addScaledVector(direction.clone().normalize(),.04);
  if(traceImpact(start,point,{sections:physics.chunks,ground:false,radius:.02}))continue;
  hits.push({kind:'unit',unit:contact.unit,part:contact.part,point});
 }
 return hits;
}
function criticalMassBurst(origin,power){
 runner?.storm?.rechargeBlast(origin,power.radius,power.damage);const hits=[];for(const contact of massContacts(origin,unitDamage.units,power.radius)){
  const point=contact.point,direction=point.clone().sub(origin),start=origin.clone().addScaledVector(direction.clone().normalize(),.04);if(traceImpact(start,point,{sections:physics.chunks,ground:false,radius:.02}))continue;
  const raw=power.damage*(1-(1-CRITICAL_MASS.edgeMultiplier)*contact.distance/power.radius),hit={kind:'unit',unit:contact.unit,part:contact.part,point},damage=damageRobotHit(hit,raw,'critical-mass',true);
  if(damage<=0)continue;const target=contact.unit.entity,boss=target===robot||target===argus||target===bastionTest()?.boss;
  if(power.powerful&&contact.unit.alive){const seconds=boss?(power.critical?CRITICAL_MASS.criticalBossStagger:CRITICAL_MASS.bossStagger):(power.critical?CRITICAL_MASS.criticalStagger:CRITICAL_MASS.powerfulStagger);if(target===robot){arsenal?.interrupt(robot,robotMissiles,walkerSniper);eyeBeams?.cycle.cancel();robot.stun(seconds,'critical-mass');}else if(target.interrupt)target.interrupt(seconds);else target.stun?.(seconds,'critical-mass');}else if(!boss&&contact.unit.alive)target.startFlinch?.(false,point);
  emitParticle('spark',point,8+Math.round(power.level*12),.7+power.level);runner.fx.damageEffect.notify({...hit,damage},origin);hits.push({...hit,damage});
 }
 return hits;
}

function explosion(point,power,radius,kind,isPlayer=false,collision=null,owner=null,threatId=null){if(absorbBubble(collision,point))return;if(collision?.missile){hurtAnyMissile(collision.missile,power*4,'other');return;}const blastDamage=(kind==='rocket'?68:kind==='pulse'?24:80)*(armyMission&&/^(tank|helicopter)-/.test(owner||'')?.4:1);const walkerMissile=kind==='rocket'&&owner==='siege-walker',blastRadius=walkerMissile?WALKER_MISSILE_UNIT_BLAST_RADIUS:radius+1.8;if(owner==='siege-walker'||argusOwner(owner))playerBlastFeedback(point,blastRadius,blastDamage,collision?.unit);weaponImpacts[kind]++;if(isPlayer){playerHits++;if(collision?.kind==='building')playerBuildingHits++;if(collision?.kind==='unit')playerUnitHits++;}if(isPlayer&&collision?.section){const c=collision.section,matrix=new THREE.Matrix4();chunkBatches[c.visualKey||c.type].getMatrixAt(c.index,matrix);lastPlayerDamage={section:c,before:new THREE.Vector3().setFromMatrixPosition(matrix).toArray(),state:c.state};}physics.impact(point,power,radius,collision?.section||null,{player:isPlayer,source:owner});const direct=collision?.unit||null;const damage=unitDamage.blast(point,{direct,directPart:collision?.part,power:blastDamage,radius:blastRadius,exclude:pilot?.active?.combatUnit?.id||owner,filter:u=>u.id!==owner&&!(owner?.startsWith?.('evac-raider')&&u.id.startsWith('evac-raider-dreadnought'))&&(!argusOwner(owner)||u.kind!=='robot')&&(isPlayer||owner==='siege-walker'||argusOwner(owner)||u.kind==='robot')&&(!(owner==='siege-walker'||owner?.startsWith('evac-raider')||argusOwner(owner))||!mochi?.protects(u))});runner?.dash.rescues.impact(threatId,point,blastRadius);for(const d of damage)if(d.unit.kind==='robot')robot.recordHit(kind,(unitDamage.units.find(u=>u.id===owner)?.entity.team||0),d.damage);if(kind==='rocket')missileExplosions.burst(point,{scale:walkerMissile?2.5:1.25});else{emitParticle('smoke',point,7,.65);emitParticle('spark',point,14);particles.push({kind:'flash',p:point.clone(),v:new THREE.Vector3(),life:.23,max:.23,size:radius*.5,scale:1});}if(isPlayer){const result=damage.find(d=>d.unit===direct)||damage[0];pilot?.recordImpact({kind:collision?.kind||'ground',unit:result?.unit,disabled:result?.disabled||false,building:collision?.section?.building});}if(physics.impacts%3===1)feed((kind==='rocket'?'Rocket':kind==='pulse'?'Walker cannon':'Tank shell')+' impact · '+(collision?.unit?.kind||collision?.section?.building||'ground')+'.');}
function portalThreats(){const live=projectiles.filter(p=>p.life>0&&(p.player||p.owner==='siege-walker')).map(p=>({id:p.id,alive:true,position:p.mesh.position,velocity:p.dir.clone().multiplyScalar(p.speed),speed:p.speed,owner:p.owner,blastRadius:3.8}));for(const m of robotMissiles?.missiles||[])if(m.alive)live.push({id:m.id,alive:true,position:m.position,velocity:m.velocity,speed:m.speed,owner:'siege-walker',target:m.target,homing:true,lockLost:!!m.lockLost,age:m.age,blastRadius:WALKER_MISSILE_UNIT_BLAST_RADIUS});for(const b of activeRaiders()?.bolts||[])live.push({id:b.id,alive:b.life>0,position:b.mesh.position,velocity:b.dir.clone().multiplyScalar(b.speed??RAIDER_COMBAT.projectileSpeed),speed:b.speed??RAIDER_COMBAT.projectileSpeed,radius:b.radius??RAIDER_COMBAT.projectileRadius,owner:b.owner,blastRadius:0});live.push(...(walkerSniper?.threats()||[]));return live;}
function portalExitClear(p,unit){const radius=unit.kind==='tank'?2.8:.85;if(layout.buildings.some(b=>!physics.buildings.get(b.id)?.collisionDisabled&&Math.abs(p.x-b.x)<5.2+radius&&Math.abs(p.z-b.z)<5.2+radius))return false;const center={x:p.x,y:p.y+(unit.kind==='tank'?1.1:1),z:p.z};if(traceImpact(center,center,{sections:physics.chunks,targets:unitDamage.units.filter(u=>u.alive&&u!==unit),radius,ground:false}))return false;for(const t of portalThreats()){if(t.impactPoint){if(Math.hypot(p.x-t.impactPoint.x,p.z-t.impactPoint.z)<t.blastRadius+radius+1)return false;continue;}const end={x:t.position.x+t.velocity.x*2,y:t.position.y+t.velocity.y*2,z:t.position.z+t.velocity.z*2};if(segmentBoxFraction(t.position,end,center,{x:radius+3,y:2,z:radius+3})!==null)return false;}return true;}
function teleportFriendly(unit,destination){if(!unit.alive||unit.dashCarried)return false;const e=unit.entity;if(unit.kind==='tank'){e.root.position.set(destination.x,.1,destination.z);e.root.updateMatrixWorld(true);}else if(unit.kind==='infantry'){e.x=destination.x;e.y=.035;e.z=destination.z;soldierCrowd.renderSoldier(e);for(const b of soldierCrowd.batches)for(const mesh of Object.values(b))mesh.instanceMatrix.needsUpdate=true;}else if(unit.kind==='civilian'){civilianScene().relocateCivilian(e,destination);}else return false;unit.shapes=[];for(const m of robotMissiles.missiles)if(m.alive&&m.target===unit)m.lockLost=true;refreshUnitShapes();civilianScene()?.sync();return true;}
function moveDashAlly(unit,p){if(!unit.alive)return;unit.dashSweep??=unit.shapes.map(s=>({...s.center}));const e=unit.entity;if(unit.kind==='civilian'){civilianScene().moveCarriedCivilian(e,p);}else if(unit.kind==='tank'){e.root.position.set(p.x,p.y,p.z);e.root.updateMatrixWorld(true);}else{e.x=p.x;e.y=p.y;e.z=p.z;}}
function portalTravelPositions(){const result=[],c=heroPatrolCenter,d=b=>Math.hypot(b.x-c.x,b.z-c.z);for(const b of [...layout.buildings].sort((a,b)=>d(a)-d(b)).slice(0,6)){const l=d(b)||1,x=b.x-(b.x-c.x)/l*3.1,z=b.z-(b.z-c.z)/l*3.1,roof=traceImpact({x,y:b.floors*3+1,z},{x,y:b.floors*3-.5,z},{sections:physics.chunks.filter(c=>c.building===b.id&&c.type==='slab'&&c.state==='intact'&&c.hp>0),ground:false,radius:0});if(roof)result.push({x,y:roof.point.y,z});}return result;}
function sniperImpact(point,hit,id,direction=null){
 const power=WALKER_SNIPER.damage;
 emitParticle('spark',point,16,1.25);
 particles.push({kind:'flash',p:point.clone(),v:new THREE.Vector3(),life:.15,max:.15,size:1.8,scale:1});
 if(hit.kind==='shield'&&hit.barrier.onHit?.(point,power)!==false)return true;
 if(absorbBubble(hit,point))return true;
 if(hit.kind==='ice-barrier'&&hit.barrier.onHit(point,{id,target:point})!==false)return true;
 const unit=hit.unit;
 if(unit?.kind==='hero'){
  if(!unitDamage.canDamage(unit,point))return true;unit.entity.receiveEyeHit?.(point,power,undefined,robot.root.position);
  // The sniper round throws the hero as a ragdoll, along its heading.
  const k=WALKER_SNIPER.knockdown;if(k&&direction){const away=new THREE.Vector3(direction.x,0,direction.z);if(away.lengthSq()<1e-6)away.set(0,0,1);const velocity=away.normalize().multiplyScalar(k.speed).setY(k.lift);
   if(unit.entity.knockdown)unit.entity.knockdown(velocity,{point,source:'siege-walker'});else(unit.entity.motion?.body||unit.entity.motion)?.applyKnockback?.(velocity.multiplyScalar(.6),{duration:.5,drag:1.6});}
 }
 else if(unit&&unit.kind!=='robot'&&unit.id!==pilot?.active?.combatUnit?.id)unitDamage.hurt(unit,power,point,hit.part);
 if(hit.section)physics.impact(point,24,1.6,hit.section,{source:'siege-walker'});
 weaponImpacts.plasma++;
 runner?.dash.rescues.impact(id,point,WALKER_SNIPER.radius);
 return false;
}
function portalBoltHit(hit,p,power=8){if(hit.orb)return bastionTest().boss.applyHit(hit,power,'portal-'+simTime,!portalHero?.active);if(hit.missile)return hurtAnyMissile(hit.missile,power,'rift');if(hit.unit?.kind==='robot'&&hit.unit.alive||hit.unit?.kind==='orb'&&hit.unit.alive){return damageRobotHit(hit,power,'portal',!!portalHero?.active);}if(hit.section)physics.impact(p,2,.5,hit.section,{source:'rift-warden'});return 0;}
function phaseDashAlly(unit,phased){
 const e=unit.entity;if(unit.kind==='tank'){if(phased)unit.dashWasVisible=e.root.visible;e.root.visible=phased?false:unit.alive&&unit.dashWasVisible!==false;if(!phased)delete unit.dashWasVisible;}
 if(phased){for(const m of robotMissiles?.missiles||[])if(m.alive&&m.target===unit)m.lockLost=true;}
 else{delete unit.dashSweep;unit.shapes=[];}
 if(unit.kind==='infantry'){soldierCrowd.renderSoldier(e);for(const mesh of Object.values(soldierCrowd.batches[e.team]))mesh.instanceMatrix.needsUpdate=true;}
 refreshUnitShapes();civilianScene()?.sync();if(unit.kind==='civilian')civilianScene().render();
}
function weldingBeamHit(hit,power,kind='welding'){
 if(hit.voltOrb){runner.storm.recharge(power,hit.energyOrb);runner.liberation?.weldOrb(hit.energyOrb);return{damage:0};}
 if(hit.orb)return{damage:bastionTest().boss.applyHit(hit,power,'weld-'+simTime)};
 let damage=0,stunned=false;if(hit.missile)damage=hurtAnyMissile(hit.missile,power,'volt');else if((hit.unit?.kind==='robot'||hit.unit?.kind==='orb')&&hit.unit.alive){damage=damageRobotHit(hit,power,liberationMode?kind:'welding',true);const allowStun=kind!=='welding'||runner?.liberation?.loadout?.param('welding-beam','stun',true)!==false;stunned=allowStun&&weldStun(hit,damage,[robot,argus,bastionTest()?.boss],simTime,runner.emStunScale?.()??1);if(damage>0&&kind!=='welding')runner.fx.damageEffect.notify({...hit,damage},runner.character?runner.character.hand('R'):runner.root.position);}else if(hit.section)physics.impact(new THREE.Vector3().copy(hit.point),4*power/WELDING_BEAM.damagePerSecond,.35,hit.section,{player:true,source:'volt-rush'});return{damage,stunned};
}
function voltGroundTarget(from,direction){
 const c=VOLT_STORM,far=from.clone().addScaledVector(direction,c.strikeRange),terrain=traceTerrain(from,far),flat=traceImpact(from,far,{sections:[],ground:true,radius:0}),ground=terrain&&(!flat||terrain.t<flat.t)?terrain:flat,p=ground?new THREE.Vector3().copy(ground.point):new THREE.Vector3(runner.motion.position.x+Math.sin(runner.yaw)*25,0,runner.motion.position.z+Math.cos(runner.yaw)*25);p.y=terrainHeight(p.x,p.z)+.1;const b=runner.motion.bounds;if(p.x<b.minX+1||p.x>b.maxX-1||p.z<b.minZ+1||p.z>b.maxZ-1)return null;if(traceImpact(from,p,{sections:physics.chunks,ground:false})||traceImpact(p.clone().add(new THREE.Vector3(0,.2,0)),p.clone().add(new THREE.Vector3(0,4,0)),{sections:physics.chunks,ground:false,radius:.3}))return null;return p;
}
function voltStormHit(hit,power,kind){
 const skyStrike=kind==='sky-strike';
 if(hit.section&&(skyStrike||kind==='ball-lightning-contact')){
  const section=hit.section;
  if(section.state!=='intact'||section.collisionDisabled||section.hp<=0)return 0;
  const before=section.hp;
  physics.damageChunk(section,power,{source:skyStrike?'volt-rush':'volt-orb'});
  if(section.hp<=0)physics.queueDetach(section,hit.point,power*.14,true);
  if(!skyStrike)physics.checkSupports(section.building);
  return before-section.hp;
 }
 if(hit.unit?.kind!=='robot'||!hit.unit.alive)return 0;
 const damage=skyStrike
  ?(()=>{
   const before=droneEngineHealth(hit);
   const dealt=damageRobotHit(hit,power,kind,true);
   return Math.max(dealt,(before-droneEngineHealth(hit))||0);
  })()
  :damageRobotHit(hit,power,kind,true);
 if(damage>0)emitParticle('spark',new THREE.Vector3().copy(hit.point),skyStrike?20:6,skyStrike?1.3:.7);
 return damage;
}

function defenseChain(hit,power,alreadyHit=[]){
 if(!defenseMode||!missionRaiders?.upgrades.has('chain')||hit.unit?.kind!=='robot')return null;
 const origin=new THREE.Vector3().copy(hit.point);
 const candidates=[];
 for(const unit of unitDamage.units){
  if(unit.kind!=='robot'||!unit.alive||unit===hit.unit||alreadyHit.some(h=>h.unit===unit))continue;
  for(const shape of unit.shapes){
   const distance=origin.distanceToSquared(shape.center);
   if(distance<=18**2)candidates.push({unit,shape,distance});
  }
 }
 candidates.sort((a,b)=>a.distance-b.distance);
 for(const {unit,shape} of candidates){
  if(traceImpact(origin,shape.center,{sections:physics.chunks,ground:false,radius:.03}))continue;
  const point=new THREE.Vector3().copy(shape.center);
  const amount=damageRobotHit({unit,point,part:shape.part},power*.6,'electric-chain',true);
  if(amount>0)return {unit,damage:amount,point};
 }
 return null;
}

function electricAttack(from,target,damageSeconds,{cpu=false}={}){
 const limit=from.clone().add(target.clone().sub(from).clampLength(0,(!cpu&&loadoutRun()?.beamRange?.(RUNNER_BEAM.range))||RUNNER_BEAM.range));
 const hit=traceWorld(from,limit,{radius:.10,allied:cpu,includeVoltOrb:!cpu}),end=hit?.point||limit,enemyHits=[];let damage=0;
 if(hit&&damageSeconds>0){
  if(hit.voltOrb){runner.storm.recharge(150*damageSeconds,hit.energyOrb);return{end,kind:'volt-orb',damage:0,enemyHits};}
  const beamPower=!cpu&&loadoutRun()?loadoutRun().attackPower(hit,150*damageSeconds,'electric'):150*damageSeconds;
  weaponImpacts.electric++;if(hit.orb||(bastionTest()&&hit.unit?.entity===bastionTest().boss)){damage=bastionTest().boss.applyHit(hit,beamPower,cpu?'cpu-beam-'+runner.charge.bursts:'beam-'+runner.playerBeam.activations,!!cpu);if(damage>0){enemyHits.push({unit:hit.unit,damage,point:end});if(!cpu){alertAfterPlayerHit(hit.unit,runner);flashBossBar(hit.unit);loadoutRun()?.onHit(hit,damage);}}return{end,kind:hit.unit?.kind||hit.kind,damage,enemyHits};}
  if(hit.missile){damage+=hurtAnyMissile(hit.missile,150*damageSeconds,'volt');return{end,kind:'missile',damage,enemyHits};}

  if(hit.section)physics.impact(end,12*damageSeconds/.08,1.4,hit.section,{player:!cpu,source:'volt-rush'});
  const engineHealth=droneEngineHealth(hit);
  const section=cpu?null:component(hit.unit,hit.part),wasBroken=broken(section);
  const results=unitDamage.blast(end,{direct:hit.unit||null,directPart:hit.part,power:beamPower,radius:1.3,filter:u=>!cpu||u.kind==='robot'});
  for(const d of results){
   damage+=d.damage;
   if(d.unit.kind!=='robot')continue;
   d.unit.entity.recordHit('electric',null,d.damage);
   const snapped=d.unit===hit.unit&&!wasBroken&&broken(section);
   if(!cpu&&(snapped||(!d.unit.alive&&d.damage>0))){
    combatImpact.play({unit:d.unit,point:end,part:d.unit===hit.unit?hit.part:null},'electric-beam',d.damage,runner.root.position,camera,snapped);
   }
   if(!cpu&&(d.damage>0||d.unit===hit.unit&&droneEngineHealth(hit)<engineHealth))alertAfterPlayerHit(d.unit,runner);
   if(d.damage<=0)continue;
   if(!cpu)flashBossBar(d.unit);
   enemyHits.push({unit:d.unit,damage:d.damage,point:end});
  }
 }
 if(!cpu&&hit?.unit&&loadoutRun())loadoutRun().onHit(hit,enemyHits.find(d=>d.unit===hit.unit)?.damage||0);
 const chain=damage>0&&!cpu?defenseChain(hit,150*damageSeconds,enemyHits):null;
 if(chain){damage+=chain.damage;enemyHits.push(chain);}
 return{end,kind:hit?.unit?.kind||hit?.kind||null,damage,enemyHits,chain:chain?.point};
}

function updateCannonBeam(payload){
 hero?.receiveThreat(payload);mochi?.receiveBeam(payload);
 if(!payload){beamEffect?.clear();return;}
 const {state,from,direction,time,protectedUnit}=payload;
 if(state.events.includes('charging'))feed('Siege Walker cannon accumulating energy.');
 let end=from.clone().addScaledVector(direction,140),buildingContact=false;
 if(beamCombat&&(state.phase==='firing'||state.damageSeconds>0)){
  const result=beamCombat.update(from,direction,state.damageSeconds,protectedUnit);end.set(result.end.x,result.end.y,result.end.z);
  buildingContact=!!result.collision?.section;
  if(buildingContact&&state.damageSeconds>0){
   const impact=walkerBeamImpact.hit(end,direction,result.collision.section);
   const surface=impact.point;
   emitParticle('spark',surface,18,1.7,impact.normal);
   emitParticle('smoke',surface,4,1.8);
   particles.push({kind:'flash',p:surface.clone(),v:new THREE.Vector3(),life:.17,max:.17,size:2.25,scale:1});
  }
 }
 beamEffect?.update(state,from,direction,end,time,payload.plan);
 if(buildingContact&&state.phase==='firing'){
  beamEffect.hitGlow.scale.multiplyScalar(1.25);
  beamEffect.impactLight.intensity*=1.5;
 }
}
function fire(from,to,team,kind,isPlayer=false,owner=null){if(!to)return;if(kind==='shell')sfx.play('tankCannon',{at:from,volume:1});else if(kind==='rocket')sfx.play('missileLaunch',{at:from,volume:.7});if(isPlayer)playerMissiles++;const heli=kind==='rocket'&&typeof owner==='string'&&owner.startsWith('helicopter-');const o=new THREE.Mesh(kind==='rocket'?rocketGeo:projectileGeo,heli?tankShellMat:kind==='pulse'?pulseMat:kind==='shell'?tankShellMat:projectileMat);if(heli)o.scale.setScalar(2.8);if(kind==='shell'){o.scale.setScalar(3.2);projectileSilhouette(o,'#ffffff',1.35);}if(heli||kind==='shell')o.add(new THREE.Mesh(whiteHotGlowGeo,whiteHotGlowMat)); /* tank shells: big, glowing and outlined */if(owner==='siege-walker')projectileSilhouette(o,'#ffad54',1.3);if(kind==='pulse')o.scale.setScalar(2.6);o.position.copy(from);scene.add(o);const dir=to.clone().sub(from).normalize();if(kind==='rocket')o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);projectiles.push({id:'round-'+(++projectileSequence),mesh:o,dir,heli,player:isPlayer,owner,trail:0,speed:kind==='shell'?124:heli?110:kind==='rocket'?55:62,life:6,kind,team,origin:from.clone()});shotsFired++;particles.push({kind:'flash',p:from.clone(),v:new THREE.Vector3(),life:heli?.25:.12,max:heli?.25:.12,size:heli?2.4:kind==='shell'?2:kind==='rocket'?.6:1.1,scale:1});if(heli)emitParticle('spark',from.clone(),10,1.4);}
const pulseMat=new THREE.MeshBasicMaterial({color:'#ff5a22'});
function selectSolaraMissile(from,current){
 const eligible=m=>m.alive&&from.distanceToSquared(m.position)<90*90&&!solara.fireballs.some(b=>b.targetMissile===m)&&(m.claimUntil<=robotMissiles.clock||!m.claim||m.claim==='solara'||m.position.distanceTo(m.targetPoint)/m.speed<1.2)&&traceWorld(from,m.position,{radius:.34,allied:true})?.missile===m;
 return current&&eligible(current)?current:robotMissiles.selectThreat(from,'solara',eligible);
}
let evacBlockTime=-1,evacBlockers=[];
function evacuationPathClear(a,b){
 const from={x:a.x,y:1,z:a.z},to={x:b.x,y:1,z:b.z};
 for(const block of layout.buildings)if(!physics.buildings.get(block.id)?.collisionDisabled&&segmentBoxFraction(from,to,{x:block.x,y:block.floors*1.5,z:block.z},{x:5,y:block.floors*1.5,z:5},undefined,1.8)!==null)return false;
 if(evacBlockTime<0||simTime-evacBlockTime>.5){evacBlockTime=simTime;evacBlockers=physics.chunks.filter(c=>c.hasDetached&&!c.hidden&&!c.collisionDisabled&&c.body.position.y<5&&c.body.position.y+Math.max(...c.size)/2>.5&&Math.max(...c.size)>2);}
 const sections=evacBlockers.filter(c=>{const p=c.body.position,r=Math.max(...c.size)/2+2;return p.x>=Math.min(a.x,b.x)-r&&p.x<=Math.max(a.x,b.x)+r&&p.z>=Math.min(a.z,b.z)-r&&p.z<=Math.max(a.z,b.z)+r;});
 return !traceImpact(from,to,{sections,ground:false,radius:1.8});
}
function maintainEvacPad(center,radius){for(const c of physics.chunks){if(!c.hasDetached||c.hidden||c.collisionDisabled||c.body.position.y>5||Math.abs(c.body.position.x-center.x)>radius-1||Math.abs(c.body.position.z-center.z)>radius-1)continue;const side=c.body.position.z<center.z?-1:1;physics.freeze(c);c.body.position.x=center.x;c.body.position.z=center.z+side*(10+Math.max(...c.size)/2);c.body.aabbNeedsUpdate=true;syncChunk(c);}physics.world.broadphase.markStaticsDirty();evacBlockTime=-1;}
function evacuationTargets(select=false,weapon='missiles'){const candidates=evacuation.targets(robot.root.position.clone().add(new THREE.Vector3(0,18,0)),[runner,hero,solara,portalHero,mochi,ninja,prism,axo,ember],{helicopters:robot.isWeaponWorking('missiles')}).filter(walkerAware);if(!select)return candidates;if(weapon==='missiles'&&evacuationHelicopterStrike?.busy)return evacuationHelicopterStrike.missileTarget?[evacuationHelicopterStrike.missileTarget]:[];if(weapon!=='missiles'&&evacuationHelicopterStrike?.busy)return [];const chosen=evacuation.pick(candidates);if(chosen?.kind==='helicopter'&&weapon!=='missiles'){evacuationHelicopterStrike.request(chosen);return [];}return chosen?[chosen]:[];}
// The controlled hero cannot walk through enemies (HeroEnemyContact); dashes, phasing and ragdolls pass through.
function resolveHeroEnemyContacts(){const h=controlledHero();if(!h){heroEnemyContact.update(null);return;}const m=h.motion,unit=unitDamage.units.find(u=>u.entity===h||u.entity?.root===h.root);
 const skip=!!(h.latched||h.dash?.active||m?.active||m?.dash||unit?.dashPhased||h.ragdoll?.active||h.critical?.stunned&&h.ragdoll?.active);
 heroEnemyContact.update(h,unitDamage.units,m?.position&&typeof m.position.x==='number'?{p:m.position,v:m.velocity||null}:{p:h.root.position,v:null},{skip});}
function updateCombat(dt){
 if(evacuationCinematic?.active)return;
 updateCameraLook(dt);
 enemyDamageFlash.beginFrame();
 enemySeparation.update(dt,activeRaiders()?.members||[],{boss:bastionTest()?.boss||robot,bounds:testingMode?COMBAT_ARENA.movementBounds:districtMode?districtMovementBounds():undefined});
 if(evacuation&&robot.dead)evacuation.endEvacuation();evacuation?.update(dt);
 if(!openingTitle?.active)missionRaiders?.update(dt,simTime);
 if(liberationMode){missionRaiders.options.ui.step(dt);if(missionRaiders.upgradePending||missionRaiders.ended)return;}
 evacuationReinforcement?.update(dt);
 if(evacuationCinematic?.mission1&&evacuationReinforcement.phase==='drop'&&!evacuationCinematic.played){
  evacuationCinematic.start(evacuationReinforcement.destination);
 }
 if(evacuationCinematic?.active)return;
 convoy?.update(dt);argus?.update(dt,simTime);if(argus){robotStunEffect.update(argus,simTime);}testingArena?.update(dt,simTime);practiceArena?.update(dt,simTime);testingLoadout?.update(dt);missionHealth?.update(dt,controlledHero()?.root.position);clearDebugCooldowns();updateActionBar();testingLoadoutUI?.step(dt);if(missionLoadoutFx.length)stepMissionLoadoutFx(dt);
 for(const u of unitDamage.units)if(u.dashSweep!==undefined)u.dashSweep=undefined;
 pilot?.updateFlight(dt);if(!defenseMode||!missionRaiders?.upgradePending){runner?.update(dt,simTime);ninja?.update(dt,simTime);}hero?.update(dt,simTime);solara?.update(dt,simTime);mochi?.update(dt,simTime);prism?.update(dt,simTime);axo?.update(dt,simTime);ember?.update(dt,simTime);
 testingArena?.bastion.afterHeroes(dt);evacuationReinforcement?.afterHeroes(dt);resolveHeroEnemyContacts();
 if(!convoyMode&&(!(defenseMode||liberationMode||mission2Mode||mission3Mode)||robot.root.visible)){
  evacuationHelicopterStrike?.update();
  const targets=testingArena?testingArena.heroUnits().filter(walkerAware):evacuation?evacuationTargets():mission1Mode?missionWalkerTargets():unitDamage.units;
  const defenseCombat=defenseMode&&!openingTitle?.active;
  const canTarget=defenseCombat?phase=>phase==='warning'?missionWalkerTargets('missiles').length>0:targets.length>0:undefined;
  const rocket=defenseCombat?missionRaiders.relay:null;
  const chargingAtRocket=robot.weapon.phase==='charging'&&robot.target===rocket;
  const markingRocket=walkerSniper.shells.some(s=>s.state==='warning'&&s.aim?.unitId===rocket?.id);
  if(rocket&&(chargingAtRocket||markingRocket)&&!targets.includes(rocket)){
   arsenal.interrupt(robot,robotMissiles,walkerSniper);
  }
  arsenal?.beforeBeam(robot,robotMissiles,walkerSniper);
  robot.protectedUnit=pilot?.active?.combatUnit?.id;
  robot.update(dt,simTime,targets);
  if(openingTitle?.active&&openingTitle.time<TITLE_WALK_SECONDS&&robot.isWeaponWorking('beam')){
   // Carry the cannon facing forward during the walk; target tracking starts afterward.
   robot.nodes.upperarm_r.rotation.x=-1.20+Math.sin(openingTitle.time*2)*.055;
   robot.nodes.forearm_r.rotation.x=0;
   robot.root.updateMatrixWorld(true);
  }
  refreshUnitShapes();eyeBeams?.update(dt,simTime);robotMissiles?.update(dt,simTime);walkerSniper?.update(dt,simTime);
  arsenal?.update(dt,robot,robotMissiles,walkerSniper,canTarget);evacuationHelicopterStrike?.update();
  evacuation?.trackWaveAttacks(robot,robotMissiles,walkerSniper);
  robot.updatePlasmaWarning(walkerSniper?.shells.some(s=>s.state==='warning'),simTime);
  if(arsenal)robot.updatePodWarning(arsenal.warning());
  robotStunEffect.update(robot,simTime);
 }
 for(const t of tanks){if(!t.combatUnit.alive||t.combatUnit.dashPhased)continue;const side=t.team===0?1:-1;if(!armyMission&&!t.combatUnit.dashSweep&&Math.abs(t.root.position.x)>7+(t.i%2)*5)t.root.position.x+=side*t.speed*dt;t.cooldown-=dt;const from=tankFrom.copy(t.root.position);from.y+=1.8;const target=chooseTarget(t.team,from);if(target){const angle=Math.atan2(target.x-from.x,target.z-from.z)-t.root.rotation.y,pitch=THREE.MathUtils.clamp(Math.atan2(target.y-from.y,Math.hypot(target.x-from.x,target.z-from.z)),-.12,1.15);const lift=THREE.MathUtils.clamp(pitch,-TANK_BARREL.maxDown,TANK_BARREL.maxUp);t.turret.rotation.y=THREE.MathUtils.lerp(t.turret.rotation.y,angle,.025);if(t.barrel)t.barrel.rotation.x=THREE.MathUtils.lerp(t.barrel.rotation.x,-lift,.08);if(t.cooldown<=0){t.turret.rotation.y=angle;if(t.barrel)t.barrel.rotation.x=-lift;t.root.updateMatrixWorld(true);const muzzle=t.barrel?t.barrel.localToWorld(new THREE.Vector3(0,0,TANK_BARREL.muzzle)):t.turret.localToWorld(new THREE.Vector3(0,.13,3.4));fire(muzzle,target,t.team,'shell',false,t.combatUnit.id);t.cooldown=4.3+rand()*2;}}
 }
 for(const h of helicopters){if(!h.combatUnit.alive)continue;h.rotor.rotation.y=simTime*38;h.tail.rotation.x=simTime*45;if(pilot?.owns(h))continue;
 const a=simTime*.055+h.phase,side=h.team===0?-1:1;h.previous.copy(h.root.position);const route=heliRoute.set(Math.cos(a)*26+side*10,27+Math.sin(simTime*.6+h.phase)*1.4+h.i*5,Math.sin(a)*30);const routeYaw=Math.atan2(-Math.sin(a),Math.cos(a));let yaw=routeYaw;
 if(h.returning){h.returning.elapsed+=dt;const t=THREE.MathUtils.smoothstep(h.returning.elapsed,0,4);h.root.position.lerpVectors(h.returning.position,route,t);let delta=routeYaw-h.returning.yaw;while(delta>Math.PI)delta-=2*Math.PI;while(delta<-Math.PI)delta+=2*Math.PI;yaw=h.returning.yaw+delta*t;if(t===1)h.returning=null;}else h.root.position.copy(route);
 if(robot.combatUnit.alive&&!h.returning)yaw=Math.atan2(robot.root.position.x-h.root.position.x,robot.root.position.z-h.root.position.z);h.root.rotation.set(0,yaw,Math.sin(a)*.06,'YXZ');h.cooldown-=dt;if(h.cooldown<=0){const from=heliFrom.copy(h.root.position);from.y-=.6;fire(from,chooseTarget(h.team,from,true),h.team,'rocket',false,h.combatUnit.id);h.cooldown=5.5+rand()*2;}}
 if(soldierCrowd){soldierCrowd.combatEnabled=armyMission?!!missionRaiders?.started:robot.combatUnit.alive;soldierCrowd.update(dt,simTime);}
 refreshUnitShapes();portalHero?.update(dt,simTime);lux?.update(dt);vampire?.update(dt);ferro?.update(dt);refreshUnitShapes();argus?.attacks.afterHeroes(dt);
 for(const u of unitDamage.units)if(!u.alive&&!u.entity.evac&&u.kind!=='infantry'&&u.kind!=='robot'){const e=u.entity;if(e.cleaned)continue;if(e.deadAt!==undefined&&simTime-e.deadAt>WRECK_CLEANUP_SECONDS){cleanupWreck(u);continue;}e.smokeTimer-=dt;if(e.smokeTimer<=0){const burning=u.kind==='helicopter',at=e.root.position.clone().add(new THREE.Vector3(0,1,0));emitParticle('smoke',at,burning?4:2,burning?1:.4);if(burning){emitParticle('spark',at,2,.9);for(const d of e.debris||[])emitParticle('smoke',d.mesh.position.clone(),1,.6);}e.smokeTimer=burning?.22:.55;}}
 for(let i=projectiles.length-1;i>=0;i--){const p=projectiles[i],transit=portalHero?portalHero.redirect(p,p.mesh.position,projRedirect.copy(p.mesh.position).addScaledVector(p.dir,p.speed*dt)):null;if(transit){p.mesh.position.copy(transit.position);p.dir.copy(transit.direction);p.life-=dt;continue;}const start=p.mesh.position.clone(),end=projEnd.copy(p.mesh.position).addScaledVector(p.dir,p.speed*dt),collision=traceWorld(start,end,{radius:p.kind==='rocket'?.12:.06,owner:p.owner,moving:true,allied:!p.player&&p.owner!=='siege-walker'&&!argusOwner(p.owner)}),shieldHit=mission2Mode?missionRaiders?.traceBunkerShield(start,end,p.kind==='rocket'?.12:.06):null;if(shieldHit&&(!collision||shieldHit.t<collision.t)){p.mesh.position.copy(shieldHit.point);p.life=0;}else if(collision){p.mesh.position.set(collision.point.x,collision.point.y,collision.point.z);explosion(p.mesh.position.clone(),p.kind==='rocket'?18:p.kind==='pulse'?9:23,p.kind==='rocket'?3.8:p.kind==='pulse'?2.2:4.5,p.kind,p.player,collision,p.owner,p.id);p.life=0;}else p.mesh.position.copy(end);if(p.kind==='rocket'&&p.life>0){p.trail-=dt;if(p.trail<=0){emitParticle('smoke',p.mesh.position,p.heli?2:p.kind==='shell'?2:1,p.heli?.55:p.kind==='shell'?.32:.14);if(p.heli||p.kind==='shell')emitParticle('spark',p.mesh.position,1,.6);p.trail=p.heli?.035:p.kind==='shell'?.05:.10;}}p.life-=dt;if(p.life<=0){scene.remove(p.mesh);projectiles.splice(i,1);}}

}
function updateEffects(dt){
 buildingSmoke.update(dt);
 walkerBeamImpact.update(dt);
 armorWear.update(dt,unitDamage?.units||[],simTime);enemyDamageFlash.update(dt);criticalFx.update(dt,camera);scorch.update(dt);const bastion=bastionTest()?.boss;damagedUnitScratch.length=0;for(const u of unitDamage?.units||[])if(u.entity!==robot&&u.entity!==argus&&u.entity!==bastion)damagedUnitScratch.push(u);robotDeathEffects.update(dt,damagedUnitScratch);
 missileExplosions.update(dt);
 particleRenderer.update(particles,dt);
 for(let i=tracers.length-1;i>=0;i--){tracers[i].life-=dt;if(tracers[i].life<=0)tracers.splice(i,1);}let n=0;for(let ti=Math.max(0,tracers.length-240);ti<tracers.length;ti++){const t=tracers[ti];t.from.toArray(tracerPositions,n*6);t.to.toArray(tracerPositions,n*6+3);n++;}if(n>0){const pos=tracerGeo.attributes.position;pos.clearUpdateRanges();pos.addUpdateRange(0,n*6);pos.needsUpdate=true;}tracerGeo.setDrawRange(0,n*2);
}
function artilleryCamera(){
 const origin=robot.nodes.plasma_cannon.getWorldPosition(new THREE.Vector3());
 const shot=walkerSniper?.shells[0];
 const focus=shot?.state==='warning'?shot.target:shot?.position;
 const target=focus?origin.clone().lerp(focus,.42):origin;
 const distance=focus?Math.max(28,origin.distanceTo(focus)*.8):28;
 const offset=new THREE.Vector3(.45,.55,.7).normalize().multiplyScalar(distance);
 return{target,position:target.clone().add(offset)};
}
function setView(name){const selected={hero:'violet',runner:'volt',portal:'rift',solara:'solara',mochi:'mochi',ninja:'ninja',prism:'prism',axo:'axo',ember:'ember'}[name];if(selected&&!roster.has(selected))return;if(ferro?.active)ferro.player.exit();if(hero?.active)hero.player.exit();if(portalHero?.active)portalHero.player.exit();if(lux?.active)lux.player.exit();if(ninja?.active)ninja.exit();if(runner?.active)runner.exit();if(pilot?.active)pilot.exit();view=name;document.querySelector('.viewer').classList.toggle('is-solara-view',name==='solara');document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('selected',b.dataset.view===name));const narrow=camera.aspect<.85;if(name==='overview'&&bastionTest()){const b=bastionTest().boss;camera.position.copy(b.root.position).add(new THREE.Vector3(narrow?90:65,narrow?90:65,narrow?105:75));controls.target.copy(b.root.position).y+=15;}else if(name==='overview'&&testingMode){camera.position.set(narrow?235:180,narrow?215:160,narrow?255:200);controls.target.set(0,6,0);}else if(name==='overview'&&districtMode){camera.position.set(EVACUATION_LANDING.x+(narrow?150:110),narrow?145:100,EVACUATION_LANDING.z+(narrow?161:126));controls.target.set(EVACUATION_LANDING.x,6,EVACUATION_LANDING.z);}else if(name==='overview'){camera.position.set(narrow?112:77,narrow?100:68,narrow?125:85);controls.target.set(0,6,0);}if(name==='convoy'&&convoy){const p=(convoy.activeBuses[0]||convoy.buses.at(-1)).root.position;camera.position.copy(p).add(new THREE.Vector3(narrow?-28:-22,narrow?38:29,narrow?42:34));controls.target.copy(p).add(new THREE.Vector3(4,2,0));}if(name==='hero'&&hero){const pose=heroCamera();camera.position.copy(pose.position);controls.target.copy(pose.target);}if(name==='runner'&&runner){const pose=runnerEscortCamera();camera.position.copy(pose.position);controls.target.copy(pose.target);}if(name==='solara'&&solara){const pose=solaraCamera();camera.position.copy(pose.position);controls.target.copy(pose.target);}if(name==='ninja'&&ninja){camera.position.copy(ninja.root.position).add(new THREE.Vector3(5,4,7));controls.target.copy(ninja.root.position).y+=1.3;}if(name==='prism'&&prism){camera.position.copy(prism.root.position).add(new THREE.Vector3(narrow?12:8,narrow?5:3,narrow?15:10));controls.target.copy(prism.root.position).y+=1.4;}if(name==='mochi'&&mochi){camera.position.copy(mochi.root.position).add(new THREE.Vector3(6,3,7));controls.target.copy(mochi.root.position).add(new THREE.Vector3(0,1.2,0));}if(name==='portal'&&portalHero){const pose=portalCamera();camera.position.copy(pose.position);controls.target.copy(pose.target);}if(name==='artillery'&&walkerSniper){const pose=artilleryCamera();camera.position.copy(pose.position);controls.target.copy(pose.target);}if(name==='robot'){camera.position.copy((bastionTest()?.boss||robot).root.position).add(new THREE.Vector3(-30,21,4));controls.target.copy((bastionTest()?.boss||robot).root.position).add(new THREE.Vector3(0,bastionTest()?22:11,0));}if(name==='street'){camera.position.set(-47,4.5,6.5);controls.target.set(-7,2.4,0);}if(name==='tank'&&tanks[0]){camera.position.copy(tanks[0].root.position).add(new THREE.Vector3(-9,6,10));controls.target.copy(tanks[0].root.position).add(new THREE.Vector3(3,1,0));}if(name==='air'&&helicopters[0]){camera.position.copy(helicopters[0].root.position).add(new THREE.Vector3(10,5,14));controls.target.copy(helicopters[0].root.position);}if(name==='infantry'&&soldierCrowd){const p=soldierCrowd.position();camera.position.copy(p).add(new THREE.Vector3(3.5,2.1,3.0));controls.target.copy(p).add(new THREE.Vector3(0,1.05,0));}controls.update();$('camera-label').textContent={convoy:'CONVOY / EVACUATION ROUTE',overview:'OBSERVER / FREE ORBIT',artillery:'TRACKING / SNIPER CANNON',robot:'TRACKING / SIEGE WALKER',hero:'TRACKING / VIOLET SENTINEL',solara:'TRACKING / SOLARA FROST',ninja:'TRACKING / KAGE',mochi:'TRACKING / MOCHI PINK',prism:'TRACKING / RAINBOW STAR',axo:'TRACKING / FROSTFIN',ember:'TRACKING / CINDER FANG',portal:'TRACKING / RIFT WARDEN',runner:'TRACKING / VOLT RUSH — CPU',street:'OBSERVER / STREET LEVEL',tank:'TRACKING / NORTH ARMOR',air:'TRACKING / NORTH ROTORCRAFT',infantry:'TRACKING / NORTH RIFLEMAN'}[name]||'OBSERVER / FREE ORBIT';}
controls.addEventListener('start',()=>{if(pilot?.active)return;view='free';document.querySelector('.viewer').classList.remove('is-solara-view');document.querySelectorAll('[data-view]').forEach(b=>b.classList.remove('selected'));$('camera-label').textContent='OBSERVER / FREE ORBIT';});document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
$('pause').onclick=()=>{hero?.player?.clear();portalHero?.player?.clear();lux?.player.clear();vampire?.player.clear();ferro?.player.clear();paused=!paused;$('pause').textContent=paused?'▶':'Ⅱ';$('pause').setAttribute('aria-label',paused?'Resume simulation':'Pause simulation');};
document.querySelectorAll('[data-speed]').forEach(b=>b.onclick=()=>{speed=Number(b.dataset.speed);document.querySelectorAll('[data-speed]').forEach(x=>x.classList.toggle('active',x===b));});
$('reset').onclick=resetDistrict;
function resetDistrict(){if(!physics)return;movementFeedback.reset();missionHealth?.reset();if(liberationMode&&missionRaiders?.build){evacuationBriefing.open('choose');menuMusic.start();}const defensePlayer=defenseMode?controlledHero():null;evacuationCinematic?.reset();droneImpactShake=0;if(districtMode){$('hero-readout').hidden=!roster.has('violet');$('portal-readout').hidden=!roster.has('rift');}buildingSmoke.reset();walkerBeamImpact.reset();enemyDamageFlash.clear();armorWear.clear();combatAlerts.clear();hitReact.active.clear();enemySeparation.reset();robotDeathEffects.reset();robotStunEffect.clear();missileExplosions.reset();eyeBeams?.reset();portalHero?.reset();lux?.reset();ferro?.reset();solara?.reset();mochi?.reset();prism?.reset();axo?.reset();ember?.reset();walkerSniper?.reset();arsenal?.reset();evacuationHelicopterStrike?.reset();robotMissiles?.reset();ninja?.reset();runner?.reset();pilot?.exit();if(pilot){pilot.shots=0;pilot.lastImpact=null;}playerMissiles=playerHits=playerBuildingHits=playerUnitHits=0;lastPlayerDamage=null;unitDamage.reset();for(const u of unitDamage.units)delete u.dashSweep;for(const u of unitDamage.units)if(u.kind!=='infantry'&&u.kind!=='robot'&&u.kind!=='orb'){charUnit(u.entity.root,true);u.entity.wreck=null;}robot.reset();hero?.reset();beamCombat?.reset();physics.reset();cityLife?.reset();for(const c of physics.chunks){if(c.indestructible)continue;syncChunk(c);chunkBatches[c.visualKey||c.type].setColorAt(c.index,new THREE.Color(c.tint));}for(const o of Object.values(chunkBatches)){o.instanceColor.needsUpdate=true;o.seal?.();}for(const p of projectiles)scene.remove(p.mesh);projectiles.length=particles.length=tracers.length=0;particleRenderer.flush();tracerGeo.setDrawRange(0,0);for(const t of tanks){t.root.visible=true;t.cleaned=false;if(t.combatUnit)t.combatUnit.hidden=false;t.root.position.copy(t.start);t.cooldown=1.1+t.i*.65+t.team*.6;}for(const h of helicopters){h.root.visible=true;h.cleaned=false;if(h.combatUnit)h.combatUnit.hidden=false;restoreHelicopterParts(h);h.cooldown=2+h.team+h.i*1.5;h.phase=h.team*Math.PI+h.i*.7;h.returning=null;const side=h.team===0?-1:1;h.root.position.set(Math.cos(h.phase)*26+side*10,27+Math.sin(h.phase)*1.4+h.i*5,Math.sin(h.phase)*30);h.root.rotation.set(0,Math.atan2(-Math.sin(h.phase),Math.cos(h.phase)),Math.sin(h.phase)*.06,'YXZ');h.rotor.rotation.y=0;h.tail.rotation.x=0;}evacBlockTime=-1;simTime=shotsFired=projectileSequence=0;soldierCrowd?.reset();weaponImpacts.shell=weaponImpacts.rocket=weaponImpacts.pulse=weaponImpacts.beam=weaponImpacts.electric=weaponImpacts.plasma=0;evacuation?.reset();missionRaiders?.reset();if(defenseMode){document.querySelector('#defense-result')?.remove();paused=false;}evacuationReinforcement?.reset();if(testingArena)resetTestingEnemies();else if(mission1Mode){positionDistrictHeroes();if(armyMission){const again=controlledHero();if(again&&(runner.active||ninja.active||hero.active||portalHero.active||lux?.active))missionRaiders.start(null,again);}}if(defensePlayer)(defensePlayer.player||defensePlayer).enter(RELAY_INTRO);refreshUnitShapes();feed(liberationMode?'City Liberation · district restored.':convoyMode?'Convoy reset · two pickups ahead.':testingMode?'Combat test reset with selected enemies.':'District rebuilt. Siege Walker attacks begin in five seconds.');updateStats();};
$('help').onclick=()=>$('guide').showModal();$('close-guide').onclick=()=>$('guide').close();$('fullscreen').onclick=()=>setGameFullscreen(!gameIsFullscreen());
const keys=new Set();let heightInput=0;window.addEventListener('keydown',e=>{if(lux?.active||vampire?.active||ferro?.active||hero?.active||portalHero?.active||pilot?.active||runner?.active||ninja?.active||document.querySelector('dialog[open]'))return;if(['INPUT','SELECT','BUTTON','A'].includes(e.target.tagName))return;if(['w','a','s','d','q','e','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))e.preventDefault();keys.add(e.key.toLowerCase());});window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>{keys.clear();heightInput=0;});document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();heightInput=0;}});for(const [id,sign]of [['rise',1],['lower',-1]]){const b=$(id);b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);heightInput=sign;};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>heightInput=0;}
function runnerEscortCamera(){const p=runner.root.position,up=runner.bodyUp,forward=runner.bodyForward,right=new THREE.Vector3().crossVectors(up,forward).normalize(),target=p.clone().addScaledVector(up,1.3),position=up.y<.5?p.clone().addScaledVector(up,7).addScaledVector(right,5).add(new THREE.Vector3(0,3,0)):p.clone().addScaledVector(forward,-7).addScaledVector(right,4).add(new THREE.Vector3(0,4.2,0));const hit=traceImpact(target,position,{sections:physics.chunks,ground:false});if(hit)position.set(hit.point.x,hit.point.y,hit.point.z).addScaledVector(position.clone().sub(target).normalize(),-.35);position.y=Math.max(terrainHeight(position.x,position.z)+.4,position.y);return{position,target};}
function solaraCamera(){const p=solara.root.position,front=new THREE.Vector3(Math.sin(solara.root.rotation.y),0,Math.cos(solara.root.rotation.y)),side=new THREE.Vector3(front.z,0,-front.x);return{position:p.clone().addScaledVector(front,8).addScaledVector(side,8).add(new THREE.Vector3(0,4,0)),target:p.clone().add(new THREE.Vector3(0,1.45,0))};}
function portalCamera(){const p=portalHero.root.position,target=p.clone().add(new THREE.Vector3(0,1.5,0)),position=p.clone().add(new THREE.Vector3(10,7,13)),hit=traceImpact(target,position,{sections:physics.chunks,ground:false});if(hit)position.set(hit.point.x,hit.point.y,hit.point.z).addScaledVector(position.clone().sub(target).normalize(),-.4);return{position,target};}
function heroCamera(){const p=hero.root.position,away=p.clone().sub(robot.root.position);away.y=0;away.normalize();const side=new THREE.Vector3(-away.z,0,away.x);return{position:p.clone().addScaledVector(away,14).addScaledVector(side,8).add(new THREE.Vector3(0,5,0)),target:p.clone().add(new THREE.Vector3(0,1.4,0))};}
function updateCamera(dt){document.body.classList.toggle('cinematic-active',!!(evacuationCinematic?.active||missionRaiders?.intro?.active||openingTitle?.active));if(evacuationCinematic?.active){evacuationCinematic.frameCamera();return;}if(mission2Mode&&missionRaiders?.intro?.active){missionRaiders.intro.frame(camera,dt);return;}if(mission3Mode&&missionRaiders?.intro?.active){missionRaiders.intro.frame(camera,dt);return;}if(lux?.active){lux.player.frame();return;}if(vampire?.active){vampire.player.frame();return;}if(ferro?.active){ferro.player.frame();return;}if(portalHero?.active){portalHero.player.frame();return;}if(hero?.active){hero.player.frame();return;}if(openingTitle?.active){openingTitle.frame(camera,dt);return;}if(['axo','ember'].includes(view)&&(view==='axo'?axo:ember)?.enabled&&!evacuationCinematic?.active){const followed=view==='axo'?axo:ember;camera.position.lerp(followed.root.position.clone().add(new THREE.Vector3(7,5,9)),1-Math.exp(-4*dt));controls.target.copy(followed.root.position);controls.update();return;}if(ninja?.active){ninja.updateCamera(dt);return;}if(view==='ninja'&&ninja){const p=ninja.root.position;camera.position.lerp(p.clone().add(new THREE.Vector3(7,5,8)),1-Math.exp(-4*dt));controls.target.lerp(p.clone().add(new THREE.Vector3(0,1.2,0)),1-Math.exp(-4*dt));}if(view==='prism'&&prism){const p=prism.root.position,narrow=camera.aspect<.85;camera.position.lerp(p.clone().add(new THREE.Vector3(narrow?12:8,narrow?5:3,narrow?15:10)),1-Math.exp(-4*dt));controls.target.lerp(p.clone().add(new THREE.Vector3(0,1.5,0)),1-Math.exp(-4*dt));}if(view==='mochi'&&mochi){const p=mochi.root.position;camera.position.lerp(p.clone().add(new THREE.Vector3(6,3,7)),1-Math.exp(-4*dt));controls.target.lerp(p.clone().add(new THREE.Vector3(0,1.2,0)),1-Math.exp(-4*dt));}if(view==='convoy'&&convoy){const bus=convoy.activeBuses[0]||convoy.buses.at(-1),p=bus.root.position,narrow=camera.aspect<.85;camera.position.lerp(p.clone().add(new THREE.Vector3(narrow?-28:-22,narrow?38:29,narrow?42:34)),1-Math.exp(-3*dt));controls.target.lerp(p.clone().add(new THREE.Vector3(4,2,0)),1-Math.exp(-3*dt));}if(view==='artillery'&&walkerSniper){const pose=artilleryCamera();camera.position.lerp(pose.position,1-Math.exp(-3*dt));controls.target.lerp(pose.target,1-Math.exp(-3*dt));}if(runner?.active){runner.updateCamera(dt);return;}if(pilot?.active){pilot.updateCamera();return;}if(view==='runner'&&runner){const pose=runnerEscortCamera();camera.position.lerp(pose.position,1-Math.exp(-4*dt));controls.target.lerp(pose.target,1-Math.exp(-4*dt));}else if(view==='hero'&&hero){const pose=heroCamera();camera.position.lerp(pose.position,1-Math.exp(-5*dt));controls.target.lerp(pose.target,1-Math.exp(-5*dt));}else if(view==='solara'&&solara){const pose=solaraCamera();camera.position.lerp(pose.position,1-Math.exp(-4*dt));controls.target.lerp(pose.target,1-Math.exp(-4*dt));}else if(view==='portal'&&portalHero){const pose=portalCamera();camera.position.lerp(pose.position,1-Math.exp(-3*dt));controls.target.lerp(pose.target,1-Math.exp(-3*dt));}else if(view==='robot'&&robot){const p=(bastionTest()?.boss||robot).root.position;camera.position.lerp(p.clone().add(new THREE.Vector3(-30,21,4)),1-Math.exp(-3*dt));controls.target.lerp(p.clone().add(new THREE.Vector3(0,11,0)),1-Math.exp(-3*dt));}else if(view==='infantry'&&soldierCrowd){const p=soldierCrowd.position();camera.position.lerp(p.clone().add(new THREE.Vector3(3.5,2.1,3.0)),1-Math.exp(-4*dt));controls.target.lerp(p.add(new THREE.Vector3(0,1.05,0)),1-Math.exp(-4*dt));}else if(view==='tank'&&tanks[0]){const goal=tanks[0].root.position.clone().add(new THREE.Vector3(-9,6,10)),target=tanks[0].root.position.clone().add(new THREE.Vector3(3,1,0));camera.position.lerp(goal,1-Math.exp(-3*dt));controls.target.lerp(target,1-Math.exp(-3*dt));}else if(view==='air'&&helicopters[0]){camera.position.lerp(helicopters[0].root.position.clone().add(new THREE.Vector3(10,5,14)),1-Math.exp(-3*dt));controls.target.lerp(helicopters[0].root.position,1-Math.exp(-3*dt));}
 let x=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0),z=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0),y=(keys.has('e')?1:0)-(keys.has('q')?1:0)+heightInput;
 if(x||z||y){view='free';camera.getWorldDirection(v3);v3.y=0;v3.normalize();const right=new THREE.Vector3().crossVectors(v3,new THREE.Vector3(0,1,0));const delta=v3.multiplyScalar(z).addScaledVector(right,x);delta.y=y;delta.multiplyScalar(dt*(keys.has('shift')?28:12));if(camera.position.y+delta.y<1)delta.y=0;camera.position.add(delta);controls.target.add(delta);$('camera-label').textContent='OBSERVER / FREE ROAM';}controls.update();}
function updateWeaponStatus(){
 const box=$('walker-weapons');box.hidden=robot.dead;
 for(const m of robot.weapons.modules){const el=$('weapon-'+m.id),percent=Math.ceil(m.health/m.maxHealth*100);el.dataset.destroyed=String(m.destroyed);el.querySelector('b').textContent=m.destroyed?'OFF':percent+'%';el.querySelector('i>span').style.width=percent+'%';el.setAttribute('aria-label',m.label+': '+(m.destroyed?'destroyed':percent+' percent durability'));}
}
function updateStats(){if(!loaded)return;if(mission2Mode&&missionRaiders?.ships){dreadBars??=new TitanBars(document.querySelector('.viewer')||document.body,{label:'DREADNOUGHT'});dreadBars.update(missionRaiders.result?[]:missionRaiders.ships.map(s=>s.ship).filter(Boolean));}if(convoy)convoyHUD.update(convoy);if(argus){$('argus-status').textContent=argus.dead?'NEUTRALIZED · CONVOY MUST STILL EXIT':'PHASE '+argus.phase+' · JOINTS '+[...argus.joints.values()].filter(j=>j.destroyed).length+'/4 DISABLED · STRIDE '+Math.round(argus.speedMultiplier*100)+'% · PYLONS '+argus.attacks.pylons.members.filter(p=>p.stage==='active').length+'/'+argus.config.attacks.pylons.maximumActive;}if(ninja)$('ninja-control-status').textContent=ninja.active?'PLAYER CONTROL':'CPU / SHURIKENS & AERIAL STRIKES';if(mochi){$('mochi-status').textContent=mochi.mode==='kawaii-cataclysm'?'KAWAII CATACLYSM / CHARGING':'PLATFORM PROPULSION / AIR SKATING';$('mochi-shields').textContent=mochi.shields;$('mochi-dazes').textContent=mochi.dazes;}if(hero){$('violet-energy-status').style.color=hero.capacitor.overloadRemaining>0||hero.capacitor.overloadProgress>=.5?'#ff9bbd':'';$('violet-energy-status').classList.toggle('is-overloading',hero.capacitor.overloadProgress>=.5);$('violet-energy-status').dataset.overload=hero.capacitor.overloadRemaining>0?'recovering':hero.capacitor.overloadProgress>0?'building':'none';$('violet-energy-status').textContent=hero.capacitor.overloadRemaining>0?'CAPACITOR OVERLOADED · '+hero.capacitor.overloadRemaining.toFixed(1)+'s':hero.capacitor.phase==='charging'?'FORCE BEAM CHARGING · '+hero.capacitor.chargeRemaining.toFixed(1)+'s':hero.capacitor.remaining>0?'FORCE BEAM · '+hero.capacitor.remaining.toFixed(1)+'s':hero.capacitor.ready?'FORCE BEAM READY'+(hero.capacitor.overloadProgress>0?' · OVERLOAD '+Math.floor(hero.capacitor.overloadProgress*100)+'%':''):'BARRIER ENERGY · '+Math.floor(hero.capacitor.amount/1200*100)+'%';}if(evacuation){const e=evacuation.diagnostics();$('evac-rescued').textContent=e.saved;$('evac-lost').textContent=e.lost;$('casualty-count').textContent=e.lost;$('casualty-fill').style.width=Math.min(100,e.lost/60*100)+'%';$('casualty-meter').setAttribute('aria-valuenow',Math.min(60,e.lost));$('casualty-meter').setAttribute('aria-valuetext',e.lost+' civilians lost');$('evac-waiting').textContent=e.waiting;$('evac-onboard').textContent=e.aboard;$('evac-phase').textContent=e.ended?(e.phase==='departing'?'EVACUATION CLOSED · HELICOPTER DEPARTING':e.phase==='destroyed'?'EVACUATION CLOSED · HELICOPTER LOST':'EVACUATION COMPLETE'):({inbound:'HELICOPTER INBOUND',landing:'HELICOPTER LANDING',boarding:'BOARDING · '+Math.ceil(e.boardingRemaining)+'s',departing:'HELICOPTER DEPARTING',returning:'NEXT HELICOPTER EN ROUTE',destroyed:'HELICOPTER LOST · REPLACEMENT EN ROUTE'}[e.phase]||e.phase)+' · NEXT GROUP '+Math.ceil(e.nextSpawn)+'s';}if(solara){$('solara-status').textContent={"ice-glide":'ICE PATH / PATROL',"ice-intercept":'GLIDING TO PLASMA ZONE',"raising-ice":'GROWING ICE DOME',"charging-fire":'CHARGING FIREBALL',"missile-defense":'INTERCEPTING MISSILES'}[solara.mode]||solara.mode;$('solara-shots').textContent=solara.shots;$('solara-blocks').textContent=solara.plasmaBlocked;$('solara-missiles').textContent=solara.missileInterceptions;}if(portalHero){$('portal-status').textContent={watching:'WATCHING / READY',teleporting:'TELEPORTING',rescuing:'EVACUATING ALLIES',casting:'PLACING PORTAL','portal-barrage':'AUTO PORTAL FIRE'}[portalHero.mode]||portalHero.mode;$('portal-count').textContent=portalHero.portals.length;$('portal-rescues').textContent=portalHero.rescues;}if(runner)$('runner-control-status').textContent=runner.active?'PLAYER CONTROL':{'roof-approach':'CPU / ROOFTOP APPROACH','roof-climb':'CPU / CLIMBING TO ROOF','roof-position':'CPU / ROOFTOP POSITION','roof-attack':'CPU / ROOFTOP ATTACK','roof-depart':'CPU / LEAVING ROOFTOP','rescue-standby':'CPU / GUARDING BLAST ZONE','rescue-approach':'CPU / RESCUE APPROACH','rescue-dash':'CPU / RESCUE DASH','missile-defense':'CPU / MISSILE DEFENSE',attack:'CPU / ATTACKING',climbing:'CPU / WALL RUN',recovering:'CPU / RECOVERING',patrol:'CPU / PATROL'}[runner.ai.mode]||'CPU CONTROL';if(hero){$('hero-status').textContent={defending:'INTERCEPTING MISSILES',patrol:'FLYING / PATROL',charging:'CHARGING FORCE',intercepting:'INTERCEPTING',blocking:'BARRIER DEPLOYED','force-charge':'CHARGING FORCE BEAM','force-beam':'SUSTAINED FORCE BEAM'}[hero.mode];$('hero-shots').textContent=hero.shots;$('hero-saves').textContent=hero.rescues;if(robotMissiles){const m=robotMissiles.diagnostics();$('missile-defense-status').textContent=(arsenal?.phase==='warning'?'POD WARNING / LAUNCH IMMINENT':m.active||m.pending?'MISSILES INBOUND '+m.active:robot.isWeaponWorking('missiles')?'SHOULDER POD / STANDBY':'SHOULDER POD / DESTROYED')+' · '+m.intercepted+' SHOT DOWN';}}updateWeaponStatus();$('walker-weapons').hidden=!!bastionTest()||mission2Mode||mission3Mode;if(evacuation)document.querySelector('.robot-readout').hidden=!!bastionTest();const miniBoss=missionRaiders?.miniBossActive?missionRaiders.miniBoss:null,armyRonin=armyMission&&robot.dead&&missionRaiders?.ronin?.spawned&&missionRaiders.ronin.combatUnit?.alive?missionRaiders.ronin:null,hudBoss=argus||bastionTest()?.boss||(testingArena?.pyroclast?.spawned?testingArena.pyroclast:null)||(testingArena?.titan?.spawned?testingArena.titan:null)||(testingArena?.dreadnought?.spawned?testingArena.dreadnought:null)||miniBoss||armyRonin||(mission3Mode&&missionRaiders?.bossHud?missionRaiders.bossHud():null)||(mission2Mode&&missionRaiders?.fleetHud?missionRaiders.fleetHud():null)||robot,health=hudBoss.combatUnit.health/hudBoss.combatUnit.maxHealth;hudBossUnit=hudBoss.combatUnit;$('robot-health').style.width=(health*100)+'%';document.querySelector('.boss-health-hud')?.classList.toggle('is-fleet-hidden',mission2Mode);$('boss-hp-meter').setAttribute('aria-valuenow',Math.round(health*100));$('boss-hp-meter').setAttribute('aria-label',armyRonin?'Astra Ronin health':mission3Mode&&missionRaiders?.bossHud?.()?'Pyroclast health':miniBoss?missionRaiders.miniBossName+' mini-boss health':argus||bastionTest()||testingArena?.pyroclast?.spawned||testingArena?.titan?.spawned||testingArena?.dreadnought?.spawned?'Boss health':'Siege Walker weapon integrity: destroy all four weapons');if(armyMission){const fleet=mission2Mode?missionRaiders?.fleetHud?.():null,label=mission3Mode?'PYROCLAST':fleet?'DREADNOUGHT FLEET · '+fleet.remaining+' / '+fleet.total:armyRonin?'ASTRA RONIN':'SIEGE WALKER · WEAPONS',b=document.querySelector('.boss-health-hud b');if(b.textContent!==label)b.textContent=label;}document.querySelector('.boss-health-hud b').title=argus||bastionTest()||miniBoss||armyRonin?'':'Destroy all four weapons to defeat the Walker';document.querySelector('.robot-readout')?.classList.toggle('is-defeated',!!robot.dead);$('robot-status').textContent=robot.dead?'':robot.stunRemaining>0?(robot.stunKind==='weakpoint'?'CORE OVERLOAD / STAGGERED':'ELECTRIFIED / STUNNED'):arsenal?.phase==='startup'?'ATTACKS IN '+arsenal.diagnostics().startupRemaining.toFixed(1)+' s':arsenal?.phase==='recovery'?'WEAPON CHANGE / '+arsenal.diagnostics().delayRemaining.toFixed(1)+' s':walkerSniper?.busy?'SNIPER CANNON / '+(walkerSniper.shells.some(s=>s.state==='warning')?(walkerSniper.shells[0].lockedAt?'LOCKED':'TARGETING'):'SHOT IN FLIGHT'):robot.weapon.phase==='charging'?'CANNON CHARGING':robot.weapon.phase==='firing'?'ENERGY BEAM / FIRING':arsenal?.phase==='disarmed'?'MAIN WEAPONS OFFLINE':health<.3?'WEAPONS CRITICAL':health<.65?'WEAPONS DAMAGED':'HOSTILE / ACTIVE';$('robot-percent').textContent=Math.ceil(health*100)+'%';for(const [id,team]of [['north-count',0],['south-count',1]]){const alive=unitDamage.units.filter(u=>u.alive&&u.entity.team===team);$(id).textContent=alive.filter(u=>u.kind==='tank').length+' ARMOR · '+alive.filter(u=>u.kind==='helicopter').length+' AIR · '+alive.filter(u=>u.kind==='infantry').length+' INFANTRY';}$('time').textContent=String(Math.floor(simTime/60)).padStart(2,'0')+':'+String(Math.floor(simTime%60)).padStart(2,'0');bastionTest()?.hud();}
// City Battle restores normal weapon HP; other scenes retain the temporary test scale.
// Every character's alternate looks live in model-options.js. ?kage=cyber|frog|armored|classic still overrides Kage's saved
// choice for testing without replacing it.
function readKageModel(){
 modelOptions.override('ninja',new URLSearchParams(location.search).get('kage'));
 return modelOptions.get('ninja');
}
function loadKageArmor(variant){
 const asset=variant==='textured'?'kage-model.glb?v=1':variant==='cyber'?'kage-cyber.glb?v=456':variant==='frog'?'kage-frog.glb?v=390':'kage-armored.glb?v=390';
 const load=new GLTFLoader().loadAsync('city-assets/licensed-characters/'+asset);
 // Without the textured model (a separate private file) Kage keeps the Cyber Ninja look.
 return variant==='textured'?load.catch(()=>loadKageArmor('cyber')):load;
}
async function initialize(){try{const [g,data,infantryModel,infantryMotion,cockpit,robotModel,robotSpec,heroModel,heroSpec,runnerModel,runnerSpec,missileModel,portalModel,portalSpec,humanoid,solaraModel,solaraSpec]=await Promise.all([new GLTFLoader().loadAsync('city-assets/city-kit.glb'),fetch('city-assets/city-layout.json').then(r=>{if(!r.ok)throw Error('layout request failed');return r.json()}),new GLTFLoader().loadAsync('city-assets/soldier-parts.glb'),fetch('city-assets/soldier-motion.json').then(r=>{if(!r.ok)throw Error('soldier motion request failed');return r.json()}),new GLTFLoader().loadAsync('city-assets/cockpit.glb'),new GLTFLoader().loadAsync(cyberpunkCity?'city-assets/siege-walker-cyber.glb?v=314':'city-assets/siege-walker.glb?v=plasma-18'),fetch(cyberpunkCity?'city-assets/siege-walker-cyber.json?v=314':'city-assets/siege-walker.json?v=plasma-18').then(r=>r.json()),new GLTFLoader().loadAsync('city-assets/violet-sentinel.glb'),fetch('city-assets/violet-sentinel.json').then(r=>r.json()),new GLTFLoader().loadAsync('city-assets/volt-runner.glb?v=runner-ai-7'),fetch('city-assets/volt-runner.json?v=runner-ai-7').then(r=>r.json()),cyberpunkCity?null:new GLTFLoader().loadAsync('city-assets/robot-missile.glb?v=salvo-9'),new GLTFLoader().loadAsync('city-assets/rift-warden.glb?v=portals-15'),fetch('city-assets/rift-warden.json?v=portals-15').then(r=>r.json()),new GLTFLoader().loadAsync('city-assets/licensed-characters/humanoid.glb?v=characters-24'),new GLTFLoader().loadAsync('city-assets/solara-frost.glb?v=solara-model-29'),fetch('city-assets/solara-frost.json?v=solara-model-29').then(r=>{if(!r.ok)throw Error('Solara spec request failed');return r.json();})]);readKageModel();modelOptions.markLoaded();
 const [shurikenModel,kunaiModel,kageArmor,voltArmor,violetArmor,riftArmor]=await Promise.all([new GLTFLoader().loadAsync('city-assets/kage-shuriken.glb?v=original-shuriken-441'),new GLTFLoader().loadAsync('city-assets/kage-kunai.glb?v=original-kunai-441'),readKageModel()!=='classic'?loadKageArmor(readKageModel()).catch(error=>{console.warn('Kage armor unavailable; using the classic model.',error);return null;}):null,modelOptions.get('volt')==='classic'?null:new GLTFLoader().loadAsync('city-assets/licensed-characters/volt-armored.glb?v=r378x').catch(error=>{console.warn('Volt armor unavailable; using the classic model.',error);return null; }),modelOptions.get('violet')==='classic'?null:new GLTFLoader().loadAsync('city-assets/licensed-characters/violet-armored.glb?v=r378x').catch(error=>{
  console.warn('Violet armor unavailable; using the classic model.',error);return null;
 }),modelOptions.get('rift')==='classic'?null:new GLTFLoader().loadAsync('city-assets/licensed-characters/rift-armored.glb?v=r378x').catch(error=>{
  console.warn('Rift Warden armor unavailable; using the classic model.',error);return null;
 })]);const spiderModel=(testingMode||districtMode)?await new GLTFLoader().loadAsync('city-assets/licensed-robots/breaker-spider.glb?v=spider-breaker-263'):null;// User-supplied textured bodies for the Astra Ronin and Pyroclast (private assets; absent from public builds, where
 // they keep their procedural looks).
 // Mochi Pink's textured model (a separate private file); without it she keeps the colored humanoid body.
 const mochiTexturedModel=await new GLTFLoader().loadAsync('city-assets/licensed-characters/mochi-model.glb?v=1').catch(()=>null);
 const [roninTexturedModel,pyroclastTexturedModel]=await Promise.all([testingMode||liberationMode||armyMission?new GLTFLoader().loadAsync('city-assets/licensed-characters/ronin-model.glb?v=1').catch(()=>null):null,
  testingMode||liberationMode||mission3Mode?new GLTFLoader().loadAsync('city-assets/licensed-characters/pyroclast-model.glb?v=pyro-4').catch(()=>null):null]);
 const vanguardModel=testingMode||liberationMode||armyMission?await new GLTFLoader().loadAsync('city-assets/forge-mecha/vanguard-07-starfox.glb?v=500').catch(error=>{console.warn('VANGUARD-07 unavailable; the Astra Ronin keeps its original look.',error);return null;}):null;const dreadnoughtModel=testingMode||liberationMode||mission2Mode?await new GLTFLoader().loadAsync('city-assets/quaternius/imperial-dreadnought.glb?v=501').catch(error=>{console.warn('DREADNOUGHT unavailable; its preset is disabled.',error);document.querySelector('#test-enemy-preset option[value=dreadnought]')?.remove();return null;}):null;const titanModel=testingMode||liberationMode||mission4Mode?await import('./forge-mecha.js?v=titan-cobalt-1').then(m=>m.loadForgeMecha(new GLTFLoader(),'titan-06')).catch(error=>{console.warn('TITAN-06 unavailable; its preset is disabled.',error);return null;}):null;extract(g);if(cyberpunkCity){const [cityModel,cityManifest]=await Promise.all([new GLTFLoader().loadAsync(ASSET_CITY.modelUrl),fetch(ASSET_CITY.manifestUrl).then(r=>{if(!r.ok)throw Error('City asset manifest unavailable');return r.json();})]);assetCity=new AssetCity(cityModel,cityManifest);}layout=testingMode?{...data,buildings:COMBAT_ARENA.buildings.map((position,i)=>({...data.buildings[i],id:'TEST-'+i,...position,floors:position.floors??12}))}:districtMode?{...data,buildings:assetCity.fitEvacuationBuildings(defenseMode?waveDefenseBuildings(mission1CityBuildings(data.buildings)):(mission1Mode?(armyMission?(list=>{const all=mission1CityBuildings(list).concat(mission1LaneBuildings()).filter(t=>!MISSION1_CLEARED_TOWERS.includes(t.id)&&insideMission1Map(t));return mission2Mode?mission2CityBuildings(all):all;}):mission1CityBuildings):evacuationCityBuildings)(data.buildings))}:data;
// Mission 3 starts in a burning street: the buildings right in front of the hero are cleared and left as burning rubble.
if(mission3Mode){const start=MISSION1_HERO_START,zone={halfWidth:45,ahead:85,minBehind:5},kept=[],cleared=[];for(const b of layout.buildings){const dz=start.z-b.z,inFront=dz>=zone.minBehind&&dz<=zone.ahead&&Math.abs(b.x-start.x)<=zone.halfWidth,flankCover=b.floors<=4&&Math.abs(b.x-start.x)>26,ruined=!inFront&&b.floors>4&&Math.hypot(b.x-start.x,b.z-start.z)>40&&((Math.abs(Math.round(b.x*7+b.z*13))%10)<3);(inFront&&!flankCover||ruined?cleared:kept).push(b);}layout={...layout,buildings:kept};mission3ClearedBuildings=cleared;}
if(port){
 port.fitPortTowers(assetCity,layout.buildings);
 port.addPortDistrict(scene,layout.buildings,districtRoads,RELAY,districtBounds,groundMat,asphalt);
}
soldierParts=infantryModel;soldierMotion=infantryMotion;humanoidModel=humanoid;// Rainbow Star and Cinder Fang share the humanoid body now that the female model is not deployed.
HeroRagdoll.world={ground:terrainHeight,trace:(from,to)=>traceImpact(from,to,{sections:arenaSections(),ground:false}),bounds:()=>runner?.motion?.bounds||null};const female=humanoid;physics=new DestructionWorld({maxDynamic:innerWidth<700?110:160,playerReserve:innerWidth<700?20:28,onDamage:buildingDamaged,onDetach:syncChunkColor,onFreeze:syncChunk,onMove:syncChunk,onCollapse:(id,f)=>{missionRaiders?.fire?.removeBuilding(id);feed(id+' · structural supports failed. Floors '+(f+1)+' and above collapsing.');const b=buildingRecords.get(id);emitParticle('smoke',new THREE.Vector3(b.x,f*3+2,b.z),9,.9);},onBuildingDestroyed:id=>missionRaiders?.fire?.removeBuilding(id)});addChunks();
 if(assetCity){
  const {loadPackagedCityTextures}=await import('./asset-city-textures.js?v=r378x');
  await loadPackagedCityTextures(assetCity);
 }
 beamEffect=new EnergyBeamEffect(scene);robot=new SiegeWalker(scene,robotModel,robotSpec,{onCrush:w=>crushWalkerContacts(physics,w),getFallTarget:armyMission&&!mission2Mode&&!mission3Mode?fallTargetBuilding:null,onTargetImpact:walkerBuildingImpact,weaponHealthMultiplier:!evacuationMode&&!testingMode&&!convoyMode?1/WALKER_WEAPON_HEALTH_SCALE:1,onFire:()=>{shotsFired++;feed('Siege Walker unleashed its energy beam.');},onBeam:updateCannonBeam,onDebris:spec=>physics.addWreck(spec),onRemoveDebris:body=>{robotDeathEffects.removePart(body);physics.removeWreck(body);},onDeath:(point,options)=>{robotDeathEffects.explode(point,options);if(options?.large&&options.secondary)grandExplosion(point);},onWreck:registerRobotWreck,onWeaponDestroyed:module=>{arsenal?.weaponDestroyed(module.id,robot,robotMissiles,walkerSniper);refreshUnitShapes();feed(module.label+' DESTROYED · weapon offline.');updateStats();},onFootfall:p=>{
  const at=new THREE.Vector3(p.x,.18,p.z);
  emitParticle('smoke',at,robot.dead?9:3,robot.dead ? .62 : .22);
  if(robot.dead)sfx.play('titanStep',{at,rate:.78,volume:.8});
 },onEffect:(p,smoke)=>{emitParticle('smoke',p,smoke?2:14,smoke?.45:1.2);if(!smoke){emitParticle('spark',p,28);particles.push({kind:'flash',p:p.clone(),v:new THREE.Vector3(),life:.4,max:.4,size:5,scale:1});}}});if(!districtMode&&!testingMode&&!convoyMode){makeTanks();makeHelicopters();makeTroops();}else if(armyMission&&!mission3Mode){makeTanks();makeHelicopters();makeTroops();layoutAllies();}addProps();addTerrain();registerUnits();robotMissiles=new RobotMissiles(scene,missileModel,{cyberpunk:cyberpunkCity,redirect:(p,a,b)=>portalHero?.redirect(p,a,b),autoFire:false,canLaunch:()=>robot.isWeaponWorking('missiles')&&!robot.stunRemaining&&!['charging','firing'].includes(robot.weapon.phase),getMuzzles:()=>Array.from({length:6},(_,i)=>({position:robot.nodes.rocket_pod.localToWorld(new THREE.Vector3((i%3-1)*.94,.8+Math.floor(i/3)*.94,2.5)),direction:new THREE.Vector3(0,0,1).transformDirection(robot.nodes.rocket_pod.matrixWorld)})),getTargets:()=>{if(testingArena)return testingArena.heroUnits().filter(walkerAware);if(evacuation)return evacuationTargets(true);if(mission1Mode)return missionWalkerTargets('missiles');const u=unitDamage.units;return [u.find(v=>v.kind==='helicopter'&&v.entity.team===0&&v.alive&&v.id!==pilot?.active?.combatUnit?.id),u.find(v=>v.kind==='tank'&&v.entity.team===1&&v.alive),u.find(v=>v.kind==='infantry'&&v.entity.team===0&&v.alive),u.find(v=>v.kind==='helicopter'&&v.entity.team===1&&v.alive&&v.id!==pilot?.active?.combatUnit?.id),u.find(v=>v.kind==='tank'&&v.entity.team===0&&v.alive),u.find(v=>v.kind==='infantry'&&v.entity.team===1&&v.alive)].filter(Boolean);},isRobotAlive:()=>!!robot.combatUnit?.alive,traceWorld:(a,b,r)=>traceWorld(a,b,{radius:r,owner:'siege-walker',includeMissiles:false}),onImpact:(p,hit,id)=>explosion(p.clone(),18,WALKER_MISSILE_BLAST_RADIUS,'rocket',false,hit,'siege-walker',id),onBurst:p=>missileExplosions.burst(p,{air:true}),onTrail:p=>emitParticle('smoke',p,1,.19),onLaunch:p=>{shotsFired++;robot.podRecoil=.18;emitParticle('spark',p,5,1.2);},onSalvo:()=>feed('Shoulder pod launching '+WALKER_SALVO_SIZE+' missiles. Heroes intercepting.')} );walkerSniper=new WalkerSniper(scene,{
 canFire:()=>!!robot.combatUnit?.alive&&robot.isWeaponWorking('plasma')&&!robot.stunRemaining,
 getMuzzle:(target,dt)=>robot.aimPlasma(target,dt),
 getTargets:()=>{
  if(testingArena)return testingArena.heroUnits().filter(walkerAware);
  if(mission1Mode)return missionWalkerTargets('plasma');
  if(!evacuation)return unitDamage.units.filter(u=>['tank','infantry'].includes(u.kind));
  const visible=evacuationTargets().filter(u=>u.kind!=='helicopter'),priority=evacuation.waveTarget(visible);
  return priority?[priority,...visible.filter(u=>u!==priority)]:visible;
 },
 traceCover:(a,b)=>traceImpact(a,b,{sections:physics.chunks,ground:false}),
 traceShot:(a,b,r)=>{
  let hit=traceVioletBarrier(a,b,traceWorld(a,b,{radius:r,owner:'siege-walker',moving:true,livingOnly:true,includeMissiles:false,extraTargets:raiderHeroTargets()}),r);
  for(const barrier of solara?.barriers()||[]){
   if(!barrier.active)continue;
   const t=barrier.trace(a,b,r);
   if(t!==null&&(!hit||t<hit.t))hit={kind:'ice-barrier',barrier,t,point:a.clone().lerp(b,t)};
  }
  return hit;
 },
 redirect:(shot,a,b)=>portalHero?.redirect(shot,a,b),
 onImpact:sniperImpact,
 onLaunch:p=>{robot.plasmaRecoil=.42;shotsFired++;emitParticle('spark',p,18,1.8);},
 onEvent:feed
 });arsenal=new RobotArsenal({plasma:true});hero=new VioletHero(scene,heroModel,heroSpec,{redirect:(p,a,b)=>portalHero?.redirect(p,a,b),onPowerHit:violetPowerHit,characterModel:violetArmor||humanoid,getRobot:heroRobot,getMissileTarget:from=>robotMissiles.selectThreat(from,'violet'),claimMissile:m=>robotMissiles.claim(m,'violet'),buildings:layout.buildings,onEvent:feed,traceOrb:(from,to)=>traceWorld(from,to,{radius:.48,allied:true,livingOnly:!!hero?.active}),onOrbHit:violetOrbImpact});beamCombat=new BeamCombat({instantKinds:armyMission?['tank','helicopter']:[],physics,units:unitDamage,onDebris:p=>{const point=new THREE.Vector3().copy(p);emitParticle('spark',point,6,.9);emitParticle('smoke',point,1,.65);},getHeroTargets:playerHitTargets,onHeroHit:(u,p,power)=>u.entity.receiveEyeHit(p,power,undefined,robot.root.position),getTerrainHit:traceTerrain,getBarriers:()=>[...(hero?.barriers()||[]),...(mochi?.barriers()||[])],onImpact:(p,collision)=>{weaponImpacts.beam++;if(collision.kind==='shield'||collision.section)return;emitParticle('spark',new THREE.Vector3(p.x,p.y,p.z),7,1.8);emitParticle('smoke',new THREE.Vector3(p.x,p.y,p.z),2,.8);}});runner=new Speedster({scene,camera,controls,canvas:renderer.domElement,model:runnerModel,spec:runnerSpec,characterModel:voltArmor||humanoid,getBuildings:()=>layout.buildings,getRobot:heroRobot,getMissileTarget:from=>robotMissiles.selectThreat(from,'volt',m=>traceWorld(from,m.position,{radius:.1,allied:true})?.missile===m)||robotMissiles.selectThreat(from,'volt'),getAimTargets:()=>[...(robotMissiles?.missiles||[]).filter(m=>m.alive).map(m=>({id:m.id,kind:'missile',position:m.position})),...unitDamage.units.filter(u=>u.alive&&u.kind==='robot'&&u.entity!==bastionTest()?.boss).flatMap(u=>u.shapes.filter(shape=>shape.part!=='capacitor').map((shape,i)=>({id:u.id+'-'+(shape.part||i),unitId:u.id,kind:'robot',position:shape.center,half:shape.half,rotation:shape.rotation})))],getSections:arenaSections,traceAim:(from,to,options={})=>options.sectionsOnly?traceImpact(from,to,{sections:arenaSections(),ground:false}):traceWorld(from,to,{...options,allied:!!options.allied,includeVoltOrb:options.includeVoltOrb??!!runner?.active}),getStormSections:()=>physics.chunks,dashChargeMultiplier:()=>defenseMode&&missionRaiders?.upgrades.has('dash')?1.3:0,getStormTarget:voltGroundTarget,onStormHit:voltStormHit,onStormStrikeBuildings:buildings=>{for(const id of buildings)physics.checkSupports(id);},onElectric:electricAttack,thunderBlastTargets:(o,r,s)=>thunderBlastTargets(o,r,s),onThunderHit:(hit,power,seconds,charge=null,direction=null,damageKind='thunder-punch')=>{
  const before=droneEngineHealth(hit);
  const damage=damageRobotHit(hit,hit.unit.entity.punchPower?.(power,hit.part)??power,damageKind,true,null,{direction});
  const dealt=damage>0||droneEngineHealth(hit)<before;
  const enemy=hit.unit.entity;
  if(dealt&&hit.unit.alive&&![robot,argus,bastionTest()?.boss,testingArena?.ronin].includes(enemy))enemy.stun?.(seconds);
  // A Thunder Punch at 75% charge or more (Pyroclast's ragdoll.minCharge) knocks a flyer such as Pyroclast out of the air as a ragdoll.
  if(dealt&&hit.unit.alive&&charge&&direction&&typeof enemy.punchRagdoll==='function'&&charge.p>=(enemy.config?.ragdoll?.minCharge??.75)){const v=new THREE.Vector3().copy(direction).setY(0);if(v.lengthSq()<1e-6)v.set(0,0,1);v.normalize().multiplyScalar(14+22*charge.p);v.y=6+8*charge.p;enemy.punchRagdoll(v,charge.p);}
  // A highly charged punch that kills a mini-boss flings it as a ragdoll.
  if(dealt&&!hit.unit.alive&&charge&&direction&&charge.p>=.6&&typeof enemy.ragdollDeath==='function'){const v=new THREE.Vector3().copy(direction).setY(0).normalize().multiplyScalar(16+26*charge.p);v.y=9+11*charge.p;enemy.ragdollDeath(v,charge.p);}
  return dealt;
 },onThunderImpact:(point,connected,charge=0)=>{
  // A connected Thunder Punch freezes the world for a beat (hit-stop) and kicks the camera hard; both grow with the
  // charge discharged (0 at the 25-charge minimum, 1 at a full 100).
  droneImpactShake=Math.max(droneImpactShake,connected?1+1.6*charge:.25+.6*charge);if(connected)juice.freeze(.085+.11*charge);
  if(connected)emitParticle('spark',new THREE.Vector3().copy(point),Math.round(20+40*charge),1.3+1.2*charge);
 },onCriticalMass:criticalMassBurst,onWeldHit:weldingBeamHit,onDashHit:(hit,power)=>weldingBeamHit(hit,power,'electric-dash'),robotPreparing:()=>heroRobot()===robot?arsenal.preparing(robot,walkerSniper):heroRobot().windup>0,onStun:(hit)=>{if(hit.unit!==robot.combatUnit){const target=hit.unit.entity;target.stun(VOLT_STUN.duration);const damage=liberationMode?damageRobotHit(hit,VOLT_STUN.damage,'stun',true):hit.unit.entity===bastionTest()?.boss?bastionTest().boss.applyHit(hit,VOLT_STUN.damage,'overload-'+runner.stunShots):unitDamage.hurt(hit.unit,VOLT_STUN.damage,hit.point,hit.part);if(!liberationMode){target.recordHit('stun',null,damage);if(damage>0)alertAfterPlayerHit(hit.unit,runner);}feed(target===argus?'Volt overload — ARGUS stunned!':'Volt overload — raider stunned!');return true;}arsenal.interrupt(robot,robotMissiles,walkerSniper);eyeBeams?.cycle.cancel();robot.stun(VOLT_STUN.duration);damageRobotHit(hit,VOLT_STUN.damage,'stun',runner.active);feed('Volt overload — robot stunned!');return true;},getUnits:()=>unitDamage.units,getThreats:portalThreats,traceThreat:(a,b,p)=>traceWorld(a,b,{radius:p.radius??.12,owner:p.owner,includeMissiles:false}),onMoveUnit:moveDashAlly,onPhaseUnit:phaseDashAlly,onEvent:feed,isPaused:()=>paused||liberationMode&&(missionRaiders?.upgradePending||missionRaiders?.ended),onEnter:()=>{queueMicrotask(startDesktopPlay);ninja?.exit();pilot?.exit();view='runner';document.querySelector('.viewer').classList.remove('is-solara-view');paused=false;speed=1;keys.clear();heightInput=0;$('pause').textContent='Ⅱ';$('pause').setAttribute('aria-label','Pause simulation');document.querySelectorAll('[data-speed]').forEach(b=>{b.disabled=true;b.classList.toggle('active',b.dataset.speed==='1')});document.querySelectorAll('[data-view]').forEach(b=>b.classList.remove('selected'));feed('Volt Rush controlled. Run toward a wall to climb.');},onExit:()=>{view='free';keys.clear();document.querySelectorAll('[data-speed]').forEach(b=>b.disabled=false);$('camera-label').textContent='OBSERVER / FREE ORBIT';feed('Volt Rush returned to CPU control.');}});$('helicopter-picks').hidden=!HELICOPTER_PILOT_ENABLED;pilot=new HelicopterPilot({scene,camera,controls,canvas:renderer.domElement,helicopters,cockpit,traceAim:(from,to,owner)=>traceWorld(from,to,{owner}),getSections:arenaSections,isPaused:()=>paused,onEnter:h=>{queueMicrotask(startDesktopPlay);ninja?.exit();view='pilot';document.querySelector('.viewer').classList.remove('is-solara-view');paused=false;speed=1;keys.clear();heightInput=0;$('pause').textContent='Ⅱ';$('pause').setAttribute('aria-label','Pause simulation');document.querySelectorAll('[data-speed]').forEach(b=>{b.disabled=true;b.classList.toggle('active',b.dataset.speed==='1')});document.querySelectorAll('[data-view]').forEach(b=>b.classList.remove('selected'));feed('Manual flight · drag to aim, then launch a rocket.');},onExit:h=>{h.phase-=simTime*.055;view='free';keys.clear();document.querySelectorAll('[data-speed]').forEach(b=>b.disabled=false);$('camera-label').textContent='OBSERVER / FREE ORBIT';feed('Pilot released. Rotorcraft returning to its patrol.');},isBlocked:()=>!!(runner?.active||ninja?.active),onMissile:(from,to,team)=>fire(from,to,team,'rocket',true,pilot.active.combatUnit.id)});portalHero=new PortalHero(scene,portalModel,portalSpec,{characterModel:riftArmor||humanoid,getRobot:heroRobot,getUnits:()=>unitDamage.units,getThreats:portalThreats,traceThreat:(a,b,p)=>p.owner?.startsWith('combat-drone-')?traceDroneRound(a,b,p.owner,p.radius):traceWorld(a,b,{radius:p.radius??.12,owner:p.owner,includeMissiles:false}),traceBolt:(a,b)=>traceWorld(a,b,{radius:.10,allied:true}),isExitClear:portalExitClear,onTeleport:teleportFriendly,onBoltHit:portalBoltHit,onEvent:feed,getTravelPositions:portalTravelPositions});solara=new SolaraHero(scene,solaraModel,solaraSpec,female,{redirect:(p,a,b)=>portalHero?.redirect(p,a,b),getRobot:heroRobot,getUnits:()=>unitDamage.units,getThreats:()=>walkerSniper.threats(),getMissileTarget:selectSolaraMissile,claimMissile:(m,seconds)=>robotMissiles.claim(m,'solara',seconds),traceFireball:(a,b)=>traceWorld(a,b,{radius:.34,allied:true}),onFireballHit:(hit,p)=>{if(hit.orb)return bastionTest().boss.applyHit(hit,90,'hero-'+simTime);if(hit.missile)return hurtAnyMissile(hit.missile,60,'solara');if(hit.unit?.kind==='robot'&&hit.unit.alive){return damageRobotHit(hit,90,'fire');}if(hit.section)physics.impact(p,10,1.7,hit.section,{source:'solara-frost'});return 0;},onEvent:feed,buildings:layout.buildings});eyeBeams=new RobotEyeBeams(scene,{redirect:(p,a,b)=>portalHero?.redirect(p,a,b),getRobot:()=>robot,getRunner:()=>runner,canAttack:()=>!robot.stunRemaining&&(!evacuation||evacuation.visible(robot.root.position.clone().add(new THREE.Vector3(0,18,0)),runner.root.position))&&['recovery','disarmed'].includes(arsenal.phase)&&!['charging','firing'].includes(robot.weapon.phase)&&!walkerSniper.busy&&!robotMissiles.pending&&(arsenal.phase==='disarmed'||eyeBeams?.cycle.phase!=='idle'||arsenal.delaySeconds-arsenal.elapsed>2.2),traceWorld:(a,b,r)=>traceWorld(a,b,{radius:r,owner:'siege-walker',moving:true,includeMissiles:false}),onLaunch:from=>{shotsFired++;sfx.play('eyeLaser',{at:from,volume:1.1});},onImpact:(p,hit)=>{if(absorbBubble(hit,p))return;if(hit.kind!=='speedster'){if(hit.unit?.kind!=='hero')playerBlastFeedback(p,1.2,18);physics.impact(p,5,1.1,hit.section||null,{source:'siege-walker'});unitDamage.blast(p,{direct:hit.unit||null,power:18,radius:1.2,filter:u=>u.kind!=='robot'&&!mochi?.protects(u)});}emitParticle('spark',p,8,1.1);particles.push({kind:'flash',p:p.clone(),v:new THREE.Vector3(),life:.16,max:.16,size:.55,scale:1});}});mochi=new MochiHero(scene,mochiTexturedModel||humanoid,{getRobot:heroRobot,getUnits:()=>unitDamage.units.filter(u=>u.alive&&u.kind!=='robot'),getThreats:portalThreats,traceWave:(a,b)=>traceWorld(a,b,{radius:.3,allied:true}),redirect:(p,a,b)=>portalHero?.redirect(p,a,b),onJoyHit:(hit,p)=>{if(hit.orb)return bastionTest().boss.applyHit(hit,MOCHI.damage,'hero-'+simTime);if(hit.missile)return hurtAnyMissile(hit.missile,100,'mochi');if(hit.unit?.kind!=='robot'||!hit.unit.alive)return 0;const target=hit.unit.entity;if(target===robot){arsenal.interrupt(robot,robotMissiles,walkerSniper);eyeBeams.cycle.cancel();}target.stun(MOCHI.dazeSeconds,'joy');return damageRobotHit(hit,MOCHI.damage,'joy');},onEvent:feed,buildings:layout.buildings});ninja=new NinjaHero({hasBackstabDash:()=>defenseMode&&missionRaiders?.upgrades.has('backstab-dash'),hasExtraAirJump:()=>defenseMode&&missionRaiders?.upgrades.has('extra-air-jump'),kunaiModel,shurikenModel,shurikenConfig:await fetch('ninja-shuriken-config.json?v=digital-shuriken-damage-1').then(r=>r.json()),scene,model:kageArmor||humanoid,camera,controls,canvas:renderer.domElement,getSections:arenaSections,traceWorld:(a,b,options={})=>options.sectionsOnly?traceImpact(a,b,{sections:arenaSections(),ground:false,radius:.15}):traceWorld(a,b,{...options,livingOnly:true}),onHit:ninjaHit,getRobot:heroRobot,getDashEnemies:()=>unitDamage.units.filter(u=>u.kind==='robot'&&u.alive),getMissile:from=>robotMissiles.selectThreat(from,'ninja'),getAttackThreats:()=>robotMissiles?.missiles||[],getSmokeThreats:()=>{const people=civilianScene()?.civilians||[],danger=targetedCivilianGroups(people,{walker:robot,missiles:robotMissiles?.missiles,plasma:walkerSniper?.shells,plasmaClock:walkerSniper?.clock});return people.filter(c=>c.unit.alive&&danger.has(c.group||c)).map(c=>c.root.position);},redirect:(p,a,b)=>portalHero?.redirect(p,a,b),isPaused:()=>paused||liberationMode&&(missionRaiders?.upgradePending||missionRaiders?.ended),onEnter:()=>{queueMicrotask(startDesktopPlay);runner?.exit();pilot?.exit();view='ninja';keys.clear();heightInput=0;paused=false;speed=1;$('pause').textContent='Ⅱ';$('pause').setAttribute('aria-label','Pause simulation');document.querySelector('.viewer').classList.remove('is-solara-view');document.querySelectorAll('[data-speed]').forEach(b=>{b.disabled=true;b.classList.toggle('active',b.dataset.speed==='1');});document.querySelectorAll('[data-view]').forEach(b=>b.classList.remove('selected'));$('camera-label').textContent='KAGE / PLAYER CONTROL';feed('Kage controlled. Jump twice, or jump near a wall to spring upward. Air dash kills reset the dash.');},onExit:()=>{view='free';keys.clear();document.querySelectorAll('[data-speed]').forEach(b=>b.disabled=false);$('camera-label').textContent='OBSERVER / FREE ORBIT';}});for(const event of ['pointerdown','keydown'])window.addEventListener(event,()=>runner.feedback.unlock(),{once:true});if(evacuationMode){evacuation=new EvacuationScene(scene,unitDamage,{onWave:()=>{if(!['charging','firing'].includes(robot.weapon.phase)){robot.target=null;robot.aiming=false;}},visible:districtVisible,onEvent:feed,isPathClear:evacuationPathClear,maintainLandingZone:maintainEvacPad,getGroundHeight:terrainHeight});}
if(districtMode){
 // Building damage per unit of Bruiser bolt damage (a 14-damage bolt hits a building with 14 x this).
const BRUISER_BUILDING_DAMAGE=1.6;
const bruiserOptions={spiderModel,onDeathFx:(point,sparks,smoke,scale)=>{emitParticle('spark',point,sparks,scale);emitParticle('smoke',point,smoke,scale*1.2);},isRooftopHero,onDebris:spec=>physics.addWreck(spec),onRemoveDebris:body=>{robotDeathEffects.removePart(body);physics.removeWreck(body);},onDeath:(point,options)=>robotDeathEffects.explode(point,options),onWreck:registerRobotWreck,visible:districtVisible,isPathClear:(a,b)=>!traceImpact(new THREE.Vector3(a.x,a.y+1.3,a.z),new THREE.Vector3(b.x,b.y+1.3,b.z),{sections:physics.chunks,ground:false,radius:1.45*RAIDER_COMBAT.modelScale}),trace:traceRaiderProjectile,onStructureHit:(hit,bolt)=>{if(hit.section)physics.impact(new THREE.Vector3().copy(hit.point),(bolt.damage??14)*BRUISER_BUILDING_DAMAGE,1.5,hit.section,{source:'bruiser'});},onHeroHit:(unit,point,power,from)=>{unit.entity.receiveEyeHit?.(point,power,undefined,from);emitParticle('spark',new THREE.Vector3().copy(point),8,.5);particles.push({kind:'flash',p:new THREE.Vector3().copy(point),v:new THREE.Vector3(),life:.15,max:.15,size:.5,scale:1});},redirect:(p,a,b)=>portalHero?.redirect(p,a,b),onEvent:feed};
 if(evacuation){
  evacuation.raider=new EvacRaiderWaves(scene,unitDamage,{
   ...bruiserOptions,canSpawn:()=>!robot.dead&&robot.combatUnit.alive,
   landing:evacuation.landing,getHelicopter:()=>evacuation.heli,
   getTargets:()=>[...raiderHeroTargets(),...evacuation.civilians.map(c=>c.unit)]
  });
 }else{
  const WaveController=liberationMode?CityLiberation:defenseMode?(mission4Mode?Mission4Battle:WaveDefense):mission3Mode?Mission3Battle:mission2Mode?Mission2Battle:armyMission?Mission1Battle:MissionEnemyWaves;
  const ui=liberationMode?new (loadoutMode?LoadoutLiberationUI:LiberationUI)(viewer,scene,{
   changeLoadout:()=>resetDistrict(),
   release:()=>{runner.keys.clear();runner.mouseFire=runner.heldFire=false;ninja.keys.clear();ninja.heldLaser=ninja.heldFire=ninja.heldShuriken=false;lux?.player.keys.clear();keys.clear();if(document.pointerLockElement)document.exitPointerLock();},
   resume:()=>{if(lux?.active)lux.player.lock();if(vampire?.active)vampire.player.lock();if(ferro?.active)ferro.player.lock();if(runner.active)runner.requestMouseLock();if(ninja.active)ninja.requestLock();},
   // Loadout mode: Redeploy restarts with the saved build; Change loadout returns to the loadout screen.
   restart:()=>{resetDistrict();if(loadoutMode)loadoutScreen.deploy();}
  }):null;
  missionRaiders=new WaveController(scene,unitDamage,{
   dialogue:missionDialogue,getDifficulty,
   viewer:viewport,openSpot,spread:MISSION1_SPREAD,buildings:liberationMode?[...layout.buildings,ARCOLOGY.footprint]:layout.buildings,mission3Rubble:mission3ClearedBuildings,physics,bruiser:bruiserOptions,drone:droneCombatOptions(),getTargets:raiderHeroTargets,onEvent:feed,
   ui,applyHit:(hit,power,kind)=>damageRobotHit(hit,power,kind,true),
   bossUnits:()=>[robot.combatUnit,evacuationReinforcement?.adapter.boss.combatUnit].filter(Boolean),
   get storage(){return window.localStorage;},bastionActive:()=>!!evacuationReinforcement?.adapter.enabled,
   openStreet:p=>!traceImpact({x:p.x,y:.3,z:p.z},{x:p.x,y:24,z:p.z},{sections:physics.chunks,ground:false,radius:3}),
   ring:(p,r,color)=>ui.ring(p,r,color),
   arc:(from,to,color)=>ui.arc(from,to,color),
   visible:districtVisible,walker:robot,startArsenal:()=>arsenal.reset(),pyroclastGround,onPyroclastImpact:pyroclastImpact,onPyroclastDeath:(p,o)=>robotDeathEffects.explode(p,o),onLavaSpawnDeath:point=>{
    // A big fiery shower: a hot flash, a heavy burst of sparks, then three smaller bursts climbing as the embers settle.
    const burst=point.clone().add(new THREE.Vector3(0,1,0));
    particles.push({kind:'flash',p:burst.clone(),v:new THREE.Vector3(),life:.45,max:.45,size:9,scale:1});
    emitParticle('spark',burst,70,2.4);emitParticle('smoke',burst,8,1.4);
    for(let i=1;i<=3;i++)setTimeout(()=>emitParticle('spark',burst.clone().add(new THREE.Vector3((rand()-.5)*2,i*.8,(rand()-.5)*2)),28,1.8),i*110);
   },
    // Mission 3's volcano rumbles the camera, rolls a deep sub-bass drone and booms through the city as it climbs.
    onRocketLaunch:()=>sfx.rocketLaunch({duration:EVAC_ROCKET.launchSeconds,ignition:EVAC_ROCKET.ignition}),onRocketShake:power=>{droneImpactShake=Math.max(droneImpactShake,power);},onVolcanoRumble:(power,volcano)=>{droneImpactShake=Math.max(droneImpactShake,Math.min(1.7,power*2.4));sfx.loop('volcano-rumble','volcanoQuake',{at:volcano?.center,volume:.45+.55*power,rate:.9+.1*power});},
    onVolcanoBoom:(point,power=1)=>sfx.play('lowFrequency_explosion',{at:point,volume:.72+.45*power,rate:.74-.24*power}),
   titanModel,vanguardModel,roninTexturedModel,pyroclastTexturedModel,onTitanImpact:titanImpact,groundHeight:(x,z)=>terrainHeight(x,z),skitterBuildingBoxes:climbableBuildingBoxes,
   // The DREADNOUGHT mini-boss keeps its keel above every roof, the arcology's cap included.
   dreadnoughtModel,onDreadnoughtImpact:dreadnoughtImpact,dreadnoughtBuildingBoxes:()=>{const A=ARCOLOGY.footprint,h=A.footprint/2;return[...climbableBuildingBoxes(),{id:A.id,minX:A.x-h,maxX:A.x+h,minZ:A.z-h,maxZ:A.z+h,top:ARCOLOGY.cap+4}];},
   // The TITAN-06 mini-boss steers round the buildings and treats the arcology as solid (its decks start at 18 m).
   titanBuildingBoxes:()=>{const A=ARCOLOGY.footprint,h=A.footprint/2;return[...climbableBuildingBoxes(),{id:A.id,minX:A.x-h,maxX:A.x+h,minZ:A.z-h,maxZ:A.z+h}];},onRoninBuildingStrike:spec=>damageRoninBuildings(physics,spec),onRoninSpawn:point=>lookAtPoint(point),hasBastion:true,bastionDefeated:()=>!!evacuationReinforcement?.adapter.enabled&&evacuationReinforcement.adapter.boss.dead,roninPathClear:(a,b)=>[.12,.45,.8].every(f=>!traceImpact(new THREE.Vector3(a.x,a.y+MIREGUARD.height*f,a.z),new THREE.Vector3(b.x,b.y+MIREGUARD.height*f,b.z),{sections:physics.chunks,ground:false,radius:MIREGUARD.bodyRadius})),
   finalBossDefeated:()=>!!evacuationReinforcement?.adapter.enabled&&evacuationReinforcement.adapter.boss.dead,
   status:defenseStatus,finish:defenseResult,mission2BuildingBoxes:()=>[...climbableBuildingBoxes(),...(mission2Terrain?.boxes()||[])],onMissileDestroyed:point=>{missileExplosions.burst(point,{scale:3.6,air:true});droneImpactShake=Math.max(droneImpactShake,1.1);sfx.play('lowFrequency_explosion',{at:point,volume:1,rate:.7});},onMissionComplete:missionCompleted,onMissionFailed:missionFailed,onMissionReport:missionReportDue,loadoutMode,loadoutStore
  });
  if(missionRaiders.checkpoints)missionRaiders.checkpoints.onReach=cp=>{cp.stats=missionStats?.snapshot(simTime)||null;showCheckpointToast(cp.label);};
  // Bank loadout mastery and milestones if the page is closed mid-mission.
  if(loadoutMode)window.addEventListener('pagehide',()=>missionRaiders?.commitLoadout?.());
 }
 if(liberationMode){
  for(const actor of [runner,ninja])actor.onLiberationHit=power=>actor.active?missionRaiders.hitHero(power):false;
 }
 runner.motion.bounds=districtMovementBounds();runner.dash.bounds=districtMovementBounds(5);ninja.motion.body.bounds=districtMovementBounds();
}
if(evacuation){evacuationHelicopterStrike=new EvacuationHelicopterStrike({robot,pod:robotMissiles,artillery:walkerSniper,arsenal,isEligible:target=>evacuationTargets().some(u=>u===target)});robot.targetSelector=units=>{if(evacuationHelicopterStrike.busy)return null;const target=evacuation.pick(arsenal.phase==='beam'?units:units.filter(u=>u.kind!=='helicopter'));if(target?.kind==='helicopter'){evacuationHelicopterStrike.request(target);return null;}return target;};}
prism=new PrismwingHero(scene,female,{appearanceModel:solaraModel,appearanceSpec:solaraSpec,getRobot:heroRobot,buildings:layout.buildings,traceRainbow:(a,b,r)=>traceWorld(a,b,{radius:r,allied:true}),onRainbowHit:(hit,p,power)=>{if(hit.orb)return bastionTest().boss.applyHit(hit,power,'rainbow-'+simTime);if(hit.missile)return hurtAnyMissile(hit.missile,power,'prism');if(hit.unit?.kind==='robot'&&hit.unit.alive)return damageRobotHit(hit,power,'rainbow');if(hit.section)physics.impact(p,3*power/PRISMWING.damagePerSecond,1,hit.section,{source:'prismwing'});return 0;}});

runner.motion.getPlatforms=heroPlatforms;
ninja.motion.body.getPlatforms=heroPlatforms;
// Player-controlled heroes for Wave Defense and City Liberation; Combat Testing also builds the Luxmancer here.
if(defenseMode||liberationMode||testingMode||armyMission){
 document.querySelector('[data-select-hero="violet"] .hero-card-control').textContent='Player or CPU';
 document.querySelector('[data-select-hero="rift"] .hero-card-control').textContent='Player or CPU';
 const manualOptions={
  camera,canvas:renderer.domElement,viewport,controls,inputMode,
  spawn:testingMode?COMBAT_ARENA.heroStart:districtHeroStart,bounds:testingMode?{...COMBAT_ARENA.movementBounds}:districtMovementBounds(),terrain:terrainHeight,getPlatforms:heroPlatforms,
  blocked:(a,b,radius)=>traceImpact(a,b,{sections:physics.chunks,ground:false,radius}),
  paused:()=>paused||!!missionRaiders?.ended||!!missionRaiders?.upgradePending
 };
 if(defenseMode)hero.player=new VioletPlayer(hero,manualOptions);
 const groundOptions={...manualOptions,buildings:layout.buildings,blinkTops:()=>mission2Terrain?.tops()||[],getBuilding:id=>buildingRecords.get(id),roofBelow:(x,z,top,bottom)=>{
  const a={x,y:top,z},b={x,y:bottom,z};
  const sections=physics.chunks.querySegment(a,b,0).filter(c=>c.type==='slab'&&c.state==='intact'&&!c.hasDetached);
  return traceImpact(a,b,{sections,ground:false,radius:0});
 }};
 if(defenseMode)portalHero.player=new RiftPlayer(portalHero,groundOptions);
 const model=await new GLTFLoader().loadAsync('city-assets/licensed-characters/luxmancer.glb?v=r378x');
 lux=new Luxmancer(scene,model,{shake:n=>{droneImpactShake=Math.max(droneImpactShake,Math.min(2.5,n));},hasUpgrade:id=>missionRaiders?.upgrades?.has(id),getUnits:()=>unitDamage.units,getMissiles:()=>mission2Mode?missionRaiders?.missiles||[]:[],visible:districtVisible,
  traceBolt:(a,b,skipUnits)=>traceWorld(a,b,{radius:.10,allied:true,livingOnly:true,skipUnits}),
  // Solar Cannon: the blast wrecks buildings at full strength (the shared 90% reduction for hero attacks does not apply).
  onBlast:(point,power,radius,section)=>{physics.impact(new THREE.Vector3().copy(point),power,radius,section||null,{player:true,source:'solar-cannon'});},
  onHit:(hit,point,power,kind)=>{
    if(hit.orb||hit.unit?.kind==='robot')return damageRobotHit(hit,power,kind==='lance'?'lance':liberationMode?kind:'solar',true,null,{comet:kind==='comet'});
    if(hit.missile)return hurtAnyMissile(hit.missile,power,'luxmancer');
    if(hit.section)return physics.impact(point,power*.06,1,hit.section,{source:'luxmancer'});
  }});
 lux.player=new LuxPlayer(lux,groundOptions);
 if(roster.ferroAvailable){
  const painterModel=await new GLTFLoader().loadAsync('city-assets/licensed-characters/painter.glb?v=paint-1').catch(error=>{
   console.warn('Cyber Painter unavailable. Install the private painter.glb.',error);
   roster.ferroAvailable=false;
   if(evacuationBriefing)evacuationBriefing.painterAvailable=false;
   document.querySelector('#test-hero option[value="ferro"]')?.remove();
   return null;
  });
  if(painterModel){
   ferro=new Ferro(scene,{...groundOptions,painterModel,shoot:(from,to)=>{
    // Aim through the reticle, then check the path from the rider for cover.
    const aim=traceWorld(camera.position,to,{allied:true,livingOnly:true});
    if(aim?.point)to.copy(aim.point);
    const hit=traceWorld(from,to,{allied:true,livingOnly:true,radius:.16});
    if(hit?.orb||hit?.unit?.kind==='robot')damageRobotHit(hit,30,'ferro',true);
    else if(hit?.missile)hurtAnyMissile(hit.missile,30,'ferro');
    return hit;
   }});
   ferro.setEnabled(roster.has('ferro'));
  }
 }
 if(testingMode||defenseMode||armyMission){const vampireModel=await new GLTFLoader().loadAsync('city-assets/licensed-characters/vampire-model.glb?v=1').catch(()=>null);const vampireBat=await new GLTFLoader().loadAsync('city-assets/licensed-characters/vampire-bat.glb?v=r378x').catch(()=>null);vampire=new VampireFlyer(scene,{model:vampireModel,batModel:vampireBat,getUnits:vampireUnits,shake:n=>{droneImpactShake=Math.max(droneImpactShake,Math.min(2.5,n));},onBiteHeal:amount=>missionHealth?.heal(amount),onHit:(hit,point,power,kind)=>hit.unit?.missile?missionRaiders?.hurtMissile(hit.unit.missile,power):damageRobotHit(hit,power,kind,true)});vampire.player=new VampirePlayer(vampire,{allowRefill:testingMode,...(testingMode?manualOptions:groundOptions),getBoxes:climbableBuildingBoxes});const pick=$('test-hero');if(pick&&!pick.querySelector('option[value=vampire]')){const o=document.createElement('option');o.value='vampire';o.textContent='Vampire Flyer';pick.append(o);}vampire.setEnabled(roster.has('vampire'));}
 if(defenseMode){const playLux=document.createElement('button');playLux.id='play-lux';playLux.textContent='Play Luxmancer';
 $('play-runner').after(playLux);
 playLux.onclick=()=>{if(!missionRaiders.ended&&!lux.active){setView('overview');lux.player.enter(RELAY_INTRO,false);startDesktopPlay();}};
 const play=document.createElement('button');play.type='button';play.id='play-violet';play.textContent='Play Violet';play.hidden=true;
 $('play-runner').after(play);play.onclick=()=>{if(!missionRaiders.ended&&!hero.active){setView('hero');hero.player.enter(RELAY_INTRO,false);startDesktopPlay();}};
 const riftPlay=document.createElement('button');
 riftPlay.type='button';riftPlay.id='play-rift';riftPlay.textContent='Play Rift Warden';riftPlay.hidden=true;
 play.after(riftPlay);riftPlay.onclick=()=>{if(!missionRaiders.ended&&!portalHero.active){setView('portal');portalHero.player.enter(RELAY_INTRO,false);startDesktopPlay();}};}
}
const axoModel=null;axo=new AxolotlHero(scene,{model:axoModel,getUnits:()=>unitDamage.units,groundHeight:terrainHeight,bounds:testingMode?COMBAT_ARENA.movementBounds:convoyMode?convoyConfig.map.bounds:districtMode?districtMovementBounds():{minX:-56,maxX:56,minZ:-56,maxZ:56},getFlightHeight:axoFlightHeight,isClear:(a,b)=>!traceImpact(new THREE.Vector3(a.x,a.y+.65,a.z),new THREE.Vector3(b.x,b.y+.65,b.z),{sections:physics.chunks,ground:false,radius:1}),trace:(a,b)=>traceWorld(a,b,{allied:true,radius:.08}),onHit:(hit,power)=>damageRobotHit(hit,power,'frost')});
ember=new EmbercatHero(scene,female,{getUnits:()=>unitDamage.units,getLanding:emberLanding,bounds:testingMode?COMBAT_ARENA.movementBounds:convoyMode?convoyConfig.map.bounds:districtMode?districtMovementBounds():{minX:-56,maxX:56,minZ:-56,maxZ:56},groundHeight:terrainHeight,cruiseHeight:Math.max(25,...layout.buildings.map(b=>b.floors*3+EMBERCAT.cruiseClearance)),clearFlight:(a,b)=>!traceImpact(a,b,{sections:physics.chunks,ground:false,radius:.12}),trace:(a,b)=>traceWorld(a,b,{radius:.28,allied:true}),onHit:(hit,p,power)=>{if(hit.orb)return bastionTest()?.boss.applyHit(hit,power,'ember-'+simTime)||0;if(hit.missile)return hurtAnyMissile(hit.missile,power,'ember');if(hit.unit?.kind==='robot'&&hit.unit.alive)return damageRobotHit(hit,power,'fire');if(hit.section)physics.impact(p,6,1.3,hit.section,{source:'cinder-fang'});return 0;}});

if(testingMode){runner.motion.bounds={...COMBAT_ARENA.movementBounds};runner.dash.bounds={...COMBAT_ARENA.dashBounds};ninja.motion.body.bounds={...COMBAT_ARENA.movementBounds};testingArena=new CombatTesting(scene,unitDamage,{spiderModel,titanModel,vanguardModel,roninTexturedModel,pyroclastTexturedModel,onTitanImpact:titanImpact,dreadnoughtModel,onDreadnoughtImpact:dreadnoughtImpact,isRooftopHero,getBuildingBoxes:climbableBuildingBoxes,groundHeight:(x,z)=>terrainHeight(x,z),drone:droneCombatOptions(),rainLanding:pyroclastGround,onBastionDeathBlast:bastionDeathBlast,onRoninBuildingStrike:spec=>damageRoninBuildings(physics,spec),onBastionRainImpact:(point,radius,power,hit)=>{physics.impact(point,32,radius,hit?.section||null,{source:'bastion'});},onSentinelSlam:sentinelSlamShake,sound:(a,b)=>runner.feedback.electricalCue(runner.preferences.sound,a,b,.024),onPyroclastImpact:pyroclastImpact,getBuildings:()=>layout.buildings,isMireguardPathClear:(a,b)=>[.12,.45,.8].every(f=>!traceImpact(new THREE.Vector3(a.x,a.y+MIREGUARD.height*f,a.z),new THREE.Vector3(b.x,b.y+MIREGUARD.height*f,b.z),{sections:physics.chunks,ground:false,radius:MIREGUARD.bodyRadius})),onBastionImpact:hit=>{if(hit.section)physics.impact(new THREE.Vector3().copy(hit.point),18,3.8,hit.section,{source:'bastion'});},bastionConfig:await fetch('bastion-config.json?v=bastion-close-quarters-1').then(r=>r.json()),onEvent:feed,getHeroes:()=>[runner,hero,solara,portalHero,mochi,ninja,prism,axo,ember,lux,vampire,ferro].filter(Boolean).filter(Boolean),readConfig:()=>({walker:$('test-walker').checked,drones:$('test-drones').value,preset:$('test-enemy-preset').value}),visible:(a,b)=>!traceImpact(a,b,{sections:physics.chunks,ground:false}),trace:traceRaiderProjectile,redirect:(p,a,b)=>portalHero?.redirect(p,a,b),isPathClear:(a,b)=>!traceImpact(new THREE.Vector3(a.x,a.y+1.3,a.z),new THREE.Vector3(b.x,b.y+1.3,b.z),{sections:physics.chunks,ground:false,radius:1.45*RAIDER_COMBAT.modelScale}),onHeroHit:(u,p)=>u.entity.receiveEyeHit?.(p),onDebris:spec=>physics.addWreck(spec),onRemoveDebris:body=>{robotDeathEffects.removePart(body);physics.removeWreck(body);},onDeath:(p,o)=>robotDeathEffects.explode(p,o),onWreck:registerRobotWreck});resetTestingEnemies();if(practiceMode)practiceArena=new PracticeArena({scene,camera,renderer,physics,unitDamage,chunkBatches,buildings:layout.buildings,bounds:COMBAT_ARENA.bounds,onEvent:feed});}
if(districtMode){
 const [bossConfig,transportConfig]=await Promise.all([fetch('bastion-config.json?v=bastion-close-quarters-1').then(r=>r.json()),fetch('evacuation-reinforcement-config.json?v=r378x').then(r=>r.json())]);
 bossConfig.appearance='cyberpunk';bossConfig.dilation.enabled=false;bossConfig.debug.enabled=false;bossConfig.rain.bounds=[districtBounds.minX+8,districtBounds.maxX-8];
 const adapter=new BastionTesting(scene,unitDamage,bossConfig,{mission:true,onDeathBlast:bastionDeathBlast,onWreck:registerRobotWreck,onRemoveDebris:body=>robotDeathEffects.removePart(body),arenaBounds:defenseMode||armyMission?districtMovementBounds():escortMovementBounds(),getHeroes:()=>[runner,hero,solara,portalHero,mochi,ninja,prism,axo,ember,lux,vampire,ferro].filter(Boolean).filter(Boolean),getPlayer:()=>controlledHero(),onEvent:feed,traceProjectile:(a,b,r)=>traceRaiderProjectile(a,b,'bastion',r),onProjectileImpact:hit=>{if(hit.section)physics.impact(new THREE.Vector3().copy(hit.point),18,3.8,hit.section,{source:'bastion'});},rainLanding:(x,z)=>{const hit=traceImpact({x,y:130,z},{x,y:-1,z},{sections:physics.chunks.filter(c=>!c.collisionDisabled&&!c.hidden&&c.state==='intact'),ground:false});return hit?new THREE.Vector3().copy(hit.point):new THREE.Vector3(x,terrainHeight(x,z),z);},onRainImpact:(point,radius,power,hit)=>physics.impact(point,32,radius,hit?.section||null,{source:'bastion'})});
 evacuationReinforcement=new EvacuationBastionReinforcement(scene,adapter,transportConfig,{getWalker:()=>robot,getGroundHeight:terrainHeight,getFacingTarget:armyMission?landing=>furthestWallPoint(landing):null,canDeploy:()=>armyMission?!!missionRaiders?.bastionReleased:liberationMode?missionRaiders.stage===1&&missionRaiders.phase==='boss':!defenseMode||missionRaiders.phase==='reinforcements',onEvent:feed,onLanding:point=>{emitParticle('smoke',point,24,5);robotDeathEffects.explode(point,{large:true,secondary:true});evacuationCinematic?.start(point);}});
 adapter.boss.aoeScale=()=>getDifficulty().aoe||1;
 adapter.boss.beamWallTowards=()=>{const at=missionRaiders?.playerStart,b=districtMovementBounds();if(!at||!b)return missionRaiders?.roninEdge?.()||null;
   // The laser walls start at the map wall nearest the player's first spawn and sweep toward the opposite wall.
   const d=[[at.x-b.minX,'minX'],[b.maxX-at.x,'maxX'],[at.z-b.minZ,'minZ'],[b.maxZ-at.z,'maxZ']].sort((a,c)=>a[0]-c[0])[0][1],cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2;
   return d==='minX'?{x:b.maxX,z:cz}:d==='maxX'?{x:b.minX,z:cz}:d==='minZ'?{x:cx,z:b.maxZ}:{x:cx,z:b.minZ};};   // Laser walls sweep away from the wall nearest the player's spawn

 if(!liberationMode)evacuationCinematic=new EvacuationBastionCinematic({mission1:armyMission&&!mission2Mode&&!mission3Mode,scene,camera,controls,viewport,transport:evacuationReinforcement,violet:hero,rift:portalHero,getPlayer:()=>controlledHero()||[runner,ninja,solara,mochi,prism,axo,ember].find(h=>h.enabled!==false)||runner,clearInput:()=>{keys.clear();heightInput=0;runner.clearInput();ninja.clearInput();hero.player?.clear();portalHero.player?.clear();lux?.player.clear();vampire?.player.clear();ferro?.player.clear();pilot?.clearInput();},isSelected:h=>roster.has(h===hero?'violet':'rift'),onComplete:()=>{$('hero-readout').hidden=false;$('portal-readout').hidden=false;feed('Violet Sentinel and Rift Warden join the fight.');if(runner.active)runner.requestMouseLock();if(ninja.active)ninja.requestLock();if(hero.active)hero.player.lock();if(portalHero.active)portalHero.player.lock();if(lux?.active)lux.player.lock();if(vampire?.active)vampire.player.lock();if(ferro?.active)ferro.player.lock();updateStats();}});
}
minimap.setWorld({bounds:testingMode?COMBAT_ARENA.bounds:convoyMode?convoyConfig.map.bounds:districtMode?districtBounds:{minX:-60,maxX:60,minZ:-60,maxZ:60},roadLanes:testingMode?COMBAT_ARENA.roadLanes:undefined,roadExtent:testingMode?COMBAT_ARENA.bounds.maxZ:undefined,roadSegments:districtMode?districtRoads:undefined,buildings:liberationMode?[...layout.buildings,ARCOLOGY.footprint]:layout.buildings,subways:evacuationMode?EVACUATION_ENTRANCES:[],landing:evacuation?.landing,route:convoyMode?convoyConfig.map.route:undefined});for(const h of[runner,ninja,hero,solara,portalHero,mochi,prism,axo,ember])guardHeroInSmoke(h,()=>ninja?.smoke);configureHeroes();loaded=true;
 // Compile with the same light count and colour space used during play.
 effectLights??=new EffectLightPool(scene,{keep:cityLighting?.lights||[]});
 const warmup=cityLighting?cityLighting.warmup(scene,camera):renderer.compileAsync?.(scene,camera);
 warmup?.catch(error=>console.warn('Shader warmup failed',error));
 $('choose-heroes').disabled=false;previewForgeMecha();if(!evacuationBriefing)updateCombat(0);updateStats();setView(convoyMode?'convoy':districtMode?'overview':roster.has('ember')?'ember':roster.has('axo')?'axo':roster.has('prism')?'prism':roster.has('mochi')?'mochi':roster.has('rift')?'portal':roster.has('solara')?'solara':roster.has('violet')?'hero':'overview');$('loading').style.display='none';const params=new URLSearchParams(location.search),pickHero=params.has('select'),earlyHero=params.get('hero'),embedded=embeddedMission()&&pickHero,again=takeRestart();if(openingTitle&&!((armyMission||mission4Mode)&&pickHero)&&!again){openingTitle.open();
  // The title screen stays silent apart from the menu score: the walker's opening barrage is visual only.
  sfx.setWorldMuted(true);}else if(evacuationBriefing){if(again){evacuationBriefing.pending=false;pendingResume=again.checkpoint||null;evacuationBriefing.onStart(again.id,again.build);}else if(embedded)signalMissionReady();else if(pickHero&&earlyHero)evacuationBriefing.preselectHero(earlyHero);else evacuationBriefing.open(pickHero?'choose':undefined);}else if(testingMode&&pickHero)openTestingLoadout({heroPicker:true});else feed('Defenders deployed. Choose Heroes to change your team.');}catch(e){console.error(e);$('loading').innerHTML='<b>The district could not load.</b><span>Reload this page to try again.</span>';}}
const actorSilhouettes=new ActorSilhouettes();
// Vampire Flyer predator vision: every live robot is outlined through cover, coloured by remaining health
// (green healthy → yellow → red), and enemies near death pulse bright red.
const predatorVision=new ActorSilhouettes({perActor:true});predatorVision.setEnemyVisibility(false);
function updatePredatorVision(){
 const on=!!(vampire?.active&&vampire.predatorVision&&unitDamage);predatorVision.setEnemyVisibility(on);if(!on)return;
 const units=unitDamage.units.filter(u=>u.kind==='robot'&&u.alive&&!u.hidden&&u.entity?.root);
 predatorVision.update(units.map(u=>u.entity),null,new Set(),simTime,[vampire]);
 for(const u of units)predatorVision.tint(u.entity,predatorColor(u.maxHealth>0?u.health/u.maxHealth:1,simTime));
}
function updateActorSilhouettes(){
 if(!loaded)return;
 updatePredatorVision();
 actorSilhouettes.setEnemyVisibility(false); // enemies are no longer outlined through buildings (civilians still are)
 if(!civilianScene()&&!actorSilhouettes.enemyMaterial.visible)return;
 const people=civilianScene()?.civilians||[],danger=targetedCivilianGroups(people,{walker:robot,missiles:robotMissiles?.missiles,plasma:walkerSniper?.shells,plasmaClock:walkerSniper?.clock,predictCivilian:(unit,seconds)=>evacuation?.predictCivilian(unit,seconds),raiders:activeRaiders()?.members});for(const c of people)if(c.silhouetteHitUntil>simTime)danger.add(c.group||c);actorSilhouettes.update([robot,...(argus?[argus,...argus.drones.alive,...argus.attacks.pylons.members.filter(p=>p.unit?.alive).map(p=>p.unit.entity)]:[]),...(bastionTest()?[bastionTest().boss]:[]),...(activeRaiders()?.members||[]),...(activeRaiders()?.flightDrones||[]),...(armyMission&&missionRaiders?.ronin?.spawned&&!missionRaiders.ronin.dead?[missionRaiders.ronin]:[])],civilianScene(),danger,simTime,[runner,hero,solara,portalHero,mochi,ninja,prism,axo,ember]);}
// The controlled hero's camera swings toward a point for a few seconds (the Astra Ronin's arrival). Mouse input still works
// but the turn keeps pulling the view round until it faces the point (or `seconds` pass), then control is released.
const cameraLook={active:false,age:0,seconds:1.6,point:new THREE.Vector3()};
function lookAtPoint(point,seconds=1.6){cameraLook.point.copy(point);cameraLook.age=0;cameraLook.seconds=seconds;cameraLook.active=true;}
function updateCameraLook(dt){
 if(!cameraLook.active)return;
 const h=controlledHero(),v=h===lux?lux.player:h;
 if(!v||typeof v.yaw!=='number'||!h.root){cameraLook.active=false;return;}
 cameraLook.age+=dt;if(cameraLook.age>=cameraLook.seconds){cameraLook.active=false;return;}
 const p=h.root.position,yaw=Math.atan2(cameraLook.point.x-p.x,cameraLook.point.z-p.z),turn=Math.atan2(Math.sin(yaw-v.yaw),Math.cos(yaw-v.yaw));
 // Swing to face the arrival, then hand the camera straight back: control is released as soon as the view is on target.
 if(Math.abs(turn)<.1){cameraLook.active=false;return;}
 v.yaw+=turn*(1-Math.exp(-7*dt));
 // Level the view so the horizon, and the far edge of the map, is in frame.
 if(typeof v.pitch==='number')v.pitch+=(.04-v.pitch)*(1-Math.exp(-3*dt));
}
function controlledHero(){return[lux,vampire,ferro,runner,hero,portalHero,solara,mochi,ninja,prism,axo,ember].find(h=>h?.active===true&&h.enabled!==false)||null;}
function minimapSnapshot(){
 const player=controlledHero(),point=(id,p,extra={})=>({id,x:p.x,z:p.z,...extra});
 const people=(civilianScene()?.civilians||[]).filter(c=>c.unit.alive),targeted=targetedCivilianGroups(people,{walker:robot,missiles:robotMissiles?.missiles,plasma:walkerSniper?.shells,plasmaClock:walkerSniper?.clock,predictCivilian:(unit,seconds)=>evacuation?.predictCivilian(unit,seconds),raiders:activeRaiders()?.members});
 const civilians=people.map(c=>point(c.unit.id,c.root.position,{targeted:targeted.has(c.group||c)}));
 const enemies=(unitDamage?.units||[]).filter(u=>u.alive&&u.kind==='robot').map(u=>point(u.id,u.entity.root.position,{name:u.entity===argus?'ARGUS':undefined,boss:!!(u.entity===argus||u.entity===robot||u.entity===bastionTest()?.boss||u.entity?.isBoss),mini:!!u.entity?.isMiniboss}));
 const allies=[runner,hero,portalHero,solara,mochi,ninja,prism,axo,ember].filter(h=>h&&h!==player&&h.enabled!==false).map((h,i)=>point('hero-'+i,h.root.position));
 const e=evacuation,heli=e?.aircraft,helicopter=e?.heli.alive&&heli.visible&&(heli.position.y>5||Math.hypot(heli.position.x-e.landing.x,heli.position.z-e.landing.z)>8)?point('evac-helicopter',heli.position):null;
 const plasma=[...(walkerSniper?.threats()||[]),...(bastionTest()?.boss.rain?.threats()||[])].filter(t=>t.impactPoint).map(t=>point(t.id,t.impactPoint,{eta:t.timeToImpact,blastRadius:t.blastRadius,sniper:t.kind==='sniper'}));
 const healthOrbs=(missionHealth?.pickups.items||[]).map((it,i)=>it.active?point('health-'+i,it,{large:it.large}):null).filter(Boolean);
 const laserWalls=bastionTest()?.boss.beamWalls?.minimapLines()||[];
 const missiles=mission2Mode?(missionRaiders?.missiles||[]).filter(m=>m.alive).map(m=>point(m.id,m.position)):[];
 return{healthOrbs,laserWalls,missiles,relay:defenseMode&&missionRaiders?.relay.alive?point(RELAY.id,RELAY):null,dropship:evacuationReinforcement?.root.visible?point('bastion-dropship',evacuationReinforcement.root.position,{time:evacuationReinforcement.clock}):null,spawnWarning:evacuation?{...evacuation.spawnWarning,time:evacuation.time,hz:evacuation.config.spawnWarningHz,entrance:evacuation.groups%evacuation.entrances.length,ended:evacuation.ended}:null,waves:districtMode?activeRaiders()?.waveAlerts()||[]:[],civilians:convoy?[]:civilians,civilianTotal:civilians.length,enemies:convoy?enemies.filter(e=>e.id==='argus'):enemies,allies,helicopter,plasma,exit:convoy?point('convoy-exit',routePoint(convoyConfig.map.route,routeLength(convoyConfig.map.route))):null,buses:(convoy?.activeBuses||[]).map(b=>point(b.id,b.root.position)),pickups:convoy?convoyConfig.map.pickups.map((p,i)=>point('pickup-'+i,routePoint(convoyConfig.map.route,p.distance),{label:'Pickup '+(i+1),number:i+1})):[]};
}
function updateHeroMinimap(dt){const player=loaded?controlledHero():null,alert=loaded&&(evacuationReinforcement?.root.visible||(districtMode&&activeRaiders()?.waveAlerts().length)||evacuation?.spawnWarning?.active);if(!player&&!alert){minimap.update(dt,null);return;}camera.getWorldDirection(v3);const yaw=Math.hypot(v3.x,v3.z)>.0001?Math.atan2(v3.x,v3.z):minimap.heading;minimap.update(dt,{position:player?.root.position||evacuation?.landing||robot.root.position,yaw});}
function resize(){const w=viewport.clientWidth,h=viewport.clientHeight;const cap=Math.min(adaptivePixelCap,perfTradeoffs.pixelRatio?1:Infinity);if(qualityPreset){const p=cap<qualityPreset.maxPixelRatio?{...qualityPreset,maxPixelRatio:cap,minPixelRatio:Math.min(qualityPreset.minPixelRatio,cap)}:qualityPreset;applyRenderScale(renderer,p,w,h);}else{renderer.setPixelRatio(viewportPixelRatio(w,h,Math.min(renderPixelRatio,cap)));renderer.setSize(w,h);}camera.aspect=w/h;camera.updateProjectionMatrix();}new ResizeObserver(resize).observe(viewport);resize();inputMode.subscribe(mode=>{$('camera-hint').innerHTML=mode==='touch'?'DRAG TO ORBIT <b>·</b> PINCH TO ZOOM <b>·</b> TWO FINGERS TO PAN':'WASD MOVE <b>·</b> Q/E HEIGHT <b>·</b> DRAG TO ORBIT <b>·</b> SCROLL TO ZOOM';});
// FORGE mecha animation preview (not in gameplay): ?mecha=titan-06[&clip=Run]. Combat Testing's "TITAN-06" preset
// is the fighting boss (titan.js).
let forgeMechaPreview=null,forgeMechaLoad=null;
async function showForgeMecha(id,{clip=null,position,yaw=0}){
 forgeMechaLoad??=import('./forge-mecha.js?v=titan-cobalt-1').then(async m=>({m,model:await m.loadForgeMecha(new GLTFLoader(),id)}));
 const {m,model}=await forgeMechaLoad;
 if(!forgeMechaPreview){forgeMechaPreview=new m.ForgeMechaPreview(scene,model,{position,yaw});window.forgeMechaPreview=forgeMechaPreview;}
 else{forgeMechaPreview.root.position.copy(position);forgeMechaPreview.root.rotation.y=yaw;}
 forgeMechaPreview.root.visible=true;forgeMechaPreview.play(clip||model.spec.clips.idle);return forgeMechaPreview;
}
async function previewForgeMecha(){const params=new URLSearchParams(location.search),id=params.get('mecha');if(!id||testingMode&&testingArena?.preset==='titan-06')return;
 const h=controlledHero()?.root?.position||new THREE.Vector3();
 await showForgeMecha(id,{clip:params.get('clip'),position:new THREE.Vector3(h.x,terrainHeight(h.x,h.z-40),h.z-40)});}
// Pyroclast's ground (rooftops or street) and its impacts on the city, shared by Combat Testing and City Liberation.
function pyroclastGround(x,z){const hit=traceImpact({x,y:130,z},{x,y:-1,z},{sections:physics.chunks.filter(c=>!c.collisionDisabled&&!c.hidden&&c.state==='intact'),ground:false,radius:0});if(hit)return new THREE.Vector3().copy(hit.point);return new THREE.Vector3(x,terrainHeight(x,z),z);}
// TITAN-06's fist, beam, rounds, landings and stomps on the city, with camera shake near the camera.
function titanImpact(point,radius,hit,extra){physics.impact(new THREE.Vector3().copy(point),extra?.power??30,radius,hit?.section||null,{source:'titan'});const near=1-Math.min(1,camera.position.distanceTo(point)/110);if(near>0)droneImpactShake=Math.max(droneImpactShake,Math.min(1,radius*.1*near));}
// The DREADNOUGHT's bolts, missiles, ion beam and crash on the city (heavier than the Titan's), with camera shake.
function dreadnoughtImpact(point,radius,hit){physics.impact(new THREE.Vector3().copy(point),34,radius,hit?.section||null,{source:'dreadnought'});const near=1-Math.min(1,camera.position.distanceTo(point)/120);if(near>0)droneImpactShake=Math.max(droneImpactShake,Math.min(1,radius*.09*near));}
function pyroclastImpact(point,radius,hit,power=26){physics.impact(new THREE.Vector3().copy(point),power,radius,hit?.section||null,{source:'pyroclast'});const near=1-Math.min(1,camera.position.distanceTo(point)/95);if(near>0)droneImpactShake=Math.max(droneImpactShake,Math.min(1,radius*.12*near));}
const deviceFrame=new URLSearchParams(location.search).get('fpsTest')==='1'
 ? (await import('./device-fps.js')).measureDevice(document.querySelector('.viewer'),renderer)
 : null;
let pendingScaleResize=false;
let previous=performance.now(),fpsStart=previous,frames=0;function animate(now){requestAnimationFrame(animate);
// Avoid submitting partially constructed scenes behind the loading screen.
if(!loaded||window.__suspendRender){previous=fpsStart=now;frames=0;return;}
// Resizing clears the canvas. Apply adaptive scaling before drawing the next frame.
if(pendingScaleResize){pendingScaleResize=false;resize();}
sfx.update();enemyDamageFlash.beginDashFrame();const elapsed=Math.min((now-previous)/1000,.25);previous=now;const dt=Math.min(elapsed,.075);if(loaded&&!paused&&(!liberationMode||openingTitle?.active||controlledHero()&&!missionRaiders?.upgradePending)&&!missionRaiders?.ended&&(!evacuationBriefing?.pending||openingTitle?.active)){const step=dt*speed*(juice.frozen?JUICE.freeze.timeScale:1);if(evacuationCinematic?.active){evacuationCinematic.update(dt);evacuationReinforcement.update(dt);updateEffects(dt);}else{simTime+=step;updateCombat(step);movementFeedback.update(controlledHero(),step);if(!evacuationCinematic?.active){physics.step(step);for(const c of physics.dynamic)syncChunk(c);robot.syncWrecks();argus?.syncWrecks();activeRaiders()?.syncWrecks();for(const h of helicopters)if(h.wreck){h.root.position.set(h.wreck.position.x,h.wreck.position.y,h.wreck.position.z);h.root.quaternion.set(h.wreck.quaternion.x,h.wreck.quaternion.y,h.wreck.quaternion.z,h.wreck.quaternion.w);if(!h.crashed&&h.wreck.position.y<2.4){h.crashed=true;const at=h.root.position.clone();robotDeathEffects.explode(at,{large:true,secondary:true});emitParticle('spark',at,30,2);emitParticle('smoke',at,12,1.8);droneImpactShake=Math.max(droneImpactShake,.5);}for(const d of h.debris||[]){d.mesh.position.set(d.body.position.x,d.body.position.y,d.body.position.z);d.mesh.quaternion.set(d.body.quaternion.x,d.body.quaternion.y,d.body.quaternion.z,d.body.quaternion.w);}}refreshUnitShapes();updateEffects(step);}}}if(missionRaiders?.phase==='lost'&&physics.falling.size){physics.stepReleasedDebris(dt);updateEffects(dt);}if(convoy)convoyResults.update(convoy);if(openingTitle?.active)openingTitle.update(elapsed);updateRelayFlash(elapsed);updateCamera(elapsed);updateRelayIntro();updateHeroMinimap(elapsed);
 const showAlerts=loaded&&!paused&&!missionRaiders?.ended&&!missionHealth?.down&&!openingTitle?.active&&!evacuationCinematic?.active&&!missionRaiders?.intro?.active;
 cityLife?.update(simTime,camera,missionRaiders?.dreadnoughts,showAlerts&&!!controlledHero());
 combatAlerts.update(elapsed,camera,showAlerts?controlledHero():null,unitDamage?.units||[],walkerSniper,mission2Mode?missionRaiders?.missiles:null,missionHealth?.hp);
 pilot?.updateMarkers();updateActorSilhouettes();if(ninja?.active&&view==='ninja'&&!missionRaiders?.ended){
 enemyDamageFlash.paintDashTargets(ninja.motion.stockedDash()?[]:unitDamage.units.filter(unit=>
  !ninja.motion.dash?.hitUnits.has(unit)&&kageDashCanFinish(unit,ninja.shuriken.crosscutTarget===unit?ninja.shurikenConfig.arrival.damage*ninja.shurikenConfig.arrival.backstabMultiplier:NINJA.dashDamage,ninja.shuriken.crosscutTarget===unit,ninja.root.position)
 ),now/1000);
}juice.legacyShake(droneImpactShake);droneImpactShake=Math.max(0,droneImpactShake-elapsed*3);juice.update(elapsed);juice.begin(camera,now);hitReact.begin(elapsed);if(loaded&&!effectLights)effectLights=new EffectLightPool(scene,{keep:cityLighting?.lights||[]});if(forgeMechaPreview?.root.visible)forgeMechaPreview.update();arcology?.update(now/1000);perfFrame(now);shadowFocus?.update(camera);effectLights?.sync(camera);try{
  armorWear.begin(camera);
  if(cityLighting)cityLighting.render(scene,camera,now/1000,assetCity?.signLights);else renderer.render(scene,camera);
 }finally{armorWear.end();hitReact.end();juice.end(camera);}
if(deviceFrame)deviceFrame(now,!!lastMissionStart&&loaded&&!paused&&!missionRaiders?.ended&&!missionRaiders?.result&&!evacuationBriefing?.pending&&!missionRaiders?.intro?.active);
frames++;if(now-fpsStart>1000){const fps=Math.round(frames*1000/(now-fpsStart));const perfTag=perfTradeoffs.active();$('fps').textContent=fps+' FPS'+(perfTag?' · T'+perfTag:'');$('fullscreen-fps').textContent=fps+' FPS';slowSeconds=fps<(perfTradeoffs.pixelRatio?30:25)?slowSeconds+1:0;if(slowSeconds>=(perfTradeoffs.pixelRatio?1:3)&&renderer.getPixelRatio()>.65){const next=Math.max(.65,renderer.getPixelRatio()-.25);if(qualityPreset)adaptivePixelCap=next;else renderPixelRatio=next;pendingScaleResize=true;slowSeconds=0;}fpsStart=now;frames=0;effectLights?.adopt();updateStats();}}
initialize();requestAnimationFrame(animate);
// High must reproduce this scene's built-in defaults (they vary by mode and device); capture them before applying the saved preset.
Object.assign(PRESETS.high,{cameraFar:camera.far,fogFar:scene.fog?.far??PRESETS.high.fogFar,shadowDistance:shadowFocus?.distance??PRESETS.high.shadowDistance,maxPixelRatio:PIXEL_RATIO_CAP});
// Draw distance is the same on every graphics setting (only resolution, shadows, physics and debris change).
for(const k of ['low','medium'])Object.assign(PRESETS[k],{cameraFar:PRESETS.high.cameraFar,fogFar:PRESETS.high.fogFar});
initQuality();
function renderedPlayerDamage(){if(!lastPlayerDamage)return null;const c=lastPlayerDamage.section,m=new THREE.Matrix4();chunkBatches[c.visualKey||c.type].getMatrixAt(c.index,m);const p=new THREE.Vector3().setFromMatrixPosition(m);return{building:c.building,type:c.type,index:c.index,hitState:lastPlayerDamage.state,state:c.state,before:lastPlayerDamage.before,rendered:p.toArray(),displacement:p.distanceTo(new THREE.Vector3(...lastPlayerDamage.before)),body:[c.body.position.x,c.body.position.y,c.body.position.z]};}
window.battleDiagnostics=()=>({liberation:liberationMode&&missionRaiders?.build?{stage:missionRaiders.stage+1,phase:missionRaiders.phase,level:missionRaiders.build.level,kills:missionRaiders.build.kills,hp:missionRaiders.build.hp,credits:missionRaiders.build.credits,upgrades:[...missionRaiders.build.ranks.keys()]}:null,waveDefense:defenseMode&&missionRaiders?{wave:missionRaiders.wave,group:missionRaiders.group+1,upgradePending:missionRaiders.upgradePending,upgrades:[...missionRaiders.upgrades],phase:missionRaiders.phase,relayHP:missionRaiders.relay.health,remaining:missionRaiders.remaining}:null,mission1:mission1Mode?{buildings:layout?.buildings.length,raiders:missionRaiders?.diagnostics()}:null,assetCity:assetCity?.diagnostics()||null,testing:testingArena?.diagnostics()||null,enemySeparation:enemySeparation.diagnostics(),actorSilhouettes:actorSilhouettes.diagnostics(),robotDeathEffects:robotDeathEffects.diagnostics(),enemyDamageFlash:enemyDamageFlash.diagnostics(),minimap:minimap.diagnostics(),evacuation:evacuation?.diagnostics()||null,evacuationHelicopterStrike:evacuationHelicopterStrike?.diagnostics()||null,evacuationReinforcement:evacuationReinforcement?.diagnostics()||null,evacuationCinematic:evacuationCinematic?.diagnostics()||null,convoy:convoy?.diagnostics()||null,argus:argus?.diagnostics()||null,mapBounds:convoyMode?convoyConfig.map.bounds:districtMode?districtBounds:{minX:-60,maxX:60,minZ:-60,maxZ:60},loaded,paused,speed,view,inputMode:inputMode.mode,seconds:simTime,shotsFired,weaponImpacts:{...weaponImpacts},army:{tanks:tanks.length,helicopters:helicopters.length,infantry:troops.length},physics:physics?.stats(),camera:camera.position.toArray(),pilot:pilot?.diagnostics(),playerMissiles,playerHits,playerBuildingHits,playerUnitHits,renderedPlayerDamage:renderedPlayerDamage(),combat:unitDamage?.stats(),ninja:ninja?.diagnostics(),robot:robot?.diagnostics(),mochi:mochi?.diagnostics(),prism:prism?.diagnostics(),axolotl:axo?.diagnostics(),embercat:ember?.diagnostics(),hero:hero?.diagnostics(),portalHero:portalHero?.diagnostics(),solara:solara?.diagnostics(),roster:roster.diagnostics(),missileDefense:robotMissiles?.diagnostics(),arsenal:arsenal?.diagnostics(),eyeBeams:eyeBeams?.diagnostics(),walkerSniper:walkerSniper?.diagnostics(),runner:runner?.diagnostics(),beam:beamCombat?.diagnostics(),beamEffect:beamEffect?.diagnostics(),missileExplosions:missileExplosions.diagnostics(),helicopters:helicopters.map(h=>({team:h.team,index:h.i,position:h.root.position.toArray(),visible:h.root.visible})),infantry:soldierCrowd?.diagnostics(),triangles:renderer.info.render.triangles,drawCalls:renderer.info.render.calls,debris:physics?.dynamic.slice(0,3).map(c=>({position:[c.body.position.x,c.body.position.y,c.body.position.z],quaternion:[c.body.quaternion.x,c.body.quaternion.y,c.body.quaternion.z,c.body.quaternion.w]}))});

if(districtMode||testingMode||convoyMode){document.querySelectorAll('[data-view="tank"],[data-view="air"],[data-view="infantry"],.factions').forEach(e=>e.hidden=true);document.querySelector('.headline>p').innerHTML=liberationMode?'City Liberation.<br>Break the occupation.':defenseMode?'Wave Defense.<br>Protect the evacuation rocket.':mission3Mode?'Mission 3.<br>The city is burning. Defeat Pyroclast.':mission2Mode?'Mission 2.<br>Stop the Dreadnought fleet.':mission1Mode?'Mission 1.<br>Take down the Siege Walker.':'Protect the civilians.<br>Escort them to the evacuation Chinook.';}
document.querySelector('.viewer').classList.toggle('is-escort',evacuationMode);document.querySelector('.viewer').classList.toggle('is-practice',practiceMode);$('scene-select').value=convoyMode?'convoy':testingMode?'testing':loadoutMode?'city-liberation-loadout':liberationMode?'city-liberation':defenseMode?'wave-defense':mission3Mode?'mission-3':mission2Mode?'mission-2':mission1Mode?'mission-1':evacuationMode?'evacuation':'battle';$('evac-status').hidden=!evacuationMode;$('casualty-hud').hidden=!evacuationMode;$('scene-select').onchange=e=>{const url=new URL(location.href);if(['mission-1','mission-2','mission-3','wave-defense','testing'].includes(e.target.value))url.searchParams.set('scene',e.target.value);else url.searchParams.set('scene','battle');location.href=url.href;};

if(liberationMode){
 viewer.classList.add('is-liberation');
 $('choose-heroes').onclick=()=>{if(missionRaiders?.build)resetDistrict();};
}
if(mission1Mode){
 $('hero-select-title').textContent='Choose your hero.';
 document.querySelector('.hero-select-header p:last-child').textContent='Select one hero for '+(mission4Mode?'Mission 4.':defenseMode?'Wave Defense.':mission3Mode?'Mission 3.':mission2Mode?'Mission 2.':'Mission 1.');
 document.querySelector('.hero-select-footer>div>span').textContent='Deploying restarts '+(mission4Mode?'Mission 4.':defenseMode?'Wave Defense.':mission3Mode?'Mission 3.':mission2Mode?'Mission 2.':'Mission 1.');
 $('deploy-heroes').textContent='Deploy hero';
}

$('watch-evac').hidden=!evacuationMode;$('watch-evac').onclick=()=>{setView('overview');view='free';controls.target.set(evacuation.landing.x,2,evacuation.landing.z);camera.position.set(evacuation.landing.x+25,23,evacuation.landing.z+22);controls.update();$('camera-label').textContent='EVACUATION / LANDING ZONE';};

const relayIntroAnchor=defenseMode?new THREE.Vector3(RELAY.x,RELAY_INTRO.markerHeight,RELAY.z):null;
const relayIntroScreen=new THREE.Vector3();
function updateRelayIntro(){
 if(!defenseMode)return;
 const marker=$('relay-intro');
 if(!loaded||evacuationBriefing?.pending||!missionRaiders?.relay.alive||simTime>=RELAY_INTRO.duration){
  marker.hidden=true;
  return;
 }
 camera.updateMatrixWorld();
 relayIntroScreen.copy(relayIntroAnchor).project(camera);
 const {x,y,z}=relayIntroScreen;
 marker.hidden=Math.abs(x)>1||Math.abs(y)>1||z< -1||z>1;
 if(!marker.hidden){
  marker.style.left=(50+x*50)+'%';
  marker.style.top=(50-y*50)+'%';
 }
}
function positionDistrictHeroes(){
 positionGroundHeroes(districtHeroStart,defenseMode?RELAY_INTRO.yaw:Math.PI);
}
function positionGroundHeroes(p,yaw=Math.PI){
 runner.motion.reset(p);runner.root.position.set(p.x,p.y,p.z);runner.yaw=runner.motion.yaw=yaw;runner.heading.reset(yaw);runner.pose(0);runner.ai.lastPosition=null;
 ninja.motion.body.reset(p);ninja.root.position.set(p.x,p.y,p.z);ninja.yaw=ninja.motion.body.yaw=yaw;ninja.pose(0,null);
}
function positionTestingHeroes(){
 const p=COMBAT_ARENA.heroStart;
 positionGroundHeroes(p);
 for(const h of[hero,solara,portalHero,mochi,prism,axo,ember]){h.root.position.set(p.x,h===solara?1.5:6,p.z);h.velocity?.set?.(0,0,0);}
 if(lux){lux.root.position.set(p.x,terrainHeight(p.x,p.z)+.08,p.z);lux.root.rotation.y=Math.PI;}
}
// ---- Combat Testing loadouts: the City Liberation Loadout builder with everything unlocked, applied to the arena hero.
const TESTING_LOADOUT_HEROES=['volt','ninja','lux'];
function testingLoadoutHero(id){return id==='lux'?lux:id==='ninja'?ninja:id==='volt'?runner:null;}
function testingEnemies(){const heroes=new Set([runner,ninja,lux,hero,solara,portalHero,mochi,prism,axo,ember,ferro].filter(Boolean));
 return unitDamage.units.filter(u=>u.alive&&!heroes.has(u.entity)&&!['hero','civilian','helicopter'].includes(u.kind)&&!u.id.startsWith('hero'));}
async function openTestingLoadout({heroPicker=false}={}){
 const id=$('test-hero').value;if(!heroPicker&&!TESTING_LOADOUT_HEROES.includes(id))return;
 if(!testingLoadoutScreen){
  const [{TestingLoadout,UnlockedLoadoutStore},{LoadoutScreen},{LiberationUI:EffectsUI}]=await Promise.all([import('./testing-loadout.js?v=merge-4'),import('./loadout-ui.js?v=merge-4'),import('./liberation-ui.js?v=flare-1')]);
  testingLoadoutUI=new EffectsUI(viewer,scene,{release(){},resume(){},restart(){}});testingLoadoutUI.reset();
  testingLoadout=new TestingLoadout({enemies:testingEnemies,damage:unitDamage,applyHit:(hit,power,kind)=>damageRobotHit(hit,power,kind,true),
   visible:(a,b)=>!traceImpact(a,b,{sections:physics.chunks,ground:false}),ring:(p,r,c)=>testingLoadoutUI.ring(p,r,c),arc:(a,b,c)=>testingLoadoutUI.arc(a,b,c),
   sound:(a,b)=>runner.feedback.electricalCue(runner.preferences.sound,a,b,.024),ui:testingLoadoutUI});
  testingLoadoutScreen=new LoadoutScreen({store:new UnlockedLoadoutStore(),inputMode,testing:true,heroPicker:true,onDeploy:(hero,loadout)=>{
   const selector=$('test-hero');if(selector.value!==hero){selector.value=hero;selector.dispatchEvent(new Event('change'));}
   applyTestingLoadout(hero,loadout);
  }});
 }
 ninja?.exit();runner?.exit();lux?.player?.exit?.();if(heroPicker)testingLoadoutScreen.open();else testingLoadoutScreen.open(id);
}
// Start the selected ultimate on cooldown for its own configured duration.
function startUltimateCooldowns(id,build){
 const ability=missionCatalog?.abilityById?.(build?.ultimate),sec=Number.parseFloat(ability?.cooldown)||0;if(sec<=0)return;
 if(id==='volt'&&runner){const st=runner.storm;if(build.ultimate==='ball-lightning'&&st)st.ultimateCooldown=Math.max(st.ultimateCooldown,sec);else if(build.ultimate==='sky-strike'&&st)st.strikeCooldown=Math.max(st.strikeCooldown,sec);else if(build.ultimate==='volt-bomb'&&runner.bomb)runner.bomb.cooldown=Math.max(runner.bomb.cooldown,sec);else if(build.ultimate==='thunder-punch')runner.punchCooldown=Math.max(runner.punchCooldown||0,sec);}
 else if(id==='ninja'&&build.ultimate==='shadow-legion'&&ninja?.legion)ninja.legion.cooldown=Math.max(ninja.legion.cooldown||0,sec);
 else if(id==='lux')testingLoadout?.combat?.holdUltimate?.(build.ultimate,sec);
}
// Mission build: the TestingLoadout wrapper (shared variable, so the update loop and hit routing pick it up) fed with
// the mission's enemies; allied tanks, helicopters and infantry are never targets.
function applyMissionLoadout(id,build){
 if(!build){testingLoadout?.clear();return;}
 if(!testingLoadout){
  testingLoadout=new missionLoadoutKit.TestingLoadout({enemies:()=>testingEnemies().filter(u=>!['tank','infantry','helicopter'].includes(u.kind)&&u!==missionRaiders?.relay),damage:unitDamage,applyHit:(hit,power,kind)=>damageRobotHit(hit,power,kind,true),
   visible:(a,b)=>!traceImpact(a,b,{sections:physics.chunks,ground:false}),ring:(p,r,c)=>missionLoadoutRing(p,r,c),arc:(a,b,c)=>missionLoadoutArc(a,b,c),
   sound:(a,b)=>runner.feedback.electricalCue(runner.preferences.sound,a,b,.024)});
 }
 if(testingLoadout.start(id,testingLoadoutHero(id),build)){feed('Loadout: '+testingLoadout.describe());startUltimateCooldowns(id,build);}
}
// Lightweight effect strokes for mission loadouts (no Liberation HUD): a fading ring or arc drawn as a line.
function missionLoadoutLine(points,color){const g=new THREE.BufferGeometry().setFromPoints(points),m=new THREE.LineBasicMaterial({color:color||'#8fdcff',transparent:true,opacity:.9,toneMapped:false}),l=new THREE.Line(g,m);scene.add(l);missionLoadoutFx.push({l,life:.45,max:.45});}
function missionLoadoutRing(p,r,c){const pts=[];for(let i=0;i<=40;i++){const a=i/40*Math.PI*2;pts.push(new THREE.Vector3(p.x+Math.cos(a)*r,(p.y??0)+.2,p.z+Math.sin(a)*r));}missionLoadoutLine(pts,c);}
function missionLoadoutArc(a,b,c){const pts=[];for(let i=0;i<=10;i++){const t=i/10,q=new THREE.Vector3().lerpVectors(a,b,t);if(i&&i<10)q.add(new THREE.Vector3((Math.random()-.5)*.8,(Math.random()-.5)*.8,(Math.random()-.5)*.8));pts.push(q);}missionLoadoutLine(pts,c);}
function stepMissionLoadoutFx(dt){for(let i=missionLoadoutFx.length-1;i>=0;i--){const f=missionLoadoutFx[i];f.life-=dt;f.l.material.opacity=Math.max(0,f.life/f.max)*.9;if(f.life<=0){f.l.removeFromParent();f.l.geometry.dispose();f.l.material.dispose();missionLoadoutFx.splice(i,1);}}}
function applyTestingLoadout(id,loadout){
 if(!testingLoadout.start(id,testingLoadoutHero(id),loadout))return;syncTestingLoadoutPanel();
 feed('Loadout applied to '+({volt:'Volt Rush',ninja:'Kage',lux:'the Luxmancer'})[id]+': '+testingLoadout.describe());
}
function syncTestingLoadoutPanel(){const button=$('test-loadout');if(!button)return;const id=$('test-hero').value,on=!!testingLoadout?.active&&testingLoadout.heroId===id;
 button.hidden=!TESTING_LOADOUT_HEROES.includes(id);$('test-loadout-clear').hidden=!on;
 $('test-loadout-state').textContent=button.hidden?'':on?'Loadout: '+testingLoadout.describe():'Full kit · no loadout';}
function resetTestingEnemies(){axo?.clearChills();testingArena.reset();if(testingLoadout?.loadout){if(testingLoadout.heroId===$('test-hero').value)testingLoadout.restart();else testingLoadout.clear();syncTestingLoadoutPanel();}positionTestingHeroes();robot.root.visible=testingArena.walkerEnabled;if(testingArena.walkerEnabled){robot.spawnOrigin=COMBAT_ARENA.enemyCorner;robot.applyWalkPose(robot.walkPose);robot.combatUnit.shapes=robot.shapes();}if(!testingArena.walkerEnabled){robot.combatUnit.alive=false;robot.combatUnit.health=0;robot.combatUnit.shapes=[];robot.dead=true;robot.broken=true;robot.weapon.stop();arsenal.phase='off';}const pyro=testingArena.pyroclast?.spawned,titanBoss=testingArena.titan?.spawned,dreadnoughtBoss=testingArena.dreadnought?.spawned;document.querySelector('.boss-health-hud').hidden=!testingArena.walkerEnabled&&!bastionTest()&&!pyro&&!titanBoss&&!dreadnoughtBoss;document.querySelector('.boss-health-hud b').textContent=bastionTest()?'THE BASTION':pyro?'PYROCLAST':titanBoss?'TITAN-06':dreadnoughtBoss?'DREADNOUGHT':robot.root.name.toUpperCase()+' · WEAPONS';document.querySelector('.robot-readout').hidden=!testingArena.walkerEnabled;}
if(testingMode){const requestedEnemy=new URLSearchParams(location.search).get('enemy');const requestedHero=new URLSearchParams(location.search).get('hero');if(['volt','ninja','lux','vampire','ferro'].includes(requestedHero))roster.apply([requestedHero]);if(['mireguard-1','mireguard-3','ronin','drone','drone-pair','pyroclast','sentinel-1','sentinel-3','skitter-1','skitter-3','titan-06','dreadnought'].includes(requestedEnemy)){$('test-enemy-preset').value=requestedEnemy;$('test-walker').checked=false;$('test-drones').disabled=true;}if(requestedEnemy==='bastion'){$('test-enemy-preset').value='bastion';$('test-walker').checked=false;$('test-walker').disabled=true;$('test-drones').disabled=true;}$('test-config-open').hidden=false;if(practiceMode)$('test-config-open').textContent='Practice setup';$('test-config-open').onclick=()=>{ferro?.player.exit();ninja?.exit();runner?.exit();if(practiceMode)$('test-controls').hidden=!$('test-controls').hidden;if(!$('test-controls').hidden)$('test-controls').scrollIntoView({block:'center'});};document.querySelector('.hero-select-header p:last-child').textContent='Choose exactly one hero for this test.';document.querySelector('.hero-select-footer>div>span').textContent='Deploying restarts this test. Your main mission team is preserved.';$('test-controls').hidden=!!practiceMode;$('test-hero').value=roster.active[0];refreshModelStrips();document.querySelector('.headline>p').innerHTML=practiceMode?'Practice arena.<br>Warm up before the mission.':'Combat testing.<br>One hero. Your choice of enemies.';$('test-note').textContent='Cyber Painter, Kage, Volt, Vampire and Luxmancer support direct control; other heroes use CPU abilities. Spawn / Reset starts a fresh test and rebuilds the city.';$('test-enemy-preset').onchange=()=>{$('test-drones').disabled=$('test-enemy-preset').value!=='basic';$('test-walker').disabled=$('test-enemy-preset').value==='bastion';if($('test-enemy-preset').value!=='basic')$('test-walker').checked=false;};$('test-hero').onchange=()=>{roster.apply([$('test-hero').value]);syncTestingLoadoutPanel();};$('test-loadout').onclick=()=>openTestingLoadout();$('test-loadout-clear').onclick=()=>{testingLoadout?.clear();syncTestingLoadoutPanel();feed('Full kit restored: every ability, no variants or passives.');};syncTestingLoadoutPanel();$('test-spawn').onclick=()=>{if(!loaded)return;$('reset').click();setView('overview');feed('Test field reset with your selected enemies.');};$('test-play').onclick=()=>{$('viewport').scrollIntoView({block:'center'});if(roster.has('ferro')&&ferro){setView('overview');ferro.player.enter();startDesktopPlay();}else if(roster.has('vampire')&&vampire){setView('overview');vampire.player.enter({yaw:Math.PI});startDesktopPlay();}else if(roster.has('ninja'))ninja.enter();else if(roster.has('volt'))runner.enter();else if(roster.has('lux')&&lux){setView('overview');lux.player.enter({yaw:Math.PI});startDesktopPlay();}else if(roster.has('violet')&&hero?.player){setView('overview');hero.player.enter({yaw:Math.PI},false);startDesktopPlay();}else if(roster.has('rift')&&portalHero?.player){setView('overview');portalHero.player.enter({yaw:Math.PI},false);startDesktopPlay();}else setView({violet:'hero',rift:'portal',solara:'solara',mochi:'mochi',prism:'prism',axo:'axo',ember:'ember'}[roster.active[0]]);};}


if(convoyMode){$('watch-convoy').hidden=false;document.querySelectorAll('[data-view="robot"],[data-view="artillery"]').forEach(b=>b.hidden=true);document.querySelector('.viewer').classList.add('is-convoy');document.querySelector('.headline>p').innerHTML='Convoy defense.<br> Two pickups. Get the civilians out.';}


// Revalidate a real surviving slab, or an unobstructed terrain landing. Never cache a vanished roof.
function emberLanding(target,from,preferred=null){
 const slabs=physics.chunks.filter(c=>c.type==='slab'&&c.state==='intact'&&c.hp>0),height=Math.max(30,...layout.buildings.map(b=>b.floors*3+4));
 const at=(x,z)=>{const roof=traceImpact({x,y:height,z},{x,y:terrainHeight(x,z),z},{sections:slabs,ground:false});const y=roof?roof.point.y+.18:terrainHeight(x,z)+.18;if(traceImpact({x,y:y+.35,z},{x,y:y+2.6,z},{sections:physics.chunks,ground:false,radius:.4}))return null;return new THREE.Vector3(x,y,z);};
 if(preferred){const p=at(preferred.x,preferred.z);return p&&Math.abs(p.y-preferred.y)<.25?p:null;}
 const candidates=layout.buildings.filter(b=>Math.hypot(b.x-target.x,b.z-target.z)<70).flatMap(b=>[[0,0],[-4.3,-4.3],[4.3,-4.3],[-4.3,4.3],[4.3,4.3]].map(([x,z])=>at(b.x+x,b.z+z))).filter(Boolean);for(let i=0;i<8;i++){const a=i*Math.PI/4;candidates.push(at(target.x+Math.cos(a)*24,target.z+Math.sin(a)*24));}
 const bounds=testingMode?COMBAT_ARENA.movementBounds:convoyMode?convoyConfig.map.bounds:districtMode?districtMovementBounds():{minX:-56,maxX:56,minZ:-56,maxZ:56};return candidates.filter(p=>p&&p.x>bounds.minX+3&&p.x<bounds.maxX-3&&p.z>bounds.minZ+3&&p.z<bounds.maxZ-3&&!traceImpact(p.clone().add(new THREE.Vector3(0,1.8,0)),target,{sections:physics.chunks,ground:false,radius:.15})).sort((a,b)=>a.distanceTo(from)-b.distanceTo(from))[0]||null;
}

function axoFlightHeight(from,to){
 let height=0;const dx=to.x-from.x,dz=to.z-from.z,length2=dx*dx+dz*dz;
 for(const b of layout.buildings){const t=length2?THREE.MathUtils.clamp(((b.x-from.x)*dx+(b.z-from.z)*dz)/length2,0,1):0;if(Math.abs(b.x-from.x-dx*t)>7||Math.abs(b.z-from.z-dz*t)>7)continue;for(const c of physics.buildings.get(b.id)?.chunks||[])if(c.state==='intact'&&c.hp>0)height=Math.max(height,c.body.position.y+c.size[1]/2+AXO.roofClearance);}
 return height;
}
