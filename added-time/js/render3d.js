/* Wing Run: the 3D view. A real 3D pitch, stadium, gates and a motion-captured runner in the player's kit. */
import * as THREE from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "../vendor/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "../vendor/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "../vendor/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "../vendor/jsm/postprocessing/ShaderPass.js";
import { Crowd } from "./crowd.js";
import { readClips } from "./players.js";
import { GoalView } from "./pitch3d.js";
import { DefendView } from "./defend3d.js";
import { PassView } from "./pass3d.js";
import { OutputPass } from "../vendor/jsm/postprocessing/OutputPass.js";

// Final colour pass: darker corners, a little more contrast and colour, and fine film grain.
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.12);
      c *= mix(vec3(0.96, 1.0, 1.05), vec3(1.04, 1.0, 0.95), l);
      vec2 d = vUv - 0.5;
      c *= 1.0 - smoothstep(0.25, 0.95, dot(d, d) * 1.9) * 0.55;
      c += (hash(vUv * 900.0) - 0.5) * 0.022;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

const WR = window.WR;
const LANE = 2.2; // metres between lane centres
const ZS = 0.85; // metres per game distance unit
const GZ = -100; // where the goal line sits before he sets off up the pitch
// The motion-captured moves: playback speed, blend-in time, and how each one ends.
const MOVES = {
  run: { rate: 1.3, fade: 0.25 },
  sprint: { rate: 1.15, fade: 0.14 },
  jump: { rate: 1.1, fade: 0.1, once: true },
  tackle: { rate: 1.3, fade: 0.12, once: true },
  trip: { rate: 1.0, fade: 0.1, once: true, hold: true },
  kick: { rate: 1.2, fade: 0.15, once: true },
  pass: { rate: 1, fade: 0.2, once: true, hold: true },
  win: { rate: 1, fade: 0.35, start: 1.2, party: true },
  dance: { rate: 1, fade: 0.35, party: true },
  idle: { rate: 1, fade: 0.3 },
};
// Celebrations are looked up by id. Each may turn him side-on, carry him across the grass, and lead into another.
for (const p of (WR.PARTIES || []).concat(WR.PARTY_EXTRA || [])) MOVES[p.id] = Object.assign({ rate: 1, fade: 0.35, party: true }, MOVES[p.id], p.move);
const STRIPE = 11; // metres for one light and one dark mown band

class Render3D {
  constructor(game) {
    this.game = game;
    this.ready = false;
    const canvas = document.getElementById("gl");
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    } catch (e) {
      canvas.remove();
      return; // no WebGL on this device: the flat view carries on
    }
    const r = this.renderer;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.08;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#05080f"); // a night match under the lights
    this.scene.fog = new THREE.Fog("#0b1a16", 70, 230);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
    this.clock = new THREE.Clock();
    this.v = new THREE.Vector3();
    this.laneBits = []; // things that belong to the running lanes only
    this.stagePos = new THREE.Vector3(); this.v2 = new THREE.Vector3(); this.v3 = new THREE.Vector3(); this.q1 = new THREE.Quaternion();
    this.buildLights();
    this.buildPitch();
    this.buildSides();
    this.buildStand();
    this.buildAir();
    this.buildGates();
    this.buildBall();
    this.loadRunner();
    this.buildFx();
    this.resize();
    this.ready = true;
  }

  // Four banks of floodlights: two in front of him that throw crossed shadows, two beyond that pick out his edges.
  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0x9fb6ff, 0x16361f, 0.34));
    // light bounced from a real stadium, captured as a panorama (Poly Haven "Stadium 01", CC0)
    new THREE.TextureLoader().load("models/env.jpg", (t) => {
      t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
      const pm = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pm.fromEquirectangular(t).texture;
      this.scene.environmentIntensity = 0.5;
      t.dispose(); pm.dispose();
    });
    const flood = (col, power, size) => {
      const l = new THREE.DirectionalLight(col, power);
      l.castShadow = true;
      l.shadow.mapSize.set(size, size);
      const sc = l.shadow.camera;
      sc.left = -7; sc.right = 7; sc.top = 8; sc.bottom = -8; sc.near = 1; sc.far = 60;
      l.shadow.bias = -0.0015; l.shadow.radius = 5;
      this.scene.add(l, l.target);
      return l;
    };
    this.sun = flood(0xf1f6ff, 2.0, 1024);
    this.sun2 = flood(0xfff3df, 1.3, 1024);
    for (const side of [-1, 1]) {
      const rim = new THREE.DirectionalLight(0xcfe2ff, 1.5);
      rim.position.set(side * 16, 11, -20);
      this.scene.add(rim);
    }
  }

  // Point the shadow lights at a wider patch of grass, such as the whole goalmouth. Nothing given puts them back on the runner.
  floods(area) {
    this.area = area;
    for (const l of [this.sun, this.sun2]) {
      const sc = l.shadow.camera, h = area ? area.half : 7;
      sc.left = -h; sc.right = h; sc.top = area ? h : 8; sc.bottom = area ? -h : -8;
      sc.updateProjectionMatrix();
    }
  }

  // Bloom makes the floodlights and flares glow; the grade gives the picture its match-night look.
  buildFx() {
    this.fxOn = false;
    try {
      const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 1.5);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
      this.grade = new ShaderPass(GradeShader);
      this.composer.addPass(this.grade);
      this.fxOn = true;
      this.slow = 0; this.frames = 0;
    } catch (e) { this.composer = null; }
  }

  dot() {
    const c = document.createElement("canvas"); c.width = c.height = 32;
    const x = c.getContext("2d"), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.4, "rgba(255,255,255,0.5)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  }

  // Dust and insects drifting through the floodlight beams, and the beams themselves.
  buildAir() {
    const N = 260, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 60; pos[i * 3 + 1] = 0.5 + Math.random() * 14; pos[i * 3 + 2] = -Math.random() * 90 + 4; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ map: this.dot(), color: new THREE.Color(1.8, 1.8, 1.7), size: 0.09, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }));
    this.scene.add(this.motes);
    // soft beams coming down from the four floodlight banks
    const cv = document.createElement("canvas"); cv.width = 64; cv.height = 256;
    const x = cv.getContext("2d"), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 64, 256);
    const side = x.createLinearGradient(0, 0, 64, 0);
    side.addColorStop(0, "rgba(0,0,0,1)"); side.addColorStop(0.5, "rgba(0,0,0,0)"); side.addColorStop(1, "rgba(0,0,0,1)");
    x.globalCompositeOperation = "destination-out"; x.fillStyle = side; x.fillRect(0, 0, 64, 256);
    const tex = new THREE.CanvasTexture(cv);
    for (const [bx, bz, lean] of [[-58, -96, 0.5], [58, -96, -0.5], [-30, -100, 0.22], [30, -100, -0.22]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(46, 70), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.75, 0.85, 1.1), transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.position.set(bx + lean * 30, 24, bz);
      m.rotation.z = lean;
      this.scene.add(m);
    }
  }

  buildPitch() {
    // the goal, its markings and the big stand travel towards him as he works his way up the pitch
    this.end = new THREE.Group();
    this.scene.add(this.end);
    this.endZ = 0;
    this.renderer.localClippingEnabled = true;
    this.boardClip = [new THREE.Plane(new THREE.Vector3(0, 0, 1), 82)];
    // mown grass: light and dark bands down the pitch, fainter bands across it, and thousands of blades
    const cv = document.createElement("canvas");
    cv.width = 512; cv.height = 1024;
    const x = cv.getContext("2d");
    x.fillStyle = "#4d8f2b"; x.fillRect(0, 0, 512, 512);
    x.fillStyle = "#3b7a22"; x.fillRect(0, 512, 512, 512);
    x.fillStyle = "rgba(255,255,255,0.045)"; x.fillRect(0, 0, 256, 1024);
    for (let i = 0; i < 60000; i++) {
      const v = Math.random();
      x.fillStyle = v < 0.45 ? "rgba(210,255,190,0.07)" : v < 0.9 ? "rgba(0,35,10,0.10)" : "rgba(240,230,150,0.05)";
      x.fillRect(Math.random() * 512, Math.random() * 1024, 1, 2 + Math.random() * 6);
    }
    for (let i = 0; i < 90; i++) { // worn and lush patches
      const px = Math.random() * 512, py = Math.random() * 1024, r = 20 + Math.random() * 70;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, Math.random() < 0.5 ? "rgba(0,30,8,0.10)" : "rgba(200,255,170,0.06)"); g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
    // a one-metre patch of blades seen from above: brighter means taller
    const blades = document.createElement("canvas");
    blades.width = blades.height = 512;
    const bx = blades.getContext("2d");
    bx.fillStyle = "#101010"; bx.fillRect(0, 0, 512, 512);
    bx.lineCap = "round";
    for (let i = 0; i < 9000; i++) {
      const px = Math.random() * 512, py = Math.random() * 512, a = Math.random() * 7, len = 5 + Math.random() * 11, tone = (i / 9000) * 0.75 + Math.random() * 0.25;
      const ex = Math.cos(a) * len, ey = Math.sin(a) * len;
      for (const ox of [0, px + ex > 512 ? -512 : px + ex < 0 ? 512 : 0]) for (const oy of [0, py + ey > 512 ? -512 : py + ey < 0 ? 512 : 0]) {
        for (let k = 0; k < 3; k++) { // each blade rises from root to tip
          const v = Math.floor(255 * tone * (0.35 + 0.325 * k));
          bx.strokeStyle = `rgb(${v},${v},${v})`; bx.lineWidth = 3.2 - k * 0.8;
          bx.beginPath(); bx.moveTo(px + ox + (ex * k) / 3, py + oy + (ey * k) / 3); bx.lineTo(px + ox + (ex * (k + 1)) / 3, py + oy + (ey * (k + 1)) / 3); bx.stroke();
        }
        if (ox === 0 && oy === 0 && px + ex >= 0 && px + ex <= 512 && py + ey >= 0 && py + ey <= 512) break;
      }
    }
    const bladeTex = new THREE.CanvasTexture(blades);
    bladeTex.wrapS = bladeTex.wrapT = THREE.RepeatWrapping;
    bladeTex.anisotropy = 4;
    this.turf = { uBlades: { value: bladeTex }, uRoll: { value: 0 } };
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(270 / 12, 130 / STRIPE);
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.grass = tex;
    // the relief of the turf comes from a photo scan of real grass (Poly Haven "Leafy Grass", CC0)
    const btex = new THREE.TextureLoader().load("models/grass_n.jpg");
    btex.wrapS = btex.wrapT = THREE.RepeatWrapping;
    btex.repeat.set(270 / 2, 130 / 2);
    btex.anisotropy = 4;
    this.grassBump = btex;
    const turfMat = new THREE.MeshStandardMaterial({ map: tex, normalMap: btex, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.9, metalness: 0 });
    // Close to the camera the shader looks down between the blades, so the grass has real depth without extra geometry.
    turfMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.turf);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vTurf;").replace("#include <project_vertex>", "#include <project_vertex>\nvTurf = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTurf; uniform sampler2D uBlades; uniform float uRoll;")
        .replace("#include <map_fragment>", `#include <map_fragment>
        {
          vec3 ray = vTurf - cameraPosition;
          float far = length(ray), near = 1.0 - smoothstep(9.0, 26.0, far);
          vec2 at = vec2(vTurf.x, vTurf.z - uRoll);
          vec2 gx = dFdx(at) * 1.15, gy = dFdy(at) * 1.15;
          float broad = textureGrad(uBlades, at * 0.031, gx * 0.031, gy * 0.031).r;
          float tall = 0.45;
          if (near > 0.01) {
            vec2 step_ = (ray.xz / -ray.y) * 0.05 / 9.0;
            float level = 1.0; vec2 p = at; tall = 0.0;
            for (int i = 0; i < 9; i++) {
              float h = textureGrad(uBlades, p * 1.15, gx, gy).r;
              if (h >= level) { tall = level; break; }
              tall = max(tall, h * 0.6); level -= 0.105; p += step_;
            }
          }
          vec3 root = diffuseColor.rgb * vec3(0.30, 0.36, 0.26), tip = diffuseColor.rgb * vec3(1.5, 1.42, 1.25);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(root, tip, smoothstep(0.0, 0.95, tall)), near * 0.85);
          diffuseColor.rgb *= 0.86 + 0.42 * broad;
        }`);
    };
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(270, 130), turfMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.z = -45;
    pitch.receiveShadow = true;
    this.scene.add(pitch);
    const strip = (xc, wide, col, opacity, y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, 130), new THREE.MeshBasicMaterial({ color: col, transparent: opacity < 1, opacity, depthWrite: false, clippingPlanes: this.boardClip }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(xc, y, -45);
      m.userData.lane = true;
      this.scene.add(m); this.laneBits.push(m);
    };
    const edge = 1.62 * LANE;
    strip(-edge, 0.13, 0xffffff, 0.9, 0.012); strip(edge, 0.13, 0xffffff, 0.9, 0.012);
    strip(-LANE / 2, 0.05, 0xffffff, 0.28, 0.012); strip(LANE / 2, 0.05, 0xffffff, 0.28, 0.012);
    // the far end of the pitch: goal line, six-yard box, penalty area and the goal with its net
    const line = (x0, z0, x1, z1) => {
      const w = Math.abs(x1 - x0) + 0.14, d = Math.abs(z1 - z0) + 0.14;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.014, (z0 + z1) / 2); this.end.add(m);
    };
    line(-36, GZ, 36, GZ);
    line(-20.16, GZ + 16.5, 20.16, GZ + 16.5); line(-20.16, GZ, -20.16, GZ + 16.5); line(20.16, GZ, 20.16, GZ + 16.5);
    line(-9.16, GZ + 5.5, 9.16, GZ + 5.5); line(-9.16, GZ, -9.16, GZ + 5.5); line(9.16, GZ, 9.16, GZ + 5.5);
    const post = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    const goal = new THREE.Group();
    for (const gx of [-3.66, 3.66]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.44, 10), post); p.position.set(gx, 1.22, 0); goal.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 7.4, 10), post); bar.rotation.z = Math.PI / 2; bar.position.y = 2.44; goal.add(bar);
    const ncv = document.createElement("canvas"); ncv.width = ncv.height = 64;
    const nx = ncv.getContext("2d"); nx.strokeStyle = "rgba(255,255,255,0.9)"; nx.lineWidth = 3; nx.strokeRect(0, 0, 64, 64);
    const ntex = new THREE.CanvasTexture(ncv); ntex.wrapS = ntex.wrapT = THREE.RepeatWrapping;
    const netMat = (rx, ry) => { const t = ntex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }); };
    const backNet = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 2.4, 28, 10), netMat(48, 16)); backNet.position.set(0, 1.2, -1.9); goal.add(backNet);
    this.net = backNet; this.netHome = backNet.geometry.attributes.position.array.slice();
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 1.9), netMat(48, 12)); topNet.rotation.x = -Math.PI / 2; topNet.position.set(0, 2.42, -0.95); goal.add(topNet);
    for (const gx of [-3.65, 3.65]) { const sn = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.4), netMat(12, 16)); sn.rotation.y = Math.PI / 2; sn.position.set(gx, 1.2, -0.95); goal.add(sn); }
    goal.position.z = GZ;
    this.end.add(goal);
    this.goal = goal;
  }

  // The end stand is one huge raked tier, like a real single-tier "wall" behind the goal: rows climb away from
  // the pitch, split by stairways, with flags, a crowd surfer flag, flares and smoke among the fans.
  buildStand() {
    const RAKE = (32 * Math.PI) / 180, WIDE = 260, LEN = 64, Y0 = 2.2, Z0 = -104;
    const gap = (sx, r) => sx % 25 === 0 || ((r === 19 || r === 20 || r === 40 || r === 41) && sx % 50 > 22 && sx % 50 < 28);
    this.tier = { RAKE, WIDE, LEN, Y0, Z0, ROWS: 58, SEATS: 375, gap };
    const top = Y0 + LEN * Math.sin(RAKE);
    // roof, floodlights and sky sit behind and above the tier
    const tex = new THREE.CanvasTexture(this.game.makeBackdrop(2048, 430));
    tex.colorSpace = THREE.SRGBColorSpace;
    this.standTex = tex;
    const wide = 270, high = (wide * 430) / 2048;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshBasicMaterial({ map: tex, fog: false, toneMapped: false }));
    back.position.set(0, top - high * 0.5 + high / 2 - 0.5, Z0 - LEN * Math.cos(RAKE) - 1);
    this.end.add(back);
    // the tier itself
    const cv = document.createElement("canvas");
    cv.width = 4096; cv.height = 1024;
    this.crowdCv = cv;
    this.crowdTex = new THREE.CanvasTexture(cv);
    this.crowdTex.colorSpace = THREE.SRGBColorSpace;
    this.crowdTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const group = new THREE.Group();
    group.position.set(0, Y0, Z0);
    group.rotation.x = -(Math.PI / 2 - RAKE);
    const slope = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, LEN), new THREE.MeshBasicMaterial({ map: this.crowdTex, color: 0xc4c4c4, fog: false, toneMapped: false }));
    slope.position.y = LEN / 2;
    group.add(slope);
    // a second layer of raised scarves and arms that pulses, so the crowd bounces
    const cv2 = document.createElement("canvas");
    cv2.width = 2048; cv2.height = 512;
    this.bounceCv = cv2;
    this.bounceTex = new THREE.CanvasTexture(cv2);
    this.bounceTex.colorSpace = THREE.SRGBColorSpace;
    this.bounceMat = new THREE.MeshBasicMaterial({ map: this.bounceTex, transparent: true, fog: false, toneMapped: false, depthWrite: false });
    const bounce = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, LEN), this.bounceMat);
    bounce.position.set(0, LEN / 2, 0.15);
    group.add(bounce);
    // crowd surfer flag passed over the heads, lying on the slope
    const scv = document.createElement("canvas");
    scv.width = 512; scv.height = 320;
    this.surfCv = scv;
    this.surfTex = new THREE.CanvasTexture(scv);
    this.surfTex.colorSpace = THREE.SRGBColorSpace;
    this.surf = new THREE.Mesh(new THREE.PlaneGeometry(36, 22, 14, 9), new THREE.MeshBasicMaterial({ map: this.surfTex, fog: false, toneMapped: false, side: THREE.DoubleSide }));
    this.surf.position.set(-62, 21, 0.6);
    this.surfHome = this.surf.geometry.attributes.position.array.slice();
    group.add(this.surf);
    this.end.add(group);
    // wall and boards along the front of the stand
    const wall = new THREE.Mesh(new THREE.BoxGeometry(WIDE, Y0 + 0.5, 0.6), new THREE.MeshBasicMaterial({ color: 0x0c1430, fog: false }));
    wall.position.set(0, (Y0 + 0.5) / 2, Z0 + 0.3);
    this.end.add(wall);
    // supporters' banners tied along the front wall
    const wcv = document.createElement("canvas"); wcv.width = 2048; wcv.height = 96;
    this.wallCv = wcv; this.wallTex = new THREE.CanvasTexture(wcv); this.wallTex.colorSpace = THREE.SRGBColorSpace;
    this.wallTex.wrapS = THREE.RepeatWrapping; this.wallTex.repeat.set(5, 1); this.wallTex.offset.x = 0.0; this.wallTex.anisotropy = 8;
    const cloths = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, 2.44), new THREE.MeshBasicMaterial({ map: this.wallTex, fog: false, toneMapped: false }));
    cloths.position.set(0, 1.42, Z0 + 0.62);
    this.end.add(cloths);
    const plain = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.5), new THREE.MeshBasicMaterial({ color: 0x070c1c, fog: false }));
    plain.position.set(0, 1.42, Z0 + 0.7);
    this.end.add(plain);
    // flags on poles, standing up out of the crowd
    const at = (x, up) => new THREE.Vector3(x, Y0 + up * Math.sin(RAKE), Z0 - up * Math.cos(RAKE));
    this.flagCvs = [0, 1, 2, 3].map(() => { const c = document.createElement("canvas"); c.width = 128; c.height = 80; return c; });
    this.flagTexs = this.flagCvs.map((c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; });
    const flagMats = this.flagTexs.map((t) => new THREE.MeshBasicMaterial({ map: t, fog: false, toneMapped: false, side: THREE.DoubleSide }));
    const poleMat = new THREE.MeshBasicMaterial({ color: 0xd8dce8, fog: false });
    this.flags = [];
    const spots = [[-112, 9], [-96, 30], [-84, 14], [-40, 8], [-30, 44], [-22, 22], [-8, 50], [6, 9], [18, 40], [30, 12], [44, 26], [58, 48], [70, 10], [84, 34], [98, 16], [112, 42], [-70, 50], [-104, 48]];
    spots.forEach(([fx, up], k) => {
      const g = new THREE.Group();
      g.position.copy(at(fx, up));
      const big = k % 3 === 0 ? 1.45 : 1;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6.2 * big, 5), poleMat);
      pole.position.y = 3.1 * big;
      const geo = new THREE.PlaneGeometry(5.4 * big, 3.4 * big, 8, 1);
      geo.translate(2.7 * big, 0, 0);
      const cloth = new THREE.Mesh(geo, flagMats[k % 4]);
      cloth.position.y = 6.2 * big - 1.7 * big;
      g.add(pole, cloth);
      this.end.add(g);
      this.flags.push({ g, geo, home: geo.attributes.position.array.slice(), ph: k * 1.7, rate: 1.6 + (k % 5) * 0.22, big });
    });
    // flares and coloured smoke
    const glowCv = document.createElement("canvas");
    glowCv.width = glowCv.height = 64;
    const gx = glowCv.getContext("2d"), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
    const soft = new THREE.CanvasTexture(glowCv);
    this.flares = [];
    [[-118, 20, 0], [-48, 34, 1], [38, 46, 0], [76, 20, 1], [120, 30, 0], [-6, 16, 1]].forEach(([fx, up, kind], k) => {
      const base = at(fx, up); base.y += 2.2;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: new THREE.Color(4, 0.8, 0.55), blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true }));
      glow.position.copy(base);
      this.end.add(glow);
      const puffs = [];
      for (let n = 0; n < 7; n++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, fog: false, depthWrite: false, transparent: true }));
        this.end.add(sp);
        puffs.push({ sp, age: n / 7, drift: (Math.random() - 0.5) * 5 });
      }
      this.flares.push({ base, glow, puffs, kind, ph: k * 2.1 });
    });
    // floodlights along the roof edge, bright enough to glow
    this.lamps = [];
    for (let k = 0; k < 22; k++) {
      const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: new THREE.Color(7, 7.4, 8.5), blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true }));
      const big = k % 3 === 0 ? 1.5 : 1;
      lamp.position.set((k - 10.5) * 11.5, top + 6.2, Z0 - LEN * Math.cos(RAKE) + 4);
      lamp.scale.setScalar(1.9 * big);
      this.end.add(lamp);
      this.lamps.push({ lamp, big, ph: k * 1.3 });
    }
    this.standT = 0;
    this.paintCrowd();
    // once the pictures of the fans arrive, real people take the painted seats
    const L = new THREE.TextureLoader();
    Promise.all([L.loadAsync("models/fans.jpg"), L.loadAsync("models/fans_m.png")]).then(([a, b]) => {
      this.crowd = new Crowd(a, b);
      this.end.add(this.crowd.group); this.scene.add(this.crowd.sides);
      this.paintCrowd();
    }).catch((e) => console.error("Fans failed to load", e));
  }

  // Paints every fan in the tier: shirts, faces, arms up, scarves held high, stairways, exits and the name in cards.
  paintCrowd() {
    const look = WR.look(), kit = look.kit, pale = WR.isLight(kit.shirt);
    const dark = pale ? (WR.isLight(kit.trim) ? "#132257" : kit.trim) : kit.shirt;
    const second = pale ? dark : (kit.shirt2.toLowerCase() !== kit.shirt.toLowerCase() ? kit.shirt2 : "#ffffff");
    const nm = (look.name || "").toUpperCase().slice(0, 10);
    const seatsOnly = (cv, T) => {
      const x = cv.getContext("2d"), W = cv.width, H = cv.height, rh = H / T.ROWS, sw = W / T.SEATS;
      const seat = new THREE.Color(dark).multiplyScalar(0.5).getStyle();
      for (let r = 0; r < T.ROWS; r++) {
        const y = r * rh;
        x.fillStyle = "#12172a"; x.fillRect(0, y, W, rh + 1);
        x.fillStyle = "#272e45"; x.fillRect(0, y + rh * 0.72, W, rh * 0.28);
        for (let k = 0; k < T.SEATS; k++) {
          const px = k * sw;
          if (T.gap(k, r)) {
            if (k % 25 === 0) { x.fillStyle = "#6d748a"; x.fillRect(px, y, sw, rh * 0.62); x.fillStyle = "#474e63"; x.fillRect(px, y + rh * 0.62, sw, rh * 0.4); x.fillStyle = "#e7c93c"; x.fillRect(px, y + rh * 0.55, sw, 1.5); }
            else { x.fillStyle = "#05070d"; x.fillRect(px, y, sw + 1, rh + 1); }
          } else { x.fillStyle = seat; x.fillRect(px + sw * 0.12, y + rh * 0.18, sw * 0.76, rh * 0.5); }
        }
      }
      const g = x.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "rgba(4,8,22,0.75)"); g.addColorStop(0.45, "rgba(4,8,22,0.1)"); g.addColorStop(1, "rgba(4,8,22,0)");
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    };
    const shirtMix = pale ? [kit.shirt, kit.shirt, kit.shirt, "#e9edf7", dark, dark, dark, "#2a2f3d", "#59627a", "#8e97a8", "#8a3a3c"] : [kit.shirt, kit.shirt, kit.shirt, kit.shirt, kit.shirt, second, "#22252e", "#d9dbe2", "#59627a", "#3b4256"];
    const paint = (cv, cards, bcv) => {
    if (this.crowd) { seatsOnly(cv, cards ? this.tier : this.sideTier); if (bcv) bcv.getContext("2d").clearRect(0, 0, bcv.width, bcv.height); return; }
    const x = cv.getContext("2d"), W = cv.width, H = cv.height;
    const rnd = (() => { let a = 12345; return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296); })();
    x.fillStyle = "#1a2036"; x.fillRect(0, 0, W, H);
    const shirts = pale ? [kit.shirt, kit.shirt, kit.shirt, "#e9edf7", dark, dark, "#2a2f3d", "#7c8496", "#c9363a"] : [kit.shirt, kit.shirt, kit.shirt, kit.shirt, second, "#22252e", "#e8e8ee", "#6d7484"];
    const skins = ["#f0c8a4", "#e2ad86", "#c98d63", "#9a6642", "#6e4630", "#f4d6ba"];
    const hairs = ["#1c1512", "#3a2616", "#6b4a2a", "#c9a45c", "#8d8d8d", "#111111"];
    const ROW = 13, SEAT = 8, rows = Math.floor(H / ROW), seats = Math.floor(W / SEAT);
    // the name, spelled out in held-up cards
    const mask = document.createElement("canvas"); mask.width = seats; mask.height = rows;
    const mx = mask.getContext("2d");
    mx.fillStyle = "#fff"; mx.textAlign = "center"; mx.textBaseline = "middle";
    let fs = 22; mx.font = `900 ${fs}px system-ui, sans-serif`;
    mx.save(); mx.translate(seats / 2, rows * 0.36); mx.scale(Math.min(2.3, (seats * 0.26) / Math.max(1, mx.measureText(nm).width)), 1); mx.fillText(nm, 0, 0); mx.restore();
    const md = mx.getImageData(0, 0, seats, rows).data;
    const cardBox = { x0: seats * 0.35, x1: seats * 0.65, y0: rows * 0.36 - 14, y1: rows * 0.36 + 14 };
    const cardOn = dark, cardOff = pale ? "#f2f4fa" : (WR.isLight(second) ? second : "#ffffff");
    const b = bcv ? bcv.getContext("2d") : null, BS = bcv ? bcv.width / W : 1;
    if (b) b.clearRect(0, 0, bcv.width, bcv.height);
    const stair = (sx) => sx % 34 === 0 || sx % 34 === 1;
    const exitAt = (sx, r) => (r === 26 || r === 27 || r === 52 || r === 53) && sx % 68 > 30 && sx % 68 < 37;
    for (let r = 0; r < rows; r++) {
      const y = r * ROW;
      // the step each row stands on, darker towards the back of the tread
      x.fillStyle = r % 2 ? "#232a44" : "#1e2440"; x.fillRect(0, y, W, ROW);
      x.fillStyle = "rgba(0,0,0,0.35)"; x.fillRect(0, y, W, 2);
      for (let sx = 0; sx < seats; sx++) {
        const px = sx * SEAT;
        if (stair(sx)) { x.fillStyle = r % 2 ? "#8d93a6" : "#767c90"; x.fillRect(px, y, SEAT, ROW); if (sx % 34 === 0) { x.fillStyle = "#e7c93c"; x.fillRect(px, y, 1.5, ROW); } continue; }
        if (exitAt(sx, r)) { x.fillStyle = "#07090f"; x.fillRect(px, y, SEAT, ROW); continue; }
        const inBox = cards && sx > cardBox.x0 && sx < cardBox.x1 && r > cardBox.y0 && r < cardBox.y1;
        if (inBox && rnd() > 0.04) {
          const on = md[(r * seats + sx) * 4 + 3] > 110;
          x.fillStyle = on ? cardOn : cardOff; x.fillRect(px + 0.5, y + 1.5, SEAT - 1, ROW - 2.5);
          x.fillStyle = "rgba(0,0,0,0.18)"; x.fillRect(px + 0.5, y + ROW - 3, SEAT - 1, 2);
          continue;
        }
        if (rnd() < 0.035) continue; // an empty seat here and there
        const jx = (rnd() - 0.5) * 2, jy = (rnd() - 0.5) * 2, tall = rnd() * 2;
        const shirt = shirts[Math.floor(rnd() * shirts.length)];
        x.fillStyle = shirt; x.fillRect(px + 1 + jx, y + 6 + jy - tall, 6, 8 + tall);
        x.fillStyle = skins[Math.floor(rnd() * skins.length)];
        x.beginPath(); x.arc(px + 4 + jx, y + 4 + jy - tall, 2.3, 0, 7); x.fill();
        if (rnd() < 0.7) { x.fillStyle = hairs[Math.floor(rnd() * hairs.length)]; x.fillRect(px + 1.8 + jx, y + 1.3 + jy - tall, 4.4, 1.7); }
        const act = rnd();
        if (act < 0.16) { // scarf stretched between two raised hands
          x.fillStyle = kit.shirt === "#ffffff" ? dark : kit.shirt; x.fillRect(px - 2 + jx, y - 1 + jy, 12, 2.6);
          x.fillStyle = pale ? "#ffffff" : second; for (let k = 0; k < 3; k++) x.fillRect(px - 1 + jx + k * 4, y - 1 + jy, 1.6, 2.6);
        } else if (act < 0.34) { // arms in the air
          x.strokeStyle = shirt; x.lineWidth = 1.5; x.beginPath(); x.moveTo(px + 1.5 + jx, y + 7 + jy); x.lineTo(px - 0.5 + jx, y + 0.5 + jy); x.moveTo(px + 6.5 + jx, y + 7 + jy); x.lineTo(px + 8.5 + jx, y + 0.5 + jy); x.stroke();
        }
        // the bouncing layer: more scarves and arms that come and go
        const act2 = rnd();
        if (b && act2 < 0.22) {
          b.fillStyle = act2 < 0.11 ? (pale ? dark : kit.shirt) : (pale ? "#ffffff" : second);
          b.fillRect((px - 2) * BS, (y - 2) * BS, 12 * BS, 3 * BS);
        } else if (b && act2 < 0.36) {
          b.fillStyle = shirt; b.fillRect((px + 0.5) * BS, (y - 2) * BS, 1.6 * BS, 7 * BS); b.fillRect((px + 6) * BS, (y - 2) * BS, 1.6 * BS, 7 * BS);
        }
      }
    }
    // long banners hung along the stand: over the front wall and across the middle walkway
    const banner = (cx, cy, w, h, text, bg, fg) => {
      x.fillStyle = bg; x.fillRect(cx - w / 2, cy - h / 2, w, h);
      x.fillStyle = fg; x.fillRect(cx - w / 2, cy - h / 2, w, 3); x.fillRect(cx - w / 2, cy + h / 2 - 3, w, 3);
      x.font = `900 ${h * 0.62}px system-ui, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, cx, cy + 1);
    };
    const bg1 = dark, fg1 = "#ffffff";
    const words = [(look.name || "PLAYER").toUpperCase() + " " + look.number, "COME ON " + kit.name.toUpperCase().split(" ")[0], "WE LOVE THIS GAME", "ALLEZ ALLEZ ALLEZ", "THE WALL", "SINCE DAY ONE", "NORTH, SOUTH, EAST, WEST", "PRIDE OF THE CITY"];
    if (cards) for (let k = 0; k < 8; k++) banner(W * (k + 0.5) / 8, H - 20, W / 8 - 40, 30, words[k % words.length], k % 2 ? bg1 : (pale ? "#ffffff" : second), k % 2 ? fg1 : (pale ? dark : kit.shirt));
    if (cards) for (let k = 0; k < 5; k++) banner(W * (k + 0.5) / 5 + 70, rows * 0.69 * ROW, 420, 34, words[(k + 3) % words.length], k % 2 ? (pale ? "#ffffff" : second) : bg1, k % 2 ? (pale ? dark : kit.shirt) : fg1);
    // the roof shades the top rows, and the floodlights catch the front
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgba(4,8,22,0.72)"); g.addColorStop(0.22, "rgba(4,8,22,0.18)"); g.addColorStop(0.6, "rgba(4,8,22,0)"); g.addColorStop(1, "rgba(255,255,255,0.06)");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    };
    paint(this.crowdCv, true, this.bounceCv);
    if (this.sideCv) { paint(this.sideCv, false, null); this.sideTex.needsUpdate = true; }
    this.crowdTex.needsUpdate = true; this.bounceTex.needsUpdate = true;
    if (this.crowd) this.crowd.seat(this.tier, this.sideTier, { name: nm, shirts: shirtMix, cardOn: dark, cardOff: pale ? "#f2f4fa" : (WR.isLight(second) ? second : "#ffffff"), scarfA: pale ? dark : kit.shirt, scarfB: pale ? "#ffffff" : second });
    { // the banners along the front wall
      const w = this.wallCv.getContext("2d");
      w.fillStyle = "#0b1127"; w.fillRect(0, 0, 2048, 96);
      const words = [(look.name || "PLAYER").toUpperCase() + " " + look.number, "COME ON " + kit.name.toUpperCase().split(" ")[0], "WE LOVE THIS GAME", "THE WALL", "SINCE DAY ONE"];
      words.forEach((txt, k) => {
        const x0 = (k * 2048) / 5 + 10, ww = 2048 / 5 - 20, inv = k % 2;
        w.fillStyle = inv ? dark : (pale ? "#ffffff" : second); w.fillRect(x0, 8, ww, 80);
        w.fillStyle = inv ? "#ffffff" : (pale ? dark : kit.shirt); w.fillRect(x0, 13, ww, 4); w.fillRect(x0, 79, ww, 4);
        w.textAlign = "center"; w.textBaseline = "middle"; w.font = "900 46px system-ui, sans-serif"; w.fillText(txt, x0 + ww / 2, 50, ww - 24);
      });
      this.wallTex.needsUpdate = true;
    }
    // flags: four designs in the club colours
    const A = pale ? dark : kit.shirt, B = pale ? "#ffffff" : second;
    this.flagCvs.forEach((c, k) => {
      const f = c.getContext("2d");
      f.fillStyle = A; f.fillRect(0, 0, 128, 80);
      f.fillStyle = B;
      if (k === 0) { f.fillRect(0, 30, 128, 20); f.fillRect(54, 0, 20, 80); }
      else if (k === 1) for (let q = 0; q < 128; q += 32) f.fillRect(q, 0, 16, 80);
      else if (k === 2) { f.fillRect(0, 0, 64, 40); f.fillRect(64, 40, 64, 40); }
      else { f.font = "900 60px system-ui, sans-serif"; f.textAlign = "center"; f.textBaseline = "middle"; f.fillText(String(look.number), 64, 44); f.fillRect(0, 0, 128, 7); f.fillRect(0, 73, 128, 7); }
      this.flagTexs[k].needsUpdate = true;
    });
    // the surfer flag: a giant shirt back with his name and number
    const sf = this.surfCv.getContext("2d");
    sf.fillStyle = kit.shirt; sf.fillRect(0, 0, 512, 320);
    if (kit.pattern === "stripes") { sf.fillStyle = kit.shirt2; for (let q = 0; q < 512; q += 64) sf.fillRect(q, 0, 32, 320); }
    sf.strokeStyle = pale ? dark : second; sf.lineWidth = 16; sf.strokeRect(8, 8, 496, 304);
    sf.fillStyle = kit.num; sf.strokeStyle = WR.isLight(kit.num) ? "#111111" : "#ffffff"; sf.lineJoin = "round";
    sf.textAlign = "center"; sf.textBaseline = "middle";
    sf.font = "900 60px system-ui, sans-serif"; if (kit.pattern === "stripes") { sf.lineWidth = 8; sf.strokeText(nm, 256, 62); } sf.fillText(nm, 256, 62);
    sf.font = "900 210px system-ui, sans-serif"; if (kit.pattern === "stripes") { sf.lineWidth = 12; sf.strokeText(String(look.number), 256, 196); } sf.fillText(String(look.number), 256, 196);
    this.surfTex.needsUpdate = true;
    this.smokeCol = new THREE.Color(pale ? dark : kit.shirt);
  }

  // Flags wave, the surfer flag ripples, scarves bounce and the flares burn.
  animateStand(dt) {
    const t = (this.standT += dt);
    this.bounceMat.opacity = this.crowd ? 0 : 0.5 + 0.5 * Math.sin(t * 5.2);
    if (WR.sfx.hum) WR.sfx.hum(this.game.s ? (this.game.paused ? 0.06 : 0.2 + 0.3 * (this.crowd ? this.crowd.mood : 0.3)) : 0.1);
    if (this.crowd) this.crowd.update(dt, this.game.scroll * ZS, -103.6 + this.endZ);
    for (const L of this.lamps) L.lamp.scale.setScalar(1.9 * L.big * (1 + 0.05 * Math.sin(t * 3 + L.ph)));
    for (const f of this.flags) {
      f.g.rotation.z = Math.sin(t * f.rate + f.ph) * 0.42; // swung from side to side
      const p = f.geo.attributes.position, h = f.home;
      for (let i = 0; i < p.count; i++) { const hx = h[i * 3]; p.setZ(i, Math.sin(t * 7 + f.ph - hx * 1.3) * 0.16 * hx); }
      p.needsUpdate = true;
    }
    const sp = this.surf.geometry.attributes.position, sh = this.surfHome;
    for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.sin(t * 2.6 + sh[i * 3] * 0.42) * 0.55 + Math.cos(t * 3.4 + sh[i * 3 + 1] * 0.5) * 0.4);
    sp.needsUpdate = true;
    this.surf.position.x = -62 + Math.sin(t * 0.25) * 16; // carried slowly along over the heads
    for (const F of this.flares) {
      const fl = 0.75 + 0.25 * Math.sin(t * 23 + F.ph) * Math.sin(t * 7.3 + F.ph);
      F.glow.scale.setScalar(9 * fl);
      F.glow.material.opacity = 0.85 * fl;
      for (const P of F.puffs) {
        P.age += dt / 4.2;
        if (P.age > 1) { P.age -= 1; P.drift = (Math.random() - 0.5) * 6; }
        const a = P.age;
        P.sp.position.set(F.base.x + P.drift * a + Math.sin(t * 0.8 + F.ph) * 2 * a, F.base.y + 1 + a * 15, F.base.z + 0.5);
        P.sp.scale.setScalar(4 + a * 14);
        const m = P.sp.material;
        m.opacity = Math.sin(Math.min(1, a * 4) * Math.PI / 2) * (1 - a) * 0.8;
        if (F.kind) m.color.copy(this.smokeCol).lerp(this.white || (this.white = new THREE.Color(0xdddddd)), a * 0.5);
        else m.color.setRGB(1, 0.42 + a * 0.45, 0.38 + a * 0.5);
      }
    }
  }

  // Boards along both sides of the pitch give a sense of speed as they rush past. (The side stands are out for now.)
  buildSides() {
    const bcv = document.createElement("canvas");
    bcv.width = 512; bcv.height = 64;
    this.boardCv = bcv;
    this.boardTex = new THREE.CanvasTexture(bcv);
    this.boardTex.colorSpace = THREE.SRGBColorSpace;
    this.boardTex.wrapS = THREE.RepeatWrapping;
    this.boardTex.repeat.set(13, 1);
    this.boardTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    // stands down both sides: raked tiers of fans under a dark roof, sliding past as he runs
    const scv = document.createElement("canvas");
    scv.width = 2048; scv.height = 512;
    this.sideCv = scv;
    this.sideTex = new THREE.CanvasTexture(scv);
    this.sideTex.colorSpace = THREE.SRGBColorSpace;
    this.sideTex.wrapS = THREE.RepeatWrapping;
    this.sideTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.renderer.localClippingEnabled = true;
    const front = (this.sideClip = [new THREE.Plane(new THREE.Vector3(0, 0, 1), 104)]);

    const X0 = 40, Y0 = 2.2, LEN = 40, RAKE = (30 * Math.PI) / 180, ZA = 30, ZB = -104, PER = 130;
    for (const side of [-1, 1]) {
      const x1 = X0 + LEN * Math.cos(RAKE), y1 = Y0 + LEN * Math.sin(RAKE);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([side * X0, Y0, ZA, side * X0, Y0, ZB, side * x1, y1, ZA, side * x1, y1, ZB]), 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, (ZA - ZB) / PER, 0, 0, 1, (ZA - ZB) / PER, 1]), 2));
      geo.setIndex(side > 0 ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 2, 3, 1]);
      this.scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.sideTex, color: 0xb4b4b4, clippingPlanes: front, fog: false, toneMapped: false })));
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.5, Y0 + 0.3, ZA - ZB), new THREE.MeshBasicMaterial({ color: 0x0c1430, fog: false, clippingPlanes: front }));
      wall.position.set(side * X0, (Y0 + 0.3) / 2, (ZA + ZB) / 2);
      this.scene.add(wall);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(44, 1.4, ZA - ZB + 60), new THREE.MeshBasicMaterial({ color: 0x070c18, fog: false, clippingPlanes: front }));
      roof.position.set(side * (X0 + 26), y1 + 6, (ZA + ZB) / 2 - 20);
      roof.rotation.z = side * 0.07;
      this.scene.add(roof);
      const backWall = new THREE.Mesh(new THREE.PlaneGeometry(ZA - ZB + 60, 12), new THREE.MeshBasicMaterial({ color: 0x0a1122, fog: false, clippingPlanes: front }));
      backWall.rotation.y = -side * Math.PI / 2; backWall.position.set(side * (x1 + 0.5), y1 + 3, (ZA + ZB) / 2 - 20);
      this.scene.add(backWall);
    }
    this.sidePer = PER;
    this.sideTier = { X0, Y0, LEN, RAKE, PER, NEAR: ZA, ROWS: 32, SEATS: 150, gap: (sx, r) => sx % 25 === 0 || (r === 15 && sx % 50 > 22 && sx % 50 < 28) };
    for (const side of [-1, 1]) {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(130, 1.1), new THREE.MeshBasicMaterial({ map: this.boardTex, toneMapped: false, clippingPlanes: this.boardClip }));
      board.rotation.y = -side * Math.PI / 2;
      board.position.set(side * 9.5, 0.55, -45);
      this.scene.add(board); this.laneBits.push(board);
    }
    this.paintSides();
  }

  paintSides() {
    const kit = WR.look().kit, pale = WR.isLight(kit.shirt);
    const b = this.boardCv.getContext("2d");
    b.fillStyle = pale ? (kit.num === kit.shirt ? "#132257" : kit.num) : kit.shirt; b.fillRect(0, 0, 512, 64);
    b.fillStyle = "#ffffff"; b.font = "900 34px system-ui, sans-serif"; b.textBaseline = "middle"; b.textAlign = "center";
    b.fillText("WING RUN  ★  COME ON!", 256, 34);
    this.boardTex.needsUpdate = true;
  }

  // Each answer is a paper banner stretched across its lane at body height.
  // The right one tears into pieces as he runs through it; a wrong one swings up out of the way.
  buildGates() {
    this.gates = [];
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3a4152, roughness: 0.32, metalness: 0.85 });
    const glowMat = (this.gateGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.1, 1.1), toneMapped: false }));
    const postGeo = new THREE.BoxGeometry(0.1, 2.3, 0.1), lightGeo = new THREE.BoxGeometry(0.03, 2.1, 0.012), footGeo = new THREE.BoxGeometry(0.3, 0.05, 0.5);
    const side = new THREE.MeshStandardMaterial({ color: 0x0f1b47, roughness: 0.7 });
    const BW = 2.06, BH = 1.5, TOP = 2.05, COLS = 5, ROWS = 4;
    for (let g = 0; g < 3; g++) {
      const group = new THREE.Group();
      group.visible = false;
      const boards = [];
      for (const px of [-1.5, -0.5, 0.5, 1.5]) { // a metal frame with a strip of light down each post
        const p = new THREE.Mesh(postGeo, postMat); p.position.set(px * LANE, 1.15, 0); p.castShadow = true;
        const l = new THREE.Mesh(lightGeo, glowMat); l.position.set(px * LANE, 1.15, 0.056);
        const f = new THREE.Mesh(footGeo, postMat); f.position.set(px * LANE, 0.025, 0);
        group.add(p, l, f);
      }
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Group();
        b.position.x = (i - 1) * LANE;
        const cv = document.createElement("canvas");
        cv.width = 512; cv.height = 372;
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        const face = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
        const hinge = new THREE.Group();
        hinge.position.y = TOP - BH;
        const banner = new THREE.Mesh(new THREE.BoxGeometry(BW, BH, 0.03), [side, side, side, side, face, side]);
        banner.position.y = BH / 2; banner.castShadow = true;
        hinge.add(banner);
        b.add(hinge);
        // the same banner cut into pieces, ready to fly apart
        const torn = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide });
        const bits = new THREE.Group();
        bits.visible = false;
        const pieces = [];
        for (let cx = 0; cx < COLS; cx++) for (let cy = 0; cy < ROWS; cy++) {
          const geo = new THREE.PlaneGeometry(BW / COLS, BH / ROWS);
          const uv = geo.attributes.uv;
          for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k)) / COLS, (cy + uv.getY(k)) / ROWS);
          const m = new THREE.Mesh(geo, torn);
          const home = new THREE.Vector3(-BW / 2 + (cx + 0.5) * (BW / COLS), TOP - BH + (cy + 0.5) * (BH / ROWS), 0.02);
          bits.add(m);
          pieces.push({ m, home, vel: new THREE.Vector3(), spin: new THREE.Vector3() });
        }
        b.add(bits);
        group.add(b);
        boards.push({ banner, hinge, bits, pieces, cv, tex, key: "", broke: false, swing: 0, age: 0, base: TOP - BH });
      }
      this.scene.add(group);
      this.gates.push({ group, boards, owner: null });
    }
  }

  resetBoard(b) {
    b.broke = false; b.swing = 0; b.age = 0;
    b.banner.visible = true; b.bits.visible = false; b.hinge.rotation.x = 0;
  }

  // He has hit the right answer at this speed (metres a second): send the pieces flying.
  breakBoard(b, push) {
    b.broke = true;
    b.banner.visible = false; b.bits.visible = true;
    for (const p of b.pieces) {
      p.m.position.copy(p.home); p.m.rotation.set(0, 0, 0); p.m.scale.setScalar(1);
      const out = p.home.x * 2.6 + (Math.random() - 0.5) * 2.2;
      // pieces are carried forwards with him, thrown outwards and up, then fall
      p.vel.set(out, 1.2 + Math.random() * 3.2 + (p.home.y - 1.2) * 1.5, -push * (0.9 + Math.random() * 0.45));
      p.spin.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 12);
    }
  }

  paintBoard(board, text, state) {
    const key = text + "|" + state;
    if (board.key === key) return;
    board.key = key;
    const x = board.cv.getContext("2d");
    const [hi, lo] = state === "ok" ? ["#22c55e", "#0f7a37"] : state === "bad" ? ["#ef4444", "#a11616"] : state === "sel" ? ["#2a4bb0", "#142a72"] : ["#1d2f72", "#0c1740"];
    const edge = state === "ok" ? "#d9ffe6" : state === "bad" ? "#ffd9d9" : state === "sel" ? "#ffd23f" : "#dfe6ff";
    const cw = board.cv.width, ch = board.cv.height;
    const g = x.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, hi); g.addColorStop(1, lo);
    x.fillStyle = g; x.fillRect(0, 0, cw, ch);
    x.save(); x.globalAlpha = 0.07; x.fillStyle = "#ffffff"; // printed diagonal bands
    for (let k = -4; k < 12; k++) { x.beginPath(); x.moveTo(k * 80, ch); x.lineTo(k * 80 + 40, ch); x.lineTo(k * 80 + 40 + ch * 0.6, 0); x.lineTo(k * 80 + ch * 0.6, 0); x.fill(); }
    x.restore();
    x.strokeStyle = edge; x.lineWidth = state === "sel" ? 18 : 11; x.strokeRect(14, 14, cw - 28, ch - 28);
    x.fillStyle = "rgba(0,0,0,0.45)";
    for (const ex of [30, cw - 30]) for (const ey of [30, ch - 30]) { x.beginPath(); x.arc(ex, ey, 7, 0, 7); x.fill(); } // eyelets
    x.fillStyle = "rgba(0,0,0,0.35)"; WR.fillAnswer(x, text, cw / 2 + 5, ch / 2 + 18, 232, 420, ch - 50);
    x.fillStyle = "#ffffff"; WR.fillAnswer(x, text, cw / 2, ch / 2 + 10, 232, 420, ch - 50);
    board.tex.needsUpdate = true;
  }

  buildBall() {
    const cv = document.createElement("canvas");
    cv.width = 256; cv.height = 128;
    const x = cv.getContext("2d");
    x.fillStyle = "#f6f6f8"; x.fillRect(0, 0, 256, 128);
    x.fillStyle = "#17171c";
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) {
      x.beginPath(); x.ellipse(((i + (row % 2) * 0.5) * 256) / 6, 16 + row * 32, 11 / Math.max(0.5, Math.sin(((16 + row * 32) / 128) * Math.PI)), 9, 0, 0, 7); x.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 28, 18), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
    this.ball.castShadow = true;
    this.scene.add(this.ball);
  }

  loadRunner() {
    this.runner = new THREE.Group();
    this.scene.add(this.runner);
    const img = (u) => new Promise((ok, fail) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => fail(new Error("Could not load " + u)); im.src = u; });
    const loader = new THREE.TextureLoader();
    const normal = (u) => { const t = loader.load(u); return t; };
    // The model is a standard glTF file stored as JSON. Its mesh data is unpacked here and handed to the loader.
    // Two footballers come with the game, a boy and a girl. They share one skeleton, so every move fits both.
    const girl = (this.kind = WR.kindNow()) === "girl", pre = girl ? "models/girl_" : "models/";
    const model = fetch(girl ? "models/girl.json" : "models/player.json").then((r) => r.json()).then((json) => {
      this.reach = json.hip || 1; delete json.hip; // her hips are lower, so recorded hip travel is scaled to her
      const b64 = json.buffers[0].uri.split(",")[1];
      const raw = atob(b64), bin = new Uint8Array((raw.length + 3) & ~3);
      for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
      delete json.buffers[0].uri;
      let text = JSON.stringify(json);
      while (text.length % 4) text += " ";
      const head = new TextEncoder().encode(text);
      const glb = new ArrayBuffer(12 + 8 + head.length + 8 + bin.length), dv = new DataView(glb), u8 = new Uint8Array(glb);
      dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.byteLength, true);
      dv.setUint32(12, head.length, true); dv.setUint32(16, 0x4e4f534a, true); u8.set(head, 20);
      dv.setUint32(20 + head.length, bin.length, true); dv.setUint32(24 + head.length, 0x004e4942, true); u8.set(bin, 28 + head.length);
      return new Promise((ok, fail) => new GLTFLoader().parse(glb, "", ok, fail));
    });
    Promise.all([model, img(pre + "body.jpg"), img(pre + "scalp.jpg"), img(pre + "hair.png")]).then(([gltf, body, scalp, hair]) => {
      this.art = { body, scalp, hair };
      // the kit and the hair are painted onto these two canvases, which wrap around the body and the head
      this.bodyTex = this.canvasTex(1024); this.headTex = this.canvasTex(1024);
      const bodyMat = new THREE.MeshStandardMaterial({ map: this.bodyTex, normalMap: normal(pre + "body_n.jpg"), roughness: 0.66, metalness: 0 });
      const headMat = new THREE.MeshStandardMaterial({ map: this.headTex, normalMap: normal(pre + "head_n.jpg"), roughness: 0.72, metalness: 0 });
      this.bodyMat = bodyMat; this.headMat = headMat; bodyMat.name = "body"; headMat.name = "head";
      const figure = gltf.scene;
      // how the model stands before any move is played, so other players can be copied from it
      this.rest = new Map();
      figure.traverse((o) => { if (o.isBone || /^Bip01/.test(o.name)) this.rest.set(o.name, { p: o.position.clone(), q: o.quaternion.clone() }); });
      figure.traverse((o) => {
        if (!o.isMesh) return;
        o.material = o.material.name === "head" ? headMat : bodyMat;
        o.castShadow = true;
        o.frustumCulled = false;
      });
      const box = new THREE.Box3().setFromObject(figure);
      figure.scale.multiplyScalar(1.74 / (box.max.y - box.min.y));
      figure.rotation.y = Math.PI; // run away from the camera
      this.runner.add(figure);
      this.mixer = new THREE.AnimationMixer(figure);
      const run = gltf.animations.find((a) => a.name === "run");
      const bones = []; figure.traverse((o) => { if (o.isBone) bones.push(o); });
      const pelvis = bones.find((b) => /Pelvis/.test(b.name));
      // stand him on the pitch, centred in his lane, whatever the stride is doing
      const stand = (clip) => {
        this.mixer.stopAllAction();
        const a = this.mixer.clipAction(clip); a.play();
        figure.position.set(0, 0, 0);
        const v = new THREE.Vector3(); let low = Infinity, cx = 0, cz = 0; const N = 12;
        for (let i = 0; i < N; i++) {
          this.mixer.setTime((clip.duration * i) / N); this.runner.updateMatrixWorld(true);
          for (const b of bones) { b.getWorldPosition(v); low = Math.min(low, v.y); }
          pelvis.getWorldPosition(v); cx += v.x / N; cz += v.z / N;
        }
        this.runner.updateMatrixWorld(true);
        figure.position.set(-cx + this.runner.position.x, 0.035 - low, -cz);
        this.mixer.setTime(0);
        return a;
      };
      stand(run);
      this.figure = this.source = figure; this.pelvis = pelvis;
      this.boneNamed = (re) => bones.find((b) => re.test(b.name));
      this.refreshLook();
      // The motion-captured moves (Mixamo) are stored as packed numbers, one rotation per joint per frame.
      Promise.all(["models/moves.json", "models/waits.json"].map((u) => fetch(u).then((r) => r.json()))).then((files) => {
        const clips = (this.clips = Object.assign({}, ...files.map((f) => readClips(f, this.reach))));
        const names = { run: "Dribble", sprint: "Sprint", jump: "Running_Jump", tackle: "Soccer_Tackle", trip: "Soccer_Trip", kick: "Soccer_Penalty_Kick", pass: "Soccer_Pass", win: "Victory", dance: "Wave_Hip_Hop_Dance", idle: "Idle" };
        if (Object.values(names).some((n) => !clips[n])) return;
        const acts = {};
        acts.run = stand(clips.Dribble);
        for (const [k, n] of Object.entries(names)) acts[k] = this.mixer.clipAction(clips[n]);
        // find when each boot swings through to meet the ball, so the ball can be played at that moment
        const toe = bones.find((b) => /R_Toe0$/.test(b.name)), tv = new THREE.Vector3(), pv = new THREE.Vector3();
        this.touch = {};
        for (const k of ["run", "sprint"]) {
          this.mixer.stopAllAction(); acts[k].reset().play();
          const T = acts[k].getClip().duration, N = 72, zs = [], xs = [];
          for (let i = 0; i < N; i++) {
            this.mixer.setTime((T * i) / N); this.runner.updateMatrixWorld(true);
            toe.getWorldPosition(tv); pelvis.getWorldPosition(pv);
            zs.push(tv.z - pv.z); xs.push(tv.x - pv.x);
          }
          const hits = [];
          const lo = Math.min(...zs);
          for (let i = 0; i < N; i++) {
            const a = zs[i];
            if (a > lo * 0.55) continue;
            let peak = true;
            for (let d = 1; d <= 6; d++) if (zs[(i + d) % N] < a || zs[(i - d + N) % N] <= a) peak = false;
            if (peak) hits.push({ t: (T * i) / N, z: a, x: xs[i] });
          }
          this.touch[k] = hits;
        }
        this.mixer.stopAllAction(); acts.run.reset().play(); this.mixer.update(0);
        this.acts = acts; this.cur = "run"; this.one = null;
        document.body.classList.add("live3d"); // menus may now show him on the pitch behind them
        // the celebrations are a bigger file, fetched once the game itself is ready
        fetch("models/party.json").then((r) => r.json()).then((f) => {
          const more = readClips(f, this.reach); Object.assign(this.clips, more);
          for (const k in MOVES) if (MOVES[k].clip && more[MOVES[k].clip]) acts[k] = this.mixer.clipAction(more[MOVES[k].clip]);
        }).catch((e) => console.error("Celebrations failed to load", e));
        const goal = new GoalView(this);
        this.views = { goal, defend: new DefendView(this, goal), pass: new PassView(this, goal) };
      }).catch((e) => console.error("Moves failed to load", e));
    }).catch((e) => console.error("Runner model failed to load", e));
  }

  canvasTex(size) {
    const cv = document.createElement("canvas"); cv.width = cv.height = size;
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  // Dress the runner. With no argument it uses the saved player and also repaints the crowd.
  refreshLook(draft) {
    if (!draft) {
      if (this.standTex) { this.standTex.image = this.game.makeBackdrop(2048, 430); this.standTex.needsUpdate = true; }
      if (this.boardTex) this.paintSides();
      if (this.crowdTex) this.paintCrowd();
      this.draftKey = "";
    }
    if (!this.art) return;
    const look = draft || WR.look(), kit = look.kit;
    this.paintKit(look, kit);
    this.paintHair(look);
  }

  // The body picture is a flattened-out kit: shirt in the middle (back at the top, upside down), sleeves beside it,
  // shorts in the top corners, socks down the sides. Measurements are on a 1200 grid.
  // Another picture can be given for another player; gloves adds a goalkeeper's long sleeves and gloves.
  paintKit(look, kit, tex = this.bodyTex, gloves) {
    if (this.kind === "girl") return this.paintKitGirl(look, kit, tex, gloves);
    const cv = tex.image, x = cv.getContext("2d"), S = cv.width / 1200;
    const R = (x0, y0, x1, y1, c) => { x.fillStyle = c; x.fillRect(x0 * S, y0 * S, (x1 - x0) * S, (y1 - y0) * S); };
    const trimOn = (base) => (kit.trim.toLowerCase() === base.toLowerCase() ? (WR.isLight(base) ? "#b9c0d2" : "#ffffff") : kit.trim);
    const sleeve = kit.pattern === "sleeves" ? kit.shirt2 : kit.shirt;
    x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
    x.drawImage(this.art.body, 0, 0, cv.width, cv.height); // skin and boots
    if (gloves) {
      x.globalCompositeOperation = "multiply"; // keeps the folds and fingers of the picture underneath
      for (const [a, b] of [[0, 300], [900, 1200]]) { R(a, 700, b, 960, kit.shirt); R(a, 700, b, 960, kit.shirt); R(a, 960, b, 1200, "#f2f2f2"); }
      x.globalCompositeOperation = "source-over"; x.globalAlpha = 0.72;
      for (const [a, b] of [[0, 300], [900, 1200]]) { R(a, 700, b, 960, kit.shirt); R(a, 960, b, 1200, "#f4f6fa"); }
      x.globalAlpha = 1;
      for (const [a, b] of [[0, 300], [900, 1200]]) R(a, 948, b, 972, "#14161d");
    }
    R(385, 85, 780, 1050, kit.shirt);
    if (kit.pattern === "stripes") for (let sx = 385 + 28; sx < 780; sx += 56) R(sx, 85, Math.min(780, sx + 28), 1050, kit.shirt2);
    R(312, 350, 482, 710, sleeve); R(718, 350, 888, 710, sleeve);
    const cuff = trimOn(sleeve);
    R(312, 350, 336, 710, cuff); R(864, 350, 888, 710, cuff);
    // collar
    x.fillStyle = trimOn(kit.shirt); x.beginPath(); x.ellipse(600 * S, 575 * S, 76 * S, 60 * S, 0, 0, 7); x.fill();
    x.fillStyle = "#0a0a0a"; x.beginPath(); x.ellipse(600 * S, 575 * S, 52 * S, 34 * S, 0, 0, 7); x.fill();
    // shorts and socks
    R(0, 0, 340, 248, kit.shorts); R(860, 0, 1200, 248, kit.shorts);
    const hem = trimOn(kit.shorts); R(0, 238, 340, 248, hem); R(860, 238, 1200, 248, hem);
    R(0, 372, 311, 650, kit.socks); R(889, 372, 1200, 650, kit.socks);
    const band = trimOn(kit.socks); R(0, 392, 311, 414, band); R(889, 392, 1200, 414, band);
    // kit detailing: side panels, shoulder flashes, a stripe down the shorts and hoops on the socks
    const accent = trimOn(kit.shirt);
    x.globalAlpha = 0.9;
    R(385, 600, 399, 1050, accent); R(766, 600, 780, 1050, accent); R(385, 85, 399, 560, accent); R(766, 85, 780, 560, accent);
    x.globalAlpha = 1;
    R(0, 0, 14, 238, hem); R(326, 0, 340, 238, hem); R(860, 0, 874, 238, hem); R(1186, 0, 1200, 238, hem);
    R(0, 430, 311, 438, band); R(889, 430, 1200, 438, band); R(0, 446, 311, 452, band); R(889, 446, 1200, 452, band);
    // woven fabric: a fine mesh over the shirt and shorts
    x.fillStyle = "rgba(0,0,0,0.07)";
    for (let fy = 85; fy < 1050; fy += 5) for (let fx = 312 + ((fy / 5) % 2) * 2.5; fx < 888; fx += 5) x.fillRect(fx * S, fy * S, 1.3 * S, 1.3 * S);
    for (let fy = 0; fy < 238; fy += 5) for (let fx = ((fy / 5) % 2) * 2.5; fx < 340; fx += 5) { x.fillRect(fx * S, fy * S, 1.3 * S, 1.3 * S); x.fillRect((860 + fx) * S, fy * S, 1.3 * S, 1.3 * S); }
    // soft shading so the cloth is not perfectly flat
    const g = x.createLinearGradient(385 * S, 0, 780 * S, 0);
    g.addColorStop(0, "rgba(0,0,0,0.16)"); g.addColorStop(0.2, "rgba(0,0,0,0)"); g.addColorStop(0.8, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.16)");
    x.fillStyle = g; x.fillRect(385 * S, 85 * S, 395 * S, 965 * S);
    // name and number on the back, which is upside down in this picture
    x.save();
    x.translate(600 * S, 330 * S); x.rotate(Math.PI);
    x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    x.fillStyle = kit.num; x.strokeStyle = WR.isLight(kit.num) ? "#111111" : "#ffffff";
    const outline = kit.pattern === "stripes";
    const nm = (look.name || "").toUpperCase().slice(0, 10);
    let fs = 46 * S;
    x.font = `800 ${fs}px system-ui, sans-serif`;
    const tw = x.measureText(nm).width, maxW = 250 * S;
    if (tw > maxW) x.font = `800 ${(fs * maxW) / tw}px system-ui, sans-serif`;
    if (outline) { x.lineWidth = 9 * S; x.strokeText(nm, 0, -128 * S); }
    x.fillText(nm, 0, -128 * S);
    x.font = `900 ${210 * S}px system-ui, sans-serif`;
    if (outline) { x.lineWidth = 14 * S; x.strokeText(String(look.number), 0, 18 * S); }
    x.fillText(String(look.number), 0, 18 * S);
    x.restore();
    // small number on the front of the shorts
    x.fillStyle = WR.isLight(kit.shorts) ? "#111111" : "#ffffff"; x.font = `800 ${44 * S}px system-ui, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(String(look.number), 205 * S, 196 * S);
    tex.needsUpdate = true;
  }

  // The girl's body picture is laid out differently: shirt down the middle (back at the top, upside down), one arm
  // each side of it with the wrist at the outer edge, boots in the top corners and a leg in each bottom corner,
  // waist at the top. Measurements are on a 1024 grid.
  paintKitGirl(look, kit, tex, gloves) {
    const cv = tex.image, x = cv.getContext("2d"), S = cv.width / 1024;
    const R = (x0, y0, x1, y1, c) => { x.fillStyle = c; x.fillRect(x0 * S, y0 * S, (x1 - x0) * S, (y1 - y0) * S); };
    const both = (x0, y0, x1, y1, c) => { R(x0, y0, x1, y1, c); R(1024 - x1, y0, 1024 - x0, y1, c); };
    const trimOn = (base) => (kit.trim.toLowerCase() === base.toLowerCase() ? (WR.isLight(base) ? "#b9c0d2" : "#ffffff") : kit.trim);
    x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
    x.drawImage(this.art.body, 0, 0, cv.width, cv.height); // skin and boots
    if (gloves) { // a goalkeeper: long sleeves and gloves, keeping the shading of the picture underneath
      x.globalCompositeOperation = "multiply"; both(0, 262, 335, 512, kit.shirt);
      x.globalCompositeOperation = "source-over"; x.globalAlpha = 0.78; both(0, 262, 335, 512, kit.shirt); both(0, 0, 215, 275, "#f4f6fa");
      x.globalAlpha = 1; both(0, 262, 14, 512, "#14161d");
    }
    // shirt, front and back in one strip, with its sleeves' hems either side
    R(345, 40, 680, 900, kit.shirt);
    if (kit.pattern === "stripes") for (let sx = 345 + 24; sx < 680; sx += 48) R(sx, 40, Math.min(680, sx + 24), 900, kit.shirt2);
    // short sleeves: the top of each arm, which runs a little way into the shirt strip
    const sleeve = kit.pattern === "sleeves" ? kit.shirt2 : kit.shirt, cuff = trimOn(sleeve);
    both(238, 262, 345, 525, sleeve); R(345, 288, 397, 508, sleeve); R(627, 288, 680, 508, sleeve);
    both(230, 262, 240, 525, cuff);
    R(345, 40, 680, 62, trimOn(kit.shirt)); R(345, 765, 680, 900, kit.shirt); R(345, 757, 680, 767, trimOn(kit.shirt));
    // collar
    x.fillStyle = trimOn(kit.shirt); x.beginPath(); x.ellipse(512 * S, 420 * S, 62 * S, 48 * S, 0, 0, 7); x.fill();
    x.fillStyle = "#0a0a0a"; x.beginPath(); x.ellipse(512 * S, 420 * S, 42 * S, 30 * S, 0, 0, 7); x.fill();
    // shorts to above the knee, socks from below it
    both(0, 530, 340, 745, kit.shorts);
    const hem = trimOn(kit.shorts); both(0, 735, 340, 745, hem); both(0, 530, 12, 735, hem);
    both(0, 858, 340, 1024, kit.socks);
    const band = trimOn(kit.socks); both(0, 868, 340, 886, band); both(0, 898, 340, 905, band);
    // woven fabric and soft shading, as on the other kit
    x.fillStyle = "rgba(0,0,0,0.07)";
    for (let fy = 40; fy < 900; fy += 4.5) for (let fx = 345 + ((fy / 4.5) % 2) * 2.2; fx < 680; fx += 4.5) x.fillRect(fx * S, fy * S, 1.2 * S, 1.2 * S);
    for (let fy = 530; fy < 735; fy += 4.5) for (let fx = ((fy / 4.5) % 2) * 2.2; fx < 340; fx += 4.5) { x.fillRect(fx * S, fy * S, 1.2 * S, 1.2 * S); x.fillRect((684 + fx) * S, fy * S, 1.2 * S, 1.2 * S); }
    const g = x.createLinearGradient(345 * S, 0, 680 * S, 0);
    g.addColorStop(0, "rgba(0,0,0,0.16)"); g.addColorStop(0.2, "rgba(0,0,0,0)"); g.addColorStop(0.8, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.16)");
    x.fillStyle = g; x.fillRect(345 * S, 40 * S, 335 * S, 860 * S);
    // name and number on the back, which is upside down in this picture
    x.save();
    x.translate(512 * S, 200 * S); x.rotate(Math.PI);
    x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    x.fillStyle = kit.num; x.strokeStyle = WR.isLight(kit.num) ? "#111111" : "#ffffff";
    const outline = kit.pattern === "stripes";
    const nm = (look.name || "").toUpperCase().slice(0, 10);
    const fs = 40 * S;
    x.font = `800 ${fs}px system-ui, sans-serif`;
    const tw = x.measureText(nm).width, maxW = 215 * S;
    if (tw > maxW) x.font = `800 ${(fs * maxW) / tw}px system-ui, sans-serif`;
    if (outline) { x.lineWidth = 8 * S; x.strokeText(nm, 0, -112 * S); }
    x.fillText(nm, 0, -112 * S);
    x.font = `900 ${160 * S}px system-ui, sans-serif`;
    if (outline) { x.lineWidth = 12 * S; x.strokeText(String(look.number), 0, 16 * S); }
    x.fillText(String(look.number), 0, 16 * S);
    x.restore();
    tex.needsUpdate = true;
  }

  // Hair is painted on the head: the chosen colour, in one of a few cuts.
  paintHair(look, tex = this.headTex, skin) {
    const cv = tex.image, x = cv.getContext("2d"), W = cv.width;
    x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
    x.drawImage(this.art.scalp, 0, 0, W, W);
    if (skin) { x.globalCompositeOperation = "multiply"; x.fillStyle = skin; x.fillRect(0, 0, W, W); x.globalCompositeOperation = "source-over"; } // another complexion
    const style = look.cut || "short";
    if (style === "bald") { tex.needsUpdate = true; return; }
    const lay = (this.hairCv = this.hairCv || document.createElement("canvas")); lay.width = lay.height = W;
    const h = lay.getContext("2d");
    h.drawImage(this.art.hair, 0, 0, W, W);
    h.globalCompositeOperation = "multiply"; h.fillStyle = look.hair; h.fillRect(0, 0, W, W);
    h.globalCompositeOperation = "destination-in"; h.drawImage(this.art.hair, 0, 0, W, W); // keep the hair shape
    if (style === "fade") {
      // full on top, shaved short towards the ears and neck (lower down the picture)
      const g = h.createLinearGradient(0, 0.13 * W, 0, 0.3 * W);
      g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0.22)");
      h.fillStyle = g; h.fillRect(0, 0, W, W);
    }
    h.globalCompositeOperation = "source-over";
    x.globalAlpha = style === "buzz" ? 0.5 : 1;
    x.drawImage(lay, 0, 0);
    x.globalAlpha = 1;
    tex.needsUpdate = true;
  }

  setSharp(n) { this.sharp = n; this.resize(); }
  resize() {
    if (!this.renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.sharp || 2);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); }
    const aspect = w / h;
    this.camera.aspect = aspect;
    // tall phone screens need a wider upright view to keep all three lanes in shot
    this.baseFov = aspect >= 1 ? 50 : Math.min(78, (2 * Math.atan(Math.tan(0.4) / aspect) * 180) / Math.PI);
    this.camera.fov = this.fovNow = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  // The player setup screen: a close-up of him running in the kit being chosen, drawn onto a small 2D canvas.
  // The game behind is frozen as a still picture meanwhile, so all the drawing time goes into a smooth run.
  preview(ctx, w, h, look) {
    if (!this.art || !this.acts) return false;
    const key = [look.name, look.number, look.hair, look.kit.id].join("|");
    if (key !== this.draftKey) { this.refreshLook(look); this.draftKey = key; }
    const gl = this.renderer.domElement, game = this.game, size = gl.width + "x" + gl.height;
    if (this.still !== size) { // take the still, and again if the window changes shape
      this.still = size;
      this.runner.visible = this.ball.visible = false;
      this.render();
      game.ctx.setTransform(1, 0, 0, 1, 0, 0);
      game.ctx.drawImage(gl, 0, 0, game.cv.width, game.cv.height);
      this.clock.getDelta();
    }
    const dt = Math.min(0.1, this.clock.getDelta()), PACE = 5.6; // metres a second, an easy full stride
    if (this.cur !== "sprint") this.switchTo("sprint");
    this.acts.sprint.timeScale = PACE / 5.07;
    this.runner.visible = true; this.ball.visible = false;
    this.runner.position.set(0, 0, 0); this.runner.rotation.set(0, 0, 0);
    for (const G of this.gates) G.group.visible = false;
    this.mixer.update(dt);
    this.runner.updateMatrixWorld(true);
    this.runner.worldToLocal(this.pelvis.getWorldPosition(this.v));
    this.figure.position.x -= this.v.x; this.figure.position.z -= this.v.z;
    game.scroll += (PACE / ZS) * dt;
    this.roll();
    this.animateStand(dt);
    // the camera drifts slowly from side to side behind him
    this.previewT = (this.previewT || 0) + dt;
    const cam = (this.cam2 = this.cam2 || new THREE.PerspectiveCamera(30, 1, 0.1, 400)), ang = 0.42 + 0.3 * Math.sin(this.previewT * 0.55);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    cam.position.set(Math.sin(ang) * 4, 1.45, Math.cos(ang) * 4);
    cam.lookAt(0, 0.9, 0);
    // only a corner of the big canvas is drawn, at exactly the size needed
    const r = this.renderer, pr = r.getPixelRatio(), k = Math.min(1, gl.width / w, gl.height / h), pw = Math.floor(w * k), ph = Math.floor(h * k);
    r.setViewport(0, 0, pw / pr, ph / pr); r.setScissor(0, 0, pw / pr, ph / pr); r.setScissorTest(true);
    r.render(this.scene, cam);
    ctx.drawImage(gl, 0, gl.height - ph, pw, ph, 0, 0, w, h);
    r.setScissorTest(false); r.setViewport(0, 0, gl.width / pr, gl.height / pr);
    return true;
  }
  endPreview() { this.still = null; this.ball.visible = true; }

  // Everything on the ground slides past at the pace he is running.
  roll() {
    const d = this.game.scroll * ZS;
    this.grass.offset.y = (d / STRIPE) % 1;
    this.boardTex.offset.x = (d / 10) % 1;
    if (this.sideTex) this.sideTex.offset.x = (d / this.sidePer) % 1;
    this.turf.uRoll.value = d % 200;
    if (this.grassBump) this.grassBump.offset.y = (d / 2) % 1;
  }

  // Ask for a one-off move: "tackle", "jump", "trip", or "kick" followed by a celebration. No name puts him back to running.
  act(name, then, onGoal) {
    if (!this.acts) return;
    this.one = name ? { name, then, t: 0, onGoal } : null;
    if (!name) { this.shot = null; this.turn = 0; this.endZ = 0; }
  }
  // Put him in front of the stand to celebrate: behind full time, promotion and the celebrations screen. No name ends it.
  stage(name, again) {
    if (!this.acts) return false;
    if (!name) { if (this.staged) { this.staged = false; this.act(null); } return true; }
    if (!this.acts[name]) name = "win"; // the celebrations file has not arrived yet
    const first = MOVES[name].party ? name : null; // anything else is him getting his breath back
    if (this.staged && !again && this.stageName === name) return true;
    this.staged = true; this.stageName = name; this.shot = null; this.stagePos.set(0, 0, 0);
    this.one = { name: first || "idle", then: MOVES[name].then, t: 0, calm: !first };
    return true;
  }
  // Where a recording has carried his hips by a given moment, in the runner's own space.
  rootAt(name, time) {
    const c = this.acts[name].getClip();
    if (!c.root) { const f = (n) => { const k = c.tracks.find((x) => x.name === n); return k ? k.createInterpolant() : null; }; c.root = { p: f("Bip01.position"), q: f("Bip01.quaternion") }; }
    if (!this.rootLin) { const top = this.pelvis.parent.parent; this.runner.updateMatrixWorld(true); this.rootLin = new THREE.Matrix3().setFromMatrix4(this.runner.matrixWorld.clone().invert().multiply(top.matrixWorld)); }
    const p = c.root.p.evaluate(time), v = this.v2.set(p[0], p[1], p[2]);
    if (c.root.q) { const q = c.root.q.evaluate(time); v.add(this.v3.copy(this.pelvis.position).applyQuaternion(this.q1.set(q[0], q[1], q[2], q[3]))); }
    return v.applyMatrix3(this.rootLin);
  }
  // Moves that travel (a moonwalk, a cartwheel) carry him across the grass as they were recorded.
  carry(o) {
    const v = this.rootAt(o.name, this.acts[o.name].time);
    if (!o.from) o.from = v.clone();
    o.off = (o.off || new THREE.Vector3()).copy(v).sub(o.from);
    this.figure.position.x += o.off.x; this.figure.position.z += o.off.z;
  }
  // On the full time and celebration screens the game shows through a window: slide the picture so he stands in it.
  frameWindow(cam) {
    const el = this.staged && document.querySelector(".scr.staged:not(.hidden) .window");
    if (!el) { if (cam.view && cam.view.enabled) cam.clearViewOffset(); return; }
    const r = el.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
    cam.setViewOffset(W, H, W / 2 - (r.left + r.width / 2), H / 2 - (r.top + r.height / 2), W, H);
  }
  // where he is in the stride: 0 and 1 are the moments the right boot meets the ball
  stride(name) {
    const hits = this.touch && this.touch[name];
    if (!hits || !hits.length) return null;
    const a = this.acts[name], T = a.getClip().duration, t = a.time % T;
    let i = hits.length - 1;
    for (let k = 0; k < hits.length; k++) if (hits[k].t <= t) i = k;
    if (t < hits[0].t) i = hits.length - 1;
    const p = hits[i], q = hits[(i + 1) % hits.length];
    let span = q.t - p.t; if (span <= 0) span += T;
    let u = t - p.t; if (u < 0) u += T;
    return { u: u / span, p, q, span };
  }
  switchTo(name) {
    const M = MOVES[name], a = this.acts[name], prev = this.acts[this.cur];
    const from = (name === "run" || name === "sprint") && this.stride(this.cur);
    a.reset();
    a.time = M.start || 0;
    if (from) { // keep the legs in step when he changes pace
      const h = this.touch[name], T = a.getClip().duration, p = h[0], q = h[1 % h.length];
      let span = q.t - p.t; if (span <= 0) span += T;
      a.time = (p.t + from.u * span) % T;
    }
    a.setLoop(M.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = true;
    a.setEffectiveTimeScale(M.rate);
    a.setEffectiveWeight(1);
    a.play();
    if (prev && prev !== a) a.crossFadeFrom(prev, M.fade, false);
    this.cur = name;
  }
  // the crowd answers what just happened
  react(what) { if (this.crowd) this.crowd.react(what); if (WR.sfx.crowd) WR.sfx.crowd(what); }
  // If this device cannot keep up, step the picture down a notch at a time until the game runs smoothly.
  pace(dt) {
    if (dt > 0.25 || document.hidden) return; // a pause, not a slow frame
    this.step = this.step || 0;
    this.frames = (this.frames || 0) + 1; this.spent = (this.spent || 0) + dt;
    if (this.frames < 90) return;
    const mean = this.spent / this.frames;
    this.frames = 0; this.spent = 0;
    if (this.settled || mean < 0.0235) return; // better than about 42 frames a second
    // some phones hold every page at 30 frames a second to save power: if two notches changed nothing, put the picture back
    if (this.step === 0) this.firstMean = mean;
    if (this.step === 2 && mean > this.firstMean * 0.94 && mean < 0.036) { this.settled = true; this.setSharp(2); return; }
    this.step++;
    if (this.step === 1) this.setSharp(1.5);
    else if (this.step === 2) this.setSharp(1.2);
    else if (this.step === 3) this.fxOn = false;
    else if (this.step === 4) { this.sun2.castShadow = false; this.setSharp(1); }
    else if (this.step === 5 && this.crowd) this.crowd.thin(0.65);
  }
  resultUp() { const r = document.getElementById("result"); return !!r && r.getClientRects().length > 0 && getComputedStyle(r).display !== "none"; }

  toScreen(x, y, z) {
    this.v.set(x, y, z).project(this.viewCam || this.camera);
    return { x: (this.v.x * 0.5 + 0.5) * window.innerWidth, y: (-this.v.y * 0.5 + 0.5) * window.innerHeight };
  }
  laneScreen(lane, height) { return this.toScreen((lane - 1) * LANE, height, 0); }

  // The ball at his feet. x: where he is across the pitch; lead: how far the ball is pushed to one side; ground: metres a second.
  dribble(x, lead, ground, dt, live, sound) {
    // each touch knocks the ball ahead, it slows on the grass, and he arrives as the next boot comes through
    const st = this.acts && this.stride(this.cur);
    let bz, bx = 0;
    if (st) {
      if (sound && live && this.lastU > 0.6 && st.u < 0.4 && WR.sfx.touch) WR.sfx.touch();
      this.lastU = st.u;
      const reach = this.cur === "sprint" ? 0.95 : 0.5;
      const roll = Math.sin(Math.PI * Math.pow(st.u, 0.72));
      bz = st.p.z + (st.q.z - st.p.z) * st.u - 0.16 - reach * roll;
      bx = (st.p.x + (st.q.x - st.p.x) * st.u) * 0.8;
    } else bz = -1.05 + 0.12 * Math.sin(2 * this.game.runT + 0.6);
    const k = this.acts ? Math.min(1, dt * 14) : 1, wasZ = this.ball.position.z;
    this.ball.position.set(x + bx + lead, 0.11, wasZ + (bz - wasZ) * k);
    if (live) this.ball.rotation.x -= Math.max(0, ground * dt - (this.ball.position.z - wasZ)) / 0.11;
  }

  render() {
    const game = this.game, s = game.s;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, rawDt);
    const live = !game.paused;
    const px = s ? s.px : 1, x = (px - 1) * LANE;
    const speed = game.speed();
    this.roll();
    if (this.flags) this.animateStand(dt);
    // modes away from the running lanes bring their own view
    const other = s && s.play && this.views ? this.views[s.play.view] : null;
    for (const k in this.views) if (this.views[k] !== other && !(other && other.inner === this.views[k]) && this.views[k].on && (s || this.staged || !this.resultUp())) this.views[k].leave();
    if (other) { if (this.camera.view && this.camera.view.enabled) this.camera.clearViewOffset(); // the full time window's shift must not carry into the next match
      const pace = other.render(s.play, dt, live) || 0; this.finishFrame(rawDt, dt, live, 0, pace / ZS, !pace); return; }
    for (const k in this.views) if (this.views[k].on) { this.finishFrame(rawDt, dt, live, 0, 0, true); return; } // hold the picture behind the results
    // runner
    this.runner.rotation.z = s ? -(s.lane - s.px) * 0.16 : 0;
    const ground = speed * ZS; // how fast the turf passes under him, in metres a second
    let party = 0, PM = null;
    if (this.acts) {
      // pick the move: a one-off if the game asked for one, otherwise sprint or dribble
      if (this.one && !s && !this.resultUp() && !this.staged) this.act(null);
      if (s && this.staged) this.staged = false;
      if (s && s.dash) this.loco = "sprint";
      else if (ground > 4.7) this.loco = "sprint";
      else if (ground < 4.2 || !this.loco) this.loco = "run";
      let want = this.loco;
      const o = this.one;
      if (o) {
        const M = MOVES[o.name];
        if (live) o.t += dt;
        const len = (this.acts[o.name].getClip().duration - (M.start || 0)) / M.rate;
        if (M.once && !M.hold && o.t > len - 0.22) {
          if (o.off) this.stagePos.add(o.off.applyAxisAngle(this.v3.set(0, 1, 0), this.runner.rotation.y)); // he stays where the move took him
          this.one = o.then && this.acts[o.then] ? { name: o.then, t: 0 } : this.staged ? { name: "win", t: 0 } : null;
        }
        if (this.one) want = this.one.name;
        if (o.name === "kick" && !this.shot && o.t > 0.6) {
          const side = Math.random() < 0.5 ? -1 : 1;
          this.shot = { t: 0, from: this.ball.position.clone(), to: new THREE.Vector3(side * (1.9 + Math.random() * 0.9), 0.9 + Math.random() * 1.1, GZ + this.endZ - 1.75), onGoal: o.onGoal, then: o.then, bend: -side * 1.6 };
          if (WR.sfx.kick) WR.sfx.kick();
        }
      }
      if (want !== this.cur) this.switchTo(want);
      // stride rate follows the turf so his boots do not slide
      this.acts.run.timeScale = Math.max(1.1, Math.min(2, ground / 2.29));
      this.acts.sprint.timeScale = Math.max(0.85, Math.min(2, ground / 5.07));
      PM = this.one && (MOVES[this.one.name].party || this.one.calm) ? MOVES[this.one.name] : null;
      party = PM ? 1 : 0;
      this.turn = party;
      // a celebration may turn him side-on to the camera: a moonwalk is best seen from the side
      this.faceNow = PM ? (this.faceNow || 0) + ((PM.face || 0) - (this.faceNow || 0)) * Math.min(1, dt * 7) : 0;
      this.runner.rotation.y = this.turn * Math.PI + this.faceNow + (s && !party ? -(s.lane - s.px) * 0.42 : 0);
      if (!PM) this.stagePos.set(0, 0, 0);
      this.runner.rotation.x = 0;
      this.runner.position.x = x + this.stagePos.x; this.runner.position.z = this.stagePos.z;
      this.runner.visible = true;
      if (live) this.mixer.update(dt);
    } else {
      this.runner.rotation.x = s && s.dash ? -0.1 : 0;
      this.runner.position.x = x;
      this.runner.visible = !(s && s.stumble > 0 && Math.floor(s.stumble * 12) % 2 === 0);
      if (this.mixer && live) this.mixer.update(dt * Math.max(0.85, Math.min(1.7, speed / 8.5)));
    }
    if (this.pelvis) {
      // the recorded sprint travels forwards; hold him on the spot so the pitch does the moving
      this.runner.updateMatrixWorld(true);
      this.runner.worldToLocal(this.pelvis.getWorldPosition(this.v));
      this.figure.position.x -= this.v.x; this.figure.position.z -= this.v.z;
      if (PM && PM.travel && live) this.carry(this.one);
      else if (PM && this.one.off) { this.figure.position.x += this.one.off.x; this.figure.position.z += this.one.off.z; }
    }
    // ball rolls just ahead of his feet
    const t = game.runT;
    const one = this.one && this.one.name;
    if (this.shot) {
      // struck at goal: a rising, bending shot that ends in the net
      const sh = this.shot, was = sh.t;
      if (live) sh.t += dt / 0.95;
      const u = Math.min(1, sh.t), after = Math.max(0, sh.t - 1);
      this.ball.position.lerpVectors(sh.from, sh.to, u);
      this.ball.position.x += Math.sin(Math.PI * u) * sh.bend;
      this.ball.position.y += Math.sin(Math.PI * u) * 1.5;
      if (after > 0) { // drops out of the net and settles
        this.ball.position.y = Math.max(0.11, sh.to.y - 4.4 * after * after);
        this.ball.position.z = sh.to.z + Math.min(0.5, after * 0.5);
      }
      if (live) this.ball.rotation.x -= 24 * dt * (u < 1 ? 1 : Math.max(0, 0.4 - after));
      if (was < 1 && sh.t >= 1) {
        this.netHit = { x: sh.to.x, y: sh.to.y - 1.2, t: 0 };
        this.react("goal");
        if (WR.sfx.goal) WR.sfx.goal();
        if (sh.onGoal) sh.onGoal();
      }
      if (!sh.then && sh.t > 2) { this.act(null); if (s) { s.gate = null; s.old = []; } this.ball.position.set(x, 0.11, -0.9); } // mid-run goal: back to the centre circle and off he goes again
    } else if (one === "kick") {
      this.ball.position.set(x + 0.12, 0.11, -0.8);
    } else if (one === "trip" || one === "tackle") {
      // the ball runs away from him
      if (live) { this.ball.position.z -= (one === "trip" ? 5 : 2.2) * Math.exp(-this.one.t * 1.6) * dt; this.ball.rotation.x -= 20 * Math.exp(-this.one.t * 1.6) * dt; }
    } else {
      const lead = s ? (s.lane - s.px) * LANE * 0.22 : 0;
      this.dribble(x, lead, ground, dt, live, s && !s.over);
    }
    // work up the pitch: the goal gets nearer with every right answer
    const goalAt = s && game.upPitch ? game.upPitch() * 74 : 0;
    if (!this.shot) this.endZ += (goalAt - this.endZ) * Math.min(1, dt * 1.6);
    // gates
    const list = s ? s.old.concat(s.gate ? [s.gate] : []) : [];
    // each gate in play keeps the same set of banners until it has gone past
    for (const G of this.gates) if (G.owner && !list.includes(G.owner)) G.owner = null;
    for (const g of list) {
      if (this.gates.some((G) => G.owner === g)) continue;
      const free = this.gates.find((G) => !G.owner);
      if (free) { free.owner = g; free.boards.forEach((b) => this.resetBoard(b)); }
    }
    for (const G of this.gates) {
      const g = G.owner;
      G.group.visible = !!g && !this.shot && !this.turn && -g.d * ZS < 3.1;
      if (!g) continue;
      G.group.position.z = -g.d * ZS;
      G.boards.forEach((b, i) => {
        const isAns = g.q.options[i] === g.q.answer;
        const hit = g.resolved && i === g.chosen;
        if (hit && g.ok && !b.broke) this.breakBoard(b, speed * ZS);
        if (hit && !g.ok && live) b.swing = Math.min(1, b.swing + dt * 5);
        // a wrong banner is knocked flat instead
        b.hinge.rotation.x = (-b.swing * Math.PI) / 2; b.hinge.position.y = b.base * (1 - b.swing) + 0.03;
        if (b.broke && live) b.age += dt;
        const shrink = Math.max(0, 1 - Math.max(0, b.age - 0.35) * 2.2);
        if (b.broke && live) for (const p of b.pieces) {
          p.vel.y -= 9.5 * dt; p.vel.x *= 1 - 1.2 * dt; p.vel.z *= 1 - 1.5 * dt;
          p.m.position.addScaledVector(p.vel, dt);
          if (p.m.position.y < 0.03) { p.m.position.y = 0.03; p.vel.set(0, 0, 0); p.spin.set(0, 0, 0); p.m.rotation.set(-Math.PI / 2, 0, p.m.rotation.z); }
          p.m.scale.setScalar(shrink);
          p.m.rotation.x += p.spin.x * dt; p.m.rotation.y += p.spin.y * dt; p.m.rotation.z += p.spin.z * dt;
        }
        const state = g.resolved ? (isAns ? "ok" : i === g.chosen ? "bad" : "") : s && i === s.lane ? "sel" : "";
        this.paintBoard(b, String(g.q.options[i]), state);
      });
    }
    const film = !!(s && (this.shot || this.turn || (this.one && this.one.name === "kick")));
    if (film !== this.film) { this.film = film; document.body.classList.toggle("film", film); }
    // camera sits behind and above, drifting with the runner
    const cam = this.camera;
    const shake = s && s.shake > 0 ? s.shake : 0;
    const tall = cam.aspect < 1;
    // the view widens a touch when sprinting, and breathes with the stride
    const want = this.baseFov + (s && s.dash ? 9 : 0);
    this.fovNow = (this.fovNow || want) + (want - (this.fovNow || want)) * Math.min(1, dt * 7);
    if (Math.abs(cam.fov - this.fovNow) > 0.01) { cam.fov = this.fovNow; cam.updateProjectionMatrix(); }
    const bob = Math.abs(Math.sin(t)) * 0.03;
    cam.position.set(x * 0.75 + (Math.random() - 0.5) * shake * 0.5, (tall ? 2.6 : 2.75) + bob + (Math.random() - 0.5) * shake * 0.3, tall ? 4.7 : 4.6);
    this.look = this.look || new THREE.Vector3();
    this.look.set(x * 0.65, tall ? 1.15 : 0.1, -12);
    const sh = this.shot;
    if (sh && sh.t < 2.05) {
      // chase the shot all the way into the net
      const gz = GZ + this.endZ, b = this.ball.position;
      this.chase = this.chase || { p: cam.position.clone(), l: this.look.clone() };
      const c = this.chase, near = gz + (tall ? 9.5 : 7.5);
      this.v.set(b.x * 0.55, 1.35 + Math.min(1, sh.t) * 0.35, Math.max(near, b.z + 5.2));
      c.p.lerp(this.v, 1 - Math.exp(-dt * 7));
      this.v.set(b.x * 0.75, tall ? 2.1 : 1.6, Math.min(b.z, gz + 14) - 1);
      c.l.lerp(this.v, 1 - Math.exp(-dt * 9));
      cam.position.copy(c.p);
      if (sh.t > 1 && sh.t < 1.35) { const q = (1.35 - sh.t) * 0.22; cam.position.x += (Math.random() - 0.5) * q; cam.position.y += (Math.random() - 0.5) * q; }
      this.look.copy(c.l);
    } else {
      this.chase = null;
      if (this.turn) {
        // for the celebration the camera is in front of him, low, with the crowd behind, slowly circling
        // it follows him if the move carries him away
        this.pelvis.getWorldPosition(this.v);
        const at = (this.partyAt = this.partyAt || new THREE.Vector3());
        if (!this.wasTurn) { at.set(this.v.x, 0, this.v.z); this.partyT = 0; }
        at.x += (this.v.x - at.x) * Math.min(1, dt * 3.2); at.z += (this.v.z - at.z) * Math.min(1, dt * 3.2);
        if (live) this.partyT += dt;
        const w = this.partyT, ang = this.staged ? 0.32 * Math.sin(w * 0.3 + 0.6) : 0.35 - Math.min(0.7, w * 0.07);
        const r = (tall ? 3.8 : 3.7) + (this.staged ? 0.9 : 0);
        cam.position.set(at.x + Math.sin(ang) * r, 1.15, at.z + Math.cos(ang) * r);
        this.look.set(at.x, this.staged ? 0.98 : tall ? 1.3 : 1.1, at.z);
      }
      this.wasTurn = !!this.turn;
    }
    cam.lookAt(this.look);
    this.frameWindow(cam);
    this.finishFrame(rawDt, dt, live, x, speed, film);
  }

  // The parts every view shares: the net, the far end of the ground, the lights and the finished picture.
  finishFrame(rawDt, dt, live, x, speed, film) {
    const game = this.game, cam = this.viewCam || this.camera, t = game.runT; // a view may bring its own camera
    // the net bulges where the ball hits it, then ripples and settles
    if (this.netHit) {
      const h = this.netHit, a = this.net.geometry.attributes.position, home = this.netHome;
      if (live) h.t += dt;
      const amp = Math.exp(-h.t * 2.1) * Math.cos(h.t * 9) * 0.55 * (h.amp || 1);
      for (let i = 0; i < a.count; i++) {
        const dx = home[i * 3] - h.x, dy = home[i * 3 + 1] - h.y, d2 = dx * dx + dy * dy;
        a.setZ(i, home[i * 3 + 2] - amp * Math.exp(-d2 * 0.55) - 0.06 * Math.exp(-h.t * 1.5) * Math.sin(Math.sqrt(d2) * 5 - h.t * 14));
      }
      a.needsUpdate = true;
      if (h.t > 4) this.netHit = null;
    }
    this.end.position.z = this.endZ;
    this.sideClip[0].constant = 103.6 - this.endZ;
    this.boardClip[0].constant = 82 - this.endZ;
    const area = this.area || { x, z: -2, half: 0 }, k = this.area ? 1.45 : 1;
    this.sun.position.set(area.x - 8 * k, 16 * k, area.z + 11 * k);
    this.sun.target.position.set(area.x, 0, area.z);
    this.sun2.position.set(area.x + 9 * k, 15 * k, area.z + 9 * k);
    this.sun2.target.position.set(area.x, 0, area.z);
    if (this.motes) this.motes.visible = !film;
    if (this.motes && live) {
      const p = this.motes.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { let z = p.getZ(i) + speed * ZS * dt; if (z > 6) z -= 96; p.setZ(i, z); p.setY(i, p.getY(i) + Math.sin(t * 0.7 + i) * 0.004); }
      p.needsUpdate = true;
    }
    if (this.composer && this.fxOn) {
      this.grade.uniforms.time.value = (t % 10) + 1;
      this.composer.passes[0].camera = cam;
      this.composer.render(dt);
    } else this.renderer.render(this.scene, cam);
    this.pace(rawDt);
  }
}

if (WR && WR.game) {
  const r3 = new Render3D(WR.game);
  if (r3.ready) WR.game.r3 = r3;
}
