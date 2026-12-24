// One Breath: all the 3D. Four sets: studio (inhaler), airway (body), clinic (doctor), report (four facts).
// Anatomy: HuBMAP / Human Reference Atlas 3D Reference Objects (CC BY 4.0). Doctor: built with MakeHuman assets (CC0). Studio light: Poly Haven (CC0).
import * as T from 'three';
import { HDRLoader } from './lib/loaders/HDRLoader.js';
import { EffectComposer } from './lib/postprocessing/EffectComposer.js';
import { RenderPass } from './lib/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './lib/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './lib/postprocessing/OutputPass.js';
export const TEAL = new T.Color('#35d6cf'), AMBER = new T.Color('#ff5a14');
const V = (x, y, z) => new T.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
const back = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const gauss = (x, s) => Math.exp(-(x * x) / (2 * s * s));

// ---------- model files: quantised meshes in one .json each (index + base64 data), so every visitor can load them ----------
const FILES = ['inhaler', 'body', 'ride', 'doctor'], BYTES = 19183070, IMGS = ['skin.jpg', 'pores.jpg', 'coat.jpg', 'coatb.jpg', 'hair.png', 'brow.png', 'lash.png', 'eye.png', 'teeth.jpg', 'room.jpg'];
async function loadAll(onP) {
  const total = BYTES + 3.2e6; let got = 0; const add = n => { got += n; onP(Math.min(1, got / total)); };
  const bytes = async (u, q = 0) => { let r; try { r = await fetch(u); if (!r.ok) throw 0; } catch { if (q > 2) throw new Error('net ' + u); await new Promise(z => setTimeout(z, 700 * (q + 1))); return bytes(u, q + 1); } if (!r.body) { const b = await r.arrayBuffer(); add(b.byteLength); return b; } const rd = r.body.getReader(), ch = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; add(value.length); } const o = new Uint8Array(n); let k = 0; for (const c of ch) { o.set(c, k); k += c.length; } return o.buffer; };
  const unpack = async u => { const o = JSON.parse(new TextDecoder().decode(await bytes(u))), t = o.data; if (Uint8Array.fromBase64) return { m: o.index, b: Uint8Array.fromBase64(t).buffer }; const b = atob(t), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return { m: o.index, b: a.buffer }; };
  const tex = (n, k = 0) => new T.TextureLoader().loadAsync('tex/' + n).catch(() => { if (k > 2) throw new Error('net ' + n); return new Promise(z => setTimeout(z, 700 * (k + 1))).then(() => tex(n, k + 1)); });
  const A = { tex: {} }; await Promise.all([
    ...FILES.map(async n => { A[n] = await unpack(n + '.json'); }),
    unpack('tex/studio.json').then(({ b }) => { const l = new HDRLoader(); l.setDataType(T.HalfFloatType); const d = l.parse(b), t = new T.DataTexture(d.data, d.width, d.height, T.RGBAFormat, d.type); t.colorSpace = T.LinearSRGBColorSpace; t.minFilter = t.magFilter = T.LinearFilter; t.flipY = true; t.mapping = T.EquirectangularReflectionMapping; t.needsUpdate = true; A.hdr = t; }),
    ...IMGS.map(n => tex(n).then(t => { if (!/pores|coatb/.test(n)) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; A.tex[n.split('.')[0]] = t; add(3.2e6 / IMGS.length); }))
  ]); return A;
}
function geo(P, name) {
  const e = P.m[name], b = P.b, n = e.nv, g = new T.BufferGeometry(), q = new Uint16Array(b, e.p, n * 4), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = e.lo[k] + q[i * 4 + k] * e.sc;
  const s = new Int8Array(b, e.n, n * 4), m = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) m[i * 3 + k] = s[i * 4 + k] / 127;
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(m, 3)); g.setIndex(new T.BufferAttribute(e.i32 ? new Uint32Array(b, e.i, e.ni) : new Uint16Array(b, e.i, e.ni), 1));
  if (e.dd !== undefined) { const u = new Uint16Array(b, e.dd, n), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = u[i] / 4000; g.setAttribute('dd', new T.BufferAttribute(d, 1)); }
  if (e.uv !== undefined) g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(b, e.uv, n * 2), 2, true));
  if (e.morph) { const mp = [], mn = []; g.userData.names = Object.keys(e.morph); for (const k of g.userData.names) { const o = e.morph[k], a = new Int16Array(b, o.p, n * 4), c = new Int8Array(b, o.n, n * 4), d = new Float32Array(n * 3), f = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { d[i * 3 + j] = a[i * 4 + j] * o.sc; f[i * 3 + j] = c[i * 4 + j] / 63; } mp.push(new T.BufferAttribute(d, 3)); mn.push(new T.BufferAttribute(f, 3)); } g.morphAttributes.position = mp; g.morphAttributes.normal = mn; g.morphTargetsRelative = true; }
  return g;
}
const arr = (P, n) => { const e = P.m[n], C = { float32: Float32Array, int16: Int16Array }[e.t]; return new C(P.b, e.o, e.len); };

export async function createWorld(canvas, onProgress = () => { }) {
  const A = await loadAll(onProgress);
  const R = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  const small = Math.min(screen.width, screen.height) < 600;
  let dpr = Math.min(devicePixelRatio || 1, small ? 1.5 : 2);
  const cam = new T.PerspectiveCamera(35, 1, .01, 80);
  const C = { pos: V(0, 0, 9), tgt: V(0, 0, 0), fov: 35, shift: 0, shiftTo: 0 };
  const comp = new EffectComposer(R, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: small ? 2 : 4 })), rpass = new RenderPass(new T.Scene(), cam), bloom = new UnrealBloomPass(new T.Vector2(4, 4), .32, .55, .82); comp.addPass(rpass); comp.addPass(bloom); comp.addPass(new OutputPass());
  let W = 1, H = 1;
  function size() { W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; R.setPixelRatio(dpr); R.setSize(W, H, false); comp.setPixelRatio(dpr); comp.setSize(W, H); cam.aspect = W / H; }
  const env = new T.PMREMGenerator(R).fromEquirectangular(A.hdr).texture;

  // ---------- helpers ----------
  const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const dot = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const glow = (color, s) => { const m = new T.Sprite(new T.SpriteMaterial({ map: dot, color, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })); m.scale.setScalar(s); return m; };
  const backdrop = (inner, outer) => { const m = new T.Mesh(new T.SphereGeometry(40, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { a: { value: new T.Color(inner) }, b: { value: new T.Color(outer) } }, vertexShader: 'varying vec4 p;void main(){p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p;}', fragmentShader: `varying vec4 p;uniform vec3 a,b;float h(vec2 q){return fract(sin(dot(q,vec2(12.9,78.2)))*43758.5);}void main(){vec2 q=p.xy/p.w;float d=length(q*vec2(.7,.9)-vec2(0.,.1));vec3 c=mix(a,b,smoothstep(0.,1.2,d));gl_FragColor=vec4(c*(1.+(h(gl_FragCoord.xy)-.5)*.05),1.);}` })); m.frustumCulled = false; m.renderOrder = -10; return m; };
  // patch a standard material: breathing motion, view-angle transparency, medicine glow, tissue mottling
  const U = { front: { value: -1 }, lit: { value: 0 }, teal: { value: TEAL }, time: { value: 0 }, br: { value: 0 }, dim: { value: 1 } };
  const NOISE = 'float h31(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}';
  const BRE = 'uniform float br;vec3 bre(vec3 p){float k=smoothstep(-1.7,-3.2,p.y)*br;vec3 c=vec3(0.,-2.4,0.);return c+(p-c)*(1.+k*vec3(.09,.055,.075));}';
  function patch(m, { lo, hi, pw = 2, dd, mott, glowK = 1, fade, id }) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BRE}varying vec3 oP;${dd ? 'attribute float dd;varying float vd;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${m.userData.inst ? '' : 'transformed=bre(transformed);'}oP=position;${dd ? 'vd=dd;' : ''}`);
      if (m.userData.inst) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition=instanceMatrix*vec4(transformed,1.);oP=mvPosition.xyz;mvPosition=modelViewMatrix*vec4(bre(mvPosition.xyz),1.);gl_Position=projectionMatrix*mvPosition;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 oP;${dd ? 'varying float vd;' : ''}uniform float front,lit,dim;uniform vec3 teal;${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${mott || ''}`)
        .replace('#include <opaque_fragment>', `float fr=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),${pw.toFixed(2)});${lo !== undefined ? `diffuseColor.a*=mix(${lo.toFixed(3)},${hi.toFixed(3)},fr);` : ''}${fade ? 'diffuseColor.a*=smoothstep(-5.4,-4.3,oP.y);' : ''}
          ${dd ? `float on=(1.-smoothstep(front-.45,front,vd))*lit,pu=exp(-pow((vd-front)/.2,2.))*lit;outgoingLight+=teal*(on*(.1+fr*.5)+pu*.55)*${glowK.toFixed(2)}*dim;diffuseColor.a=max(diffuseColor.a,(on*.35+pu*.4)*${lo !== undefined ? '1.' : '0.'});` : ''}
          #include <opaque_fragment>`);
    }; m.customProgramCacheKey = () => 'p' + id; return m;
  }

  // ---------- INHALER ----------
  const speck = canvasTex(256, 256, (g, w, h) => { const d = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = 118 + rnd() * 20; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; } g.putImageData(d, 0, 0); }, false); speck.wrapS = speck.wrapT = T.RepeatWrapping;
  const brushed = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#6d6d6d'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const a = 80 + rnd() * 90 | 0; g.fillStyle = `rgba(${a},${a},${a},.3)`; g.fillRect(rnd() * w - 60, rnd() * h, 60 + rnd() * 460, .4 + rnd()); } }, false); brushed.wrapS = brushed.wrapT = T.RepeatWrapping;
  const label = canvasTex(2048, 1024, (g, w, h) => { // printed can: bare metal shows where the roughness map stays dark
    g.fillStyle = '#dfe5e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#12595c'; g.fillRect(0, h * .72, w, h * .28); g.fillStyle = '#f2f5f5'; g.fillRect(0, h * .69, w, h * .014);
    for (const o of [.0, .5]) { g.save(); g.translate(w * (o + .02), 0); g.fillStyle = '#12393b'; g.font = '600 104px "Hanken Grotesk",Arial'; g.fillText('Metered dose', 40, 190); g.fillText('inhaler', 40, 300); g.font = '400 52px "Hanken Grotesk",Arial'; g.fillText('Pressurised canister', 40, 400); g.fillText('120 doses', 40, 470); g.fillStyle = '#5a7476'; g.font = '400 36px Arial'; g.fillText('Shake well before use', 40, 570); g.fillText('Do not puncture or burn', 40, 620); g.fillStyle = '#e9f4f4'; g.font = '600 60px "Hanken Grotesk",Arial'; g.fillText('Training sample', 40, 860); g.fillStyle = '#1a2a2b'; for (let i = 0, x = 690; i < 38; i++) { const b = 3 + (rnd() * 3 | 0) * 3; g.fillRect(x, 420, b, 170); x += b + 3 + (rnd() * 2 | 0) * 4; } g.restore(); } });
  const count = canvasTex(256, 160, (g, w, h) => { g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#16282a'; g.font = '700 120px Arial'; g.textAlign = 'center'; g.fillText('120', w / 2, 122); });
  const shellG = geo(A.inhaler, 'shell'), capG = geo(A.inhaler, 'cap');
  for (const g of [shellG, capG]) { const p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i)); u[i * 2] = a > b && a > c ? p.getZ(i) : p.getX(i); u[i * 2 + 1] = b > a && b > c ? p.getZ(i) : p.getY(i); } g.setAttribute('uv', new T.BufferAttribute(u, 2)); }
  function makeInhaler() {
    const g = new T.Group(), sp = speck.clone(); sp.repeat.set(2.2, 2.2);
    const body = new T.MeshPhysicalMaterial({ color: '#dfe3e1', roughness: .42, clearcoat: .22, clearcoatRoughness: .35, bumpMap: sp, bumpScale: .55, sheen: .25, sheenRoughness: .6, sheenColor: new T.Color('#fff'), transparent: false });
    const glass = new T.MeshPhysicalMaterial({ color: '#f2ffff', roughness: .045, transmission: 1, thickness: .16, ior: 1.46, attenuationColor: new T.Color('#a7e6e6'), attenuationDistance: 2.4, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.25 });
    const br = brushed.clone(); br.repeat.set(2, 1); const metal = new T.MeshPhysicalMaterial({ color: '#d5d9da', metalness: 1, roughness: .62, roughnessMap: br, anisotropy: .55, envMapIntensity: 1.15 }), print = new T.MeshPhysicalMaterial({ map: label, metalness: .35, roughness: .3, clearcoat: .7, clearcoatRoughness: .12 });
    const metal2 = new T.MeshStandardMaterial({ color: '#c3c9cb', metalness: 1, roughness: .2 }), dark = new T.MeshPhysicalMaterial({ color: '#0f5f62', roughness: .36, clearcoat: .35, clearcoatRoughness: .25, bumpMap: sp, bumpScale: .4 }), rubber = new T.MeshStandardMaterial({ color: '#17191a', roughness: .75 }), white = new T.MeshPhysicalMaterial({ color: '#e8ebea', roughness: .35, clearcoat: .4 });
    const G = { shell: new T.Group(), can: new T.Group(), valve: new T.Group(), nozzle: new T.Group(), cap: new T.Group() };
    const s1 = new T.Mesh(shellG, body), s2 = new T.Mesh(shellG, glass); G.shell.add(s1, s2); const cn = new T.Mesh(new T.PlaneGeometry(.62, .36), new T.MeshStandardMaterial({ map: count, roughness: .5 })); cn.position.set(-.86, -.55, 0); cn.rotation.y = -Math.PI / 2; G.shell.add(cn);
    const L = (pts, m, seg = 96) => new T.Mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), seg), m);
    G.can.add(L([[0, -.03], [.47, -.03], [.525, -.015], [.545, .03], [.545, .15], [.53, .19], [.5, .2], [.475, .23], [.47, .29], [.49, .35], [.56, .42], [.65, .5], [.7, .58], [.72, .68], [.72, .82]], metal), L([[.72, .82], [.722, .83], [.722, 2.52], [.72, 2.53]], print, 96), L([[.72, 2.53], [.72, 2.62], [.71, 2.72], [.68, 2.79], [.63, 2.83], [.56, 2.84], [.5, 2.825], [.44, 2.79], [.3, 2.775], [0, 2.77]], metal));
    for (let i = 0; i < 28; i++) { const c = new T.Mesh(new T.CapsuleGeometry(.012, .1, 3, 6), metal2); const a = i / 28 * 6.2832; c.position.set(Math.cos(a) * .545, .09, Math.sin(a) * .545); G.can.add(c); }
    G.valve.add(L([[0, 0], [.46, 0], [.5, .02], [.52, .06], [.52, .13], [.49, .17], [.34, .18], [.31, .21], [.31, .4], [.27, .45], [0, .45]], metal2), L([[.36, -.05], [.47, -.05], [.47, 0], [.36, 0]], rubber), L([[.075, -.52], [.13, -.5], [.13, -.12], [.19, -.1], [.19, 0]], white, 40), L([[.075, -.52], [.075, .1]], rubber, 32));
    const helix = new T.Curve(); helix.getPoint = t => V(Math.cos(t * 37.7) * .235, -.42 + t * .4, Math.sin(t * 37.7) * .235); G.valve.add(new T.Mesh(new T.TubeGeometry(helix, 260, .021, 10), metal2));
    G.nozzle.add(L([[0, -.74], [.3, -.74], [.34, -.7], [.31, -.3], [.31, .1], [.29, .16], [.24, .18], [.15, .18], [.15, .02], [.06, 0], [0, 0]], white, 64)); const jet = L([[.028, 0], [.028, .06], [.12, .16], [.15, .16], [.15, 0]], metal2, 40); jet.rotation.z = -Math.PI / 2; jet.position.set(.24, -.1, 0); G.nozzle.add(jet); for (const a of [0, 1.5708, 3.1416, 4.7124]) { const f = new T.Mesh(new T.BoxGeometry(.5, .42, .035), white); f.position.set(Math.cos(a + .785) * .42, -.52, Math.sin(a + .785) * .42); f.rotation.y = -(a + .785); G.nozzle.add(f); }
    G.cap.add(new T.Mesh(capG, dark)); g.add(...Object.values(G)); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); s2.castShadow = false;
    const S = { ex: 0, glass: 0, press: 0, cap: 0 };
    const apply = () => {
      const e = S.ex, q = S.glass; s2.visible = q > .01; s1.visible = q < .99; if (body.transparent !== q > .01) { body.transparent = q > .01; body.needsUpdate = true; } body.opacity = 1 - q; body.depthWrite = q < .5; s1.castShadow = q < .5; cn.visible = q < .5;
      G.can.position.y = -.3 + e * 2.15 - S.press * .13; G.valve.position.y = -.5 + e * 1.35 - S.press * .13; G.shell.position.y = -e * .55; G.nozzle.position.y = -1.15 - e * .3;
      G.cap.position.set(S.cap * 2.4, -S.cap * 1.1, S.cap * .8); G.cap.rotation.z = -S.cap * .5; G.cap.visible = S.cap < .99; G.cap.scale.setScalar(1 - sst(.55, 1, S.cap));
    }; apply(); return { g, S, apply, G, body };
  }

  // ---------- SETS ----------
  const sets = {}, mkSet = (a, b, e = 1) => { const s = new T.Scene(); s.environment = env; s.environmentIntensity = e; s.add(backdrop(a, b)); return s; };
  const studio = sets.studio = mkSet('#1d3a3e', '#030607', .62); studio.environmentRotation.set(0, 2.2, 0);
  const inh = makeInhaler(), turn = new T.Group(); turn.add(inh.g); inh.g.position.y = -.35; studio.add(turn);
  const shadow = (l, r, m = 2048) => { l.castShadow = true; l.shadow.mapSize.set(small ? 1024 : m, small ? 1024 : m); l.shadow.bias = -.0006; l.shadow.normalBias = .02; l.shadow.radius = r; return l; };
  const key = shadow(new T.SpotLight('#fff3e2', 170, 30, .42, .9), 7); key.position.set(-5.5, 8.5, 5.5); key.target.position.set(.3, -.5, 0); studio.add(key, key.target);
  const kick = new T.SpotLight('#8ff0ee', 120, 30, .6, 1); kick.position.set(6, 2.5, -6); studio.add(kick, kick.target);
  const floor = new T.Mesh(new T.CircleGeometry(16, 96), new T.MeshPhysicalMaterial({ color: '#0b1a1d', roughness: .55, envMapIntensity: .12, specularIntensity: .35, transparent: true, alphaMap: canvasTex(256, 256, g => { const r = g.createRadialGradient(128, 128, 20, 128, 128, 128); r.addColorStop(0, '#fff'); r.addColorStop(.35, '#999'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); }, false) })); floor.rotation.x = -Math.PI / 2; floor.position.y = -2.42; floor.receiveShadow = true; studio.add(floor);
  const contact = new T.Mesh(new T.PlaneGeometry(5, 4), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(256, 256, g => { const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, 'rgba(0,0,0,.9)'); r.addColorStop(.3, 'rgba(0,0,0,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); }) })); contact.rotation.x = -Math.PI / 2; contact.position.y = -2.41; studio.add(contact);

  const ptsMat = () => new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { t: { value: dot }, k: { value: 1 }, mx: { value: 60 }, drop: { value: 0 }, dens: { value: 0 } },
    vertexShader: 'attribute vec4 col;attribute float sz;varying vec4 c;uniform float k,mx;void main(){c=col;vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;gl_PointSize=min(sz*k/-q.z,mx);if(col.a<.003)gl_PointSize=0.;}',
    fragmentShader: `varying vec4 c;uniform sampler2D t;uniform float drop,dens;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);
      if(drop>.5){if(r>1.)discard;vec3 n=vec3(p.x,-p.y,sqrt(1.-r));float f=pow(1.-n.z,2.2),e=smoothstep(1.,.86,r);float s=pow(max(dot(n,normalize(vec3(-.4,.6,.7))),0.),60.)*2.2+pow(max(dot(n,normalize(vec3(.5,-.6,.5))),0.),8.)*.35;gl_FragColor=vec4((c.rgb*(.10+f*.9)+s)*e,(.18+f*.6)*e);return;}
      float a=texture2D(t,gl_PointCoord).a;gl_FragColor=vec4(c.rgb*a*c.a*1.5,a*c.a*dens);}` });
  const cloud = n => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('col', new T.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('sz', new T.BufferAttribute(new Float32Array(n), 1)); const p = new T.Points(g, ptsMat()); p.frustumCulled = false; p.renderOrder = 20; return p; };
  const MN = small ? 1100 : 2600, mist = cloud(MN); inh.g.add(mist); mist.material.uniforms.dens.value = .9; const mistD = []; let mistT = -1;
  for (let i = 0; i < MN; i++) mistD.push({ d: rnd() ** 1.4 * 1.1, v: 1.2 + rnd() * 3.2, a: rnd() * 6.283, s: Math.sqrt(rnd()) * .24, z: .03 + rnd() ** 3 * .62, w: rnd() * 9 });
  function mistStep(dt) {
    if (mistT >= 0) mistT += dt; const P = mist.geometry.attributes, on = mistT >= 0 && mistT < 7; mist.visible = on; if (!on) return;
    mistD.forEach((m, i) => { const t = mistT - m.d; let a = 0, x = 0, y = 0, z = 0; if (t > 0) { const q = 1 - Math.exp(-t * 1.1); x = .3 + m.v * q * 1.5; const r = m.s * (x - .15) * (.5 + .1 * t), cu = .06 * t; y = -1.2 - x * .1 + Math.sin(m.a) * r + Math.sin(x * 3.1 + m.w + t) * cu * .7 + t * t * .012; z = Math.cos(m.a) * r + Math.cos(x * 2.7 + t * .9 + m.w) * cu; a = sst(0, .12, t) * (1 - sst(2, 5.6, t)) * (m.z < .12 ? .32 : .028); }
      P.position.setXYZ(i, x, y, z); P.col.setXYZW(i, .72, .84, .86, a); P.sz.setX(i, m.z * (.45 + .5 * Math.min(t, 3) * (m.z < .12 ? .3 : 1))); }); P.position.needsUpdate = P.col.needsUpdate = P.sz.needsUpdate = true;
  }

  // ---------- BODY (real anatomy) ----------
  const air = sets.airway = mkSet('#15282c', '#020506', .5); air.environmentRotation.set(0, 1.2, 0); const outerG = new T.Group(); air.add(outerG);
  const M = (o, p) => patch(new T.MeshPhysicalMaterial(o), p), add = (g, m, ro) => { const k = new T.Mesh(g, m); k.renderOrder = ro; k.frustumCulled = false; outerG.add(k); return k; };
  const mucosa = { color: '#b5564c', roughness: .34, clearcoat: .7, clearcoatRoughness: .22 }, bone = { color: '#dccdb0', roughness: .5, clearcoat: .35, clearcoatRoughness: .3 };
  add(geo(A.body, 'fine'), M({ color: '#a8463e', roughness: .45, clearcoat: .4 }, { dd: 1, glowK: 1.1, id: 'fine' }), 1);
  add(geo(A.body, 'airway'), M({ ...mucosa, transparent: true, depthWrite: true }, { lo: .5, hi: 1, dd: 1, mott: 'float mm=ns(oP*42.);diffuseColor.rgb*=.82+.36*mm;', id: 'air' }), 2);
  add(geo(A.body, 'rings'), M({ ...bone, transparent: true }, { lo: .78, hi: 1, dd: 1, glowK: .5, mott: 'diffuseColor.rgb*=.86+.26*ns(oP*30.);', id: 'ring' }), 3);
  add(geo(A.body, 'larynx'), M(bone, { mott: 'diffuseColor.rgb*=.84+.3*ns(oP*24.);', id: 'lar' }), 1);
  add(geo(A.body, 'throat'), M({ ...mucosa, color: '#c4685c', transparent: true, depthWrite: false, side: T.DoubleSide }, { lo: .16, hi: .8, pw: 1.5, dd: 1, glowK: .6, mott: 'diffuseColor.rgb*=.85+.3*ns(oP*22.);', id: 'thr' }), 4);
  const lungTex = 'float c1=ns(oP*15.),c2=ns(oP*38.),c3=smoothstep(.42,.5,abs(ns(oP*9.)-.5)+.35*ns(oP*30.));diffuseColor.rgb*=.74+.34*c1+.2*c2;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.10,.11),c3*.3);';
  const lungs = ['L', 'R'].map(s => { const g = geo(A.body, 'lung' + s), o = { color: '#cf7f78', roughness: .38, clearcoat: .8, clearcoatRoughness: .25, sheen: .4, sheenColor: new T.Color('#ffc9bd'), transparent: true, depthWrite: false }; add(g, M({ ...o, side: T.BackSide }, { lo: .12, hi: .34, mott: lungTex, id: 'lb' }), 0); return add(g, M(o, { lo: .13, hi: .84, pw: 1.7, mott: lungTex, id: 'lf' }), 6); });
  add(geo(A.body, 'skin'), M({ color: '#b98d78', roughness: .5, clearcoat: .15, transparent: true, depthWrite: false, emissive: '#3f7f86', emissiveIntensity: .05 }, { lo: .035, hi: .82, pw: 2.6, fade: 1, mott: 'diffuseColor.rgb*=.93+.14*ns(oP*60.);', id: 'skin' }), 8);
  // air sacs at the end of every fine branch
  const ends = arr(A.body, 'ends'), NL = A.body.m.routes.n, K = A.body.m.routes.k, RS = A.body.m.routes.sc, routes = arr(A.body, 'routes'), rl = arr(A.body, 'rlen'), AN = small ? 2 : 5;
  { const g = new T.IcosahedronGeometry(1, small ? 1 : 2), m = new T.Matrix4(), sd = new Float32Array(NL * AN), mt = new T.MeshPhysicalMaterial({ color: '#c96f66', roughness: .3, clearcoat: .8, transparent: true, depthWrite: false }); mt.userData.inst = 1; patch(mt, { lo: .1, hi: .75, pw: 1.4, dd: 1, glowK: 1.5, id: 'sac' }); const s = new T.InstancedMesh(g, mt, NL * AN); for (let i = 0; i < NL; i++) for (let k = 0; k < AN; k++) { const o = V(rnd() - .5, rnd() - .5, rnd() - .5).normalize().multiplyScalar(.03 + .012 * rnd()), z = .021 + rnd() * .012; m.makeScale(z, z, z); m.setPosition(ends[i * 6] + ends[i * 6 + 3] * .035 + o.x, ends[i * 6 + 1] + ends[i * 6 + 4] * .035 + o.y, ends[i * 6 + 2] + ends[i * 6 + 5] * .035 + o.z); s.setMatrixAt(i * AN + k, m); sd[i * AN + k] = rl[i] - .05 + rnd() * .4; } g.setAttribute('dd', new T.InstancedBufferAttribute(sd, 1)); s.frustumCulled = false; s.renderOrder = 5; outerG.add(s); }
  const inh2 = makeInhaler(); inh2.S.cap = 1; inh2.apply(); inh2.g.scale.setScalar(.33); inh2.g.rotation.y = Math.PI; inh2.g.rotation.z = -.06; inh2.g.position.set(1.95, -.1, 0); outerG.add(inh2.g);
  const airKey = new T.DirectionalLight('#fff0df', 2.1); airKey.position.set(4, 5, 6); const airRim = new T.DirectionalLight('#8fe4ea', 2.4); airRim.position.set(-5, 3, -5); air.add(airKey, airRim);
  const throat = glow(AMBER, 1.3); throat.position.set(-.12, -.72, 0); throat.material.opacity = 0; outerG.add(throat);

  // the ride: a smooth inner surface of the same airway
  const ridePts = arr(A.ride, 'ride'), sac = arr(A.ride, 'sac'), rideL = A.ride.m.L, RK = A.ride.m.k, inG = geo(A.ride, 'inner');
  { const d = inG.attributes.dd.array, r = new Float32Array(d.length); for (let i = 0; i < d.length; i++) r[i] = ridePts[Math.min(259, Math.round(d[i] / rideL * 259)) * 4 + 3]; inG.setAttribute('rr', new T.BufferAttribute(r, 1)); }
  const UI = { time: U.time, teal: U.teal, front: { value: 0 } };
  const inside = new T.Mesh(inG, new T.ShaderMaterial({
    side: T.BackSide, uniforms: UI, vertexShader: 'attribute float dd,rr;varying vec3 n,q,w;varying float d,r;void main(){vec4 e=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;q=e.xyz;w=position;d=dd;r=rr;gl_Position=projectionMatrix*e;}',
    fragmentShader: `varying vec3 n,q,w;varying float d,r;uniform float front,time;uniform vec3 teal;${NOISE}
      const float LEN=${rideL.toFixed(3)};float fb(vec3 p){return ns(p)*.5+ns(p*2.1+3.)*.28+ns(p*4.3+7.)*.16+ns(p*9.1)*.06;}
      void main(){float en=smoothstep(-.12,0.,d-LEN),R=mix(max(r,.045),.17,en),z=length(q)/R;vec3 v=normalize(-q),P=w*30.;float e=.02;
      float a=fb(P);vec3 gr=vec3(fb(P+vec3(e*20.,0.,0.))-a,fb(P+vec3(0.,e*20.,0.))-a,fb(P+vec3(0.,0.,e*20.))-a);vec3 N=normalize(-n+(viewMatrix*vec4(gr,0.)).xyz*.75/(1.+z*.25));
      float df=max(dot(N,v),0.),fall=1./(1.+z*z*.09);
      float ring=smoothstep(-.4,.6,sin(d*40.5))*smoothstep(.05,.09,r);
      vec3 base=mix(vec3(.42,.095,.075),vec3(.70,.29,.22),a*1.15);base=mix(base,vec3(.80,.52,.40),ring*.42);
      float v1=abs(ns(w*vec3(26.,15.,26.)+2.*ns(w*20.))-.5),v2=abs(ns(w*48.+9.)-.5);base=mix(base,vec3(.36,.02,.035),(1.-smoothstep(0.,.035,v1))*.62+(1.-smoothstep(0.,.03,v2))*.25);
      vec3 c=base*(pow(df,mix(.8,1.8,en))*1.05+.05)*fall;c+=en*vec3(.55,.16,.10)*pow(1.-df,1.5)*.35;c+=vec3(.5,.06,.03)*pow(1.-df,2.)*.30*fall;
      vec3 h=normalize(v+vec3(.12,.22,0.));float sp=pow(max(dot(N,h),0.),260.)*mix(1.3,.35,en)+pow(max(dot(N,h),0.),22.)*.05;c+=vec3(1.,.95,.9)*sp*fall*1.25;
      c+=teal*(exp(-pow((d-front)/(R*3.),2.))*.10)*(.3+a);
      c=mix(vec3(.018,.006,.006),c,exp(-z*.05));gl_FragColor=vec4(c*.72,1.);}` })); inside.visible = false; inside.frustumCulled = false; air.add(inside);
  const rc = []; for (let i = 0; i < 260; i += 4) rc.push(V(ridePts[i * 4], ridePts[i * 4 + 1], ridePts[i * 4 + 2])); rc.push(V(sac[0] - sac[3] * .1, sac[1] - sac[4] * .1, sac[2] - sac[5] * .1)); const rideC = new T.CatmullRomCurve3(rc); rideC.arcLengthDivisions = 600;

  const PN = small ? 900 : 1700, med = cloud(PN); med.material.depthTest = false; med.renderOrder = 30; air.add(med); const mp = Array.from({ length: PN }, () => ({})), Mm = { on: false, t: 0, speed: 1 }, D0 = 4.3;
  function fire(mode) {
    Mm.on = true; Mm.t = 0; Mm.mode = mode; mp.forEach((m, i) => {
      m.r = i % 5 === 0 ? RK : (rnd() * NL) | 0; m.d = rnd() * .5; m.a = rnd() * 6.283; m.q = Math.sqrt(rnd()) * .7; m.v = .85 + rnd() * .35; m.z = .03 + rnd() * .04; m.w = rnd() * 9; const u = rnd(); m.hit = mode === 'early' ? u < .8 : mode === 'late' ? u < .3 : u < .14;
      m.stop = mode === 'late' ? D0 * mix(.55, 1.1, rnd()) : 99; if (m.hit) { m.tx = -.13 - .12 * rnd() - .02; m.ty = -.7 + (rnd() - .5) * .62; m.tz = (rnd() - .5) * .34; m.sl = rnd(); } });
  }
  const flow = t => t < .35 ? t * 3.2 : 1.12 + (t - .35) * Mm.speed;
  function medStep(dt) {
    med.visible = Mm.on; if (!Mm.on) return; Mm.t += dt; const P = med.geometry.attributes, br = U.br.value, inn = inside.visible; let reach = 0; med.material.uniforms.drop.value = inn ? 1 : 0; med.material.depthTest = inn;
    for (let i = 0; i < PN; i++) {
      const m = mp[i], t = Mm.t - m.d; let x = 0, y = 0, z = 0, a = 0, o = 0;
      if (inn) { // droplets drift ahead of the camera along the ride
        const s = clamp((Mm.cam || 0) + ((m.w / 9 + m.v + Mm.t * .05 * (m.v - .9)) % 1) * .16 - .005, 0, .999), f = s * 259, k = f | 0, u = f - k, b = k * 4; const rad = mix(ridePts[b + 3], ridePts[b + 7], u) * m.q * .85, an = m.a + s * 9 + Mm.t * .25; x = mix(ridePts[b], ridePts[b + 4], u) + Math.cos(an) * rad; y = mix(ridePts[b + 1], ridePts[b + 5], u) + Math.sin(an * 1.3) * rad * .5; z = mix(ridePts[b + 2], ridePts[b + 6], u) + Math.sin(an) * rad; a = i % 5 < 2 ? 1 : 0; P.position.setXYZ(i, x, y, z); P.col.setXYZW(i, .35, .95, .9, a); P.sz.setX(i, (.002 + m.z * .034) * mix(1.4, .4, s)); continue;
      }
      if (t > 0) {
        if (m.hit) { const q = Math.min(1, t / .3), e = 1 - (1 - q) ** 2; x = mix(1.2, m.tx, e); y = mix(-.52, m.ty, e * e) - (q >= 1 ? m.sl * .2 * (1 - Math.exp(-(t - .3) * .3)) : 0); z = m.tz * e; o = sst(.6, 1, q); a = mix(.5, Mm.mode === 'early' ? .06 : .1, o); }
        else { const L = rl[m.r]; let s = Math.min(flow(t) * m.v, m.stop, L); const st = s >= m.stop; reach = Math.max(reach, s); const f = s / L * (K - 1), k = Math.min(K - 2, f | 0), u = f - k, b = (m.r * K + k) * 4; const rad = mix(routes[b + 3], routes[b + 7], u) * RS * m.q, an = m.a + s * 1.5; x = mix(routes[b], routes[b + 4], u) * RS + Math.cos(an) * rad; y = mix(routes[b + 1], routes[b + 5], u) * RS + Math.sin(an * 1.3) * rad * .5; z = mix(routes[b + 2], routes[b + 6], u) * RS + Math.sin(an) * rad; o = st ? 1 : 0; a = s >= L ? .32 + .16 * Math.sin(Mm.t * 2 + m.w) : st ? .18 : .22; if (Mm.mode === 'early') a *= .45; }
      }
      const kk = sst(-1.7, -3.2, y) * br; x *= 1 + kk * .09; z *= 1 + kk * .075; y = -2.4 + (y + 2.4) * (1 + kk * .055);
      P.position.setXYZ(i, x, y, z); P.col.setXYZW(i, mix(.25, 1, o), mix(.88, .27, o), mix(.84, .03, o), a); P.sz.setX(i, m.z);
    }
    P.position.needsUpdate = P.col.needsUpdate = P.sz.needsUpdate = true; if (Mm.mode === 'right' && !inn) U.front.value = reach; throat.material.opacity = sst(.25, .8, Mm.t) * (Mm.mode === 'early' ? .42 : .1);
  }

  // ---------- CLINIC ----------
  const clinic = sets.clinic = new T.Scene(); clinic.environment = env; clinic.environmentIntensity = .3; clinic.environmentRotation.set(0, .6, 0);
  const wall = new T.Mesh(new T.PlaneGeometry(27, 15.2), new T.MeshBasicMaterial({ map: A.tex.room, color: new T.Color(1.25, 1.24, 1.2) })); wall.position.set(-.6, -.6, -7); clinic.background = new T.Color('#9a8f7b'); clinic.add(wall);
  const doc = new T.Group(), headG = new T.Group(), torso = new T.Group(); clinic.add(doc); doc.add(torso, headG); doc.position.y = -.95; const J = A.doctor.m.joints, neck = J['joint-neck'] || [0, -.5, -.2]; headG.position.set(...neck); const hd = new T.Group(); hd.position.set(-neck[0], -neck[1], -neck[2]); headG.add(hd);
  const X = A.tex; for (const n of ['pores', 'coatb']) X[n].wrapS = X[n].wrapT = T.RepeatWrapping; const morphs = []; const dm = (n, m, to) => { const k = new T.Mesh(geo(A.doctor, n), m); k.castShadow = k.receiveShadow = true; k.frustumCulled = false; to.add(k); if (k.geometry.userData.names) { k.updateMorphTargets(); morphs.push(k); } return k; };
  const skinM = new T.MeshPhysicalMaterial({ map: X.skin, bumpMap: X.pores, bumpScale: 1.9, color: new T.Color(.98, 1.04, 1.12), roughness: .6, specularIntensity: .5, sheen: .12, sheenRoughness: .5, sheenColor: new T.Color('#b08a70') });
  skinM.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float ndv=saturate(dot(normal,normalize(vViewPosition)));outgoingLight+=diffuseColor.rgb*vec3(.5,.26,.18)*(1.-smoothstep(.0,.55,luminance(reflectedLight.directDiffuse)*2.2))*.16*ndv;
    #include <opaque_fragment>`); };
  const headMesh = dm('head', skinM, hd); dm('eyes', new T.MeshPhysicalMaterial({ map: X.eye, color: '#d8cfc6', roughness: .1, clearcoat: 1, clearcoatRoughness: .03, alphaTest: .5, envMapIntensity: .8 }), hd).castShadow = false; const teethMesh = dm('teeth', new T.MeshPhysicalMaterial({ map: X.teeth, color: new T.Color(.8, .74, .64), roughness: .5, vertexColors: true, envMapIntensity: .3, specularIntensity: .5 }), hd);
  // teeth follow the lips: the lower row sits behind the lower lip (also on "oo" and "oh"), the upper row shows a little under the upper lip
  { const g = teethMesh.geometry, P = g.attributes.position, O = g.morphAttributes.position[g.userData.names.indexOf('open')], n = P.count, r = new Float32Array(n * 3), dk = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const oy = O.getY(i), lo = clamp(-oy / .1), up = clamp(oy / .02); P.setY(i, P.getY(i) - .055 * lo - .036 * up); P.setZ(i, P.getZ(i) - .02 * lo); O.setY(i, oy - .045 * lo - .085 * up); O.setZ(i, O.getZ(i) - .03 * lo); r[i * 3 + 1] = -.085 * lo; dk.fill(.05 + .95 * sst(.72, .9, P.getZ(i)), i * 3, i * 3 + 3); } g.setAttribute('color', new T.BufferAttribute(dk, 3)); /* back teeth fall into the shadow of the mouth */ P.needsUpdate = O.needsUpdate = true;
    g.morphAttributes.position.push(new T.BufferAttribute(r, 3)); g.morphAttributes.normal.push(new T.BufferAttribute(new Float32Array(n * 3), 3)); g.userData.names.push('round'); teethMesh.updateMorphTargets(); }
  const hairM = o => new T.MeshPhysicalMaterial({ alphaTest: .22, side: T.DoubleSide, roughness: .55, ...o }); dm('brows', hairM({ map: X.brow, color: '#5d5650', transparent: true, alphaTest: .02, depthWrite: false }), hd).castShadow = false; dm('lashes', hairM({ map: X.lash, color: '#222', transparent: true, alphaTest: .02, depthWrite: false }), hd).castShadow = false;
  dm('coat', new T.MeshPhysicalMaterial({ map: X.coat, bumpMap: X.coatb, bumpScale: 5, roughness: .86, sheen: .35, sheenRoughness: .8, sheenColor: new T.Color('#fff'), side: T.DoubleSide }), torso);
  const eL = J['joint-l-eye'], eR = J['joint-r-eye'], steel = new T.MeshStandardMaterial({ color: '#8d8a84', metalness: 1, roughness: .28 }), tube = new T.MeshPhysicalMaterial({ color: '#15181b', roughness: .38, clearcoat: .5 });
  const gl = new T.Group(); hd.add(gl); const gz = eL[2] + .33; for (const [e, s] of [[eL, 1], [eR, -1]]) { const sh = new T.Shape(), a = .215, b = .145, r = .085; sh.moveTo(-a + r, -b); sh.lineTo(a - r, -b); sh.quadraticCurveTo(a, -b, a, -b + r); sh.lineTo(a, b - r); sh.quadraticCurveTo(a, b, a - r, b); sh.lineTo(-a + r, b); sh.quadraticCurveTo(-a, b, -a, b - r); sh.lineTo(-a, -b + r); sh.quadraticCurveTo(-a, -b, -a + r, -b); const c = new T.CatmullRomCurve3(sh.getSpacedPoints(60).slice(0, 60).map(p => V(p.x, p.y, 0)), true), f = new T.Mesh(new T.TubeGeometry(c, 120, .0095, 10, true), steel); const gr = new T.Group(); gr.position.set(e[0] * 1.03, e[1] - .035, gz); gr.rotation.y = s * .13; gr.add(f); const ln = new T.Mesh(new T.ShapeGeometry(sh, 12), new T.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: .035, roughness: .02, envMapIntensity: .5, depthWrite: false })); gr.add(ln); gl.add(gr);
    const arm = new T.CatmullRomCurve3([V(e[0] * 1.03 + s * .215, e[1] + .035, gz - .03), V(e[0] + s * .43, e[1] + .045, gz - .22), V(e[0] + s * .5, e[1] + .03, gz - .7), V(e[0] + s * .5, e[1] - .02, gz - 1.15)]), am = new T.Mesh(new T.TubeGeometry(arm, 30, .0125, 8), steel); gl.add(am); }
  const bc = new T.CatmullRomCurve3([V(eR[0] * 1.03 + .215, eR[1] + .02, gz), V(0, eL[1] + .065, gz + .045), V(eL[0] * 1.03 - .215, eL[1] + .02, gz)]); gl.add(new T.Mesh(new T.TubeGeometry(bc, 20, .0125, 8), steel));
  // thin ribbons that taper to a point; normals roll along the strand so light slides over the hair
  const strands = list => { const K = list[0].p.length, n = list.length, po = new Float32Array(n * K * 6), no = new Float32Array(n * K * 6), co = new Float32Array(n * K * 6), ix = new Uint32Array(n * (K - 1) * 6); let o = 0, q = 0; const T0 = V(), N0 = V(), S0 = V();
    list.forEach((e, i) => { const tw = rnd() * .9 - .45; for (let k = 0; k < K; k++) { const a = e.p[Math.max(0, k - 1)], b = e.p[Math.min(K - 1, k + 1)], c = e.p[k], t = k / (K - 1); T0.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); e.ctr ? N0.set(c[0] - e.ctr.x, c[1] - e.ctr.y, c[2] - e.ctr.z) : N0.set(...e.n); N0.normalize(); S0.crossVectors(T0, N0).normalize(); const w = e.w * (1 - .8 * t * t), g = mix(.55, 1.08, Math.min(1, t * 1.8)); N0.addScaledVector(S0, tw).normalize();
      for (const s of [-1, 1]) { po[o] = c[0] + S0.x * w * s; po[o + 1] = c[1] + S0.y * w * s; po[o + 2] = c[2] + S0.z * w * s; const m = S0.clone().multiplyScalar(s * .55).add(N0).normalize(); no[o] = m.x; no[o + 1] = m.y; no[o + 2] = m.z; co[o] = (e.c[0] * g) ** 2.2; co[o + 1] = (e.c[1] * g) ** 2.2; co[o + 2] = (e.c[2] * g) ** 2.2; o += 3; } if (k < K - 1) { const v = (i * K + k) * 2; ix.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], q); q += 6; } } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(po, 3)); g.setAttribute('normal', new T.BufferAttribute(no, 3)); g.setAttribute('color', new T.BufferAttribute(co, 3)); g.setIndex(new T.BufferAttribute(ix, 1)); const m = new T.Mesh(g, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .5, specularIntensity: .45, side: T.DoubleSide, envMapIntensity: .9 })); m.receiveShadow = true; m.frustumCulled = false; return m; };
  // hair: thousands of thin strands grown from the hairline painted on the scalp, combed over from a side part
  { const g = headMesh.geometry, P = g.attributes.position, UV = g.attributes.uv, IX = g.index, im = X.skin.image, cv = document.createElement('canvas'), S = 512; cv.width = cv.height = S; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0, S, S); const px = cx.getImageData(0, 0, S, S).data;
    const eyeY = (eL[1] + eR[1]) / 2, ctr = V(0, eyeY + .12, -.12), mask = i => { const x = Math.min(S - 1, UV.getX(i) * S | 0), y = Math.min(S - 1, (1 - UV.getY(i)) * S | 0), o = (y * S + x) * 4, l = px[o] * .4 + px[o + 1] * .4 + px[o + 2] * .2; if (x < S * .63 || (P.getZ(i) > .25 && P.getY(i) < eyeY + .42) || (P.getY(i) < eyeY - .12 && P.getZ(i) > -.3) || (P.getY(i) < eyeY - .75)) return 0; return 1 - sst(66, 104, l); };
    const M = new Float32Array(P.count); for (let i = 0; i < P.count; i++) M[i] = mask(i);
    const TH = 72, PH = 48, rad = new Float32Array(TH * PH); const sph = (x, y, z) => { const r = Math.hypot(x, y, z) || 1; return [(Math.atan2(x, z) / 6.28318 + .5) * TH, Math.acos(clamp(y / r, -1, 1)) / 3.14159 * (PH - 1), r]; };
    for (let i = 0; i < P.count; i++) { if (P.getY(i) < -.6) continue; const [a, b, r] = sph(P.getX(i) - ctr.x, P.getY(i) - ctr.y, P.getZ(i) - ctr.z); if (r > 1.75) continue; const k = (Math.round(b)) * TH + (Math.round(a) % TH); if (r > rad[k]) rad[k] = r; }
    for (let q = 0; q < 6; q++) for (let b = 0; b < PH; b++) for (let a = 0; a < TH; a++) { const k = b * TH + a; if (!rad[k]) { let s = 0, n = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const y = b + j; if (y < 0 || y >= PH) continue; const v = rad[y * TH + (a + i + TH) % TH]; if (v) { s += v; n++; } } if (n) rad[k] = s / n; } }
    const RR = (a, b) => { const i = Math.floor(a), j = Math.min(PH - 2, b | 0), f = a - i, h = b - j, at = (p, q) => rad[q * TH + ((p % TH) + TH) % TH]; return mix(mix(at(i, j), at(i + 1, j), f), mix(at(i, j + 1), at(i + 1, j + 1), f), h); };
    const tri = [], cum = []; let sum = 0; const A0 = V(), B0 = V(), C0 = V(); for (let t = 0; t < IX.count; t += 3) { const a = IX.getX(t), b = IX.getX(t + 1), c = IX.getX(t + 2), m = (M[a] + M[b] + M[c]) / 3; if (m < .12) continue; A0.fromBufferAttribute(P, a); B0.fromBufferAttribute(P, b).sub(A0); C0.fromBufferAttribute(P, c).sub(A0); const ar = B0.cross(C0).length() * m; if (!(ar > 0)) continue; sum += ar; tri.push([a, b, c]); cum.push(sum); }
    const N = small ? 13000 : 34000, SEG = 6, list = [], part = .30, nz = (x, y, z) => Math.sin(x * 9.1 + z * 5.3) * .5 + Math.sin(y * 11.7 - z * 7.9 + 1.3) * .3 + Math.sin(x * 21 + y * 17 + z * 13) * .2;
    for (let n = 0; n < N; n++) { const r = rnd() * sum; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; cum[m] < r ? lo = m + 1 : hi = m; } const [a, b, c] = tri[lo]; let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, q = k => P.getX(a) * 0 + (k === 0 ? P.getX(a) * w + P.getX(b) * u + P.getX(c) * v : k === 1 ? P.getY(a) * w + P.getY(b) * u + P.getY(c) * v : P.getZ(a) * w + P.getZ(b) * u + P.getZ(c) * v);
      let x = q(0) - ctr.x, y = q(1) - ctr.y, z = q(2) - ctr.z; const top = sst(.28, .85, y + .45 * Math.max(0, z)), front = sst(.2, .8, z) * top, side = 1 - top, cl = nz(x, y, z), sd = x > part ? 1 : -1, near = 1 - sst(0, .3, Math.abs(x - part));
      const L = mix(.17, .62, top) * (.75 + rnd() * .5) * (sd > 0 ? .75 : 1), vol = mix(.035, .15, top) * (1 - near * .35), jit = (rnd() - .5) * .3 + cl * .35, p = [];
      for (let s = 0; s <= SEG; s++) { const t = s / SEG, [ua, ub, r0] = sph(x, y, z), R0 = RR(ua, ub) || r0, h = vol * Math.min(1, Math.sin(Math.min(1.75, t * 2.6)) * 1.05) * (.55 + .45 * ((n * 7919 % 97) / 97)) + .004, k = (R0 + h) / (r0 || 1); x *= k; y *= k; z *= k; p.push([x + ctr.x, y + ctr.y, z + ctr.z]);
        let dx = mix(0, sd * .95, top) + jit * .5, dy = mix(-1, front * .35 - .1, top), dz = mix(-.75, mix(-.6, -.95, front), top) + jit * .35; const nl = Math.hypot(x, y, z), nx = x / nl, ny = y / nl, nn = z / nl, d = dx * nx + dy * ny + dz * nn; dx -= d * nx; dy -= d * ny; dz -= d * nn; const dl = Math.hypot(dx, dy, dz) || 1, st = L / SEG / dl; x += dx * st; y += dy * st; z += dz * st; }
      const nl = Math.hypot(x, y, z), base = mix(.74, .60, top) + cl * .05, gg = clamp(base + (rnd() - .5) * .34 - (rnd() < .22 ? .16 * top : 0), .1, .86); if (p[SEG - 1][1] < eyeY - .95) continue; /* no stray hair below the nape */ list.push({ p, ctr, w: (small ? .0044 : .003) + rnd() * .0022, c: [gg, gg * .985, gg * .965] }); }
    const hm = strands(list); hm.castShadow = true; hd.add(hm); }
  // stethoscope: find the coat surface by ray, then lay the tube on it
  { const coat = torso.children[0], rc2 = new T.Raycaster(), hit = (x, y) => { rc2.set(V(x, y, 6), V(0, 0, -1)); const h = rc2.intersectObject(coat)[0]; return h ? h.point.z : null; }; torso.updateMatrixWorld(true); const yo = doc.position.y; clinic.updateMatrixWorld(true);
    for (const s of [-1, 1]) { const pts = []; for (const [x, y] of [[.46, -.62], [.52, -.85], [.56, -1.15], [.56, -1.5], [.5, -1.9], [.4, -2.3], [.24, -2.7], [.03, -2.98]]) { const z = hit(s * x, y + yo); if (z != null) pts.push(V(s * x, y, z + .055)); } if (pts.length > 3) { pts.unshift(V(s * .5, pts[0].y + .28, pts[0].z - .45)); const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 90, .038, 12), tube); m.castShadow = m.receiveShadow = true; torso.add(m); } } }
  const deskT = canvasTex(2048, 512, (g, w, h) => { g.fillStyle = '#3a2214'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(${rnd() < .5 ? '110,66,36' : '18,9,4'},${.05 + rnd() * .16})`; g.lineWidth = .6 + rnd() * 2.4; const y = rnd() * h, a = rnd() * 9; g.beginPath(); for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x * .004 + a) * 9); g.stroke(); } });
  const desk = new T.Mesh(new T.BoxGeometry(16, .25, 3.2), new T.MeshPhysicalMaterial({ map: deskT, roughness: .38, clearcoat: .7, clearcoatRoughness: .18 })); desk.position.set(0, -4.05, 2.6); desk.receiveShadow = true; clinic.add(desk);
  const win = shadow(new T.DirectionalLight('#fff2dd', 3.1), 6); win.position.set(-5, 3.6, 5.2); Object.assign(win.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -4, near: 1, far: 18 }); const fill = new T.DirectionalLight('#bcd3e2', .55); fill.position.set(5, .6, 5); const rimL = new T.DirectionalLight('#fff0d8', 2.4); rimL.position.set(3.4, 3, -5); clinic.add(win, fill, rimL);
  const setMorph = (n, v) => morphs.forEach(m => { const i = m.geometry.userData.names.indexOf(n); if (i >= 0) m.morphTargetInfluences[i] = v; });
  // ---------- REPORT ----------
  const rep = sets.report = mkSet('#14302f', '#040909'); const repG = new T.Group(); rep.add(repG); const repK = new T.PointLight('#4fdcd6', 14, 8); repG.add(repK); const rk = new T.DirectionalLight('#fff', 1.5); rk.position.set(-3, 5, 5); rep.add(rk);
  const core = new T.Mesh(new T.IcosahedronGeometry(.42, 5), new T.MeshPhysicalMaterial({ color: '#0d3b3b', emissive: '#4fdcd6', emissiveIntensity: .5, roughness: .15, clearcoat: 1 })); repG.add(core); const coreGlow = glow(TEAL, 3); repG.add(coreGlow);
  const quads = [0, 1, 2, 3].map(i => {
    const s = new T.Shape(), g = .045, a0 = g, a1 = Math.PI / 2 - g; s.absarc(0, 0, 1.62, a0, a1, false); s.absarc(0, 0, .72, a1 - .03, a0 + .03, true); s.closePath();
    const ge = new T.ExtrudeGeometry(s, { depth: .34, bevelEnabled: true, bevelSize: .035, bevelThickness: .05, bevelSegments: 5, curveSegments: 40 }); ge.translate(0, 0, -.17);
    const m = new T.Mesh(ge, new T.MeshPhysicalMaterial({ color: '#a8e8e6', roughness: .1, transparent: true, opacity: .42, clearcoat: 1, envMapIntensity: .8, emissive: '#2c9b98', emissiveIntensity: .12, depthWrite: false }));
    const h = new T.Group(); h.add(m); h.rotation.z = -Math.PI / 2 * (i - 1) - Math.PI / 2; repG.add(h); h.userData = { k: 0, m }; const an = h.rotation.z + Math.PI / 4; h.userData.dir = V(Math.cos(an), Math.sin(an), 0); return h;
  });
  const orbit = new T.Mesh(new T.TorusGeometry(1.9, .008, 8, 160), new T.MeshBasicMaterial({ color: '#4fdcd6', transparent: true, opacity: .25 })); repG.add(orbit);
  const seal = { v: 0 };
  function repStep(t) { quads.forEach(q => { const k = q.userData.k, e = k <= 0 ? 0 : back(clamp(k)); q.visible = k > .001; q.position.copy(q.userData.dir).multiplyScalar((1 - e) * 2.6 + .04 * (1 - seal.v)); q.position.z = (1 - e) * 1.6; q.userData.m.material.opacity = .42 * clamp(k * 2); q.userData.m.material.emissiveIntensity = .12 + .5 * seal.v + .6 * gauss(k - 1, .12) * (1 - seal.v) * (k < 1 ? 1 : 0); }); const n = quads.reduce((a, q) => a + clamp(q.userData.k), 0) / 4; core.material.emissiveIntensity = .35 + n * .9 + seal.v * .8 + Math.sin(t * 2) * .06; coreGlow.material.opacity = .18 + n * .25 + seal.v * .3; core.rotation.y = t * .3; orbit.scale.setScalar(1 + .25 * (1 - seal.v)); orbit.material.opacity = .15 + .6 * seal.v; repG.rotation.y = Math.sin(t * .4) * .2 * (1 - seal.v * .5); repG.rotation.x = -.12 + Math.sin(t * .3) * .05; repK.intensity = 6 + n * 10; }

  // ---------- loop ----------
  let cur = 'studio', tweens = [], time = 0, last = 0, yaw = 0, yawT = 0, spin = 1, talk = 0, talkT = 0, mouthV = null, look = 0, lookT = 0, frames = 0, slow = 0; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; const ticks = new Set();
  const api = {
    T, cam, C, U, inh, inh2, quads, seal, sets, V, M: Mm, throat, small, calm, rideL,
    where: () => cur, show(n) { cur = n; rpass.scene = sets[n]; api.rideOn(false); },
    outer(b) { outerG.visible = b; },
    kill() { tweens.forEach(t => t.no?.()); tweens = []; ticks.clear(); },
    tween(sec, f, e = ease) { return new Promise(res => tweens.push({ t: 0, sec: Math.max(sec, .001), f, e, res })); },
    to(o, k, v, sec, e) { const a = o[k]; return api.tween(sec, t => { o[k] = mix(a, v, t); }, e); },
    camTo(pos, tgt, sec, fov = 35) { const my = C.move = (C.move || 0) + 1; /* a newer move cancels the older one */ const a = C.pos.clone(), b = C.tgt.clone(), f = C.fov; if (!sec) { C.pos.copy(pos); C.tgt.copy(tgt); C.fov = fov; return Promise.resolve(); } return api.tween(sec, t => { if (my !== C.move) return; C.pos.lerpVectors(a, pos, t); C.tgt.lerpVectors(b, tgt, t); C.fov = mix(f, fov, t); }); },
    spray() { mistT = 0; }, noMist() { mistT = -1; }, spin(v) { spin = v; }, face(v) { turn.rotation.y = v; yaw = yawT = 0; },
    fire, noMed() { Mm.on = false; Mm.cam = 0; U.front.value = -1; U.lit.value = 0; throat.material.opacity = 0; },
    talk(v) { talkT = v; }, mouth(v) { mouthV = v; }, look(v) { lookT = v; }, shift(v, now) { C.shiftTo = v; if (now) C.shift = v; }, tick(f) { ticks.add(f); return () => ticks.delete(f); },
    ride(k) { const s = clamp(k), p = rideC.getPointAt(s), q = rideC.getPointAt(Math.min(1, s + mix(.05, .02, s))); C.pos.copy(p); C.tgt.copy(q); if (s > .975) C.tgt.copy(p).add(rideC.getTangentAt(.975)); C.fov = 74; Mm.cam = s; UI.front.value = (s + .07) * rideL; },
    rideOn(b) { inside.visible = b; outerG.visible = !b; air.children[0].visible = !b; air.background = b ? new T.Color('#050101') : null; },
    project(obj, x, y, z) { const p = V(x, y, z); obj.updateWorldMatrix(true, false); obj.localToWorld(p); p.project(cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H, p.z < 1]; },
    render: () => frame(performance.now(), true), info: () => ({ tris: R.info.render.triangles, calls: R.info.render.calls, dpr, slow, NL: NL })
  };
  let drag = null; canvas.addEventListener('pointerdown', e => { drag = e.clientX; }); addEventListener('pointermove', e => { if (drag != null) { yawT += (e.clientX - drag) * .008; drag = e.clientX; } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => drag = null);
  function frame(now, once) {
    const raw = (now - last) / 1000, dt = Math.min(.15, raw || .016); last = now; time += dt;
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) size();
    if (!once && raw < .5) { frames++; if (raw > .034) slow++; if (frames > 90) { if (slow > 55) { if (dpr > .8) { dpr = Math.max(.8, dpr * .8); size(); } else bloom.enabled = false; } frames = slow = 0; } }
    for (const t of tweens.slice()) { t.t += dt; const u = clamp(t.t / t.sec); t.f(t.e(u), u); if (u >= 1) { tweens.splice(tweens.indexOf(t), 1); t.res(); } }
    ticks.forEach(f => f(dt, time)); U.time.value = time; const k = 1 - Math.exp(-dt * 5);
    if (cur === 'studio') { turn.rotation.y += dt * .28 * spin * (calm ? 0 : 1); yaw += (yawT - yaw) * k; inh.g.rotation.y = yaw; inh.g.position.y = -.35 + Math.sin(time * .8) * .04; inh.apply(); mistStep(dt); }
    if (cur === 'airway') { inh2.apply(); medStep(dt); }
    if (cur === 'clinic') { talk += (talkT - talk) * (1 - Math.exp(-dt * 16)); look += (lookT - look) * k; const sh = Math.sin(time * 9.3) * Math.sin(time * 5.1); if (mouthV) { setMorph('open', Math.min(.46, mouthV.o * .55)); setMorph('round', mouthV.r * .85); setMorph('wide', mouthV.w * .55); } else { setMorph('open', Math.min(.5, talk * .6)); setMorph('round', talk * Math.max(0, sh) * .8); setMorph('wide', talk * Math.max(0, -sh) * .3); } setMorph('smile', .1 + .08 * (1 - look)); setMorph('frown', look * .55 + talk * .12); setMorph('up', .12 + .3 * Math.max(0, Math.sin(time * .9)) * talk); const bl = time % 3.9; setMorph('blink', bl < .2 ? Math.sin(bl / .2 * Math.PI) : .06 + look * .22);
      torso.scale.setScalar(1 + Math.sin(time * 1.3) * .003); headG.rotation.x = .02 + talk * .035 + Math.sin(time * .7) * .01 + look * .13; headG.rotation.y = Math.sin(time * .43) * .035 + Math.sin(time * 1.9) * .02 * talk; headG.rotation.z = Math.sin(time * .53) * .012; }
    if (cur === 'report') repStep(time);
    // camera
    C.shift += (C.shiftTo - C.shift) * k; const asp = W / H; cam.aspect = asp; const need = 1.25; cam.fov = asp < need && !inside.visible ? Math.min(82, 2 * Math.atan(Math.tan(C.fov * Math.PI / 360) * need / asp) * 180 / Math.PI) : C.fov;
    cam.position.copy(C.pos); if (!calm && !inside.visible) { cam.position.x += Math.sin(time * .31) * .035; cam.position.y += Math.sin(time * .23) * .03; } cam.up.set(0, 1, 0); if (inside.visible) cam.up.set(.35, .2, 1).normalize(); cam.lookAt(C.tgt);
    const wide = asp > 1; cam.setViewOffset(W, H, wide ? C.shift * W * .2 : 0, wide ? 0 : Math.abs(C.shift) * H * .16, W, H); cam.updateProjectionMatrix();
    const pk = H * R.getPixelRatio() / (2 * Math.tan(cam.fov * Math.PI / 360)); mist.material.uniforms.k.value = pk; med.material.uniforms.k.value = pk; med.material.uniforms.mx.value = (inside.visible ? 34 : 30) * R.getPixelRatio();
    cam.near = inside.visible ? .004 : .05; cam.updateProjectionMatrix(); bloom.strength = cur === 'clinic' ? .1 : .32; comp.render(dt); if (!once) requestAnimationFrame(frame);
  }
  size(); rpass.scene = sets.studio; requestAnimationFrame(frame); return api;
}
