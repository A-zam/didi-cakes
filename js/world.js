import * as THREE from 'three';
import { WALLS, STONE, INK, PAPER, BRASS, LIGHT, STOPS, FINALE, LOOP } from './config.js';
import { tone } from './glsl.js';
import { ss, mix, TAU } from './geo.js';
import { face, L, N as COUNT, STEP, DROP, EARLY, LAST, ride } from './coil.js';

// The lens bends bright values a little; undo that here so brand colours land exactly.
const unbend = (x) => x < 0.7 ? x : 0.7 - 0.6 * Math.log(1 - Math.min(0.985, (x - 0.7) / 0.6));
export const flat = (hex) => { const c = new THREE.Color(hex); return c.setRGB(unbend(c.r), unbend(c.g), unbend(c.b)); };
const V = () => new THREE.Vector3(), COL = [...WALLS, WALLS[0], WALLS[0]].map(flat), DAY = [...LIGHT, LIGHT[0]].map((h) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace));

// ---------- the light: a window with a branch in front of it, falling on the wall ----------
// Red is the panes, green the near leaves, blue the far ones. There is one patch of light at every stop; the leaves move a little.
export const makeSun = (tex) => ({ uWin: { value: tex }, uSun: { value: new THREE.Vector3(1, 1, 1) }, uLit: { value: 0 }, uShade: { value: 0 }, uNow: { value: 0 }, uShift: { value: 0 }, uAt: { value: new THREE.Vector3() } });
export const SUN = /* glsl */`uniform sampler2D uWin; uniform vec3 uSun,uAt; uniform float uLit,uShade,uNow,uShift;
  vec2 wrap(float a){ a=(a+uShift)/${STEP.toFixed(6)}; a-=floor(a+.5); return vec2(tan(a*${STEP.toFixed(6)}),smoothstep(.5,.42,abs(a))); }
  vec4 beam(vec2 p,float edge){ vec2 q=(p-uAt.xy)/uAt.z+.5; vec2 s=vec2(sin(uNow*.7+q.y*3.),cos(uNow*.53+q.x*4.))*.5+vec2(sin(uNow*1.9+q.y*7.),sin(uNow*1.6))*.14;
    float win=texture2D(uWin,q).r, near=texture2D(uWin,q+s*.012*(1.2-q.y)).g, far=texture2D(uWin,q+s.yx*.016).b; vec2 e=smoothstep(.5,.47,abs(q-.5)); float l=edge*win*e.x*e.y*(1.-.82*near)*(1.-.6*far);
    return vec4(vec3(1.-uShade)+uSun*(uLit*l),l); }`;
// flour in the air: it only shows where the light falls
export function makeFlour(scene, sun, n) {
  const g = new THREE.BufferGeometry(), P = new Float32Array(n * 3); for (let i = 0; i < P.length; i++) P[i] = Math.abs(Math.sin(i * 78.233 + 1.7) * 43758.5453) % 1; g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const u = { ...sun, uPx: { value: 1 }, uA: { value: 0 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `${SUN} uniform float uPx; varying float vA; void main(){ vec3 B=vec3(16.,12.,16.), p=position*B+vec3(sin(uNow*.11+position.y*40.)*.7,uNow*-.05+sin(uNow*.17+position.x*50.)*.3,cos(uNow*.09+position.z*30.)*.7);
      p=mod(p-cameraPosition+B*.5,B)-B*.5+cameraPosition; vec4 v=viewMatrix*vec4(p,1.); float d=-v.z, l=beam(vec2(-v.x,v.y)/max(d,.1),1.).a, z=fract(position.x*97.); vA=(.18+.82*l)*smoothstep(2.2,4.2,d)*smoothstep(8.,5.5,d)*(.35+.65*z); gl_Position=projectionMatrix*v; gl_PointSize=uPx*(.007+.011*z*z)/max(d,.5); }`,
    fragmentShader: 'uniform float uA; uniform vec3 uSun; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uSun,smoothstep(1.,.1,r)*vA*uA); }' }));
  m.frustumCulled = false; m.renderOrder = 30; scene.add(m); return { m, u };
}

// ---------- the sky: one flat colour, and a moon in the next one ----------
// Moon k hangs behind cake k. When you leave, it grows until it is the whole sky.
export function makeSky(scene, plaster, sun) {
  const n = STOPS.length, moons = STOPS.map(() => ({ D: { value: V() }, A: { value: 0 } })), pos = V(), dir = V(), c = V();
  const u = { uPlaster: { value: plaster }, uInv: { value: new THREE.Matrix4() }, uC0: { value: COL[0] }, uC1: { value: COL[1] }, uC2: { value: COL[2] }, uD1: { value: V() }, uD2: { value: V() }, uA: { value: new THREE.Vector2() }, uGlow: { value: 0 }, uSand: { value: flat('#c9b397') }, uView: { value: new THREE.Matrix3() }, uIn: { value: 1 }, ...sun };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false,
    vertexShader: 'uniform mat4 uInv; varying vec3 vD; void main(){ vec4 a=uInv*vec4(position.xy,1.,1.); vD=a.xyz/a.w-cameraPosition; gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader: /* glsl */`varying vec3 vD; uniform sampler2D uPlaster; uniform vec3 uC0,uC1,uC2,uD1,uD2,uSand; uniform vec2 uA; uniform float uGlow,uIn; uniform mat3 uView; ${SUN}
      float ang(vec3 d,vec3 D){ return 2.*asin(min(1.,length(d-D)*.5)); }
      float grain(vec2 p){ return (textureLod(uPlaster,p,1.).r-.5)*.17+(textureLod(uPlaster,p*.37+.3,0.).r-.5)*.15; }
      vec3 disc(vec3 col,vec3 c,vec3 d,vec3 D,float A,float soft){ float a=ang(d,D), w=fwidth(a)*.8; vec3 side=normalize(cross(D,vec3(0.,1.,0.))), up=cross(side,D);
        float lip=dot(d-D,normalize(up-side*.75))/max(A,.01), sh=smoothstep(.16,0.,(A-a)/max(A,.01))*smoothstep(-.1,.9,lip);   // the moon is cut out of the wall: its upper edge throws a little shade
        return mix(col,c*(1.-.13*sh*soft),smoothstep(w,-w,a-A)); }
      void main(){ vec3 d=normalize(vD); float g=1.+grain(vec2(atan(d.x,d.z)*.9549,d.y*1.3));
        vec3 col=uC0; float a=ang(d,uD1)-uA.x, hole=smoothstep(.004,-.004,a); col+=uSand*uGlow*(.10*exp(-max(a,0.)*9.)+.045*exp(-max(a,0.)*2.6));
        col=disc(col,uC1,d,uD1,uA.x,1.-uGlow); if(uA.y>.001) col=disc(col,uC2,d,uD2,uA.y,1.-ss1(uA.y)*0.);
        vec3 e=uView*d; vec2 w=e.xy/max(.2,-e.z); g*=1.+.13*(dot(w,vec2(-.62,.75))+.05)-.16*dot(w,w);   // the same soft window as on the stone
        vec2 az=wrap(atan(d.x,d.z)); vec4 b=beam(vec2(az.x,w.y),az.y); gl_FragColor=vec4(col*g*mix(vec3(1.),b.rgb,mix(1.,uIn,hole)),1.); }`.replace('1.-ss1(uA.y)*0.', '1.') }));
  m.renderOrder = -10; m.frustumCulled = false; scene.add(m);
  const mist = new THREE.Color(), day = new THREE.Color();
  return { moons, u, mist, day, light: 1,
    place(size) { moons.size = size; for (let k = 0; k < n; k++) { ride(STOPS[k], pos, dir); c.set(0, 1, 0).addScaledVector(dir, -dir.y).normalize(); moons[k].D.value.copy(dir).addScaledVector(c, k === 0 ? 0 : k === n - 1 ? size * 0.36 : size * 0.06).multiplyScalar(40).add(pos); } },
    update(p, camera) {
      const k = Math.min(n - 1, STOPS.findLastIndex((s) => p >= s)), next = STOPS[k + 1] ?? LOOP, f = (p - STOPS[k]) / (next - STOPS[k]), A0 = Math.atan(moons.size);
      for (let i = 0; i < n; i++) moons[i].A.value = i < k ? Math.PI * 1.01 : i > k + 1 ? 0 : i === k ? mix(i ? A0 * (i === n - 1 ? 0.76 : 1) : 0, Math.PI * 1.01, k ? ss(0.06, 0.72, f) ** 1.7 : ss(0.02, 0.7, f) ** 1.4) : A0 * (i === n - 1 ? 0.76 : 1) * ss(0.5, 0.96, f);
      u.uC0.value = COL[k]; u.uC1.value = COL[k + 1]; u.uC2.value = COL[k + 2]; u.uA.value.set(moons[k].A.value, k + 1 < n ? moons[k + 1].A.value : 0);
      u.uIn.value = 0.3 + 0.7 * ss(A0 * 1.1, A0 * 3, moons[k].A.value); u.uD1.value.copy(moons[k].D.value).sub(camera.position).normalize(); if (k + 1 < n) u.uD2.value.copy(moons[k + 1].D.value).sub(camera.position).normalize();
      u.uGlow.value = p > LAST ? ss(FINALE - 20, FINALE, p) * (p >= FINALE ? 1 - ss(0, 0.3, f) : 0) : 0;
      mist.copy(COL[k]).lerp(COL[k + 1], ss(k ? 0.28 : 0.14, k ? 0.62 : 0.4, f)); day.copy(DAY[k]).lerp(DAY[k + 1], ss(0.15, 0.75, f)); u.uView.value.setFromMatrix4(camera.matrixWorldInverse); this.light = mist.r * 0.3 + mist.g * 0.59 + mist.b * 0.11;
      u.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    } };
}

// ---------- the stands: a slab of pale stone on a plain column ----------
// The stone is the table top in her photos. The light on it, and the shadow of each cake, was rendered once in Blender with a big soft window on the left.
export const PROFILE = [[2.65, 0], [2.68, -0.012], [2.7, -0.05], [2.7, -0.4], [2.68, -0.44], [2.64, -0.455], [2.02, -0.455], [2.0, -0.47], [2.0, -0.56], [2.0, -0.75], [2.0, -1.1], [2.0, -1.7], [2.0, -2.6], [2.0, -4], [2.0, -7], [2.0, -12], [2.0, -26]], VMAP = [[0, 0.425, 1.133, 1.248, 3.288, 26.688], [1, 0.78, 0.62, 0.56, 0.2, 0.004]];
export const PLATE = 2.7;
export function makePillars(scene, T, n, light) {
  const mu = { uMist: { value: new THREE.Vector2(-30, -10) }, uFoot: { value: new THREE.Vector2(-2, -1) } }, N = 160, arc = [0];
  for (let i = 1; i < PROFILE.length; i++) arc.push(arc[i - 1] + Math.hypot(PROFILE[i][0] - PROFILE[i - 1][0], PROFILE[i][1] - PROFILE[i - 1][1]));
  const v = (s) => { let i = 1; while (i < VMAP[0].length - 1 && VMAP[0][i] < s) i++; const k = (s - VMAP[0][i - 1]) / (VMAP[0][i] - VMAP[0][i - 1]); return mix(VMAP[1][i - 1], VMAP[1][i], k); };
  const pos = [], uv = [], idx = [], nor = [];
  PROFILE.forEach(([r, y], j) => { for (let i = 0; i <= N; i++) { const a = i / N * TAU; pos.push(Math.sin(a) * r, y, Math.cos(a) * r); nor.push(Math.sin(a), 0, Math.cos(a)); uv.push(i / N, v(arc[j])); } if (j) for (let i = 0; i < N; i++) { const a = (j - 1) * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } });
  const o = pos.length / 3, R = PROFILE[0][0]; pos.push(0, 0, 0); nor.push(0, 1, 0); uv.push(0, 0); for (let i = 0; i <= N; i++) { const a = i / N * TAU; pos.push(Math.sin(a) * R, 0, Math.cos(a) * R); nor.push(0, 1, 0); uv.push(0, 0); if (i < N) idx.push(o, o + 1 + i, o + 2 + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const col = { value: flat(STONE) };
  return { mu, list: Array.from({ length: n }, (_, k) => {
    const u = { uStone: { value: T.stone }, uTop: { value: T.lightTop }, uPaper: { value: T.paper }, uTurn: { value: [0.16, -0.12, 0.3, -0.24, 0.2, -0.15][k % 6] }, uSide: { value: T.lightSide }, uCol: col, uK: { value: k }, uYaw: { value: 0 }, uHaze: { value: 0 }, uSolid: { value: 1 }, ...mu, ...light };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true,
      vertexShader: 'varying vec3 vP,vN; varying vec2 vUv; varying float vY; void main(){ vP=position; vN=normal; vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vY=w.y; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform sampler2D uStone,uTop,uSide,uPaper; uniform vec3 uCol,uTint,uFog; uniform float uK,uYaw,uHaze,uSolid,uTurn; uniform vec2 uMist,uFoot; varying vec3 vP,vN; varying vec2 vUv; varying float vY; ${tone}
        vec4 sheet(vec2 q){ float c=cos(uTurn), s=sin(uTurn); q=vec2(c*q.x-s*q.y,-s*q.x-c*q.y)/4.4+.5; vec4 t=texture2D(uPaper,q); return t*step(abs(q.x-.5),.5)*step(abs(q.y-.5),.5); }
        void main(){ float a=uSolid*smoothstep(uMist.x,uMist.y,vY)*smoothstep(uFoot.x,uFoot.y,gl_FragCoord.y); if(a<.01) discard;
          float c=cos(uYaw), s=sin(uYaw); vec3 p=vec3(c*vP.x+s*vP.z,vP.y,c*vP.z-s*vP.x), l, st;   // the stone stays put while the light walks round with you
          if(vN.y>.5){ vec2 q=vP.xz/${(2 * 2.7).toFixed(2)}+.5; l=texture2D(uTop,vec2((uK+clamp(q.x,.003,.997))/${COUNT + 1}.,1.-q.y)).rgb; l=l*l*1.4; st=texture2D(uStone,p.xz*.085+uK*.31).rgb; }
          else { l=texture2D(uSide,vUv).rgb; l=l*l*1.4; l*=.60+.62*smoothstep(-.75,.95,dot(vN,normalize(vec3(-.78,0.,.62)))); float an=atan(p.x,p.z); st=texture2D(uStone,vec2(p.y*.13+uK*.31,an*.3183)).rgb; }
          vec3 col=uCol*(st/.7059);
          if(vP.y>-.42){ vec2 q=vP.xz+normalize(vP.xz)*max(0.,-vP.y); vec4 t=sheet(q); float lift=sheet(q+vec2(-.035,-.045)).a; col*=1.-.16*lift*(1.-t.a); col=mix(col,unbend(t.rgb/max(t.a,.01)),t.a); }   // her paper, its corners folded over the edge
          col*=l*uTint; gl_FragColor=vec4(mix(col,uFog,uHaze),a); }` }));
    m.frustumCulled = false; scene.add(m); return { m, u };
  }) };
}

// ---------- the spring itself: the line you travel, drawn very thin ----------
export function makeWire(scene) {
  const N = 900, S = 5, P = [], I = []; for (let i = 0; i <= N; i++) for (let j = 0; j < S; j++) { P.push(i / N, j / S * TAU, 0); if (i < N) { const a = i * S + j, b = i * S + (j + 1) % S; I.push(a, a + S, b, b, a + S, b + S); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const u = { uRad: { value: 18 }, uDrop: { value: DROP }, uTurn: { value: 0 }, uSink: { value: 0 }, uCol: { value: flat(BRASS) }, uA: { value: 0 }, uPx: { value: 0.001 }, uMist: { value: new THREE.Vector2(-30, -10) } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float uRad,uDrop,uTurn,uPx,uSink; varying float vY,vNear; void main(){ float s=mix(-7.5,${(COUNT + 6).toFixed(1)},position.x), a=s*${STEP.toFixed(6)}+uTurn; vec3 o=vec3(sin(a),0.,cos(a)), c=o*uRad; c.y=${(-(COUNT - 1) * DROP).toFixed(1)}+(${COUNT - 1}.-s)*uDrop-.3+uSink;
      float d=length((viewMatrix*vec4(c,1.)).xyz), r=max(.012,d*uPx); vec3 w=c+(o*cos(position.y)+vec3(0.,sin(position.y),0.))*r; vY=c.y; vNear=smoothstep(5.,11.,d); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: 'uniform vec3 uCol; uniform float uA; uniform vec2 uMist; varying float vY,vNear; void main(){ gl_FragColor=vec4(uCol,uA*vNear*smoothstep(uMist.x,uMist.y,vY)); }' }));
  m.frustumCulled = false; m.renderOrder = 20; scene.add(m); return { m, u };
}

// A cake's name, bent round the inside of the ring behind its pillar. 
export function makeName(scene, i, font) {
  const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 512; const x = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const u = { uT: { value: tex }, uCol: { value: flat(i < COUNT ? INK : PAPER) }, uA: { value: 1 }, uW: { value: 10 }, uRad: { value: 34 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.25, 64, 1), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: 'uniform float uW,uRad; varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; float a=position.x*uW/uRad; vec4 w=modelMatrix*vec4(sin(a)*uRad,position.y*uW,cos(a)*uRad-uRad,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'uniform sampler2D uT; uniform vec3 uCol; uniform float uA; varying vec2 vUv; void main(){ float a=texture2D(uT,vUv).r*uA; if(a<.004) discard; gl_FragColor=vec4(uCol,a); }' }));
  m.renderOrder = 2; m.frustumCulled = false; scene.add(m); const pos = V(), dir = V(), up = V();
  return { m, u, write(s) { x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 512); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `100px ${font}`; const w = x.measureText(s).width, z = Math.min(400, 1960 / w * 100); x.font = `${z}px ${font}`; x.fillText(s, 1024, 256 + z * 0.3); this.fill = w * z / 100 / 2048; this.em = z / 2048; tex.needsUpdate = true; },
    fit(half, wide, tall) { const back = 3.4, d = L.dist + back; u.uW.value = Math.min(wide * d * 1.62 / this.fill, half * d * (tall ? 0.125 : 0.225) / this.em);   // one size of type for every name
      ride(STOPS[i], pos, dir); face(dir, m.quaternion); m.position.copy(pos).addScaledVector(dir, d).add(up.set(0, 1, 0).applyQuaternion(m.quaternion).multiplyScalar((tall ? 0.56 : 0.665) * half * d)); } };
}

// The logo, its pieces hung at different depths. From the front door they line up.
export function makeLogo(scene, boxes, tex) {
  const group = new THREE.Group(); scene.add(group); const depth = { ring: 13.5, art: 11.5, since: 9.5, cakes: 8.5, didi: 7 }, parts = [];
  for (const k of Object.keys(depth)) {
    const [x0, y0, x1, y1] = boxes[k], u = { uT: { value: tex[k] }, uIn: { value: 0 }, uA: { value: 1 }, uKind: { value: k === 'ring' ? 1 : k === 'didi' ? 2 : 0 } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) / 2048, (y1 - y0) / 2048), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D uT; uniform float uIn,uA; uniform int uKind; varying vec2 vUv;
        void main(){ vec4 t=texture2D(uT,vUv); float k=uIn;
          if(uKind==1){ vec2 c=vUv-.5; float a=abs(atan(c.x,-c.y))/3.14159; k=smoothstep(a,a+.04,uIn*1.05); }
          if(uKind==2){ float a=vUv.x*.86+vUv.y*.10; k=smoothstep(a,a+.05,uIn*1.03); }
          vec3 c=pow(t.rgb,vec3(2.2)); c=mix(c,.7-.6*log(max(vec3(.015),1.-(c-.7)/.6)),step(.7,c));
          gl_FragColor=vec4(c,t.a*k*uA); if(gl_FragColor.a<.004) discard; }` }));
    m.renderOrder = 3; m.frustumCulled = false; group.add(m); parts.push({ k, m, u, d: depth[k], x: ((x0 + x1) / 2 - 1024) / 2048, y: -((y0 + y1) / 2 - 1040) / 2048 });
  }
  const order = { art: 0, ring: 0.5, didi: 1, cakes: 1.9, since: 2.4 }, long = { art: 1.4, ring: 1.6, didi: 1.5, cakes: 0.8, since: 0.8 };
  return { parts, group, update(p, since, span, t, calm) {
    for (const o of parts) { o.m.visible = p < o.d + 0.5; const s = span * o.d; o.m.scale.set(s, s, 1);
      const away = o.k === 'art' ? ss(3, 10, p) : 0; o.m.position.set(o.x * s, o.y * s - away * 2.4 + (calm ? 0 : 0.012 * s * Math.sin(t * 0.6 + o.d) * 0.4), -o.d);
      o.u.uIn.value = ss(0, 1, (since - order[o.k]) / long[o.k]); o.u.uA.value = Math.min(1, ss(0.2, 2.4, o.d - p)) * (1 - away); }
  } };
}
