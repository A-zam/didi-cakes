import * as THREE from 'three';
import { WALLS, STONE } from './config.js';
import { ss, clamp, mix, TAU } from './geo.js';
import { makePost } from './post.js';
import { sunlit } from './light.js';
import { SUN, PROFILE, makeSun, flat } from './world.js';
import { W, ROWS, R, CORNER, FILL, V1, V2, KINDS, MOST } from './dough.js';

// What the playground looks like: the same wall, window, stand and paper as the site, and one cake that is really lit, because here it turns.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = (h) => new THREE.Color(h), f = (x) => x.toFixed(5), COL = WALLS.map(flat), hash = (n) => { const x = Math.sin(n * 91.7 + 4.1) * 43758.5453; return x - Math.floor(x); };
const CREAM = ['#f4e9d6', '#c39c74', '#c08a90', '#ecd7a0'].map(C), GLAZE = ['#34190f', '#8e4d1b'].map(C), CRUMB = ['#e9cb95', '#4b2819'].map(C), CRUST = [['#f1e0ba', '#d6ab6c', '#9c6536', '#372014'], ['#80523a', '#54301f', '#351b11', '#160c09']].map((l) => l.map(C));
const crust = (kind, b, out) => { const l = CRUST[kind], k = clamp(b) * 3, i = Math.min(2, Math.floor(k)); return out.copy(l[i]).lerp(l[i + 1], k - i); };

const SHAPE = /* glsl */`uniform sampler2D kSkin; uniform vec4 kShape; uniform vec3 kCut; uniform float kTh,kOn;
  vec4 kLine(float v,out float dv){ float H=kShape.x; if(v<${f(V1)}){ dv=(H-${f(CORNER)})/${f(V1)}; return vec4(${f(R)},v*dv,1.,0.); }
    if(v<${f(V2)}){ float a=(v-${f(V1)})/${f(V2 - V1)}*1.5707963; dv=${f(CORNER * Math.PI / 2 / (V2 - V1))}; return vec4(${f(R - CORNER)}+${f(CORNER)}*cos(a),H-${f(CORNER)}+${f(CORNER)}*sin(a),cos(a),sin(a)); }
    float k=(v-${f(V2)})/${f(1 - V2)}; dv=${f((R - CORNER) / (1 - V2))}; return vec4((1.-k)*${f(R - CORNER)},H,0.,1.); }
  float kThick(vec2 p){ return dot(texture2D(kSkin,p).rgb,vec3(1.))*kOn; }
  float kDome(float r){ float q=r/${f(R)}; return kShape.w*(1.-q*q); }`;
const VERT = `attribute float kT; varying vec2 vK; varying vec3 vC; ${SHAPE}`, NORMAL = 'float kDv; vec4 kL=kLine(position.y,kDv); float kA=position.x*6.2831853+kTh; vec3 objectNormal=vec3(sin(kA)*kL.z,kL.w,cos(kA)*kL.z);';
const POINT = 'float kH=kThick(vec2(kA/6.2831853,position.y)); vec2 kP=(kL.xy+kL.zw*kH+vec2(0.,kL.w*kDome(kL.x)))*kT; vec3 transformed=vec3(sin(kA)*kP.x,kP.y,cos(kA)*kP.x); vK=vec2(kA/6.2831853,position.y); vC=vec3(kP,kA);';
const CLIP = 'if(kCut.y>0.){ float kd=abs(mod(vC.z-kCut.x+3.14159265,6.2831853)-3.14159265); if(kCut.z>.5? kd>kCut.y : kd<kCut.y) discard; }';
const PAINT = /* glsl */`uniform sampler2D kCrumbs; uniform vec3 kCream,kGlaze,kCrumb,kCrust; uniform float kRaw,kWet; uniform mat3 normalMatrix; varying vec2 vK; varying vec3 vC; ${SHAPE}
  vec3 kN; float kRough;
  float kBand(float y,out float edge){ float yy=y/kShape.x*kShape.z, p=mod(yy,kShape.y+${f(FILL)}); edge=min(p,kShape.y-p); return smoothstep(-.006,.006,p-kShape.y)*step(yy,kShape.z-.02); }`;
const SHELL = /* glsl */`{ ${CLIP} vec2 p=vK, e=vec2(1./${W}.,1./${ROWS}.); float dv; vec4 L=kLine(p.y,dv); vec3 s=texture2D(kSkin,p).rgb*kOn; float r=max(L.x,.16);
    float gx=(kThick(p+vec2(e.x,0.))-kThick(p-vec2(e.x,0.)))/(2.*e.x*6.2831853*r), gy=(kThick(p+vec2(0.,e.y))-kThick(p-vec2(0.,e.y)))/(2.*e.y*dv); gx*=smoothstep(.04,.3,L.x);
    vec2 q=L.w<.5? vec2(vC.z*${f(R)},vC.y) : vec2(sin(vC.z),cos(vC.z))*vC.x; q*=.66; vec4 cr=texture2D(kCrumbs,q); vec2 cb=vec2(0.);
    float edge, fill=kBand(vC.y,edge)*(1.-L.w), cov=smoothstep(.012,.03,s.g+(cr.r-.6)*.02), gl=smoothstep(.004,.010,s.b), bare=(1.-cov)*(1.-gl); if(bare>.02) cb=vec2(texture2D(kCrumbs,q+vec2(.0022,0.)).r,texture2D(kCrumbs,q+vec2(0.,.0022)).r)-cr.r;
    float out1=mix(.42+.4*exp(-max(edge,0.)/.02),1.,max(kRaw,L.w)); vec3 sponge=mix(kCrumb,kCrust,out1)*(.62+.42*cr.r)*(.78+.44*cr.g), wet=mix(kCrust,kCrust*1.08,cr.g); sponge=mix(sponge,wet,kWet);
    float wide=(kThick(p+vec2(e.x*5.,e.y*5.))+kThick(p-vec2(e.x*5.,e.y*5.)))*.5, hollow=clamp(1.+(s.r+s.g+s.b-wide)*7.,.62,1.08);
    diffuseColor.rgb=mix(mix(sponge,kCream*(.94+.06*cr.g),cov),kGlaze,gl)*hollow; float foot=smoothstep(-.02,.22,vC.y); diffuseColor.rgb*=mix(.62,1.,foot);
    kRough=mix(mix(mix(.95,.45,kWet),.52,cov),.15,gl);
    vec3 T=vec3(cos(vC.z),0.,-sin(vC.z)), U=vec3(-L.w*sin(vC.z),L.z,-L.w*cos(vC.z)), B=vec3(sin(vC.z)*L.z,L.w,cos(vC.z)*L.z); B.xz+=vec2(sin(vC.z),cos(vC.z))*(L.w*2.*kShape.w*L.x/${f(R * R)});
    vec3 n=B-T*gx-U*gy; if(L.w<.5) n-=(T*cb.x+vec3(0.,1.,0.)*cb.y)*1.7*bare*(1.-kWet); else n-=vec3(cb.x,0.,cb.y)*1.5*bare*(1.-kWet); kN=normalize(n); }`;
// a cut through the cake: sponge, cream, sponge, cream, sponge, and whatever was spread and poured outside
const FACE = /* glsl */`{ float dv; vec4 L=kLine(vK.y,dv); vec3 s=texture2D(kSkin,vK).rgb; float r=vC.x,y=vC.y,edge; vec2 q=vec2(r+vC.z*3.,y)*.62; vec4 cr=texture2D(kCrumbs,q); vec2 cb=vec2(texture2D(kCrumbs,q+vec2(.0022,0.)).r,texture2D(kCrumbs,q+vec2(0.,.0022)).r)-cr.r;
    float fill=kBand(y+(cr.g-.5)*.022,edge), out1=max(r-${f(R)},y-kShape.x)-s.r, cov=max(fill,smoothstep(-.004,.006,out1)), gl=smoothstep(-.003,.003,out1-s.g)*step(.004,s.b), skin=exp(-max(edge,0.)/.014)*.7+exp(-max(y,0.)/.02)*.6+exp(-max(${f(R)}-r,0.)/.02)*.6;
    vec3 sponge=mix(kCrumb,kCrust,clamp(skin,0.,.85))*(.45+.62*cr.r)*(.82+.36*cr.g); diffuseColor.rgb=mix(mix(sponge,kCream*.97,cov),kGlaze,gl)*mix(.7,1.,smoothstep(0.,.16,y)); kRough=mix(.95,.5,cov);
    vec3 T=vec3(sin(vC.z),0.,cos(vC.z)); kN=normalize(vec3(cos(vC.z),0.,-sin(vC.z))*kSide-(T*cb.x+vec3(0.,1.,0.)*cb.y)*2.6*(1.-cov)); }`;

const K = THREE.ShaderChunk, i0 = K.shadowmap_pars_fragment.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), i1 = K.shadowmap_pars_fragment.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
if (i0 > 0 && i1 > i0) K.shadowmap_pars_fragment = `${K.shadowmap_pars_fragment.slice(0, i0)}#if defined( SHADOWMAP_TYPE_PCF )
  { float a0=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), sum=0.; vec2 texel=shadowRadius/shadowMapSize; for(int i=0;i<9;i++){ float r=sqrt((float(i)+.5)/9.), a=a0+float(i)*2.3999632; sum+=texture2DCompare(shadowMap,shadowCoord.xy+vec2(cos(a),sin(a))*r*texel,shadowCoord.z); } shadow=sum/9.; }
${K.shadowmap_pars_fragment.slice(i1)}`;

// two things the kitchen has and the photographs of fruit do not: a dark cookie with cream in it, and chopped pistachio
const tint = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color(); for (let i = 0; i < p.count; i++) { f(k, i, p); c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
function cookie() { const g = new THREE.LatheGeometry([[0, 0], [0.15, 0], [0.17, 0.012], [0.17, 0.04], [0.155, 0.045], [0.155, 0.075], [0.17, 0.08], [0.17, 0.108], [0.15, 0.12], [0.11, 0.122], [0.1, 0.112], [0, 0.112]].map(([r, y]) => new THREE.Vector2(r, y)), 32); return tint(g, (k, i, p) => { const y = p.getY(i), r = Math.hypot(p.getX(i), p.getZ(i)); y > 0.043 && y < 0.077 && r < 0.16 && r > 0.12 ? k.set('#efe3cf') : k.set('#2a1a13').multiplyScalar(0.85 + 0.3 * hash(i)); }); }
function pistachio() { const parts = [], N = 6; for (let j = 0; j < N; j++) { const g = new THREE.IcosahedronGeometry(0.03 + 0.016 * hash(j + 3), 0), a = j * 2.4, r = 0.055 * Math.sqrt(j); g.scale(1, 0.7, 1 + 0.5 * hash(j + 9)); g.rotateY(j); g.translate(Math.cos(a) * r, 0.02, Math.sin(a) * r); parts.push(g); }
  const n = parts[0].attributes.position.count, P = new Float32Array(N * n * 3), Nn = new Float32Array(N * n * 3); parts.forEach((g, j) => { P.set(g.attributes.position.array, j * n * 3); Nn.set(g.attributes.normal.array, j * n * 3); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); return tint(g, (k, i) => k.set(hash(Math.floor(i / 3)) > 0.3 ? '#8f9c55' : '#b9a36c')); }

export async function makeOven(canvas, { calm, again, V0 }) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const loader = new THREE.TextureLoader(), T = {}, pic = async (k, srgb) => { const t = T[k] = await again(() => loader.loadAsync(`assets/${k}.webp${V0}`)); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; };
  const [map, bin] = await Promise.all([again(() => fetch(`assets/toppings.json${V0}`).then((r) => r.json())), again(() => fetch(`assets/toppings.bin${V0}`).then((r) => r.arrayBuffer())), pic('stone'), pic('plaster'), pic('window'), pic('crumb'), pic('paper', true)]);
  for (const k of ['stone', 'plaster', 'crumb']) T[k].wrapS = T[k].wrapT = THREE.RepeatWrapping; T.window.generateMipmaps = false; T.window.minFilter = THREE.LinearFilter;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60), post = makePost(renderer, scene, camera), sun = makeSun(T.window);

  // ----- the wall, with the moon that is also the oven -----
  const wall = { uPlaster: { value: T.plaster }, uC0: { value: COL[1].clone() }, uC1: { value: COL[2].clone() }, uHalf: { value: new THREE.Vector2(1, 1) }, uDisc: { value: V() }, uHot: { value: 0 }, ...sun };
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: wall, depthTest: false, depthWrite: false, vertexShader: 'uniform vec2 uHalf; varying vec2 vP; void main(){ vP=position.xy*uHalf; gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader: `${SUN} uniform sampler2D uPlaster; uniform vec3 uC0,uC1,uDisc; uniform float uHot; varying vec2 vP; void main(){ vec2 q=vP*.55; float g=1.+(textureLod(uPlaster,q,1.).r-.5)*.17+(textureLod(uPlaster,q*.37+.3,0.).r-.5)*.15, a=length(vP-uDisc.xy)-uDisc.z, w=fwidth(a)*.8, in1=smoothstep(w,-w,a);
      float sh=smoothstep(.16,0.,-a/max(uDisc.z,.01))*smoothstep(-.1,.9,dot(vP-uDisc.xy,normalize(vec2(-.75,1.)))/max(uDisc.z,.01)); vec3 hot=mix(vec3(.20,.062,.022),vec3(.50,.185,.058),smoothstep(0.,-.32,a+.06*sin(uNow*1.7)*uHot));
      vec3 col=mix(uC0*(1.-.42*uHot)+vec3(.42,.17,.06)*uHot*(.22*exp(-max(a,0.)*7.)+.08*exp(-max(a,0.)*2.)),mix(uC1*(1.-.13*sh),hot,uHot),in1); g*=1.+.13*(dot(vP,vec2(-.62,.75))+.05)-.16*dot(vP,vP);
      vec4 b=beam(vP,1.); gl_FragColor=vec4(col*g*mix(b.rgb,vec3(1.),in1*.7),1.); }` }));
  back.renderOrder = -10; back.frustumCulled = false; scene.add(back);

  // ----- the light: one big soft window on the left, as in her photos -----
  const box = new THREE.Scene(), glow = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); box.add(m); };
  box.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 vD; void main(){ gl_FragColor=vec4(mix(vec3(.20,.17,.14),vec3(.40,.385,.36),smoothstep(-.4,.8,vD.y)),1.); }' })));
  glow(5.5, 7, -8.5, 6.5, 3.5, '#fff3e0', 6.5); glow(5.5, .25, -8.3, 6.3, 3.4, '#000000', 1); glow(5, 6, 9, 3, 5, '#f3e6d6', .55);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(box, 0.02).texture; scene.environmentIntensity = 0.95; pm.dispose();
  const key = new THREE.DirectionalLight('#fff0dc', 1.9); key.position.set(-5.2, 6.6, 3.4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 2, far: 16 }); key.shadow.radius = 4.5; key.shadow.normalBias = 0.035; key.shadow.bias = -0.0006; scene.add(key, key.target);

  // ----- the stand -----
  const rig = new THREE.Group(), turn = new THREE.Group(); rig.add(turn); scene.add(rig); const su = { kPaper: { value: T.paper }, kFoot: { value: new THREE.Vector2(0, 1) }, kUnder: { value: 1 }, kLeg: { value: 1 } };
  const stone = new THREE.MeshStandardMaterial({ color: C(STONE), roughness: 0.82, transparent: true }); stone.onBeforeCompile = (s) => { Object.assign(s.uniforms, su, { kStone: { value: T.stone } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vS; uniform sampler2D kPaper,kStone; uniform vec2 kFoot; uniform float kUnder,kLeg; vec4 kSheet(vec2 q){ q=vec2(.99*q.x-.14*q.y,-.14*q.x-.99*q.y)/4.4+.5; return texture2D(kPaper,q)*step(abs(q.x-.5),.5)*step(abs(q.y-.5),.5); }`)
      .replace('#include <map_fragment>', `diffuseColor.a*=smoothstep(kFoot.x,kFoot.y,gl_FragCoord.y); if(vS.y<-.456) diffuseColor.a*=kLeg; if(diffuseColor.a<.01) discard; float kr=length(vS.xz); vec3 kst=vS.y>-.02? texture2D(kStone,vS.xz*.085).rgb : texture2D(kStone,vec2(vS.y*.13,atan(vS.x,vS.z)*.3183)).rgb; diffuseColor.rgb*=kst/.7059;
        if(vS.y>-.42){ vec2 q=vS.xz+normalize(vS.xz+1e-5)*max(0.,-vS.y); vec4 t=kSheet(q); diffuseColor.rgb*=1.-.16*kSheet(q+vec2(-.035,-.045)).a*(1.-t.a); diffuseColor.rgb=mix(diffuseColor.rgb,t.rgb/max(t.a,.01),t.a); }
        if(vS.y>-.02) diffuseColor.rgb*=1.-kUnder*(.55*exp(-max(kr-1.52,0.)/.07)+.24*exp(-max(kr-1.52,0.)/.34)); else diffuseColor.rgb*=mix(1.,.55+.45*smoothstep(-.5,-1.9,vS.y),step(vS.y,-.456));`); };
  const plate = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), ...PROFILE.slice(0, 15).map(([r, y]) => new THREE.Vector2(r, y))].reverse(), 128), stone); plate.receiveShadow = true; turn.add(plate);

  // ----- the cake -----
  const linear = false, px = linear ? new Float32Array(W * ROWS * 4) : new Uint16Array(W * ROWS * 4), skin = new THREE.DataTexture(px, W, ROWS, THREE.RGBAFormat, linear ? THREE.FloatType : THREE.HalfFloatType); skin.wrapS = THREE.RepeatWrapping; skin.minFilter = skin.magFilter = THREE.LinearFilter;
  const cu = { kSkin: { value: skin }, kShape: { value: new THREE.Vector4(1.6, 0.46, 1.6, 0) }, kOn: { value: 1 }, kRaw: { value: 0 }, kWet: { value: 0 }, kCrumbs: { value: T.crumb }, kCream: { value: C(0) }, kGlaze: { value: C(0) }, kCrumb: { value: C(0) }, kCrust: { value: C(0) } }, center = { value: 0 };
  const sheet = (nx, ny, face) => { const P = [], K = [], I = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { P.push(face ? 0 : i / nx, face ? i / nx : j / ny, 0); K.push(face ? j / ny : 1); if (i < nx && j < ny) { const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('kT', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); return g; };
  function dress(own, face) {
    const u = { ...cu, ...own }, m = new THREE.MeshStandardMaterial({ side: face ? THREE.DoubleSide : THREE.FrontSide }); m.onBeforeCompile = (s) => { sunlit(s); Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <beginnormal_vertex>', NORMAL).replace('#include <begin_vertex>', POINT);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PAINT}${face ? 'uniform float kSide;' : ''}`).replace('#include <map_fragment>', face ? FACE : SHELL).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=kRough;').replace('#include <normal_fragment_maps>', 'normal=normalize(normalMatrix*kN);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*.045;'); };
    m.customProgramCacheKey = () => face ? 'face' : 'shell'; const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <begin_vertex>', `${NORMAL}${POINT}`); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vK; varying vec3 vC; uniform vec3 kCut;`).replace('#include <map_fragment>', CLIP); }; d.customProgramCacheKey = () => 'cakedepth'; return { m, d };
  }
  const body = new THREE.Group(), slice = new THREE.Group(); turn.add(body, slice); const shellG = sheet(256, 120), lowG = sheet(80, 44), faceG = sheet(100, 24, true), faces = [], cuts = [], unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  for (const [part, g] of [body, slice].entries()) {
    const kCut = { value: V(0, 0, part) }; cuts.push(kCut); const { m, d } = dress({ kCut, kTh: { value: 0 } }), shell = new THREE.Mesh(shellG, m), low = new THREE.Mesh(lowG, unseen); low.customDepthMaterial = d; low.castShadow = shell.receiveShadow = true; shell.frustumCulled = low.frustumCulled = false; g.add(shell, low);
    for (const side of [-1, 1]) { const kTh = { value: 0 }, own = dress({ kCut: { value: V() }, kTh, kSide: { value: part ? side : -side } }, true), q = new THREE.Mesh(faceG, own.m); q.customDepthMaterial = own.d; q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.visible = false; g.add(q); faces.push({ q, kTh, side }); }
  }
  slice.visible = false;
  const tin = new THREE.Mesh(new THREE.LatheGeometry([[1.545, 0.02], [1.56, 0.7], [1.6, 0.72], [1.605, 0.7], [1.585, 0.69], [1.575, 0.0]].map(([r, y]) => new THREE.Vector2(r, y)), 96), new THREE.MeshStandardMaterial({ color: '#8d867c', metalness: 0.7, roughness: 0.46, side: THREE.DoubleSide, transparent: true })); tin.castShadow = tin.receiveShadow = true; turn.add(tin);

  // ----- what goes on top -----
  const look = { strawberry: { roughness: 0.27 }, raspberry: { roughness: 0.36 }, blueberry: { roughness: 0.62, sheen: 0.7, sheenColor: C('#8b96b8'), sheenRoughness: 0.5 }, walnut: { roughness: 0.7 }, mint: { roughness: 0.55, side: THREE.DoubleSide }, chocolate: { roughness: 0.38 }, cookie: { roughness: 0.8 }, pistachio: { roughness: 0.75 } };
  const own = { cookie: cookie(), pistachio: pistachio() };
  const heaps = KINDS.map((k) => { if (own[k]) return heap(own[k], k); const m = map[k], g = new THREE.BufferGeometry(), q = new Uint16Array(bin, m.at, m.verts * 3), P = new Float32Array(m.verts * 3), c8 = new Uint8Array(bin, m.c, m.verts * 4), K = new Float32Array(m.verts * 3), n8 = new Int8Array(bin, m.n, m.verts * 4);
    for (let i = 0; i < P.length; i++) { const a = i % 3; P[i] = m.lo[a] + (m.hi[a] - m.lo[a]) * q[i] / 65535; } for (let i = 0; i < m.verts; i++) for (let a = 0; a < 3; a++) K[i * 3 + a] = (c8[i * 4 + a] / 255) ** 2.2;
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(n8, 4), 3, 0, true)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, m.i, m.tris), 1));
    return heap(g, k); });
  function heap(g, k) { const m = new (look[k].sheen ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ vertexColors: true, ...look[k] }); m.onBeforeCompile = sunlit; m.customProgramCacheKey = () => 'heap'; const h = new THREE.InstancedMesh(g, m, MOST + 1); h.castShadow = h.receiveShadow = true; h.frustumCulled = false; h.count = 0; turn.add(h); return h; }

  // ----- the tools -----
  const steel = new THREE.MeshStandardMaterial({ color: '#b9b2a8', metalness: 0.95, roughness: 0.24 }), wood = new THREE.MeshStandardMaterial({ color: '#6b432a', roughness: 0.55 }), knife = new THREE.Group(), blade = new THREE.Shape(); blade.moveTo(-0.1, 0.02).lineTo(-0.115, 0.85).quadraticCurveTo(-0.115, 1.0, -0.03, 1.04).lineTo(0.03, 1.04).quadraticCurveTo(0.115, 1.0, 0.115, 0.85).lineTo(0.1, 0.02).quadraticCurveTo(0, -0.07, -0.1, 0.02);
  const bm = new THREE.Mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.008, bevelSize: 0.005, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 10 }), steel), neck = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.3, 14), steel), grip = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.05, 0.005], [0.064, 0.08], [0.056, 0.3], [0.07, 0.65], [0.062, 0.86], [0.03, 0.92], [0, 0.925]].map(([r, y]) => new THREE.Vector2(r, y)), 28), wood);
  neck.position.y = 1.13; grip.position.y = 1.26; grip.scale.z = 0.75; knife.add(bm, neck, grip); for (const m of [bm, neck, grip]) m.castShadow = true; knife.visible = false; rig.add(knife);
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.62, 1, 20, 12), new THREE.MeshStandardMaterial({ roughness: 0.15 })); jet.visible = false; jet.castShadow = true; rig.add(jet);

  // ----- drawing -----
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), a = V(), b = V(), c = V(), S = V(), Y = V(0, 1, 0), ray = new THREE.Raycaster(), eye = { pitch: 0.42, near: 1, up: 0, right: 0, y: 0.72 }; let half = 1, quality = 1, size = [1, 1], laid = '';
  const view = {
    renderer, scene, camera, post, sun, wall, rig, turn, plate, su, body, slice, heaps, T, tin, cu, eye, knife, jet, key, COL,
    resize(w, h, q) {
      size = [w, h]; quality = q; const n = q < 0.9 ? 2 : 4; for (const t of [post.composer.renderTarget1, post.composer.renderTarget2]) if (t.samples !== n) { t.samples = n; t.dispose(); } renderer.setPixelRatio(q); renderer.setSize(w, h, false); post.composer.setPixelRatio(q); post.composer.setSize(w, h); camera.aspect = w / h; camera.fov = mix(44, 34, ss(0.6, 1.2, camera.aspect)); half = Math.tan(camera.fov * Math.PI / 360); wall.uHalf.value.set(half * camera.aspect, half);
      const tall = camera.aspect < 0.9; sun.uAt.value.set(tall ? 0.02 : half * camera.aspect * 0.5, half * 0.12, half * (tall ? 2.1 : 2.75));
    },
    load(cake) { const { B, C: K, G } = cake, h = THREE.DataUtils.toHalfFloat; if (linear) for (let i = 0, j = 0; i < B.length; i++, j += 4) { px[j] = B[i]; px[j + 1] = K[i]; px[j + 2] = G[i]; } else for (let i = 0, j = 0; i < B.length; i++, j += 4) { px[j] = h(B[i]); px[j + 1] = h(K[i]); px[j + 2] = h(G[i]); } skin.needsUpdate = true; cake.dirty = false; },
    colours(cake, bake = cake.baked) { cu.kCream.value.copy(CREAM[cake.creamKind]);  cu.kGlaze.value.copy(GLAZE[cake.glazeKind]); jet.material.color.copy(GLAZE[cake.glazeKind]); cu.kCrumb.value.copy(CRUMB[cake.flavour]); crust(cake.flavour, bake, cu.kCrust.value); },
    // where the pointer touches the cake: the angle on the cake, the place along its outline, and the point in the room
    hit(x, y, H, loose) {
      ray.setFromCamera(a.set(x, y, 0), view.cam); ray.ray.applyMatrix4(M.copy(rig.matrixWorld).invert()); const o = ray.ray.origin, d = ray.ray.direction, rr = R + 0.06, A = d.x * d.x + d.z * d.z, Bq = o.x * d.x + o.z * d.z, D = Bq * Bq - A * (o.x * o.x + o.z * o.z - rr * rr), top = (H + 0.06 - o.y) / d.y; let p = null, up = false;
      if (top > 0) { b.copy(o).addScaledVector(d, top); if (Math.hypot(b.x, b.z) <= rr) { p = b; up = true; } } if (!p && D > 0) { b.copy(o).addScaledVector(d, (-Bq - Math.sqrt(D)) / A); if (b.y >= -0.02 && b.y <= H + 0.06) p = b; }
      if (!p && loose) { b.copy(o).addScaledVector(d, -Bq / A); const l = Math.hypot(b.x, b.z); if (l > rr) { b.x *= rr / l; b.z *= rr / l; } if (b.y > H) up = l < rr * 0.98; b.y = clamp(b.y, 0, H); p = b; } if (!p) return null;
      const r = Math.hypot(p.x, p.z), side = H - CORNER, s = up && r < R - CORNER ? side + CORNER * Math.PI / 2 + R - CORNER - r : up ? side + CORNER * Math.PI / 2 * clamp((R - r) / CORNER) : Math.min(p.y, side); return { th: Math.atan2(p.x, p.z) - turn.rotation.y, s, up, P: p.clone(), N: up ? V(0, 1, 0) : V(p.x / r, 0, p.z / r) };
    },
    // where something lies on the cake: kept in the cake's own space
    lay(cake, now, ghost, off) {   // only when something moved: sending it again costs time on small graphics chips
      const moving = ghost || off || cake.tops.some((t) => now - (t.at ?? -9) < 0.35), key = moving ? NaN : `${cake.tops.length},${cake.tops.at(-1)?.n},${cake.tops.at(-1)?.x}`; if (key === laid) return; laid = key;
      const n = KINDS.map(() => 0), put = (t, lift, grow) => { const h = heaps[t.kind], k = KINDS[t.kind]; Q.setFromUnitVectors(Y, a.set(Math.sin(t.th) * t.nr, t.ny, Math.cos(t.th) * t.nr).normalize()); const yaw = hash(t.n + 5) * TAU, tilt = (k === 'strawberry' ? 0.5 : k === 'chocolate' ? 0.35 : k === 'raspberry' ? 0.5 : 0.18) * (hash(t.n + 60) - (k === 'strawberry' ? 0 : 0.5));
          Q.multiply(Q2.setFromEuler(E.set(tilt, yaw, 0, 'YXZ'))); b.set(t.x, t.y - (k === 'chocolate' ? 0.04 : 0.012), t.z).addScaledVector(a, lift); if (off && t.cut) b.add(off); const z = (0.9 + 0.2 * hash(t.n + 33)) * (k === 'strawberry' ? 1.22 : k === 'raspberry' ? 0.92 : 1) * grow; h.setMatrixAt(n[t.kind]++, M.compose(b, Q, S.set(z, z, z))); };
      for (const t of cake.tops) { const k = clamp((now - (t.at ?? -9)) / 0.26); put(t, (1 - k * k) * 0.8, 1); } if (ghost) put(ghost, 0.16, 1); heaps.forEach((h, i) => { h.count = n[i]; h.instanceMatrix.needsUpdate = true; });
    },
    cut(angle, wide, out) { const on = wide > 0; cuts[0].value.set(angle, wide, 0); cuts[1].value.set(angle, wide, 1); slice.visible = on; center.value = angle; faces.forEach((o) => { o.q.visible = on; o.kTh.value = angle + o.side * wide; }); slice.position.set(Math.sin(angle) * out, 0, Math.cos(angle) * out); return slice.position; },
    hold(h, dt, down) {   // the palette knife follows the hand; its flat side meets the cake
      knife.visible = !!h; if (!h) return; const k = 1 - Math.exp(-dt * 18); if (h.up) { a.set(0.80, 0.30, 0.55).normalize(); b.set(-0.25, 1, -0.18); } else { a.set(h.N.z * 0.06 + 0.05, 1, 0.12).normalize(); b.copy(h.N).addScaledVector(c.set(h.N.z, 0, -h.N.x), 0.55); }
      c.crossVectors(a, b).normalize(); b.crossVectors(c, a).normalize(); M.makeBasis(c, a, b); Q.setFromRotationMatrix(M); knife.quaternion.slerp(Q, k); c.copy(h.P).addScaledVector(a, -0.42).addScaledVector(h.N, down ? 0.05 : 0.22); if (!h.up) c.y = Math.max(c.y, 0.03); knife.position.lerp(c, knife.fresh ? 1 : k); knife.fresh = false;
    },
    stream(h, time) { jet.visible = !!h; if (!h) return; const top = view.spout, y = h.P.y - 0.02, w = 0.036 * (1 + 0.12 * Math.sin(time * 23)); jet.scale.set(w, top - y, w); jet.position.set(h.P.x, (top + y) / 2, h.P.z); },
    draw(dt, time, words) {
      const [w, h] = size, tall = camera.aspect < 0.9, d = Math.max(tall ? 9.4 : 8.8, 2.62 / (half * camera.aspect)) * eye.near; camera.position.set(0, eye.y + Math.sin(eye.pitch) * d, Math.cos(eye.pitch) * d); camera.lookAt(0, eye.y, 0); if (eye.right > 0.5 || Math.abs(eye.up) > 0.5) camera.setViewOffset(w, h, eye.right / 2, eye.up / 2, w, h); else { if (camera.view) camera.view.enabled = false; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
      a.set(0, 1.05, 0).project(camera); wall.uDisc.value.set(a.x * half * camera.aspect, a.y * half, 0); wall.uDisc.value.z = view.disc >= 1 ? 9 : mix(Math.min(half * 0.62, half * camera.aspect * 0.86), half * 4, view.disc); sun.uNow.value = calm ? 3 : time;
      su.kLeg.value = tall ? 1 : 0; const H = h * quality, low = clamp(eye.up / h, 0, 0.6); su.kFoot.value.set(H * Math.max(tall ? 0.05 : -0.05, low * 0.9), H * Math.max(tall ? 0.24 : 0.09, low + 0.08)); post.u.uTime.value = time; post.u.uWarp.value = 0; post.composer.render(dt);
    },
    disc: 0, spout: 5.2, cam: camera, get half() { return half; }, get size() { return size; }, get quality() { return quality; }, su,
  };
  return view;
}
