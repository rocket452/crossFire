import {sfx} from './sfx.js?v=merge-3';
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

const IDENTITY_ROTATION = Object.freeze({ x: 0, y: 0, z: 0, w: 1 });
const UP = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _matrix = new THREE.Matrix4();
const _color = new THREE.Color();
const _mix = new THREE.Color();

// Prepare any primitive geometry so mergeGeometries receives matching non-indexed attributes + vertex colors.
function prepareColored(geometry, colorFn) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (g.hasAttribute('uv')) g.deleteAttribute('uv');
  g.computeVertexNormals();
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    colorFn(pos.getX(i), pos.getY(i), pos.getZ(i), _color);
    colors[i * 3] = _color.r;
    colors[i * 3 + 1] = _color.g;
    colors[i * 3 + 2] = _color.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function preparePlain(geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (g.hasAttribute('uv')) g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

// Build a jagged multi-segment lightning bolt along a vertical/diagonal span.
function buildLightningBoltGeometry(segments = 6, height = 16, jaggedness = 3.2) {
  const parts = [];
  const segGeom = new THREE.BoxGeometry(.22, 1, .22);
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < segments; i++) {
    const ny = (i + 1) / segments * height;
    const nx = i === segments - 1 ? 0 : (Math.random() - .5) * jaggedness * 2;
    const nz = i === segments - 1 ? 0 : (Math.random() - .5) * jaggedness * 2;
    _from.set(x, y, z);
    _to.set(nx, ny, nz);
    _dir.subVectors(_to, _from);
    const len = _dir.length() || 1;
    _dir.normalize();
    _quat.setFromUnitVectors(UP, _dir);
    _matrix.compose(_from.clone().lerp(_to, .5), _quat, _scale.set(1, len, 1));
    const piece = preparePlain(segGeom);
    piece.applyMatrix4(_matrix);
    parts.push(piece);
    if (i > 0 && i < segments - 1 && Math.random() < .55) {
      const bx = nx + (Math.random() - .5) * jaggedness * 2.2;
      const by = ny + height / segments * (.7 + Math.random() * .6);
      const bz = nz + (Math.random() - .5) * jaggedness * 2.2;
      _from.set(nx, ny, nz);
      _to.set(bx, by, bz);
      _dir.subVectors(_to, _from);
      const blen = _dir.length() || 1;
      _dir.normalize();
      _quat.setFromUnitVectors(UP, _dir);
      _matrix.compose(_from.clone().lerp(_to, .5), _quat, _scale.set(.65, blen, .65));
      const branch = preparePlain(segGeom);
      branch.applyMatrix4(_matrix);
      parts.push(branch);
    }
    x = nx; y = ny; z = nz;
  }
  segGeom.dispose();
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

// The supplied static lava monster is weighted to a procedural 27-joint rig at load. Keep its textured GLB in the ignored
// licensed-robots directory; public checkouts keep the glowing-orb placeholder. Rigged geometry and material are shared by every spawn.
export const LAVA_MONSTER={url:'city-assets/licensed-robots/lava-monster.glb?v=1',height:2.3};
let lavaMonster=null,lavaMonsterReady=null;
export const MAGMA_BALL_MATERIAL={url:'city-assets/licensed-robots/magma-ball-material.glb?v=1'};
let magmaBallReady=null,magmaBallLoading=null;
// Fractions of the upright mesh bounds. The long dorsal flame pulls the
// bounding centre well behind the hips, and the skull sits below its tip.
const sides=['L','R'];
const LAVA_JOINTS=[
  ['root',null,0,0,0],['hips','root',0,.38,.15],['spine','hips',0,.46,.15],
  ['chest','spine',0,.58,.16],['neck','chest',0,.69,.25],
  ['head','neck',0,.745,.34],['headTip','head',0,.81,.39],
  ...sides.flatMap(side=>{
    const sign=side==='R'?1:-1;
    return [
      ['shoulder','chest',.17,.64,.165],['upperArm','shoulder',.28,.6,.16],
      ['forearm','upperArm',.375,.44,.13],['hand','forearm',.415,.30,.24],
      ['fingers','hand',.425,.21,.285],['upperLeg','hips',.108,.38,.15],
      ['lowerLeg','upperLeg',.168,.214,.22],['foot','lowerLeg',.198,.074,.12],
      ['toe','foot',.206,.036,.25],['toeTip','toe',.21,.02,.35]
    ].map(([name,parent,x,y,z])=>[name+side,['hips','chest'].includes(parent)?parent:parent+side,sign*x,y,z]);
  })
].map(([name,parent,x,y,z])=>({name,parent,x,y,z}));
const jointIndex=new Map(LAVA_JOINTS.map(({name},i)=>[name,i]));

// Blend only adjacent links. Nearest-bone weighting let the stationary root
// pull the shins apart and the head take pieces of the back flame with it.
function lavaWeights(x,y,z,indices,weights,i){
  const side=x<0?'L':'R',width=Math.abs(x);
  function blend(a,b,t){
    const k=smoothstep(clamp01(t));
    indices[i]=jointIndex.get(a);indices[i+1]=jointIndex.get(b);
    weights[i]=1-k;weights[i+1]=k;
  }
  if((width>.266 && y>.135 && y<.57) || (width>.204 && y>=.57 && z>.015)){
    if(y<.365)return blend('hand'+side,'forearm'+side,(y-.26)/.09);
    if(y<.52)return blend('forearm'+side,'upperArm'+side,(y-.39)/.10);
    if(width>.29)return blend('shoulder'+side,'upperArm'+side,(width-.29)/.078);
    return blend('chest','shoulder'+side,(width-.204)/.082);
  }
  if(y<.435){
    if(y<.15)return blend('foot'+side,'lowerLeg'+side,(y-.064)/.063);
    if(y<.30)return blend('lowerLeg'+side,'upperLeg'+side,(y-.163)/.107);
    return blend('upperLeg'+side,'hips',Math.max((y-.31)/.12,(.09-width)/.085));
  }
  if(y>.61&&width<.129&&z>.265)return blend('chest','head',Math.min((z-.265)/.095,(y-.61)/.075));
  if(y<.51)return blend('hips','spine',(y-.435)/.075);
  blend('spine','chest',(y-.51)/.09);
}
export function skinLavaMonsterGeometry(source,height=LAVA_MONSTER.height){
  const geometry=source.clone();
  geometry.computeBoundingBox();
  const bounds=geometry.boundingBox,size=bounds.getSize(new THREE.Vector3());
  if(!geometry.attributes.position||size.y<=1e-6)throw new Error('Lava monster mesh has no usable height');
  const scale=height/size.y,centerX=(bounds.min.x+bounds.max.x)/2,centerZ=(bounds.min.z+bounds.max.z)/2,position=geometry.attributes.position;
  for(let i=0;i<position.count;i++)position.setXYZ(i,(position.getX(i)-centerX)*scale,(position.getY(i)-bounds.min.y)*scale,(position.getZ(i)-centerZ)*scale);
  position.needsUpdate=true;
  geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const dimensions=geometry.boundingBox.getSize(new THREE.Vector3()),joints={};
  for(const joint of LAVA_JOINTS)joints[joint.name]=new THREE.Vector3(joint.x*dimensions.x,joint.y*height,joint.z*dimensions.z);
  const skinIndex=new Uint16Array(position.count*4),skinWeight=new Float32Array(position.count*4);
  for(let i=0;i<position.count;i++){
    lavaWeights(position.getX(i)/(dimensions.x||1),position.getY(i)/height,position.getZ(i)/(dimensions.z||1),skinIndex,skinWeight,i*4);
  }
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndex,4));
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeight,4));
  return{geometry,joints,dimensions};
}
function makeLavaRig(root,model){
  const bones=new Map();
  for(const joint of LAVA_JOINTS){
    const bone=new THREE.Bone();bone.name=joint.name;
    const parent=joint.parent?bones.get(joint.parent):null;
    bone.position.copy(model.joints[joint.name]);if(parent)bone.position.sub(model.joints[joint.parent]);
    (parent||root).add(bone);bones.set(joint.name,bone);
  }
  const skinned=new THREE.SkinnedMesh(model.geometry,model.material);skinned.name='Lava Spawn weighted mesh';skinned.castShadow=skinned.receiveShadow=true;skinned.frustumCulled=false;root.add(skinned);
  const attachments={};
  for(const side of ['L','R']){const hand=new THREE.Object3D();hand.name='lava-hand-'+side+'-fire-attachment';hand.position.set(0,-.055*LAVA_MONSTER.height,.045*model.dimensions.z);bones.get('hand'+side).add(hand);attachments[side]=hand;}
  root.updateWorldMatrix(true,true);
  const skeleton=new THREE.Skeleton(LAVA_JOINTS.map(joint=>bones.get(joint.name)));
  skinned.bind(skeleton,root.matrixWorld);
  return{mesh:skinned,bones:Object.fromEntries(bones),attachments};
}
// Isolate hot seams from the albedo already sampled by the standard shader.
// Stone retains its normal map and shadow response, even with bloom disabled.
function temperBasalt(material){
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      float heat=smoothstep(.065,.52,diffuseColor.r-diffuseColor.b);
      totalEmissiveRadiance+=heat*vec3(2.5,.14+diffuseColor.g*1.25,.012);
      diffuseColor.rgb*=mix(vec3(.26,.30,.39),vec3(1.),heat);
    `);
  };
  return material;
}

// Public build: one shared low-poly mesh of articulated basalt plates.
// Assign each rigid plate to its joint directly, including the glowing core.
export function makeBasaltSpawn(){
  const parts=[],dimensions=new THREE.Vector3(1.6,LAVA_MONSTER.height,1.6);
  const joints=Object.fromEntries(LAVA_JOINTS.map(j=>[j.name,new THREE.Vector3(j.x,j.y,j.z).multiply(dimensions)]));
  const rock='#605974',edge='#918ca2',dark='#302938',lava='#ff5a0a',gold='#ffcd51';
  function plate(bone,color,x,y,z,w,h,d,tilt=0,spike=false){
    const g=spike?new THREE.ConeGeometry(1,2,5).toNonIndexed():new THREE.IcosahedronGeometry(1);
    g.scale(w,h,d).rotateZ(tilt).translate(x,y,z);
    const n=g.attributes.position.count,c=new THREE.Color(color);
    const rgb=new Float32Array(n*3),indices=new Uint16Array(n*4),weights=new Float32Array(n*4);
    for(let i=0;i<n;i++){
      c.toArray(rgb,i*3);indices[4*i]=jointIndex.get(bone);weights[4*i]=1;
    }
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    g.setAttribute('skinIndex',new THREE.BufferAttribute(indices,4));
    g.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
    parts.push(g);
  }
  plate('hips',dark,0,.887,.24,.43,.28,.28);
  plate('spine',lava,0,1.14,.25,.31,.39,.24);
  plate('chest',rock,0,1.394,.24,.61,.408,.36);
  plate('chest',lava,0,1.38,.53,.19,.235,.091);
  plate('chest',gold,0,1.39,.594,.1,.146,.05);
  plate('head',dark,0,1.73,.51,.29,.274,.244);
  plate('head',rock,0,1.61,.64,.206,.084,.139);
  for(const side of sides){
    const s=side==='R'?1:-1;
    plate('head',gold,s*.096,1.76,.707,.103,.037,.045,s*.23);
    plate('head',rock,s*.129,1.846,.65,.18,.09,.116,s*.22);
    plate('head',edge,s*.218,1.978,.48,.093,.224,.088,-s*.5,true);
    plate('chest',lava,s*.16,1.88,.015,.115,.414,.113,-s*.32,true);
    plate('chest',rock,s*.15,1.75,.014,.156,.3,.15,-s*.32,true);
    plate('chest',edge,s*.25,1.51,.469,.29,.139,.133,s*.35);
    plate('shoulder'+side,rock,s*.5,1.51,.27,.292,.269,.321);
    plate('shoulder'+side,edge,s*.62,1.68,.21,.122,.217,.137,-s*.63,true);
    plate('upperArm'+side,lava,s*.545,1.2,.234,.13,.33,.137,-s*.31);
    plate('upperArm'+side,dark,s*.56,1.24,.225,.173,.199,.188);
    plate('forearm'+side,rock,s*.637,.93,.304,.208,.33,.236);
    plate('hand'+side,lava,s*.662,.688,.386,.16,.14,.16);
    plate('hand'+side,dark,s*.662,.563,.426,.201,.202,.221);
    plate('upperLeg'+side,rock,s*.217,.681,.267,.196,.29,.212,s*.23);
    plate('lowerLeg'+side,lava,s*.274,.407,.29,.134,.277,.146);
    plate('lowerLeg'+side,edge,s*.276,.471,.436,.159,.143,.101);
    plate('lowerLeg'+side,dark,s*.305,.298,.221,.18,.154,.182);
    plate('foot'+side,rock,s*.318,.132,.295,.228,.155,.313);
    for(let j=-1;j<=1;j++)plate('foot'+side,gold,s*.318+j*.104,.066,.49,.066,.074,.14);
  }
  const geometry=mergeGeometries(parts);
  geometry.computeBoundingSphere();
  return {geometry,joints,dimensions,material:temperBasalt(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.83}))};
}

export function loadLavaMonster(){
  if(!lavaMonster)lavaMonster=typeof location==='undefined'?Promise.resolve(null):import('./vendor/GLTFLoader.js').then(({GLTFLoader})=>new GLTFLoader().loadAsync(LAVA_MONSTER.url)).then(gltf=>{
    gltf.scene.updateMatrixWorld(true);let mesh=null;gltf.scene.traverse(o=>{if(o.isMesh&&!mesh)mesh=o;});
    if(!mesh)throw new Error('No lava monster mesh');
    const material=mesh.material;
    temperBasalt(material);
    const source=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld),rigged=skinLavaMonsterGeometry(source);
    return lavaMonsterReady={...rigged,material};
  }).catch(()=>{lavaMonsterReady=makeBasaltSpawn();return lavaMonsterReady;});
  return lavaMonster;
}
export function loadMagmaBallMaterial(){
  if(!magmaBallLoading)magmaBallLoading=typeof location==='undefined'?Promise.resolve(null):import('./vendor/GLTFLoader.js').then(({GLTFLoader})=>new GLTFLoader().loadAsync(MAGMA_BALL_MATERIAL.url)).then(gltf=>{
    let mesh=null;gltf.scene.traverse(o=>{if(o.isMesh&&!mesh)mesh=o;});
    if(!mesh||!mesh.geometry.attributes.uv||!mesh.material?.emissiveMap||!mesh.material?.normalMap)throw new Error('Baked magma ball GLB is missing its UV, emissive or normal map');
    return magmaBallReady={geometry:mesh.geometry,material:mesh.material};
  }).catch(error=>{console.warn('Baked magma ball material unavailable; using the public fallback.',error);return null;});
  return magmaBallLoading;
}
if(typeof location!=='undefined')loadMagmaBallMaterial();

function makeFireTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 192;
  const ctx = canvas.getContext('2d');
  const flame = new Path2D();
  flame.moveTo(64, 190); flame.bezierCurveTo(22, 157, 39, 132, 29, 98);
  flame.bezierCurveTo(44, 108, 49, 82, 48, 57); flame.bezierCurveTo(70, 76, 62, 38, 86, 5);
  flame.bezierCurveTo(87, 47, 112, 67, 105, 97); flame.bezierCurveTo(126, 79, 116, 130, 99, 145);
  flame.bezierCurveTo(120, 157, 94, 182, 64, 190); flame.closePath();
  const gradient = ctx.createLinearGradient(0, 190, 0, 8);
  gradient.addColorStop(0, 'rgba(255,255,238,1)');
  gradient.addColorStop(.16, 'rgba(255,239,139,1)');
  gradient.addColorStop(.43, 'rgba(255,132,24,.94)');
  gradient.addColorStop(.76, 'rgba(236,48,5,.74)');
  gradient.addColorStop(1, 'rgba(220,28,0,0)');
  ctx.fillStyle = gradient; ctx.fill(flame);
  const core = ctx.createRadialGradient(64, 164, 2, 64, 145, 48);
  core.addColorStop(0, 'rgba(255,255,225,.9)'); core.addColorStop(.34, 'rgba(255,206,75,.5)'); core.addColorStop(1, 'rgba(255,100,0,0)');
  ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = core; ctx.fillRect(13, 83, 102, 109);
  const glow = ctx.createRadialGradient(64, 146, 4, 64, 146, 67);
  glow.addColorStop(0, 'rgba(255,177,35,.5)'); glow.addColorStop(1, 'rgba(255,65,0,0)');
  ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = glow; ctx.fillRect(0, 70, 128, 122);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeSmokeTexture() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  for (const [x, y, radius, alpha] of [[48, 77, 39, .31], [76, 56, 42, .25], [61, 32, 31, .19]]) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, radius);
    g.addColorStop(0, `rgba(24,20,19,${alpha})`); g.addColorStop(1, 'rgba(24,20,19,0)');
    ctx.fillStyle = g; ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  return new THREE.CanvasTexture(canvas);
}

// Mission 3 starts with the city already burning. Crossed instanced billboards keep the flames readable from every camera angle.
export class CityFire {
  constructor(scene, buildings = []) {
    this.scene = scene;
    const burningBuildings=buildings.filter((_,index)=>index%2===0);
    this.group = new THREE.Group();
    this.group.name = 'Mission 3 city fires';
    scene.add(this.group);
    this.flames = [];
    this.smoke = [];
    this.embers = [];
    this.destroyedBuildings = new Set();
    const flameTexture = makeFireTexture(), smokeTexture = makeSmokeTexture();
    const plane = new THREE.PlaneGeometry(1, 1);
    const fireMaterial = new THREE.MeshBasicMaterial({ map: flameTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
    const smokeMaterial = new THREE.MeshBasicMaterial({ map: smokeTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending, toneMapped: false });
    const fireCount = burningBuildings.length * 8, smokeCount = burningBuildings.length * 6, emberCount = burningBuildings.length * 2;
    this.fireLayers = [new THREE.InstancedMesh(plane, fireMaterial, fireCount), new THREE.InstancedMesh(plane, fireMaterial, fireCount)];
    this.fireCores = [new THREE.InstancedMesh(plane, fireMaterial, fireCount), new THREE.InstancedMesh(plane, fireMaterial, fireCount)];
    this.fireTips = [new THREE.InstancedMesh(plane, fireMaterial, fireCount), new THREE.InstancedMesh(plane, fireMaterial, fireCount)];
    this.smokeLayers = [new THREE.InstancedMesh(plane, smokeMaterial, smokeCount), new THREE.InstancedMesh(plane, smokeMaterial, smokeCount)];
    this.emberLayers = [new THREE.InstancedMesh(plane, fireMaterial, emberCount), new THREE.InstancedMesh(plane, fireMaterial, emberCount)];
    const glowGeometry=new THREE.CircleGeometry(1,32).rotateX(-Math.PI/2),glowMaterial=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.31,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
    this.groundGlows=new THREE.InstancedMesh(glowGeometry,glowMaterial,burningBuildings.length);this.groundGlows.count=0;this.groundGlows.frustumCulled=false;this.groundGlows.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(burningBuildings.length*3),3);this.group.add(this.groundGlows);
    this.glowSpots=[];
    for (const mesh of [...this.fireLayers, ...this.fireCores, ...this.fireTips, ...this.smokeLayers, ...this.emberLayers]) { mesh.count = 0; mesh.frustumCulled = false; this.group.add(mesh); }
    this.dummy = new THREE.Object3D();
    for (const [i, building] of burningBuildings.entries()) {
      const footprint = Math.max(6, building.footprint ?? 10);
      const height = Math.max(12, (building.floors ?? 8) * 3);
      this.glowSpots.push({buildingId:building.id,x:building.x,z:building.z,y:building.groundY??.12,radius:footprint*.86,phase:i*1.73});
      for (let k = 0; k < 4; k++) {
        const angle = i * 1.73 + k * 2.1;
        const x = building.x + Math.cos(angle) * footprint * .34, z = building.z + Math.sin(angle) * footprint * .34;
        const baseY = height * (.38 + (k % 2) * .18), width = 2.4 + Math.min(4, footprint * .18) * (k === 1 ? 1.2 : .82);
        const flameHeight = 7 + Math.min(11, height * .28) * (k === 1 ? 1.12 : .78);
        this.flames.push({ buildingId:building.id,x,z,baseY,phase:i*1.7+k*2.3,width,height:flameHeight });
      }
      // Broad crossed tongues crown every already-burning building, spreading fire visibly
      // across its roof while retaining the existing four facade fires below.
      for (let k = 0; k < 4; k++) {
        const angle = i * 1.31 + k * Math.PI / 2, spread = footprint * .24;
        this.flames.push({buildingId:building.id,x:building.x+Math.cos(angle)*spread,z:building.z+Math.sin(angle)*spread,
          baseY:height*.88,phase:i*2.17+k*1.83,width:footprint*.62,height:Math.max(15,footprint*1.45)});
      }
      for (let k = 0; k < 6; k++) this.smoke.push({ buildingId:building.id,x:building.x+Math.cos(i+k*2.1)*footprint*.12,z:building.z+Math.sin(i+k*2.1)*footprint*.12,baseY:height*(.58+k*.085),phase:i*1.4+k*2.3,scale:footprint*(.58+(k%3)*.09)*(k>2?1.25:1),height:height*(k>2?.6:.34) });
      for (let k = 0; k < 2; k++) this.embers.push({ buildingId:building.id,x:building.x+Math.cos(i*1.7+k*2.7)*footprint*.2,z:building.z+Math.sin(i*1.7+k*2.7)*footprint*.2,baseY:height*(.42+k*.12),phase:i*1.91+k*2.8,height:5+(i+k)%5,size:.75+(i+k)%3*.22 });
    }
    for (const mesh of [...this.fireLayers, ...this.fireCores, ...this.fireTips]) mesh.count = this.flames.length;
    this.groundGlows.count=this.glowSpots.length;
    for (const mesh of this.smokeLayers) mesh.count = this.smoke.length;
    for (const mesh of this.emberLayers) mesh.count = this.embers.length;
  }

  // The first flame whose burning column (billboard width, from its base to its tip) contains the world point, or null.
  flameAt(p, slack = 0) {
    if (!this.group.visible) return null;
    for (const f of this.flames) {
      if(this.destroyedBuildings.has(f.buildingId))continue;
      const r = f.width * .5 + slack;
      if (Math.abs(p.x - f.x) < r && Math.abs(p.z - f.z) < r && p.y > f.baseY - slack && p.y < f.baseY + f.height + slack) return f;
    }
    return null;
  }

  removeBuilding(id) {
    if(id==null||this.destroyedBuildings.has(id))return;
    this.destroyedBuildings.add(id);
    const hide=(entries,meshes)=>{
      let changed=false;
      for(let i=0;i<entries.length;i++){
        const entry=entries[i];if(entry.buildingId!==id)continue;
        this.dummy.position.set(entry.x??0,entry.baseY??entry.y??0,entry.z??0);
        this.dummy.rotation.set(0,0,0);this.dummy.scale.set(0,0,0);this.dummy.updateMatrix();
        for(const mesh of meshes)mesh.setMatrixAt(i,this.dummy.matrix);
        changed=true;
      }
      if(changed)for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;
    };
    hide(this.flames,[...this.fireLayers,...this.fireCores,...this.fireTips]);
    hide(this.smoke,this.smokeLayers);
    hide(this.embers,this.emberLayers);
    hide(this.glowSpots,[this.groundGlows]);
  }

  update(dt, time) {
    for (let i = 0; i < this.flames.length; i++) {
      const flame = this.flames[i];
      if(this.destroyedBuildings.has(flame.buildingId))continue;
      const flicker = .75 + .25 * Math.sin(time * 9 + flame.phase) + .12 * Math.sin(time * 23 + flame.phase * 2);
      const sway = Math.sin(time * 3.7 + flame.phase) * flame.width * .12;
      for (let side = 0; side < 2; side++) {
        const angle = side * Math.PI / 2 + Math.sin(time * 2 + flame.phase) * .12;
        const place = (mesh, scale, lift) => {
          this.dummy.position.set(flame.x + sway, flame.baseY + flame.height * .5 + lift, flame.z - sway * .35);
          this.dummy.rotation.set(0, angle, 0); this.dummy.scale.set(flame.width * scale * flicker, flame.height * scale * (.94 + .06 * flicker), 1);
          this.dummy.updateMatrix(); mesh.setMatrixAt(i, this.dummy.matrix);
        };
        place(this.fireLayers[side], 1, 0); place(this.fireCores[side], .43, -flame.height * .04);
        const tongue=.72+.28*(.5+.5*Math.sin(time*15+flame.phase*2.7+side*1.8));
        this.dummy.position.set(flame.x+sway*1.45,flame.baseY+flame.height*.72,flame.z-sway*.45);
        this.dummy.rotation.set(0,angle+Math.sin(time*5.3+flame.phase)*.12,0);
        this.dummy.scale.set(flame.width*.42*tongue,flame.height*.39*(.82+.18*flicker),1);this.dummy.updateMatrix();this.fireTips[side].setMatrixAt(i,this.dummy.matrix);
      }
    }
    for(let i=0;i<this.glowSpots.length;i++){
      const glow=this.glowSpots[i];if(this.destroyedBuildings.has(glow.buildingId))continue;
      const pulse=.65+.35*(.5+.5*Math.sin(time*8.5+glow.phase))+.1*Math.sin(time*21+glow.phase*1.9);
      this.dummy.position.set(glow.x,glow.y,glow.z);this.dummy.rotation.set(0,0,0);this.dummy.scale.set(glow.radius*pulse,1,glow.radius*.72*pulse);this.dummy.updateMatrix();
      this.groundGlows.setMatrixAt(i,this.dummy.matrix);this.groundGlows.setColorAt(i,_color.setRGB(1,.16+.1*pulse,.012));
    }
    for (let i = 0; i < this.embers.length; i++) {
      const ember = this.embers[i], cycle = (time * .72 + (ember.phase % 3) / 3) % 1;
      if(this.destroyedBuildings.has(ember.buildingId))continue;
      const drift = Math.sin(time * 2.5 + ember.phase) * (1 + cycle * 2);
      for (let side = 0; side < 2; side++) {
        this.dummy.position.set(ember.x + drift, ember.baseY + cycle * ember.height, ember.z - drift * .35);
        this.dummy.rotation.set(0, side * Math.PI / 2 + ember.phase, 0);
        const size = ember.size * (.22 + (1 - cycle) * .78);
        this.dummy.scale.set(size, size * 1.7, 1); this.dummy.updateMatrix();
        this.emberLayers[side].setMatrixAt(i, this.dummy.matrix);
      }
    }
    for (let i = 0; i < this.smoke.length; i++) {
      const puff = this.smoke[i], cycle = (time * .12 + (puff.phase % 6) / 6) % 1;
      if(this.destroyedBuildings.has(puff.buildingId))continue;
      const drift = Math.sin(time * .36 + puff.phase) * puff.scale * .14;
      for (let side = 0; side < 2; side++) {
        this.dummy.position.set(puff.x + drift, puff.baseY + cycle * puff.height, puff.z - drift * .4);
        this.dummy.rotation.set(0, side * Math.PI / 2 + puff.phase, 0);
        const size = puff.scale * (.8 + cycle * .7);
        this.dummy.scale.set(size, size * (1.15 + cycle * .45), 1); this.dummy.updateMatrix();
        this.smokeLayers[side].setMatrixAt(i, this.dummy.matrix);
      }
    }
    for (const mesh of [...this.fireLayers, ...this.fireCores, ...this.fireTips, ...this.smokeLayers, ...this.emberLayers]) mesh.instanceMatrix.needsUpdate = true;
    this.groundGlows.instanceMatrix.needsUpdate=true;if(this.groundGlows.instanceColor)this.groundGlows.instanceColor.needsUpdate=true;
  }

  setEnabled(enabled) { this.group.visible = enabled; }
  reset() { this.destroyedBuildings.clear();this.group.visible = true; }
}

// Short burning rubble piles left where buildings were cleared from the player's start area.
export class RubbleField {
  constructor(scene, spots = []) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'Mission 3 burning rubble';
    scene.add(this.group);
    this.flames = [];
    const rubbleMaterial = new THREE.MeshStandardMaterial({ color: '#2a2420', roughness: 1 });
    // Each ruin sends up tall dark smoke columns; they read from across the city.
    this.smoke = [];this.dummy = new THREE.Object3D();
    const smokeMaterial = new THREE.MeshBasicMaterial({ map: makeSmokeTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.smokeLayers = [new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), smokeMaterial, spots.length * 5 + 1), new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), smokeMaterial, spots.length * 5 + 1)];
    for (const mesh of this.smokeLayers) { mesh.count = 0; mesh.frustumCulled = false; this.group.add(mesh); }
    // The same crossed, textured fire billboards as the burning buildings (CityFire), not flat cones.
    const fireMaterial = new THREE.MeshBasicMaterial({ map: makeFireTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
    const fireCount = spots.length * 2 + 1, plane = new THREE.PlaneGeometry(1, 1);
    this.fireLayers = [0, 1].map(() => new THREE.InstancedMesh(plane, fireMaterial, fireCount));
    this.fireCores = [0, 1].map(() => new THREE.InstancedMesh(plane, fireMaterial, fireCount));
    this.fireTips = [0, 1].map(() => new THREE.InstancedMesh(plane, fireMaterial, fireCount));
    for (const mesh of [...this.fireLayers, ...this.fireCores, ...this.fireTips]) { mesh.count = 0; mesh.frustumCulled = false; this.group.add(mesh); }
    for (const [i, spot] of spots.entries()) {
      const footprint = Math.max(6, spot.footprint ?? 10);
      const height = 1.1 + (i % 3) * .45;
      for (let k = 0; k < 5; k++) this.smoke.push({ x: spot.x + Math.cos(i + k * 1.9) * footprint * .15, z: spot.z + Math.sin(i + k * 1.9) * footprint * .15, baseY: height, phase: i * 1.3 + k * 2.1, scale: footprint * (.7 + k * .08), height: 30 + (i % 4) * 6 });
      const pile = new THREE.Mesh(new THREE.BoxGeometry(footprint * .55, height, footprint * .5), rubbleMaterial);
      pile.position.set(spot.x, height / 2, spot.z);
      pile.rotation.y = i * .7;
      this.group.add(pile);
      for (let k = 0; k < 3; k++) {
        const size = 1.2 + k * .5;
        const piece = new THREE.Mesh(new THREE.BoxGeometry(size, .55, size * .8), rubbleMaterial);
        piece.position.set(spot.x + Math.cos(k * 2.1) * footprint * .32, .28, spot.z + Math.sin(k * 2.1) * footprint * .32);
        piece.rotation.set(k * .4, k * 1.1, k * .2);
        this.group.add(piece);
      }
      for (let k = 0; k < 2; k++) {
        this.flames.push({ x: spot.x + (k - .5) * footprint * .3, z: spot.z + (k ? -.3 : .3) * footprint * .3, baseY: height, phase: i * 1.9 + k * 2.1, width: 4.2 + footprint * .28, height: 9 + (i % 3) * 2 });
      }
    }
    for (const mesh of [...this.fireLayers, ...this.fireCores, ...this.fireTips]) mesh.count = this.flames.length;
  }

  update(dt, time) {
    for (let i = 0; i < this.smoke.length; i++) {
      const puff = this.smoke[i], cycle = (time * .1 + (puff.phase % 5) / 5) % 1, drift = Math.sin(time * .3 + puff.phase) * puff.scale * .2 + cycle * 6;
      for (let side = 0; side < 2; side++) {
        this.dummy.position.set(puff.x + drift, puff.baseY + cycle * puff.height, puff.z - drift * .4);
        this.dummy.rotation.set(0, side * Math.PI / 2 + puff.phase, 0);
        const size = puff.scale * (.8 + cycle * 1.1);
        this.dummy.scale.set(size, size * (1.2 + cycle * .5), 1); this.dummy.updateMatrix();
        this.smokeLayers[side].setMatrixAt(i, this.dummy.matrix);
      }
    }
    for (const mesh of this.smokeLayers) { mesh.count = this.smoke.length; mesh.instanceMatrix.needsUpdate = true; }
    for (let i = 0; i < this.flames.length; i++) {
      const flame = this.flames[i];
      const flicker = .75 + .25 * Math.sin(time * 9 + flame.phase) + .12 * Math.sin(time * 23 + flame.phase * 2);
      const sway = Math.sin(time * 3.7 + flame.phase) * flame.width * .12;
      for (let side = 0; side < 2; side++) {
        const angle = side * Math.PI / 2 + Math.sin(time * 2 + flame.phase) * .12;
        const place = (mesh, scale, lift) => {
          this.dummy.position.set(flame.x + sway, flame.baseY + flame.height * .5 + lift, flame.z - sway * .35);
          this.dummy.rotation.set(0, angle, 0); this.dummy.scale.set(flame.width * scale * flicker, flame.height * scale * (.94 + .06 * flicker), 1);
          this.dummy.updateMatrix(); mesh.setMatrixAt(i, this.dummy.matrix);
        };
        place(this.fireLayers[side], 1, 0); place(this.fireCores[side], .43, -flame.height * .04);
        const tongue = .72 + .28 * (.5 + .5 * Math.sin(time * 15 + flame.phase * 2.7 + side * 1.8));
        this.dummy.position.set(flame.x + sway * 1.45, flame.baseY + flame.height * .72, flame.z - sway * .45);
        this.dummy.rotation.set(0, angle + Math.sin(time * 5.3 + flame.phase) * .12, 0);
        this.dummy.scale.set(flame.width * .42 * tongue, flame.height * .39 * (.82 + .18 * flicker), 1); this.dummy.updateMatrix(); this.fireTips[side].setMatrixAt(i, this.dummy.matrix);
      }
    }
    for (const mesh of [...this.fireLayers, ...this.fireCores, ...this.fireTips]) mesh.instanceMatrix.needsUpdate = true;
  }
}

// A massive volcano that rises under Pyroclast, erupts for a fixed time and sinks again. The rise is staged: the ground
// cracks, fractures and booms for several seconds, tectonic crust slabs heave outward as the vertex-colored mountain tears
// slowly out of the street, magma rivers glow down carved gullies, and a towering ash anvil with volcanic lightning,
// molten geysers, shockwave rings and meteoric lava bombs erupts above the city.
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const smoothstep = t => t * t * (3 - 2 * t);
const smootherstep = t => t * t * t * (t * (t * 6 - 15) + 10);
const TAU = Math.PI * 2;

// World-space glowing sparks and smoke puffs for the magma bombs: a launch burst at the crater, a fiery trail along the flight
// and a splash with a lingering scorch where each one lands. One Points object per kind keeps it to two draw calls.
export class MagmaBombFX {
  constructor(scene, groundY, size = 420) {
    this.scene = scene; this.groundY = groundY; this.size = size; this.cursor = 0;
    const dot = () => { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); if (!g) return null; const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); return t; };
    const map = dot();
    const make = (blending, sizePx, depthWrite) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(size * 3), 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(size * 3), 3));
      const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: sizePx, map, vertexColors: true, transparent: true, blending, depthWrite, sizeAttenuation: true }));
      points.frustumCulled = false; points.renderOrder = 6; scene.add(points); return points;
    };
    this.sparkPoints = make(THREE.AdditiveBlending, 2.2, false);
    this.smokePoints = make(THREE.NormalBlending, 3.6, false);
    this.sparks = Array.from({ length: size }, () => ({ life: 0, age: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), drag: 0 }));
    this.smoke = Array.from({ length: size }, () => ({ life: 0, age: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), drag: 0 }));
    this.scorches = [];
    this.scorchGeometry = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  }
  spark(p, v, life, drag = .4) { const e = this.sparks[this.cursor = (this.cursor + 1) % this.size]; e.p.copy(p); e.v.copy(v); e.life = life; e.age = 0; e.drag = drag; }
  puff(p, v, life) { const e = this.smoke[this.cursor = (this.cursor + 1) % this.size]; e.p.copy(p); e.v.copy(v); e.life = life; e.age = 0; e.drag = 1.1; }
  // Fiery shower and smoke plume where the bomb leaves the crater.
  launch(at) {
    const v = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, sp = 3 + Math.random() * 11; this.spark(at, v.set(Math.cos(a) * sp, 8 + Math.random() * 16, Math.sin(a) * sp), .8 + Math.random() * .8, .3); }
    for (let i = 0; i < 10; i++) { const a = Math.random() * TAU; this.puff(q.copy(at).add(v.set(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5)), v.set(Math.cos(a) * 2.5, 4 + Math.random() * 4, Math.sin(a) * 2.5), 1.6 + Math.random() * 1.2); }
  }
  // Called every frame per bomb: a few sparks and a smoke puff shed from its tail.
  trail(at, velocity, dt) {
    const v = new THREE.Vector3(), n = Math.max(1, Math.round(dt * 90));
    for (let i = 0; i < n; i++) this.spark(at, v.set((Math.random() - .5) * 3, (Math.random() - .5) * 3 - velocity.y * .04, (Math.random() - .5) * 3).addScaledVector(velocity, -.12), .45 + Math.random() * .4, 1.2);
    if (Math.random() < dt * 22) this.puff(at, v.set((Math.random() - .5) * 1.5, .6 + Math.random(), (Math.random() - .5) * 1.5), 1 + Math.random() * .8);
  }
  // Splash: a fan of glowing droplets, dark smoke and a scorch mark that fades slowly.
  splash(at) {
    const v = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < 44; i++) { const a = Math.random() * TAU, sp = 3 + Math.random() * 12; this.spark(q.copy(at).setY(this.groundY + .5), v.set(Math.cos(a) * sp, 4 + Math.random() * 13, Math.sin(a) * sp), .7 + Math.random() * .9, .25); }
    for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, sp = 1 + Math.random() * 4; this.puff(q.copy(at).setY(this.groundY + .8), v.set(Math.cos(a) * sp, 2 + Math.random() * 4, Math.sin(a) * sp), 1.8 + Math.random() * 1.5); }
    const mesh = new THREE.Mesh(this.scorchGeometry, new THREE.MeshBasicMaterial({ color: '#ff6a1a', transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    mesh.position.set(at.x, this.groundY + .1, at.z); mesh.scale.setScalar(2.2); mesh.renderOrder = 4; this.scene.add(mesh); this.scorches.push({ mesh, age: 0 });
  }
  update(dt) {
    const step = (list, points, hot) => {
      const pos = points.geometry.attributes.position.array, col = points.geometry.attributes.color.array;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.life > 0) {
          e.age += dt;
          if (e.age >= e.life) e.life = 0;
          else { e.v.y -= (hot ? 22 : -1.2) * dt; e.v.multiplyScalar(Math.max(0, 1 - e.drag * dt)); e.p.addScaledVector(e.v, dt); if (hot && e.p.y < this.groundY + .15 && e.v.y < 0) { e.p.y = this.groundY + .15; e.v.y *= -.3; e.v.x *= .6; e.v.z *= .6; } }
        }
        const k = e.life > 0 ? 1 - e.age / e.life : 0;
        pos[i * 3] = e.p.x; pos[i * 3 + 1] = e.life > 0 ? e.p.y : -9999; pos[i * 3 + 2] = e.p.z;
        if (hot) { col[i * 3] = k * 1.1; col[i * 3 + 1] = k * k * .62; col[i * 3 + 2] = k * k * k * .18; }
        else { const g = .05 * Math.min(1, k * 2); col[i * 3] = g * 1.15; col[i * 3 + 1] = g * .85; col[i * 3 + 2] = g * .7; }
      }
      points.geometry.attributes.position.needsUpdate = true; points.geometry.attributes.color.needsUpdate = true;
    };
    step(this.sparks, this.sparkPoints, true); step(this.smoke, this.smokePoints, false);
    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const sc = this.scorches[i]; sc.age += dt; const k = sc.age / 2.6;
      sc.mesh.material.opacity = Math.max(0, .75 * (1 - k) * (1 - k)); sc.mesh.scale.setScalar(2.2 + k * 3.4);
      if (k >= 1) { this.scene.remove(sc.mesh); sc.mesh.material.dispose(); this.scorches.splice(i, 1); }
    }
  }
  clear() { for (const e of [...this.sparks, ...this.smoke]) e.life = 0; for (const sc of this.scorches) { this.scene.remove(sc.mesh); sc.mesh.material.dispose(); } this.scorches.length = 0; this.update(0); }
}

export class Volcano {
  constructor(scene, {
    position, bounds, groundY = 0, height = 30, maxBalls = 9, ballInterval = .62,
    riseSeconds = 9, rumbleSeconds = 4.5, sinkSeconds = 3.2, eruptAtRaise = .6,
    getPlayerPosition = null, onImpact = () => {}, onEruptionEnd = () => {}, onRumble = null, onBoom = null
  }) {
    Object.assign(this, { scene, bounds, groundY, height, maxBalls, ballInterval, getPlayerPosition, onImpact, onEruptionEnd, onRumble, onBoom });
    this.center = new THREE.Vector3(position.x, groundY, position.z);
    this.riseSeconds = riseSeconds;
    this.rumbleSeconds = rumbleSeconds;
    this.sinkSeconds = sinkSeconds;
    this.eruptAtRaise = eruptAtRaise;
    this.baseRadius = Math.max(16, height * .72);
    this.topRadius = Math.max(4, height * .16);

    this.group = new THREE.Group();
    this.group.name = 'Pyroclast volcano';
    this.group.position.set(position.x, groundY, position.z);
    this.group.visible = false;
    scene.add(this.group);
    this.groundGroup = new THREE.Group();
    this.rockGroup = new THREE.Group();
    this.group.add(this.groundGroup, this.rockGroup);

    // Scorched earth, molten moat, fiery surge collar and central subterranean rupture glow.
    this.scorch = new THREE.Mesh(
      new THREE.CircleGeometry(this.baseRadius * 1.6, 44).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#110906', transparent: true, opacity: .86, depthWrite: false })
    );
    this.scorch.position.y = .035;
    this.groundGroup.add(this.scorch);

    this.ruptureGlow = new THREE.Mesh(
      new THREE.CircleGeometry(this.baseRadius * .68, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ff6a18', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.ruptureGlow.position.y = .05;
    this.groundGroup.add(this.ruptureGlow);

    this.moat = new THREE.Mesh(
      new THREE.RingGeometry(this.baseRadius * .84, this.baseRadius * 1.12, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ff5a16', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    this.moat.position.y = .07;
    this.groundGroup.add(this.moat);

    this.surgeRing = new THREE.Mesh(
      new THREE.CylinderGeometry(this.baseRadius * 1.06, this.baseRadius * 1.32, 3.2, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ff6e20', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    this.surgeRing.position.y = 1.4;
    this.groundGroup.add(this.surgeRing);

    // A ring of fire jets that ignites around the rim of the moat as the mountain comes up.
    this.baseFires = [];
    const baseFlamGeometry = new THREE.ConeGeometry(1, 1, 7, 1, true);
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * TAU + .2;
      const radius = this.baseRadius * (1.02 + (i % 3) * .05);
      const material = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#ffd27a' : '#ff5a12', transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(baseFlamGeometry, material);
      mesh.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      mesh.rotation.y = -angle;
      this.groundGroup.add(mesh);
      this.baseFires.push({ mesh, material, phase: i * .9, height: 4.5 + (i % 4) * 1.6, width: 1.6 + (i % 3) * .5 });
    }

    // Jagged branching ground fissures that split outward and blaze with magma before breakthrough.
    this.cracks = [];
    const segGeom = new THREE.BoxGeometry(1, .045, 1);
    for (let i = 0; i < 16; i++) {
      const length = this.baseRadius * (.9 + (i % 5) * .14);
      const parts = [];
      let cx = 0, cz = 0;
      const steps = 4;
      for (let s = 0; s < steps; s++) {
        const nx = (s + 1) / steps * length;
        const nz = s === steps - 1 ? (i % 2 ? .4 : -.4) : Math.sin(s * 2.4 + i * 1.7) * 1.3;
        const dx = nx - cx, dz = nz - cz;
        const slen = Math.hypot(dx, dz) + .18;
        const yaw = -Math.atan2(dz, dx);
        const w = (.34 + (i % 3) * .18) * (1 - s * .15);
        _matrix.compose(
          new THREE.Vector3((cx + nx) * .5, .055, (cz + nz) * .5),
          _quat.setFromEuler(new THREE.Euler(0, yaw, 0)),
          _scale.set(slen, 1, w)
        );
        const seg = preparePlain(segGeom);
        seg.applyMatrix4(_matrix);
        parts.push(seg);
        if (s === 1 || s === 2) {
          const bAngle = yaw + (s % 2 ? .68 : -.68);
          const blen = length * .26;
          _matrix.compose(
            new THREE.Vector3(nx + Math.cos(-bAngle) * blen * .45, .055, nz + Math.sin(-bAngle) * blen * .45),
            _quat.setFromEuler(new THREE.Euler(0, bAngle, 0)),
            _scale.set(blen, 1, w * .65)
          );
          const branch = preparePlain(segGeom);
          branch.applyMatrix4(_matrix);
          parts.push(branch);
        }
        cx = nx; cz = nz;
      }
      const crackGeom = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      const angle = i / 16 * TAU + (i % 2 ? .11 : -.07);
      const material = new THREE.MeshBasicMaterial({
        color: i % 4 === 0 ? '#ffe48a' : i % 2 ? '#ff8b28' : '#ff4d12',
        transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
      });
      const mesh = new THREE.Mesh(crackGeom, material);
      mesh.rotation.y = -angle;
      mesh.scale.set(.4, 1, 1);
      this.groundGroup.add(mesh);
      this.cracks.push({ mesh, material, phase: i * .8, angle });
    }
    segGeom.dispose();

    // Tectonic crust slabs around the perimeter that shudder and pitch violently outward as the volcano breaks ground.
    this.slabs = [];
    const slabBaseGeom = new THREE.BoxGeometry(1, 1, 1);
    const slabMat = new THREE.MeshStandardMaterial({
      color: '#201714', roughness: .96, metalness: .08, flatShading: true, emissive: '#3a0e03', emissiveIntensity: .28
    });
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * TAU + (i % 2 ? .08 : -.06);
      const pivot = new THREE.Group();
      const pivotR = this.baseRadius * (.98 + (i % 3) * .06);
      pivot.position.set(Math.cos(angle) * pivotR, 0, Math.sin(angle) * pivotR);
      pivot.rotation.y = -angle;
      const width = this.baseRadius * .46;
      const depth = this.baseRadius * .38;
      const thick = 1.2 + (i % 3) * .55;
      const slabMesh = new THREE.Mesh(slabBaseGeom, slabMat);
      slabMesh.position.set(-depth * .45, thick * .35, 0);
      slabMesh.scale.set(depth, thick, width);
      slabMesh.rotation.set((i % 2 ? .08 : -.08), (i % 3 - 1) * .12, 0);
      pivot.add(slabMesh);
      this.groundGroup.add(pivot);
      this.slabs.push({ pivot, baseY: 0, maxTilt: .55 + (i % 4) * .12, phase: i * 1.1 });
    }

    // Jagged vertex-colored volcano cone with carved gullies, recessed caldera, and 10 broken basalt buttress spurs.
    const rockRaw = new THREE.CylinderGeometry(this.topRadius, this.baseRadius, height, 36, 16, false);
    const vertices = rockRaw.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
      const r = Math.hypot(x, z);
      const t = (y + height / 2) / height;
      if (r < 1e-4) {
        // Pull the summit center down to form a deep caldera bowl rather than a flat plateau.
        if (y > 0) vertices.setY(i, y - 3.6);
        continue;
      }
      const angle = Math.atan2(z, x);
      const k = this.rockWobble(angle, t);
      vertices.setX(i, x * k);
      vertices.setZ(i, z * k);
      // Carve a slight stepped shelf & caldera lip depression near the top.
      if (t > .92 && r < this.topRadius * .85) vertices.setY(i, y - 2.2);
    }
    const rockColored = prepareColored(rockRaw, (x, y, z, out) => {
      const t = clamp01((y + height / 2) / height);
      const angle = Math.atan2(z, x);
      const channel = this.channelMask(angle, t);
      const ridge = clamp01(.5 + .5 * Math.sin(angle * 9.1 - .7 + t * 2.6));
      const r = Math.hypot(x, z);
      // Dark volcanic basalt base, warmer crust on lower slopes, molten ember glow in carved channels & caldera interior.
      out.setRGB(.09 + ridge * .06, .06 + ridge * .035, .05 + ridge * .025, THREE.SRGBColorSpace);
      if (channel > .35) {
        const g = smoothstep((channel - .35) / .65);
        out.lerp(_mix.setRGB(.95, .28, .05, THREE.SRGBColorSpace), g * (.55 + t * .35));
      }
      if (t > .88 && r < this.topRadius * .95) {
        out.lerp(_mix.setRGB(1, .45, .1, THREE.SRGBColorSpace), .75);
      } else if (t < .18) {
        out.lerp(_mix.setRGB(.45, .12, .03, THREE.SRGBColorSpace), (1 - t / .18) * .45);
      }
    });
    rockRaw.dispose();

    const mountainParts = [rockColored];
    const spurRaw = new THREE.ConeGeometry(1, 1, 6, 1, false);
    for (let i = 0; i < 10; i++) {
      const angle = i / 10 * TAU + .28;
      const size = this.baseRadius * (.2 + (i % 3) * .065);
      const spurHeight = height * (.22 + (i % 4) * .055);
      const spur = prepareColored(spurRaw, (x, y, z, out) => {
        const st = clamp01(y + .5);
        out.setRGB(.11 + st * .05, .07 + st * .03, .06 + st * .02, THREE.SRGBColorSpace);
        if (st < .28) out.lerp(_mix.setRGB(.6, .16, .04, THREE.SRGBColorSpace), (1 - st / .28) * .5);
      });
      spur.applyMatrix4(new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(angle) * this.baseRadius * .82, -height / 2 + spurHeight * .42, Math.sin(angle) * this.baseRadius * .82),
        new THREE.Quaternion().setFromEuler(new THREE.Euler((i % 2 ? .12 : -.09), -angle, (i % 3 - 1) * .1)),
        new THREE.Vector3(size, spurHeight, size * .88)
      ));
      mountainParts.push(spur);
    }
    spurRaw.dispose();
    const mountainGeometry = mergeGeometries(mountainParts, false);
    for (const part of mountainParts) part.dispose();
    this.rock = new THREE.Mesh(mountainGeometry, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: .94, metalness: .06, flatShading: true,
      emissive: '#3a0d02', emissiveIntensity: .35
    }));
    this.rock.position.y = height / 2;
    this.rockGroup.add(this.rock);

    // Continuous sinuous lava rivers + white-hot inner magma cores hugging the carved mountain gullies.
    this.veinMaterial = new THREE.MeshBasicMaterial({
      color: '#ff5210', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
    });
    this.veinCoreMaterial = new THREE.MeshBasicMaterial({
      color: '#ffe284', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const veinParts = [];
    const veinCoreParts = [];
    const streamSeg = new THREE.BoxGeometry(1, 1, 1);
    for (let v = 0; v < 7; v++) {
      const baseAngle = v / 7 * TAU;
      const segs = 10;
      for (let s = 0; s < segs; s++) {
        const t1 = .95 - s * .085;
        const t2 = .95 - (s + 1) * .085;
        const a1 = baseAngle + this.channelWave(t1);
        const a2 = baseAngle + this.channelWave(t2);
        const r1 = this.surfaceRadius(a1, t1) * 1.035;
        const r2 = this.surfaceRadius(a2, t2) * 1.035;
        _from.set(Math.cos(a1) * r1, -height / 2 + t1 * height, Math.sin(a1) * r1);
        _to.set(Math.cos(a2) * r2, -height / 2 + t2 * height, Math.sin(a2) * r2);
        _dir.subVectors(_to, _from);
        const len = _dir.length() + .35;
        _dir.normalize();
        _quat.setFromUnitVectors(UP, _dir);
        const width = .62 + Math.sin(s * 1.1 + v) * .18 + s * .045;
        const outer = preparePlain(streamSeg);
        outer.applyMatrix4(_matrix.compose(_from.clone().lerp(_to, .5), _quat, _scale.set(width, len, .48)));
        veinParts.push(outer);
        if (s < 7) {
          const core = preparePlain(streamSeg);
          core.applyMatrix4(_matrix.compose(_from.clone().lerp(_to, .5), _quat, _scale.set(width * .42, len * 1.02, .56)));
          veinCoreParts.push(core);
        }
      }
    }
    streamSeg.dispose();
    const veinGeometry = mergeGeometries(veinParts, false);
    const veinCoreGeometry = mergeGeometries(veinCoreParts, false);
    for (const part of veinParts) part.dispose();
    for (const part of veinCoreParts) part.dispose();
    this.rock.add(new THREE.Mesh(veinGeometry, this.veinMaterial));
    this.rock.add(new THREE.Mesh(veinCoreGeometry, this.veinCoreMaterial));

    // Crater caldera, boiling magma core, glowing rim teeth and multi-layered plasma/lava fountain.
    this.craterGroup = new THREE.Group();
    this.craterGroup.visible = false;
    this.group.add(this.craterGroup);
    this.crater = new THREE.Mesh(
      new THREE.CylinderGeometry(this.topRadius * .86, this.topRadius * .62, 2.4, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ff6a18', side: THREE.DoubleSide })
    );
    this.crater.position.y = .2;
    this.lavaPool = new THREE.Mesh(
      new THREE.CircleGeometry(this.topRadius * .74, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffae38' })
    );
    this.lavaPool.position.y = .85;
    this.lavaCore = new THREE.Mesh(
      new THREE.SphereGeometry(this.topRadius * .46, 16, 10, 0, TAU, 0, Math.PI * .5),
      new THREE.MeshBasicMaterial({ color: '#fff2b0', transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.lavaCore.position.y = .8;
    this.craterRim = new THREE.Mesh(
      new THREE.TorusGeometry(this.topRadius * .84, .48, 8, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ff9632', transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.craterRim.position.y = 1.25;
    this.craterGroup.add(this.crater, this.lavaPool, this.lavaCore, this.craterRim);

    // 3-layer eruption fountain: white-hot spire + swirling orange magma cone + wide outer flare.
    this.fountainCoreMat = new THREE.MeshBasicMaterial({ color: '#fff3ba', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.fountainMidMat = new THREE.MeshBasicMaterial({ color: '#ff7a1c', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.fountainMaterial = new THREE.MeshBasicMaterial({ color: '#ff3b08', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.fountain = new THREE.Group();
    this.fountain.position.y = .9;
    this.fountainCore = new THREE.Mesh(new THREE.ConeGeometry(2.1, 18, 12, 1, true), this.fountainCoreMat);
    this.fountainCore.position.y = 9;
    this.fountainMid = new THREE.Mesh(new THREE.ConeGeometry(3.8, 22, 12, 1, true), this.fountainMidMat);
    this.fountainMid.position.y = 11;
    this.fountainOuter = new THREE.Mesh(new THREE.ConeGeometry(6.2, 19, 14, 1, true), this.fountainMaterial);
    this.fountainOuter.position.y = 9.5;
    this.fountain.add(this.fountainCore, this.fountainMid, this.fountainOuter);
    this.craterGroup.add(this.fountain);

    this.light = new THREE.PointLight('#ff6e1f', 0, 145, 1.7);
    this.group.add(this.light);

    // Towering pyroclastic ash column + under-lit magma smoke + electric volcanic lightning bolts.
    this.ash = [];
    const ashGeometry = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 14; i++) {
      const material = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? '#1b1614' : i % 2 ? '#29211d' : '#3a2e28', transparent: true, opacity: 0, depthWrite: false });
      const mesh = new THREE.Mesh(ashGeometry, material);
      this.group.add(mesh);
      this.ash.push({ mesh, material, phase: i / 14, drift: (i % 2 ? 1 : -1) * (2.2 + i % 4), age: i * .28, life: 3.9 });
    }
    this.ashGlow = [];
    for (let i = 0; i < 6; i++) {
      const material = new THREE.MeshBasicMaterial({ color: i % 2 ? '#ff5816' : '#ff8c28', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(ashGeometry, material);
      this.group.add(mesh);
      this.ashGlow.push({ mesh, material, phase: i / 6, age: i * .35, life: 2.1 });
    }
    this.lightning = [];
    for (let i = 0; i < 3; i++) {
      const material = new THREE.MeshBasicMaterial({ color: i === 0 ? '#ffffff' : '#d8c2ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(buildLightningBoltGeometry(6, 17, 3.6), material);
      mesh.visible = false;
      this.group.add(mesh);
      this.lightning.push({ mesh, material, life: 0, maxLife: .12, cooldown: .4 + i * .7 });
    }

    // Arcing molten geyser droplets raining down from the crater.
    this.geyser = [];
    const geyserGeometry = new THREE.ConeGeometry(.26, 1.6, 5);
    for (let i = 0; i < 28; i++) {
      const material = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? '#fff0a4' : '#ff6f1a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(geyserGeometry, material);
      mesh.visible = false;
      this.group.add(mesh);
      this.geyser.push({ mesh, material, alive: false, age: 0, life: 0, velocity: new THREE.Vector3(), scale: 1 });
    }

    this.embers = [];
    const emberGeometry = new THREE.IcosahedronGeometry(.18, 0);
    for (let i = 0; i < 28; i++) {
      const material = new THREE.MeshBasicMaterial({ color: i % 3 ? '#ff7a1a' : '#ffe288', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(emberGeometry, material);
      mesh.visible = false;
      this.group.add(mesh);
      this.embers.push({ mesh, material, alive: false, age: 0, life: 0, velocity: new THREE.Vector3(), size: .16 });
    }

    // Dust, ballistic debris and shockwave rings that peel off the mountain as it climbs.
    this.dust = [];
    const dustGeometry = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < 18; i++) {
      const material = new THREE.MeshBasicMaterial({ color: '#6b5b4d', transparent: true, opacity: 0, depthWrite: false });
      const mesh = new THREE.Mesh(dustGeometry, material);
      mesh.visible = false;
      this.group.add(mesh);
      this.dust.push({ mesh, material, alive: false, age: 0, life: 0, velocity: new THREE.Vector3(), size: 1, grow: 2 });
    }
    this.debris = [];
    const debrisGeometry = new THREE.DodecahedronGeometry(.55, 0);
    const debrisMaterial = new THREE.MeshStandardMaterial({ color: '#2e1e17', roughness: 1, flatShading: true, emissive: '#3d0e02', emissiveIntensity: .35 });
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(debrisGeometry, debrisMaterial);
      mesh.visible = false;
      this.group.add(mesh);
      this.debris.push({ mesh, alive: false, age: 0, life: 0, velocity: new THREE.Vector3(), spin: new THREE.Vector3(), size: 1 });
    }
    this.waveGeometry = new THREE.RingGeometry(.88, 1, 48).rotateX(-Math.PI / 2);
    this.rings = [];

    // Meteoric lava bombs + comet tails + dual-ring telegraphs + impact splashes.
    this.ballGeometry = new THREE.IcosahedronGeometry(1.18, 1);
    this.glowGeometry = new THREE.IcosahedronGeometry(2.05, 1);
    this.coreGeometry = new THREE.IcosahedronGeometry(.62, 1);
    this.tailGeometry = new THREE.ConeGeometry(1.2, 5.4, 8, 1, true);
    this.tailGeometry.translate(0, -2.7, 0);
    this.ballMaterial = new THREE.MeshBasicMaterial({ color: '#ff8a1f' });
    this.glowMaterial = new THREE.MeshBasicMaterial({ color: '#ffe088', transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false });
    this.coreMaterial = new THREE.MeshBasicMaterial({ color: '#fff3bd', transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
    this.tailMaterial = new THREE.MeshBasicMaterial({ color: '#ff5210', transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.ringGeometry = new THREE.RingGeometry(1.6, 2.25, 28).rotateX(-Math.PI / 2);
    this.ringFillGeometry = new THREE.CircleGeometry(1.55, 24).rotateX(-Math.PI / 2);

    // Expanding fireball shells for the breakthrough and the eruption blast.
    this.bursts = [];
    const burstGeometry = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 3; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: i === 0 ? '#fff0b4' : '#ff6a18', transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      const mesh = new THREE.Mesh(burstGeometry, material);
      mesh.visible = false;
      this.group.add(mesh);
      this.bursts.push({ mesh, material, alive: false, age: 0, life: 0, from: 1, to: 10, peak: .9, squash: 1 });
    }
    this.balls = [];
    this.bombFX = new MagmaBombFX(scene, groundY);
    this.flashes = [];
    this.raise = 0;
    this.rumble = 0;
    this.stage = 'idle';
    this.erupting = false;
    this.pendingEruption = 0;
    this.eruptSeconds = 0;
    this.sinkFrom = 0;
    this.rumbleClock = this.riseClock = this.sinkClock = this.eruptClock = this.ballClock = this.boomClock = 0;
    this.time = 0;
  }

  channelWave(t) {
    return .14 * Math.sin(t * 7.5 + .6);
  }

  channelMask(angle, t) {
    const shifted = angle - this.channelWave(t);
    const wave = Math.cos(shifted * 7);
    return wave > 0 ? Math.pow(wave, 5) : 0;
  }

  // The same silhouette function is used to displace the rock, carve gullies, and seat the magma rivers on its surface.
  rockWobble(angle, t) {
    const channel = this.channelMask(angle, t);
    return 1
      + .17 * Math.sin(angle * 4.7 + 1.3) * (1 - t * .42)
      + .10 * Math.sin(angle * 9.1 - .7 + t * 2.6)
      + .05 * Math.sin(angle * 15.3 + 2.4 - t * 5.1)
      - .095 * channel * (.45 + .55 * (1 - t));
  }

  surfaceRadius(angle, t) {
    const base = this.baseRadius + (this.topRadius - this.baseRadius) * t;
    return base * this.rockWobble(angle, t);
  }

  craterWorld(target = new THREE.Vector3()) {
    return target.set(this.center.x, this.groundY + this.height * this.raise + 2.5, this.center.z);
  }

  reset() {
    for (const ball of this.balls) { this.scene.remove(ball.mesh); this.scene.remove(ball.ring); this.scene.remove(ball.innerRing); this.scene.remove(ball.fill);ball.ring.material.dispose();ball.innerRing.material.dispose();ball.fill.material.dispose(); }
    this.balls.length = 0;this.bombFX?.clear();
    for (const flash of this.flashes) {this.scene.remove(flash.ring);this.scene.remove(flash.inner);this.scene.remove(flash.flare);flash.ring.material.dispose();flash.inner.material.dispose();flash.flare.material.dispose();}
    this.flashes.length = 0;
    for (const ring of this.rings) { this.group.remove(ring.mesh); ring.material.dispose(); }
    this.rings.length = 0;
    for (const puff of this.dust) { puff.alive = false; puff.mesh.visible = false; puff.material.opacity = 0; }
    for (const chunk of this.debris) { chunk.alive = false; chunk.mesh.visible = false; }
    for (const ember of this.embers) { ember.alive = false; ember.mesh.visible = false; ember.material.opacity = 0; }
    for (const drop of this.geyser) { drop.alive = false; drop.mesh.visible = false; drop.material.opacity = 0; }
    for (const puff of this.ash) puff.material.opacity = 0;
    for (const glow of this.ashGlow) glow.material.opacity = 0;
    for (const burst of this.bursts) { burst.alive = false; burst.mesh.visible = false; burst.material.opacity = 0; }
    for (const bolt of this.lightning) { bolt.mesh.visible = false; bolt.material.opacity = 0; bolt.life = 0; }
    for (const crack of this.cracks) { crack.material.opacity = 0; crack.mesh.scale.set(.4, 1, 1); }
    for (const slab of this.slabs) { slab.pivot.rotation.z = 0; slab.pivot.position.y = 0; }
    this.veinMaterial.opacity = 0;
    this.veinCoreMaterial.opacity = 0;
    this.fountainMaterial.opacity = 0;
    this.fountainMidMat.opacity = 0;
    this.fountainCoreMat.opacity = 0;
    this.moat.material.opacity = 0;
    this.ruptureGlow.material.opacity = 0;
    this.surgeRing.material.opacity = 0;
    for (const fire of this.baseFires) { fire.material.opacity = 0; fire.mesh.visible = false; }
    this.scorch.material.opacity = .86;
    this.raise = 0;
    this.rumble = 0;
    this.stage = 'idle';
    this.erupting = false;
    this.pendingEruption = 0;
    this.eruptSeconds = 0;
    this.sinkFrom = 0;
    this.rumbleClock = this.riseClock = this.sinkClock = this.eruptClock = this.ballClock = this.boomClock = 0;
    this.group.visible = false;
    this.craterGroup.visible = false;
    this.light.intensity = 0;
  }

  rise(seconds = this.riseSeconds) {
    this.riseSeconds = Math.max(.05, seconds);
    this.raise = 0;
    this.rumble = 0;
    this.erupting = false;
    this.pendingEruption = 0;
    this.sinkFrom = 0;
    this.rumbleClock = this.riseClock = this.sinkClock = this.eruptClock = this.ballClock = 0;
    this.boomClock = .5;
    this.stage = this.rumbleSeconds > 0 ? 'rumble' : 'rising';
    this.group.visible = true;
    this.craterGroup.visible = true;
    this.onBoom?.(this.center.clone(), .7);
  }

  startEruption(seconds = 10) {
    this.pendingEruption = seconds;
    if (this.raise >= this.eruptAtRaise || this.stage === 'idle') this.beginEruption();
  }
  interrupt() {
    if (!this.erupting) return false;
    this.erupting = false;
    this.pendingEruption = 0;
    this.stage = 'sinking';
    this.sinkClock = 0;
    this.sinkFrom = this.raise;
    this.spawnRing(this.baseRadius * .6, this.baseRadius * 1.5, 1.6, '#ff8a3c', .5);
    this.spawnDust(7);
    this.onBoom?.(this.center.clone(), .9);
    this.onEruptionEnd({ interrupted: true });
    return true;
  }

  beginEruption() {
    if (this.erupting) return;
    this.eruptSeconds = this.pendingEruption || this.eruptSeconds || 10;
    this.pendingEruption = 0;
    this.erupting = true;
    this.eruptClock = 0;
    this.ballClock = .35;
    this.spawnRing(this.baseRadius * .45, this.baseRadius * 1.75, 1.5, '#ffb448', .7);
    this.spawnRing(this.baseRadius * .2, this.baseRadius * .9, .9, '#fff2c0', .8);
    this.spawnBurst(this.height * this.raise + 3, 2, 16, .75, .95, 1.5);
    this.spawnBurst(this.height * this.raise + 1, 1, 9, .5, .8, .7);
    this.spawnGeyser(14);
    this.onBoom?.(this.craterWorld(new THREE.Vector3()), 1);
  }

  randomTarget() {
    const b = this.bounds, inset = 8;
    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const player = this.getPlayerPosition?.();
    // Most impacts land around the player so there is something to dodge; the rest scatter across the map.
    if (player && Math.random() < .6) {
      return new THREE.Vector3(
        clamp(player.x + (Math.random() - .5) * 70, b.minX + inset, b.maxX - inset),
        this.groundY,
        clamp(player.z + (Math.random() - .5) * 70, b.minZ + inset, b.maxZ - inset)
      );
    }
    return new THREE.Vector3(
      b.minX + inset + Math.random() * Math.max(1, b.maxX - b.minX - inset * 2),
      this.groundY,
      b.minZ + inset + Math.random() * Math.max(1, b.maxZ - b.minZ - inset * 2)
    );
  }

  spawnBall() {
    const start = this.craterWorld();
    const target = this.randomTarget();
    const time = 1.5 + Math.random() * .7, gravity = 26;
    const velocity = new THREE.Vector3(
      (target.x - start.x) / time,
      (target.y - start.y + .5 * gravity * time * time) / time,
      (target.z - start.z) / time
    );
    const mesh = new THREE.Mesh(magmaBallReady?.geometry||this.ballGeometry,magmaBallReady?.material||this.ballMaterial);
    mesh.position.copy(start);
    const glow = new THREE.Mesh(this.glowGeometry, this.glowMaterial);
    const core = new THREE.Mesh(this.coreGeometry,this.coreMaterial);
    const tail = new THREE.Mesh(this.tailGeometry, this.tailMaterial);
    mesh.add(glow,core,tail);
    this.scene.add(mesh);
    const ring = new THREE.Mesh(this.ringGeometry, new THREE.MeshBasicMaterial({ color: '#ff5a1f', transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.set(target.x, this.groundY + .08, target.z);
    const fill = new THREE.Mesh(this.ringFillGeometry, new THREE.MeshBasicMaterial({ color: '#ff8e2b', transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    fill.position.set(target.x, this.groundY + .07, target.z);
    fill.scale.setScalar(.15);
    const innerRing=new THREE.Mesh(this.ringGeometry,new THREE.MeshBasicMaterial({color:'#fff0a6',transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    innerRing.position.set(target.x,this.groundY+.09,target.z);innerRing.scale.setScalar(.48);
    this.scene.add(ring,innerRing,fill);
    this.bombFX.launch(start);
    this.balls.push({ mesh, glow, core, tail, ring, innerRing, fill, start, target, velocity, time, age: 0, gravity });
  }

  impact(ball) {
    this.scene.remove(ball.mesh);
    this.scene.remove(ball.fill);ball.fill.material.dispose();
    this.scene.remove(ball.innerRing);
    ball.ring.material.opacity = .95;
    ball.ring.scale.setScalar(1.1);
    ball.innerRing.material.opacity=1;ball.innerRing.scale.setScalar(.35);
    const flare=new THREE.Mesh(this.coreGeometry,this.coreMaterial.clone());flare.position.copy(ball.target).add(new THREE.Vector3(0,.45,0));flare.scale.set(.35,.22,.35);this.scene.add(flare);
    sfx.play('pyroMeteor',{at:ball.target,volume:.65});this.flashes.push({ ring: ball.ring, inner:ball.innerRing, flare, age: 0 });
    // Spray sparks upward in volcano local coordinates where the meteor strikes.
    const lx = ball.target.x - this.center.x, lz = ball.target.z - this.center.z;
    for (let s = 0; s < 10; s++) {
      const ember = this.embers.find(item => !item.alive);
      if (!ember) break;
      ember.alive = true;
      ember.age = 0;
      ember.life = .8 + Math.random() * .7;
      ember.size = .2 + Math.random() * .34;
      ember.mesh.visible = true;
      ember.mesh.position.set(lx, .4, lz);
      ember.mesh.scale.setScalar(ember.size);
      const a = Math.random() * TAU, sp = 4 + Math.random() * 9;
      ember.velocity.set(Math.cos(a) * sp, 8 + Math.random() * 10, Math.sin(a) * sp);
      ember.material.opacity = 1;
    }
    this.bombFX.splash(ball.target);
    this.onImpact(ball.target.clone(), ball);
  }

  spawnRing(from = .4, to = 3, life = 1.2, color = '#ff8a3c', opacity = .5) {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(this.waveGeometry, material);
    mesh.position.y = .12;
    mesh.scale.setScalar(from);
    this.group.add(mesh);
    this.rings.push({ mesh, material, age: 0, life, from, to, opacity });
  }

  spawnBurst(y, from, to, life, peak, squash = 1) {
    const burst = this.bursts.find(item => !item.alive);
    if (!burst) return;
    burst.alive = true;
    burst.age = 0;
    burst.life = life;
    burst.from = from;
    burst.to = to;
    burst.peak = peak;
    burst.squash = squash;
    burst.mesh.visible = true;
    burst.mesh.position.set(0, y, 0);
    burst.mesh.scale.setScalar(from);
    burst.material.opacity = peak;
  }

  spawnDust(count = 1) {
    for (let n = 0; n < count; n++) {
      const puff = this.dust.find(item => !item.alive);
      if (!puff) return;
      const angle = Math.random() * TAU;
      const radius = this.baseRadius * (.72 + Math.random() * .5);
      puff.alive = true;
      puff.age = 0;
      puff.life = 1.5 + Math.random() * 1.5;
      puff.size = 1.3 + Math.random() * 2.4;
      puff.grow = 1.7 + Math.random() * 1.7;
      puff.mesh.visible = true;
      puff.mesh.position.set(Math.cos(angle) * radius, .4 + Math.random() * 1.4, Math.sin(angle) * radius);
      puff.mesh.scale.setScalar(puff.size);
      puff.mesh.rotation.set(Math.random() * TAU, Math.random() * TAU, 0);
      puff.velocity.set(Math.cos(angle) * (1.8 + Math.random() * 4.5), 1.4 + Math.random() * 3.2, Math.sin(angle) * (1.8 + Math.random() * 4.5));
      puff.material.opacity = .36;
    }
  }

  spawnDebris(count = 1) {
    for (let n = 0; n < count; n++) {
      const chunk = this.debris.find(item => !item.alive);
      if (!chunk) return;
      const angle = Math.random() * TAU;
      const radius = this.baseRadius * (.45 + Math.random() * .48);
      chunk.alive = true;
      chunk.age = 0;
      chunk.life = 1.8 + Math.random() * 1.4;
      chunk.size = .55 + Math.random() * 1.5;
      chunk.mesh.visible = true;
      chunk.mesh.position.set(Math.cos(angle) * radius, .5, Math.sin(angle) * radius);
      chunk.mesh.scale.setScalar(chunk.size);
      chunk.mesh.rotation.set(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU);
      const out = 6 + Math.random() * 11;
      chunk.velocity.set(Math.cos(angle) * out, 14 + Math.random() * 15, Math.sin(angle) * out);
      chunk.spin.set((Math.random() - .5) * 9, (Math.random() - .5) * 9, (Math.random() - .5) * 9);
    }
  }

  spawnEmbers(count = 1, fromCrater = false) {
    for (let n = 0; n < count; n++) {
      const ember = this.embers.find(item => !item.alive);
      if (!ember) return;
      const angle = Math.random() * TAU;
      const radius = fromCrater ? Math.random() * this.topRadius * .8 : this.baseRadius * Math.random() * 1.1;
      ember.alive = true;
      ember.age = 0;
      ember.life = 1.4 + Math.random() * 1.6;
      ember.size = .14 + Math.random() * .22;
      ember.mesh.visible = true;
      const y = fromCrater ? this.height * this.raise + 2 : .4 + Math.random() * 2;
      ember.mesh.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      ember.mesh.scale.setScalar(ember.size);
      ember.velocity.set((Math.random() - .5) * 6, 6 + Math.random() * 11, (Math.random() - .5) * 6);
      ember.material.opacity = .98;
    }
  }

  spawnGeyser(count = 1) {
    const top = this.height * this.raise + 1.2;
    for (let n = 0; n < count; n++) {
      const drop = this.geyser.find(item => !item.alive);
      if (!drop) return;
      const angle = Math.random() * TAU;
      const r = Math.random() * this.topRadius * .65;
      const spread = 4 + Math.random() * 10;
      drop.alive = true;
      drop.age = 0;
      drop.life = 1.5 + Math.random() * .9;
      drop.scale = .7 + Math.random() * .85;
      drop.mesh.visible = true;
      drop.mesh.position.set(Math.cos(angle) * r, top, Math.sin(angle) * r);
      drop.velocity.set(Math.cos(angle) * spread, 19 + Math.random() * 16, Math.sin(angle) * spread);
      drop.material.opacity = .95;
    }
  }

  update(dt, time) {
    this.time = time;
    if (this.stage === 'rumble') {
      this.rumbleClock += dt;
      const k = clamp01(this.rumbleClock / this.rumbleSeconds);
      this.rumble = .2 + .8 * smoothstep(k);
      if (this.rumbleClock >= this.rumbleSeconds) {
        this.stage = 'rising';
        this.riseClock = 0;
        this.rumble = 1;
        this.spawnRing(this.baseRadius * .35, this.baseRadius * 1.45, 1.6, '#ffc86a', .7);
        this.spawnBurst(2.5, 2, 13, .8, .85, .55);
        this.spawnDust(7);
        this.spawnDebris(7);
        this.onBoom?.(this.center.clone(), 1);
      }
    } else if (this.stage === 'rising') {
      this.riseClock += dt;
      const k = clamp01(this.riseClock / this.riseSeconds);
      this.raise = smootherstep(k);
      this.rumble = 1 - .35 * k;
      if (k >= 1) {
        this.raise = 1;
        this.stage = 'risen';
        this.rumble = .45;
        this.spawnRing(this.baseRadius * .5, this.baseRadius * 1.65, 1.8, '#ff9a3c', .6);
        this.spawnBurst(this.height + 4, 3, 20, .9, .7, .8);
        this.spawnDust(8);
        this.onBoom?.(this.center.clone(), .9);
      }
    } else if (this.stage === 'sinking') {
      this.sinkClock += dt;
      const k = clamp01(this.sinkClock / this.sinkSeconds);
      this.raise = this.sinkFrom * (1 - smootherstep(k));
      this.rumble = .5 * (1 - k);
      if (k >= 1) {
        this.raise = 0;
        this.stage = 'idle';
        this.rumble = 0;
        this.group.visible = false;
        this.craterGroup.visible = false;
      }
    }
    if (this.pendingEruption > 0 && (this.raise >= this.eruptAtRaise || this.stage === 'risen')) this.beginEruption();

    const top = this.height * this.raise;
    this.rock.position.y = this.height / 2 - (1 - this.raise) * this.height;
    this.craterGroup.position.y = top;
    this.craterGroup.visible = this.stage !== 'idle';
    this.craterGroup.scale.setScalar(.25 + .75 * Math.min(1, this.raise * 1.6 + this.rumble * .7));
    this.groundGroup.visible = this.stage !== 'idle';

    // Tectonic slabs shudder during rumble and heave outward as the mountain pushes through the street.
    const heave = clamp01(this.raise * 2.1 + (this.stage === 'rumble' ? this.rumble * .22 : 0));
    for (const slab of this.slabs) {
      const jitter = this.rumble * .05 * Math.sin(time * 28 + slab.phase);
      slab.pivot.rotation.z = heave * slab.maxTilt + jitter;
      slab.pivot.position.y = slab.baseY + heave * .75 + Math.max(0, jitter * 2);
    }

    this.lavaPool.material.color.setHSL(.07 + .018 * Math.sin(time * 4), 1, .58 + .09 * Math.sin(time * 6));
    this.lavaCore.scale.set(1 + .12 * Math.sin(time * 9), .7 + .4 * Math.sin(time * 13), 1 + .12 * Math.cos(time * 9));
    this.moat.material.opacity = this.raise * .42 * (.75 + .25 * Math.sin(time * 3.4));
    this.ruptureGlow.material.opacity = Math.max(this.rumble * .55, this.raise * .25) * (.8 + .2 * Math.sin(time * 8));
    this.ruptureGlow.scale.setScalar(.55 + .45 * Math.max(this.rumble, this.raise));
    this.surgeRing.material.opacity = (this.raise * .16 + (this.erupting ? .22 : 0)) * (.75 + .25 * Math.sin(time * 7));
    this.surgeRing.rotation.y = -time * .5;

    const fireHeat = clamp01(this.raise * 1.4 + (this.erupting ? .6 : 0) - .15);
    for (const fire of this.baseFires) {
      const flicker = .7 + .3 * Math.sin(time * 11 + fire.phase) + .12 * Math.sin(time * 27 + fire.phase * 2);
      const h = fire.height * fireHeat * (.55 + .45 * flicker);
      fire.mesh.visible = fireHeat > .02;
      fire.mesh.scale.set(fire.width * flicker, h, fire.width * flicker);
      fire.mesh.position.y = h * .42;
      fire.material.opacity = fireHeat * (.22 + .3 * flicker) * (this.erupting ? 1 : .55);
    }
    this.craterRim.material.opacity = .6 + .35 * Math.sin(time * 5.5);

    const veinPulse = .38 + .2 * Math.sin(time * 4.8) + (this.erupting ? .2 : 0);
    this.veinMaterial.opacity = Math.min(1, this.raise * 1.2) * veinPulse;
    this.veinCoreMaterial.opacity = Math.min(1, this.raise * 1.1) * (veinPulse * .85 + (this.erupting ? .18 : 0));

    const crackGlow = Math.max(this.rumble * .95, this.raise * .65);
    const crackGrow = .45 + .65 * smoothstep(Math.min(1, this.rumble * .9 + this.raise));
    for (const crack of this.cracks) {
      crack.material.opacity = crackGlow * (.38 + .28 * Math.sin(time * 6 + crack.phase));
      crack.mesh.scale.set(crackGrow, 1, .9 + .35 * crackGlow);
    }

    const heat = smoothstep(clamp01((this.raise - .38) / .62));
    const eruptBoost = this.erupting ? 1 : .35;
    this.fountainCoreMat.opacity = heat * eruptBoost * (.65 + .3 * Math.abs(Math.sin(time * 11)));
    this.fountainMidMat.opacity = heat * eruptBoost * (.52 + .28 * Math.abs(Math.sin(time * 8.5 + 1)));
    this.fountainMaterial.opacity = heat * eruptBoost * (.4 + .22 * Math.abs(Math.sin(time * 7 + 2)));
    this.fountainCore.scale.set(.9 + .15 * Math.sin(time * 15), .8 + .42 * Math.sin(time * 14), .9 + .15 * Math.cos(time * 15));
    this.fountainMid.scale.set(1 + .1 * Math.cos(time * 9), .75 + .38 * Math.sin(time * 11 + .8), 1 + .1 * Math.sin(time * 9));
    this.fountainOuter.scale.set(1 + .12 * Math.sin(time * 6), .75 + .3 * Math.sin(time * 8 + 1.6), 1 + .12 * Math.cos(time * 6));
    this.fountainCore.rotation.y = time * 1.4;
    this.fountainMid.rotation.y = -time * .95;
    this.fountainOuter.rotation.y = time * .55;

    this.light.position.y = top + 7;
    this.light.intensity = this.rumble * 1.5 + this.raise * 1.8 + (this.erupting ? 4.4 + Math.abs(Math.sin(time * 16)) * 2.4 : 0);

    // Towering pyroclastic ash anvil + underlit fire glow inside the lower plume.
    for (const puff of this.ash) {
      puff.age += dt;
      if (puff.age > puff.life) puff.age -= puff.life;
      const k = puff.age / puff.life;
      const spread = k > .65 ? 1 + (k - .65) * 4.5 : 1;
      puff.mesh.position.set(
        puff.drift * k * 2.1 * spread,
        top + 2 + k * 34,
        Math.sin(puff.phase * TAU + k * 5.5) * (2.5 + k * 5.5) * spread
      );
      puff.mesh.scale.setScalar(1.6 + k * 6.4 * spread);
      puff.material.opacity = .24 * Math.sin(Math.PI * k) * Math.min(1, this.raise * 2 + this.rumble * .25);
    }
    for (const glow of this.ashGlow) {
      glow.age += dt;
      if (glow.age > glow.life) glow.age -= glow.life;
      const k = glow.age / glow.life;
      glow.mesh.position.set(
        Math.cos(glow.phase * TAU + time * .7) * (1.8 + k * 3.5),
        top + 3 + k * 14,
        Math.sin(glow.phase * TAU + time * .7) * (1.8 + k * 3.5)
      );
      glow.mesh.scale.setScalar(2.4 + k * 4.2);
      glow.material.opacity = (.14 + (this.erupting ? .22 : 0)) * Math.sin(Math.PI * k) * heat;
    }

    // Volcanic lightning flickers inside the upper ash plume.
    for (const bolt of this.lightning) {
      if (bolt.life > 0) {
        bolt.life -= dt;
        bolt.material.opacity = bolt.life > 0 ? .85 * (bolt.life / bolt.maxLife) : 0;
        if (bolt.life <= 0) bolt.mesh.visible = false;
      } else if ((this.erupting || (this.stage === 'rising' && this.raise > .65)) && (bolt.cooldown -= dt) <= 0) {
        bolt.cooldown = this.erupting ? .45 + Math.random() * 1.1 : 1.5 + Math.random() * 1.8;
        bolt.maxLife = .09 + Math.random() * .08;
        bolt.life = bolt.maxLife;
        const a = Math.random() * TAU, r = 2 + Math.random() * 6;
        bolt.mesh.position.set(Math.cos(a) * r, top + 11 + Math.random() * 8, Math.sin(a) * r);
        bolt.mesh.rotation.set((Math.random() - .5) * .45, Math.random() * TAU, (Math.random() - .5) * .45);
        bolt.mesh.visible = true;
        bolt.material.opacity = .95;
      }
    }

    // Fireball shells: a fast white-hot core that blooms into an orange dome.
    for (const burst of this.bursts) {
      if (!burst.alive) continue;
      burst.age += dt;
      const k = clamp01(burst.age / burst.life);
      const size = burst.from + (burst.to - burst.from) * (1 - (1 - k) * (1 - k));
      burst.mesh.scale.set(size, size * burst.squash, size);
      burst.mesh.rotation.y += dt * .9;
      burst.material.opacity = burst.peak * Math.pow(1 - k, 1.6);
      if (k >= 1) { burst.alive = false; burst.mesh.visible = false; burst.material.opacity = 0; }
    }

    if (this.stage === 'rumble') {
      if (Math.random() < dt * 9) this.spawnDust(1);
      if (Math.random() < dt * 7) this.spawnDebris(1);
      if (Math.random() < dt * 22) this.spawnEmbers(1, false);
    } else if (this.stage === 'rising') {
      if (Math.random() < dt * 11) this.spawnDust(1);
      if (Math.random() < dt * 5) this.spawnDebris(1);
      if (Math.random() < dt * 18) this.spawnEmbers(1, this.raise > .65);
      if (this.raise > .55 && Math.random() < dt * 10) this.spawnGeyser(1);
    } else if (this.erupting) {
      if (Math.random() < dt * 28) this.spawnEmbers(2, true);
      if (Math.random() < dt * 18) this.spawnGeyser(1);
      if (Math.random() < dt * 4) this.spawnDust(1);
    } else if (this.stage === 'sinking') {
      if (Math.random() < dt * 5) this.spawnDust(1);
    }

    if (this.stage === 'rumble' || this.stage === 'rising') {
      this.boomClock -= dt;
      if (this.boomClock <= 0) {
        this.boomClock = this.stage === 'rumble' ? .95 + Math.random() * .55 : 1.3 + Math.random() * .8;
        this.spawnRing(this.baseRadius * .4, this.baseRadius * (1.2 + Math.random() * .55), 1.4 + Math.random() * .6, '#ff7a2a', .38);
        this.spawnDust(2);
        this.onBoom?.(this.center.clone(), this.stage === 'rumble' ? .55 : .75);
      }
    }

    for (const drop of this.geyser) {
      if (!drop.alive) continue;
      drop.age += dt;
      drop.velocity.y -= 28 * dt;
      drop.mesh.position.addScaledVector(drop.velocity, dt);
      _dir.copy(drop.velocity);
      if (_dir.lengthSq() > .01) {
        _dir.normalize();
        drop.mesh.quaternion.setFromUnitVectors(UP, _dir);
      }
      const k = clamp01(drop.age / drop.life);
      drop.mesh.scale.set(drop.scale, drop.scale * (1 + Math.min(1.5, drop.velocity.length() * .04)), drop.scale);
      drop.material.opacity = .95 * (1 - k * k);
      if (k >= 1 || drop.mesh.position.y < .2) { drop.alive = false; drop.mesh.visible = false; drop.material.opacity = 0; }
    }

    for (const puff of this.dust) {
      if (!puff.alive) continue;
      puff.age += dt;
      const k = puff.age / puff.life;
      puff.mesh.position.addScaledVector(puff.velocity, dt);
      puff.velocity.multiplyScalar(1 - Math.min(.9, dt * .8));
      puff.velocity.y += dt * .6;
      puff.mesh.scale.setScalar(puff.size * (1 + k * puff.grow));
      puff.mesh.rotation.y += dt * .3;
      puff.material.opacity = .38 * Math.sin(Math.PI * Math.min(1, k));
      if (k >= 1) { puff.alive = false; puff.mesh.visible = false; puff.material.opacity = 0; }
    }

    for (const chunk of this.debris) {
      if (!chunk.alive) continue;
      chunk.age += dt;
      chunk.velocity.y -= 34 * dt;
      chunk.mesh.position.addScaledVector(chunk.velocity, dt);
      chunk.mesh.rotation.x += chunk.spin.x * dt;
      chunk.mesh.rotation.y += chunk.spin.y * dt;
      chunk.mesh.rotation.z += chunk.spin.z * dt;
      if (chunk.age >= chunk.life || chunk.mesh.position.y < -.5) { chunk.alive = false; chunk.mesh.visible = false; }
    }

    for (const ember of this.embers) {
      if (!ember.alive) continue;
      ember.age += dt;
      const k = ember.age / ember.life;
      ember.mesh.position.addScaledVector(ember.velocity, dt);
      ember.velocity.x *= 1 - Math.min(.6, dt * .5);
      ember.velocity.z *= 1 - Math.min(.6, dt * .5);
      ember.velocity.y += dt * 1.5;
      ember.mesh.scale.setScalar(ember.size * (1 - k * .5));
      ember.material.opacity = .95 * (1 - k);
      if (k >= 1) { ember.alive = false; ember.mesh.visible = false; ember.material.opacity = 0; }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {      const ring = this.rings[i];
      ring.age += dt;
      const k = clamp01(ring.age / ring.life);
      ring.mesh.scale.setScalar(ring.from + (ring.to - ring.from) * smoothstep(k));
      ring.material.opacity = ring.opacity * (1 - k);
      if (k >= 1) { this.group.remove(ring.mesh); ring.material.dispose(); this.rings.splice(i, 1); }
    }

    if (this.erupting) {
      this.eruptClock += dt;
      this.ballClock -= dt;
      if (this.ballClock <= 0 && this.balls.length < this.maxBalls) { this.spawnBall(); this.ballClock = this.ballInterval; }
      if (this.eruptClock >= this.eruptSeconds) {
        this.erupting = false;
        this.stage = 'sinking';
        this.sinkClock = 0;
        this.sinkFrom = this.raise;
        this.spawnRing(this.baseRadius * .6, this.baseRadius * 1.5, 1.6, '#ff8a3c', .5);
        this.spawnDust(7);
        this.onBoom?.(this.center.clone(), .9);
        this.onEruptionEnd();
      }
    }

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      ball.age += dt;
      ball.velocity.y -= ball.gravity * dt;
      ball.mesh.position.addScaledVector(ball.velocity, dt);
      _dir.copy(ball.velocity);
      if (_dir.lengthSq() > .01) {
        _dir.normalize();
        ball.tail.quaternion.setFromUnitVectors(UP, _dir);
      }
      this.bombFX.trail(ball.mesh.position, ball.velocity, dt);
      const k = Math.min(1, ball.age / ball.time);
      const pulse=.5+.5*Math.sin(ball.age*18);
      ball.glow.scale.setScalar(.88+.18*pulse);
      ball.core.scale.setScalar(.82+.22*pulse);
      ball.ring.material.opacity = .38 + .48 * k;
      ball.ring.scale.setScalar(1.35 - .5 * k + .08 * Math.sin(ball.age * 20));
      ball.innerRing.material.opacity=.52+.38*pulse;
      ball.innerRing.scale.setScalar(.36+.12*pulse);
      ball.fill.scale.setScalar(.15 + .85 * k);
      ball.fill.material.opacity = .09 + .31 * k;
      if (ball.age >= ball.time || ball.mesh.position.y <= this.groundY + .6) {
        this.impact(ball);
        this.balls.splice(i, 1);
      }
    }
    this.bombFX.update(dt);
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const flash = this.flashes[i];
      flash.age += dt;
      const k = flash.age / .55;
      flash.ring.material.opacity = Math.max(0, .95 * (1 - k));
      flash.ring.scale.setScalar(1.1 + k * 3.6);
      flash.inner.material.opacity=Math.max(0,(1-k)*.9);flash.inner.scale.setScalar(.35+k*1.9);
      flash.flare.material.opacity=Math.max(0,.9*(1-k));flash.flare.scale.set(.35+k*1.6,.22+k*.75,.35+k*1.6);
      if (k >= 1) { this.scene.remove(flash.ring);this.scene.remove(flash.inner);this.scene.remove(flash.flare);flash.ring.material.dispose();flash.inner.material.dispose();flash.flare.material.dispose();this.flashes.splice(i, 1); }
    }

    if (this.onRumble) {
      let shake = 0;
      if (this.stage === 'rumble') shake = .25 + .5 * clamp01(this.rumbleClock / Math.max(.001, this.rumbleSeconds));
      else if (this.stage === 'rising') shake = .75 - .35 * clamp01(this.riseClock / this.riseSeconds);
      else if (this.erupting) shake = .24 + .18 * Math.abs(Math.sin(time * 11));
      else if (this.stage === 'sinking') shake = .35 * (1 - clamp01(this.sinkClock / this.sinkSeconds));
      if (shake > .02) this.onRumble(shake, this);
    }
  }
}

// A small molten creature left where a lava ball lands. It stalks the player and lobs fireballs at them.
// A lava spawn is as tough as a Mireguard (MIREGUARD.health = 275).
// Magma spawn: as tough as a Bruiser (1000 hp) and half again as big.
const LAVA_SPAWN_HEALTH = 1000;
const LAVA_SPAWN_SCALE = 1.5;
const MAGMA_BALL = Object.freeze({ radius: .68, speed: 11, life: 4, hitRadius: 2.4, damage: 9, hitInterval: .5 });
const FALLBACK_MAGMA_GEOMETRY=new THREE.IcosahedronGeometry(1,1);
const FALLBACK_MAGMA_MATERIAL=new THREE.MeshBasicMaterial({color:'#4a1a0a'});
const FALLBACK_MAGMA_GLOW_GEOMETRY=new THREE.IcosahedronGeometry(.86,1);
const FALLBACK_MAGMA_GLOW_MATERIAL=new THREE.MeshBasicMaterial({color:'#ff7a1f',wireframe:true});
const MAGMA_HALO_GEOMETRY=new THREE.IcosahedronGeometry(1.35,1);
export class LavaSpawn {
  constructor(scene, damage, { id, position, getTargets, hurtHeroes, groundHeight, onEvent = () => {} }) {
    Object.assign(this, { scene, damage, id, getTargets, hurtHeroes, groundHeight, onEvent });
    this.groundY=position.y??0;
    this.type = 'lava-spawn';
    this.evac = true; // keeps refreshUnitShapes out of its collision shapes
    this.dead = false;
    this.flash = 0;
    this.hitReaction = 0;
    this.walkPhase = 0;
    this.walkBlend = 0;
    this.attackStrength = 0;
    this.windup = 0;
    this.throwSide = 'R';
    this.nextThrowSide = 'R';
    this.fireballs = [];
    this.trailFX = new MagmaBombFX(scene, position.y ?? 0, 90); // small fire and smoke trails behind rolling magma balls
    this.root = new THREE.Group();
    this.root.position.set(position.x, position.y ?? 0, position.z);
    this.root.scale.setScalar(LAVA_SPAWN_SCALE);
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(.78, 1), new THREE.MeshBasicMaterial({ color: '#ff6a1e' }));
    body.position.y = 1;
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(.44, 1), new THREE.MeshBasicMaterial({ color: '#ffe694', transparent: true, opacity: .9, blending: THREE.AdditiveBlending }));
    core.position.y = 1;
    this.shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 1), new THREE.MeshBasicMaterial({ color: '#ffb84d', wireframe: true, transparent: true, opacity: .65 }));
    this.shell.position.y = 1;
    this.root.add(body, core, this.shell);
    this.hitY = LAVA_SPAWN_SCALE; this.placeholder = [body, core, this.shell]; // swapped out by useModel()
    // Lava spawns deliberately show no health bar.
    scene.add(this.root);
    this.combatUnit = damage.add(id, 'robot', this, LAVA_SPAWN_HEALTH);
    this.shapes = [{ center: { x: position.x, y: (position.y ?? 0) + LAVA_SPAWN_SCALE, z: position.z }, half: { x: .8 * LAVA_SPAWN_SCALE, y: LAVA_SPAWN_SCALE, z: .8 * LAVA_SPAWN_SCALE }, rotation: IDENTITY_ROTATION }];
    // Lava spawns opt out of the shared shape refresh; keep their live collider on the combat unit.
    this.combatUnit.shapes = this.shapes;
    this.throwClock = 1.6 + Math.random();
    this.age = 0;
    if (lavaMonsterReady) this.useModel(lavaMonsterReady);
    else loadLavaMonster().then(model => { if (model && !this.dead) this.useModel(model); });
  }

  // Swaps the placeholder orb for the lava monster model (feet on the ground, facing +z like the orb's heading).
  useModel(model) {
    if (this.model) return;
    const rig=makeLavaRig(this.root,model);
    this.restHipY=rig.bones.hips.position.y;
    const thigh=rig.bones.lowerLegL.position,shin=rig.bones.footL.position;
    this.leg={a:Math.hypot(thigh.y,thigh.z),b:Math.hypot(shin.y,shin.z),
      hip:Math.atan2(thigh.z,-thigh.y),knee:Math.atan2(shin.z,-shin.y),
      drop:-thigh.y-shin.y,reach:thigh.z+shin.z};
    this.model=rig.mesh;this.rig=rig.bones;this.handAttachments=rig.attachments;
    for (const part of this.placeholder) { this.root.remove(part); part.geometry.dispose(); part.material.dispose(); }
    this.placeholder.length = 0;
    this.shell=null;
    this.hitY = LAVA_MONSTER.height / 2 * LAVA_SPAWN_SCALE;
    this.shapes[0].half = { x: model.dimensions.x/2 * LAVA_SPAWN_SCALE, y: this.hitY, z: model.dimensions.z/2 * LAVA_SPAWN_SCALE };
  }

  recordHit() { if (this.stunRemaining > 0) { this.flash = Math.max(this.flash, .05); return; } this.flash = .12; this.hitReaction = 1; }
  // A stun (Volt's shock, punch, bombs) holds the monster in one steady slumped pose: no walking, throwing or hit flinch re-triggering while a beam keeps hitting it.
  stun(seconds) { if (this.dead || !(seconds > 0)) return; this.stunRemaining = Math.max(this.stunRemaining || 0, seconds); this.windup = 0; this.attackStrength = 0; }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    this.combatUnit.alive = false;
    this.root.visible = false;
    for (const fireball of this.fireballs) this.scene.remove(fireball.mesh);
    this.fireballs.length = 0;
    this.trailFX?.clear();for(const m of [this.trailFX?.sparkPoints,this.trailFX?.smokePoints])if(m){this.scene.remove(m);m.geometry.dispose();}
    this.scene.remove(this.root);
  }

  // A rolling magma ball (twice the old fireball's size): it leaves the monster along the ground toward the player and rolls
  // at street level, tumbling as it goes, scorching any hero it passes through until it burns out.
  throwFireball(player) {
    const radius = MAGMA_BALL.radius, from = new THREE.Vector3();
    const dir = new THREE.Vector3(player.x - this.root.position.x, 0, player.z - this.root.position.z);
    if (dir.lengthSq() < 1e-6) dir.set(Math.sin(this.root.rotation.y), 0, Math.cos(this.root.rotation.y));
    dir.normalize();
    this.throwSide=this.nextThrowSide;this.nextThrowSide=this.nextThrowSide==='R'?'L':'R';this.attackStrength=1;this.windup=0;
    this.animateRig();this.root.updateWorldMatrix(true,true);
    const hand=this.handAttachments?.[this.throwSide];
    if(hand)from.copy(hand.getWorldPosition(new THREE.Vector3())).addScaledVector(dir,.35);
    else from.copy(this.root.position).addScaledVector(dir,1.4*LAVA_SPAWN_SCALE).setY(this.root.position.y+radius*LAVA_SPAWN_SCALE);
    const textured=!!magmaBallReady;
    const mesh=new THREE.Mesh(textured?magmaBallReady.geometry:FALLBACK_MAGMA_GEOMETRY,textured?magmaBallReady.material:FALLBACK_MAGMA_MATERIAL);
    mesh.scale.setScalar(radius);
    const halo=new THREE.Mesh(MAGMA_HALO_GEOMETRY,new THREE.MeshBasicMaterial({color:'#ffb347',transparent:true,opacity:textured ? .18 : .4,blending:THREE.AdditiveBlending,depthWrite:false}));
    mesh.add(halo);
    if(!textured)mesh.add(new THREE.Mesh(FALLBACK_MAGMA_GLOW_GEOMETRY,FALLBACK_MAGMA_GLOW_MATERIAL));
    mesh.position.copy(from);
    this.scene.add(mesh);
    const axis = new THREE.Vector3(dir.z, 0, -dir.x); // perpendicular to travel: the ball tumbles forward
    sfx.play('magmaRoll',{at:from});this.fireballs.push({ mesh, velocity: dir.multiplyScalar(MAGMA_BALL.speed), life: MAGMA_BALL.life, axis, hitClock: 0, groundY: this.groundY });
  }

  // Solve the two leg links in the sagittal plane. The planted ankle
  // travels backwards at chase speed, then clears the street on the return.
  plantFoot(side,phase,bob) {
    const {a,b,hip,knee,drop,reach}=this.leg;
    const swing=phase>=.5,t=swing?phase*2-1:phase*2;
    const step=.31*this.walkBlend;
    const forward=reach+step*(swing?2*smoothstep(t)-1:1-2*t);
    const down=drop+bob-(swing ? .17*Math.sin(Math.PI*t)**2*this.walkBlend : 0);
    const bend=Math.acos(THREE.MathUtils.clamp((forward*forward+down*down-a*a-b*b)/(2*a*b),-1,1));
    const thigh=Math.atan2(forward,down)+Math.atan2(b*Math.sin(bend),a+b*Math.cos(bend));
    const upper=this.rig['upperLeg'+side],lower=this.rig['lowerLeg'+side];
    upper.rotation.x=hip-thigh;
    lower.rotation.x=bend+knee-hip;
    this.rig['foot'+side].rotation.x=-upper.rotation.x-lower.rotation.x;
  }

  animateRig() {
    if(!this.rig)return;
    const r=this.rig,phase=this.walkPhase/(2*Math.PI),gait=Math.cos(this.walkPhase)*this.walkBlend;
    const arm=this.windup>0?this.nextThrowSide:this.throwSide,sign=arm==='R'?1:-1;
    const load=this.windup,release=smoothstep(this.attackStrength);
    const breath=Math.sin(this.age*2.3);
    const bob=-this.walkBlend*(.038+.057*gait*gait)-.076*load-.04*this.hitReaction;
    r.hips.position.y=this.restHipY+bob;
    this.plantFoot('L',phase,bob);
    this.plantFoot('R',(phase+.5)%1,bob);
    r.spine.rotation.x=.025*breath+.055*this.walkBlend-.16*this.hitReaction-.10*load+.14*release;
    r.chest.rotation.set(.025*breath-.08*this.hitReaction+.1*release,
      -.09*gait+sign*(.32*load-.38*release),.055*gait+sign*(.09*load-.065*release));
    r.head.rotation.set(-.7*(r.spine.rotation.x+r.chest.rotation.x),-.72*r.chest.rotation.y,-.65*r.chest.rotation.z);
    for(const side of sides){
      const s=side==='R'?1:-1,active=side===arm;
      const pull=active?load:0,push=active?release:0;
      r['shoulder'+side].rotation.set(-s*.31*gait+.55*pull-.69*push,0,s*(.03+.18*pull-.13*push));
      r['upperArm'+side].rotation.x=-s*.13*gait+.18*pull-.23*push;
      r['forearm'+side].rotation.x=-.075+.04*breath-.42*pull+.28*push;
      r['hand'+side].rotation.x=.1*pull-.24*push;
    }
  }

  update(dt, time, player) {
    this.age += dt;
    if (!this.combatUnit.alive) return;
    const p = this.root.position;
    let walking=false;
    const stunned=(this.stunRemaining||0)>0;
    if(stunned)this.stunRemaining=Math.max(0,this.stunRemaining-dt);
    if (player) {
      const dx = player.x - p.x, dz = player.z - p.z, distance = Math.sqrt(dx * dx + dz * dz);
      if (distance > 6 && !stunned) { p.x += dx / distance * 2.2 * LAVA_SPAWN_SCALE * dt; p.z += dz / distance * 2.2 * LAVA_SPAWN_SCALE * dt; walking=true; }
      if (!stunned) this.root.rotation.y = Math.atan2(dx, dz);
    }
    this.walkBlend+=((walking?1:0)-this.walkBlend)*(1-Math.exp(-dt*12));
    if(walking)this.walkPhase=(this.walkPhase+dt*2.2*Math.PI/.62)%(2*Math.PI);
    this.attackStrength=Math.max(0,this.attackStrength-dt/.48);
    this.hitReaction=stunned?this.hitReaction+(.6-this.hitReaction)*(1-Math.exp(-dt*8)):Math.max(0,this.hitReaction-dt*3.5);
    if(!stunned)this.throwClock-=dt;
    const remaining=this.throwClock;
    this.windup=player&&!stunned?smoothstep(clamp01((.52-remaining)/.36)):0;
    // Bring the arm through before the existing release tick.
    if(player&&!stunned&&remaining<.16){
      const through=smoothstep(clamp01(1-remaining/.16));
      this.windup*=1-through;
      this.throwSide=this.nextThrowSide;
      this.attackStrength=through;
    }
    const floor=this.groundHeight?.(p.x,p.z);
    p.y=Number.isFinite(floor)?floor:this.groundY;
    if(this.shell){this.shell.rotation.y+=dt*1.8;this.shell.rotation.x+=dt*1.1;}
    this.animateRig();this.root.updateWorldMatrix(true,true);
    const shape = this.shapes[0];
    shape.center.x = p.x; shape.center.y = p.y + this.hitY; shape.center.z = p.z;
    this.flash = Math.max(0, this.flash - dt);
    this.root.scale.setScalar(LAVA_SPAWN_SCALE * (1 + this.flash * (stunned ? .1 : this.model ? .5 : 2)));
    if (this.throwClock <= 0 && player && !stunned) { this.throwClock = 2.8 + Math.random() * 1.2; this.throwFireball(player); }
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fireball = this.fireballs[i];
      fireball.life -= dt;
      fireball.hitClock -= dt;
      fireball.mesh.position.addScaledVector(fireball.velocity, dt);
      const ground=this.groundHeight?.(fireball.mesh.position.x,fireball.mesh.position.z);
      if(Number.isFinite(ground))fireball.groundY=ground;
      fireball.mesh.position.y=fireball.groundY+MAGMA_BALL.radius;
      fireball.mesh.rotateOnAxis(fireball.axis, MAGMA_BALL.speed / MAGMA_BALL.radius * dt);
      { const t = this.trailFX, back = fireball.velocity, v = new THREE.Vector3(), at = fireball.mesh.position.clone().addScaledVector(back, -.045);
        fireball.emit = (fireball.emit || 0) + dt * 34;
        while (fireball.emit >= 1) { fireball.emit -= 1; at.y = fireball.groundY + .25 + Math.random() * .6; t.spark(at, v.set((Math.random() - .5) * 1.4, .8 + Math.random() * 1.6, (Math.random() - .5) * 1.4).addScaledVector(back, -.06), .3 + Math.random() * .3, 1.4); }
        if (Math.random() < dt * 9) t.puff(at, v.set((Math.random() - .5) * .8, .8 + Math.random() * .8, (Math.random() - .5) * .8), .7 + Math.random() * .5); }
      if (fireball.hitClock <= 0) { fireball.hitClock = MAGMA_BALL.hitInterval; this.hurtHeroes?.(fireball.mesh.position, MAGMA_BALL.hitRadius, MAGMA_BALL.damage); }
      if (fireball.life <= 0) {
        this.scene.remove(fireball.mesh);
        this.fireballs.splice(i, 1);
      }
    }
    this.trailFX.update(dt);
  }
}
