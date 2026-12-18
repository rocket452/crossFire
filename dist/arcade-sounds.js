// Original attack cues rendered by source/build_arcade_sfx.py.
// Short, low-gain volleys leave room for voices, telegraphs and heavy hits.
// Each row gives the clip stem, gain, audible range, minimum gap and pitch spread.
const cues={
 heldCharge:['charge',.41,90,.15,.02],
 vampireClaw:['claw',.48,105,.065,.08], vampireFinish:['finisher',.69,145,.12,.04],
 vampireLunge:['lunge',.58,140,.11,.06], vampireDive:['dive',.63,160,.15,.03],
 vampireBlast:['blood',.79,260,.11,.05], vampireDrain:['drain',.34,85,.19,.05],
 vampireTag:['tag',.48,150,.1,.03], vampireMist:['mist',.48,110,.15,.04],
 vampireCast:['bloodCast',.55,125,.12,.03],
 thunderPunch:['punch',.53,200,.12,.05], sunfall:['sunfall',.79,480,.26,.02],
 solarRelease:['sunCast',.61,310,.2,.03], solarMine:['sunShot',.38,150,.1,.05],
 prismRay:['prism',.47,215,.35,.01], joyWave:['joy',.45,180,.15,.02],
 riftOpen:['rift',.38,185,.16,.03], riftBolt:['riftBolt',.32,190,.072,.07],
 forceOrb:['forceOrb',.5,230,.11,.06], forceBeam:['forceBeam',.64,340,.4,.02],
 emberCast:['ember',.48,200,.11,.08], starThrow:['star',.42,190,.085,.09], starContact:['steel',.4,150,.065,.08],
 roninWave:['wave',.6,270,.12,.05], scytheBeam:['void',.55,210,.25,.03],
 skitterClaw:['skitter',.48,155,.12,.09], skitterLeap:['leap',.4,150,.16,.06],
 skitterLand:['skitterLand',.51,165,.14,.06], mireShot:['mire',.41,240,.085,.07],
 bruiserShot:['bruiser',.4,215,.07,.07], sentinelShot:['sentinel',.46,215,.085,.08],
 sentinelSlam:['pulse',.6,230,.15,.04], bastionPulse:['pulse',.75,340,.2,.04],
 bastionVolley:['barrage',.34,260,.077,.09], titanFist:['titanFist',.65,390,.18,.04],
 titanBeam:['titanBeam',.66,440,.3,.04], titanShot:['titanRound',.41,310,.085,.08],
 titanLand:['titanLand',.73,390,.18,.05], magmaRoll:['magma',.44,170,.11,.12],
 pyroVortex:['vortex',.61,330,.32,.04], pyroMeteor:['meteor',.42,355,.17,.08],
 pyroDash:['flameDash',.65,260,.15,.055]
};
export const arcadeSounds=Object.fromEntries(Object.entries(cues).map(([name,[clip,volume,range,gap,spread]])=>
 [name,{clip,volume,range,gap,spread}]));

// Always prefer the supplied recordings. Only fall back after a missing file
// or a decode failure, including on browsers without Ogg support.
export const attackFallbacks={
 heroHurt:'punch',
 uiFocus:'ping',uiConfirm:'joy',uiBack:'tag',missionVictory:'sunCast',missionDefeat:'void',
 footstep:'skitterLand',jumpTakeoff:'leap',playerLand:'skitterLand',
 energyHitConfirmation:'prism',healthPickup:'ping',
 tankCannon:'cannon',eyeLaser:'eye',droneGun:'drone',heavyCannon:'cannon',photonTorpedo:'torpedo',
 missileLaunch:'missile',gatlingShot:'gatling',gatlingBurst:'barrage',bastionShot:'gatling',
 beamCannon:'titanBeam',walkerBeam:'walker',walkerBeamCharge:'charge',helicopterGun:'barrage',infantryGun:'gatling',
 shurikenCharge:'void',shurikenWind:'voltage',shurikenThrow:'star',shurikenReturn:'mist',kunaiThrow:'steel',
 luxLance:'sunShot',luxLanceImpact:'prism',luxBlink:'rift',luxLockPing:'ping',luxSunburst:'joy',
 luxVolley:'sunCast',luxVolleyImpact:'sunShot',luxCannonCharge:'charge',luxCannonImpact:'sunfall',
 voltShock:'arc',voltArc:'voltage',voltBeam:'arc',voltDash:'flameDash',voltDashLoop:'arc',
 voltOrb:'orb',voltStrikeBuild:'voltage',voltStrikeBolt:'storm',voltBombThrow:'orb',voltBombBlast:'punch',
 voltBolt:'bolt',electricZap:'bolt',electricHit:'ping',sniperCannon:'plasma',kageDash:'lunge',
 kageSlash:'cut',roninSlash:'ronin',pyroclastFireball:'ember',pyroclastMeteorFinale:'meteor',pyroclastMeteor:'meteor',pyroclastTornado:'vortex',
 titanStep:'skitterLand',roninStep:'skitterLand',gunShot:'mire',shotgun:'cannon',missileAlarm:'alarm'
};
