import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import * as sound from './sound.js';

window.__loading = true;

const $ = id => document.getElementById(id);
const el = (tag, props={}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const rand = (a,b) => a + Math.random()*(b-a);
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const ease = k => k*k*(3-2*k);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const V = (x,y,z) => new THREE.Vector3(x,y,z);

/* =================== the card lives in the link =================== */
const DEFAULT_WISH = 'Să ai casa caldă, masa plină și inima ușoară.';
const str = (v,n) => typeof v === 'string' ? v.slice(0,n) : '';
/* g holds the notes of links made by the first version, so they are not lost */
const clean = o => ({t:str(o?.t,28), f:str(o?.f,40), m:str(o?.m,280), g:Array.isArray(o?.g) ? o.g.slice(0,3).map(s=>str(s,220)).filter(s=>s.trim()) : []});
function encode(c){
 const data = {t:c.t.trim(), f:c.f.trim(), m:c.m.trim()};
 if(c.g?.length) data.g = c.g;
 const b = new TextEncoder().encode(JSON.stringify(data));
 return 'w1' + btoa(String.fromCharCode(...b)).replace(/=+$/,'').replace(/\+/g,'-p').replace(/\//g,'-s');
}
function decode(h){
 if(!h.startsWith('w1')) return null;
 try{ const s = atob(h.slice(2).replace(/-p/g,'+').replace(/-s/g,'/')); return clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(s, x=>x.charCodeAt(0))))); }
 catch{ return null; }
}

/* =================== renderer =================== */
const stage = $('stage');
let renderer;
try{ renderer = new THREE.WebGLRenderer({antialias:false, powerPreference:'high-performance'}); }
catch(e){ window.__ready = true; $('words').innerHTML = '<p class="soft">Browserul acesta nu poate desena 3D. Deschide linkul în Safari sau Chrome.</p>'; throw e; }
let pr = Math.min(devicePixelRatio || 1, 1.75);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
stage.append(renderer.domElement);
const canvas = renderer.domElement;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, .02, 200);
const hdr = () => new THREE.WebGLRenderTarget(2, 2, {type:THREE.HalfFloatType, samples:touch?2:4});
const composer = new EffectComposer(renderer, hdr());
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256,256), .5, .5, .92);
composer.addPass(bloom); composer.addPass(new OutputPass());
/* everything behind the glass is drawn here first, so the glass can bend it */
const behind = hdr();

scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;

const room = new THREE.Group(), inside = new THREE.Group(), rig = new THREE.Group();
inside.visible = false;
scene.add(room, inside, rig);

const dot = (() => {
 const c = el('canvas',{width:64,height:64}), g = c.getContext('2d'), r = g.createRadialGradient(32,32,0,32,32,32);
 r.addColorStop(0,'#fff'); r.addColorStop(.45,'rgba(255,255,255,.8)'); r.addColorStop(1,'rgba(255,255,255,0)');
 g.fillStyle = r; g.fillRect(0,0,64,64); return new THREE.CanvasTexture(c);
})();
const radial = (inner, outer) => {
 const c = el('canvas',{width:256,height:256}), g = c.getContext('2d'), r = g.createRadialGradient(128,128,0,128,128,128);
 r.addColorStop(0,inner); r.addColorStop(1,outer); g.fillStyle = r; g.fillRect(0,0,256,256);
 const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};

/* =================== the room: window, bokeh, table =================== */
const timeU = {value:0}, pxU = {value:800};
const backdrop = new THREE.Mesh(new THREE.SphereGeometry(60,48,32), new THREE.ShaderMaterial({side:THREE.BackSide, depthWrite:false,
 uniforms:{time:timeU},
 vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform float time;varying vec3 d;
 float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.55);}
 void main(){
  vec3 n=normalize(d);
  vec3 col=mix(vec3(.010,.009,.016),vec3(.014,.020,.046),smoothstep(-.3,.5,n.y));
  col+=vec3(.20,.065,.012)*exp(-5.*distance(n.xy,vec2(.42,-.30)))*(1.+.1*sin(time*7.)+.07*sin(time*13.));
  if(n.z<0.){
   vec2 p=n.xy/-n.z-vec2(0.,.085);
   vec2 q=abs(p)-vec2(.25,.30);
   float m=max(q.x,q.y);
   vec3 night=mix(vec3(.045,.09,.20),vec3(.008,.016,.055),smoothstep(-.25,.3,p.y));
   night+=vec3(.10,.16,.3)*exp(-30.*distance(p,vec2(-.14,.19)));
   night+=vec3(.5,.6,.8)*smoothstep(.026,.018,distance(p,vec2(-.14,.19)));
   float hill=-.14+.035*sin(p.x*13.)+.012*sin(p.x*41.);
   night=mix(night,vec3(.055,.085,.17),smoothstep(.004,-.004,p.y-hill));
   for(int i=0;i<3;i++){float fi=float(i);vec2 g=p*(34.+fi*22.);g.y+=time*(.8+fi*.5);g.x+=sin(g.y*.45+fi*2.)*.55;
    float r=h(floor(g)+fi*7.);night+=vec3(.45,.55,.75)*step(.87,r)*smoothstep(.3,.04,length(fract(g)-.5))*(.55-fi*.13);}
   float bar=min(smoothstep(.006,.012,abs(p.x)),smoothstep(.006,.012,abs(p.y-.02)));
   night=mix(vec3(.040,.020,.011),night,bar);
   vec3 frame=vec3(.055,.028,.014)*(1.+.6*smoothstep(.0,.3,p.x));
   col=mix(col,frame,1.-smoothstep(.028,.032,m));
   col=mix(col,night,1.-smoothstep(-.003,.003,m));
  }
  gl_FragColor=vec4(col,1.);
 }`}));
room.add(backdrop);

/* out of focus string lights */
{
 const N = 130, pos = new Float32Array(N*3), col = new Float32Array(N*3), size = new Float32Array(N), ph = new Float32Array(N);
 const hues = [0xffb45a,0xffc877,0xffa23c,0xff5348,0x63d38a,0xffd9a0];
 for(let i=0;i<N;i++){
  if(i<74){ const k = (i%37)/36, row = i<37 ? 0 : 1; pos.set([(k-.5)*9+rand(-.08,.08), (row?3.1:4.15)-Math.sin(k*Math.PI*3)**2*.45+rand(-.06,.06), -5-row], i*3); }
  else { const side = Math.random()<.5 ? -1 : 1; pos.set([side*rand(1.5,6), rand(-.4,3.4), rand(-9,-5)], i*3); }
  const c = new THREE.Color(hues[i%hues.length]).multiplyScalar(rand(.25,.75)); col.set([c.r,c.g,c.b], i*3);
  size[i] = rand(.09,.26); ph[i] = rand(0,6.3);
 }
 const g = new THREE.BufferGeometry();
 for(const [k,a,n] of [['position',pos,3],['color',col,3],['size',size,1],['ph',ph,1]]) g.setAttribute(k, new THREE.BufferAttribute(a,n));
 const m = new THREE.ShaderMaterial({transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{time:timeU, px:pxU},
  vertexShader:'attribute float size,ph;attribute vec3 color;uniform float time,px;varying vec3 c;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);c=color*(.75+.25*sin(time*1.3+ph));gl_PointSize=size*px/-mv.z;gl_Position=projectionMatrix*mv;}',
  fragmentShader:'varying vec3 c;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.43,d)*(.55+.45*smoothstep(.25,.46,d));gl_FragColor=vec4(c*a,a);}'});
 const p = new THREE.Points(g,m); p.frustumCulled = false; room.add(p);
}

const table = new THREE.Mesh(new THREE.CircleGeometry(9,72), new THREE.MeshStandardMaterial({color:0x8a6a55, roughness:.5, transparent:true,
 alphaMap:radial('#fff','#000'), envMapIntensity:.12}));
table.rotation.x = -Math.PI/2; table.position.y = -.004; room.add(table);
const flat = (tex, size, y, extra={}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size,size), new THREE.MeshBasicMaterial({map:tex, transparent:true, depthWrite:false, ...extra})); m.rotation.x = -Math.PI/2; m.position.y = y; room.add(m); return m; };
const shadow = flat(radial('rgba(0,0,0,.85)','rgba(0,0,0,0)'), 3.6, .002);
const spill = flat(radial('rgba(255,150,60,.55)','rgba(255,120,40,0)'), 7, .004, {blending:THREE.AdditiveBlending, opacity:0});

const roomLights = new THREE.Group();
let roomKey, roomSky;
{
 const key = roomKey = new THREE.DirectionalLight(0xffc48a, .55); key.position.set(4,4,3);
 const rim = new THREE.DirectionalLight(0x7394ff, 1.3); rim.position.set(-4,3,-2);
 roomSky = new THREE.HemisphereLight(0x36487e, 0x140c09, .55); roomLights.add(key, rim, roomSky);
}
room.add(roomLights);

/* =================== inside the globe: the night around the village =================== */
const GROUND = .836;
const hill = (x,z) => { const r = Math.hypot(x,z); return ease(clamp((r-.85)/2,0,1)) * (.13 + Math.sin(x*1.7+1)*Math.cos(z*1.3)*.09 + Math.sin(x*.6+z*.8)*.17); };
const MOON = V(-.2,.36,-.9).normalize();
{
 const sky = new THREE.Mesh(new THREE.SphereGeometry(60,48,32), new THREE.ShaderMaterial({side:THREE.BackSide, depthWrite:false,
  uniforms:{time:timeU, moon:{value:MOON}},
  vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform float time;uniform vec3 moon;varying vec3 d;
  float h(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.71)))*43758.5);}
  void main(){
   vec3 n=normalize(d);float y=n.y;
   vec3 col=mix(vec3(.045,.10,.22),vec3(.004,.008,.035),smoothstep(-.05,.55,y));
   float x=atan(n.x,-n.z);
   for(int i=0;i<2;i++){float fi=float(i);
    float base=.17+fi*.13+.055*sin(x*3.+time*.13+fi*2.)+.025*sin(x*7.-time*.19);
    float up=y-base;float band=smoothstep(-.02,.015,up)*exp(-max(up,0.)*(9.-fi*2.));
    float rays=.55+.45*sin(x*34.+sin(x*9.+time*.3)*3.+time*.4+fi*4.);
    col+=mix(vec3(.05,.55,.33),vec3(.25,.18,.55),smoothstep(0.,.22,up+fi*.05))*band*rays*.42;}
   vec3 q=n*130.;float s=h(floor(q));
   col+=step(.985,s)*smoothstep(.42,.08,length(fract(q)-.5))*(.55+.45*sin(time*2.+s*900.))*smoothstep(0.,.1,y);
   float m=distance(n,moon);
   col+=vec3(.95,.97,1.)*smoothstep(.047,.043,m)*(1.-.16*smoothstep(.02,.0,distance(n,moon+vec3(.012,.008,0.))));
   col+=vec3(.25,.35,.6)*exp(-m*11.)*.7;
   gl_FragColor=vec4(col,1.);
  }`}));
 inside.add(sky);

 /* two rows of mountains on the horizon */
 const range = (radius, base, amp, low, high, seed) => {
  const N = 300, pos = [], col = [], idx = [], a = new THREE.Color(low), b = new THREE.Color(high);
  for(let i=0;i<=N;i++){
   const t = i/N*Math.PI*2;
   const hgt = base + amp*(Math.abs(Math.sin(t*9+seed))*.55 + Math.abs(Math.sin(t*23+seed*3))*.3 + Math.abs(Math.sin(t*51+seed*7))*.15);
   pos.push(Math.sin(t)*radius, 0, Math.cos(t)*radius, Math.sin(t)*radius, GROUND+hgt, Math.cos(t)*radius);
   col.push(a.r,a.g,a.b, b.r,b.g,b.b);
   if(i<N){ const k = i*2; idx.push(k,k+1,k+2, k+1,k+3,k+2); }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col,3));
  inside.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide})));
 };
 range(26, .5, 2.4, 0x0a1538, 0x3a5286, 1);
 range(17, .1, 1.1, 0x091233, 0x1c2c58, 4);

 const land = new THREE.PlaneGeometry(40,40,180,180); land.rotateX(-Math.PI/2);
 const lp = land.attributes.position;
 for(let i=0;i<lp.count;i++) lp.setY(i, GROUND + hill(lp.getX(i), lp.getZ(i)));
 land.computeVertexNormals();
 inside.add(new THREE.Mesh(land, new THREE.MeshStandardMaterial({color:0xaabfee, roughness:.95, envMapIntensity:.06})));

 /* a forest all around, open where the viewer stands */
 const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n*3); for(let i=0;i<n;i++) a.set([c.r,c.g,c.b], i*3); g.setAttribute('color', new THREE.BufferAttribute(a,3)); return g; };
 const tier = (r,h,y,hex) => paint(new THREE.ConeGeometry(r,h,9).translate(0,y,0).toNonIndexed(), hex);
 const fir = mergeGeometries([paint(new THREE.CylinderGeometry(.07,.09,.3,6).translate(0,.15,0).toNonIndexed(), 0x4a2f20),
  tier(.5,.7,.55,0x1f5a48), tier(.4,.6,.9,0x276a55), tier(.28,.5,1.23,0x2f7a62), tier(.14,.24,1.42,0xdfeaff)]);
 const count = 190, forest = new THREE.InstancedMesh(fir, new THREE.MeshStandardMaterial({vertexColors:true, flatShading:true, roughness:.9, envMapIntensity:.1}), count);
 const o = new THREE.Object3D(); let placed = 0;
 while(placed<count){
  const a = rand(0,Math.PI*2), r = rand(1.35,11);
  if(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.9 && r<5) continue;
  const x = Math.sin(a)*r, z = Math.cos(a)*r, s = rand(.2,.42);
  o.position.set(x, GROUND+hill(x,z)-.02, z); o.scale.set(s, s*rand(.9,1.25), s); o.rotation.y = rand(0,6); o.updateMatrix(); forest.setMatrixAt(placed++, o.matrix);
 }
 inside.add(forest);

 /* windows of other villages, far away */
 const far = [];
 for(let i=0;i<70;i++){ const a = rand(1.0,5.3), r = rand(5,15), x = Math.sin(a)*r, z = Math.cos(a)*r; far.push(x, GROUND+hill(x,z)+.06, z); }
 const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(far,3));
 inside.add(new THREE.Points(fg, new THREE.PointsMaterial({map:dot, size:.09, color:new THREE.Color(0xffb257).multiplyScalar(2), transparent:true, depthWrite:false, blending:THREE.AdditiveBlending})));
}

/* snow falling around you */
{
 const N = calm ? 500 : 1700, pos = new Float32Array(N*3), seed = new Float32Array(N);
 for(let i=0;i<N;i++){ pos.set([rand(-3,3), rand(GROUND, GROUND+3), rand(-2.6,3.2)], i*3); seed[i] = rand(0,100); }
 const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos,3)); g.setAttribute('seed', new THREE.BufferAttribute(seed,1));
 const m = new THREE.ShaderMaterial({transparent:true, depthWrite:false, uniforms:{time:timeU, px:pxU, map:{value:dot}},
  vertexShader:`attribute float seed;uniform float time,px;varying float a;
  void main(){vec3 p=position;float sp=.07+fract(seed*7.31)*.12;
   p.y=${GROUND}+mod(p.y-${GROUND}-time*sp,3.);p.x+=sin(time*.7+seed*40.)*.09;p.z+=cos(time*.5+seed*23.)*.09;
   vec4 mv=modelViewMatrix*vec4(p,1.);float s=.008+fract(seed*3.7)*.017;
   gl_PointSize=min(s*px/-mv.z,46.);a=smoothstep(.15,.7,-mv.z)*.9;gl_Position=projectionMatrix*mv;}`,
  fragmentShader:'uniform sampler2D map;varying float a;void main(){gl_FragColor=vec4(.92,.95,1.,texture2D(map,gl_PointCoord).a*a);}'});
 const p = new THREE.Points(g,m); p.frustumCulled = false; inside.add(p);
}

/* Santa crosses the moon */
const sleigh = new THREE.Group(); inside.add(sleigh);
{
 const ink = new THREE.MeshBasicMaterial({color:0x03050f});
 const add = (g,x,y) => { const m = new THREE.Mesh(g,ink); m.position.set(x,y,0); sleigh.add(m); };
 const b = (w,h) => new THREE.BoxGeometry(w,h,.1);
 add(b(.62,.22),-.55,0); add(b(.1,.34),-.86,.2); add(b(.7,.035),-.52,-.19); add(new THREE.SphereGeometry(.16,12,8),-.66,.27); add(new THREE.SphereGeometry(.09,10,8),-.62,.47); add(new THREE.ConeGeometry(.09,.2,8),-.66,.6);
 for(const [x,y] of [[.2,.06],[.72,.14],[1.24,.22]]){
  add(b(.32,.15),x,y); add(b(.09,.2),x+.16,y+.13); add(b(.13,.09),x+.23,y+.23); add(b(.035,.2),x+.2,y+.36);
  for(const lx of [-.13,-.05,.07,.15]) add(b(.03,.19),x+lx,y-.15);
 }
 add(b(2,.012),.35,.09);
}

/* the name, written by snow */
const NAME_N = 2600, namePos = new Float32Array(NAME_N*3), nameGoal = new Float32Array(NAME_N*3);
const nameGeo = new THREE.BufferGeometry(); nameGeo.setAttribute('position', new THREE.BufferAttribute(namePos,3));
const nameCloud = new THREE.Points(nameGeo, new THREE.PointsMaterial({map:dot, size:.0165, color:new THREE.Color(0xffd9a0).multiplyScalar(1.25), transparent:true, depthWrite:false}));
nameCloud.visible = false; nameCloud.frustumCulled = false; inside.add(nameCloud);
let nameT = 0, nameRatio = 1;
function writeName(name, maxWidth){
 const c = el('canvas',{width:900,height:300}), g = c.getContext('2d',{willReadFrequently:true});
 g.font = '700 210px Caveat, cursive'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(name,450,150,870);
 const d = g.getImageData(0,0,900,300).data, hits = [];
 for(let y=0;y<300;y+=3) for(let x=0;x<900;x+=3) if(d[(y*900+x)*4+3]>128) hits.push([x,y]);
 if(!hits.length) return;
 let lo = 900, hi = 0; for(const [x] of hits){ lo = Math.min(lo,x); hi = Math.max(hi,x); }
 const k = Math.min(maxWidth/(hi-lo||1), .0026); nameRatio = (hi-lo)*k;
 for(let i=0;i<NAME_N;i++){
  const [x,y] = hits[Math.floor(i*hits.length/NAME_N)];
  nameGoal.set([(x-450)*k + rand(-.004,.004), 1.97 - (y-150)*k + rand(-.004,.004), rand(-.02,.02)-.05], i*3);
  namePos.set([rand(-1.6,1.6), rand(1.2,3), rand(-1,.8)], i*3);
 }
 nameGeo.attributes.position.needsUpdate = true; nameT = 0; nameCloud.visible = true;
}

const nightLights = new THREE.Group();
const lamps = [];
{
 const moon = new THREE.DirectionalLight(0x9db6ff, 1.25); moon.position.set(-3,5,2.5);
 nightLights.add(moon, new THREE.HemisphereLight(0x4762b8, 0x141a34, 1.0));
 for(const [x,y,z,p] of [[-.42,1.06,.14,.1],[.46,1.04,.22,.1],[.02,1.05,-.08,.07]]){
  const l = new THREE.PointLight(0xffa24a, p, 1.4, 2); l.position.set(x,y,z); lamps.push([l,p]); nightLights.add(l);
 }
}
inside.add(nightLights);

/* =================== the glass =================== */
const CENTER = V(0,1.52,0), R = 1.022;
const glass = new THREE.Mesh(new THREE.SphereGeometry(R,72,54), new THREE.ShaderMaterial({
 uniforms:{map:{value:behind.texture}, res:{value:new THREE.Vector2(1,1)}, center:{value:new THREE.Vector2(.5,.5)}},
 vertexShader:'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
 fragmentShader:`uniform sampler2D map;uniform vec2 res,center;varying vec3 n,v;
 void main(){
  vec3 N=normalize(n),V=normalize(v);float ndv=clamp(dot(N,V),0.,1.),f=1.-ndv;
  vec2 uv=gl_FragCoord.xy/res;
  vec2 mag=center+(uv-center)*(1.-.06*ndv);
  vec2 bend=-N.xy*pow(f,3.)*.085;
  vec3 col=vec3(texture2D(map,mag+bend*1.09).r,texture2D(map,mag+bend).g,texture2D(map,mag+bend*.91).b);
  col*=vec3(.95,.99,1.05);
  col+=vec3(.30,.46,.85)*pow(f,3.5)*.75;
  col+=vec3(1.,.55,.2)*pow(f,2.4)*smoothstep(.15,1.,N.x)*.42;
  vec3 r=reflect(-V,N);
  vec3 D=normalize(vec3(-.62,.56,.55)),X=normalize(cross(vec3(0.,1.,0.),D)),Y=cross(D,X);
  float w=dot(r,D);
  if(w>.7){vec2 p=vec2(dot(r,X),dot(r,Y))/w;
   float pane=smoothstep(.21,.17,abs(p.x))*smoothstep(.29,.25,abs(p.y))*smoothstep(.008,.022,abs(p.x))*smoothstep(.008,.022,abs(p.y));
   col+=vec3(.75,.86,1.)*pane*.2;}
  col+=vec3(pow(max(dot(r,normalize(vec3(.62,.46,.63))),0.),220.))*.9;
  gl_FragColor=vec4(col,1.);
 }`}));
glass.position.copy(CENTER); rig.add(glass);

/* =================== snow in the globe =================== */
const SN = calm ? 500 : 1300, FLOOR = .858-CENTER.y, LIMIT = .965;
const snowPos = new Float32Array(SN*3), snowVel = new Float32Array(SN*3), snowSize = new Float32Array(SN);
function settle(){
 for(let i=0;i<SN;i++){
  const a = rand(0,6.283), r = Math.sqrt(Math.random())*.74;
  snowPos.set([Math.cos(a)*r, FLOOR+rand(-.006,.012), Math.sin(a)*r], i*3); snowVel.set([0,0,0], i*3);
 }
}
for(let i=0;i<SN;i++) snowSize[i] = rand(.009,.021);
settle();
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos,3)); snowGeo.setAttribute('size', new THREE.BufferAttribute(snowSize,1));
const snow = new THREE.Points(snowGeo, new THREE.ShaderMaterial({transparent:true, depthWrite:false, uniforms:{px:pxU, map:{value:dot}},
 vertexShader:'attribute float size;uniform float px;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=size*px/-mv.z;gl_Position=projectionMatrix*mv;}',
 fragmentShader:'uniform sampler2D map;void main(){gl_FragColor=vec4(1.05,1.08,1.15,texture2D(map,gl_PointCoord).a*.95);}'}));
snow.position.copy(CENTER); snow.frustumCulled = false; rig.add(snow);

let agit = 0, snowing = false, tiltX = 0;
const rigAcc = new THREE.Vector2();
function stepSnow(dt, t){
 const s = agit*agit*(calm?.35:1);
 for(let i=0;i<SN;i++){
  const j = i*3; let x = snowPos[j], y = snowPos[j+1], z = snowPos[j+2];
  const resting = y <= FLOOR+.018;
  if(resting && s<.012){
   /* while it snows, flakes leave the ground and come down again from the top */
   if(snowing && Math.random()<dt*.22){ const a = rand(0,6.283), r = Math.sqrt(Math.random())*.66; y = rand(.3,.74); x = Math.cos(a)*r; z = Math.sin(a)*r; snowPos.set([x,y,z], j); snowVel.set([0,-.05,0], j); }
   continue;
  }
  let vx = snowVel[j], vy = snowVel[j+1], vz = snowVel[j+2];
  vx += (-z*s*5.5 + rand(-1,1)*s*5 - rigAcc.x*.035 + tiltX*.12 + Math.sin(t*1.3+i)*.03)*dt;
  vz += ( x*s*5.5 + rand(-1,1)*s*5 + Math.cos(t*1.1+i*1.7)*.03)*dt;
  vy += (rand(-.55,1)*s*9 - rigAcc.y*.035 - (.13+(i%7)*.012))*dt;
  const drag = Math.exp(-dt*1.5); vx *= drag; vy *= drag; vz *= drag;
  x += vx*dt; y += vy*dt; z += vz*dt;
  const r = Math.hypot(x,y,z);
  if(r>LIMIT){ const k = LIMIT/r; x *= k; y *= k; z *= k; vx *= .5; vy *= .5; vz *= .5; }
  if(y<FLOOR){ y = FLOOR+rand(0,.012); vx *= .2; vy = 0; vz *= .2; }
  snowPos[j] = x; snowPos[j+1] = y; snowPos[j+2] = z; snowVel[j] = vx; snowVel[j+1] = vy; snowVel[j+2] = vz;
 }
 snowGeo.attributes.position.needsUpdate = true;
}

/* =================== brass name plate =================== */
const plateCanvas = el('canvas',{width:768,height:224});
const plateTex = new THREE.CanvasTexture(plateCanvas); plateTex.colorSpace = THREE.SRGBColorSpace; plateTex.anisotropy = 4;
const plate = new THREE.Mesh(new THREE.CylinderGeometry(.938,.938,.175,40,1,true,-.31,.62),
 new THREE.MeshStandardMaterial({map:plateTex, transparent:true, metalness:.55, roughness:.36, emissive:0x3a2606, emissiveMap:plateTex, envMapIntensity:.8}));
plate.position.y = .385; rig.add(plate);
function engrave(name){
 plate.visible = !!name.trim();
 const g = plateCanvas.getContext('2d'); g.clearRect(0,0,768,224);
 const grad = g.createLinearGradient(0,0,768,224); grad.addColorStop(0,'#f8d98e'); grad.addColorStop(.5,'#c99436'); grad.addColorStop(1,'#f3d07f');
 g.fillStyle = grad; g.beginPath(); g.roundRect?g.roundRect(8,8,752,208,44):g.rect(8,8,752,208); g.fill();
 g.strokeStyle = '#7a5214'; g.lineWidth = 7; g.stroke();
 g.fillStyle = '#3a2104'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 150px Caveat, cursive';
 g.fillText(name.trim(),384,118,660); plateTex.needsUpdate = true;
}

/* =================== the model =================== */
let model, mixer, clips = {}, body, ready = false;
async function loadModel(){
 let buf = await fetch('DecompressionStream' in window ? 'assets/glob.glb.gz' : 'assets/glob.glb').then(r=>{ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
 const head = new Uint8Array(buf,0,2);
 if(head[0]===0x1f && head[1]===0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const gltf = await new GLTFLoader().parseAsync(buf,'');
 model = gltf.scene; rig.add(model);
 model.getObjectByName('Glass').visible = false;
 body = model.getObjectByName('Body');
 let wood;
 model.traverse(o=>{
  if(!o.isMesh) return;
  const m = o.material;
  if(m.name==='Walnut') wood = m.map;
  if(m.name==='Glow_Window') m.emissiveIntensity = 2.4;
  if(m.name.startsWith('Star_')) m.emissiveIntensity = 3.2;
  if(m.name.startsWith('Haze_')){ m.emissiveIntensity = 2; m.depthWrite = false; }
  if(m.name==='Snow'){ m.color.set(0xdbe7ff); m.roughness = .95; }
 });
 if(wood){ const w = wood.clone(); w.wrapS = w.wrapT = THREE.RepeatWrapping; w.repeat.set(4,4); w.needsUpdate = true; table.material.map = w; table.material.needsUpdate = true; }
 mixer = new THREE.AnimationMixer(model);
 for(const a of gltf.animations) clips[a.name] = mixer.clipAction(a);
 clips['Lights On'].setLoop(THREE.LoopOnce); clips['Lights On'].clampWhenFinished = true;
 clips['Church Bell Rings'].setLoop(THREE.LoopOnce);
 mixer.addEventListener('finished', e=>{ if(e.action===clips['Lights On'] && lit){ clips['Lights On'].stop(); clips['Tree Lamps Run'].reset().play(); } });
 envStrength(false);
}
/* reflections are bright in the room and quiet at night */
function envStrength(night){
 model?.traverse(o=>{ if(o.isMesh){ const metal = /Gold|Silver|Walnut/.test(o.material.name); o.material.envMapIntensity = night ? .12 : metal ? .75 : .28; } });
}

let lit = false;
const inner = new THREE.PointLight(0xffa54a, 0, 1.7, 2); inner.position.set(0,1.18,.2); rig.add(inner);
function setLights(on){
 lit = on;
 clips['Tree Lamps Run']?.stop(); clips['Lights On']?.stop();
 if(on) clips['Lights On']?.reset().play();
}

/* inside the globe we keep only the village */
function goInside(yes){
 inside.visible = yes; room.visible = !yes; glass.visible = !yes; snow.visible = !yes; plate.visible = !yes && !!card.t.trim(); inner.visible = !yes;
 for(const c of body.children) if(c.name!=='Village' && c.name!=='Glass') c.visible = !yes;
 envStrength(yes);
 bloom.strength = yes ? .34 : .5; bloom.threshold = yes ? 1.02 : .92;
 model?.traverse(o=>{ if(o.material?.name==='Glow_Window') o.material.emissiveIntensity = yes ? 1.35 : 2.4; if(o.material?.name.startsWith('Haze_')) o.material.emissiveIntensity = yes ? 1.1 : 2; });
}

/* =================== story =================== */
let card = clean({}), phase = 'loading', preview = false, energy = 0, milestone = 0, timers = [], queue = [], queueTimer;
const after = (ms, fn) => timers.push(setTimeout(fn, ms));
const stopTimers = () => { timers.forEach(clearTimeout); timers = []; clearTimeout(queueTimer); queue = []; };
const P = (text, cls) => el('p',{textContent:text, className:cls});
const words = (...nodes) => $('words').replaceChildren(...nodes);
const dock = (...nodes) => $('dock').replaceChildren(...nodes);
const button = (label, fn, ghost) => el('button',{type:'button', textContent:label, onclick:fn, className:ghost?'ghost':''});

function reset(){
 stopTimers(); words(); dock(); $('story').hidden = true; $('story').replaceChildren(); $('hint').hidden = true; $('cardview').hidden = true; $('maker').hidden = true;
 document.body.classList.remove('making'); nameCloud.visible = false; dive = null; $('veil').style.opacity = 0;
 energy = 0; milestone = 0; agit = 0; snowing = false; look.yaw = look.pitch = 0;
 if(ready){ goInside(false); clips['Village Turns'].stop(); clips['Skaters Glide'].stop(); setLights(false); }
 settle(); snowGeo.attributes.position.needsUpdate = true;
}
const backButton = () => preview ? [button('Înapoi la editare', ()=>{ sound.musicStop(); maker(); }, true)] : [];

function arrive(){
 reset(); sound.musicStop(); phase = 'arrive'; engrave(card.t);
 const name = card.t.trim();
 words(...(name ? [P(name+',','big')] : []), P('ai primit un dar.','soft'));
 dock(button('Deschide-l', open), el('small',{textContent:'cu sunetul pornit'}), ...backButton());
}
function open(){
 sound.start(); $('sound').hidden = false; askMotion();
 phase = 'shake';
 const bar = el('i'); words(P('Scutură-l.','big'), P(touch ? 'Scutură telefonul sau trage de glob.' : 'Trage de glob, stânga și dreapta.','soft'), el('div',{id:'meter'}, bar));
 dock(...backButton()); $('hint').hidden = preview;
 after(touch ? 7000 : 4000, ()=>{ if(phase==='shake') dock(button('Scutură-l pentru mine', shakeForMe, true), ...backButton()); $('hint').hidden = true; });
}
function shakeForMe(){
 let n = 0; dock(...backButton());
 const go = () => { if(phase!=='shake') return; const s = n%2 ? 1 : -1; rigVel.x += s*3.4; rigVel.y += rand(-.6,1.4); shake(.12, 1); n++; after(150, go); };
 go();
}
/* every jolt throws some of the settled snow back up into the water */
function kick(amount){
 for(let n=Math.min(SN, Math.ceil(amount*SN*3.2)); n>0; n--){
  const j = (Math.random()*SN|0)*3;
  if(snowPos[j+1] < FLOOR+.1) snowPos[j+1] = FLOOR+.03;
  snowVel[j] += rand(-.75,.75) - snowPos[j+2]*.6; snowVel[j+1] += rand(.35,1.7); snowVel[j+2] += rand(-.75,.75) + snowPos[j]*.6;
 }
}
function shake(amount, strength){
 agit = Math.min(1, agit + amount*3.5);
 kick(amount);
 sound.jingle(Math.min(1,strength));
 if(phase!=='shake') return;
 if(strength>.5) navigator.vibrate?.(12);
 $('hint').hidden = true;
 energy = Math.min(1, energy + amount);
 const bar = document.querySelector('#meter i'); if(bar) bar.style.transform = `scaleX(${energy})`;
 if(milestone<1 && energy>.25){ milestone = 1; setLights(true); sound.chime(); }
 if(milestone<2 && energy>.6){ milestone = 2; sound.bell(); clips['Church Bell Rings'].reset().play(); }
 if(energy>=1) startSnow();
}
function startSnow(){
 phase = 'snow'; snowing = true; agit = 1; kick(.35); $('hint').hidden = true;
 sound.music();
 clips['Village Turns'].reset().play(); clips['Village Turns'].timeScale = .55; clips['Skaters Glide'].reset().play();
 words(P('Uite… ninge.','big')); dock(...backButton());
 after(5200, ()=>words(P('Vino înăuntru.','big')));
 after(7600, startDive);
}

/* ---------- through the glass ---------- */
let dive = null;
function startDive(){
 if(phase!=='snow') return;
 phase = 'dive'; words(); dock(); sound.whoosh(); $('veil').style.transition = 'none';
 dive = {start:performance.now(), from:cur.pos.clone(), look:cur.target.clone(), fov:camera.fov, off:cur.off.clone()};
 after(1550, enter);
 after(1650, ()=>{ $('veil').style.transition = 'opacity 2s ease-out'; $('veil').style.opacity = 0; });
}
function enter(){
 dive = null; phase = 'inside';
 clips['Village Turns'].stop(); clips['Skaters Glide'].timeScale = .9;
 goInside(true);
 const p = pose(); cur.pos.copy(p.pos).sub(p.target).multiplyScalar(1.55).add(p.target); cur.pos.y += .25; cur.target.copy(p.target); camera.fov = p.fov; cur.off.set(0,0);
 look.yaw = -.32; drift = 0;
 tell();
}
function tell(){
 const name = card.t.trim(), from = card.f.trim();
 const story = $('story'); story.replaceChildren(); story.hidden = false;
 const line = (text, cls) => () => { story.append(P(text, cls)); while(story.children.length>2) story.firstChild.remove(); };
 const note = card.g.length ? card.g : [];
 queue = [
  [2200, ()=>{ writeName(name || 'Crăciun fericit', nameWidth()); sound.chime(); if(name) story.append(el('p',{className:'sr', textContent:name})); }],
  [4200, line(card.m.trim() || DEFAULT_WISH, 'soft')],
  ...note.map(n=>[4600, line(n,'soft')]),
  [4600, ()=>{ story.replaceChildren(); line('Crăciun fericit!','soft')(); sound.bell(); }],
  [1600, line(from ? 'cu drag, '+from : 'cu drag', 'hand')],
  [2600, ()=>dock(button('Primește cartea poștală', showCard), ...backButton())]
 ];
 next();
}
function next(){
 clearTimeout(queueTimer); if(!queue.length) return;
 queueTimer = setTimeout(()=>{ const [,fn] = queue.shift(); fn(); next(); }, queue[0][0]);
}
/* a tap brings the next line sooner */
function hurry(){ if(phase==='snow'){ startDive(); return; } if(phase!=='inside' || !queue.length || nameT<.9 && nameCloud.visible) return; clearTimeout(queueTimer); const [,fn] = queue.shift(); fn(); next(); }

/* ---------- postcard ---------- */
let cardBlob = null;
function photograph(){
 const W = 1000, H = 860, keep = {pos:camera.position.clone(), q:camera.quaternion.clone(), fov:camera.fov};
 renderer.setPixelRatio(1); renderer.setSize(W,H,false); composer.setPixelRatio(1); composer.setSize(W,H);
 camera.aspect = W/H; camera.fov = 46; camera.clearViewOffset(); camera.position.set(.12,1.5,2.35); camera.lookAt(0,1.44,0); camera.updateProjectionMatrix();
 pxU.value = H/(2*Math.tan(THREE.MathUtils.degToRad(23)));
 writeName(card.t.trim() || 'Crăciun fericit', 1.2);
 namePos.set(nameGoal); nameGeo.attributes.position.needsUpdate = true; nameT = 10;
 const sleighWas = sleigh.visible; sleigh.visible = false;
 composer.render();
 const shot = el('canvas',{width:W,height:H}); shot.getContext('2d').drawImage(canvas,0,0,W,H);
 sleigh.visible = sleighWas; camera.position.copy(keep.pos); camera.quaternion.copy(keep.q); camera.fov = keep.fov; resize();
 return shot;
}
function wrap(g, text, width){
 const lines = [];
 for(const para of text.split('\n')){
  let line = '';
  for(const word of para.split(/\s+/)){
   const test = line ? line+' '+word : word;
   if(g.measureText(test).width>width && line){ lines.push(line); line = word; } else line = test;
  }
  if(line) lines.push(line);
 }
 return lines;
}
function compose(shot){
 const W = 1080, H = 1440, c = el('canvas',{width:W,height:H}), g = c.getContext('2d');
 g.fillStyle = '#f3e9d2'; g.fillRect(0,0,W,H);
 for(let i=0;i<9000;i++){ g.fillStyle = `rgba(110,80,40,${Math.random()*.07})`; g.fillRect(Math.random()*W, Math.random()*H, 2, 2); }
 /* airmail edge */
 g.save(); g.beginPath(); g.rect(0,0,W,H); g.rect(24,24,W-48,H-48); g.clip('evenodd');
 for(let x=-H, i=0; x<W+H; x+=48, i++){ g.fillStyle = i%2 ? '#1f5a45' : '#a3223a'; g.beginPath(); g.moveTo(x,0); g.lineTo(x+28,0); g.lineTo(x+28-H,H); g.lineTo(x-H,H); g.fill(); }
 g.restore();
 g.drawImage(shot,60,60,960,826); g.strokeStyle = 'rgba(58,36,24,.35)'; g.lineWidth = 3; g.strokeRect(60,60,960,826);
 /* stamp from Santa's post */
 g.save(); g.translate(890,880); g.rotate(.07); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 14; g.shadowOffsetY = 5;
 g.fillStyle = '#fbf6ea'; g.fillRect(-90,-112,180,224); g.shadowColor = 'transparent';
 g.fillStyle = '#f3e9d2'; for(let x=-90;x<=90;x+=22.5) for(const y of [-112,112]){ g.beginPath(); g.arc(x,y,7,0,7); g.fill(); }
 for(let y=-112;y<=112;y+=22.4) for(const x of [-90,90]){ g.beginPath(); g.arc(x,y,7,0,7); g.fill(); }
 g.fillStyle = '#8f1d33'; g.fillRect(-74,-96,148,192);
 g.fillStyle = '#dbeaff'; g.beginPath(); g.arc(0,-22,48,0,7); g.fill();
 g.fillStyle = '#1f5a45'; g.beginPath(); g.moveTo(0,-58); g.lineTo(26,8); g.lineTo(-26,8); g.fill();
 g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(0,-58,6,0,7); g.fill();
 g.fillStyle = '#d9a441'; g.beginPath(); g.moveTo(-36,14); g.lineTo(36,14); g.lineTo(46,36); g.lineTo(-46,36); g.fill();
 g.fillStyle = '#fbf6ea'; g.textAlign = 'center'; g.font = '600 20px "Cormorant Garamond", serif'; g.fillText('Poșta lui',0,62); g.fillText('Moș Crăciun',0,84);
 g.restore();
 const d = new Date(), date = `${d.getDate()} · ${['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][d.getMonth()]} · ${d.getFullYear()}`;
 g.save(); g.translate(748,852); g.rotate(-.14); g.strokeStyle = g.fillStyle = 'rgba(58,36,24,.78)'; g.lineWidth = 3;
 g.beginPath(); g.arc(0,0,82,0,7); g.stroke(); g.beginPath(); g.arc(0,0,70,0,7); g.stroke();
 g.textAlign = 'center'; g.font = '600 24px "Cormorant Garamond", serif'; g.fillText('POLUL NORD',0,-30); g.fillText(date,0,10); g.fillText('✶',0,46);
 for(let k=0;k<4;k++){ g.beginPath(); for(let x=84;x<=250;x+=4) g.lineTo(x, -30+k*19+Math.sin(x/14)*6); g.stroke(); }
 g.restore();
 /* the handwriting */
 g.fillStyle = '#3a2418'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
 const name = card.t.trim(), from = card.f.trim();
 g.font = '700 92px Caveat, cursive'; g.fillText(name ? name+',' : 'Crăciun fericit!', 76, 996, 690);
 const text = [card.m.trim() || DEFAULT_WISH, ...card.g].join('\n');
 let size = 74, lines;
 do{ g.font = `500 ${size}px Caveat, cursive`; lines = wrap(g, text, 920); size -= 3; }while(lines.length*size*1.14>270 && size>24);
 lines.forEach((l,i)=>g.fillText(l, 80, 1090+i*(size+3)*1.1, 920));
 g.textAlign = 'right'; g.font = '700 66px Caveat, cursive';
 g.fillText(from ? 'cu drag, '+from : 'cu drag', 1000, 1374, 800);
 return c;
}
async function showCard(){
 if(phase!=='inside') return;
 stopTimers(); dock(); $('story').hidden = true;
 const c = compose(photograph());
 cardBlob = await new Promise(r=>c.toBlob(r,'image/jpeg',.92));
 const img = $('postcard'); URL.revokeObjectURL(img.src); img.src = URL.createObjectURL(cardBlob);
 img.alt = `Cartea poștală: ${card.t.trim()} ${card.m.trim()||DEFAULT_WISH} ${card.f.trim()}`;
 $('make').textContent = preview ? 'Înapoi la editare' : 'Fă și tu un glob';
 phase = 'card'; $('cardview').hidden = false; sound.chime();
}
$('keep').onclick = () => {
 if(!cardBlob) return;
 const file = new File([cardBlob],'carte-postala.jpg',{type:'image/jpeg'});
 if(touch && navigator.canShare?.({files:[file]})){ navigator.share({files:[file]}).catch(()=>{}); return; }
 const a = el('a',{href:URL.createObjectURL(cardBlob), download:'carte-postala.jpg'}); document.body.append(a); a.click(); a.remove();
};
$('again').onclick = arrive;
$('make').onclick = () => {
 sound.musicStop();
 if(!preview){ card = clean({f:card.t}); history.replaceState(null,'',location.pathname); }
 maker();
};

/* =================== making one =================== */
const DRAFT = 'glob-ciorna';
const save = () => { try{ localStorage.setItem(DRAFT, JSON.stringify(card)); }catch{} };
function maker(){
 reset(); phase = 'maker'; preview = false; card.g = [];
 document.body.classList.add('making');
 $('to').value = card.t; $('from').value = card.f; $('msg').value = card.m; $('share').replaceChildren();
 words(P('Dăruiește un glob','big'));
 $('maker').hidden = false; engrave(card.t);
 snowing = true; agit = .8; setLights(true);
 clips['Village Turns'].reset().play(); clips['Village Turns'].timeScale = .4; clips['Skaters Glide'].reset().play();
}
for(const [id,key] of [['to','t'],['from','f'],['msg','m']]) $(id).oninput = e => { card[key] = e.target.value; save(); $('share').replaceChildren(); if(key==='t') engrave(card.t); };
$('try').onclick = () => { document.activeElement?.blur(); preview = true; sound.start(); arrive(); };
$('maker').onsubmit = async e => {
 e.preventDefault();
 if(!card.t.trim()){ $('to').focus(); $('share').replaceChildren(P('Scrie întâi pentru cine e.')); return; }
 document.activeElement?.blur();
 const url = location.origin + location.pathname + '#' + encode(card);
 const text = `${card.t.trim()}, ai primit un glob de zăpadă 🎄`;
 const link = el('input',{readOnly:true, value:url, onfocus:()=>link.select()}); link.setAttribute('aria-label','Linkul globului');
 const copy = button('Copiază linkul', async()=>{ try{ await navigator.clipboard.writeText(url); copy.textContent = 'Link copiat'; }catch{ link.focus(); copy.textContent = 'Selectează-l și copiază'; } }, true);
 const wa = el('a',{className:'btn ghost', textContent:'WhatsApp', target:'_blank', rel:'noopener', href:'https://wa.me/?text='+encodeURIComponent(text+' '+url)});
 $('share').replaceChildren(link, el('div',{className:'row'}, copy, wa));
 $('share').scrollIntoView({behavior:'smooth', block:'nearest'});
 if(touch && navigator.share) try{ await navigator.share({title:'Un glob de zăpadă pentru tine', text, url}); }catch{}
};

/* =================== hands and motion =================== */
const rigPos = new THREE.Vector2(), rigVel = new THREE.Vector2(), rigGoal = new THREE.Vector2();
const look = {yaw:0, pitch:0};
let drag = null;
const playing = () => ['arrive','shake','snow','maker'].includes(phase);
canvas.addEventListener('pointerdown', e=>{ drag = {x:e.clientX, y:e.clientY, lx:e.clientX, ly:e.clientY, t:e.timeStamp, moved:0}; try{ canvas.setPointerCapture(e.pointerId); }catch{} });
canvas.addEventListener('pointermove', e=>{
 if(!drag) return;
 const dx = e.clientX-drag.lx, dy = e.clientY-drag.ly, ms = Math.max(8, e.timeStamp-drag.t), min = Math.min(innerWidth,innerHeight);
 drag.lx = e.clientX; drag.ly = e.clientY; drag.t = e.timeStamp; drag.moved += Math.abs(dx)+Math.abs(dy);
 if(playing()){
  rigGoal.set(clamp((e.clientX-drag.x)/min*1.8,-.55,.55), clamp(-(e.clientY-drag.y)/min*1.4,-.04,.4));
  const speed = Math.hypot(dx,dy)/ms;
  if(speed>.22 && phase!=='arrive') shake(Math.hypot(dx,dy)/min*.22, speed/1.6);
 } else if(phase==='inside'){ look.yaw = clamp(look.yaw - dx*.0045, -1.25, 1.25); look.pitch = clamp(look.pitch + dy*.003, -.16, .4); }
});
const drop = () => { if(drag && drag.moved<10) hurry(); drag = null; rigGoal.set(0,0); };
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', ()=>{ drag = null; rigGoal.set(0,0); });

let gravity = null, tilt0 = null, motionOn = false;
const gyro = {yaw:0, pitch:0};
function onMotion(e){
 let a = e.acceleration;
 if(!a || a.x===null){
  const g = e.accelerationIncludingGravity; if(!g || g.x===null) return;
  gravity ??= {x:g.x,y:g.y,z:g.z};
  for(const k of 'xyz') gravity[k] = gravity[k]*.85 + g[k]*.15;
  a = {x:g.x-gravity.x, y:g.y-gravity.y, z:g.z-gravity.z};
 }
 const mag = Math.hypot(a.x||0, a.y||0, a.z||0);
 if(mag<3.2 || !playing() || phase==='arrive') return;
 rigVel.x -= clamp(a.x*.02,-.5,.5); rigVel.y -= clamp(a.y*.012,-.3,.3);
 shake(Math.min(mag-3.2,20)*.00085, mag/18);
}
function onTilt(e){
 if(e.gamma===null) return;
 tiltX = Math.sin(clamp(e.gamma,-60,60)*Math.PI/180);
 if(phase!=='inside'){ tilt0 = null; return; }
 tilt0 ??= {g:e.gamma, b:e.beta};
 gyro.yaw = clamp(-(e.gamma-tilt0.g)*.022, -.9, .9); gyro.pitch = clamp((e.beta-tilt0.b)*.006, -.14, .3);
}
/* iPhones only give motion after a tap, so this runs from the open button */
function askMotion(){
 if(motionOn) return;
 const M = window.DeviceMotionEvent, O = window.DeviceOrientationEvent;
 const listen = () => { motionOn = true; addEventListener('devicemotion', onMotion); addEventListener('deviceorientation', onTilt); };
 if(M?.requestPermission){
  Promise.all([M.requestPermission(), O?.requestPermission?.() ?? 'granted']).then(r=>{ if(r[0]==='granted') listen(); }).catch(()=>{});
 } else listen();
}
$('sound').onclick = () => { const m = sound.toggle(); $('sound').textContent = m ? '🔇' : '♪'; $('sound').setAttribute('aria-label', m ? 'Pornește sunetul' : 'Oprește sunetul'); };

/* =================== camera =================== */
const cur = {pos:V(0,3,11), target:V(0,1.3,0), off:new THREE.Vector2()};
let drift = 0;
const view = () => ({w:stage.clientWidth||innerWidth, h:stage.clientHeight||innerHeight});
function pose(){
 const {w,h} = view(), a = w/h;
 if(phase==='inside' || phase==='card'){
  const d = a<1 ? 2.3 : 2.55, yaw = look.yaw + gyro.yaw + Math.sin(drift*.11)*.14, pitch = .045 + look.pitch + gyro.pitch;
  const target = V(0, a<1 ? 1.34 : 1.33, 0);
  return {target, pos:V(Math.sin(yaw)*Math.cos(pitch)*d, Math.sin(pitch)*d, Math.cos(yaw)*Math.cos(pitch)*d).add(target), fov:a<1?58:44, off:[0,0]};
 }
 const tan = .611;   /* visible height per unit of distance at 34 degrees */
 let dist = Math.max(6.9, 2.55/(tan*a)), ty = 1.34, off = [0,0];
 if(phase==='maker'){
  if(a>1 && w>=820) off = [208/w, 0];
  else { const form = $('maker').offsetHeight || h*.46, free = Math.max(.3, (h-form-h*.1)/h);
   dist = Math.max(2.6/(tan*free), 2.45/(tan*a)); off = [0, clamp(.5-(h*.11+(h-form-h*.11)/2)/h, 0, .3)]; }
 }
 if(phase==='shake' || phase==='snow') dist *= .95;
 return {target:V(0,ty,0), pos:V(0, ty+dist*.15, dist*.989), fov:34, off};
}
const nameWidth = () => { const {w,h} = view(); return clamp(2*Math.tan(THREE.MathUtils.degToRad(29))*(w/h)*2.3*.86, .7, 1.25); };

function resize(){
 const {w,h} = view();
 renderer.setPixelRatio(pr); renderer.setSize(w,h,false); composer.setPixelRatio(pr); composer.setSize(w,h);
 behind.setSize(Math.round(w*pr), Math.round(h*pr));
 glass.material.uniforms.res.value.set(Math.round(w*pr), Math.round(h*pr));
 camera.aspect = w/h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
new ResizeObserver(resize).observe(stage);

/* =================== the loop =================== */
const clock = new THREE.Clock();
let t = 0, frames = 0, since = 0;
const projected = V(0,0,0);
function frame(){
 const raw = Math.min(clock.getDelta(),.5), dt = Math.min(raw,.05);
 t += dt; drift += raw; timeU.value = t;

 /* slow phones get a lighter picture */
 frames++; since += raw;
 if(since>2.5){ if(!document.hidden && frames/since<30 && pr>1){ pr = Math.max(1, pr-.35); resize(); } frames = 0; since = 0; }

 /* the globe follows the hand on a spring */
 const before = {x:rigVel.x, y:rigVel.y};
 rigVel.x += ((rigGoal.x-rigPos.x)*120 - rigVel.x*11)*dt; rigVel.y += ((rigGoal.y-rigPos.y)*120 - rigVel.y*11)*dt;
 rigPos.addScaledVector(rigVel, dt);
 rigPos.x = clamp(rigPos.x,-.6,.6); rigPos.y = clamp(rigPos.y,-.08,.45);
 rigAcc.set(clamp((rigVel.x-before.x)/(dt||1),-40,40), clamp((rigVel.y-before.y)/(dt||1),-40,40));
 if(inside.visible) rig.position.set(0,0,0), rig.rotation.set(0,0,0);
 else {
  rig.position.set(rigPos.x, Math.max(0,rigPos.y), 0);
  rig.rotation.set(calm?0:rigVel.y*.012, calm?0:Math.sin(t*.22)*.09, calm?0:-rigVel.x*.035 + Math.sin(t*24)*agit*agit*.012);
  shadow.position.x = rigPos.x; shadow.material.opacity = 1 - clamp(rigPos.y*1.8,0,.7);
  stepSnow(dt, t);
 }
 agit = Math.max(0, agit - dt*.42);
 mixer?.update(raw);

 const glowGoal = lit ? 1 : 0;
 roomKey.intensity += ((lit?1.45:.55) - roomKey.intensity)*Math.min(1,dt*1.5);
 roomSky.intensity += ((lit?.9:.5) - roomSky.intensity)*Math.min(1,dt*1.5);
 inner.intensity += (glowGoal*.34 - inner.intensity)*Math.min(1,dt*2);
 spill.material.opacity += (glowGoal*.34 - spill.material.opacity)*Math.min(1,dt*1.5);
 spill.position.x = rigPos.x;
 lamps.forEach(([l,p],i)=>l.intensity = p*(1+Math.sin(t*5+i*2)*.08));

 if(nameCloud.visible && nameT<10){
  nameT += raw; const k = 1-Math.exp(-raw*Math.min(3.4, nameT*1.1));
  for(let j=0;j<NAME_N*3;j++) namePos[j] += (nameGoal[j]-namePos[j])*(calm?1:k);
  nameGeo.attributes.position.needsUpdate = true;
 }
 nameCloud.material.size = .0165*(1+Math.sin(t*2.2)*.07);

 /* sleigh: right to left, across the moon */
 {
  const k = (t%19)/12; sleigh.visible = k<1;
  const across = V(1,.06,.4).normalize();
  sleigh.position.copy(MOON).multiplyScalar(22).addScaledVector(across, 9-18*k); sleigh.position.y += 1.5 + Math.sin(k*9)*.25;
  sleigh.lookAt(0,1.4,2); sleigh.rotateY(Math.PI); sleigh.scale.setScalar(.95);
 }

 /* camera */
 const p = pose();
 if(dive){
  const k = ease(clamp((performance.now()-dive.start)/1500,0,1));
  cur.pos.copy(dive.from).lerp(V(0,1.66,2.05), calm?0:k*k); cur.target.copy(dive.look).lerp(V(0,1.45,0),k);
  camera.fov = dive.fov; cur.off.copy(dive.off).multiplyScalar(1-k);
  $('veil').style.opacity = clamp((k-.45)*2,0,1);
 } else {
  const f = 1-Math.exp(-raw*(phase==='inside'?1.8:3.2));
  cur.pos.lerp(p.pos,f); cur.target.lerp(p.target,f); camera.fov += (p.fov-camera.fov)*f;
  cur.off.x += (p.off[0]-cur.off.x)*f; cur.off.y += (p.off[1]-cur.off.y)*f;
 }
 const {w,h} = view();
 camera.setViewOffset(w,h, cur.off.x*w, cur.off.y*h, w,h);
 camera.position.copy(cur.pos); camera.lookAt(cur.target); camera.updateMatrixWorld();
 pxU.value = h*pr/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));

 if(glass.visible){
  projected.copy(CENTER).applyMatrix4(rig.matrixWorld).project(camera);
  glass.material.uniforms.center.value.set(projected.x*.5+.5, projected.y*.5+.5);
  glass.visible = false; renderer.setRenderTarget(behind); renderer.render(scene,camera); renderer.setRenderTarget(null); glass.visible = true;
 }
 composer.render();
}

/* =================== start =================== */
addEventListener('hashchange', ()=>location.reload());
addEventListener('keydown', e=>{ if(phase==='inside' && (e.key===' ' || e.key==='Enter') && e.target===document.body) hurry(); });
(async()=>{
 const shared = decode(location.hash.slice(1));
 try{
  const fonts = Promise.all(['700 80px Caveat','500 40px Caveat','600 30px "Cormorant Garamond"'].map(f=>document.fonts.load(f,'ăâîșțĂÂÎȘȚ')));
  await Promise.all([loadModel(), Promise.race([fonts, new Promise(r=>setTimeout(r,3000))])]);
 }catch(e){
  console.error(e); window.__ready = true;
  words(P('Globul nu s-a încărcat. Verifică internetul și reîncarcă pagina.','soft')); return;
 }
 ready = true; window.__ready = true;
 if(shared) card = shared; else { try{ card = clean(JSON.parse(localStorage.getItem(DRAFT))); }catch{ card = clean({}); } }
 resize();
 shared ? arrive() : maker();
 const p = pose(); cur.pos.copy(p.pos).multiplyScalar(1.25); cur.target.copy(p.target); cur.off.set(...p.off); camera.fov = p.fov;
 renderer.setAnimationLoop(frame);
})();
