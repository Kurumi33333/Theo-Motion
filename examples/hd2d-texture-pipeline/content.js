// HD-2D pixel ground texture pipeline (34.82s) — reference work for the Theo-Motion standard.
// Timeline: chapters at 0 / 3.22 / 13.02 / 18.72 / 23.02 / 24.67; the drawContent() wrapper at the
// end of this file maps UI time to authored beat time (beat 1 runs 1.43x, later beats shift -1.38s).
// Beat 1 (authored 0.0-4.6, UI 0.0-3.22): Editorial cover & final-result hook — bold 2-line title + live 4-biome 2x2 tiled showcase with real-time normal lighting.
// Beat 2 (authored 4.6-14.4): [4.6-6.35] Full-screen "抽卡筛选" (ghost discard + viewfinder snap) -> [6.35-9.65] Text-only promptInput -> [9.55-14.4] Native dotWave 2x2 gacha + curation.
// Beat 3 (authored 14.4-18.6): Winning master flies into promptInput ref chip -> types 3-biome prompt -> Send.
// Beat 4 (authored 18.6-24.4): [18.6-20.15] Full-screen "一母裂变" (core physically cleaves 1-left + 3-right) -> [20.1-24.4] Solid left master + 3 right native dotWave async variants.
// Beat 5 (authored 24.4-26.05): Full-screen "法线打光" (sweeping light beam illuminates shadow letters) with the 3D normal-map crystal.
// Beat 6 (authored 26.05-36.2): Pipeline reveal — one fixed plate camera baked into six pipeline stages, wiped left-to-right by a hairline scan, stage chip + six pips, closing lockup.

const IMG_MAP = {};
['dirt', 'dirtCand1', 'dirtCand2', 'dirtCand3', 'grass', 'stone', 'sand', 'stoneNormal', 'stoneLitA', 'stoneLitB'].forEach(k => {
  const im = new Image();
  if (ASSETS[k]) im.src = ASSETS[k];
  IMG_MAP[k] = im;
});

// Real-time 40x40 normal-map relighting engine (balanced HD-2D key + readable ambient)
const RELIGHT = (() => {
  const N = 40;
  let ready = false, albedo = null, norm = null;
  const outCv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  let outCtx = null, outImg = null;
  if (outCv) { outCv.width = N; outCv.height = N; outCtx = outCv.getContext('2d'); }

  function ensureLoaded() {
    if (ready) return true;
    if (!outCtx) return false;
    const imS = IMG_MAP.stone, imN = IMG_MAP.stoneNormal;
    if (!imS || !imN || !imS.complete || !imN.complete || !imS.naturalWidth || !imN.naturalWidth) return false;
    const tmp = document.createElement('canvas');
    tmp.width = N; tmp.height = N;
    const tc = tmp.getContext('2d');
    tc.imageSmoothingEnabled = false;
    tc.drawImage(imS, 0, 0, N, N);
    albedo = new Uint8ClampedArray(tc.getImageData(0, 0, N, N).data);
    tc.clearRect(0, 0, N, N);
    tc.drawImage(imN, 0, 0, N, N);
    norm = new Uint8ClampedArray(tc.getImageData(0, 0, N, N).data);
    outImg = outCtx.createImageData(N, N);
    ready = true;
    return true;
  }

  function render(uL, vL, strength) {
    if (!ensureLoaded()) return null;
    const d = outImg.data;
    const lz = 0.42;
    const s = clamp(strength, 0, 1);
    for (let py = 0; py < N; py++) {
      const v = (py + 0.5) / N;
      const dy = -(vL - v);
      for (let px = 0; px < N; px++) {
        const u = (px + 0.5) / N;
        const dx = uL - u;
        const dist2 = dx * dx + dy * dy + lz * lz;
        const invLen = 1 / Math.sqrt(dist2);
        const lx = dx * invLen, ly = dy * invLen, lzn = lz * invLen;

        const idx = (py * N + px) * 4;
        let nx = norm[idx] / 127.5 - 1;
        let ny = norm[idx + 1] / 127.5 - 1;
        let nz = norm[idx + 2] / 127.5 - 1;
        const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= nLen; ny /= nLen; nz /= nLen;

        const ndotl = Math.max(0, nx * lx + ny * ly + nz * lzn);
        const att = 1 / (1 + 1.35 * (dx * dx + dy * dy));

        const hx = lx, hy = ly, hz = lzn + 1;
        const hLen = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
        const ndoth = Math.max(0, (nx * hx + ny * hy + nz * hz) / hLen);
        const spec = Math.pow(ndoth, 20) * 0.28 * att;

        const keyR = 1.05 * ndotl * att, keyG = 0.96 * ndotl * att, keyB = 0.82 * ndotl * att;
        const ambR = 0.44, ambG = 0.49, ambB = 0.62;
        const rLit = albedo[idx] * (ambR + keyR) + 255 * spec;
        const gLit = albedo[idx + 1] * (ambG + keyG) + 240 * spec;
        const bLit = albedo[idx + 2] * (ambB + keyB) + 205 * spec;

        d[idx]     = Math.min(255, Math.max(0, mix(albedo[idx], rLit, s)));
        d[idx + 1] = Math.min(255, Math.max(0, mix(albedo[idx + 1], gLit, s)));
        d[idx + 2] = Math.min(255, Math.max(0, mix(albedo[idx + 2], bLit, s)));
        d[idx + 3] = 255;
      }
    }
    outCtx.putImageData(outImg, 0, 0);
    return outCv;
  }

  return { render };
})();

// Real-time 1:1 Three.js Translation of the User's Unity URP "Echo" HD-2D Rendering Pipeline:
//   - Camera: EchoRenderConfig (FOV 22 deg, 22 deg diorama pitch)
//   - Lighting: EchoDayNightProfile 12:00 Day (Sun Euler 37/44, golden #ffebc2, Trilight cool slate ambient)
//   - Shadows & Dappled Canopy: Exact GLSL port of EchoCloudCookie.shader (Worley cumulus + Perlin billows + CanopyMask)
//   - Terrain: Exact GLSL port of EchoTerraceSplatLit.shader (4-biome height-clump splat + RNM normal blending + EchoSunBRDF + EchoSkyResponse)
//   - Props: Real Unity Valley GLBs (campfire_hd2d, medieval_stone_well, mossy_rock_kit 13pcs recentered) with EchoKitLit injection
//   - Foliage: Procedural sunlit woodland pines, mossy bushes & wildflowers with EchoSpriteLit sun translucency & depth-layered Bokeh
//   - Post-FX: 3-pass WebGLRenderTarget + DepthTexture pipeline porting EchoHaze + 24-tap Vogel Bokeh EchoDof/EchoTiltShift + Bloom + ACES + SplitToning + Vignette
const HD2D_SCENE = (() => {
  const VW = 1280, VH = 720;
  let state = 'idle';
  let initPromise = null;
  let renderer, scene, camera, sunLight, fireLight;
  let hdrRT, bloomRT1, bloomRT2;
  let postScene, postCam, bloomPrefilterMat, bloomBlurMat, compositeMat, quadMesh;
  let terrainUniforms, kitUniformsList = [];
  let embers = null, emberBase = [], firePos = [0.65, 0.34, 0.45];

  function dataUriToArrayBuffer(uri) {
    const comma = uri.indexOf(',');
    const b64 = comma >= 0 ? uri.slice(comma + 1) : uri;
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function loadGlb(loader, assetKey) {
    return new Promise((resolve) => {
      if (!ASSETS[assetKey]) return resolve(null);
      try {
        const buf = dataUriToArrayBuffer(ASSETS[assetKey]);
        loader.parse(buf, '', (gltf) => resolve(gltf.scene), () => resolve(null));
      } catch (e) { resolve(null); }
    });
  }

  function makeCanvasTex(im, isData) {
    const cnv = document.createElement('canvas');
    const sz = Math.min(512, (im && im.naturalWidth) || 160);
    cnv.width = sz; cnv.height = sz;
    const ctx = cnv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    if (im && im.complete && im.naturalWidth) {
      ctx.drawImage(im, 0, 0, sz, sz);
    } else {
      ctx.fillStyle = isData ? 'rgb(128,128,255)' : 'rgb(110,125,85)';
      ctx.fillRect(0, 0, sz, sz);
    }
    const tex = new THREE.CanvasTexture(cnv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.anisotropy = 8;
    tex.encoding = isData ? THREE.LinearEncoding : THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function makeNormalFromAlbedo(im, strength) {
    const sz = 160;
    const cnv = document.createElement('canvas');
    cnv.width = sz; cnv.height = sz;
    const ctx = cnv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    if (im && im.complete && im.naturalWidth) ctx.drawImage(im, 0, 0, sz, sz);
    const srcData = ctx.getImageData(0, 0, sz, sz).data;
    const lum = new Float32Array(sz * sz);
    for (let i = 0; i < sz * sz; i++) {
      lum[i] = (srcData[i * 4] * 0.30 + srcData[i * 4 + 1] * 0.55 + srcData[i * 4 + 2] * 0.15) / 255;
    }
    const imgOut = ctx.createImageData(sz, sz);
    const d = imgOut.data;
    for (let y = 0; y < sz; y++) {
      const ym = (y - 1 + sz) % sz, yp = (y + 1) % sz;
      for (let x = 0; x < sz; x++) {
        const xm = (x - 1 + sz) % sz, xp = (x + 1) % sz;
        const gx = (lum[y * sz + xp] - lum[y * sz + xm]) * strength;
        const gy = (lum[yp * sz + x] - lum[ym * sz + x]) * strength;
        let nx = -gx, ny = -gy, nz = 1.0;
        const inv = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        const idx = (y * sz + x) * 4;
        d[idx]     = Math.round((nx * inv * 0.5 + 0.5) * 255);
        d[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
        d[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgOut, 0, 0);
    const tex = new THREE.CanvasTexture(cnv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 8;
    tex.encoding = THREE.LinearEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  // Exact GLSL port of EchoCloudCookie.shader + EchoLightingCommon.hlsl helpers
  const ECHO_CLOUD_COOKIE_GLSL = `
    vec2 echoHash22(vec2 cell) {
      float h1 = sin(cell.x * 127.1 + cell.y * 311.7) * 43758.5453123;
      float h2 = sin(cell.x * 269.5 + cell.y * 183.3) * 43758.5453123;
      return vec2(fract(h1), fract(h2));
    }
    vec2 echoGrad22(vec2 cell) {
      float h = sin(cell.x * 127.1 + cell.y * 311.7) * 43758.5453123;
      float ang = fract(h) * 6.2831853;
      return vec2(cos(ang), sin(ang));
    }
    float echoPeriodicWorley(vec2 uv, vec2 period) {
      vec2 p = uv * period;
      vec2 c0 = floor(p);
      vec2 f = p - c0;
      float minD2 = 99.0;
      for (int dy = -1; dy <= 1; dy++) {
        for (int dx = -1; dx <= 1; dx++) {
          vec2 cell = c0 + vec2(float(dx), float(dy));
          vec2 wc = cell - floor(cell / period) * period;
          vec2 o = echoHash22(wc);
          vec2 diff = vec2(float(dx), float(dy)) + 0.22 + 0.56 * o - f;
          minD2 = min(minD2, dot(diff, diff));
        }
      }
      return clamp(1.0 - sqrt(minD2) * 1.05, 0.0, 1.0);
    }
    float echoPeriodicPerlin(vec2 uv, vec2 period) {
      vec2 p = uv * period;
      vec2 i0 = floor(p);
      vec2 f = p - i0;
      vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      vec2 i1 = i0 + 1.0;
      i0 = i0 - floor(i0 / period) * period;
      i1 = i1 - floor(i1 / period) * period;
      float n00 = dot(echoGrad22(i0), f);
      float n10 = dot(echoGrad22(vec2(i1.x, i0.y)), f - vec2(1.0, 0.0));
      float n01 = dot(echoGrad22(vec2(i0.x, i1.y)), f - vec2(0.0, 1.0));
      float n11 = dot(echoGrad22(i1), f - vec2(1.0, 1.0));
      return mix(mix(n00, n10, u.x), mix(n01, n11, u.x), u.y) * 0.7071 + 0.5;
    }
    // Port of EchoCloudCookie.shader + Room01_HomeHomestead dappled sunlit forest clearing
    vec3 evalEchoCloudCookie(vec3 posWS, vec3 sunDir, float timeSec) {
      vec2 groundXZ = posWS.xz - sunDir.xz * (posWS.y / max(0.25, sunDir.y));
      vec2 cUv = (groundXZ + vec2(14.0, 12.0)) / 18.0;
      vec2 uv1 = cUv + vec2(timeSec * 0.012, timeSec * 0.007);
      vec2 uv2 = cUv + vec2(timeSec * 0.015, timeSec * 0.005);

      float base1 = echoPeriodicWorley(uv1 + vec2(0.08, 0.12), vec2(2.0, 2.0));
      float base2 = echoPeriodicWorley(uv1 + vec2(0.42, 0.67), vec2(3.0, 3.0));
      float macro = max(base1 * 0.95, base2 * 0.78);

      float b1 = 1.0 - abs(echoPeriodicPerlin(uv2 + vec2(0.15, 0.31), vec2(6.0, 6.0)) * 2.0 - 1.0);
      float b2 = 1.0 - abs(echoPeriodicPerlin(uv2 + vec2(0.53, 0.19), vec2(12.0, 12.0)) * 2.0 - 1.0);
      float billow = b1 * 0.68 + b2 * 0.32;

      float cloudField = macro * 0.68 + billow * 0.34;
      float lo = mix(0.72, 0.54, 0.44);
      float hi = lo + 0.38;
      float wisp = echoPeriodicPerlin(uv2 + vec2(0.71, 0.24), vec2(8.0, 8.0));
      float occ = clamp(smoothstep(lo, hi, cloudField) * mix(0.84, 1.0, wisp), 0.0, 1.0);

      // Organic sunlit canopy dapple across the road & clearing (matching image_57223b sunlit pools)
      float leaf1 = echoPeriodicPerlin(cUv * 2.10 + vec2(timeSec * 0.006, 0.17), vec2(5.0, 5.0));
      float leaf2 = echoPeriodicPerlin(cUv * 4.20 - vec2(0.21, timeSec * 0.004), vec2(7.0, 7.0));
      float dapple = smoothstep(0.38, 0.64, leaf1 * 0.62 + leaf2 * 0.38);
      // Warm sunlit clearing center, deeper woodland shade around perimeter
      float clearDist = length((groundXZ - vec2(0.0, 0.4)) * vec2(0.11, 0.15));
      float clearingBoost = smoothstep(1.35, 0.35, clearDist);
      float canopyOpen = clamp(clearingBoost * 0.32 + dapple * 0.88 - 0.18, 0.0, 1.0);

      vec3 clearSun = vec3(1.0);
      vec3 cloudCore = vec3(0.24, 0.30, 0.38);
      vec3 c = mix(clearSun, cloudCore, occ * 0.34);
      vec3 canopyTint = vec3(0.08, 0.12, 0.18);
      vec3 canopyCol = mix(canopyTint, clearSun, canopyOpen);
      c *= mix(clearSun, canopyCol, 0.88);
      return c;
    }
    vec3 evalEchoTrilight(vec3 n) {
      vec3 sky = vec3(0.062, 0.090, 0.145);
      vec3 eq  = vec3(0.040, 0.046, 0.048);
      vec3 gnd = vec3(0.024, 0.019, 0.015);
      vec3 tri = n.y >= 0.0 ? mix(eq, sky, n.y) : mix(eq, gnd, -n.y);
      return tri * 1.85;
    }
    vec3 evalEchoSkyResponse(vec3 gi, float visibility) {
      float penumbra = 1.0 - smoothstep(0.14, 0.84, visibility);
      vec3 fill = vec3(0.62, 0.86, 1.15);
      vec3 sky = gi * mix(vec3(1.0), fill, penumbra);
      vec3 opening = vec3(0.042, 0.038, 0.030) * mix(vec3(1.24, 1.19, 1.02), fill, penumbra * 0.72);
      return sky + opening + penumbra * vec3(0.018, 0.032, 0.052);
    }
  `;

  function evalTerrain(x, z) {
    // Rolling meadow: soft hillocks give the normal lighting real form to model
    const roadCenter = 0.30 - 0.80 * Math.sin(x * 0.52 + 0.2);
    const roadDist = Math.abs(z - roadCenter);
    const hill = Math.sin(x * 0.95 + z * 0.35 + 0.4) * 0.17
               + Math.sin(z * 1.35 - x * 0.55 + 1.1) * 0.13
               + Math.sin(x * 2.05 + z * 1.75 + 2.3) * 0.045;
    const roadFlatten = Math.max(0, 1.0 - Math.min(1, roadDist / 1.15));
    const y = hill * (1.0 - roadFlatten * 0.85) - roadFlatten * 0.07;
    // Splat weights are computed per pixel in the fragment shader; keep the attribute zeroed
    return { y, cobbleW: 0, dirtW: 0, sandW: 0, cliffW: 0 };
  }

  function buildTerrainMesh(texGrass, texDirt, texStone, texSand, normGrass, normDirt, normStone, normSand, sunDirVec) {
    const seg = 200, sizeX = 28, sizeZ = 22;
    const geo = new THREE.PlaneGeometry(sizeX, sizeZ, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const splatArr = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const t = evalTerrain(x, z);
      pos.setY(i, t.y);
      splatArr[i * 4]     = t.cobbleW;
      splatArr[i * 4 + 1] = t.dirtW;
      splatArr[i * 4 + 2] = t.sandW;
      splatArr[i * 4 + 3] = t.cliffW;
    }
    geo.setAttribute('aSplat', new THREE.BufferAttribute(splatArr, 4));
    geo.computeVertexNormals();

    terrainUniforms = THREE.UniformsUtils.merge([
      THREE.UniformsLib.lights,
      {
        uGrassMap:  { value: texGrass },
        uDirtMap:   { value: texDirt },
        uCobbleMap: { value: texStone },
        uSandMap:   { value: texSand },
        uGrassBump:  { value: normGrass },
        uDirtBump:   { value: normDirt },
        uCobbleBump: { value: normStone },
        uSandBump:   { value: normSand },
        uTimeSec:   { value: 8.0 },
        uSunDir:    { value: sunDirVec.clone() },
        uSunColor:  { value: new THREE.Color(1.0, 0.91, 0.74) },
        uSunIntensity: { value: 3.85 },
        uFirePos:   { value: new THREE.Vector3(999, 0, 999) },
        uFireColor: { value: new THREE.Color(1.0, 0.56, 0.18) },
        uFireIntensity: { value: 0.0 },
        uWellPos:   { value: new THREE.Vector3(999, 0.0, 999) },
        uStage:     { value: 0 }
      }
    ]);

    const mat = new THREE.ShaderMaterial({
      uniforms: terrainUniforms,
      lights: true,
      vertexShader: `
        #include <common>
        #include <shadowmap_pars_vertex>
        attribute vec4 aSplat;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec4 vSplat;
        void main() {
          vSplat = aSplat;
          vec3 transformed = vec3(position);
          vec3 objectNormal = vec3(normal);
          vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
          vWorldPos = worldPosition.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
          vec3 transformedNormal = normalMatrix * objectNormal;
          #include <shadowmap_vertex>
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        #include <common>
        #include <packing>
        #include <lights_pars_begin>
        #include <shadowmap_pars_fragment>

        uniform sampler2D uGrassMap, uDirtMap, uCobbleMap, uSandMap;
        uniform sampler2D uGrassBump, uDirtBump, uCobbleBump, uSandBump;
        uniform float uTimeSec, uSunIntensity, uFireIntensity, uStage;
        uniform vec3 uSunDir, uSunColor, uFirePos, uFireColor, uWellPos;

        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying vec4 vSplat;

        ${ECHO_CLOUD_COOKIE_GLSL}

        float vNoise2D(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = fract(sin(dot(i + vec2(0.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
          float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
          float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
          float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }
        float fbm2(vec2 p) {
          return vNoise2D(p) * 0.65 + vNoise2D(p * 2.13 + vec2(17.3, 9.2)) * 0.35;
        }
        vec3 sampleNatural(sampler2D tex, vec2 uv, float bias) {
          return texture2D(tex, uv, bias).rgb;
        }
        vec3 unpackBump(vec3 raw, float scale) {
          vec3 n = raw * 2.0 - 1.0;
          n.xy *= scale;
          return normalize(n);
        }
        vec3 blendPlanarSlopeNormalWS(vec3 wn, vec3 topSum) {
          vec3 topTS = normalize(vec3(topSum.xy, max(topSum.z, 0.001)));
          vec3 rnmT = vec3(wn.x, wn.y + 1.0, wn.z);
          vec3 rnmU = vec3(-topTS.x, topTS.z, -topTS.y);
          return normalize(rnmT * (dot(rnmT, rnmU) / max(rnmT.y, 0.0001)) - rnmU);
        }
        vec3 srgbToLin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
        float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        vec2 stochUV(vec2 p, float period) {
          vec2 c = p / period;
          vec2 cell = floor(c);
          vec2 offs = vec2(hash21(cell), hash21(cell + vec2(37.3, 71.1)));
          return c + offs;
        }
        // Scrambled tiling: per-cell random 90-degree turn + cyclic offset
        vec2 stochUVRot(vec2 p, float period) {
          vec2 c = p / period;
          vec2 cell = floor(c);
          vec2 f = fract(c);
          float h = hash21(cell + vec2(5.3, 9.1));
          float q = floor(h * 4.0);
          vec2 g = q < 0.5 ? f : (q < 1.5 ? vec2(f.y, 1.0 - f.x) : (q < 2.5 ? vec2(1.0 - f.x, 1.0 - f.y) : vec2(1.0 - f.y, f.x)));
          vec2 off = vec2(hash21(cell + vec2(37.3, 71.1)), hash21(cell + vec2(71.7, 13.9)));
          return cell + g + off;
        }

        void main() {
          vec3 wp = vWorldPos;
          vec3 wn = normalize(vWorldNormal);
          // Distance mip bias: far ground softens into grain instead of a woven repeat
          float mBias = clamp((distance(cameraPosition, wp) - 8.5) / 5.0, 0.0, 1.8);

          // Stage 01 shows the naive grid; every later stage uses stochastic tiling
          // (stone paving keeps plain tiling so mortar joints stay continuous)
          // Unified world scale: one 160px tile covers 1.90 m for every material (~84 px/m, ~2 screen px per texel)
          float P = 1.90;
          float rawTile = step(uStage, 0.5);
          // Domain-warped tiling breaks repeats without cell seams (warp < 0.5 tile)
          float wA = fbm2(wp.xz * 0.55 + 1.7) - 0.5;
          float wB = fbm2(wp.xz * 0.55 + 8.3) - 0.5;
          vec2 tileWarp = vec2(wA, wB) * 0.42;
          vec2 base = wp.xz + 31.5;
          vec2 uvG = mix((base + tileWarp) / P, base / P, rawTile);
          vec2 uvD = mix((base - tileWarp * 0.75) / P, base / P, rawTile);
          vec2 uvC = base / P;
          vec2 uvS = base / P;

          vec3 aG = srgbToLin(sampleNatural(uGrassMap,  uvG, mBias));
          vec3 aD = srgbToLin(sampleNatural(uDirtMap,   uvD, mBias));
          vec3 aC = srgbToLin(sampleNatural(uCobbleMap, uvC, mBias));
          vec3 aS = srgbToLin(sampleNatural(uSandMap,   uvS, mBias));

          vec3 nG = unpackBump(texture2D(uGrassBump,  uvG, mBias).rgb, 1.35);
          vec3 nD = unpackBump(texture2D(uDirtBump,   uvD, mBias).rgb, 1.35);
          vec3 nC = unpackBump(texture2D(uCobbleBump, uvC, mBias).rgb, 1.70);
          vec3 nS = unpackBump(texture2D(uSandBump,   uvS, mBias).rgb, 1.05);

          // Exact height-based micro-clump interlocking (EchoTerraceSplatLit lines 393-431)
          vec2 warp = vec2(fbm2(wp.xz * 0.26 + 3.1), fbm2(wp.xz * 0.26 + 11.7));
          float clumpN = smoothstep(0.22, 0.78, fbm2(wp.xz * 0.55 + warp * 0.95));
          float fineClump = smoothstep(0.25, 0.75, fbm2(wp.xz * 1.90 + vec2(17.3, 9.1)));
          float nTone = fbm2(wp.xz * 0.45 - warp * 0.65 + 41.2);

          float slope = 1.0 - clamp(wn.y, 0.0, 1.0);
          float wR_raw = clamp(smoothstep(0.34, 0.62, slope), 0.0, 1.0);
          float groundScale = 1.0 - wR_raw;

          // Analytic splat weights, per pixel. Two extra octaves of noise break every patch
          // into scattered fragments so materials intermix instead of meeting on clean bands.
          float nzA = fbm2(wp.xz * 0.85 + 3.7);
          float nzB = fbm2(wp.xz * 0.85 + 11.3);
          float nzC = fbm2(wp.xz * 2.30 + 5.1);
          float nzD = fbm2(wp.xz * 4.70 + 17.9);
          float nzE = fbm2(wp.xz * 9.10 + 29.3);
          float nBk = nzC * 0.50 + nzD * 0.50;
          float nSp = smoothstep(0.64, 0.84, nzD * 0.40 + nzE * 0.60);
          float roadC = 0.34 - 0.72 * sin(wp.x * 0.50 + 0.25);
          float roadDist = abs(wp.z - roadC);
          float wD0 = 1.0 - smoothstep(0.34, 0.66, roadDist + (nzA - 0.5) * 0.40 + (nzD - 0.5) * 0.34);
          // Soil patches scattered far beyond the road shoulders, plus bare spots out in the meadow
          float dPatch = smoothstep(0.54, 0.72, nBk + (nzE - 0.5) * 0.18) * (1.0 - smoothstep(0.50, 1.50, roadDist));
          float dFar = smoothstep(0.60, 0.78, nzD * 0.5 + nzE * 0.5) * 0.55;
          wD0 = max(wD0, max(dPatch * 0.92, dFar));

          // Flagstone paving: a short, ragged stretch of the road eroded by noise into loose stone
          float segX = abs(wp.x - 0.15 + (nzB - 0.5) * 0.40);
          float cCore = (1.0 - smoothstep(0.48, 0.74, roadDist + (nzB - 0.5) * 0.26 + (nzC - 0.5) * 0.18))
                      * (1.0 - smoothstep(0.54, 0.86, segX + (nzD - 0.5) * 0.40));
          cCore *= smoothstep(0.34, 0.50, nBk + (nzE - 0.5) * 0.26);
          // Loose cobbles along the path shoulders and chips scattered around the paving
          float cHalo = (1.0 - smoothstep(0.55, 1.55, segX)) * (1.0 - smoothstep(0.50, 1.00, roadDist)) * 0.9
                      + 0.65 * smoothstep(0.46, 0.72, roadDist + (nzE - 0.5) * 0.32) * (1.0 - smoothstep(0.92, 1.30, roadDist));
          float wC0 = max(cCore, cHalo * nSp);

          // Sand drift in the lower-right corner: ragged edge, grains blown out into the grass
          vec2 sb = (wp.xz - vec2(2.55, 2.25)) / vec2(1.15, 0.85);
          float sD = length(sb);
          float wSand0 = 1.0 - smoothstep(0.56, 0.92, sD + (nzA - 0.5) * 0.58 + (nzD - 0.5) * 0.50);
          float sHalo = nSp * (1.0 - smoothstep(0.85, 1.80, sD));
          float wS0 = max(wSand0, sHalo * 0.88);
          // Priority: sand over stone over dirt, all over grass
          float wS_raw = wS0 * groundScale;
          float wC_raw = wC0 * (1.0 - wS_raw) * groundScale;
          float wD_raw = wD0 * (1.0 - wS_raw) * (1.0 - wC_raw) * groundScale;
          float sum3 = wC_raw + wD_raw + wS_raw;
          if (sum3 > groundScale && sum3 > 0.0001) {
            float k = groundScale / sum3;
            wC_raw *= k; wD_raw *= k; wS_raw *= k;
          }
          float wG_raw = max(0.0, 1.0 - wC_raw - wD_raw - wS_raw - wR_raw);

          float gLuma = sqrt(max(0.0, dot(aG, vec3(0.30, 0.55, 0.15))));
          float dLuma = sqrt(max(0.0, dot(aD, vec3(0.30, 0.55, 0.15))));
          float cLuma = sqrt(max(0.0, dot(aC, vec3(0.30, 0.55, 0.15))));
          float grassH = clamp((gLuma - 0.14) / 0.24, 0.0, 1.0);
          float dirtH  = clamp((dLuma - 0.14) / 0.24, 0.0, 1.0);
          float cobH   = clamp((cLuma - 0.10) / 0.24, 0.0, 1.0);

          float actG = step(0.005, wG_raw);
          float actD = step(0.005, wD_raw);
          float actC = step(0.005, wC_raw);
          float actS = step(0.005, wS_raw);

          float H_G = wG_raw + (grassH * 0.26 + clumpN * 0.52 + fineClump * 0.16) * actG;
          float H_D = wD_raw + (dirtH  * 0.26 + (1.0 - clumpN) * 0.50 + (1.0 - fineClump) * 0.14) * actD;
          float H_C = wC_raw + (cobH   * 0.42 + (1.0 - clumpN) * 0.18 + 0.06) * actC;
          float H_S = wS_raw + (0.24 + (1.0 - clumpN) * 0.24) * actS;

          float maxH = max(max(H_G, H_D), max(H_C, H_S));
          float hbDepth = 0.24;
          float bG = max(0.0, H_G - (maxH - hbDepth)) * actG;
          float bD = max(0.0, H_D - (maxH - hbDepth)) * actD;
          float bC = max(0.0, H_C - (maxH - hbDepth)) * actC;
          float bS = max(0.0, H_S - (maxH - hbDepth)) * actS;
          float invG = 1.0 / max(bG + bD + bC + bS, 0.0001);

          float fR = smoothstep(0.08, 0.90, wR_raw + (cobH - 0.45) * 0.22 * step(0.02, wR_raw));
          float keepG = 1.0 - fR;
          float fG = bG * invG * keepG;
          float fD = bD * invG * keepG;
          float fC = bC * invG * keepG;
          float fS = bS * invG * keepG;

          // Reflectance normalisation (linear mean luminance of the source tiles:
          // grass .103 / dirt .052 / stone .146 / sand .583) -> roughly .12 / .08 / .17 / .31
          aG *= 1.12;
          aD *= 1.55;
          aC = mix(vec3(dot(aC, vec3(0.2126, 0.7152, 0.0722))), aC, 0.62) * 1.22;
          aS = mix(vec3(dot(aS, vec3(0.2126, 0.7152, 0.0722))), aS, 0.58) * 0.56;
          vec3 aG_ot2 = aG * mix(0.90, 1.10, nTone) * mix(0.94, 1.06, clumpN);
          vec3 aD_ot2 = aD * mix(0.90, 1.10, nTone) * mix(0.95, 1.05, fineClump);
          vec3 aC_ot2 = aC * mix(0.94, 1.06, nTone);
          vec3 aS_ot2 = aS * mix(0.95, 1.05, nTone);
          // Mossy stepped cliff rock face on back terrace
          vec3 aR_ot2 = mix(aC_ot2 * vec3(0.60, 0.56, 0.48), aG_ot2 * 0.95, smoothstep(0.42, 0.84, wn.y + nTone * 0.22));
          vec3 albedo = aG_ot2 * fG + aD_ot2 * fD + aC_ot2 * fC + aS_ot2 * fS + aR_ot2 * fR;
          vec3 topSum = nG * fG + nD * fD + nC * fC + nS * fS + nC * fR;
          vec3 N = blendPlanarSlopeNormalWS(wn, topSum);

          // No shadow casters on the material plate: keep lighting unshadowed
          float shadow = 1.0;

          // Drifting cloud shadows: soft dapple so the meadow stays sunlit and readable
          vec3 cookieRaw = evalEchoCloudCookie(wp, uSunDir, uTimeSec);
          vec3 cookie = clamp(mix(vec3(1.0), cookieRaw, 0.40), vec3(0.60), vec3(1.0));
          float cookieVis = clamp(cookie.r * 0.70 + 0.30, 0.0, 1.0);
          float visibility = shadow * cookieVis;

          // EchoSunBRDF
          vec3 V = normalize(cameraPosition - wp);
          float nl = clamp(dot(N, uSunDir), 0.0, 1.0);
          float litPlateau = smoothstep(0.08, 0.74, nl);
          float diffTerm = nl * mix(0.48, 1.26, litPlateau) + 0.085 * litPlateau;
          vec3 H = normalize(uSunDir + V);
          float nh = max(0.0, dot(N, H));
          float specMask = clamp(fR * 0.5, 0.0, 1.0);
          float spec = pow(nh, 24.0) * 0.10 * specMask * nl;

          vec3 directSun = uSunColor * uSunIntensity * cookie * shadow * (albedo * diffTerm + vec3(spec));
          directSun = min(directSun, vec3(3.6));

          // EchoSkyResponse (cool slate-blue shadow fill vs warm sunlit opening)
          vec3 gi = evalEchoTrilight(wn);
          vec3 skyGI = evalEchoSkyResponse(gi, visibility);

          // Contact grounding AO around campfire & stone well
          float dWell = length(wp.xz - uWellPos.xz);
          float dFire = length(wp.xz - uFirePos.xz);
          float contactAO = 1.0 - 0.40 * (1.0 - smoothstep(0.65, 1.45, dWell))
                                - 0.34 * (1.0 - smoothstep(0.35, 0.85, dFire));

          // Campfire warm local PointLight pool
          vec3 toFire = uFirePos - wp;
          float fDist2 = dot(toFire, toFire);
          vec3 fDir = toFire * inversesqrt(max(fDist2, 0.001));
          float fAtt = 1.0 / (1.0 + 0.42 * fDist2);
          float fNl = clamp(dot(N, fDir), 0.0, 1.0);
          vec3 fireLit = uFireColor * uFireIntensity * fAtt * (fNl * 0.85 + 0.15) * albedo;

          // ---- Reel stage outputs: raw tile -> stochastic -> splat -> normal -> lit -> graded ----
          vec3 col;
          if (uStage < 1.5) {
            col = aG_ot2 * 1.32;
            if (uStage < 0.5) {
              // Stage 01 only: reveal the tiling lattice (one cell = one grass tile)
              vec2 gc = fract((wp.xz + 31.5) / 1.90);
              float ge = min(min(gc.x, 1.0 - gc.x), min(gc.y, 1.0 - gc.y));
              col *= mix(0.30, 1.0, smoothstep(0.005, 0.020, ge));
            }
          } else if (uStage < 2.5) {
            col = albedo * 1.32;
          } else if (uStage < 3.5) {
            vec3 nv = vec3(N.x, N.z, N.y) * 0.5 + 0.5;
            nv = clamp((nv - vec3(0.5, 0.5, 0.64)) * 1.7 + vec3(0.5, 0.5, 0.64), 0.0, 1.0);
            col = srgbToLin(nv);
          } else {
            col = (albedo * skyGI * 1.70 * contactAO) + directSun * contactAO + fireLit;
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  function injectEchoKitLit(mat, sunDirVec) {
    if (!mat || !mat.isMeshStandardMaterial) return;
    mat.roughness = Math.max(0.72, mat.roughness || 0.84);
    mat.metalness = Math.min(0.10, mat.metalness || 0.0);
    const uObj = {
      uTimeSec: { value: 8.0 },
      uSunDir:  { value: sunDirVec.clone() }
    };
    kitUniformsList.push(uObj);
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uEchoTimeSec = uObj.uTimeSec;
      shader.uniforms.uEchoSunDir  = uObj.uSunDir;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vEchoWorldPos;\nvarying vec3 vEchoWorldNormal;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvEchoWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvEchoWorldNormal = normalize(mat3(modelMatrix) * objectNormal);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uEchoTimeSec;\nuniform vec3 uEchoSunDir;\nvarying vec3 vEchoWorldPos;\nvarying vec3 vEchoWorldNormal;\n${ECHO_CLOUD_COOKIE_GLSL}`)
        .replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          vec3 echoCookie = evalEchoCloudCookie(vEchoWorldPos, uEchoSunDir, uEchoTimeSec);
          reflectedLight.directDiffuse *= echoCookie;
          reflectedLight.directSpecular *= echoCookie;
          float echoVis = clamp(echoCookie.r * 0.85 + 0.15, 0.0, 1.0);
          reflectedLight.indirectDiffuse = evalEchoSkyResponse(reflectedLight.indirectDiffuse, echoVis);
        `);
    };
    mat.needsUpdate = true;
  }

  function setupPostProcessing(sunDirVec) {
    const isGL2 = renderer.capabilities.isWebGL2;
    const rtType = isGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const depthTex = new THREE.DepthTexture(VW, VH);
    depthTex.type = isGL2 ? THREE.UnsignedIntType : THREE.UnsignedShortType;
    hdrRT = new THREE.WebGLRenderTarget(VW, VH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: rtType,
      depthTexture: depthTex,
      depthBuffer: true
    });
    const bw = Math.floor(VW / 4), bh = Math.floor(VH / 4);
    bloomRT1 = new THREE.WebGLRenderTarget(bw, bh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: rtType });
    bloomRT2 = new THREE.WebGLRenderTarget(bw, bh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: rtType });

    postScene = new THREE.Scene();
    postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    bloomPrefilterMat = new THREE.ShaderMaterial({
      uniforms: { tScene: { value: hdrRT.texture }, uThreshold: { value: 0.88 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: `
        uniform sampler2D tScene; uniform float uThreshold; varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tScene, vUv).rgb;
          float br = max(max(c.r, c.g), c.b);
          float soft = clamp((br - uThreshold + 0.25) / 0.5, 0.0, 1.0);
          float contrib = max(br - uThreshold, 0.0) + soft * soft * 0.12;
          gl_FragColor = vec4(c * (contrib / max(br, 0.0001)), 1.0);
        }
      `,
      depthTest: false, depthWrite: false
    });

    bloomBlurMat = new THREE.ShaderMaterial({
      uniforms: { tInput: { value: null }, uDir: { value: new THREE.Vector2(1 / bw, 0) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: `
        uniform sampler2D tInput; uniform vec2 uDir; varying vec2 vUv;
        void main() {
          vec3 acc = texture2D(tInput, vUv).rgb * 0.227027;
          acc += (texture2D(tInput, vUv + uDir * 1.3846).rgb + texture2D(tInput, vUv - uDir * 1.3846).rgb) * 0.316216;
          acc += (texture2D(tInput, vUv + uDir * 3.2307).rgb + texture2D(tInput, vUv - uDir * 3.2307).rgb) * 0.070270;
          gl_FragColor = vec4(acc, 1.0);
        }
      `,
      depthTest: false, depthWrite: false
    });

    compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: hdrRT.texture },
        tDepth: { value: depthTex },
        tBloom: { value: bloomRT2.texture },
        uTexel: { value: new THREE.Vector2(1 / VW, 1 / VH) },
        uNear:  { value: 0.5 },
        uFar:   { value: 80.0 },
        uFocusDist: { value: 20.5 },
        uFocusY:    { value: 0.48 },
        uSunDir:    { value: sunDirVec.clone() },
        uRaw:       { value: 0.0 },
        uDofAmt:    { value: 0.0 },
        uHazeAmt:   { value: 0.0 }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: `
        #include <packing>
        uniform sampler2D tScene, tDepth, tBloom;
        uniform vec2 uTexel;
        uniform float uNear, uFar, uFocusDist, uFocusY, uRaw, uDofAmt, uHazeAmt;
        uniform vec3 uSunDir;
        varying vec2 vUv;

        float readEyeDepth(vec2 uv) {
          float z = texture2D(tDepth, uv).x;
          return -perspectiveDepthToViewZ(z, uNear, uFar);
        }
        vec3 acesFilm(vec3 x) {
          return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
        }
        void main() {
          if (uRaw > 0.5) {
            // Ungraded stage feed: display-referred, straight out of the scene buffer
            gl_FragColor = vec4(pow(clamp(texture2D(tScene, vUv).rgb, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
            return;
          }
          float eyeZ = readEyeDepth(vUv);

          // 1) True 24-tap Golden-Angle Vogel Disk Bokeh DOF + Tilt-Shift (EchoTiltShift.shader + EchoDof.cs)
          float relErr = abs(eyeZ - uFocusDist) / max(uFocusDist, 1.0);
          float depthBlur = smoothstep(0.08, 0.34, relErr);
          float dy = vUv.y - uFocusY;
          float tiltBlur = clamp((abs(dy) - 0.14) / 0.38, 0.0, 1.0);
          tiltBlur = tiltBlur * tiltBlur * (3.0 - 2.0 * tiltBlur);
          tiltBlur = dy < 0.0 ? clamp(tiltBlur * 1.20, 0.0, 1.0) : tiltBlur * 1.05;
          float coc = max(depthBlur * 0.90, tiltBlur * 0.85);
          float radiusPx = coc * 9.0 * uDofAmt;

          vec3 col = vec3(0.0);
          if (radiusPx < 0.35) {
            col = texture2D(tScene, vUv).rgb;
          } else {
            for (int k = 0; k < 24; k++) {
              float fk = float(k);
              float a = fk * 2.39996;
              float rr = sqrt((fk + 0.5) / 24.0);
              vec2 off = vec2(cos(a), sin(a)) * rr * radiusPx * uTexel;
              col += texture2D(tScene, clamp(vUv + off, vec2(0.001), vec2(0.999))).rgb;
            }
            col /= 24.0;
          }

          // 2) EchoHaze / EchoDayNightProfile Aerial Perspective
          float hazeDist = max(0.0, eyeZ - 19.5);
          float hazeAmt = clamp((1.0 - exp(-hazeDist * 0.042)) * 0.42, 0.0, 0.44) * uHazeAmt;
          vec3 aerialCool = vec3(0.17, 0.21, 0.29);
          vec3 aerialWarm = vec3(0.38, 0.31, 0.20);
          vec3 hazeCol = mix(aerialWarm, aerialCool, smoothstep(0.35, 0.88, vUv.y));
          col = mix(col, hazeCol, hazeAmt);

          // 3) Additive Warm Bloom (EchoDayNightProfile Day: intensity=0.42, tint=(1.0, 0.95, 0.84))
          vec3 bloom = texture2D(tBloom, vUv).rgb;
          col += bloom * 0.30 * vec3(1.0, 0.93, 0.80);

          // 4) PcgCinemaProfile Color Grading: PostExposure (+0.52) -> ACES -> SplitToning -> Contrast -> Saturation -> Vignette
          // Soft shoulder + display encode: material tones stay true (pure ACES crushes the dark greens)
          col = col / (1.0 + 0.30 * max(col, vec3(0.0)));
          col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));

          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float hiW = smoothstep(0.22, 0.82, luma - 0.04);
          vec3 shTint = vec3(0.89, 0.96, 1.07);
          vec3 hiTint = vec3(1.11, 1.02, 0.87);
          col *= mix(shTint, hiTint, hiW);

          col = clamp((col - 0.5) * 1.08 + 0.5, 0.0, 1.0);
          float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = clamp(mix(vec3(l2), col, 1.05), 0.0, 1.0);

          vec2 vc = (vUv - 0.5) * vec2(1.16, 1.0);
          float vDist = length(vc);
          float vig = 1.0 - smoothstep(0.40, 0.98, vDist) * 0.26;
          col *= vig;

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `,
      depthTest: false, depthWrite: false
    });

    quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), compositeMat);
    postScene.add(quadMesh);
  }

  function init() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      if (typeof THREE === 'undefined' || typeof THREE.GLTFLoader === 'undefined' || typeof document === 'undefined') {
        state = 'failed';
        return false;
      }
      state = 'loading';
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
        renderer.setSize(VW, VH, false);
        renderer.setPixelRatio(1);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputEncoding = THREE.LinearEncoding;
        renderer.toneMapping = THREE.NoToneMapping;

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x1b241c);

        camera = new THREE.PerspectiveCamera(22, VW / VH, 0.5, 80);

        // Exact EchoDayNightProfile 12:00 Day Sun: Euler(37 deg, 44 deg, 0)
        const pitchRad = 28 * Math.PI / 180;
        const yawRad   = -84 * Math.PI / 180;
        const sunDirVec = new THREE.Vector3(
          Math.cos(pitchRad) * Math.sin(yawRad),
          Math.sin(pitchRad),
          Math.cos(pitchRad) * Math.cos(yawRad)
        ).normalize();

        sunLight = new THREE.DirectionalLight(0xffd8a2, 6.6);
        sunLight.position.copy(sunDirVec).multiplyScalar(22);
        sunLight.castShadow = false;
        sunLight.shadow.mapSize.set(2048, 2048);
        sunLight.shadow.camera.near = 2;
        sunLight.shadow.camera.far = 52;
        sunLight.shadow.camera.left = -12;
        sunLight.shadow.camera.right = 12;
        sunLight.shadow.camera.top = 12;
        sunLight.shadow.camera.bottom = -12;
        sunLight.shadow.bias = -0.0005;
        sunLight.shadow.normalBias = 0.025;
        scene.add(sunLight);

        scene.add(new THREE.HemisphereLight(0x4a6898, 0x241d17, 0.42));

        fireLight = new THREE.PointLight(0xff8e2e, 2.8, 8.5, 1.7);
        fireLight.position.set(firePos[0], firePos[1] + 0.38, firePos[2]);
        scene.add(fireLight);

        const waitImg = (im) => new Promise(res => {
          if (!im || (im.complete && im.naturalWidth)) return res();
          im.onload = () => res(); im.onerror = () => res();
          setTimeout(res, 600);
        });
        await Promise.all(['grass', 'dirt', 'stone', 'sand', 'stoneNormal'].map(k => waitImg(IMG_MAP[k])));

        const texGrass = makeCanvasTex(IMG_MAP.grass, false);
        const texDirt  = makeCanvasTex(IMG_MAP.dirt,  false);
        const texStone = makeCanvasTex(IMG_MAP.stone, false);
        const texSand  = makeCanvasTex(IMG_MAP.sand,  false);
        const normGrass = makeNormalFromAlbedo(IMG_MAP.grass, 1.7);
        const normDirt  = makeNormalFromAlbedo(IMG_MAP.dirt,  2.2);
        const normStone = (IMG_MAP.stoneNormal && IMG_MAP.stoneNormal.complete && IMG_MAP.stoneNormal.naturalWidth)
          ? makeCanvasTex(IMG_MAP.stoneNormal, true)
          : makeNormalFromAlbedo(IMG_MAP.stone, 2.4);
        const normSand  = makeNormalFromAlbedo(IMG_MAP.sand,  1.4);

        // 1) Sculpted Valley Terrain with exact EchoTerraceSplatLit shader
        const terrain = buildTerrainMesh(texGrass, texDirt, texStone, texSand, normGrass, normDirt, normStone, normSand, sunDirVec);
        scene.add(terrain);

        // 2) Props are not part of the pipeline plate: no GLB loading
        const wellGltf = null, fireGltf = null, rockKitGltf = null;

        const prepModel = (root) => {
          root.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
              if (o.material) {
                if (Array.isArray(o.material)) o.material.forEach(m => injectEchoKitLit(m, sunDirVec));
                else injectEchoKitLit(o.material, sunDirVec);
              }
            }
          });
        };

        if (wellGltf) {
          prepModel(wellGltf);
          const wy = evalTerrain(-2.55, -0.65).y;
          wellGltf.position.set(-2.55, wy + 0.24, -0.65);
          wellGltf.rotation.y = 0.44;
          wellGltf.scale.setScalar(0.95);
          scene.add(wellGltf);
        }

        if (fireGltf) {
          prepModel(fireGltf);
          const fy = evalTerrain(firePos[0], firePos[2]).y;
          firePos[1] = fy + 0.04;
          fireGltf.position.set(firePos[0], firePos[1], firePos[2]);
          fireGltf.rotation.y = -0.35;
          fireGltf.scale.setScalar(1.08);
          scene.add(fireGltf);
          fireLight.position.set(firePos[0], firePos[1] + 0.45, firePos[2]);
          terrainUniforms.uFirePos.value.set(firePos[0], firePos[1] + 0.38, firePos[2]);
        }

        // Real Unity mossy_rock_kit_13pcs_low_512px.glb — exact node names + auto-recentered bounding boxes!
        if (rockKitGltf) {
          const rockMap = {};
          rockKitGltf.traverse((o) => {
            if (o.name && o.name.startsWith('Rock_')) rockMap[o.name] = o;
          });
          const placements = [
            { name: 'Rock_13_HeroOutcrop',  x: -0.4,  z: -2.9, s: 1.65, ry:  0.18 },
            { name: 'Rock_01_CliffBoulder', x:  2.1,  z: -2.8, s: 1.55, ry: -0.40 },
            { name: 'Rock_03_TwinPeakCrag', x: -3.2,  z: -2.7, s: 1.48, ry:  0.62 },
            { name: 'Rock_04_SlantedRidge', x:  4.3,  z: -3.0, s: 1.45, ry: -0.78 },
            { name: 'Rock_06_JaggedCluster',x: -5.2,  z: -2.3, s: 1.38, ry:  0.95 },
            { name: 'Rock_11_SteppedSlab',  x:  0.8,  z: -3.4, s: 1.40, ry: -0.15 },
            { name: 'Rock_12_TriBoulder',   x:  3.4,  z: -1.6, s: 1.05, ry: -0.35 },
            { name: 'Rock_02_MossyCompact', x: -1.3,  z: -1.9, s: 0.88, ry:  0.55 },
            { name: 'Rock_07_BoulderPair',  x:  2.6,  z:  1.8, s: 0.78, ry:  0.90 },
            { name: 'Rock_09_SteppingStone',x: -1.4,  z:  2.1, s: 0.72, ry: -1.10 },
            { name: 'Rock_10_SlabCluster',  x:  4.6,  z:  2.4, s: 1.05, ry:  0.48 },
            { name: 'Rock_05_SmallChunk',   x: -4.2,  z:  2.6, s: 1.15, ry: -0.75 },
            { name: 'Rock_08_SmallSlab',    x:  3.6,  z:  3.6, s: 1.25, ry:  1.15 },
            { name: 'Rock_01_CliffBoulder', x: -1.8,  z: -3.5, s: 1.75, ry:  0.90 },
            { name: 'Rock_13_HeroOutcrop',  x:  3.2,  z: -3.7, s: 1.70, ry: -1.10 }
          ];
          for (const pl of placements) {
            const proto = rockMap[pl.name];
            if (!proto) continue;
            const clone = proto.clone(true);
            clone.traverse((o) => {
              if (o.isMesh && o.material) o.material = o.material.clone();
            });
            // Auto-recenter each rock from its kit offset to local (0, bottom=0, 0)
            clone.position.set(0, 0, 0);
            clone.rotation.set(0, 0, 0);
            clone.scale.set(1, 1, 1);
            clone.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(clone);
            const ctr = box.getCenter(new THREE.Vector3());
            const holder = new THREE.Group();
            clone.position.set(-ctr.x, -box.min.y, -ctr.z);
            holder.add(clone);
            prepModel(holder);
            const ryH = evalTerrain(pl.x, pl.z).y;
            holder.position.set(pl.x, ryH - 0.14, pl.z);
            holder.rotation.set(0, pl.ry, 0);
            holder.scale.setScalar(pl.s);
            scene.add(holder);
          }
        }


        // 4) Warm HDR Campfire Embers
        const eCount = 34;
        const ePos = new Float32Array(eCount * 3);
        emberBase = [];
        for (let i = 0; i < eCount; i++) {
          const ang = (i / eCount) * Math.PI * 2;
          const rad = 0.05 + (i % 6) * 0.055;
          emberBase.push({ x: Math.cos(ang) * rad, z: Math.sin(ang) * rad, phase: i * 0.37, speed: 0.55 + (i % 5) * 0.14 });
          ePos[i * 3] = firePos[0]; ePos[i * 3 + 1] = firePos[1]; ePos[i * 3 + 2] = firePos[2];
        }
        const eGeo = new THREE.BufferGeometry();
        eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
        const eMat = new THREE.PointsMaterial({ color: 0xffd27a, size: 0.095, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
        embers = new THREE.Points(eGeo, eMat);
        embers.visible = false;

        // 5) 3-Pass WebGL Post-Processing (EchoHaze + Vogel Bokeh DOF + Bloom + ACES + SplitToning)
        setupPostProcessing(sunDirVec);

        // 6) Pipeline reveal: bake the six pipeline stages of the fixed plate camera
        bakeRevealLayers();

        state = 'ready';
        return true;
      } catch (e) {
        state = 'failed';
        return false;
      }
    })();
    return initPromise;
  }

  // ===== Pipeline reveal: six baked stages of ONE fixed plate camera =====
  const PLATE_CAM = { pos: [0.35, 5.8, 6.3], look: [0.15, 0.0, 0.05], fov: 30 };
  const STAGE_COUNT = 6;
  // [startLt, endLt, toStage] in seconds since 26.05
  const REVEAL_WIPES = [[1.30, 2.15, 1], [2.45, 3.40, 2], [3.70, 4.65, 3], [4.95, 5.95, 4], [6.30, 7.40, 5]];
  let layers = null, layerCtx = null, compCanvas = null, compCtx = null, scratchCanvas = null, scratchCtx = null;
  let revealReady = false;

  function rvEase(x) { x = Math.max(0, Math.min(1, x)); return x * x * x * (x * (-15 + 6 * x) + 10); }

  function bakeRevealLayers() {
    layers = []; layerCtx = [];
    for (let i = 0; i < STAGE_COUNT; i++) {
      const layerCv = document.createElement('canvas');
      layerCv.width = VW; layerCv.height = VH;
      layers.push(layerCv); layerCtx.push(layerCv.getContext('2d'));
    }
    compCanvas = document.createElement('canvas'); compCanvas.width = VW; compCanvas.height = VH;
    compCtx = compCanvas.getContext('2d');
    scratchCanvas = document.createElement('canvas'); scratchCanvas.width = VW; scratchCanvas.height = VH;
    scratchCtx = scratchCanvas.getContext('2d');

    // Fixed plate camera: looks down on the clearing, no sky, no horizon
    camera.fov = PLATE_CAM.fov;
    camera.updateProjectionMatrix();
    camera.position.set(PLATE_CAM.pos[0], PLATE_CAM.pos[1], PLATE_CAM.pos[2]);
    const look = new THREE.Vector3(PLATE_CAM.look[0], PLATE_CAM.look[1], PLATE_CAM.look[2]);
    camera.lookAt(look);

    // Golden-hour key light raking in from the left
    const sd = new THREE.Vector3(-0.8784, 0.4695, 0.0923).normalize();
    sunLight.position.copy(sd).multiplyScalar(22);
    sunLight.intensity = 6.6;
    sunLight.color.setRGB(1.0, 0.847, 0.635);
    terrainUniforms.uSunDir.value.copy(sd);
    terrainUniforms.uSunColor.value.setRGB(1.0, 0.847, 0.635);
    terrainUniforms.uSunIntensity.value = 6.6;
    terrainUniforms.uTimeSec.value = 9.0;
    compositeMat.uniforms.uFocusDist.value = camera.position.distanceTo(look);

    for (let i = 0; i < STAGE_COUNT; i++) {
      terrainUniforms.uStage.value = i;
      compositeMat.uniforms.uRaw.value = i < STAGE_COUNT - 1 ? 1.0 : 0.0;
      compositeMat.uniforms.uDofAmt.value = 0.0;
      compositeMat.uniforms.uHazeAmt.value = 0.0;

      renderer.setRenderTarget(hdrRT);
      renderer.render(scene, camera);

      quadMesh.material = bloomPrefilterMat;
      renderer.setRenderTarget(bloomRT1);
      renderer.render(postScene, postCam);
      const bw = bloomRT1.width, bh = bloomRT1.height;
      quadMesh.material = bloomBlurMat;
      bloomBlurMat.uniforms.tInput.value = bloomRT1.texture;
      bloomBlurMat.uniforms.uDir.value.set(1.6 / bw, 0);
      renderer.setRenderTarget(bloomRT2);
      renderer.render(postScene, postCam);
      bloomBlurMat.uniforms.tInput.value = bloomRT2.texture;
      bloomBlurMat.uniforms.uDir.value.set(0, 1.6 / bh);
      renderer.setRenderTarget(bloomRT1);
      renderer.render(postScene, postCam);
      bloomBlurMat.uniforms.tInput.value = bloomRT1.texture;
      bloomBlurMat.uniforms.uDir.value.set(1.2 / bw, 0);
      renderer.setRenderTarget(bloomRT2);
      renderer.render(postScene, postCam);

      quadMesh.material = compositeMat;
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);

      layerCtx[i].drawImage(renderer.domElement, 0, 0);
    }
    revealReady = true;
  }

  function reveal(t) {
    const lt = t - 26.05;
    let base = 0, next = -1, u = 0;
    for (let i = 0; i < REVEAL_WIPES.length; i++) {
      const w = REVEAL_WIPES[i];
      if (lt >= w[0] && lt < w[1]) { base = w[2] - 1; next = w[2]; u = rvEase((lt - w[0]) / (w[1] - w[0])); break; }
      if (lt >= w[1]) base = w[2];
    }
    const edge = next >= 0 ? (u * (VW + 160) - 80) / VW : -1;
    return { base: base, next: next, u: u, edge: edge, cur: next >= 0 ? next : base };
  }

  function render(t) {
    if (state !== 'ready' || !revealReady) return null;
    const rv = reveal(t);
    compCtx.globalCompositeOperation = 'source-over';
    compCtx.drawImage(layers[rv.base], 0, 0);
    if (rv.next >= 0) {
      scratchCtx.globalCompositeOperation = 'source-over';
      scratchCtx.clearRect(0, 0, VW, VH);
      scratchCtx.drawImage(layers[rv.next], 0, 0);
      const x = rv.u * (VW + 160) - 80;
      scratchCtx.globalCompositeOperation = 'destination-in';
      const g = scratchCtx.createLinearGradient(x - 80, 0, x + 80, 0);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      scratchCtx.fillStyle = g;
      scratchCtx.fillRect(0, 0, VW, VH);
      scratchCtx.globalCompositeOperation = 'source-over';
      compCtx.drawImage(scratchCanvas, 0, 0);
    }
    return compCanvas;
  }

  return { init, render, reveal };
})();
async function initContent() {
  if (typeof HD2D_SCENE !== 'undefined' && HD2D_SCENE.init) {
    await HD2D_SCENE.init();
  }
}

// Real-time Normal-Map Typography Engine for Shot 4 ("法线打光"):
// Renders bold beveled glyphs into a true tangent-space OpenGL +Y Up normal map (lavender/cyan/magenta bevels),
// then sweeps a live point light across the letters so they transform from raw Normal Map -> 3D lit embossed type!
const TEXT_NORMAL = (() => {
  const W_TN = 288, H_TN = 156;
  let built = false, nxArr = null, nyArr = null, nzArr = null, maskArr = null, activeIdx = null;
  const outCv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  let outCtx = null, outImg = null;
  if (outCv) { outCv.width = W_TN; outCv.height = H_TN; outCtx = outCv.getContext('2d'); }

  function build() {
    if (built) return true;
    if (!outCtx) return false;
    const tmp = document.createElement('canvas');
    tmp.width = W_TN; tmp.height = H_TN;
    const tc = tmp.getContext('2d');
    tc.clearRect(0, 0, W_TN, H_TN);
    const font = SERIF_ART['700'];
    const sz = 114;
    const m = serifMetrics('打光', sz, 700);
    tc.save();
    tc.fillStyle = 'rgb(255,255,255)';
    tc.translate(W_TN * 0.5 - m.width * 0.5, H_TN * 0.5 + m.actualBoundingBoxAscent * 0.42);
    for (const ch of '打光') {
      const g = font.glyphs[ch];
      if (g && g[0]) {
        tc.save();
        tc.scale(sz / font.units, -sz / font.units);
        tc.fill(new Path2D(g[0]));
        tc.restore();
      }
      tc.translate((g ? g[1] : 0.6) * sz, 0);
    }
    tc.restore();

    const raw = tc.getImageData(0, 0, W_TN, H_TN).data;
    const N = W_TN * H_TN;
    maskArr = new Float32Array(N);
    let h = new Float32Array(N);
    let tmpH = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const m = raw[i * 4 + 3] / 255;
      maskArr[i] = m;
      h[i] = m;
    }

    // 3-pass separable box blur (radius 2) to sculpt smooth 3D chiseled stroke bevels
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < H_TN; y++) {
        const row = y * W_TN;
        for (let x = 0; x < W_TN; x++) {
          let sum = 0, cnt = 0;
          for (let dx = -2; dx <= 2; dx++) {
            const xx = x + dx;
            if (xx >= 0 && xx < W_TN) { sum += h[row + xx]; cnt++; }
          }
          tmpH[row + x] = sum / cnt;
        }
      }
      for (let y = 0; y < H_TN; y++) {
        for (let x = 0; x < W_TN; x++) {
          let sum = 0, cnt = 0;
          for (let dy = -2; dy <= 2; dy++) {
            const yy = y + dy;
            if (yy >= 0 && yy < H_TN) { sum += tmpH[yy * W_TN + x]; cnt++; }
          }
          h[y * W_TN + x] = (sum / cnt) * maskArr[y * W_TN + x];
        }
      }
    }

    nxArr = new Float32Array(N);
    nyArr = new Float32Array(N);
    nzArr = new Float32Array(N);
    const act = [];
    const strength = 5.4;
    for (let y = 1; y < H_TN - 1; y++) {
      for (let x = 1; x < W_TN - 1; x++) {
        const idx = y * W_TN + x;
        if (maskArr[idx] < 0.04) continue;
        const gx = (h[idx + 1] - h[idx - 1]) * 0.5;
        const gy = (h[idx + W_TN] - h[idx - W_TN]) * 0.5;
        let nx = -gx * strength;
        let ny =  gy * strength; // OpenGL +Y Up
        let nz = 1.0;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nxArr[idx] = nx * inv;
        nyArr[idx] = ny * inv;
        nzArr[idx] = nz * inv;
        act.push(idx);
      }
    }
    activeIdx = new Int32Array(act);
    outImg = outCtx.createImageData(W_TN, H_TN);
    built = true;
    return true;
  }

  function render(sweep) {
    if (!build()) return null;
    const d = outImg.data;
    const uL = mix(0.06, 0.94, sweep);
    const vL = 0.44;
    const lz = 0.28;
    for (let k = 0; k < activeIdx.length; k++) {
      const idx = activeIdx[k];
      const px = idx % W_TN, py = (idx / W_TN) | 0;
      const u = px / W_TN, v = py / H_TN;
      const nx = nxArr[idx], ny = nyArr[idx], nz = nzArr[idx];

      // 1) Classic Tangent-Space Normal Map RGB (lavender-blue face + cyan/magenta-pink bevels)
      const nr = (nx * 0.5 + 0.5) * 255;
      const ng = (ny * 0.5 + 0.5) * 255;
      const nb = (nz * 0.5 + 0.5) * 255;

      // 2) Real-time 3D Lit Embossed Type from the same normal vectors
      const dx = (uL - u) * (W_TN / H_TN) * 0.55;
      const dy = -(vL - v) * 0.55;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + lz * lz);
      const lx = dx * invLen, ly = dy * invLen, lzn = lz * invLen;
      const ndotl = Math.max(0, nx * lx + ny * ly + nz * lzn);
      const att = 1 / (1 + 1.2 * (dx * dx + dy * dy));
      const hx = lx, hy = ly, hz = lzn + 1;
      const hLen = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
      const spec = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hLen), 16) * 0.65 * att;

      const litR = Math.min(255, 224 * (0.34 + 0.95 * ndotl * att) + 255 * spec);
      const litG = Math.min(255, 242 * (0.40 + 0.95 * ndotl * att) + 255 * spec);
      const litB = Math.min(255, 255 * (0.54 + 0.90 * ndotl * att) + 255 * spec);

      // Left of sweeping light: transitions smoothly from raw Normal Map -> 3D relit embossed text
      // Keep a rich 0.35 normal-map tint even after sweep OR full lit transition so both states read unmistakably!
      const litMix = clamp((uL - u + 0.08) / 0.18) * S(sweep, 0.08, 0.25);
      const p4 = idx * 4;
      d[p4]     = Math.min(255, Math.max(0, mix(nr, litR, litMix)));
      d[p4 + 1] = Math.min(255, Math.max(0, mix(ng, litG, litMix)));
      d[p4 + 2] = Math.min(255, Math.max(0, mix(nb, litB, litMix)));
      d[p4 + 3] = Math.round(maskArr[idx] * 255);
    }
    outCtx.putImageData(outImg, 0, 0);
    return outCv;
  }

  return { render, W: W_TN, H: H_TN };
})();

// Pure cubic Bezier evaluator for graceful asymmetric Disney flight arcs
function bezierPt(p0, c1, c2, p3, u) {
  const m = 1 - u, m2 = m * m, u2 = u * u;
  return [
    m2 * m * p0[0] + 3 * m2 * u * c1[0] + 3 * m * u2 * c2[0] + u2 * u * p3[0],
    m2 * m * p0[1] + 3 * m2 * u * c1[1] + 3 * m * u2 * c2[1] + u2 * u * p3[1]
  ];
}


const ROW_X = [86, 290, 494, 698];

// Beat 2B (9.50 - 14.40): Large 2x2 gacha candidate grid
const B2_POS   = [[264, 186], [504, 186], [264, 404], [504, 404]];
const B2_SZ    = 192;
const B2_KEYS  = ['dirtCand1', 'dirtCand2', 'dirt', 'dirtCand3'];
const B2_NOTES = ['块状生硬', '杂乱过亮', '自然耐看', '斜纹重复'];
// Varied organic launch + arrival timings for the 4 Bezier sparks (Beat 2A orb -> 2x2 grid)
const B2_SPARK_T0  = [9.22, 9.31, 9.26, 9.36];
const B2_SPARK_DUR = [0.54, 0.62, 0.48, 0.58];
const B2_ENTER     = [9.72, 9.89, 9.70, 9.90]; // each dotWave ignites right as its spark lands
const B2_SWEEP     = [10.30, 10.50, 10.38, 10.58];
const B2_SEEDS = [2011, 2089, 2153, 2237];
const B2_WIN   = 2;

// Beat 4B (20.10 - 24.40): Solid left master + 3 right native dotWave async variants
const B4_VAR_X     = [320, 518, 716];
const B4_VAR_KEYS  = ['grass', 'stone', 'sand'];
const B4_VAR_NAMES = ['草地', '石板路', '沙滩'];
// Varied organic launch + arrival timings for the 3 Bezier sparks (DIRECTLY from Beat 3 collapsing orb 480,517!)
const B4_SPARK_T0  = [19.64, 19.73, 19.68];
const B4_SPARK_DUR = [0.52, 0.60, 0.64];
const B4_ENTER     = [20.12, 20.29, 20.28]; // each dotWave ignites right as its spark lands
const B4_SWEEP     = [21.05, 21.85, 21.45]; // async finish order: grass -> sand -> stone
const B4_SEEDS     = [3173, 3251, 3329];

function drawContentRaw(t) {
  // ---------------- 2. Morphing prompt input composer (Beat 2A text-only + Beat 3 ref-locked) ----------------
  element('composer', () => {
    // Beat 2A (6.35 - 9.75): Text-only prompt (showRef: false) right after "抽卡筛选" hero title
    if (t >= 6.35 && t < 9.75) {
      const lt = (t - 6.35) * 1.18;
      const a = ep(t - 6.35, 0.05, 0.22) * (1 - S(t, 9.48, 9.72));
      if (a > 0.005) {
        alpha(a, () => {
          promptInput(480, 548, lt, {
            width: 760,
            prompt: '40×40 俯视像素土地，无缝平铺。',
            model: 'Nano Banana 3',
            showRef: false,
            loop: 5.2,
            seed: 3
          });
        });
      }
    }

    // Beat 3B (15.95 - 20.05): Master-anchored prompt (showRef: true), right after "一母裂变" title card!
    if (t >= 15.95 && t < 20.05) {
      const lt = (t - 15.95) * 1.02;
      const a = ep(t - 15.95, 0.05, 0.24) * (1 - S(t, 19.72, 20.02));
      if (a > 0.005) {
        alpha(a, () => {
          promptInput(480, 548, lt, {
            width: 760,
            prompt: '按母版生成草地、石板与沙滩。',
            model: 'Nano Banana 3',
            refLabel: '母版_土地.png',
            refImage: IMG_MAP.dirt,
            showRef: true,
            loop: 5.2,
            seed: 7
          });
        });
      }
    }
  });

  // ---------------- 3. Continuous Hero Tile Stage (drawn BEFORE dot_loader so native dotWave sweeps cleanly on top) ----------------
  element('tile_stage', () => {
    const clipRounded = (x, y, w, h, r, fn) => clip(x, y, w, h, fn, r);
    const clipCircle = (cx, cy, r, fn) => clip(cx - r, cy - r, r * 2, r * 2, fn, r);
    const tileRadius = (size) => size <= 48 ? Math.max(6, size * 0.20) : Math.min(24, Math.max(16, size * 0.095));

    const drawTileImg = (im, x, y, size, _borderCol, _bw, customR) => {
      const r = customR !== undefined ? customR : tileRadius(size);
      clipRounded(x, y, size, size, r, () => {
        if (im && (im.width > 0 || (im.complete && im.naturalWidth > 0))) {
          image(im, x, y, size, size, false);
        } else {
          rect(x, y, size, size, TOKENS.colors.cobaltStrong || blue);
        }
      });
    };
    const drawTile = (key, x, y, size, borderCol, bw, customR) => drawTileImg(IMG_MAP[key], x, y, size, borderCol, bw, customR);

    const drawTiledPatch = (im, x, y, size, _borderCol, _bw, customR = 24) => {
      const cell = size / 3;
      clipRounded(x, y, size, size, customR, () => {
        if (im && (im.width > 0 || (im.complete && im.naturalWidth > 0))) {
          for (let r = 0; r < 3; r++) {
            for (let col = 0; col < 3; col++) {
              image(im, x + col * cell, y + r * cell, cell, cell, false);
            }
          }
        } else {
          rect(x, y, size, size, TOKENS.colors.cobaltStrong || blue);
        }
      });
    };

    const rowKeys = ['dirt', 'grass', 'stone', 'sand'];
    const rowNames = ['土地', '草地', '石板路', '沙滩'];

    // === Beat 1 (0.00 - 4.60): Cover Result Showcase — Large Organic Jittered 2x2 Rounded Square Texture Swatches ===
    if (t >= 0.04 && t < 4.58) {
      // 4 generous 188x188 rounded square tiles in a naturally jittered 2x2 cluster with organic multi-harmonic drift
      const cards = [
        { key: 'dirt',  name: '土地',   x: 578, y: 282, ang: -5.5, sc0: 1.01, ph: 0.4, tIn: 0.08, tOut: 4.18 },
        { key: 'grass', name: '草地',   x: 792, y: 302, ang:  4.5, sc0: 0.98, ph: 2.1, tIn: 0.16, tOut: 4.10 },
        { key: 'stone', name: '石板路', x: 596, y: 498, ang:  3.6, sc0: 0.99, ph: 3.9, tIn: 0.24, tOut: 4.02 },
        { key: 'sand',  name: '沙滩',   x: 804, y: 512, ang: -4.8, sc0: 1.02, ph: 5.3, tIn: 0.32, tOut: 3.94 }
      ];
      const sz = 188, rCard = 22, cell = sz * 0.5;
      for (let i = 0; i < 4; i++) {
        const C = cards[i];
        const lt = t - C.tIn;
        if (lt < 0) continue;
        const pIn = limitedSpring(lt);
        const pOut = S(t, C.tOut, C.tOut + 0.30);
        const a = ep(lt, 0, 0.20) * (1 - pOut);
        if (a <= 0.01) continue;
        // Organic non-periodic noise-like drift in x, y, and angle
        const driftX = Math.sin(t * 1.45 + C.ph) * 3.8 + Math.cos(t * 2.35 + C.ph * 1.7) * 1.8;
        const driftY = Math.cos(t * 1.62 + C.ph * 1.3) * 4.4 + Math.sin(t * 2.71 + C.ph * 0.8) * 1.9;
        const driftA = Math.sin(t * 1.31 + C.ph * 2.1) * 1.1;
        const outDirX = (i % 2 === 0 ? -1 : 1) * 26;
        const outDirY = (i < 2 ? -1 : 1) * 22;
        const cx = mix(C.x + 28, C.x, clamp(pIn)) + driftX + mix(0, outDirX, pOut);
        const cy = mix(C.y + 34, C.y, clamp(pIn)) + driftY + mix(0, outDirY, pOut);
        const ang = mix(C.ang * 1.7, C.ang, clamp(pIn)) + driftA + mix(0, C.ang * 0.6, pOut);
        const sc = C.sc0 * mix(0.84, 1.0, clamp(pIn, 0, 1.06)) * mix(1.0, 0.90, pOut);
        const im = IMG_MAP[C.key];
        alpha(a, () => {
          withPose({ x: cx, y: cy, angle: ang, scale: sc }, () => {
            const x0 = -sz * 0.5, y0 = -sz * 0.5;
            // Soft rounded drop shadow for layered tactile depth (zero hard border)
            alpha(0.36, () => {
              clipRounded(x0 - 5, y0 + 10, sz, sz, rCard, () => {
                rect(x0 - 5, y0 + 10, sz, sz, TOKENS.colors.ink || blue);
              });
            });
            // Borderless 1:1 square rounded texture swatch with seamless 2x2 pixel ground + compact label bar
            clipRounded(x0, y0, sz, sz, rCard, () => {
              if (im && (im.width > 0 || (im.complete && im.naturalWidth > 0))) {
                for (let r = 0; r < 2; r++) {
                  for (let col = 0; col < 2; col++) {
                    image(im, x0 + col * cell, y0 + r * cell, cell, cell, false);
                  }
                }
              } else {
                rect(x0, y0, sz, sz, TOKENS.colors.cobaltStrong || blue);
              }
              alpha(0.72, () => rect(x0, y0 + sz - 38, sz, 38, TOKENS.colors.ink || blue));
              text(C.name, 0, y0 + sz - 11, 22, paper, 700, 'center');
            });
          });
        });
      }
    }

    // === Beat 2B (10.12 - 14.42): 2x2 Gacha Reveal -> Unhurried Curation with Reasons -> Center Winner ===
    if (t >= 10.12 && t < 14.45) {
      const rejectFade = 1 - S(t, 12.88, 13.30);
      const centerWin = S(t, 12.95, 13.62);
      const flyToChip = 0;
      const chipEnd = 1 - S(t, 14.12, 14.42);

      if (rejectFade > 0.005) {
        const rejTimes = [11.15, 11.65, 0, 12.15];
        for (let i = 0; i < 4; i++) {
          if (i === B2_WIN) continue;
          const sw = S(t, B2_SWEEP[i], B2_SWEEP[i] + 0.65);
          if (sw <= 0.005) continue;
          const rejP = S(t, rejTimes[i], rejTimes[i] + 0.30);
          const noteP = S(t, rejTimes[i] + 0.08, rejTimes[i] + 0.36); // follow-through stagger
          const x = B2_POS[i][0];
          const y = B2_POS[i][1] + mix(0, 10, rejP);
          const sz = B2_SZ;
          const revA = ep(sw, 0.0, 0.35);
          const a = revA * mix(1, 0.20, rejP) * rejectFade;
          alpha(a, () => {
            drawTile(B2_KEYS[i], x, y, sz, rejP > 0.4 ? dim : paper);
          });
          if (rejP > 0.05) {
            alpha(rejP * 0.62 * rejectFade, () => {
              const pad = 64;
              line(x + pad, y + pad, x + sz - pad, y + sz - pad, dim, 3);
              line(x + sz - pad, y + pad, x + pad, y + sz - pad, dim, 3);
            });
          }
          // Rejected reason: clearly subordinate (20px muted dim + slight outward drift)
          if (noteP > 0.05) {
            alpha(noteP * 0.62 * rejectFade, () => {
              const dir = i % 2 === 0 ? -1 : 1;
              const noteX = (i % 2 === 0 ? x - 18 : x + sz + 18) + dir * mix(-8, 0, noteP);
              const align = i % 2 === 0 ? 'right' : 'left';
              text(B2_NOTES[i], noteX, y + sz * 0.5 + 7, 20, dim, 500, align);
            });
          }
        }
      }

      // Curation viewfinder reticle sweeping across 2x2 grid: (0 -> 1 -> 3 -> locks on 2 with pulse)
      if (t >= 10.85 && t < 13.05) {
        const scanIn = S(t, 10.85, 11.05);
        const scanOut = 1 - S(t, 12.82, 13.05);
        const s1 = S(t, 11.22, 11.55);
        const s2 = S(t, 11.72, 12.05);
        const s3 = S(t, 12.22, 12.52);
        let fx = B2_POS[0][0], fy = B2_POS[0][1];
        if (s3 > 0) {
          fx = mix(B2_POS[3][0], B2_POS[B2_WIN][0], s3);
          fy = mix(B2_POS[3][1], B2_POS[B2_WIN][1], s3);
        } else if (s2 > 0) {
          fx = mix(B2_POS[1][0], B2_POS[3][0], s2);
          fy = mix(B2_POS[1][1], B2_POS[3][1], s2);
        } else {
          fx = mix(B2_POS[0][0], B2_POS[1][0], s1);
          fy = mix(B2_POS[0][1], B2_POS[1][1], s1);
        }
        // Subtle anticipation + lock-in clamp pulse when landing on winner
        const lockClamp = t >= 12.48 ? limitedSpring(t - 12.48) : 0;
        const pad = 10 - 4 * clamp(lockClamp), sz = B2_SZ + pad * 2;
        const bx = fx - pad, by = fy - pad, corner = 30;
        alpha(scanIn * scanOut, () => {
          const col = t >= 12.48 ? aqua : paper;
          line(bx, by, bx + corner, by, col, 4); line(bx, by, bx, by + corner, col, 4);
          line(bx + sz - corner, by, bx + sz, by, col, 4); line(bx + sz, by, bx + sz, by + corner, col, 4);
          line(bx, by + sz, bx + corner, by + sz, col, 4); line(bx, by + sz - corner, bx, by + sz, col, 4);
          line(bx + sz - corner, by + sz, bx + sz, by + sz, col, 4); line(bx + sz, by + sz - corner, bx + sz, by + sz, col, 4);
        });
      }

      // Winner candidate -> Disney spring growth into dominant dead-center 356x356 hero + big 2-stroke animated Checkmark (✓)
      const winSw = S(t, B2_SWEEP[B2_WIN], B2_SWEEP[B2_WIN] + 0.65);
      if (winSw > 0.005 && chipEnd > 0.01) {
        const lockSp = t >= 12.46 ? limitedSpring(t - 12.46) : 0;
        // Spring-driven growth to center (overshoots slightly then locks cleanly for strong visual gravity)
        const growSp = t >= 12.88 ? limitedSpring(t - 12.88) : 0;
        const growU = clamp(growSp, 0, 1.08);
        const arcCenterX = 36 * Math.sin(clamp(growSp) * Math.PI);
        const targetSz = 356;
        const sz = mix(B2_SZ + 14 * lockSp, targetSz, growU);
        const targetX = 480 - sz * 0.5;
        const targetY = 370 - sz * 0.5;
        const x = mix(B2_POS[B2_WIN][0] - 7 * lockSp, targetX, clamp(growSp)) + arcCenterX;
        const y = mix(B2_POS[B2_WIN][1] - 7 * lockSp, targetY, clamp(growSp));
        const bw = lockSp > 0.2 ? 4.5 : 2.5;
        const winRev = ep(winSw, 0.0, 0.35);
        const cx = x + sz * 0.5, cy = y + sz * 0.5;

        const tileOut = S(t, 14.08, 14.40);
        const tileOutDx = mix(0, -18, tileOut);
        const tileOutDy = mix(0, 12, tileOut);
        alpha(winRev * (1 - tileOut), () => {
          // 1) Hero winning tile exits LAST (gliding gently down-left)
          drawTile('dirt', x + tileOutDx, y + tileOutDy, sz, lockSp > 0.2 ? aqua : paper, bw);
        });

        alpha(winRev, () => {
          // 2) Outer heroic lock-in corner brackets peel out BEFORE the tile (13.94..14.20)
          const brkOut = S(t, 13.94, 14.20);
          const brkA = ep(t, 13.06, 13.34) * (1 - brkOut);
          if (brkA > 0.01) {
            const bSp = limitedSpring(t - 13.06);
            const pad = mix(34, 14, clamp(bSp)) + mix(0, 18, brkOut);
            const bx = x - pad, by = y - pad, bsz = sz + pad * 2, cn = 34;
            alpha(brkA * 0.92, () => {
              line(bx, by, bx + cn, by, paper, 4); line(bx, by, bx, by + cn, paper, 4);
              line(bx + bsz - cn, by, bx + bsz, by, paper, 4); line(bx + bsz, by, bx + bsz, by + cn, paper, 4);
              line(bx, by + bsz, bx + cn, by + bsz, paper, 4); line(bx, by + bsz - cn, bx, by + bsz, paper, 4);
              line(bx + bsz - cn, by + bsz, bx + bsz, by + bsz, paper, 4); line(bx + bsz, by + bsz - cn, bx + bsz, by + bsz, paper, 4);
            });
          }

          // 3) Pure clean muted-green Checkmark (✓) exits FIRST (13.84..14.08)
          const chkOut = S(t, 13.84, 14.08);
          if (t >= 13.22 && chkOut < 0.995) {
            const checkGreen = 'rgb(108, 206, 156)';
            const dxOut = mix(0, 18, chkOut);
            const p0x = 712 + dxOut, p0y = 374;
            const p1x = 756 + dxOut, p1y = 418;
            const p2x = 846 + dxOut, p2y = 312;

            const s1 = ease(clamp((t - 13.24) / 0.18));
            const s2 = out(clamp((t - 13.40) / 0.28));

            alpha(1 - chkOut, () => {
              if (s1 > 0.01) {
                const x1 = mix(p0x, p1x, s1), y1 = mix(p0y, p1y, s1);
                line(p0x, p0y, x1, y1, checkGreen, 14);
                circ(p0x, p0y, 7, checkGreen);
                circ(x1, y1, 7, checkGreen);
              }
              if (s2 > 0.01) {
                const x2 = mix(p1x, p2x, s2), y2 = mix(p1y, p2y, s2);
                line(p1x, p1y, x2, y2, checkGreen, 14);
                circ(p1x, p1y, 7, checkGreen);
                circ(x2, y2, 7, checkGreen);
              }
            });
          }

          // HERO WINNER CALLOUT before centering (12.48..13.06)
          const winLblA = ep(t, 12.48, 12.74) * (1 - S(t, 12.92, 13.14));
          if (winLblA > 0.01) {
            const spPop = limitedSpring(t - 12.48);
            const lx = x - 22 - mix(18, 0, spPop);
            const ly = y + sz * 0.5 - 6;
            const ulW = mix(0, 146, clamp(spPop));
            alpha(winLblA, () => {
              text('自然耐看', lx, ly + 10, 36, aqua, 700, 'right');
              line(lx - ulW, ly + 26, lx, ly + 26, paper, 3.5);
            });
          }

          // Hero "定稿" typographic emphasis right beneath centered winner (exits asynchronously before tile)
          const callOut = S(t, 13.92, 14.18);
          const heroCalloutA = ep(t, 13.28, 13.52) * (1 - callOut);
          if (heroCalloutA > 0.01) {
            const hSp = limitedSpring(t - 13.28);
            const scPop = mix(0.84, 1.0, clamp(hSp, 0, 1.08));
            const ly = 370 + targetSz * 0.5 + 58 + mix(14, 0, clamp(hSp)) + mix(0, 10, callOut);
            alpha(heroCalloutA, () => {
              text('母版', 420, ly - 4, 28, paper, 700, 'right');
              withPose({ x: 504, y: ly - 16, scale: scPop }, () => {
                text('定稿', 0, 18, 56, aqua, 700, 'center');
              });
            });
          }
        });
      }
    }

    // === Beat 3B Chip Fly-In (15.98 - 17.15): Master Dirt arcs gracefully into promptInput ref chip (133, 391, 36) ===
    if (t >= 15.96 && t < 17.20) {
      const flyIn = S(t, 16.02, 17.00);
      const aIn = ep(t, 15.96, 16.22) * (1 - S(t, 16.96, 17.18));
      if (aIn > 0.01) {
        const arcY = -44 * Math.sin(flyIn * Math.PI);
        const fx = mix(360, 133, flyIn);
        const fy = mix(240, 391, flyIn) + arcY;
        const fsz = mix(240, 36, flyIn);
        alpha(aIn, () => drawTile('dirt', fx, fy, fsz, aqua, 3));
      }
    }

    // === Beat 3B -> Beat 4 Continuous Handoff + Asynchronous Staggered Exit ===
    if (t >= 18.88 && t < 24.55) {
      const liftOut = S(t, 18.92, 20.12);
      const mA = ep(t, 18.88, 19.12);
      const mOut = S(t, 23.74, 24.06);
      if (mA * (1 - mOut) > 0.01) {
        const arcLiftY = -28 * Math.sin(liftOut * Math.PI);
        const mx = mix(133, 68, liftOut) - mix(0, 20, mOut);
        const my = mix(391, 258, liftOut) + arcLiftY;
        const msz = mix(36, 216, liftOut);
        const mlLag = mix(12, 0, ep(t, 20.08, 20.44));
        alpha(mA * (1 - mOut), () => {
          drawTile('dirt', mx, my, msz, aqua, mix(2.0, 3.5, liftOut));
        });
        const mlOut = S(t, 23.62, 23.86);
        const mlA = S(t, 20.08, 20.44) * (1 - mlOut);
        if (mlA > 0.01) alpha(mlA, () => text('母版', mx + msz * 0.5, my + msz + 36 + mlLag + mix(0, 8, mlOut), 26, aqua, 700, 'center'));
      }

      // 3 variants exit asynchronously: grass (23.82) -> sand (23.92) -> stone (24.06, last as bridge to Beat 5)
      const vOutT = [23.82, 24.06, 23.92];
      for (let i = 0; i < 3; i++) {
        const sw = S(t, B4_SWEEP[i], B4_SWEEP[i] + 0.85);
        if (sw <= 0.005) continue;
        const vOut = S(t, vOutT[i], vOutT[i] + 0.30);
        if (vOut >= 0.995) continue;
        const x = B4_VAR_X[i], y = 276 + mix(0, 14, vOut), sz = 180;
        const borderCol = i === 1 && t > 23.4 ? aqua : paper;
        const varRev = ep(sw, 0.0, 0.35);
        alpha(varRev * (1 - vOut), () => {
          drawTile(B4_VAR_KEYS[i], x, y, sz, borderCol);
        });
        const lblOut = S(t, vOutT[i] - 0.14, vOutT[i] + 0.08);
        const lblA = S(t, B4_SWEEP[i] + 0.48, B4_SWEEP[i] + 0.85) * (1 - lblOut);
        if (lblA > 0.01) {
          alpha(lblA, () => text(B4_VAR_NAMES[i], x + sz * 0.5, 276 + sz + 36 + mix(0, 8, lblOut), 26, paper, 700, 'center'));
        }
      }
    }

    // === Beat 5B & Beat 6 (26.05 - 36.20): Pipeline reveal plate — six baked stages wipe on one by one ===
    if (t >= 26.05) {
      const vx = 58, vy = 152, vw = 844, vh = 476, vr = 22;
      const inSp = limitedSpring(t - 26.05);
      const vA = ep(t, 26.05, 26.32);
      const dyIn = mix(34, 0, clamp(inSp));
      const scIn = mix(0.93, 1.0, clamp(inSp, 0, 1.04));

      const out3d = HD2D_SCENE.render(t);
      const rv = HD2D_SCENE.reveal(t);
      const curStage = rv.cur;
      const LABELS = [
        ['01', '重复平铺', 'REPEAT TILING'],
        ['02', '打乱平铺', 'STOCHASTIC TILING'],
        ['03', '草 · 土 · 石 · 沙', 'SPLAT BLENDING'],
        ['04', '法线', 'NORMAL MAP'],
        ['05', '法线打光', 'NORMAL LIGHTING'],
        ['06', '成图', 'FINAL GRADE']
      ];
      const LABEL_T = [
        [26.26, 27.62],
        [27.60, 28.84],
        [28.75, 30.09],
        [30.00, 31.34],
        [31.25, 32.69],
        [32.60, 99.0]
      ];
      // closing hold: gentle push-in once the last wipe lands
      const zu = ease(clamp((t - 33.45) / 2.75));
      const zs = 1 + 0.045 * zu;

      alpha(vA, () => {
        withPose({ x: vx + vw * 0.5, y: vy + vh * 0.5 + dyIn, angle: 0, scale: scIn }, () => {
          const x0 = -vw * 0.5, y0 = -vh * 0.5;
          alpha(0.42, () => {
            clipRounded(x0, y0 + 12, vw, vh, vr, () => rect(x0, y0 + 12, vw, vh, TOKENS.colors.ink || blue));
          });
          clipRounded(x0, y0, vw, vh, vr, () => {
            if (out3d) {
              // plate with slow push-in
              const dw = vw * zs, dh = vh * zs;
              image(out3d, x0 - (dw - vw) * 0.5, y0 - (dh - vh) * 0.5, dw, dh, true);

              // slim scan line riding the wipe edge (1.5px hairline + faint 20px aura in stepped bands)
              if (rv.next >= 0) {
                const bx = x0 + rv.edge * vw;
                for (let k = 1; k <= 3; k++) {
                  const wBand = k * 4;
                  alpha(0.18 * (1 - (k - 1) / 3), () => rect(bx - wBand, y0, wBand * 2, vh, 'rgb(255,242,214)'));
                }
                rect(bx - 0.75, y0, 1.5, vh, 'rgba(255,250,236,0.82)');
              }

              // stage chip (bottom-left)
              const win = LABEL_T[curStage];
              const labelA = S(t, win[0], win[0] + 0.22) * (1 - S(t, win[1], win[1] + 0.2));
              if (labelA > 0.01) {
                const L = LABELS[curStage];
                alpha(labelA, () => {
                  const numW = serifMetrics(L[0], 19, 700).width;
                  const cnW = serifMetrics(L[1], 22, 700).width;
                  const enW = serifMetrics(L[2], 19, 700).width;
                  const padL = 16, gap1 = 12, gap2 = 16, gap3 = 12, padR = 18;
                  const wChip = padL + numW + gap1 + 1 + gap2 + cnW + gap3 + enW + padR;
                  const bx = x0 + 24, by = y0 + vh - 62, rr = 11, ch = 44;
                  clip(bx, by, wChip, ch, () => rect(bx, by, wChip, ch, 'rgba(9,12,42,0.66)'), rr);
                  const base = by + 29;
                  const nx = bx + padL;
                  text(L[0], nx, base, 19, aqua, 700, 'left');
                  rect(nx + numW + gap1, base - 17, 1.5, 21, 'rgba(234,247,255,0.34)');
                  const cx2 = nx + numW + gap1 + 1 + gap2;
                  text(L[1], cx2, base, 22, paper, 700, 'left');
                  en(L[2], cx2 + cnW + gap3, base - 4, 19, 'rgba(234,247,255,0.72)', 'left');
                });
              }

              // six-stage progress pips (top-right)
              {
                const pipW = 15, pipGap = 6, pipsW = 6 * pipW + 5 * pipGap;
                const px0 = x0 + vw - 26 - pipsW, py0 = y0 + 26;
                alpha(0.62, () => rect(px0 - 11, py0 - 8, pipsW + 22, 18, 'rgba(9,12,42,0.66)'));
                for (let i = 0; i < 6; i++) {
                  const col = i < curStage ? aqua : (i === curStage ? paper : 'rgba(234,247,255,0.30)');
                  rect(px0 + i * (pipW + pipGap), py0, pipW, 3.2, col);
                }
              }
            } else {
              rect(x0, y0, vw, vh, TOKENS.colors.cobaltStrong || blue);
              text('WebGL 渲染未就绪', 0, 10, 28, paper, 700, 'center');
            }
          });
        });
      });
    }

  });

  // ---------------- 4. Disney Spark-Split Bezier Arcs -> Arrival Ripple -> Native 1:1 dotWave Loaders ----------------
  element('dot_loader', () => {
    const drawSparkFlight = (p0, c1, c2, p3, t0, dur) => {
      const raw = (t - t0) / dur;
      if (raw < 0 || raw > 1.65) return;
      // In-flight tapered luminous comet tail (squash & stretch along velocity)
      if (raw <= 1.08) {
        const uHead = ease(clamp(raw));
        const fadeTail = 1 - S(raw, 0.92, 1.08);
        const velBoost = 0.4 + 0.9 * Math.sin(uHead * Math.PI); // stretches faster mid-arc
        const segs = 7;
        for (let s = segs; s >= 0; s--) {
          const uSeg = ease(clamp(raw - s * 0.036 * velBoost));
          const pt = bezierPt(p0, c1, c2, p3, uSeg);
          const frac = 1 - s / (segs + 1);
          const r = (s === 0 ? 6.5 : 2.0 + 3.8 * frac);
          const aSeg = fadeTail * (s === 0 ? 0.96 : 0.44 * frac * frac);
          if (aSeg > 0.01) {
            alpha(aSeg, () => circ(pt[0], pt[1], r, s < 2 ? paper : aqua));
          }
        }
        // Smooth compact multi-layer soft bloom on head spark (zero hard edge, zero ring)
        const hp = bezierPt(p0, c1, c2, p3, uHead);
        alpha(fadeTail * 0.045, () => circ(hp[0], hp[1], 24, aqua));
        alpha(fadeTail * 0.085, () => circ(hp[0], hp[1], 17, aqua));
        alpha(fadeTail * 0.16,  () => circ(hp[0], hp[1], 11, aqua));
        alpha(fadeTail * 0.32,  () => circ(hp[0], hp[1], 7, paper));
      }
      // Smooth compact arrival bloom flare right as the spark ignites the card (no hard rings!)
      if (raw >= 0.94 && raw <= 1.52) {
        const rp = clamp((raw - 0.94) / 0.56);
        const ra = (1 - rp) * (1 - rp);
        if (ra > 0.01) {
          const rMax = mix(14, 30, out(rp));
          alpha(ra * 0.05, () => circ(p3[0], p3[1], rMax, aqua));
          alpha(ra * 0.11, () => circ(p3[0], p3[1], rMax * 0.68, aqua));
          alpha(ra * 0.24, () => circ(p3[0], p3[1], rMax * 0.40, aqua));
          alpha(ra * 0.55, () => circ(p3[0], p3[1], mix(9, 2, rp), paper));
        }
      }
    };

    // === Beat 2A Orb -> Beat 2B 2x2 Gacha Spark Split (9.08 - 11.45) ===
    if (t >= 9.08 && t < 11.45) {
      // Anticipation pulse at the collapsing orb center (480, 517) right before splitting
      if (t >= 9.08 && t < 9.48) {
        const pAnt = S(t, 9.08, 9.26);
        const pBurst = 1 - S(t, 9.24, 9.46);
        const rCore = mix(13, 7, pAnt) + mix(0, 14, 1 - pBurst);
        const oA = pAnt * pBurst;
        alpha(oA * 0.06, () => circ(480, 517, rCore * 2.8, aqua));
        alpha(oA * 0.14, () => circ(480, 517, rCore * 2.0, aqua));
        alpha(oA * 0.30, () => circ(480, 517, rCore * 1.25, aqua));
        alpha(oA * 0.85, () => circ(480, 517, rCore * 0.65, paper));
      }

      // 4 organic, varied asymmetric cubic Bezier curves from orb (480, 517) -> each 2x2 card center
      const p0 = [480, 517];
      const b2Curves = [
        [[300, 548], [210, 360], [B2_POS[0][0] + 96, B2_POS[0][1] + 96]], // wide sweeping left-up S-arc
        [[655, 488], [728, 312], [B2_POS[1][0] + 96, B2_POS[1][1] + 96]], // high graceful right arc
        [[426, 592], [302, 566], [B2_POS[2][0] + 96, B2_POS[2][1] + 96]], // playful low-left scoop
        [[562, 584], [696, 536], [B2_POS[3][0] + 96, B2_POS[3][1] + 96]]  // organic right-low flourish
      ];
      for (let i = 0; i < 4; i++) {
        drawSparkFlight(p0, b2Curves[i][0], b2Curves[i][1], b2Curves[i][2], B2_SPARK_T0[i], B2_SPARK_DUR[i]);
      }

      // Native 1:1 dotWave cards ignite cleanly right on spark arrival (with tiny momentum settle, zero dot squish)
      for (let i = 0; i < 4; i++) {
        const lt = t - B2_ENTER[i];
        if (lt < 0) continue;
        const swStart = B2_SWEEP[i];
        const swU = t < swStart ? -1 : S(t, swStart, swStart + 0.68);
        if (swU >= 0.999) continue;
        const sweep = swU < 0 ? -1 : mix(0, 1.15, swU);
        const a = ep(lt, 0.0, 0.22);
        if (a <= 0.005) continue;
        const settle = limitedSpring(lt);
        const dySettle = mix(14, 0, settle);
        const x = B2_POS[i][0], y = B2_POS[i][1] + dySettle;
        const w = B2_SZ, h = B2_SZ;
        const bedAlpha = swU < 0 ? 0.58 : 0.58 * (1 - S(swU, 0.0, 0.65));
        alpha(a, () => {
          dotWave(x, y, w, h, t, {
            cols: 20, rows: 20, radius: 18, seed: B2_SEEDS[i],
            bgAlpha: bedAlpha, pad: 12, sparkle: true, sweep: sweep
          });
        });
      }
    }

    // === Beat 3 Orb (480, 517) -> Beat 4 3 Right Biome Variants Spark Split (19.48 - 23.00) ===
    if (t >= 19.48 && t < 23.00) {
      // Anticipation pulse at the collapsing Beat 3 orb center (480, 517)
      if (t >= 19.48 && t < 19.86) {
        const pAnt = S(t, 19.48, 19.66);
        const pBurst = 1 - S(t, 19.64, 19.86);
        const rCore = mix(13, 7, pAnt) + mix(0, 14, 1 - pBurst);
        const oA = pAnt * pBurst;
        alpha(oA * 0.06, () => circ(480, 517, rCore * 2.8, aqua));
        alpha(oA * 0.14, () => circ(480, 517, rCore * 2.0, aqua));
        alpha(oA * 0.30, () => circ(480, 517, rCore * 1.25, aqua));
        alpha(oA * 0.85, () => circ(480, 517, rCore * 0.65, paper));
      }
      const p0b = [480, 517];
      const b4Curves = [
        [[375, 560], [338, 446], [B4_VAR_X[0] + 90, 366]], // graceful low-left sweep to grass
        [[535, 340], [575, 248], [B4_VAR_X[1] + 90, 366]], // soaring high arc to stone
        [[640, 558], [818, 472], [B4_VAR_X[2] + 90, 366]]  // wide swooping right-up flourish to sand
      ];
      for (let i = 0; i < 3; i++) {
        drawSparkFlight(p0b, b4Curves[i][0], b4Curves[i][1], b4Curves[i][2], B4_SPARK_T0[i], B4_SPARK_DUR[i]);
      }

      for (let i = 0; i < 3; i++) {
        const lt = t - B4_ENTER[i];
        if (lt < 0) continue;
        const swStart = B4_SWEEP[i];
        const swU = t < swStart ? -1 : S(t, swStart, swStart + 0.85);
        if (swU >= 0.999) continue;
        const sweep = swU < 0 ? -1 : mix(0, 1.15, swU);
        const a = ep(lt, 0.0, 0.22);
        if (a <= 0.005) continue;
        const settle = limitedSpring(lt);
        const dySettle = mix(14, 0, settle);
        const x = B4_VAR_X[i], y = 276 + dySettle;
        const w = 180, h = 180;
        const bedAlpha = swU < 0 ? 0.58 : 0.58 * (1 - S(swU, 0.0, 0.65));
        alpha(a, () => {
          dotWave(x, y, w, h, t, {
            cols: 20, rows: 20, radius: 18, seed: B4_SEEDS[i],
            bgAlpha: bedAlpha, pad: 12, sparkle: true, sweep: sweep
          });
        });
      }
    }
  });

  // ---------------- 6. Full-Screen Semantic Kinetic Typography Shots + Concise Support Captions ----------------
  element('caption', () => {
    // True 3D perspective-projected rotating die (6 faces, back-face culling, directional shading, 3D projected pips)
    function drawDie3D(cx, cy, halfSz, rxDeg, ryDeg, rzDeg, locked) {
      const rad = Math.PI / 180;
      const ax = rxDeg * rad, ay = ryDeg * rad, az = rzDeg * rad;
      const cxA = Math.cos(ax), sxA = Math.sin(ax);
      const cyA = Math.cos(ay), syA = Math.sin(ay);
      const czA = Math.cos(az), szA = Math.sin(az);
      const rot = (x, y, z) => {
        const y1 = y * cxA - z * sxA, z1 = y * sxA + z * cxA;
        const x2 = x * cyA + z1 * syA, z2 = -x * syA + z1 * cyA;
        return [x2 * czA - y1 * szA, x2 * szA + y1 * czA, z2];
      };
      const focal = 4.6, zCam = 4.4;
      const proj = (p) => {
        const k = focal / (zCam - p[2]);
        return [cx + p[0] * halfSz * k, cy + p[1] * halfSz * k, k];
      };
      const pipsMap = {
        1: [[0, 0]],
        2: [[-1, -1], [1, 1]],
        3: [[-1, -1], [0, 0], [1, 1]],
        4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
        5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
        6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]
      };
      // Opposite faces sum to 7: +Z=6, -Z=1, +X=3, -X=4, -Y=2(top), +Y=5(bottom)
      const faces = [
        { val: 6, n: [0, 0, 1],  u: [1, 0, 0],  v: [0, 1, 0] },
        { val: 1, n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
        { val: 3, n: [1, 0, 0],  u: [0, 0, -1], v: [0, 1, 0] },
        { val: 4, n: [-1, 0, 0], u: [0, 0, 1],  v: [0, 1, 0] },
        { val: 2, n: [0, -1, 0], u: [1, 0, 0],  v: [0, 0, 1] },
        { val: 5, n: [0, 1, 0],  u: [1, 0, 0],  v: [0, 0, -1] }
      ];
      const lx = -0.38, ly = -0.52, lz = 0.76;
      const vis = [];
      for (let i = 0; i < faces.length; i++) {
        const f = faces[i];
        const rn = rot(f.n[0], f.n[1], f.n[2]);
        if (rn[2] <= 0.03) continue; // back-face cull
        const ru = rot(f.u[0], f.u[1], f.u[2]);
        const rv = rot(f.v[0], f.v[1], f.v[2]);
        const ndotl = Math.max(0, rn[0] * lx + rn[1] * ly + rn[2] * lz);
        vis.push({ f, rn, ru, rv, ndotl, z: rn[2] });
      }
      vis.sort((a, b) => a.z - b.z);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let i = 0; i < vis.length; i++) {
        const { f, rn, ru, rv, ndotl } = vis[i];
        const isHeroFace = locked && f.val === 6;
        const pts = corners.map(([cu, cv]) => {
          const p3 = [rn[0] + ru[0] * cu + rv[0] * cv, rn[1] + ru[1] * cu + rv[1] * cv, rn[2] + ru[2] * cu + rv[2] * cv];
          const pr = proj(p3);
          return [pr[0], pr[1]];
        });
        const faceCol = isHeroFace
          ? (TOKENS.colors.oceanMid || blue)
          : (ndotl > 0.62 ? (TOKENS.colors.blue || blue) : (ndotl > 0.28 ? (TOKENS.colors.cobaltStrong || blue) : (TOKENS.colors.ink || blue)));
        const edgeCol = isHeroFace ? aqua : paper;
        poly(pts, faceCol);
        for (let e = 0; e < 4; e++) {
          const aP = pts[e], bP = pts[(e + 1) % 4];
          line(aP[0], aP[1], bP[0], bP[1], edgeCol, isHeroFace ? 3.2 : 2.2);
        }
        const pList = pipsMap[f.val];
        const pipCol = isHeroFace ? aqua : paper;
        const fScale = Math.sqrt(Math.max(0.25, rn[2]));
        for (let k = 0; k < pList.length; k++) {
          const pu = pList[k][0] * 0.48, pv = pList[k][1] * 0.48;
          const p3 = [rn[0] + ru[0] * pu + rv[0] * pv, rn[1] + ru[1] * pu + rv[1] * pv, rn[2] + ru[2] * pu + rv[2] * pv];
          const pr = proj(p3);
          circ(pr[0], pr[1], 5.6 * pr[2] * (halfSz / 40) * fScale, pipCol);
        }
      }
    }

    // True 3D perspective shaded cube (used for Shot 3 "一母裂变" 1-core cleaving into 3 orbiting 3D shards)
    function drawCube3D(cx, cy, halfSz, rxDeg, ryDeg, rzDeg, isCore) {
      const rad = Math.PI / 180;
      const ax = rxDeg * rad, ay = ryDeg * rad, az = rzDeg * rad;
      const cxA = Math.cos(ax), sxA = Math.sin(ax);
      const cyA = Math.cos(ay), syA = Math.sin(ay);
      const czA = Math.cos(az), szA = Math.sin(az);
      const rot = (x, y, z) => {
        const y1 = y * cxA - z * sxA, z1 = y * sxA + z * cxA;
        const x2 = x * cyA + z1 * syA, z2 = -x * syA + z1 * cyA;
        return [x2 * czA - y1 * szA, x2 * szA + y1 * czA, z2];
      };
      const focal = 4.6, zCam = 4.4;
      const proj = (p) => {
        const k = focal / (zCam - p[2]);
        return [cx + p[0] * halfSz * k, cy + p[1] * halfSz * k];
      };
      const faces = [
        { n: [0, 0, 1],  u: [1, 0, 0],  v: [0, 1, 0] },
        { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
        { n: [1, 0, 0],  u: [0, 0, -1], v: [0, 1, 0] },
        { n: [-1, 0, 0], u: [0, 0, 1],  v: [0, 1, 0] },
        { n: [0, -1, 0], u: [1, 0, 0],  v: [0, 0, 1] },
        { n: [0, 1, 0],  u: [1, 0, 0],  v: [0, 0, -1] }
      ];
      const lx = -0.38, ly = -0.52, lz = 0.76;
      const vis = [];
      for (let i = 0; i < faces.length; i++) {
        const f = faces[i];
        const rn = rot(f.n[0], f.n[1], f.n[2]);
        if (rn[2] <= 0.03) continue;
        const ru = rot(f.u[0], f.u[1], f.u[2]);
        const rv = rot(f.v[0], f.v[1], f.v[2]);
        const ndotl = Math.max(0, rn[0] * lx + rn[1] * ly + rn[2] * lz);
        vis.push({ rn, ru, rv, ndotl, z: rn[2] });
      }
      vis.sort((a, b) => a.z - b.z);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let i = 0; i < vis.length; i++) {
        const { rn, ru, rv, ndotl } = vis[i];
        const pts = corners.map(([cu, cv]) => proj([
          rn[0] + ru[0] * cu + rv[0] * cv,
          rn[1] + ru[1] * cu + rv[1] * cv,
          rn[2] + ru[2] * cu + rv[2] * cv
        ]));
        const faceCol = isCore
          ? (ndotl > 0.62 ? aqua : (ndotl > 0.30 ? (TOKENS.colors.oceanMid || blue) : (TOKENS.colors.cobaltStrong || blue)))
          : (ndotl > 0.62 ? (TOKENS.colors.oceanMid || blue) : (ndotl > 0.30 ? (TOKENS.colors.blue || blue) : (TOKENS.colors.cobaltStrong || blue)));
        const edgeCol = isCore ? paper : aqua;
        poly(pts, faceCol);
        for (let e = 0; e < 4; e++) {
          const aP = pts[e], bP = pts[(e + 1) % 4];
          line(aP[0], aP[1], bP[0], bP[1], edgeCol, isCore ? 2.8 : 2.0);
        }
      }
    }

    // True 3D rotating Normal-Map Octahedron Crystal (each triangular facet shaded from its real 3D normal -> sweeps to 3D lit crystal)
    function drawNormalCrystal3D(cx, cy, radius, rxDeg, ryDeg, rzDeg, litMix) {
      const rad = Math.PI / 180;
      const ax = rxDeg * rad, ay = ryDeg * rad, az = rzDeg * rad;
      const cxA = Math.cos(ax), sxA = Math.sin(ax);
      const cyA = Math.cos(ay), syA = Math.sin(ay);
      const czA = Math.cos(az), szA = Math.sin(az);
      const rot = (p) => {
        const y1 = p[1] * cxA - p[2] * sxA, z1 = p[1] * sxA + p[2] * cxA;
        const x2 = p[0] * cyA + z1 * syA, z2 = -p[0] * syA + z1 * cyA;
        return [x2 * czA - y1 * szA, x2 * szA + y1 * czA, z2];
      };
      const focal = 4.6, zCam = 4.4;
      const proj = (p) => {
        const k = focal / (zCam - p[2]);
        return [cx + p[0] * radius * k, cy + p[1] * radius * k];
      };
      const verts = [
        [0, -1.22, 0], [0, 1.22, 0],
        [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]
      ].map(rot);
      const tris = [
        [0, 4, 2], [0, 2, 5], [0, 5, 3], [0, 3, 4],
        [1, 2, 4], [1, 5, 2], [1, 3, 5], [1, 4, 3]
      ];
      const lx = -0.35, ly = -0.50, lz = 0.79;
      const vis = [];
      for (let i = 0; i < tris.length; i++) {
        const a = verts[tris[i][0]], b = verts[tris[i][1]], d = verts[tris[i][2]];
        const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
        let nx = e1[1] * e2[2] - e1[2] * e2[1];
        let ny = e1[2] * e2[0] - e1[0] * e2[2];
        let nz = e1[0] * e2[1] - e1[1] * e2[0];
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        if (nz <= 0.02) continue;
        const cz = (a[2] + b[2] + d[2]) / 3;
        vis.push({ a, b, d, nx, ny, nz, cz });
      }
      vis.sort((p, q) => p.cz - q.cz);
      for (let i = 0; i < vis.length; i++) {
        const { a, b, d, nx, ny, nz } = vis[i];
        // OpenGL +Y Up tangent-space normal color (lavender/cyan/magenta) -> sweeps smoothly to 3D lit ice-aqua facets
        const nr = Math.round((nx * 0.5 + 0.5) * 255);
        const ng = Math.round((-ny * 0.5 + 0.5) * 255);
        const nb = Math.round((nz * 0.5 + 0.5) * 255);
        const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
        const lr = Math.round(Math.min(255, 110 + 140 * ndotl));
        const lg = Math.round(Math.min(255, 195 + 60 * ndotl));
        const lb = Math.round(Math.min(255, 240 + 15 * ndotl));
        const rC = Math.round(mix(nr, lr, litMix));
        const gC = Math.round(mix(ng, lg, litMix));
        const bC = Math.round(mix(nb, lb, litMix));
        const pts = [proj(a), proj(b), proj(d)];
        poly(pts, 'rgb(' + rC + ',' + gC + ',' + bC + ')');
        line(pts[0][0], pts[0][1], pts[1][0], pts[1][1], paper, 1.8);
        line(pts[1][0], pts[1][1], pts[2][0], pts[2][1], paper, 1.8);
        line(pts[2][0], pts[2][1], pts[0][0], pts[0][1], paper, 1.8);
      }
    }

    // True 3D isometric layered pixel-tile stack icon for Beat 1 Cover (3 floating shaded 3D ground slabs)
    function drawTileStack3D(cx, cy, halfSz, rxDeg, ryDeg, rzDeg, spread) {
      const rad = Math.PI / 180;
      const ax = rxDeg * rad, ay = ryDeg * rad, az = rzDeg * rad;
      const cxA = Math.cos(ax), sxA = Math.sin(ax);
      const cyA = Math.cos(ay), syA = Math.sin(ay);
      const czA = Math.cos(az), szA = Math.sin(az);
      const rot = (x, y, z) => {
        const y1 = y * cxA - z * sxA, z1 = y * sxA + z * cxA;
        const x2 = x * cyA + z1 * syA, z2 = -x * syA + z1 * cyA;
        return [x2 * czA - y1 * szA, x2 * szA + y1 * czA, z2];
      };
      const focal = 4.8, zCam = 4.8;
      const proj = (p) => {
        const k = focal / (zCam - p[2]);
        return [cx + p[0] * halfSz * k, cy + p[1] * halfSz * k];
      };
      const layers = [
        { yOff: 0.72 * spread,  col: TOKENS.colors.cobaltStrong || blue, edge: dim },
        { yOff: 0.0,            col: TOKENS.colors.blue || blue,         edge: paper },
        { yOff: -0.72 * spread, col: TOKENS.colors.oceanMid || blue,     edge: aqua }
      ];
      const th = 0.16;
      for (let i = 0; i < layers.length; i++) {
        const L = layers[i];
        const yT = L.yOff - th, yB = L.yOff + th;
        const topPts = [[-1, yT, -1], [1, yT, -1], [1, yT, 1], [-1, yT, 1]].map(p => proj(rot(p[0], p[1], p[2])));
        const botPts = [[-1, yB, -1], [1, yB, -1], [1, yB, 1], [-1, yB, 1]].map(p => proj(rot(p[0], p[1], p[2])));
        // Front-left & front-right thickness sides
        poly([topPts[3], topPts[2], botPts[2], botPts[3]], TOKENS.colors.ink || blue);
        poly([topPts[2], topPts[1], botPts[1], botPts[2]], TOKENS.colors.cobaltStrong || blue);
        // Top slab face
        poly(topPts, L.col);
        for (let e = 0; e < 4; e++) {
          const aP = topPts[e], bP = topPts[(e + 1) % 4];
          line(aP[0], aP[1], bP[0], bP[1], L.edge, i === 2 ? 2.6 : 1.8);
        }
      }
    }

    // === BEAT 1 EDITORIAL COVER LOCKUP (0.00 - 4.58): True 3D Tile-Stack Icon + Strong Focal Hierarchy + Async Exits ===
    if (t < 4.58) {
      // 1) True 3D Isometric Tile Stack Icon above the cover title — enters first, exits LAST (4.20..4.52)
      const icOut = S(t, 4.20, 4.52);
      const icA = ep(t, 0.06, 0.28) * (1 - icOut);
      if (icA > 0.005) {
        const spIc = limitedSpring(t - 0.06);
        const icX = 128 - mix(0, 26, icOut);
        const icY = 264 + mix(24, 0, clamp(spIc)) + Math.sin(t * 2.6) * 3.5;
        const spread = mix(0.2, 1.0, clamp(spIc, 0, 1.08));
        alpha(icA, () => drawTileStack3D(icX, icY, 34, 28, -34 + t * 24 + mix(0, 65, icOut), 4, spread));
      }

      // 2) Subordinate prefix "像素地面" (46px paper) — exits first (3.98..4.24)
      const out1 = S(t, 3.98, 4.24);
      const a1 = ep(t, 0.18, 0.42) * (1 - out1);
      if (a1 > 0.005) {
        const dx1 = mix(0, -20, out1);
        const dy1 = mix(20, 0, limitedSpring(t - 0.18));
        alpha(a1, () => text('像素地面', 72 + dx1, 386 + dy1, 46, paper, 700, 'left'));
      }

      // 3) Secondary "无缝" (54px paper) + GIANT Dominant Hero "量产" (116px aqua) — strong focal weight!
      const out2 = S(t, 4.08, 4.36);
      const a2 = ep(t, 0.28, 0.52) * (1 - out2);
      if (a2 > 0.005) {
        const sp2 = limitedSpring(t - 0.28);
        const dx2 = mix(0, -24, out2);
        const dy2 = mix(26, 0, clamp(sp2));
        alpha(a2, () => text('无缝', 72 + dx2, 494 + dy2, 54, paper, 700, 'left'));
      }

      const out3 = S(t, 4.14, 4.44);
      const a3 = ep(t, 0.34, 0.58) * (1 - out3);
      if (a3 > 0.005) {
        const sp3 = limitedSpring(t - 0.34);
        const sc3 = mix(0.80, 1.0, clamp(sp3, 0, 1.08));
        const dx3 = mix(0, -28, out3);
        alpha(a3, () => {
          withPose({ x: 314 + dx3, y: 472, scale: sc3 }, () => {
            text('量产', 0, 42, 116, aqua, 700, 'center');
          });
        });
      }
      return;
    }

    // === FULL-SCREEN KINETIC SHOT 2 (4.60 - 6.38): True 3D Tumbling Die + Oversized "抽卡" + Locked "筛选" (Async Exits) ===
    if (t >= 4.60 && t < 6.38) {
      const lt = t - 4.60;

      // 1) True 3D Tumbling Die — enters on 2-hop Disney bounce, settles at 3/4 3D hero pose (front 6 + top 2 + side 3), rolls out LAST
      const dieOut = S(lt, 1.44, 1.74);
      const dieA = ep(lt, 0.04, 0.20) * (1 - dieOut);
      if (dieA > 0.005) {
        const rollU = clamp((lt - 0.05) / 0.58);
        const hop1 = rollU < 0.58 ? Math.sin((rollU / 0.58) * Math.PI) * 78 : 0;
        const hop2 = rollU >= 0.58 ? Math.sin(((rollU - 0.58) / 0.42) * Math.PI) * 26 : 0;
        const dieX = mix(118, 256, out(rollU)) - mix(0, 42, dieOut);
        const dieY = mix(346, 376, out(rollU)) - hop1 - hop2 + mix(0, 18, dieOut);
        const dieLocked = lt >= 0.62;
        const idleBreath = dieLocked ? Math.sin((lt - 0.62) * 4.5) * 3.0 : 0;
        const rx = mix(-340, 18, out(rollU)) + idleBreath + mix(0, 75, dieOut);
        const ry = mix(-510, -24, out(rollU)) + idleBreath * 0.8 - mix(0, 110, dieOut);
        const rz = mix(-185, 4, out(rollU)) - mix(0, 45, dieOut);
        const popSz = dieLocked ? 38 * (1 + 0.10 * (1 - clamp(limitedSpring(lt - 0.62)))) : 38;
        alpha(dieA, () => drawDie3D(dieX, dieY, popSz, rx, ry, rz, dieLocked));
      }

      // 2) OVERSIZED Hero "抽卡" (120px) — pops in second, peels out third (1.36..1.64)
      const drawOut = S(lt, 1.36, 1.64);
      const drawA = ep(lt, 0.14, 0.34) * (1 - drawOut);
      if (drawA > 0.005) {
        const spDraw = limitedSpring(lt - 0.14);
        const scDraw = mix(0.82, 1.0, clamp(spDraw, 0, 1.08));
        const dyOut = mix(0, -16, drawOut);
        alpha(drawA, () => {
          withPose({ x: 468, y: 376 + dyOut, scale: scDraw }, () => {
            text('抽卡', 0, 42, 120, paper, 700, 'center');
          });
        });
      }

      // 3) Secondary "筛选" (54px) + snapping aqua viewfinder corners — enters third, peels out second (1.28..1.52)
      const filtOut = S(lt, 1.28, 1.52);
      const filtA = ep(lt, 0.46, 0.70) * (1 - filtOut);
      if (filtA > 0.005) {
        const spFilt = limitedSpring(lt - 0.46);
        const fx = 690 + mix(24, 0, clamp(spFilt)) + mix(0, 26, filtOut);
        const fy = 398;
        alpha(filtA, () => {
          text('筛选', fx, fy, 54, aqua, 700, 'center');
          const pad = mix(26, 0, clamp(spFilt)) + mix(0, 14, filtOut);
          const bx = fx - 64 - pad, by = 338 - pad * 0.5, bw = 128 + pad * 2, bh = 86 + pad, cn = 18;
          line(bx, by, bx + cn, by, aqua, 3.5); line(bx, by, bx, by + cn, aqua, 3.5);
          line(bx + bw - cn, by, bx + bw, by, aqua, 3.5); line(bx + bw, by, bx + bw, by + cn, aqua, 3.5);
          line(bx, by + bh, bx + cn, by + bh, aqua, 3.5); line(bx, by + bh - cn, bx, by + bh, aqua, 3.5);
          line(bx + bw - cn, by + bh, bx + bw, by + bh, aqua, 3.5); line(bx + bw, by + bh - cn, bx + bw, by + bh, aqua, 3.5);
        });
      }

      return;
    }

    // === FULL-SCREEN KINETIC SHOT 3 (14.40 - 15.95): 3D Cleaving Cube Icon + Subordinate "一母" (54px) + GIANT "裂变" (120px) ===
    if (t >= 14.40 && t < 15.95) {
      const lt = t - 14.40;

      // 1) 3D Semantic Cleaving Cube Icon (1 core cube splits into 3 orbiting 3D satellite cubes) — exits LAST (1.28..1.54)
      const iconOut = S(lt, 1.28, 1.54);
      const iconA = ep(lt, 0.04, 0.22) * (1 - iconOut);
      if (iconA > 0.005) {
        const splitP = clamp(limitedSpring(lt - 0.34), 0, 1.08);
        const coreX = 248 - mix(0, 34, iconOut);
        const coreY = 376;
        const spin = lt * 48;
        // 3 satellite 3D cubes fan out in 3D orbits around the core cube
        const sats = [
          { dx: -56, dy: -52, rx: 28, ry: -42, t0: 0.34 },
          { dx: 58,  dy: -48, rx: -24, ry: 38, t0: 0.40 },
          { dx: 54,  dy: 54,  rx: 32, ry: 26,  t0: 0.46 }
        ];
        alpha(iconA, () => {
          for (let i = 0; i < 3; i++) {
            const sP = clamp(limitedSpring(lt - sats[i].t0), 0, 1.06);
            const sOut = S(lt, 1.18 + i * 0.05, 1.40 + i * 0.05);
            const sa = ep(lt, sats[i].t0 - 0.02, sats[i].t0 + 0.14) * (1 - sOut);
            if (sa <= 0.01) continue;
            const sx = coreX + sats[i].dx * (sP + 0.45 * sOut);
            const sy = coreY + sats[i].dy * (sP + 0.45 * sOut);
            alpha(sa, () => {
              line(coreX, coreY, sx, sy, aqua, 1.8);
              drawCube3D(sx, sy, 16, sats[i].rx + spin * 0.7, sats[i].ry + spin * 1.1, i * 25, false);
            });
          }
          // Anchored 3D Master Core Cube on top
          const coreSz = mix(34, 28, clamp(splitP));
          drawCube3D(coreX, coreY, coreSz, 20 + spin * 0.4, -26 + spin * 0.8 + mix(0, 90, iconOut), 6, true);
        });
      }

      // 2) Subordinate prefix "一母" (54px) — enters early, peels out FIRST (1.12..1.34)
      const preOut = S(lt, 1.12, 1.34);
      const preA = ep(lt, 0.10, 0.30) * (1 - preOut);
      if (preA > 0.005) {
        const spPre = limitedSpring(lt - 0.10);
        const px = 422 - mix(18, 0, clamp(spPre)) - mix(0, 20, preOut);
        alpha(preA, () => text('一母', px, 398, 54, paper, 700, 'center'));
      }

      // 3) GIANT Hero "裂变" (120px aqua) — cleaves into frame with spring impact, exits second (1.20..1.48)
      const heroOut = S(lt, 1.20, 1.48);
      const heroA = ep(lt, 0.24, 0.44) * (1 - heroOut);
      if (heroA > 0.005) {
        const spH = limitedSpring(lt - 0.24);
        const scH = mix(0.78, 1.0, clamp(spH, 0, 1.08));
        const dxH = mix(-22, 0, clamp(spH)) + mix(0, 26, heroOut);
        alpha(heroA, () => {
          withPose({ x: 624 + dxH, y: 376, scale: scH }, () => {
            text('裂变', 0, 42, 120, aqua, 700, 'center');
          });
        });
      }
      return;
    }

    // === FULL-SCREEN KINETIC SHOT 4 (24.40 - 26.08): 3D Normal-Map Crystal + Subordinate "法线" (54px) + GIANT Normal-Map "打光" (114px) ===
    if (t >= 24.40 && t < 26.08) {
      const lt = t - 24.40;
      const sweep = lt < 0.34 ? 0 : S(lt, 0.34, 1.22);

      // 1) True 3D Rotating Normal-Map Octahedron Crystal — exits LAST (1.38..1.66)
      const crysOut = S(lt, 1.38, 1.66);
      const crysA = ep(lt, 0.04, 0.22) * (1 - crysOut);
      if (crysA > 0.005) {
        const spC = limitedSpring(lt - 0.04);
        const cx = mix(176, 244, clamp(spC)) - mix(0, 34, crysOut);
        const cy = 376 + Math.sin(lt * 3.8) * 4;
        const litCrystal = S(sweep, 0.05, 0.70);
        alpha(crysA, () => drawNormalCrystal3D(cx, cy, 48, 18 + lt * 26, -32 + lt * 82 + mix(0, 90, crysOut), 8, litCrystal));
      }

      // 2) Subordinate "法线" (54px) — exits FIRST (1.18..1.42)
      const preOut = S(lt, 1.18, 1.42);
      const preA = ep(lt, 0.12, 0.32) * (1 - preOut);
      if (preA > 0.005) {
        const spP = limitedSpring(lt - 0.12);
        const px = 406 - mix(16, 0, clamp(spP)) - mix(0, 18, preOut);
        alpha(preA, () => text('法线', px, 398, 54, paper, 700, 'center'));
      }

      // 3) GIANT Normal-Map Beveled "打光" (114px) swept by live point-light orb — exits second (1.28..1.56)
      const mainOut = S(lt, 1.28, 1.56);
      const a = ep(lt, 0.18, 0.38) * (1 - mainOut);
      if (a > 0.005) {
        const tnCv = TEXT_NORMAL.render(sweep);
        const sc = 1.08;
        const dw = TEXT_NORMAL.W * sc, dh = TEXT_NORMAL.H * sc;
        const dx = 626 - dw * 0.5 + mix(0, 22, mainOut);
        const dy = 376 - dh * 0.5;
        alpha(a, () => {
          if (tnCv) {
            image(tnCv, dx, dy, dw, dh, true);
          } else {
            text('打光', 626, 418, 114, aqua, 700, 'center');
          }
          const orbA = S(lt, 0.30, 0.44) * (1 - S(lt, 1.16, 1.34));
          if (orbA > 0.01) {
            const beamX = dx + mix(0.06, 0.94, sweep) * dw;
            const beamY = dy + 0.44 * dh;
            alpha(orbA * 0.14, () => circ(beamX, beamY, 44, paper));
            alpha(orbA * 0.28, () => circ(beamX, beamY, 18, aqua));
            alpha(orbA * 0.90, () => circ(beamX, beamY, 5, paper));
          }
        });
      }
      return;
    }

    // === Bold closing lockup beneath the 3D viewport (33.70..36.20) ===
    if (t >= 33.70) {
      const a = ep(t, 33.70, 34.04);
      if (a > 0.005) alpha(a, () => text('无缝平铺 · 法线打光', 480, 656, 30, paper, 700, 'center'));
    }
  });
}

function drawContent(t) {
  drawContentRaw(t < 3.22 ? t * (4.6 / 3.22) : t + 1.38);
}

