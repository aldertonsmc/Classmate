// Pin Drop: the globe. Draws the Earth, handles spinning, zooming and tapping, and shows pins and results.
import * as THREE from '../vendor/three.module.min.js';

const D2R = Math.PI / 180;
// Matches the texture mapping of THREE.SphereGeometry: longitude 0 faces +x, east turns towards -z.
export const toVec = (lat, lon, r = 1) => new THREE.Vector3(Math.cos(lat * D2R) * Math.cos(lon * D2R) * r, Math.sin(lat * D2R) * r, -Math.cos(lat * D2R) * Math.sin(lon * D2R) * r);
export const toLatLon = (v) => { const n = v.clone().normalize(); return { lat: Math.asin(Math.max(-1, Math.min(1, n.y))) / D2R, lon: Math.atan2(-n.z, n.x) / D2R }; };
export const EARTH_KM = 6371;
export function kmBetween(a, b) { const s = Math.sin((b.lat - a.lat) * D2R / 2), t = Math.sin((b.lon - a.lon) * D2R / 2); const h = s * s + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * t * t; return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h))); }
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const EX = 0.03, BASE = 0.004;

const VERT = `
uniform sampler2D tHeight; varying vec2 vUv; varying vec3 vView; varying vec3 vN;
void main(){ vUv=vec2(uv.x+0.5,uv.y); vec4 t=texture2D(tHeight,vUv); float land=smoothstep(0.35,0.75,t.g);
  float h=land*(${BASE.toFixed(4)}+pow(t.r,1.2)*${EX.toFixed(4)}); vec3 p=normalize(position)*(1.0+h);
  vec4 mv=modelViewMatrix*vec4(p,1.0); vView=mv.xyz; vN=normalize(normalMatrix*normalize(position)); gl_Position=projectionMatrix*mv; }`;
const FRAG = `
precision highp float;
uniform sampler2D tData; uniform sampler2D tLand; uniform sampler2D tRivers; uniform sampler2D tUk; uniform float uBorders; uniform float uGrid; uniform float uTime; uniform float uZoom;
varying vec2 vUv; varying vec3 vView; varying vec3 vN;
float band(float d,float at,float aa){ return smoothstep(at-aa,at+aa,d); }
void main(){
  vec4 t=texture2D(tData,vUv); float s=t.r*2.0-1.0; float d=sign(s)*s*s*48.0;
  // the British Isles have their own finer map, blended in over the world one
  vec2 q=vec2((fract(vUv.x)*360.0-169.0)/14.0,(62.0-(vUv.y*180.0-90.0))/14.0);
  float inUk=smoothstep(0.0,0.04,q.x)*smoothstep(0.0,0.04,1.0-q.x)*smoothstep(0.0,0.04,q.y)*smoothstep(0.0,0.04,1.0-q.y);
  vec4 tu=texture2D(tUk,vec2(clamp(q.x,0.0,1.0),1.0-clamp(q.y,0.0,1.0))); float su=tu.r*2.0-1.0;
  d=mix(d,sign(su)*su*su*200.0/12.857,inUk);
  float aa=clamp(fwidth(d)*0.75,0.004,6.0);
  float land=smoothstep(-aa,aa,d);
  vec3 lc=texture2D(tLand,vUv).rgb;
  // painted relief: light from the north west, plus thin contour lines
  vec2 px=vec2(1.0/4096.0,1.0/2048.0);
  float ex=texture2D(tData,vUv+vec2(px.x,0.0)).b-texture2D(tData,vUv-vec2(px.x,0.0)).b;
  float ey=texture2D(tData,vUv+vec2(0.0,px.y)).b-texture2D(tData,vUv-vec2(0.0,px.y)).b;
  float relief=clamp((ex-ey)*7.0,-0.22,0.22)*(1.0-uZoom*0.6);
  lc*=1.0+relief;
  float ce=t.b*9.0; float cl=1.0-smoothstep(0.0,max(fwidth(ce)*1.4,0.001),abs(fract(ce+0.5)-0.5));
  lc*=1.0-cl*0.10*step(0.06,t.b)*(1.0-uZoom);
  // rivers
  float rd=texture2D(tRivers,vUv).r*6.0; float raa=clamp(fwidth(rd),0.02,3.0); float rw=max(mix(0.36,0.6,uZoom),raa*0.5);
  float river=(1.0-smoothstep(rw,rw+raa,rd))*step(0.3,d)*(1.0-uZoom*0.55);
  lc=mix(lc,vec3(0.36,0.76,0.96),river*0.9);
  // borders
  float bd=t.g*8.0; float baa=clamp(fwidth(bd),0.02,4.0); float bw=max(0.4,baa*0.55);
  float bl=(1.0-smoothstep(bw,bw+baa,bd))*step(0.5,d);
  float bdu=tu.g*8.0/12.857; float bau=clamp(fwidth(bdu),0.002,1.0); float bwu=max(0.07,bau*0.6);
  bl=mix(bl,(1.0-smoothstep(bwu,bwu+bau,bdu))*step(0.05,d),inUk);
  lc=mix(lc,vec3(1.0),bl*0.5*uBorders);
  float latN=vUv.y-0.5;
  vec3 sea=mix(vec3(0.133,0.522,0.910),vec3(0.165,0.400,0.860),smoothstep(0.0,0.45,abs(latN)));
  float lon=vUv.x*360.0, lat=vUv.y*180.0;
  // drifting glints on open water
  float gl=sin(lon*46.0+uTime*0.5+sin(lat*31.0)*2.0)*sin(lat*63.0-uTime*0.35+sin(lon*17.0));
  sea+=smoothstep(0.86,1.0,gl)*0.07*(1.0-uZoom);
  // lines of latitude and longitude every 15 degrees, and a dashed Equator
  float gx=abs(fract(lon/15.0+0.5)-0.5)*15.0, gy=abs(fract(lat/15.0+0.5)-0.5)*15.0;
  float wx=clamp(fwidth(lon),0.0005,2.0), wy=clamp(fwidth(lat),0.0005,2.0);
  float grid=max((1.0-smoothstep(wx*0.7,wx*1.6,gx))*smoothstep(0.02,0.12,0.5-abs(latN)),1.0-smoothstep(wy*0.7,wy*1.6,gy));
  float eq=(1.0-smoothstep(wy*1.6,wy*2.6,abs(lat-90.0)))*step(fract(lon/2.0),0.6);
  sea=mix(sea,vec3(1.0),grid*0.11*uGrid); sea=mix(sea,vec3(1.0),eq*0.42*uGrid);
  // shallow water in steps, narrower as you zoom in, with a slow ripple running out from the shore
  float k=mix(0.3,1.0,uZoom);
  sea=mix(sea,vec3(0.227,0.635,0.941),band(d,-12.0*k,aa));
  sea=mix(sea,vec3(0.341,0.769,0.949),band(d,-6.5*k,aa));
  sea=mix(sea,vec3(0.608,0.902,0.949),band(d,-2.6*k,aa));
  float rip=0.5+0.5*sin(uTime*1.1+d*2.2/k);
  sea=mix(sea,vec3(1.0),band(d,-6.5*k,aa)*smoothstep(0.75,1.0,rip)*0.16);
  lc=mix(lc,vec3(1.0),eq*0.25*uGrid);
  vec3 col=mix(sea,lc,land);
  float cw=max(mix(0.3,0.1,inUk),aa*1.3); float coast=1.0-smoothstep(cw,cw+aa,abs(d-mix(0.15,0.05,inUk)));
  col=mix(col,vec3(1.0,0.992,0.92),coast*0.95);
  // light fixed to the camera so the side you look at is always lit; land is flat shaded (the low poly touch)
  vec3 V=normalize(-vView); vec3 L=normalize(vec3(-0.5,0.6,0.62));
  vec3 nf=normalize(cross(dFdx(vView),dFdy(vView))); if(dot(nf,V)<0.0) nf=-nf;
  float base=dot(vN,L); float facet=(dot(nf,L)-base)*land*smoothstep(0.03,0.22,t.b);
  float lit=mix(0.66,1.08,smoothstep(-0.25,0.95,base))+facet*1.25;
  col*=clamp(lit,0.62,1.4);
  vec3 Hh=normalize(L+V); float spec=pow(max(dot(vN,Hh),0.0),70.0)*0.32*(1.0-land);
  col+=spec;
  float fr=pow(1.0-max(dot(vN,V),0.0),3.2);
  col=mix(col,vec3(0.76,0.94,1.0),fr*0.6);
  gl_FragColor=vec4(col,1.0);
}`;
const ATMO_V = `varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vP=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;
const ATMO_F = `precision highp float; varying vec3 vN; varying vec3 vP; void main(){ float d=dot(normalize(vN),-normalize(vP)); float i=pow(clamp(0.62-d,0.0,1.0),3.0)*1.25; gl_FragColor=vec4(vec3(0.62,0.9,1.0),clamp(i,0.0,1.0)); }`;

function loadTex(url, opts = {}) { return new Promise((res, rej) => new THREE.TextureLoader().load(url, (t) => { Object.assign(t, opts); t.needsUpdate = true; res(t); }, undefined, rej)); }

export class Globe {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.05, 80);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.view = { lat: 30, lon: 5, dist: 4 }; this.offset = 0; this.offsetTo = 0;
    this.vel = { lat: 0, lon: 0 }; this.tween = null; this.autoSpin = true; this.interactive = false;
    this.onTap = null; this.onMove = null; this.onFrame = null; this.marks = []; this.anims = [];
    this.pointers = new Map(); this.clock = performance.now(); this.minDist = 1.2;
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-0.5, 0.6, 0.62); this.scene.add(sun);
    this._stars(); this._bind();
    this.ready = this._load();
    this.resize();
  }
  async _load() {
    const [data, land, height, himg, rivers, uk] = await Promise.all([
      loadTex('maps/data.png', { colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, anisotropy: 8 }),
      loadTex('maps/land.webp', { colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, anisotropy: 4 }),
      loadTex('maps/height.png', { colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, generateMipmaps: false, minFilter: THREE.LinearFilter }),
      new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'maps/height.png'; }),
      loadTex('maps/rivers.png', { colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, anisotropy: 4 }),
      loadTex('maps/uk.png', { colorSpace: THREE.NoColorSpace, anisotropy: 4 }),
    ]);
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(himg, 0, 0); this.hData = x.getImageData(0, 0, 1024, 512).data;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { tData: { value: data }, tLand: { value: land }, tHeight: { value: height }, uBorders: { value: 1 }, uGrid: { value: 1 }, tRivers: { value: rivers }, tUk: { value: uk }, uTime: { value: 0 }, uZoom: { value: 1 } } });
    this.mat.extensions = { derivatives: true };
    this.earth = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 84), this.mat); this.root.add(this.earth);
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.2, 64, 48), new THREE.ShaderMaterial({ vertexShader: ATMO_V, fragmentShader: ATMO_F, side: THREE.BackSide, transparent: true, depthWrite: false })); this.scene.add(atmo);
    this._clouds();
    this.pinGroup = this._makePin(); this.pinGroup.visible = false; this.root.add(this.pinGroup);
    this._loop = this._loop.bind(this); requestAnimationFrame(this._loop);
  }
  heightAt(lat, lon) { if (!this.hData) return 0; let x = Math.floor(((lon + 180) / 360) * 1024); x = ((x % 1024) + 1024) % 1024; const y = clamp(Math.floor(((90 - lat) / 180) * 512), 0, 511); const i = (y * 1024 + x) * 4; const g = this.hData[i + 1] / 255, land = clamp((g - 0.35) / 0.4, 0, 1); const s = land * land * (3 - 2 * land); return s * (BASE + Math.pow(this.hData[i] / 255, 1.2) * EX); }
  surface(lat, lon, lift = 0) { return toVec(lat, lon, 1 + this.heightAt(lat, lon) + lift); }
  _stars() { const n = 420, p = new Float32Array(n * 3); let s = 9; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize().multiplyScalar(40); p.set([v.x, v.y, v.z], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.8 })); this.scene.add(this.stars); }
  _clouds() { let s = 77; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const n = 22, per = 5;
    const geo = new THREE.IcosahedronGeometry(1, 0); this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, transparent: true });
    const m = new THREE.InstancedMesh(geo, this.cloudMat, n * per); const o = new THREE.Object3D(); let k = 0; const up = new THREE.Vector3(0, 1, 0);
    this.shadowMat = new THREE.MeshBasicMaterial({ color: 0x0a2a5c, transparent: true, opacity: 0.13, depthTest: false, depthWrite: false }); const sh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14), this.shadowMat, n); sh.renderOrder = 1; const zA = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < n; i++) { const lat = Math.asin(r() * 1.6 - 0.8) / D2R, lon = r() * 360 - 180; const c = toVec(lat, lon), q = new THREE.Quaternion().setFromUnitVectors(up, c); const size = 0.02 + r() * 0.026, yaw = r() * 6.28, puffs = 3 + Math.floor(r() * 3);
      { const sp = toVec(lat - 2.2, lon + 2.6); o.position.copy(sp).multiplyScalar(1.006); o.quaternion.setFromUnitVectors(zA, sp); o.scale.set(size * puffs * 0.62, size * 0.8, 1); o.rotation.z += yaw; o.updateMatrix(); sh.setMatrixAt(i, o.matrix); o.rotation.set(0, 0, 0); }
      for (let j = 0; j < per; j++) { if (j >= puffs) { o.scale.setScalar(0); o.updateMatrix(); m.setMatrixAt(k++, o.matrix); continue; }
        const off = new THREE.Vector3((j - (puffs - 1) / 2) * size * 1.15, 0, (r() - 0.5) * size * 0.9).applyAxisAngle(up, yaw).applyQuaternion(q); const sc = size * (0.75 + r() * 0.6) * (1 - Math.abs(j - (puffs - 1) / 2) / puffs * 0.7);
        o.position.copy(c).multiplyScalar(1.085 + sc * 0.25).add(off); o.quaternion.copy(q); o.rotateY(r() * 6); o.scale.set(sc, sc * 0.5, sc); o.updateMatrix(); m.setMatrixAt(k++, o.matrix); } }
    this.clouds = new THREE.Group(); this.clouds.add(m); this.clouds.add(sh); this.root.add(this.clouds); }
  // A slim map pin. The tip sits exactly on the spot and the head leans up the screen, so it never hides where it landed.
  _makePin() { const g = new THREE.Group(), body = new THREE.Group(), ground = new THREE.Group(); const red = 0xff4d3d;
    const mat = new THREE.MeshPhongMaterial({ color: red, shininess: 90, specular: 0x777777 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.02, 2.3, 10), new THREE.MeshPhongMaterial({ color: 0xf4f7fb, shininess: 60 })); stem.position.y = 1.15; body.add(stem);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 18), mat); head.position.y = 2.6; body.add(head);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })); shine.position.set(-0.2, 2.8, 0.36); body.add(shine);
    const flat = (geo, color, opacity = 1) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; return m; };
    ground.add(flat(new THREE.RingGeometry(0.4, 0.56, 32), 0xffffff)); ground.add(flat(new THREE.RingGeometry(0.3, 0.4, 32), red)); ground.add(flat(new THREE.CircleGeometry(0.13, 16), red));
    const ripple = flat(new THREE.RingGeometry(0.8, 1.0, 40), 0xffffff, 0); ground.add(ripple);
    g.add(ground); g.add(body); g.userData = { body, ground, ripple }; return g; }
  _lean(body, normal) { const upL = new THREE.Vector3(0, 1, 0).applyQuaternion(this.root.quaternion.clone().invert()); const d = normal.clone().multiplyScalar(0.5).add(upL).normalize(); body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); }
  _place(obj, lat, lon, lift = 0) { const n = toVec(lat, lon); obj.position.copy(n).multiplyScalar(1 + this.heightAt(lat, lon) + lift); obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); }
  get markScale() { return clamp((this.view.dist - 1) * 0.019, 0.004, 0.06); }

  // ----- pins and results -----
  _placeGround(group, lat, lon) { const n = toVec(lat, lon); group.position.copy(n).multiplyScalar(1 + this.heightAt(lat, lon) + 0.0015); group.userData.n = n; if (group.userData.ground) group.userData.ground.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); }
  setPin(lat, lon) { if (!this.pinGroup) return; const g = this.pinGroup, u = g.userData; g.quaternion.identity(); this._placeGround(g, lat, lon); g.visible = true; this.pin = { lat, lon };
    this._anim(360, (t) => { const k = 1 - t; u.body.position.copy(u.n).multiplyScalar(k * k * 6); u.ripple.scale.setScalar(1 + t * 2.2); u.ripple.material.opacity = (1 - t) * 0.9; }); }
  movePin(lat, lon) { this._placeGround(this.pinGroup, lat, lon); this.pin = { lat, lon }; }
  thump() { if (!this.pinGroup) return; const u = this.pinGroup.userData; this._anim(520, (t) => { const k = Math.sin(Math.min(1, t * 1.6) * Math.PI); u.body.position.copy(u.n).multiplyScalar(k * 1.6); u.ripple.scale.setScalar(1 + t * 4); u.ripple.material.opacity = (1 - t) * 0.95; }); }
  setDots(list) { if (this.dots) { this.root.remove(this.dots); this.dots.geometry.dispose(); this.dots = null; } if (!list || !list.length || !this.earth) return; const geo = new THREE.CircleGeometry(1, 12); const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffc21f, depthWrite: false }), list.length); const o = new THREE.Object3D(), z = new THREE.Vector3(0, 0, 1);
    list.forEach((p, i) => { const n = toVec(p.lat, p.lon); o.position.copy(n).multiplyScalar(1 + this.heightAt(p.lat, p.lon) + 0.004); o.quaternion.setFromUnitVectors(z, n); o.scale.setScalar(0.011); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); this.dots = m; this.root.add(m); }
  clearMarks() { for (const m of this.marks) { this.root.remove(m); m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } this.marks = []; this.anims = []; this.plane = null; this.target = null; if (this.pinGroup) { this.pinGroup.visible = false; this.pinGroup.userData.body.position.set(0, 0, 0); this.pinGroup.userData.ripple.material.opacity = 0; } this.pin = null; }
  _ribbon(points, width, color, opacity = 0.9) { const pos = [], idx = []; const n = points.length;
    for (let i = 0; i < n; i++) { const p = points[i], a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)]; const tan = b.clone().sub(a).normalize(), side = new THREE.Vector3().crossVectors(tan, p.clone().normalize()).normalize().multiplyScalar(width / 2);
      pos.push(p.x + side.x, p.y + side.y, p.z + side.z, p.x - side.x, p.y - side.y, p.z - side.z); if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })); this.root.add(m); this.marks.push(m); return m; }
  _circlePoints(lat, lon, km, lift = 0.012, n = 120) { const c = toVec(lat, lon), rho = km / EARTH_KM; let ax = new THREE.Vector3(0, 1, 0); if (Math.abs(c.y) > 0.95) ax = new THREE.Vector3(1, 0, 0); const u = new THREE.Vector3().crossVectors(c, ax).normalize(), v = new THREE.Vector3().crossVectors(c, u).normalize(); const pts = [];
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; const p = c.clone().multiplyScalar(Math.cos(rho)).addScaledVector(u, Math.sin(rho) * Math.cos(a)).addScaledVector(v, Math.sin(rho) * Math.sin(a)); pts.push(p.multiplyScalar(1 + lift + (km > 400 ? 0.02 : 0.004))); } return pts; }
  _makePlane() { const v = [0, 0, 1.2, -0.9, 0.12, -0.8, 0, 0, -0.45, 0, 0, 1.2, 0, 0, -0.45, 0.9, 0.12, -0.8, 0, 0, 1.2, 0, -0.32, -0.7, 0, 0, -0.45]; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0x8899aa, flatShading: true, side: THREE.DoubleSide, shininess: 30 })); }
  // target: { lat, lon, r } (the nearest point for line targets), zone: optional list of {lat,lon,r} circles, line: optional {line,value}
  showResult(guess, target, opts = {}) { const gold = 0xffc21f; const flat = (geo, color, opacity = 1) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; return m; };
    const tg = new THREE.Group(), ground = new THREE.Group(), body = new THREE.Group(); tg.userData = { ground, body, fixed: true };
    ground.add(flat(new THREE.RingGeometry(0.46, 0.64, 36), 0xffffff)); ground.add(flat(new THREE.RingGeometry(0.3, 0.46, 36), gold)); ground.add(flat(new THREE.CircleGeometry(0.13, 16), gold));
    const pulse = flat(new THREE.RingGeometry(0.9, 1.05, 44), gold, 0.9); ground.add(pulse);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.02, 2.0, 8), new THREE.MeshBasicMaterial({ color: 0xfff3b8 })); stem.position.y = 1.0; body.add(stem);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshPhongMaterial({ color: 0xffd23f, emissive: 0xa86a00, flatShading: true, shininess: 60 })); gem.position.y = 2.45; gem.scale.set(1, 1.25, 1); body.add(gem);
    tg.add(ground); tg.add(body); this._placeGround(tg, target.lat, target.lon); tg.scale.setScalar(this.markScale); this.root.add(tg); this.marks.push(tg); this.target = tg; this.spin = { gem, pulse };
    this._anim(480, (t) => { body.scale.setScalar(Math.min(1, t * 1.3) * (1 + Math.sin(Math.min(1, t * 1.3) * Math.PI) * 0.25)); });
    for (const z of (opts.zone || [])) if (z.r > 0) this._ribbon(this._circlePoints(z.lat, z.lon, z.r), clamp(z.r / EARTH_KM * 0.05, 0.0025, 0.012), gold, 0.85);
    // the real outline of a country, continent or sea
    if (opts.outline) { const width = clamp((this.view.dist - 1) * 0.0032, 0.0005, 0.008); for (const ring of opts.outline) { const pts = []; for (let i = 0; i < ring.length; i += 2) pts.push(toVec(ring[i], ring[i + 1], 1.004 + this.heightAt(ring[i], ring[i + 1]))); this._ribbon(pts, width, gold, 0.95); } }
    if (opts.line) { const pts = []; if (opts.line.line === 'lat') for (let i = 0; i <= 240; i++) pts.push(toVec(opts.line.value, i / 240 * 360 - 180, 1.012)); else for (let i = 0; i <= 120; i++) pts.push(toVec(i / 120 * 180 - 90, opts.line.value, 1.012)); this._ribbon(pts, 0.012, gold, 0.9); }
    // a dotted line along the ground between the two exact spots, and a paper plane that flies it
    const a = toVec(guess.lat, guess.lon), b = toVec(target.lat, target.lon), w = a.angleTo(b); const beads = []; let path = null;
    if (w > 0.0006 && !opts.still) { const n = clamp(Math.round(w * 70), 5, 44), lift = Math.min(0.16, w * 0.16), h0 = 1 + this.heightAt(guess.lat, guess.lon), h1 = 1 + this.heightAt(target.lat, target.lon);
      path = (t) => a.clone().multiplyScalar(Math.sin((1 - t) * w) / Math.sin(w)).addScaledVector(b, Math.sin(t * w) / Math.sin(w)).normalize().multiplyScalar((1 - t) * h0 + t * h1 + Math.sin(Math.PI * t) * lift + 0.003);
      const geo = new THREE.SphereGeometry(1, 8, 6), mat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false });
      for (let i = 1; i < n; i++) { const m = new THREE.Mesh(geo, mat); m.position.copy(path(i / n)); m.renderOrder = 2; m.userData.p = 0; m.userData.isBead = true; m.scale.setScalar(0); this.root.add(m); this.marks.push(m); beads.push(m); }
      const plane = this._makePlane(); plane.userData.size = 1; plane.scale.setScalar(0); this.root.add(plane); this.marks.push(plane); this.plane = plane; }
    const dur = opts.duration || 1300;
    this._anim(dur, (t) => { const e = ease(t), k = e * beads.length; beads.forEach((m, i) => { m.userData.p = clamp(k - i, 0, 1); });
      if (this.plane && path) { const p = path(e), q = path(Math.min(1, e + 0.01)); const up = p.clone().normalize(); let fwd = q.sub(p); if (fwd.lengthSq() < 1e-12) fwd = b.clone().sub(a); fwd.normalize(); const right = new THREE.Vector3().crossVectors(up, fwd).normalize(); const f2 = new THREE.Vector3().crossVectors(right, up); const ps = this.markScale * 0.75; this.plane.position.copy(p).addScaledVector(up, ps * 0.9); this.plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, f2)); this.plane.scale.setScalar(ps * (t > 0.92 ? Math.max(0, (1 - t) / 0.08) : 1)); }
      if (opts.onProgress) opts.onProgress(e); }, opts.onDone, 380); }
  _anim(ms, step, done, delay = 0) { this.anims.push({ t0: performance.now() + delay, ms, step, done }); }

  // ----- view -----
  homeDist() { const v = this.camera.fov * D2R / 2, h = Math.atan(Math.tan(v) * this.camera.aspect); return 1.13 / Math.sin(Math.min(h, v * 0.6)); }
  // how far out to be so that something this wide (radians) fits the screen
  fitDist(w) { const v = this.camera.fov * D2R / 2, half = Math.min(Math.atan(Math.tan(v) * this.camera.aspect), v * 0.62); return clamp(1 + (w / 2) / Math.tan(half), this.minDist, this.homeDist()); }
  setView(v, ms = 0, done) { const to = { lat: v.lat ?? this.view.lat, lon: v.lon ?? this.view.lon, dist: clamp(v.dist ?? this.view.dist, this.minDist, 12) }; this.vel.lat = this.vel.lon = 0;
    if (!ms) { Object.assign(this.view, to); this.tween = null; if (done) done(); return; }
    let dl = ((to.lon - this.view.lon + 540) % 360) - 180; this.tween = { from: { ...this.view }, to: { lat: to.lat, lon: this.view.lon + dl, dist: to.dist }, t0: performance.now(), ms, done }; }
  // frame two places: centre between them, far enough out to see both
  frame(a, b, ms = 900, done, minAngle = 0) { const va = toVec(a.lat, a.lon), vb = toVec(b.lat, b.lon), w = Math.max(va.angleTo(vb), minAngle); const mid = toLatLon(va.add(vb).lengthSq() < 1e-6 ? toVec(a.lat, a.lon) : va);
    const v = this.camera.fov * D2R / 2, half = Math.min(Math.atan(Math.tan(v) * this.camera.aspect), v * 0.55); const need = 1 + (w / 2 + 0.035) / Math.tan(half) * 1.2;
    this.setView({ lat: clamp(mid.lat, -80, 80), lon: mid.lon, dist: clamp(need, 1.26, this.homeDist()) }, ms, done); }
  setOffset(f, x = 0) { this.offsetTo = f; this.offX = x; this._needOffset = true; }
  midpoint(a, b) { const v = toVec(a.lat, a.lon).add(toVec(b.lat, b.lon)); return v.lengthSq() < 1e-9 ? a : toLatLon(v); }
  resize() { const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; const dpr = Math.min(window.devicePixelRatio || 1, 2); this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.w = w; this.h = h; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.view.dist = clamp(this.view.dist, this.minDist, Math.max(this.homeDist(), this.minDist)); this._needOffset = true; }
  project(lat, lon, lift = 0) { const p = this.surface(lat, lon, lift).applyQuaternion(this.root.quaternion); const front = p.clone().sub(this.camera.position).dot(p) < 0; const q = p.project(this.camera); return { x: (q.x * 0.5 + 0.5) * this.w, y: (1 - (q.y * 0.5 + 0.5)) * this.h, front }; }
  pick(cx, cy) { const r = this.canvas.getBoundingClientRect(); const nd = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1)); const ray = new THREE.Raycaster(); ray.setFromCamera(nd, this.camera); const hit = ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1.003), new THREE.Vector3()); if (!hit) return null; return toLatLon(hit.applyQuaternion(this.root.quaternion.clone().invert())); }

  _bind() { const c = this.canvas; c.style.touchAction = 'none';
    const dist2 = () => { const p = [...this.pointers.values()]; return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
    c.addEventListener('pointerdown', (e) => { if (!this.interactive) return; try { c.setPointerCapture(e.pointerId); } catch (_) {} this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, moved: false }); this.tween = null; this.vel.lat = this.vel.lon = 0; this.touched = true;
      if (this.pinDrag && this.pin && this.pinGroup.visible && this.pointers.size === 1) { const q = this.project(this.pin.lat, this.pin.lon, 0), r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (Math.hypot(x - q.x, y - q.y) < 44 || (Math.abs(x - q.x) < 34 && y < q.y && y > q.y - this.h * 0.13)) this.drag = { dx: q.x - x, dy: q.y - y, lift: 0 }; } if (this.pointers.size === 2) { this.pinch = { d: dist2(), dist: this.view.dist }; for (const p of this.pointers.values()) p.moved = true; } });
    c.addEventListener('pointermove', (e) => { const p = this.pointers.get(e.pointerId); if (!p || !this.interactive) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (Math.hypot(p.x - p.x0, p.y - p.y0) > 9) p.moved = true;
      if (this.drag && this.pointers.size === 1) { p.moved = true; this.drag.lift = Math.min(60, this.drag.lift + Math.hypot(dx, dy)); const ll = this.pick(e.clientX + this.drag.dx, e.clientY + this.drag.dy - this.drag.lift); if (ll) { this.movePin(ll.lat, ll.lon); if (this.onPinMove) this.onPinMove(ll.lat, ll.lon); } return; }
      if (this.pointers.size >= 2 && this.pinch) { this.view.dist = clamp(this.pinch.dist * this.pinch.d / Math.max(20, dist2()), this.minDist, this.homeDist()); return; }
      if (!p.moved) return; const k = (2 * Math.tan(this.camera.fov * D2R / 2) * (this.view.dist - 1)) / this.h / D2R * 1.05; const dlon = -dx * k / Math.max(0.25, Math.cos(this.view.lat * D2R)), dlat = dy * k; this.view.lon += dlon; this.view.lat = clamp(this.view.lat + dlat, -85, 85); this.vel.lon = dlon; this.vel.lat = dlat; if (this.onMove) this.onMove(); });
    const up = (e) => { const p = this.pointers.get(e.pointerId); if (!p) return; this.pointers.delete(e.pointerId); if (this.pointers.size < 2) this.pinch = null; if (this.drag) { this.drag = null; return; } if (!this.interactive) return;
      if (!p.moved && e.timeStamp - p.t0 < 700 && this.pointers.size === 0) { this.vel.lat = this.vel.lon = 0; const ll = this.pick(e.clientX, e.clientY); if (ll && this.onTap) this.onTap(ll.lat, ll.lon); } };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', (e) => { this.pointers.delete(e.pointerId); this.pinch = null; this.drag = null; });
    c.addEventListener('wheel', (e) => { if (!this.interactive) return; e.preventDefault(); this.tween = null; this.view.dist = clamp(this.view.dist * Math.exp(e.deltaY * 0.0012), this.minDist, this.homeDist()); }, { passive: false });
    addEventListener('resize', () => this.resize()); }
  zoomBy(f) { this.setView({ dist: clamp(this.view.dist * f, this.minDist, this.homeDist()) }, 260); }

  _loop(now) { requestAnimationFrame(this._loop); const dt = Math.min(0.05, (now - this.clock) / 1000); this.clock = now; if (document.hidden) return; this.step(dt, now); }
  step(dt, now = performance.now()) {
    if (this.tween) { const tw = this.tween, t = clamp((now - tw.t0) / tw.ms, 0, 1), k = ease(t); this.view.lat = tw.from.lat + (tw.to.lat - tw.from.lat) * k; this.view.lon = tw.from.lon + (tw.to.lon - tw.from.lon) * k; this.view.dist = tw.from.dist + (tw.to.dist - tw.from.dist) * k; if (t >= 1) { this.tween = null; if (tw.done) tw.done(); } }
    else if (this.pointers.size === 0) { if (this.autoSpin) this.view.lon += dt * 5; else if (Math.abs(this.vel.lon) + Math.abs(this.vel.lat) > 0.002) { this.view.lon += this.vel.lon; this.view.lat = clamp(this.view.lat + this.vel.lat, -85, 85); const f = Math.pow(0.0025, dt); this.vel.lon *= f; this.vel.lat *= f; } }
    this.view.lon = ((this.view.lon + 540) % 360) - 180;
    if (Math.abs(this.offset - this.offsetTo) > 0.0005 || this._needOffset) { this.offset += (this.offsetTo - this.offset) * Math.min(1, dt * 7); if (Math.abs(this.offset - this.offsetTo) < 0.001) this.offset = this.offsetTo; this.ox = (this.ox || 0) + ((this.offX || 0) - (this.ox || 0)) * Math.min(1, dt * 7); this.camera.setViewOffset(this.w, this.h, this.ox * this.w, this.offset * this.h, this.w, this.h); this._needOffset = Math.abs((this.offX || 0) - (this.ox || 0)) > 0.0005; }
    this.root.quaternion.setFromEuler(new THREE.Euler(this.view.lat * D2R, 0, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -this.view.lon * D2R - Math.PI / 2, 0)));
    this.camera.position.set(0, 0, this.view.dist); this.camera.lookAt(0, 0, 0);
    const sc = this.markScale;
    if (this.pinGroup && this.pinGroup.visible) { this.pinGroup.scale.setScalar(sc); this._lean(this.pinGroup.userData.body, this.pinGroup.userData.n); }
    if (this.target && this.target.parent) { this.target.scale.setScalar(sc); this._lean(this.target.userData.body, this.target.userData.n); }
    if (this.dots) this.dots.visible = this.view.dist > 2.2;
    for (const m of this.marks) if (m.userData.isBead) m.scale.setScalar(sc * 0.15 * m.userData.p);
    if (this.clouds) { this.clouds.rotation.y += dt * 0.012; const o = clamp((this.view.dist - 1.9) / 1.2, 0, 1); this.cloudMat.opacity = o; this.shadowMat.opacity = o * 0.13; this.clouds.visible = o > 0.01; }
    if (this.mat) { const u = this.mat.uniforms; u.uBorders.value = clamp((4.2 - this.view.dist) / 1.6, 0.35, 1); u.uTime.value = (now / 1000) % 3600; u.uZoom.value = clamp((this.view.dist - 1.3) / 2.2, 0, 1); }
    for (let i = this.anims.length - 1; i >= 0; i--) { const a = this.anims[i]; if (now < a.t0) continue; const t = clamp((now - a.t0) / a.ms, 0, 1); a.step(t); if (t >= 1) { this.anims.splice(i, 1); if (a.done) a.done(); } }
    if (this.spin && this.spin.gem.parent) { this.spin.gem.rotation.y += dt * 2.2; this.spin.gem.position.y = 2.45 + Math.sin(now / 320) * 0.25; }
    if (this.onFrame) this.onFrame(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
