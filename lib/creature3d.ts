/**
 * "Brief", Alignify's weather creature: a furry ball whose mood follows how clear a project is.
 * mood 0 = stormy (wet flat fur, sad face, rain), 1 = sunny (fluffy fur, smile, sunburst).
 *
 * Fur is shell texturing: the body is drawn 20–32 times, each shell pushed out along the normals,
 * and a shader keeps only the pixels inside tapering hair strands. One instanced draw call.
 * Browser only. Pass in the three.js module so it is loaded only where the creature appears.
 */
import type * as THREE_NS from "three";

type Three = typeof THREE_NS;

export interface CreatureOptions {
  size: "full" | "badge";
  reduceMotion: boolean;
  /** Called on a lightning flash (very stormy), so the page can flash its sky. */
  onFlash?: () => void;
}

export interface Creature {
  setMood(v: number): void;
  /** Horizontal position as a fraction of the canvas half-width, -1..1 (the slider thumb). */
  setX(x: number): void;
  /** Where the feet rest, as a fraction of the canvas half-height from the centre (-1 = bottom). */
  setFloor(y: number): void;
  /** Where the pointer is, -1..1 on both axes: the eyes follow it. */
  lookAt(nx: number, ny: number): void;
  react(kind: "hop" | "shiver"): void;
  dispose(): void;
}

const FUR_VERT = /* glsl */ `
  attribute float layer;
  uniform float uLen;
  uniform vec3 uGravity;
  uniform float uTime;
  uniform float uWind;
  varying vec2 vUv;
  varying float vLayer;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec3 n = normalize(normal);
    vec3 p = position + n * uLen * layer;
    float k = layer * layer;
    p += uGravity * k * uLen;
    p.x += sin(uTime * 1.7 + position.y * 3.0 + position.z * 2.0) * uWind * k * uLen;
    p.z += cos(uTime * 1.3 + position.x * 3.0) * uWind * 0.5 * k * uLen;
    vUv = uv;
    vLayer = layer;
    vNormal = normalize(normalMatrix * n);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const FUR_FRAG = /* glsl */ `
  uniform vec3 uRoot;
  uniform vec3 uTip;
  uniform vec3 uRim;
  uniform vec3 uLightDir;
  uniform vec3 uLightColor;
  uniform float uAmbient;
  uniform float uWet;
  uniform float uThick;
  uniform float uRes;
  varying vec2 vUv;
  varying float vLayer;
  varying vec3 vNormal;
  varying vec3 vView;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec2 g = vUv * vec2(uRes * 2.0, uRes);
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 jit = vec2(hash(cell), hash(cell + 7.13)) - 0.5;
    float h = mix(0.5, 1.0, hash(cell + 3.31));
    float d = length(f - jit * 0.45);
    if (vLayer > 0.001) {
      if (vLayer > h) discard;
      float radius = 0.5 * uThick * (1.0 - vLayer / h);
      if (d > radius) discard;
    }
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vView);
    vec3 L = normalize(uLightDir);
    float ao = mix(0.28, 1.0, pow(vLayer, 0.75));
    float diff = max(dot(N, L), 0.0) * 0.75 + 0.25;
    vec3 col = mix(uRoot, uTip, pow(vLayer, 0.8));
    col *= ao * (uAmbient + diff * uLightColor);
    float spec = pow(max(dot(reflect(-L, N), V), 0.0), 18.0) * uWet * 0.55 * vLayer;
    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6) * vLayer;
    col += spec + rim * uRim * 0.9;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const RAYS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uAlpha;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p);
    float a = atan(p.y, p.x);
    float rays = smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(a * 14.0 + uTime * 0.35));
    float glow = smoothstep(0.5, 0.0, r);
    float core = smoothstep(0.22, 0.0, r);
    float alpha = (rays * 0.55 * smoothstep(0.5, 0.12, r) + glow * 0.35 + core * 0.4) * uAlpha;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const PLAIN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function createCreature(THREE: Three, canvas: HTMLCanvasElement, opts: CreatureOptions): Creature {
  const full = opts.size === "full";
  const reduce = opts.reduceMotion;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, full ? 1.75 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  const creature = new THREE.Group();
  scene.add(creature);
  const body = new THREE.Group();
  creature.add(body);

  /* ---------------- fur ---------------- */
  const SHELLS = full ? 34 : 22;
  const base = new THREE.SphereGeometry(1, full ? 72 : 44, full ? 54 : 32);
  const furGeo = new THREE.InstancedBufferGeometry();
  furGeo.setIndex(base.getIndex());
  furGeo.setAttribute("position", base.getAttribute("position"));
  furGeo.setAttribute("normal", base.getAttribute("normal"));
  furGeo.setAttribute("uv", base.getAttribute("uv"));
  const layers = new Float32Array(SHELLS);
  for (let i = 0; i < SHELLS; i++) layers[i] = i / (SHELLS - 1);
  furGeo.setAttribute("layer", new THREE.InstancedBufferAttribute(layers, 1));
  furGeo.instanceCount = SHELLS;
  furGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.6);

  const furU = {
    uLen: { value: 0.2 },
    uGravity: { value: new THREE.Vector3(0, -0.6, 0) },
    uTime: { value: 0 },
    uWind: { value: 0.3 },
    uRoot: { value: new THREE.Color() },
    uTip: { value: new THREE.Color() },
    uRim: { value: new THREE.Color() },
    uLightDir: { value: new THREE.Vector3(0.4, 0.7, 0.6) },
    uLightColor: { value: new THREE.Color(1, 1, 1) },
    uAmbient: { value: 0.35 },
    uWet: { value: 0 },
    uThick: { value: 1 },
    uRes: { value: full ? 70 : 46 },
  };
  const fur = new THREE.Mesh(furGeo, new THREE.ShaderMaterial({ uniforms: furU, vertexShader: FUR_VERT, fragmentShader: FUR_FRAG }));
  fur.frustumCulled = false;
  body.add(fur);
  body.scale.set(1, 0.93, 1);

  /* ---------------- face ---------------- */
  const face = new THREE.Group();
  body.add(face);
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
  const black = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.2 });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0x4d6a8a, roughness: 0.8 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.6 });

  type Eye = {
    root: THREE_NS.Group;
    pupil: THREE_NS.Mesh;
    shine: THREE_NS.Mesh;
    upper: THREE_NS.Mesh;
    lower: THREE_NS.Mesh;
    brow: THREE_NS.Mesh;
    side: number;
  };
  const eyes: Eye[] = [];
  for (const side of [-1, 1]) {
    const root = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 20), white);
    ball.scale.z = 0.7;
    root.add(ball);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 16), black);
    root.add(pupil);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 8), white);
    root.add(shine);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.212, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
    upper.scale.z = 0.76;
    root.add(upper);
    const lower = new THREE.Mesh(new THREE.SphereGeometry(0.212, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lidMat);
    lower.scale.z = 0.76;
    root.add(lower);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.17, 4, 10), browMat);
    brow.rotation.z = Math.PI / 2;
    const browPivot = new THREE.Group();
    browPivot.add(brow);
    root.add(browPivot);
    face.add(root);
    eyes.push({ root, pupil, shine, upper, lower, brow: brow, side });
    (brow as unknown as { pivot: THREE_NS.Group }).pivot = browPivot;
  }

  let mouth: THREE_NS.Mesh | null = null;
  let mouthMood = -1;
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x1a0d0a, roughness: 0.5 });
  const mouthGroup = new THREE.Group();
  face.add(mouthGroup);
  function buildMouth(m: number) {
    if (Math.abs(m - mouthMood) < 0.015 && mouth) return;
    mouthMood = m;
    const w = lerp(0.1, 0.27, smooth(0.3, 1, m));
    const curveY = lerp(0.07, -0.24, smooth(0.2, 1, m)); // below 0 = smile
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-w, 0, -0.04),
      new THREE.Vector3(0, curveY, 0.03),
      new THREE.Vector3(w, 0, -0.04),
    );
    const geo = new THREE.TubeGeometry(curve, 24, 0.026 + 0.016 * m, 8, false);
    if (mouth) {
      mouth.geometry.dispose();
      mouth.geometry = geo;
    } else {
      mouth = new THREE.Mesh(geo, mouthMat);
      mouthGroup.add(mouth);
    }
  }

  const blushMat = new THREE.MeshBasicMaterial({ color: 0xff7a8a, transparent: true, opacity: 0, depthWrite: false });
  const cheeks = [-1, 1].map((side) => {
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), blushMat);
    face.add(c);
    return { c, side };
  });


  const footMat = new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: 0.7 });
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), footMat);
    foot.scale.set(1.15, 0.55, 1.35);
    foot.position.set(side * 0.42, -0.97, 0.32);
    creature.add(foot);
  }

  /* ---------------- light ---------------- */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x334, 0.9);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2.5, 3.5, 4);
  scene.add(key);

  /* ---------------- weather ---------------- */
  const RAIN = full ? 300 : 46;
  const W = full ? 3.6 : 1.9;
  const rainPos = new Float32Array(RAIN * 6);
  const rainSpeed = new Float32Array(RAIN);
  const rainGeo = new THREE.BufferGeometry();
  function seedDrop(i: number, anywhere: boolean) {
    const x = (Math.random() * 2 - 1) * W;
    const y = anywhere ? -1.6 + Math.random() * 4.6 : 3 + Math.random() * 0.6;
    const z = -1.8 + Math.random() * 3.2;
    rainPos.set([x, y, z, x - 0.05, y - 0.24, z], i * 6);
    rainSpeed[i] = 5.5 + Math.random() * 3;
  }
  for (let i = 0; i < RAIN; i++) seedDrop(i, true);
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0x6f819b, transparent: true, opacity: 0.6, depthWrite: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);

  const raysU = { uTime: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: new THREE.Color(0xf3b94d) } };
  const rays = new THREE.Mesh(
    new THREE.PlaneGeometry(full ? 7.5 : 4.6, full ? 7.5 : 4.6),
    new THREE.ShaderMaterial({
      uniforms: raysU,
      vertexShader: PLAIN_VERT,
      fragmentShader: RAYS_FRAG,
      transparent: true,
      depthWrite: false,
    }),
  );
  rays.position.set(0, 0.15, -2.2);
  scene.add(rays);

  const SPARK = full ? 40 : 0;
  const sparkPos = new Float32Array(Math.max(1, SPARK) * 3);
  for (let i = 0; i < SPARK; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 1.6 + Math.random() * 1.4;
    sparkPos.set([Math.cos(a) * r, Math.sin(a) * r * 0.8 + 0.2, -0.5 + Math.random()], i * 3);
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({ color: 0xe0a23a, size: 0.07, transparent: true, opacity: 0, depthWrite: false });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  if (SPARK) scene.add(sparks);

  /* ---------------- palettes ---------------- */
  const P = {
    rootStorm: new THREE.Color(0x323c4b),
    rootSun: new THREE.Color(0xb57a36),
    tipStorm: new THREE.Color(0x98a8be),
    tipSun: new THREE.Color(0xffe0a0),
    rimStorm: new THREE.Color(0x9fb6d8),
    rimSun: new THREE.Color(0xfff0c8),
    keyStorm: new THREE.Color(0xaab8d6),
    keySun: new THREE.Color(0xfff2dc),
    skyStorm: new THREE.Color(0x6b7a99),
    skySun: new THREE.Color(0xfff3d6),
  };
  const tmp = new THREE.Color();

  /* ---------------- sizing ---------------- */
  let travel = 0; // half the visible width at the creature's depth, in world units
  let lift = 0; // half the visible height
  let floor = full ? -0.5 : 0; // fraction of half-height where the feet rest
  function resize() {
    const box = canvas.getBoundingClientRect();
    const w = Math.max(1, box.width);
    const h = Math.max(1, box.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (full) {
      // the canvas covers the whole hero: keep the creature about 40% of the height (or 70% of a narrow width)
      const z = w / h < 0.75 ? 10.5 : w / h < 1.2 ? 8.6 : 9;
      camera.position.set(0, 0, z);
      camera.lookAt(0, 0, 0);
    } else {
      camera.position.set(0, 0.25, 5.1);
      camera.lookAt(0, -0.02, 0);
    }
    camera.updateProjectionMatrix();
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    travel = halfH * camera.aspect; // world half-width at the creature's depth
    lift = halfH;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  /* ---------------- state ---------------- */
  let target = 0.15;
  let mood = target;
  let targetX = 0;
  let x = 0;
  let vx = 0;
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  let hopV = 0;
  let hopY = 0;
  let shiverT = 0;
  let blinkT = 2 + Math.random() * 2;
  let flashT = 0;
  let nextFlash = 3;
  let frame = 0;
  let last = performance.now();
  let time = 0;
  let visible = true;
  let disposed = false;

  function place() {
    const len = furU.uLen.value;
    const r = 1 + len * 0.45;
    const m = mood;
    for (const e of eyes) {
      const dir = new THREE.Vector3(e.side * 0.36, 0.2, 0.91).normalize();
      e.root.position.copy(dir.multiplyScalar(r));
      e.root.lookAt(e.root.position.clone().multiplyScalar(2));
      // pupils follow the pointer
      e.pupil.position.set(look.x * 0.06, look.y * 0.05, 0.11);
      e.shine.position.set(look.x * 0.06 - 0.035, look.y * 0.05 + 0.045, 0.19);
      // lids: concerned when stormy, wide open and focused in the middle, a happy squint when sunny
      const blink = blinkT < 0.12 ? 1 : 0;
      const conf = smooth(0.45, 0.0, m); // 1 = confused
      const open = m < 0.5 ? lerp(0.3, 0.0, m / 0.5) : lerp(0.0, 0.1, (m - 0.5) / 0.5);
      const upperClose = Math.max(blink, open);
      e.upper.rotation.x = lerp(-1.3, 1.45, upperClose);
      e.upper.rotation.z = e.side * -0.2 * conf;
      const lowerClose = Math.max(blink * 0.4, smooth(0.62, 1, m) * 0.4);
      e.lower.rotation.x = lerp(1.3, -1.2, lowerClose);
      // brows: one raised (confused), level (focused), gently arched (happy)
      const pivot = (e.brow as unknown as { pivot: THREE_NS.Group }).pivot;
      const raised = e.side < 0 ? conf * 0.07 : -conf * 0.015;
      pivot.position.set(0, lerp(0.285, 0.305, m) + raised, 0.02);
      pivot.rotation.z = (e.side < 0 ? conf * 0.3 : -conf * 0.18) - e.side * 0.14 * smooth(0.6, 1, m);
    }
    const mouthDir = new THREE.Vector3(0, -0.24, 0.97).normalize().multiplyScalar(1 + furU.uLen.value * 0.75);
    mouthGroup.position.copy(mouthDir);
    mouthGroup.lookAt(mouthDir.clone().multiplyScalar(2));
    buildMouth(m);
    for (const { c, side } of cheeks) {
      const p = new THREE.Vector3(side * 0.55, -0.1, 0.83).normalize().multiplyScalar(1 + furU.uLen.value * 0.9);
      c.position.copy(p);
      c.lookAt(p.clone().multiplyScalar(2));
    }
    blushMat.opacity = smooth(0.6, 1, m) * 0.4;
  }

  function applyMood() {
    const m = mood;
    furU.uLen.value = lerp(0.1, 0.3, m);
    furU.uGravity.value.set(0, lerp(-1.6, -0.25, m), lerp(0.15, 0, m));
    furU.uWind.value = lerp(0.18, 0.32, m);
    furU.uWet.value = 1 - m;
    furU.uThick.value = lerp(1.55, 1.0, m);
    furU.uRoot.value.copy(P.rootStorm).lerp(P.rootSun, m);
    furU.uTip.value.copy(P.tipStorm).lerp(P.tipSun, m);
    furU.uRim.value.copy(P.rimStorm).lerp(P.rimSun, m);
    furU.uLightColor.value.copy(P.keyStorm).lerp(P.keySun, m);
    furU.uAmbient.value = lerp(0.36, 0.62, m);
    lidMat.color.copy(furU.uRoot.value).lerp(furU.uTip.value, 0.6);
    footMat.color.copy(furU.uRoot.value);
    tmp.copy(P.skyStorm).lerp(P.skySun, m);
    hemi.color.copy(tmp);
    key.color.copy(furU.uLightColor.value);
    key.intensity = lerp(0.8, 2.1, m);
    rainMat.opacity = Math.pow(1 - smooth(0.05, 0.6, m), 1.2) * 0.65;
    rain.visible = rainMat.opacity > 0.01;
    raysU.uAlpha.value = smooth(0.55, 1, m) * 0.45;
    rays.visible = raysU.uAlpha.value > 0.01;
    sparkMat.opacity = smooth(0.75, 1, m) * 0.9;
  }

  function tick(now: number) {
    frame = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += reduce ? 0 : dt;

    mood += (target - mood) * (reduce ? 1 : Math.min(1, dt * 7));
    applyMood();

    // follow the slider thumb, leaning into the movement
    const prev = x;
    x += (targetX - x) * (reduce ? 1 : Math.min(1, dt * 9));
    vx = lerp(vx, (x - prev) / Math.max(dt, 0.001), 0.2);
    creature.position.x = x;

    look.x += (look.tx - look.x) * Math.min(1, dt * 8);
    look.y += (look.ty - look.y) * Math.min(1, dt * 8);

    // hop (spring), idle bounce when happy, shiver when stormy
    hopV -= 22 * hopY * dt + 4 * hopV * dt;
    hopY += hopV * dt;
    const bounce = reduce ? 0 : Math.abs(Math.sin(time * 3.2)) * 0.045 * smooth(0.6, 1, mood);
    creature.position.y = (full ? floor * lift + 1.17 : 0) + hopY + bounce;
    if (shiverT > 0) shiverT -= dt;
    const shake = (reduce ? 0 : 0.012 * (1 - mood)) + (shiverT > 0 ? 0.05 * (shiverT / 0.6) : 0);
    creature.position.x += Math.sin(time * 70) * shake;
    creature.rotation.z = -vx * 0.08 + smooth(0.45, 0, mood) * 0.13 + (reduce ? 0 : Math.sin(time * 1.4) * 0.025);
    body.rotation.y = look.x * 0.28;
    body.rotation.x = look.y * 0.12;
    const breathe = reduce ? 0 : Math.sin(time * 2.2) * 0.012;
    body.scale.set(1 - breathe * 0.5, 0.93 + breathe, 1 - breathe * 0.5);

    blinkT -= dt;
    if (blinkT < -0.05) blinkT = 2.5 + Math.random() * 3;

    furU.uTime.value = time;
    raysU.uTime.value = time;
    rays.rotation.z = reduce ? 0 : time * 0.05;
    sparks.rotation.z = reduce ? 0 : -time * 0.04;

    if (!reduce && rain.visible) {
      const wind = lerp(-0.6, -0.2, mood);
      for (let i = 0; i < RAIN; i++) {
        const o = i * 6;
        const fall = rainSpeed[i] * dt;
        rainPos[o + 1] -= fall;
        rainPos[o + 4] -= fall;
        rainPos[o] += wind * dt;
        rainPos[o + 3] += wind * dt;
        if (rainPos[o + 4] < -1.7) seedDrop(i, false);
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // lightning, only when it is really stormy
    if (!reduce && full && opts.onFlash && mood < 0.14) {
      nextFlash -= dt;
      if (nextFlash < 0) {
        flashT = 0.18;
        nextFlash = 2.5 + Math.random() * 4;
        opts.onFlash?.();
      }
    }
    if (flashT > 0) flashT -= dt;
    hemi.intensity = 0.9 + (flashT > 0 ? 2.2 : 0);

    place();
    renderer.render(scene, camera);
    if (!disposed && visible && !document.hidden && !reduce) frame = requestAnimationFrame(tick);
  }

  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    wake();
  });
  io.observe(canvas);
  function wake() {
    if (!frame && !disposed) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  const onVis = () => !document.hidden && wake();
  document.addEventListener("visibilitychange", onVis);
  wake();

  return {
    setMood(v) {
      target = clamp01(v);
      wake();
    },
    setFloor(v) {
      floor = v;
      wake();
    },
    setX(v) {
      targetX = Math.max(-1, Math.min(1, v)) * travel;
      wake();
    },
    lookAt(nx, ny) {
      look.tx = Math.max(-1, Math.min(1, nx));
      look.ty = Math.max(-1, Math.min(1, ny));
      if (!reduce) wake();
    },
    react(kind) {
      if (reduce) return;
      if (kind === "hop") hopV = 3.2;
      else shiverT = 0.6;
      wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      scene.traverse((o) => {
        const mesh = o as THREE_NS.Mesh;
        mesh.geometry?.dispose?.();
        const mat = mesh.material as THREE_NS.Material | THREE_NS.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose?.();
      });
      base.dispose();
      renderer.dispose();
    },
  };
}
