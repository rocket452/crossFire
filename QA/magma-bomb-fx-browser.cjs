// Renders the magma-bomb sparks / smoke / scorch (mission3-volcano.js MagmaBombFX) to PNG stills. Usage: node QA/magma-bomb-fx-browser.cjs <outDir>
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http');
const dist=path.resolve(__dirname,'..','dist'),out=process.argv[2]||'.';
const MIME={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json'};
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');if(u.pathname==='/t.html'){r.setHeader('content-type','text/html');return r.end(`<body style="margin:0;background:#000"><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script><script type="module">
import * as THREE from 'three';import {MagmaBombFX} from '/mission3-volcano.js';
const r=new THREE.WebGLRenderer({antialias:true});r.setSize(800,450);document.body.append(r.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color('#1a1210');const cam=new THREE.PerspectiveCamera(55,16/9,.1,400);cam.position.set(0,18,52);cam.lookAt(0,12,0);
const g=new THREE.Mesh(new THREE.PlaneGeometry(300,300).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:'#2a2220'}));scene.add(g);
const fx=new MagmaBombFX(scene,0);const ball=new THREE.Mesh(new THREE.SphereGeometry(1.2),new THREE.MeshBasicMaterial({color:'#ff8a1f'}));scene.add(ball);
const start=new THREE.Vector3(-20,28,0),v=new THREE.Vector3(10,-4,0);fx.launch(new THREE.Vector3(-22,6,0));
window.shot=(t)=>{const dt=1/60;for(let i=0;i<t*60;i++){const k=i/60;ball.position.copy(start).addScaledVector(v,k);v.y-=26*dt*0+0;fx.trail(ball.position,v,dt);fx.update(dt);if(ball.position.y<=.6&&!window.hit){window.hit=1;fx.splash(ball.position);}}r.render(scene,cam);};
window.splashNow=()=>{fx.splash(new THREE.Vector3(10,0,0));for(let i=0;i<20;i++)fx.update(1/60);r.render(scene,cam);};window.ready=true;</script>`);}
const f=path.join(dist,decodeURIComponent(u.pathname));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end();}r.setHeader('content-type',MIME[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f));});
srv.listen(0,async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});const p=await b.newPage({viewport:{width:800,height:450}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('http://localhost:'+srv.address().port+'/t.html');await p.waitForFunction(()=>window.ready,null,{timeout:30000});
 await p.evaluate(()=>window.shot(.9));await p.screenshot({path:path.join(out,'fx-flight.png')});
 await p.evaluate(()=>{window.hit=1;window.fx0=1;});await p.evaluate(()=>window.splashNow());await p.screenshot({path:path.join(out,'fx-impact.png')});
 console.log(errs.length?'ERRORS '+errs.join(' | '):'PASS magma bomb FX rendered');await b.close();srv.close();});
