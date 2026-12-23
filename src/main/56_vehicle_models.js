// ================================================================ vehicles: painted-metal material, canopy glass, modelling kit, ground and sea models
// Surface kinds (aPaint.x), drawn procedurally in the shader so every model gets panel lines, rivets,
// worn paint, dirt and decals without any image files:
//  0 plain (vertex colour, roughness, metal)      1 painted metal (camo, panel lines, rivets, wear, dirt)
//  2 tyre rubber with tread                        3 / 4 left / right track (scrolls with uTrack)
//  5 canvas                                        6 dark glass (opaque, used for small windows and far LOD)
//  7 gauge dial (aPaint.y = style)                 8 decal (aPaint.y = emblem id, zw = decal uv)
//  9 lamp (emissive when lights are on)            10 bare worn steel
//  11 wooden deck                                  12 interior paint (no camo, light wear)
//  13 heat-blued exhaust metal                     14 rotor or propeller blade (paint with yellow tips)
//  15 modern jet skin (aPaint.y: 0 fuselage, 1 wing, 2 fin, 3 plain surface, +4 for saw-toothed stealth panels;
//     zw = span and chord on a surface)            16 inside of a jet pipe (glows with uTrack.x)
//  17 cockpit screen (aPaint.y = page, zw = uv)
const VK = { plain: 0, paint: 1, tyre: 2, trackL: 3, trackR: 4, canvas: 5, darkglass: 6, gauge: 7, decal: 8, lamp: 9, steel: 10, deck: 11, interior: 12, exhaust: 13, blade: 14, skin: 15, burner: 16, screen: 17 };

const G_VEH_VERT = /* glsl */`
precision highp float;
in vec4 aMat; in vec4 aTint; in vec4 aPaint;
out vec3 vWorld; out vec3 vNormal; out vec2 vUv; out vec4 vMat; out vec4 vTint; out vec4 vPaint; out vec3 vLocal; out vec4 vClipPos;
uniform vec3 uPartOff;
void main(){
  vMat = aMat; vTint = aTint; vUv = uv; vPaint = aPaint; vLocal = position + uPartOff;
#ifdef USE_INSTANCING
  // BX perf: wheels and road wheels of a vehicle draw as one instanced mesh; the instance origin is the part offset
  vLocal = position + instanceMatrix[3].xyz;
  vec4 wp = modelMatrix * (instanceMatrix * vec4(position, 1.0));
  vWorld = wp.xyz; vNormal = mat3(modelMatrix) * (mat3(instanceMatrix) * normal);
#else
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz; vNormal = mat3(modelMatrix) * normal;
#endif
  gl_Position = projectionMatrix * viewMatrix * wp; vClipPos = gl_Position;
}`;

const G_VEH_FRAG = /* glsl */`
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uAlbedoArr, uNormalArr, uExtraArr;
uniform sampler2D uNoiseTex;
uniform vec4 uLight;
uniform vec3 uPaintA, uPaintB, uPaintC;
uniform vec4 uWear;     // x wear, y dirt, z damage (scorch), w camo amount
uniform vec4 uTrack;    // x left scroll, y right scroll, z seed, w lamps on
uniform float uHit, uTime, uFrame, uWetness, uSnow;
uniform vec4 uCockClip; // seated view window: x reach (m, 0 off), y z half size on screen, w centre height
in vec3 vWorld; in vec3 vNormal; in vec2 vUv; in vec4 vMat; in vec4 vTint; in vec4 vPaint; in vec3 vLocal; in vec4 vClipPos;
${G_COMMON}
${G_GBUF}
float nz(vec2 p){ return texture(uNoiseTex, p).a; }
float n3(vec3 p){ return nz(p.xz * 0.37 + p.y * 0.21) * 0.5 + nz(p.xy * 0.31 + vec2(0.37, 0.71) + p.z * 0.17) * 0.5; }
float fbm3(vec3 p){ return n3(p) * 0.55 + n3(p * 2.3 + 3.1) * 0.3 + n3(p * 5.7 + 7.7) * 0.15; }
// signed distance helpers for decals
float sdBox(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdHex(vec2 p, float r){ const vec3 k = vec3(-0.866025404, 0.5, 0.577350269); p = abs(p); p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy; p -= vec2(clamp(p.x, -k.z * r, k.z * r), r); return length(p) * sign(p.y); }
float seg7(vec2 p, int d){
  // p in [0,1]x[0,1.6]; returns coverage of a stencil-style seven-segment digit
  int m = d == 0 ? 63 : d == 1 ? 6 : d == 2 ? 91 : d == 3 ? 79 : d == 4 ? 102 : d == 5 ? 109 : d == 6 ? 125 : d == 7 ? 7 : d == 8 ? 127 : 111;
  float c = 0.0, w = 0.11;
  if ((m & 1) != 0) c = max(c, step(sdBox(p - vec2(0.5, 1.5), vec2(0.34, w * 0.5)), 0.0));
  if ((m & 2) != 0) c = max(c, step(sdBox(p - vec2(0.88, 1.17), vec2(w * 0.5, 0.3)), 0.0));
  if ((m & 4) != 0) c = max(c, step(sdBox(p - vec2(0.88, 0.43), vec2(w * 0.5, 0.3)), 0.0));
  if ((m & 8) != 0) c = max(c, step(sdBox(p - vec2(0.5, 0.1), vec2(0.34, w * 0.5)), 0.0));
  if ((m & 16) != 0) c = max(c, step(sdBox(p - vec2(0.12, 0.43), vec2(w * 0.5, 0.3)), 0.0));
  if ((m & 32) != 0) c = max(c, step(sdBox(p - vec2(0.12, 1.17), vec2(w * 0.5, 0.3)), 0.0));
  if ((m & 64) != 0) c = max(c, step(sdBox(p - vec2(0.5, 0.8), vec2(0.34, w * 0.5)), 0.0));
  return c;
}
void main(){
  // cockpit window: the vehicle's own parts close to the eye fade out of the middle of the view (dithered), so
  // frames, sights and dashboards only stay at the edges and the way ahead is clear
  if (uCockClip.x > 0.0) {
    vec2 ndc = vClipPos.xy / vClipPos.w;
    vec2 q = abs((ndc - vec2(0.0, uCockClip.w)) / uCockClip.yz);
    float e = pow(pow(q.x, 3.5) + pow(q.y, 3.5), 1.0 / 3.5);   // a rounded rectangle, like a windscreen
    float near = 1.0 - smoothstep(uCockClip.x * 0.75, uCockClip.x, distance(vWorld, cameraPosition));
    float cut = (1.0 - smoothstep(0.965, 1.0, e)) * near;
    if (cut > 0.0 && cut >= hash12(gl_FragCoord.xy + fract(uFrame * 0.6180339) * 113.0) * 0.999) discard;
  }
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  int kind = int(vPaint.x + 0.5);
  vec3 albedo = srgbToLin(vTint.rgb);
  float rough = vMat.y < 0.0 ? 0.6 : vMat.y;
  float metal = max(vMat.z, 0.0);
  float ao = vTint.a;
  float emis = vMat.w;
  vec3 lp = vLocal;
  vec3 dpx = dFdx(vWorld), dpy = dFdy(vWorld);
  vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec3 p2 = cross(dpy, N), p1 = cross(N, dpx);
  vec3 T = p2 * ux.x + p1 * uy.x, Bt = p2 * ux.y + p1 * uy.y;
  float tinv = inversesqrt(max(max(dot(T, T), dot(Bt, Bt)), 1e-12));
  T *= tinv; Bt *= tinv;
  vec2 bump = vec2(0.0);
  float seed = uTrack.z;
  float big = fbm3(lp * 0.55 + seed);
  float fine = n3(lp * 7.0 + seed * 3.0);
  float grime = 0.0;
  if (vMat.x >= 0.0) {
    vec3 c = vec3(vUv, floor(vMat.x + 0.5));
    vec4 a = texture(uAlbedoArr, c), nr = texture(uNormalArr, c), ex = texture(uExtraArr, c);
    albedo *= a.rgb; if (vMat.y < 0.0) rough = nr.z; if (vMat.z < 0.0) metal = ex.g; ao *= nr.w;
    bump += (nr.xy * 2.0 - 1.0) * 0.7;
  }
  if (kind == 1 || kind == 12 || kind == 14) {
    // ---- painted metal: camouflage, panels, rivets, chipped edges, grime
    vec3 paint = uPaintA;
    // BX: uWear.w below zero marks a clean civilian finish: a glossy coat, no rivets, chips or streaks
    float clean = uWear.w < 0.0 ? 1.0 : 0.0;
    float camo = kind == 1 ? max(uWear.w, 0.0) : 0.0;
    if (camo > 0.0) {
      float b1 = smoothstep(0.5, 0.535, fbm3(lp * 0.42 + seed * 1.7));
      float b2 = smoothstep(0.53, 0.565, fbm3(lp * 0.6 + vec3(5.3, 1.1, 2.7) + seed));
      paint = mix(paint, uPaintB, b1 * camo); paint = mix(paint, uPaintC, b2 * camo);
    }
    if (kind == 12) paint = vec3(0.16, 0.17, 0.15);
    albedo = srgbToLin(paint) * vTint.rgb * (0.94 + (big - 0.5) * 0.22 + (fine - 0.5) * 0.06);
    rough = mix(0.5 + (fine - 0.5) * 0.18 + big * 0.12, 0.2 + (fine - 0.5) * 0.04, clean);
    metal = clean * 0.08;
    // panel seams and rivet rows follow the model's metre-scaled UVs
    float ps = vPaint.y > 0.0 ? vPaint.y : 1.0;
    vec2 g = vUv / vec2(ps * 1.15, ps * 0.8);
    vec2 cell = floor(g);
    vec2 jit = (hash22(cell.yx * 1.7 + seed) - 0.5) * 0.3;
    vec2 f = fract(g + vec2(jit.y, 0.0) * step(0.5, fract(cell.y * 0.5)));
    vec2 fw = fwidth(g) * 1.2;
    vec2 dl = min(f, 1.0 - f);
    // a fine gap of about 8 mm, not a painted stripe; thinner than a pixel it only darkens by the share it covers,
    // and parts marked without panels (py < 0) get none
    vec2 sw = vec2(0.0042) / vec2(ps * 1.15, ps * 0.8);
    vec2 sl = (1.0 - smoothstep(sw * 0.6, sw + fw * 0.75, dl)) * min(vec2(1.0), sw * 2.6 / max(fw, vec2(1e-5)));
    float seam = max(sl.x, sl.y) * step(0.0, vPaint.y);
    // the plate edges either side of the gap turn away, so one side catches the light
    if (vPaint.y >= 0.0) {
      vec2 lip = (1.0 - smoothstep(vec2(0.0), sw * 3.5, dl)) * (1.0 - smoothstep(sw * 0.5, sw * 2.5, fw));
      bump += vec2(f.x < 0.5 ? -lip.x : lip.x, f.y < 0.5 ? -lip.y : lip.y) * 0.55 * (1.0 - clean * 0.4);
    }
    // each plate has its own slight tone and lies a touch out of true, so big flat sides do not read as plastic
    float plate = hash12(cell + floor(seed * 13.0));
    if (vPaint.y >= 0.0 && clean < 0.5) { albedo *= 0.955 + plate * 0.09; bump += (vec2(plate, fract(plate * 7.3)) - 0.5) * 0.035; }
    float lineNear = 1.0 - smoothstep(0.0, 0.09, min(dl.x, dl.y));
    seam *= 1.0 - clean * 0.8;
    if (vPaint.y >= 0.0 && kind != 14 && clean < 0.5) {
      // rivets every ~9 cm a little in from each seam
      float rv = 0.0; vec2 rg = vec2(0.0);
      vec2 rs = vec2(0.09 / (ps * 1.15), 0.09 / (ps * 0.8));
      float ox = 0.035 / (ps * 1.15), oy = 0.035 / (ps * 0.8);
      vec2 q1 = vec2((f.x - ox) / rs.x, (fract(f.y / rs.y) - 0.5));
      vec2 q2 = vec2((fract(f.x / rs.x) - 0.5), (f.y - oy) / rs.y);
      float d1 = length(vec2(q1.x, q1.y)), d2 = length(q2);
      float rr = 0.18;
      if (d1 < rr) { rv = 1.0 - d1 / rr; rg = vec2(q1.x, q1.y); }
      if (d2 < rr && 1.0 - d2 / rr > rv) { rv = 1.0 - d2 / rr; rg = q2; }
      if (max(fw.x, fw.y) < 0.04) { bump += normalize(rg + 1e-5) * rv * 0.55; albedo *= 1.0 + rv * 0.12; ao *= 1.0 - (1.0 - rv) * step(0.001, rv) * 0.2; }
    }
    albedo *= 1.0 - seam * 0.62; ao *= 1.0 - seam * 0.45; rough += seam * 0.15;
    // worn edges reveal primer, then bare steel
    float wearN = n3(lp * 9.0 + seed * 5.0) * 0.6 + n3(lp * 23.0) * 0.4;
    float wearMask = smoothstep(0.6, 0.66, wearN + lineNear * 0.18 + (kind == 14 ? 0.1 : 0.0) - (1.0 - uWear.x) * 0.45) * (1.0 - clean);
    float bare = smoothstep(0.66, 0.7, wearN + lineNear * 0.18 - (1.0 - uWear.x) * 0.45) * (1.0 - clean);
    albedo = mix(albedo, srgbToLin(vec3(0.36, 0.2, 0.13)), wearMask * 0.8);
    albedo = mix(albedo, vec3(0.32, 0.31, 0.3), bare); metal = mix(metal, 0.85, bare); rough = mix(rough, 0.35, bare);
    // rain streaks run down from seams
    float streak = nz(vec2(lp.x * 3.1 + lp.z * 2.7, lp.y * 0.12 + seed)) * nz(vec2(lp.x * 9.0 - lp.z * 7.0, lp.y * 0.4));
    albedo *= 1.0 - smoothstep(0.25, 0.55, streak) * 0.2 * uWear.y * (1.0 - clean);
    grime = 1.0;
    // edges: where the surface bends hard (bevels, lips, corners) paint is rubbed lighter and polished
    float bend = length(fwidth(vNormal)) / max(length(fwidth(vWorld)), 1e-5);
    float edge = smoothstep(7.0, 26.0, bend) * (1.0 - smoothstep(0.012, 0.05, length(fwidth(vWorld))));
    if (kind == 1) { albedo = mix(albedo, albedo * 1.55 + 0.012, edge * (clean > 0.5 ? 0.12 : 0.35 + 0.5 * uWear.x * smoothstep(0.35, 0.6, fine))); rough -= edge * 0.1; }
    if (clean > 0.5) {
      // a car's coat: fine metal flake under a deep gloss
      float flake = hash12(floor(lp.xz * 700.0) + floor(lp.y * 700.0) * 17.0);
      metal = 0.28; rough = 0.1 + fine * 0.03 + seam * 0.3;
      albedo *= 1.0 + (flake - 0.5) * 0.22 * (1.0 - smoothstep(0.001, 0.004, length(fwidth(lp))));
    }
    if (kind == 14) { float tip = smoothstep(0.0, 0.02, vPaint.z); albedo = mix(albedo, srgbToLin(vec3(0.85, 0.65, 0.1)), tip); }
  } else if (kind == 2) {
    // ---- tyre: tread blocks across the contact face, moulded sidewall
    albedo = vec3(0.022, 0.021, 0.02); rough = 0.86; metal = 0.0;
    float tread = vPaint.y;
    if (tread > 0.5) {
      vec2 tq = vec2(vUv.x * 9.0, vUv.y * 4.0);
      float lug = step(0.42, abs(fract(tq.x + abs(fract(tq.y) - 0.5) * 0.9) - 0.5));
      float groove = 1.0 - lug;
      ao *= 1.0 - groove * 0.55; albedo *= 1.0 - groove * 0.35;
      bump += vec2(dFdx(lug), dFdy(lug)) * 0.0;
    } else albedo *= 0.9 + fine * 0.2;
    // rubber stays dark: dust only on the lower part and the tread, not a coat of mud over the whole tyre
    grime = 0.35;
  } else if (kind == 3 || kind == 4) {
    // ---- track: cast links with grousers, rolling with the vehicle
    float s = vUv.x + (kind == 3 ? uTrack.x : uTrack.y);
    float link = fract(s / 0.17);
    float gap = smoothstep(0.0, 0.06, link) * smoothstep(1.0, 0.92, link);
    float grouser = smoothstep(0.35, 0.45, link) * smoothstep(0.65, 0.55, link);
    float pin = step(abs(fract(vUv.y * 2.0) - 0.5), 0.07);
    albedo = vec3(0.075, 0.068, 0.06) * (0.6 + 0.4 * gap) * (1.0 + grouser * 0.35);
    metal = 0.75; rough = mix(0.75, 0.4, grouser * smoothstep(0.3, 0.7, fine));
    ao *= 0.45 + 0.55 * gap; albedo *= 1.0 - pin * 0.3;
    bump += vec2(dFdx(gap), dFdy(gap)) * 0.0;
    grime = 2.0;
  } else if (kind == 5) {
    // ---- canvas
    float weave = abs(sin(vUv.x * 380.0)) * abs(sin(vUv.y * 380.0));
    albedo = srgbToLin(vTint.rgb) * (0.86 + weave * 0.14 + (big - 0.5) * 0.35);
    rough = 0.93; metal = 0.0; ao *= 0.85 + big * 0.15;
    grime = 1.0;
  } else if (kind == 6) {
    albedo = vec3(0.012, 0.014, 0.016); rough = 0.04 + fine * 0.04; metal = 0.0;
  } else if (kind == 7) {
    // ---- instrument dial: black face, luminous ticks, bezel ring
    vec2 q = vPaint.zw - 0.5; float r = length(q);
    float ang = atan(q.x, q.y);
    if (r > 0.5) discard;
    albedo = vec3(0.015); rough = 0.35; metal = 0.0;
    float ticks = 0.0;
    float rel = (ang + 2.356) / 4.712;
    if (rel > 0.0 && rel < 1.0) {
      float t10 = abs(fract(rel * 10.0 + 0.5) - 0.5);
      float t50 = abs(fract(rel * 50.0 + 0.5) - 0.5);
      ticks = max(step(t10, 0.06) * step(0.33, r) * step(r, 0.43), step(t50, 0.08) * step(0.38, r) * step(r, 0.43));
    }
    float style = vPaint.y;
    if (style > 1.5 && style < 2.5) { // artificial horizon ball
      float hz = q.y + sin(uTime * 0.0) * 0.0;
      albedo = hz > 0.0 ? srgbToLin(vec3(0.15, 0.3, 0.55)) : srgbToLin(vec3(0.25, 0.16, 0.08));
      ticks = step(abs(q.y), 0.012) * step(r, 0.42);
    }
    if (style > 2.5 && rel > 0.82 && rel < 1.0 && r > 0.38 && r < 0.43) albedo = srgbToLin(vec3(0.6, 0.06, 0.03));
    albedo = mix(albedo, vec3(0.75, 0.72, 0.6), ticks);
    emis = ticks * 1.6 * (0.3 + uTrack.w);
    if (r > 0.45) { albedo = vec3(0.3, 0.29, 0.27); metal = 1.0; rough = 0.3; emis = 0.0; }
  } else if (kind == 8) {
    // ---- decals: invented insignia, stencilled numbers and hazard stripes
    vec2 q = vPaint.zw - 0.5;
    int id = int(vPaint.y + 0.5);
    vec3 col = vec3(1.0); float cov = 0.0;
    if (id == 1) {        // Azure Concord: blue disc, white ring, white kite
      float r = length(q);
      cov = step(r, 0.48);
      col = srgbToLin(vec3(0.13, 0.25, 0.48));
      if (r > 0.35 && r < 0.42) col = vec3(0.82);
      if (abs(q.x) * 1.0 + abs(q.y) * 0.62 < 0.2) col = vec3(0.82);
      if (r < 0.05) col = srgbToLin(vec3(0.13, 0.25, 0.48));
    } else if (id == 2) { // Ember Pact: rust hexagon, black rim, pale chevron
      float h = sdHex(q.yx, 0.4);
      cov = step(h, 0.06);
      col = h > 0.0 ? vec3(0.02) : srgbToLin(vec3(0.62, 0.22, 0.06));
      float chev = sdBox(vec2(abs(q.x) * 0.7071 + (q.y + 0.05) * 0.7071 - 0.12, -abs(q.x) * 0.7071 + (q.y + 0.05) * 0.7071), vec2(0.17, 0.045));
      if (chev < 0.0 && h < 0.0) col = vec3(0.85, 0.8, 0.68);
    } else if (id == 3) { // hazard stripes
      cov = 1.0; col = fract((q.x + q.y) * 4.0) < 0.5 ? srgbToLin(vec3(0.85, 0.66, 0.08)) : vec3(0.015);
    } else if (id == 4) { // fin flash, three bars
      cov = step(abs(q.x), 0.48) * step(abs(q.y), 0.48);
      col = abs(q.x) < 0.16 ? srgbToLin(vec3(0.13, 0.25, 0.48)) : vec3(0.82);
    } else if (id == 5) { // fin flash, Ember
      cov = step(abs(q.x), 0.48) * step(abs(q.y), 0.48);
      col = abs(q.x) < 0.16 ? srgbToLin(vec3(0.62, 0.22, 0.06)) : vec3(0.02);
    } else if (id == 6) { // white walkway line
      cov = step(abs(q.y), 0.4) * (1.0 - step(abs(q.y), 0.3)) * step(abs(q.x), 0.49);
      col = vec3(0.7);
    } else if (id >= 100) { // two stencil digits
      int num = id - 100;
      vec2 u = vPaint.zw * vec2(2.6, 1.8);
      int dg = u.x < 1.3 ? num / 10 : num - (num / 10) * 10;
      vec2 lq = vec2(fract(u.x / 1.3) * 1.3 - 0.15, u.y - 0.1);
      cov = (lq.x > 0.0 && lq.x < 1.0 && lq.y > 0.0 && lq.y < 1.6) ? seg7(lq, dg) : 0.0;
      col = vec3(0.78, 0.76, 0.7);
    }
    float chip = n3(lp * 31.0 + seed);
    if (cov < 0.5 || chip > 0.86 - uWear.x * 0.12) discard;
    albedo = col * (0.92 + big * 0.1); rough = 0.55; metal = 0.0;
    grime = 1.0;
  } else if (kind == 9) {
    // ---- lamp: a fluted glass lens over a silvered bowl
    vec3 Vw = normalize(cameraPosition - vWorld);
    float nvL = max(dot(N, Vw), 0.0);
    float flute = 0.5 + 0.5 * sin((abs(N.x) > abs(N.z) ? lp.z : lp.x) * 260.0);
    float bowl = smoothstep(0.35, 0.95, nvL);
    albedo = srgbToLin(vTint.rgb) * mix(0.16, 0.8, bowl) * (0.8 + flute * 0.2); rough = 0.05; metal = 0.0;
    emis = vMat.w * uTrack.w;
  } else if (kind == 10 || kind == 13) {
    vec3 c = vec3(vUv * 0.7, ${LAYER.iron}.0);
    vec4 a = texture(uAlbedoArr, c), nr = texture(uNormalArr, c);
    albedo = srgbToLin(vTint.rgb) * (0.55 + a.rgb * 0.6);
    rough = 0.32 + nr.z * 0.25 + big * 0.15; metal = 0.92;
    bump += (nr.xy * 2.0 - 1.0) * 0.35;
    if (kind == 13) {
      // heat-tinted steel: straw, then purple, then blue bands along the pipe, sooty at the lip
      float hb = fract(vUv.y * 1.3 + big * 0.35);
      vec3 straw = srgbToLin(vec3(0.62, 0.5, 0.36)), purp = srgbToLin(vec3(0.42, 0.33, 0.42)), blue = srgbToLin(vec3(0.33, 0.38, 0.47));
      vec3 heat = mix(mix(straw, purp, smoothstep(0.15, 0.45, hb)), blue, smoothstep(0.5, 0.8, hb));
      albedo = mix(heat, vec3(0.09, 0.08, 0.075), 0.35 + smoothstep(0.35, 0.8, big) * 0.45) * vec3(1.0) * srgbToLin(vTint.rgb);
      rough = 0.38 + fine * 0.18; metal = 0.85;
    }
    grime = kind == 13 ? 0.0 : 0.6;
  } else if (kind == 11) {
    vec3 c = vec3(vUv, ${LAYER.oak_planks}.0);
    vec4 a = texture(uAlbedoArr, c), nr = texture(uNormalArr, c);
    albedo = a.rgb * srgbToLin(vTint.rgb) * 1.6; rough = nr.z; ao *= nr.w; metal = 0.0;
    bump += (nr.xy * 2.0 - 1.0) * 0.7;
    grime = 0.5;
  }
  else if (kind == 15) {
    // ---- modern jet skin: satin low-visibility paint, fine panel gaps on straight frames, flush fasteners,
    // access hatches, control surface hinges, coated leading edges and faint stains trailing aft
    int st = int(vPaint.y + 0.5); bool saw = st >= 4; st -= saw ? 4 : 0;
    float camo = max(uWear.w, 0.0);
    // two greys: the top darker with a soft wandering edge, the underside paler
    float under = smoothstep(0.12, -0.12, vNormal.y / max(length(vNormal), 1e-4) + (big - 0.5) * 0.5);
    vec3 paint = mix(uPaintA, uPaintB, under);
    if (camo > 0.0) paint = mix(paint, uPaintC, smoothstep(0.49, 0.535, fbm3(vec3(abs(lp.x) * 0.8, lp.y * 0.4, lp.z) * 0.34 + seed * 1.7)) * camo * (1.0 - under));
    vec3 aN = abs(N);
    // panel plane: straight frames across the airframe (constant z), stringers along it; surfaces use span and chord
    vec2 q, sc; float ca = 0.5;
    if (st == 0 || st == 3 && vPaint.w < 0.0) { q = vec2(lp.z, aN.y > 0.62 ? abs(lp.x) : lp.y + 10.0); sc = vec2(0.92, 0.46); }
    else { q = vec2(lp.z * 0.0 + vPaint.w, vPaint.z); sc = vec2(0.24, 0.17); ca = vPaint.w; }
    vec2 px = max(fwidth(q), vec2(1e-5));
    if (saw && st == 0) { float t = q.y * 3.2; q.x += (abs(fract(t) - 0.5) - 0.25) * 0.24; }
    vec2 g = q / sc; g.x += (hash12(vec2(floor(g.y), 3.0)) - 0.5) * 0.55; g.y += (hash12(vec2(floor(g.x), 9.0)) > 0.6 ? 0.5 : 0.0);
    vec2 cell = floor(g), f = fract(g); float h1 = hash12(cell + 1.3), h2 = hash12(cell * 1.7 + 5.1);
    vec2 dl = min(f, 1.0 - f) * sc; // distance to the panel edge, in q units
    // gaps are a few millimetres whatever the size of the wing: metres per unit of q from the screen derivatives
    vec2 mu = vec2(1.0); if (st == 1 || st == 2 || st == 3 && vPaint.w >= 0.0) { float wl = length(vec2(length(dpx), length(dpy))); mu = clamp(wl / max(vec2(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y)))), vec2(1e-6)), vec2(0.4), vec2(16.0)); }
    vec2 gw = (st == 0 ? 0.0034 : 0.005) / mu; float gapW = min(gw.x, gw.y);
    vec2 ln = (1.0 - smoothstep(gw * 0.6, gw + px * 0.75, dl)) * min(vec2(1.0), gw * 2.2 / px);
    float gap = max(ln.x, ln.y);
    // an access hatch with rounded corners in some panels
    float hatch = 0.0;
    if (h1 > 0.62) {
      vec2 hc = (f - 0.5) * sc, hs = sc * vec2(0.18 + h2 * 0.14, 0.2 + h1 * 0.1);
      float d = abs(sdBox(hc, hs - 0.012) - 0.012), pxm = max(px.x, px.y);
      hatch = (1.0 - smoothstep(gapW * 0.6, gapW + pxm, d)) * min(1.0, gapW * 2.4 / pxm);
      gap = max(gap, hatch * 0.8);
    }
    float hinge = 0.0;
    if (st == 1 || st == 2) {
      // flap, aileron or rudder: a hinge line across the chord and the split between them
      float hx = st == 1 ? 0.755 : 0.7, s0 = 0.07, s1 = st == 1 ? 0.95 : 0.86;
      float on = step(s0, vPaint.z) * step(vPaint.z, s1);
      vec2 hw = 0.0105 / mu, cov = min(vec2(1.0), hw * 2.2 / px);
      hinge = max(hinge, on * cov.x * (1.0 - smoothstep(hw.x * 0.6, hw.x + px.x * 0.75, abs(ca - hx))));
      if (st == 1) hinge = max(hinge, on * cov.x * (1.0 - smoothstep(hw.x * 0.4, hw.x * 0.8 + px.x * 0.75, abs(ca - 0.115))) * 0.8);
      float ends = min(abs(vPaint.z - s0), min(abs(vPaint.z - s1), st == 1 ? abs(vPaint.z - 0.53) : 9.0));
      hinge = max(hinge, step(hx, ca) * cov.y * (1.0 - smoothstep(hw.y * 0.6, hw.y + px.y * 0.75, ends)));
    }
    // fasteners along the panel edges, only close up
    float fast = 0.0;
    if (max(px.x, px.y) < (st == 0 ? 0.006 : 0.0022)) {
      float pit = st == 0 ? 0.05 : 0.016, in_ = pit * 0.42, r = pit * 0.13;
      vec2 a1 = vec2(dl.x - in_, (fract(q.y / pit) - 0.5) * pit), a2 = vec2((fract(q.x / pit) - 0.5) * pit, dl.y - in_);
      fast = 1.0 - smoothstep(r * 0.6, r, min(length(a1), length(a2)));
    }
    float tone = (h1 - 0.5) * 0.11 + (hash12(cell * 0.37 + 2.0) - 0.5) * 0.05;
    albedo = srgbToLin(paint) * vTint.rgb * (1.0 + tone + (big - 0.5) * 0.14);
    // coated edges: a paler band along leading and trailing edges and tips
    if (st >= 1) { float ed = max(max(step(ca, 0.045), step(0.972, ca)), step(0.962, vPaint.z)); albedo = mix(albedo, srgbToLin(uPaintC) * 1.12, ed * 0.6); }
    rough = 0.46 + (h2 - 0.5) * 0.08 + (fine - 0.5) * 0.08; metal = saw ? 0.34 : 0.12;
    // stains drawn aft from gaps by the airflow
    float strk = nz(vec2(lp.x * 2.3 + lp.y * 3.1 + seed, lp.z * 0.09)) * nz(vec2(lp.x * 7.0 - lp.y * 6.0, lp.z * 0.21));
    albedo *= 1.0 - smoothstep(0.24, 0.5, strk) * 0.22 * (0.35 + uWear.x);
    float cut = max(gap, hinge);
    albedo *= 1.0 - cut * 0.6 - fast * 0.22; ao *= 1.0 - cut * 0.4; rough += cut * 0.2;
    bump += (vec2(h1, h2) - 0.5) * 0.03;
  } else if (kind == 16) {
    // ---- inside a jet pipe: sooty liner that lights up with the engine, white hot at the flame holder
    float deep = sat(vPaint.y), heat = uTrack.x;
    albedo = mix(vec3(0.055, 0.05, 0.047), vec3(1.0, 0.36, 0.1), sat(heat * 1.4)); rough = 0.7; metal = 0.3;
    emis = heat * heat * mix(1.2, 16.0, deep * deep) * (0.9 + 0.1 * sin(uTime * 41.0 + lp.x * 9.0));
  } else if (kind == 17) {
    // ---- cockpit screens: 0 a map with rings, 1 engine bars, 2 attitude, 3 stores list
    vec2 q = vPaint.zw; int pg = int(vPaint.y + 0.5);
    vec3 c = vec3(0.004, 0.012, 0.016); vec2 e = q - 0.5; float w2 = max(fwidth(q.x), fwidth(q.y));
    #define LN(d) (1.0 - smoothstep(0.006, 0.006 + w2 * 1.2, abs(d)))
    if (pg == 0) { float r = length(e); c += vec3(0.02, 0.5, 0.25) * (LN(r - 0.15) + LN(r - 0.3) + LN(r - 0.44)) * 0.5; c += vec3(0.05, 0.12, 0.07) * step(0.5, fbm3(vec3(q * 3.0 + uTime * 0.02, seed))); float a = atan(e.x, e.y), sw = fract((a / 6.2832) - uTime * 0.25); c += vec3(0.02, 0.6, 0.3) * pow(sw, 8.0) * step(r, 0.44) * 0.6; }
    else if (pg == 1) { float i = floor(q.x * 6.0), hh = 0.35 + 0.45 * hash12(vec2(i, 2.0)) * (0.8 + 0.2 * sin(uTime + i)); float bar = step(abs(fract(q.x * 6.0) - 0.5), 0.28) * step(0.12, q.y) * step(q.y, hh); c += mix(vec3(0.05, 0.6, 0.3), vec3(0.8, 0.5, 0.05), step(0.68, q.y)) * bar; }
    else if (pg == 2) { c = e.y > 0.0 ? vec3(0.02, 0.12, 0.35) : vec3(0.18, 0.09, 0.02); c += vec3(0.8) * (LN(e.y) + LN(fract(q.y * 6.0) - 0.5) * step(abs(e.x), 0.12) * 0.5) ; c += vec3(0.8, 0.7, 0.05) * LN(e.y + 0.02) * step(0.12, abs(e.x)) * step(abs(e.x), 0.24); }
    else { float row = floor(q.y * 8.0); c += vec3(0.04, 0.55, 0.65) * step(0.3, fract(q.y * 8.0)) * step(fract(q.y * 8.0), 0.7) * step(0.1, q.x) * step(q.x, 0.3 + 0.55 * hash12(vec2(row, 4.0))) * step(0.35, hash12(floor(vec2(q.x * 26.0, row)))); }
    vec2 b = step(abs(e), vec2(0.485)); float on = b.x * b.y;
    albedo = mix(vec3(0.02), max(c, vec3(0.001)), on); emis = on * 5.0; rough = 0.16; metal = 0.0;
  }
  // ---- grime: road dirt climbs up from below, dust settles on top faces
  if (grime > 0.0) {
    float low = smoothstep(1.1, -0.1, lp.y);
    float dmask = sat(low * (0.55 + big * 0.9) + step(0.75, N.y) * smoothstep(0.55, 0.8, big) * 0.35) * uWear.y * min(grime, 1.4);
    if (grime > 1.5) dmask = max(dmask, (0.4 + fine * 0.5) * uWear.y);
    vec3 mud = srgbToLin(vec3(0.33, 0.28, 0.21)) * (0.8 + fine * 0.4);
    albedo = mix(albedo, mud, dmask * 0.8); rough = mix(rough, 0.92, dmask); metal *= 1.0 - dmask;
    // snow sticks to upward faces
    float sn = uSnow * smoothstep(0.6, 0.9, N.y) * smoothstep(0.35, 0.6, big + fine * 0.3);
    albedo = mix(albedo, vec3(0.8, 0.83, 0.88), sn); rough = mix(rough, 0.7, sn); metal *= 1.0 - sn;
  }
  // ---- fire damage: soot, burnt paint, heat tint
  if (uWear.z > 0.0 && kind != 7) {
    float burn = smoothstep(0.25, 0.6, big + uWear.z * 0.8 - 0.4 + fine * 0.15) * uWear.z;
    albedo = mix(albedo, vec3(0.018, 0.016, 0.014) + vec3(0.06, 0.025, 0.01) * fine, burn);
    rough = mix(rough, 0.95, burn); metal *= 1.0 - burn * 0.8;
  }
  if (bump != vec2(0.0)) N = normalize(N + T * bump.x + Bt * bump.y);
  if (uWetness > 0.0) { albedo *= 1.0 - 0.3 * uWetness; rough = mix(rough, 0.2, uWetness); }
  if (uHit > 0.0) emis = max(emis, uHit * 1.5);
  writeG(albedo, sat(ao), N, sat(rough), sat(metal), uLight, emis, 0.0, 6.0, 1.0, 2.0);
}`;

// canopy, windscreen and porthole glass: forward-rendered over the lit scene with sky and screen reflections
const G_VGLASS_VERT = /* glsl */`
precision highp float;
in vec4 aTint;
out vec3 vWorld; out vec3 vNormal; out vec4 vTint;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz; vNormal = mat3(modelMatrix) * normal; vTint = aTint;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const G_VGLASS_FRAG = /* glsl */`
${G_FORWARD_COMMON}
uniform vec4 uLight;
uniform float uDamage;
in vec3 vWorld; in vec3 vNormal; in vec4 vTint;
layout(location=0) out vec4 o;
void main(){
  vec2 suv = gl_FragCoord.xy / uRes;
  vec3 toCam = uCamPos - vWorld; float dist = length(toCam); vec3 V = toCam / dist;
  vec3 N = normalize(vNormal); if (dot(N, V) < 0.0) N = -N;
  float noise = ign(gl_FragCoord.xy, uFrame);
  float grime = texture(uNoiseTex, vWorld.xz * 0.9 + vWorld.y * 0.7).a;
  vec3 behind = textureLod(uScene, suv + N.xy * 0.004, 0.0).rgb * srgbToLin(vTint.rgb);
  float nv = max(dot(N, V), 0.001);
  float fres = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  vec3 R = reflect(-V, N);
  float skyV = pow(sat(uLight.a), 2.0);
  vec3 refl = skyReflect(R, vWorld, skyV) + uLight.rgb * uLight.rgb * 0.3;
  if (uSSRSteps > 0) { vec4 hit = traceScreen(vWorld, R, noise); refl = mix(refl, hit.rgb, hit.a); }
  vec3 col = mix(behind * (1.0 - vTint.a * 0.5), refl, fres);
  // scuffed perspex: faint haze lit by the sun
  float haze = smoothstep(0.55, 0.85, grime) * 0.06 + uDamage * smoothstep(0.4, 0.6, grime) * 0.5;
  col = mix(col, (shIrradiance(N) * skyV + uLightColor * max(dot(N, uLightDir), 0.0) * 0.1) * 0.35, haze);
  vec3 H = normalize(uLightDir + V);
  col += uLightColor * min(D_GGX(max(dot(N, H), 0.0), 0.012) * 0.04, 30.0) * smoothstep(0.1, 0.5, uLight.a) * sunShadow(vWorld, N, noise, false);
  if (uUnderwater < 0.5) col = aerial(col, -V, dist, uLight.a);
  o = vec4(col, 1.0);
}`;

const VMat = {
  ready: false,
  init() {
    if (this.ready) return;
    this.ready = true;
    const u = Object.assign(uni('uAlbedoArr', 'uNormalArr', 'uExtraArr', 'uNoiseTex', 'uTime', 'uFrame'), {
      uLight: { value: V4(0, 0, 0, 1) }, uPaintA: { value: V3(0.3, 0.32, 0.2) }, uPaintB: { value: V3(0.2, 0.18, 0.12) }, uPaintC: { value: V3(0.1, 0.1, 0.08) },
      uWear: { value: V4(0.5, 0.5, 0, 0) }, uTrack: { value: V4(0, 0, 0, 0) }, uHit: { value: 0 }, uWetness: { value: 0 }, uSnow: { value: 0 }, uPartOff: { value: V3() }, uCockClip: { value: V4(0, 0, 0, 0) },
    });
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: G_VEH_VERT, fragmentShader: G_VEH_FRAG, uniforms: u, side: THREE.DoubleSide });
    this.shadowMat = makeModelShadowMaterial();
    const fu = Pipeline._forwardUniforms();
    fu.uScene = Pipeline.waterMat.uniforms.uScene; fu.uOpaqueDepth = Pipeline.waterMat.uniforms.uOpaqueDepth;
    this.glassMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: G_VGLASS_VERT, fragmentShader: G_VGLASS_FRAG, side: THREE.DoubleSide, uniforms: Object.assign(fu, { uLight: { value: V4(0, 0, 0, 1) }, uDamage: { value: 0 } }) });
    this.mat.name = 'veh'; this.shadowMat.name = 'vehShadow'; this.glassMat.name = 'vehGlass'; // BX perf: names for the draw call probes
  },
  // per-mesh uniforms come from the owning vehicle's look block
  bindMesh(mesh, look, partOff) {
    mesh.userData.look = look; mesh.userData.partOff = partOff || V3();
    mesh.onBeforeRender = (r, s, c, g, material) => {
      const L = mesh.userData.look, U2 = material.uniforms;
      if (!U2 || !L) return;
      U2.uLight.value.copy(L.light);
      if (U2.uPaintA) {
        U2.uPaintA.value.copy(L.paintA); U2.uPaintB.value.copy(L.paintB); U2.uPaintC.value.copy(L.paintC);
        U2.uWear.value.set(L.wear, L.dirt, L.damage, L.camo); U2.uTrack.value.set(L.trackL, L.trackR, L.seed, L.lamps);
        U2.uHit.value = L.hit; U2.uWetness.value = U.uWetness.value * L.exposed; U2.uSnow.value = L.snow; U2.uPartOff.value.copy(mesh.userData.partOff); if (L.clip) U2.uCockClip.value.copy(L.clip); else U2.uCockClip.value.set(0, 0, 0, 0);
      } else if (U2.uDamage) U2.uDamage.value = L.damage;
      material.uniformsNeedUpdate = true;
    };
  },
};

// ---------------------------------------------------------------- modelling kit
// VB writes each part into a full-detail builder and (unless marked as detail) a far LOD builder.
class VB {
  constructor() { this.full = new ModelBuilder(); this.lod = new ModelBuilder(); this.paint = []; this.paintLod = []; this.glass = new ModelBuilder(); this.detail = false; }
  _wrap(fn, o) {
    const run = (mb, arr) => { const n0 = mb.n; fn(mb); const p = o.paint || [o.kind === undefined ? VK.paint : o.kind, o.py === undefined ? 0 : o.py, 0, 0]; for (let i = n0; i < mb.n; i++) arr.push(p[0], p[1], o.decalUv ? o.decalUv[(i - n0) % 4][0] : p[2], o.decalUv ? o.decalUv[(i - n0) % 4][1] : p[3]); };
    if (!o.lodOnly) run(this.full, this.paint);
    if (!(this.detail || o.detail)) run(this.lod, this.paintLod);
  }
  // options: kind (VK), color, rough, metal, emissive, layer, py (panel size or style), detail
  // BX: painted body panels get softly rounded edges (a hard box edge read as crude); thin trim stays sharp
  box(c, h, o = {}, axes) { if (!axes && o.kind === VK.paint && Math.min(h[0], h[1], h[2]) >= 0.035 && !o.sharp) return this.bbox(c, h, Math.min(0.05, Math.min(h[0], h[1], h[2]) * 0.32), o); this._wrap((mb) => mb.box(c, h, o, axes), o); return this; }
  tube(pts, r, seg, o = {}, squash) { this._wrap((mb) => mb.tube(pts, r, seg, o, squash), o); return this; }
  ellipsoid(c, r, su, sv, o = {}, deform, axes) { if (GEO_BODY(o)) { su = Math.min(su, 8); sv = Math.min(sv, 4); } this._wrap((mb) => mb.ellipsoid(c, r, su, sv, o, deform, axes), o); return this; }
  // a ring loft: rings is an array of arrays of [x,y,z] with equal counts, closed loops; caps close the ends
  rings(rings, o = {}, caps = [true, true]) { this._wrap((mb) => loftRings(mb, rings, o, caps), o); return this; }
  // bevelled box: an octagonal-section loft so edges catch the light
  bbox(c, h, bev, o = {}, rot) {
    const b = Math.min(bev, h[0] * 0.9, h[1] * 0.9, h[2] * 0.45);
    const ring = (z, k) => { const x = h[0] - b * (1 - k), y = h[1] - b * (1 - k); return [[x, h[1] - b + b * k - (h[1] - y), z], [x - b * k, h[1] - (1 - k) * b + 0, z], [-(x - b * k), h[1] - (1 - k) * b, z], [-x, h[1] - b + b * k - (h[1] - y), z], [-x, -(h[1] - b + b * k - (h[1] - y)), z], [-(x - b * k), -(h[1] - (1 - k) * b), z], [x - b * k, -(h[1] - (1 - k) * b), z], [x, -(h[1] - b + b * k - (h[1] - y)), z]]; };
    const rs = [ring(-h[2], 0), ring(-h[2] + b, 1), ring(h[2] - b, 1), ring(h[2], 0)].map((r) => r.map((p) => xform(p, c, rot)));
    return this.rings(rs, o);
  }
  // lathe: profile of [r, z] pairs revolved around the local Z axis, then placed with c and rot
  lathe(profile, seg, o = {}, c = [0, 0, 0], rot) {
    if (GEO_BODY(o)) seg = Math.min(seg, 8); const ph = seg === 8 ? 0.5 : 0;   // eight flat sides, one of them square on
    const rs = profile.map(([r, z]) => { const ring = []; for (let s = 0; s < seg; s++) { const a = ((s + ph) / seg) * Math.PI * 2; ring.push(xform([Math.cos(a) * r, Math.sin(a) * r, z], c, rot)); } return ring; });
    return this.rings(rs, o, o.noCap ? [false, false] : [profile[0][0] > 0.001, profile[profile.length - 1][0] > 0.001]);
  }
  cyl(c, r, len, seg, o = {}, rot) { return this.lathe([[r, -len / 2], [r, len / 2]], seg, o, c, rot); }
  // flat decal quad: centre, normal, up hint, size, emblem id
  decal(c, n, up, size, id, o = {}) {
    const N = v3norm(n), R = v3norm(v3cross(up, N)), Up = v3cross(N, R);
    const hw = size[0] / 2, hh = size[1] / 2, off = 0.006;
    const P = (a, b) => v3add(v3add(v3add(c, v3mul(N, off)), v3mul(R, a)), v3mul(Up, b));
    const pts = [P(-hw, -hh), P(hw, -hh), P(hw, hh), P(-hw, hh)];
    const dopt = Object.assign({ kind: VK.decal, py: id, detail: o.detail, decalUv: [[0, 0], [1, 0], [1, 1], [0, 1]] }, o);
    dopt.paint = [VK.decal, id, 0, 0];
    (this.decals = this.decals || []).push({ n: this.full.n, l: this.detail || o.detail ? -1 : this.lod.n, c, N, up, hw, hh });
    this._wrap((mb) => mb.quad(pts, [[0, 0], [1, 0], [1, 1], [0, 1]], dopt, [N, N, N, N]), dopt);
    return this;
  }
  // instrument dial facing n
  gauge(c, n, up, r, style = 0, kind, max) {
    (this.gauges = this.gauges || []).push({ c, n, up, r, kind: kind || (style === 3 ? 'rpm' : style === 2 ? 'none' : 'speed'), max: max || (style === 3 ? 1 : 120) });
    if (style === 2) this.gauges.pop();
    const N = v3norm(n), R = v3norm(v3cross(up, N)), Up = v3cross(N, R);
    const P = (a, b) => v3add(v3add(v3add(c, v3mul(N, 0.003)), v3mul(R, a)), v3mul(Up, b));
    const pts = [P(-r, -r), P(r, -r), P(r, r), P(-r, r)];
    const o = { paint: [VK.gauge, style, 0, 0], decalUv: [[0, 0], [1, 0], [1, 1], [0, 1]], detail: true };
    this._wrap((mb) => mb.quad(pts, [[0, 0], [1, 0], [1, 1], [0, 1]], o, [N, N, N, N]), o);
    return this;
  }
  // glass goes to its own forward-rendered geometry; tint is the colour seen through it, a = haze
  glassRings(rings, tint = [0.86, 0.92, 0.95], haze = 0.15, caps = [false, false], open = true) { loftRings(this.glass, rings, { color: tint, ao: haze, open }, caps); this._lodGlass(rings, caps, open); return this; }
  glassQuad(pts, tint = [0.86, 0.92, 0.95], haze = 0.15) { this.glass.quad(pts, [[0, 0], [1, 0], [1, 1], [0, 1]], { color: tint, ao: haze }); const o = { kind: VK.darkglass }; const run = (mb, arr) => { const n0 = mb.n; mb.quad(pts, [[0, 0], [1, 0], [1, 1], [0, 1]], o); for (let i = n0; i < mb.n; i++) arr.push(VK.darkglass, 0, 0, 0); }; run(this.lod, this.paintLod); return this; }
  // BX: every marking is laid on the flat panel under it, whatever the panel's slope
  snapDecals() {
    if (!this.decals) return;
    const P = this.full.pos, I = this.full.idx, T = [], at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    for (let i = 0; i < I.length; i += 3) { const k = this.paint[I[i] * 4]; if (k === VK.paint || k === VK.skin || k === VK.canvas) T.push(I[i], I[i + 1], I[i + 2]); }
    const cast = (O, N, reach) => {
      const D = v3mul(N, -1); let best = 1e9, bn = null;
      for (let i = 0; i < T.length; i += 3) {
        const a = at(T[i]), e1 = v3sub(at(T[i + 1]), a), e2 = v3sub(at(T[i + 2]), a), h = v3cross(D, e2), det = v3dot(e1, h); if (Math.abs(det) < 1e-9) continue;
        const s = v3sub(O, a), u = v3dot(s, h) / det; if (u < -1e-4 || u > 1.0001) continue;
        const q = v3cross(s, e1), v = v3dot(D, q) / det; if (v < -1e-4 || u + v > 1.0001) continue;
        const t = v3dot(e2, q) / det; if (t > 0 && t < best && t < reach) { let n = v3norm(v3cross(e1, e2)); if (v3dot(n, N) < 0) n = v3mul(n, -1); if (v3dot(n, N) > 0.6) { best = t; bn = n; } }
      }
      return bn && { t: best, n: bn };
    };
    for (const d of this.decals) {
      const reach = 0.4, O = v3add(d.c, v3mul(d.N, reach)), hit = cast(O, d.N, reach * 2); if (!hit) continue;
      const bn = hit.n, R = v3norm(v3cross(d.up, bn)), U = v3cross(bn, R), c0 = v3add(O, v3mul(d.N, -hit.t)); let lift = 0;
      // a panel can bend a little under the marking: lift it just clear of the highest spot
      for (const [a, b] of [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = cast(v3add(v3add(v3add(c0, v3mul(R, a * d.hw)), v3mul(U, b * d.hh)), v3mul(bn, 0.1)), bn, 0.12); if (h) lift = Math.max(lift, 0.1 - h.t); }
      const c = v3add(c0, v3mul(bn, 0.008 + lift));
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => { const p = v3add(v3add(c, v3mul(R, a * d.hw)), v3mul(U, b * d.hh)); for (const [mb, i0] of [[this.full, d.n], [this.lod, d.l]]) if (i0 >= 0) for (let j = 0; j < 3; j++) { mb.pos[(i0 + k) * 3 + j] = p[j]; mb.nrm[(i0 + k) * 3 + j] = bn[j]; } });
    }
  }
  _lodGlass(rings, caps, open) { const o = { kind: VK.darkglass, open }; const n0 = this.lod.n; loftRings(this.lod, rings, o, caps); for (let i = n0; i < this.lod.n; i++) this.paintLod.push(VK.darkglass, 0, 0, 0); }
  build() {
    if (!this.flat) { this.flat = true; this.snapDecals(); flatShade(this.full, this.paint); flatShade(this.lod, this.paintLod); flatShade(this.glass); }
    const mk = (mb, paint) => { if (!mb.n) return null; const g = mb.geometry(); g.setAttribute('aPaint', new THREE.Float32BufferAttribute(paint, 4)); return g; };
    const out = { full: mk(this.full, this.paint), lod: mk(this.lod, this.paintLod), glass: null };
    if (this.glass.n) { const g = this.glass.geometry(); out.glass = g; }
    if (out.full) out.tris = this.full.idx.length / 3;
    return out;
  }
}
// BX: vehicles belong to a block world, so bodies, wings and canopies are flat panels with crisp edges, not curves
const GEO_BODY = (o) => o.kind === VK.paint || o.kind === VK.skin || o.kind === undefined && !o.paint && !o.color;
function flatShade(mb, paint) {
  const FLAT = new Set([VK.paint, VK.skin, VK.exhaust, VK.canvas, VK.darkglass]), I = mb.idx, P = mb.pos, src = mb.n, seen = new Map();
  const cross = (i) => { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; return v3cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]); };
  const copy = (i, n) => {
    const key = i + '/' + n[0].toFixed(3) + '/' + n[1].toFixed(3) + '/' + n[2].toFixed(3), old = seen.get(key); if (old !== undefined) return old;
    for (const [arr, w] of [[mb.pos, 3], [mb.uv, 2], [mb.mat, 4], [mb.tint, 4], [mb.bone, 4], ...(paint ? [[paint, 4]] : [])]) for (let k = 0; k < w; k++) arr.push(arr[i * w + k]);
    mb.nrm.push(n[0], n[1], n[2]); seen.set(key, mb.n); return mb.n++;
  };
  for (let i = 0; i < I.length; i += 3) {
    if (I[i] >= src || paint && !FLAT.has(paint[I[i] * 4])) continue;
    let n = cross(i), m = 1;
    if (i + 5 < I.length && I[i + 3] === I[i] && I[i + 4] === I[i + 2]) { const q = cross(i + 3), la = v3len(n), lb = v3len(q); if (la < 1e-9 || lb < 1e-9 || v3dot(n, q) > 0.94 * la * lb) { n = v3add(n, q); m = 2; } }  // the two halves of a panel share one normal
    if (v3len(n) < 1e-10) continue;
    n = v3norm(n); for (let k = 0; k < m * 3; k++) I[i + k] = copy(I[i + k], n);
    if (m === 2) i += 3;
  }
}
// an eight-sided section: flat sides, top and belly joined by flat bevels. e: how square (under 1.9 it pinches to a chine)
function geoSect(z, w, ht, hb, cy, et = 2.2, eb = et, cx = 0) {
  const k = (e) => (e < 1.9 ? 0.4 * clamp((e - 1.4) / 0.5, 0.02, 1) : Math.pow(2, 1 - 1 / e) - 1), a = k(et), b = k(eb), ta = Math.max(a, 0.36), tb = Math.max(b, 0.36);
  return [[1, a * ht], [ta, ht], [-ta, ht], [-1, a * ht], [-1, -b * hb], [-tb, -hb], [tb, -hb], [1, -b * hb]].map(([x, y]) => [cx + x * w, cy + y, z]);
}
// cut the top of such a section level at height y
function geoCut(r, y) {
  r = r.map((p) => p.slice());
  for (const [i, j] of [[0, 1], [3, 2]]) { if (r[j][1] <= y) continue; if (r[i][1] >= y) { r[j][0] = lerp(r[i][0], r[j][0], 0.3); r[i][1] = r[j][1] = y; } else { r[j][0] = lerp(r[i][0], r[j][0], (y - r[i][1]) / (r[j][1] - r[i][1])); r[j][1] = y; } }
  return r;
}
// straight lines through rows of numbers keyed by their first column
function lineRows(rows) { return (z) => { let i = 0; while (i < rows.length - 2 && z > rows[i + 1][0]) i++; const k = clamp((z - rows[i][0]) / (rows[i + 1][0] - rows[i][0]), 0, 1); return rows[i].map((v, j) => lerp(v, rows[i + 1][j], k)); }; }
// rotate (Euler XYZ, radians) then translate
function xform(p, c = [0, 0, 0], rot) {
  let [x, y, z] = p;
  if (rot) {
    const [rx, ry, rz] = rot;
    if (rx) { const cs = Math.cos(rx), sn = Math.sin(rx); [y, z] = [y * cs - z * sn, y * sn + z * cs]; }
    if (ry) { const cs = Math.cos(ry), sn = Math.sin(ry); [x, z] = [x * cs + z * sn, -x * sn + z * cs]; }
    if (rz) { const cs = Math.cos(rz), sn = Math.sin(rz); [x, y] = [x * cs - y * sn, x * sn + y * cs]; }
  }
  return [x + c[0], y + c[1], z + c[2]];
}
function loftRings(mb, rings, o, caps = [true, true]) {
  const nR = rings.length, nS = rings[0].length;
  // UVs in metres: u around the ring, v along the loft
  const vAcc = [0];
  for (let i = 1; i < nR; i++) { let d = 0; for (let s = 0; s < nS; s++) d += v3len(v3sub(rings[i][s], rings[i - 1][s])); vAcc.push(vAcc[i - 1] + d / nS); }
  // orientation: sum the outward test over a whole ring pair (one sample is unreliable on thin airfoil rings)
  let flip = false;
  if (nR > 1) {
    let acc = 0;
    for (let k = 0; k < Math.min(nR - 1, 3); k++) {
      const ra = rings[k], rb = rings[k + 1], cm = ringCenter(ra);
      for (let s2 = 0; s2 < nS; s2++) acc += v3dot(v3cross(v3sub(ra[(s2 + 1) % nS], ra[s2]), v3sub(rb[s2], ra[s2])), v3sub(ra[s2], cm));
    }
    flip = acc < 0;
  }
  const idx = [];
  for (let i = 0; i < nR; i++) {
    const row = []; let u = 0;
    for (let s = 0; s <= nS; s++) {
      const p = rings[i][s % nS];
      if (s > 0) u += v3len(v3sub(p, rings[i][(s - 1) % nS]));
      // smooth normal from neighbours around and along
      const a = rings[i][(s + 1) % nS], b = rings[i][(s + nS - 1) % nS];
      const f = rings[Math.min(nR - 1, i + 1)][s % nS], k = rings[Math.max(0, i - 1)][s % nS];
      let n = v3cross(v3sub(a, b), v3sub(f, k));
      if (v3len(n) < 1e-9) n = v3sub(p, ringCenter(rings[i]));
      else if (flip) n = [-n[0], -n[1], -n[2]];
      row.push(mb.vert(p, v3norm(n), u * (o.uvScale || 1), vAcc[i] * (o.uvScale || 1), o));
    }
    idx.push(row);
  }
  // orientation check so faces point outward
  for (let i = 0; i < nR - 1; i++) for (let s = 0; s < (o.open ? nS - 1 : nS); s++) {
    const a = idx[i][s], b = idx[i][s + 1], c = idx[i + 1][s + 1], d = idx[i + 1][s];
    if (flip) mb.quadIdx(a, d, c, b); else mb.quadIdx(a, b, c, d);
  }
  for (const [end, on] of [[0, caps[0]], [nR - 1, caps[1]]]) {
    if (!on) continue;
    const ring = rings[end], cc = ringCenter(ring);
    const other = ringCenter(rings[end === 0 ? Math.min(1, nR - 1) : Math.max(0, nR - 2)]);
    const n = v3norm(v3sub(cc, other));
    const ci = mb.vert(cc, n, 0, 0, o);
    const ids = ring.map((p) => mb.vert(p, n, (p[0] - cc[0]) + (p[2] - cc[2]), p[1] - cc[1], o));
    for (let s = 0; s < nS; s++) {
      const t = [ci, ids[s], ids[(s + 1) % nS]];
      const fn = v3cross(v3sub(ring[s], cc), v3sub(ring[(s + 1) % nS], cc));
      if (v3dot(fn, n) < 0) mb.tri(t[0], t[2], t[1]); else mb.tri(t[0], t[1], t[2]);
    }
  }
}
function ringCenter(r) { let x = 0, y = 0, z = 0; for (const p of r) { x += p[0]; y += p[1]; z += p[2]; } return [x / r.length, y / r.length, z / r.length]; }
// superellipse cross-section in the XY plane at depth z: half width w, top height ht, bottom depth hb, centre y, exponent e
function sect(z, w, ht, hb, cy, seg = 16, e = 2.4, flatBottom = 0) {
  if (seg > 8 && !flatBottom) return geoSect(z, w, ht, hb, cy, e);
  const out = [];
  for (let s = 0; s < seg; s++) {
    const a = (s / seg) * Math.PI * 2;
    const c = Math.cos(a), sn = Math.sin(a);
    const x = w * Math.sign(c) * Math.pow(Math.abs(c), 2 / e);
    let y = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / e);
    y = y > 0 ? y * ht : y * hb;
    if (flatBottom && y < -hb * (1 - flatBottom)) y = -hb * (1 - flatBottom);
    out.push([x, cy + y, z]);
  }
  return out;
}
// airfoil cross-section in the XZ plane (chord along -Z from the leading edge at z0), thickness ratio t, placed at span position x
function airfoil(x, z0, chord, t, y = 0, n = 9, twist = 0) {
  const top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const xc = (1 - Math.cos((i / n) * Math.PI)) / 2;
    const yt = 5 * t * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc * xc + 0.2843 * xc ** 3 - 0.1036 * xc ** 4) * chord;
    const zz = z0 + xc * chord;
    top.push([x, y + yt * 1.15 - twist * (xc - 0.25) * chord, zz]); bot.push([x, y - yt * 0.85 - twist * (xc - 0.25) * chord, zz]);
  }
  return top.concat(bot.reverse().slice(1, -1));
}
// BX: a tyre that reads as a tyre: a rounded carcass with a bulging sidewall, a raised bead line where it meets the
// rim, a tread face with shoulder blocks; and a rim that reads as a wheel. style 'alloy' (civilian): five split spokes
// in silver over a dark dish, a chrome cap; otherwise pressed steel: a painted dish with a bright lip, round lightening
// holes, a hub and lug nuts. Axle along X, centre at origin; the outer face is +X.
function wheelModel(vb, r, w, o = {}) {
  const rr = r * (o.rim || 0.6), hw = w / 2, R = [0, Math.PI / 2, 0], S = 30, O = [0, 0, 0];
  const rub = { kind: VK.tyre, py: 0, noCap: true }, tread = { kind: VK.tyre, py: 1, noCap: true }; // noCap: no end discs, so the rim shows
  const side = (s) => [[rr * 0.99, s * hw * 0.78], [rr * 1.06, s * hw * 0.9], [lerp(rr, r, 0.4), s * hw * 1.0], [lerp(rr, r, 0.72), s * hw * 1.0], [r * 0.965, s * hw * 0.9]];
  vb.lathe(side(-1), S, rub, O, R);
  vb.lathe([[r * 0.965, -hw * 0.9], [r * 0.995, -hw * 0.72], [r, -hw * 0.5], [r, hw * 0.5], [r * 0.995, hw * 0.72], [r * 0.965, hw * 0.9]], S, tread, O, R);
  vb.lathe(side(1).reverse(), S, rub, O, R);
  // both faces are finished alike (some vehicles mount every wheel the same way round), mirrored through x = 0
  const alloy = o.style === 'alloy';
  // painted silver rather than mirror metal: a mirror only reflects the dark wheel arch, so it read as a black disc
  const lipC = alloy ? { kind: VK.plain, color: [0.8, 0.81, 0.83], metal: 0.25, rough: 0.3 } : { kind: VK.plain, color: [0.62, 0.61, 0.58], metal: 0.2, rough: 0.45 };
  const dish = alloy ? { kind: VK.plain, color: [0.34, 0.35, 0.37], rough: 0.5, metal: 0.15 } : (o.rimOpt || { kind: VK.paint, py: -1 });
  for (const sd of [1, -1]) {
    const L = (prof) => (sd > 0 ? prof : prof.map(([rad, ax]) => [rad, -ax]).reverse());
    // the bead line: a thin raised ring of rubber just outside the rim
    vb.lathe(L([[rr * 1.1, hw * 0.93], [rr * 1.13, hw * 0.96], [rr * 1.16, hw * 0.93]]), S, { kind: VK.plain, color: [0.05, 0.05, 0.05], rough: 0.7, noCap: true }, O, R); // noCap: a capped ring is a disc over the rim
    // the rim lip (bright), then the dish stepping in toward the hub
    vb.lathe(L([[rr * 1.02, hw * 0.8], [rr * 1.0, hw * 0.9], [rr * 0.92, hw * 0.9], [rr * 0.88, hw * 0.78]]), S, Object.assign({ noCap: true }, lipC), O, R);
    vb.lathe(L([[rr * 0.88, hw * 0.78], [rr * 0.6, hw * 0.62], [rr * 0.3, hw * 0.66], [0.001, hw * 0.7]]), S, dish, O, R);
    if (alloy) {
      // five split spokes from the hub to the lip, slightly proud of the dish
      for (let i = 0; i < 5; i++) for (const d of [-0.11, 0.11]) {
        const a = (i / 5) * Math.PI * 2 + d, ca = Math.cos(a), sa = Math.sin(a);
        vb.tube([[sd * hw * 0.74, ca * rr * 0.22, sa * rr * 0.22], [sd * hw * 0.8, ca * rr * 0.88, sa * rr * 0.88]], [rr * 0.07, rr * 0.05], 6, lipC);
      }
      vb.cyl([sd * hw * 0.78, 0, 0], rr * 0.2, hw * 0.12, 14, { kind: VK.plain, color: [0.88, 0.89, 0.9], metal: 0.35, rough: 0.25 }, [0, Math.PI / 2, 0]);
    } else {
      // round lightening holes in the dish, a hub, lug nuts
      const nh = o.bolts && o.bolts > 6 ? 8 : 6;
      for (let i = 0; i < nh; i++) { const a = (i / nh + 0.5 / nh) * Math.PI * 2; vb.cyl([sd * hw * 0.68, Math.cos(a) * rr * 0.62, Math.sin(a) * rr * 0.62], rr * 0.11, 0.012, 10, { kind: VK.plain, color: [0.03, 0.03, 0.03], rough: 0.8 }, [0, Math.PI / 2, 0]); }
      vb.cyl([sd * hw * 0.76, 0, 0], rr * 0.24, hw * 0.16, 12, lipC, [0, Math.PI / 2, 0]);
      if (!o.noBolts) for (let i = 0; i < (o.bolts || 6); i++) { const a = (i / (o.bolts || 6)) * Math.PI * 2; vb.cyl([sd * hw * 0.84, Math.cos(a) * rr * 0.32, Math.sin(a) * rr * 0.32], rr * 0.035, hw * 0.08, 6, { kind: VK.plain, color: [0.72, 0.7, 0.66], metal: 0.3, rough: 0.4, detail: true }, [0, Math.PI / 2, 0]); }
    }
  }
}
// seated crew figure in a field uniform, helmet and webbing; facing -Z, hip at origin
function crewModel(vb, o = {}) {
  const cloth = { layer: LAYER.cloth, color: o.uniform || [0.42, 0.42, 0.3], kind: VK.plain, rough: 0.9 };
  const skin = { layer: LAYER.skin, color: [0.86, 0.68, 0.55], kind: VK.plain };
  const helm = { kind: VK.paint, py: -1 };
  const strap = { layer: LAYER.leather, color: [0.45, 0.36, 0.24], kind: VK.plain };
  vb.bbox([0, 0.32, 0.02], [0.19, 0.27, 0.12], 0.05, cloth);             // torso
  vb.box([0, 0.32, -0.125], [0.17, 0.2, 0.012], strap);                   // webbing front
  vb.bbox([0, 0.02, -0.18], [0.18, 0.09, 0.25], 0.04, cloth);             // thighs
  vb.bbox([-0.1, -0.24, -0.4], [0.07, 0.24, 0.07], 0.03, cloth); vb.bbox([0.1, -0.24, -0.4], [0.07, 0.24, 0.07], 0.03, cloth);   // shins
  vb.box([-0.1, -0.47, -0.46], [0.065, 0.04, 0.12], { color: [0.12, 0.1, 0.08], rough: 0.6 }); vb.box([0.1, -0.47, -0.46], [0.065, 0.04, 0.12], { color: [0.12, 0.1, 0.08], rough: 0.6 });
  const arm = o.arms || [[0.22, 0.52, 0.02], [0.26, 0.3, -0.18], [0.2, 0.28, -0.42]];
  for (const s of [-1, 1]) { vb.tube(arm.map((p) => [p[0] * s, p[1], p[2]]), [0.06, 0.055, 0.05], 8, cloth); vb.ellipsoid([arm[2][0] * s, arm[2][1], arm[2][2] - 0.03], [0.045, 0.05, 0.05], 6, 4, { layer: LAYER.leather, color: [0.35, 0.27, 0.2], kind: VK.plain }); }
  vb.box([0, 0.62, 0], [0.05, 0.04, 0.05], skin);
  vb.bbox([0, 0.76, 0], [0.1, 0.12, 0.11], 0.04, skin);                    // head
  vb.box([0, 0.75, -0.105], [0.07, 0.025, 0.012], { color: [0.08, 0.07, 0.06], rough: 0.5, detail: true });   // brow shadow / goggles
  vb.ellipsoid([0, 0.85, 0.01], [0.135, 0.09, 0.15], 12, 6, helm, (d) => (d[1] < -0.1 ? 0.0001 : 1));        // helmet
  vb.lathe([[0.15, 0], [0.155, 0.012]], 12, helm, [0, 0.84, 0.01], [Math.PI / 2, 0, 0]);
}
// a gauge needle (a thin emissive bar) for dial animation; pivot at origin, points +Y in its local frame
function needleGeo(len) { const vb = new VB(); vb.box([0, len * 0.4, 0.002], [0.0035, len * 0.5, 0.0015], { kind: VK.plain, color: [0.95, 0.9, 0.75], emissive: 3, rough: 0.4 }); vb.box([0, 0, 0.003], [0.008, 0.008, 0.002], { kind: VK.plain, color: [0.1, 0.1, 0.1] }); return vb.build().full; }

// a curved wheel arch over a wheel: a strip of width w and thickness t that follows a circle of radius r around the
// axle at [x, y, z], from angle a0 to a1 (0 is straight ahead, PI/2 straight up, PI straight back), with a rolled lip
function fenderArc(vb, x, y, z, r, w, a0, a1, P, t = 0.025, n = 10) {
  const rings = [];
  for (let i = 0; i <= n; i++) {
    const a = lerp(a0, a1, i / n), cz = -Math.cos(a), cyy = Math.sin(a);
    const ro = r + t, ri = r - t;
    rings.push([[x - w, y + cyy * ri, z + cz * ri], [x + w, y + cyy * ri, z + cz * ri], [x + w, y + cyy * ro, z + cz * ro], [x - w, y + cyy * ro, z + cz * ro]]);
  }
  vb.rings(rings, P);
  const lip = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); lip.push([x + Math.sign(x || 1) * w, y + Math.sin(a) * (r + t * 0.5), z - Math.cos(a) * (r + t * 0.5)]); }
  vb.tube(lip, t * 1.3, 6, P);
}
// ---------------------------------------------------------------- ground vehicle models
// Every model returns { vb (body), parts: { name: { vb, at:[x,y,z] } }, wheels: [...], eye, seats }.
// Local frame: forward -Z, up +Y, origin on the ground under the centre of mass.
const VModels = {};

VModels.jeep = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.9 };
  const H = 0.62; // frame height
  // body tub: flat sides, wheel arch cut-outs suggested by flared fenders
  // body tub: a rounded-square loft with softly rolled top edges and a rounded tail
  vb.rings([sect(-0.82, 0.72, 0.26, 0.27, H + 0.28, 18, 5), sect(1.1, 0.74, 0.27, 0.27, H + 0.28, 18, 5), sect(1.3, 0.68, 0.24, 0.25, H + 0.29, 18, 4)], P);
  // bonnet with a gentle crown and a hinge line
  vb.rings([sect(-1.62, 0.6, 0.2, 0.24, H + 0.33, 16, 4), sect(-1.45, 0.62, 0.22, 0.24, H + 0.33, 16, 4.5), sect(-0.74, 0.63, 0.22, 0.24, H + 0.33, 16, 4.5)], P);
  vb.box([0, H + 0.555, -1.15], [0.012, 0.006, 0.38], { color: [0.06, 0.06, 0.05], detail: true });
  vb.box([0, H + 0.1, -1.62], [0.6, 0.26, 0.04], { kind: VK.paint, py: 0.4 });  // grille plate
  for (let i = -3; i <= 3; i++) vb.box([i * 0.13, H + 0.12, -1.665], [0.03, 0.2, 0.012], { color: [0.06, 0.06, 0.05], rough: 0.7, detail: true });   // grille slots
  for (const s of [-1, 1]) {
    // rounded wheel arches front and rear
    fenderArc(vb, s * 0.8, 0.36, -1.12, 0.56, 0.2, 0.25, 2.9, P, 0.03);
    fenderArc(vb, s * 0.8, 0.36, 1.0, 0.56, 0.17, 0.35, 2.8, P, 0.03);
    vb.box([s * 0.77, H - 0.02, -0.06], [0.1, 0.025, 0.5], { kind: VK.steel, color: [0.22, 0.22, 0.2] });   // step
    for (const k of [-1, 1]) vb.tube([[s * 0.42 + k * 0.1, H + 0.2, -1.69], [s * 0.42 + k * 0.1, H + 0.36, -1.73], [s * 0.42 + k * 0.1, H + 0.45, -1.69]], 0.012, 5, { kind: VK.steel, color: [0.2, 0.2, 0.19], detail: true });   // lamp guards
    vb.lathe([[0.1, 0], [0.11, 0.03], [0.09, 0.06], [0.001, 0.065]], 14, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 18 }, [s * 0.42, H + 0.32, -1.66], [0, Math.PI, 0]);   // headlamps
    vb.lathe([[0.115, -0.04], [0.115, 0.02]], 14, { kind: VK.steel, color: [0.5, 0.5, 0.48] }, [s * 0.42, H + 0.32, -1.62], [0, Math.PI, 0]);
    vb.box([s * 0.6, H + 0.42, 1.3], [0.06, 0.04, 0.012], { kind: VK.lamp, color: [0.9, 0.1, 0.05], emissive: 6 });   // tail lamps
    vb.box([s * 0.75, H + 0.52, -0.3], [0.012, 0.05, 0.25], { color: [0.05, 0.05, 0.05], detail: true });  // door cut-out shadow
  }
  vb.box([0, H - 0.08, -1.72], [0.82, 0.05, 0.06], { kind: VK.steel, color: [0.35, 0.34, 0.32] });      // bumper
  vb.box([0, H - 0.04, 1.32], [0.7, 0.05, 0.05], { kind: VK.steel, color: [0.35, 0.34, 0.32] });
  // windscreen frame and glass
  const wy = H + 0.55, wz = -0.68;
  vb.box([0, wy + 0.02, wz], [0.7, 0.025, 0.03], P); vb.box([0, wy + 0.5, wz + 0.05], [0.7, 0.025, 0.03], P);
  for (const s of [-1, 1]) vb.box([s * 0.69, wy + 0.26, wz + 0.025], [0.025, 0.26, 0.03], P);
  vb.glassQuad([[-0.66, wy + 0.04, wz], [0.66, wy + 0.04, wz], [0.66, wy + 0.48, wz + 0.05], [-0.66, wy + 0.48, wz + 0.05]]);
  // seats, dash, wheel
  const seat = { layer: LAYER.leather, color: [0.36, 0.3, 0.22], kind: VK.plain };
  for (const s of [-1, 1]) { vb.bbox([s * 0.35, H + 0.38, -0.05], [0.24, 0.07, 0.24], 0.05, seat); vb.bbox([s * 0.35, H + 0.68, 0.2], [0.23, 0.26, 0.06], 0.05, seat); }
  vb.bbox([0, H + 0.4, 0.95], [0.6, 0.07, 0.25], 0.05, seat); vb.bbox([0, H + 0.7, 1.22], [0.6, 0.24, 0.05], 0.05, seat);
  vb.box([0, H + 0.5, -0.62], [0.68, 0.1, 0.06], { kind: VK.interior });
  vb.gauge([-0.35, H + 0.5, -0.555], [0, 0, 1], [0, 1, 0], 0.045, 0); vb.gauge([-0.22, H + 0.5, -0.555], [0, 0, 1], [0, 1, 0], 0.035, 3);
  vb.tube([[-0.35, H + 0.48, -0.5], [-0.35, H + 0.62, -0.32]], 0.018, 6, { color: [0.1, 0.1, 0.1] });
  vb.lathe([[0.17, -0.012], [0.19, 0], [0.17, 0.012]], 18, { color: [0.08, 0.08, 0.07], rough: 0.5 }, [-0.35, H + 0.64, -0.3], [-0.9, 0, 0]);
  // spare wheel, jerrycan, roll bar, pintle mount
  for (const s of [-1, 1]) vb.tube([[s * 0.66, H + 0.45, 0.75], [s * 0.66, H + 1.35, 0.75], [0, H + 1.4, 0.75]], 0.03, 8, P);
  vb.box([0, H + 0.95, 0.75], [0.05, 0.45, 0.05], { kind: VK.steel, color: [0.3, 0.3, 0.28] });
  vb.cyl([0, H + 0.62, 1.28], 0.11, 1.3, 12, { kind: VK.canvas, color: [0.42, 0.4, 0.3] }, [0, Math.PI / 2, 0]);   // folded canvas top
  for (const s of [-1, 1]) vb.lathe([[0.001, 0.115], [0.04, 0.115], [0.06, -0.12]], 10, { kind: VK.steel, color: [0.3, 0.3, 0.28] }, [s * 0.66, H + 0.62, 1.28], [0, s * Math.PI / 2, 0]);
  vb.lathe([[0.26, -0.13], [0.38, -0.12], [0.4, -0.06], [0.4, 0.06], [0.38, 0.12], [0.26, 0.13]], 18, { kind: VK.tyre, py: 1 }, [-0.25, H + 0.4, 1.47], [0, 0, 0]);   // spare wheel
  vb.lathe([[0.001, 0.1], [0.26, 0.1], [0.26, -0.1], [0.001, -0.1]], 14, { kind: VK.paint, py: -1 }, [-0.25, H + 0.4, 1.47], [0, 0, 0]);
  vb.box([0.62, H + 0.42, 1.18], [0.09, 0.17, 0.13], { kind: VK.paint, py: 0.3 }); vb.box([0.62, H + 0.6, 1.14], [0.03, 0.02, 0.05], { color: [0.1, 0.1, 0.1], detail: true });
  vb.decal([0, H + 0.56, -1.0], [0, 1, 0.12], [0, 0, -1], [0.5, 0.5], 1);
  vb.decal([0.755, H + 0.36, 0.3], [1, 0, 0], [0, 1, 0], [0.32, 0.22], 100 + 27);
  vb.decal([-0.755, H + 0.36, 0.3], [-1, 0, 0], [0, 1, 0], [0.32, 0.22], 100 + 27);
  // under-chassis
  vb.box([0, H - 0.12, 0], [0.4, 0.08, 1.4], { kind: VK.paint, py: -1, color: [0.6, 0.6, 0.6] });
  vb.box([0, 0.36, -1.1], [0.7, 0.05, 0.05], { kind: VK.steel, color: [0.25, 0.25, 0.24] }); vb.box([0, 0.36, 1.0], [0.7, 0.05, 0.05], { kind: VK.steel, color: [0.25, 0.25, 0.24] });
  // pintle machine gun (gunner part)
  const gun = new VB();
  mgModel(gun, 1.0);
  const wheels = [];
  // big chunky off-road tyres (the body rides higher on them)
  for (const [x, z, steer] of [[-0.8, -1.12, 1], [0.8, -1.12, 1], [-0.8, 1.0, 0], [0.8, 1.0, 0]]) wheels.push({ x, y: 0.36, z, r: 0.46, w: 0.32, steer, drive: 1 });
  return { vb, wheels, wheelR: 0.46, wheelW: 0.32, parts: { gun: { vb: gun, at: [0, H + 1.42, 0.75] } } };
};

// a belt-fed machine gun on a cradle; muzzle toward -Z, pivot at origin
function mgModel(vb, scale = 1, opts = {}) {
  const k = scale, dark = { kind: VK.steel, color: [0.16, 0.16, 0.15] }, blk = { color: [0.06, 0.06, 0.055], rough: 0.5, metal: 0.6 };
  vb.box([0, 0.06 * k, 0.05 * k], [0.05 * k, 0.06 * k, 0.24 * k], dark);
  vb.cyl([0, 0.07 * k, -0.42 * k], 0.035 * k, 0.5 * k, 10, { kind: VK.steel, color: [0.22, 0.22, 0.2] }, [0, 0, 0]);
  for (let i = 0; i < 6; i++) vb.cyl([0, 0.07 * k, (-0.22 - i * 0.065) * k], 0.045 * k, 0.03 * k, 10, blk);   // cooling jacket rings
  vb.cyl([0, 0.07 * k, -0.7 * k], 0.022 * k, 0.12 * k, 8, blk);
  vb.box([0, 0.04 * k, 0.33 * k], [0.03 * k, 0.05 * k, 0.06 * k], { layer: LAYER.oak_planks, color: [0.6, 0.45, 0.3], kind: VK.plain });
  vb.box([0.08 * k, 0.02 * k, 0.0], [0.05 * k, 0.07 * k, 0.09 * k], { kind: VK.paint, py: -1 });                 // ammo box
  vb.box([0, -0.02 * k, 0], [0.02 * k, 0.04 * k, 0.02 * k], dark);
  if (opts.shield) vb.bbox([0, 0.12 * k, -0.2 * k], [0.32 * k, 0.24 * k, 0.012], 0.01, { kind: VK.paint, py: 0.4 });
}

VModels.truck = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.9 };
  const H = 0.95;
  // chassis rails
  for (const s of [-1, 1]) vb.box([s * 0.45, H - 0.1, 0.4], [0.06, 0.1, 2.9], { kind: VK.paint, py: -1, color: [0.5, 0.5, 0.5] });
  // cab with a long bonnet
  vb.rings([sect(-2.9, 0.6, 0.3, 0.32, H + 0.42, 16, 4), sect(-2.78, 0.62, 0.32, 0.32, H + 0.42, 16, 4.5), sect(-1.62, 0.62, 0.32, 0.32, H + 0.42, 16, 4.5)], P);   // bonnet, crowned
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) vb.box([s * 0.625, H + 0.5, -2.45 + i * 0.12], [0.008, 0.12, 0.03], { color: [0.06, 0.06, 0.05], detail: true });   // side louvres
  vb.box([0, H + 0.4, -2.92], [0.58, 0.34, 0.03], { kind: VK.paint, py: 0.4 });
  for (let i = 0; i < 10; i++) vb.box([0, H + 0.12 + i * 0.06, -2.955], [0.5, 0.012, 0.01], { color: [0.06, 0.06, 0.05], detail: true });
  for (const s of [-1, 1]) {
    vb.bbox([s * 0.93, H + 0.12, -2.25], [0.28, 0.04, 0.36], 0.03, P);        // flat wings over the front wheels
    fenderArc(vb, s * 0.93, 0.5, -2.2, 0.6, 0.27, 0.25, 1.0, P, 0.025); fenderArc(vb, s * 0.93, 0.5, -2.2, 0.6, 0.27, 2.15, 2.95, P, 0.025);
    vb.box([s * 0.93, H - 0.12, -1.35], [0.26, 0.02, 0.32], { kind: VK.steel, color: [0.22, 0.22, 0.2] });   // running board
    vb.lathe([[0.12, 0], [0.13, 0.04], [0.001, 0.07]], 14, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 18 }, [s * 0.8, H + 0.35, -2.75], [0, Math.PI, 0]);
  }
  // cab: a hollow shell (lower body, roof, back wall and pillars) so the crew look out through the glass
  vb.bbox([0, H + 0.7, -1.25], [1.0, 0.3, 0.42], 0.06, P);
  vb.bbox([0, H + 1.46, -1.25], [1.0, 0.06, 0.42], 0.04, P);
  vb.box([0, H + 1.21, -0.865], [1.0, 0.25, 0.035], P);
  for (const s of [-1, 1]) { vb.box([s * 0.975, H + 1.21, -1.645], [0.035, 0.24, 0.035], P); vb.box([s * 0.975, H + 1.21, -0.9], [0.035, 0.24, 0.05], P); }
  vb.box([0, H + 0.98, -1.56], [0.95, 0.06, 0.09], { kind: VK.interior });   // dash
  vb.bbox([0, H + 1.53, -1.25], [1.02, 0.04, 0.46], 0.02, P);                    // roof lip
  vb.glassQuad([[-0.9, H + 1.0, -1.68], [0.9, H + 1.0, -1.68], [0.88, H + 1.42, -1.66], [-0.88, H + 1.42, -1.66]]);
  for (const s of [-1, 1]) vb.glassQuad([[s * 1.005, H + 1.0, -1.55], [s * 1.005, H + 1.0, -1.0], [s * 1.005, H + 1.4, -1.0], [s * 1.005, H + 1.4, -1.55]]);
  vb.box([0, H + 1.21, -1.69], [0.02, 0.22, 0.02], P);
  for (const s of [-1, 1]) { vb.box([s * 1.08, H + 1.25, -1.6], [0.03, 0.09, 0.05], { color: [0.05, 0.05, 0.05], metal: 0.6, rough: 0.2, detail: true }); vb.tube([[s * 1.0, H + 1.3, -1.55], [s * 1.08, H + 1.25, -1.6]], 0.01, 5, { color: [0.1, 0.1, 0.1], detail: true }); }
  vb.box([0, H + 0.6, -1.1], [0.9, 0.04, 0.3], { kind: VK.interior });
  vb.gauge([-0.5, H + 1.0, -1.625], [0, 0, 1], [0, 1, 0], 0.05, 0); vb.gauge([-0.36, H + 1.0, -1.625], [0, 0, 1], [0, 1, 0], 0.04, 3);
  vb.lathe([[0.2, -0.012], [0.22, 0], [0.2, 0.012]], 18, { color: [0.08, 0.08, 0.07], rough: 0.5 }, [-0.5, H + 1.08, -1.4], [-1.0, 0, 0]);
  vb.decal([1.005, H + 0.95, -1.25], [1, 0, 0], [0, 1, 0], [0.5, 0.5], 1);
  vb.decal([-1.005, H + 0.95, -1.25], [-1, 0, 0], [0, 1, 0], [0.5, 0.5], 1);
  // cargo bed with wooden slat sides and a canvas tilt over hoops
  vb.box([0, H + 0.12, 0.85], [1.1, 0.06, 1.9], { kind: VK.deck, color: [0.75, 0.68, 0.55] });
  for (const s of [-1, 1]) { vb.box([s * 1.09, H + 0.42, 0.85], [0.03, 0.26, 1.9], { kind: VK.deck, color: [0.75, 0.68, 0.55] }); for (let i = 0; i < 6; i++) vb.box([s * 1.12, H + 0.42, -0.95 + i * 0.72], [0.02, 0.28, 0.035], { kind: VK.paint, py: -1, detail: true }); }
  vb.box([0, H + 0.42, 2.74], [1.1, 0.26, 0.03], { kind: VK.deck, color: [0.75, 0.68, 0.55] });
  const tilt = [];
  for (let i = 0; i <= 5; i++) { const z = -1.02 + i * 0.76; const ring = []; for (let s = 0; s <= 10; s++) { const a = (s / 10) * Math.PI; ring.push([Math.cos(a) * 1.11, H + 0.68 + Math.sin(a) * 0.32 + 0.62 * Math.min(1, Math.sin(a) * 3), z]); } tilt.push(ring); }
  // tilt as open (non-closed) loft: duplicate as thin quads
  for (let i = 0; i < tilt.length - 1; i++) for (let s = 0; s < 10; s++) {
    const a = tilt[i][s], b = tilt[i][s + 1], c = tilt[i + 1][s + 1], d = tilt[i + 1][s];
    const sag = (q) => [q[0], q[1] - 0.03 * Math.sin(((q[2] + 1.02) / 0.76) * Math.PI), q[2]];
    vb._wrap((mb) => mb.quad([sag(a), sag(b), sag(c), sag(d)], [[s * 0.35, i * 0.76], [(s + 1) * 0.35, i * 0.76], [(s + 1) * 0.35, (i + 1) * 0.76], [s * 0.35, (i + 1) * 0.76]], { color: [0.4, 0.38, 0.27] }), { kind: VK.canvas });
  }
  vb.decal([1.12, H + 1.15, 1.6], [1, 0, 0], [0, 1, 0], [0.6, 0.4], 100 + 41);
  vb.decal([-1.12, H + 1.15, 1.6], [-1, 0, 0], [0, 1, 0], [0.6, 0.4], 100 + 41);
  // fuel tank, toolbox, exhaust stack
  vb.cyl([-0.85, H - 0.05, -0.55], 0.2, 0.7, 14, { kind: VK.paint, py: -1 });
  vb.box([0.85, H - 0.05, -0.5], [0.15, 0.17, 0.35], P);
  vb.tube([[0.75, H + 0.1, -1.6], [0.95, H + 0.3, -1.6], [1.05, H + 1.6, -1.6]], 0.05, 8, { kind: VK.exhaust });
  vb.box([0, H - 0.25, -2.95], [0.95, 0.07, 0.07], { kind: VK.steel, color: [0.3, 0.3, 0.28] });
  const wheels = [];
  for (const [x, z, steer, drive] of [[-0.95, -2.2, 1, 1], [0.95, -2.2, 1, 1], [-0.92, 0.55, 0, 1], [0.92, 0.55, 0, 1], [-0.92, 1.75, 0, 1], [0.92, 1.75, 0, 1]]) wheels.push({ x, y: 0.5, z, r: 0.5, w: 0.3, steer, drive });
  return { vb, wheels, wheelR: 0.5, wheelW: 0.3 };
};

VModels.armoredcar = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.7 };
  const H = 0.75;
  // angular welded hull: lofted octagon with sloped glacis
  const hull = [
    sect(-2.45, 0.75, 0.25, 0.25, H + 0.42, 8, 1.2), sect(-2.2, 1.05, 0.42, 0.32, H + 0.5, 8, 1.15), sect(-1.2, 1.15, 0.6, 0.35, H + 0.55, 8, 1.15),
    sect(1.3, 1.15, 0.6, 0.35, H + 0.55, 8, 1.15), sect(2.15, 1.05, 0.5, 0.32, H + 0.5, 8, 1.15), sect(2.35, 0.85, 0.35, 0.25, H + 0.48, 8, 1.2),
  ];
  vb.rings(hull, P);
  for (const s of [-1, 1]) {
    vb.box([s * 1.12, H + 0.62, 0], [0.05, 0.04, 1.6], { kind: VK.steel, color: [0.25, 0.25, 0.23], detail: true });   // stowage rail
    vb.box([s * 1.08, H + 0.86, -1.6], [0.03, 0.1, 0.2], { kind: VK.darkglass });   // vision slits
    vb.lathe([[0.1, 0], [0.11, 0.03], [0.001, 0.05]], 12, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 14 }, [s * 0.75, H + 0.75, -2.3], [0.4, Math.PI, 0]);
    vb.box([s * 1.17, H + 0.35, -0.2], [0.03, 0.25, 0.35], { kind: VK.paint, py: 0.3 });     // side hatch
    vb.decal([s * 1.16, H + 0.75, 0.75], [s, 0, 0], [0, 1, 0], [0.45, 0.45], 2);
    vb.decal([s * 1.16, H + 0.75, -0.7], [s, 0, 0], [0, 1, 0], [0.32, 0.22], 100 + 63);
  }
  vb.box([0, H + 0.8, -2.0], [0.4, 0.06, 0.12], { kind: VK.darkglass });
  vb.box([0, H + 1.12, 1.3], [0.7, 0.04, 0.7], { kind: VK.paint, py: 0.5 });
  vb.cyl([0.6, H + 1.18, 1.8], 0.15, 0.4, 10, { kind: VK.paint, py: -1 }, [0, 0, Math.PI / 2]);
  // turret with a 20 mm autocannon
  const tur = new VB();
  tur.rings([sect(-0.6, 0.55, 0.22, 0.05, 0.05, 10, 1.6), sect(-0.4, 0.68, 0.32, 0.05, 0.08, 10, 1.6), sect(0.5, 0.68, 0.3, 0.05, 0.08, 10, 1.6), sect(0.7, 0.5, 0.22, 0.05, 0.05, 10, 1.6)], P);
  tur.cyl([0, 0.42, 0.2], 0.18, 0.12, 12, { kind: VK.paint, py: -1 }, [Math.PI / 2, 0, 0]);
  tur.decal([0.69, 0.18, 0], [1, 0, 0], [0, 1, 0], [0.3, 0.2], 100 + 12);
  const gun = new VB();
  gun.box([0, 0, 0.0], [0.14, 0.11, 0.16], { kind: VK.paint, py: -1 });
  gun.cyl([0, 0, -0.75], 0.04, 1.3, 10, { kind: VK.steel, color: [0.18, 0.18, 0.17] }, [0, 0, 0]);
  gun.cyl([0, 0, -1.42], 0.055, 0.16, 10, { kind: VK.steel, color: [0.12, 0.12, 0.11] }, [0, 0, 0]);
  gun.cyl([0.2, 0.0, -0.3], 0.02, 0.4, 8, { kind: VK.steel, color: [0.15, 0.15, 0.14] }, [0, 0, 0]);
  const wheels = [];
  for (const [x, z, steer] of [[-1.05, -1.55, 1], [1.05, -1.55, 1], [-1.05, 0.0, 0], [1.05, 0.0, 0], [-1.05, 1.55, 0], [1.05, 1.55, 0]]) wheels.push({ x, y: 0.55, z, r: 0.55, w: 0.36, steer, drive: 1 });
  // big run-flat tyres on light steel wheels with a domed hub, so they read as wheels and not dark discs
  const wheelFn = (wv) => { wheelModel(wv, 0.55, 0.36, { rim: 0.52, rimOpt: { kind: VK.steel, color: [0.34, 0.35, 0.32] }, bolts: 8 }); wv.lathe([[0.001, 0.2], [0.1, 0.19], [0.13, 0.15]], 12, { kind: VK.steel, color: [0.22, 0.22, 0.2] }, [0, 0, 0], [0, Math.PI / 2, 0]); };
  return { vb, wheels, wheelR: 0.55, wheelW: 0.36, wheelFn, parts: { turret: { vb: tur, at: [0, H + 1.08, -0.2] }, gun: { vb: gun, at: [0, 0.2, -0.55], parent: 'turret' } } };
};

VModels.tank = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.8 };
  const H = 0.55; // hull bottom
  // lower hull and sponsons
  vb.rings([sect(-3.0, 1.15, 0.35, 0.2, H + 0.55, 8, 1.1), sect(-2.7, 1.25, 0.5, 0.3, H + 0.6, 8, 1.1), sect(2.6, 1.25, 0.5, 0.3, H + 0.6, 8, 1.1), sect(2.95, 1.15, 0.45, 0.2, H + 0.6, 8, 1.1)], P);
  // upper hull with sloped glacis and rounded cast edges
  vb.rings([sect(-2.95, 1.1, 0.06, 0.06, H + 0.98, 10, 2.2), sect(-2.0, 1.55, 0.4, 0.1, H + 1.0, 10, 2.6), sect(2.3, 1.55, 0.38, 0.1, H + 1.0, 10, 2.6), sect(2.95, 1.4, 0.25, 0.1, H + 1.0, 10, 2.4)], P);
  for (const s of [-1, 1]) {
    vb.box([s * 1.55, H + 1.03, 0], [0.32, 0.03, 2.95], { kind: VK.paint, py: 0.6 });     // track guards
    for (let i = 0; i < 4; i++) vb.box([s * 1.62, H + 1.12, -2.0 + i * 1.3], [0.2, 0.08, 0.25], { kind: VK.paint, py: 0.3, detail: true });  // stowage bins
    vb.tube([[s * 1.3, H + 1.25, 1.6], [s * 1.3, H + 1.25, 2.6]], 0.03, 6, { layer: LAYER.oak_planks, color: [0.6, 0.48, 0.32], kind: VK.plain, detail: true });  // tow cable
    vb.decal([s * 1.27, H + 0.95, 1.4], [s, 0.3, 0], [0, 1, 0], [0.5, 0.5], 1);
    vb.decal([s * 1.26, H + 0.82, -1.6], [s, 0.2, 0], [0, 1, 0], [0.46, 0.32], 100 + 18);
    vb.lathe([[0.09, 0], [0.1, 0.03], [0.001, 0.05]], 12, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 14 }, [s * 0.95, H + 1.15, -2.6], [0.6, Math.PI, 0]);
    vb.tube([[s * 0.55, H + 1.3, 2.75], [s * 0.55, H + 1.5, 2.9]], 0.07, 8, { kind: VK.exhaust });
  }
  { // spare track links on the glacis, tow shackles, an axe and a shovel on the guards
    const t = [0, 0.354, 0.935], n = [0, 0.935, -0.354], ax = [[1, 0, 0], n, t], st = { kind: VK.steel, color: [0.16, 0.15, 0.14] };
    for (let i = 0; i < 6; i++) vb.box([0.2 + (i - 2.5) * 0.17, H + 1.2 + n[1] * 0.035, -2.5 + n[2] * 0.035], [0.075, 0.025, 0.22], st, ax);
    vb.box([0.2, H + 1.2 + n[1] * 0.06, -2.5 + n[2] * 0.06], [0.5, 0.012, 0.015], st, ax);
    for (const s of [-1, 1]) { vb.lathe([[0.07, -0.03], [0.07, 0.03]], 10, st, [s * 0.8, H + 0.75, -3.04], [0, 0, 0]); vb.lathe([[0.04, -0.035], [0.04, 0.035]], 8, { color: [0.04, 0.04, 0.04] }, [s * 0.8, H + 0.75, -3.05], [0, 0, 0]); }
    const wood = { layer: LAYER.oak_planks, color: [0.62, 0.5, 0.34], kind: VK.plain, detail: true };
    vb.box([-1.55, H + 1.09, 0.3], [0.025, 0.02, 0.55], wood); vb.box([-1.55, H + 1.09, -0.3], [0.09, 0.015, 0.1], st);
    vb.box([1.55, H + 1.09, 0.4], [0.025, 0.02, 0.5], wood); vb.box([1.55, H + 1.09, -0.15], [0.12, 0.015, 0.06], st);
  }
  vb.box([-0.55, H + 1.3, -2.1], [0.25, 0.07, 0.2], { kind: VK.paint, py: 0.3 });         // driver hatch
  vb.box([-0.55, H + 1.38, -2.26], [0.09, 0.05, 0.03], { kind: VK.darkglass });
  for (let i = 0; i < 5; i++) vb.box([0, H + 1.3, 1.3 + i * 0.28], [0.9, 0.02, 0.06], { color: [0.05, 0.05, 0.05], detail: true });  // engine deck grilles
  // running gear: road wheels, sprocket, idler, return rollers (static meshes) + tracks
  for (const s of [-1, 1]) {
    const tx = s * 1.4;
    // road wheels are separate spinning meshes (wheels marked road below)
    vb.lathe([[0.36, -0.12], [0.36, 0.12]], 12, { kind: VK.steel, color: [0.2, 0.2, 0.19] }, [tx, H + 0.48, -2.95], [0, Math.PI / 2, 0]);      // sprocket
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; vb.box([tx, H + 0.48 + Math.cos(a) * 0.38, -2.95 + Math.sin(a) * 0.38], [0.1, 0.04, 0.04], { kind: VK.steel, color: [0.2, 0.2, 0.19], detail: true }); }
    vb.lathe([[0.3, -0.12], [0.3, 0.12]], 12, { kind: VK.paint, py: -1 }, [tx, H + 0.38, 2.95], [0, Math.PI / 2, 0]);      // idler
    for (let i = 0; i < 3; i++) vb.cyl([tx, H + 0.82, -1.6 + i * 1.6], 0.12, 0.2, 10, { kind: VK.tyre, py: 0 }, [0, Math.PI / 2, 0]);
    // the track loop, extruded around the wheels
    const loop = [];
    const pts = [[-2.95, 0.86], [-3.3, 0.48], [-2.6, -0.34], [2.6, -0.34], [3.25, 0.38], [2.95, 0.72]];
    const R = (p0, p1, n) => { for (let i = 0; i < n; i++) { const k = i / n; loop.push([lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k)]); } };
    for (let i = 0; i < pts.length; i++) R(pts[i], pts[(i + 1) % pts.length], i === 2 || i === 5 ? 10 : 3);
    const half = 0.24;
    const kind = s < 0 ? VK.trackL : VK.trackR;
    let acc = 0;
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;   // outward normal in (z,y)
      const A = (q, side, out) => [tx + side * half, H + q[1] + ny * out, q[0] + nx * out];
      const o = { color: [1, 1, 1] };
      const uvs = [[acc, 0], [acc + len, 0], [acc + len, 1], [acc, 1]];
      vb._wrap((mb) => { mb.quad([A(a, -1, 0), A(b, -1, 0), A(b, 1, 0), A(a, 1, 0)], uvs, o); mb.quad([A(a, 1, -0.09), A(b, 1, -0.09), A(b, -1, -0.09), A(a, -1, -0.09)], uvs, o); mb.quad([A(a, 1, 0), A(b, 1, 0), A(b, 1, -0.09), A(a, 1, -0.09)], uvs, o); mb.quad([A(a, -1, -0.09), A(b, -1, -0.09), A(b, -1, 0), A(a, -1, 0)], uvs, o); }, { kind });
      acc += len;
    }
  }
  // turret: cast, rounded, with mantlet and cupola
  const tur = new VB();
  tur.rings([sect(-1.25, 0.9, 0.12, 0.05, 0.1, 14, 2.2), sect(-1.05, 1.15, 0.38, 0.05, 0.15, 14, 2.4), sect(0.6, 1.2, 0.42, 0.05, 0.15, 14, 2.4), sect(1.5, 0.95, 0.35, 0.05, 0.12, 14, 2.2), sect(1.75, 0.6, 0.2, 0.05, 0.1, 14, 2.0)], P);
  tur.lathe([[0.32, 0], [0.32, 0.18], [0.26, 0.26], [0.001, 0.28]], 14, P, [0.4, 0.55, 0.3], [-Math.PI / 2, 0, 0]);      // commander cupola
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; tur.box([0.4 + Math.cos(a) * 0.31, 0.68, 0.3 + Math.sin(a) * 0.31], [0.04, 0.03, 0.04], { kind: VK.darkglass, detail: true }); }
  tur.box([-0.45, 0.6, 0.6], [0.25, 0.05, 0.25], { kind: VK.paint, py: 0.3 });
  tur.box([0, 0.45, 1.65], [0.7, 0.18, 0.2], { kind: VK.paint, py: 0.4 });     // bustle rack
  tur.tube([[0.6, 0.6, 1.2], [0.75, 1.6, 1.3]], 0.008, 4, { color: [0.1, 0.1, 0.1], detail: true });   // radio antenna
  tur.decal([1.1, 0.2, 0.3], [1, 0.1, 0], [0, 1, 0], [0.5, 0.36], 100 + 21);
  tur.decal([-1.1, 0.2, 0.3], [-1, 0.1, 0], [0, 1, 0], [0.5, 0.36], 100 + 21);
  const gun = new VB();
  gun.bbox([0, 0, 0.0], [0.45, 0.3, 0.2], 0.08, P);                        // mantlet
  gun.lathe([[0.1, 0.1], [0.085, -1.6], [0.075, -3.0], [0.075, -3.2]], 14, { kind: VK.paint, py: -1 }, [0, 0, -0.1]);
  gun.lathe([[0.11, -3.1], [0.115, -3.3], [0.09, -3.45], [0.06, -3.45]], 14, { kind: VK.steel, color: [0.2, 0.2, 0.19] }, [0, 0, -0.1]);   // muzzle brake
  gun.cyl([0.28, 0.02, -0.4], 0.025, 0.4, 8, { kind: VK.steel, color: [0.15, 0.15, 0.14] });   // coax
  const wheels = [];
  // physics wheels at the road wheel centres, so the drawn tracks rest on the ground
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) wheels.push({ x: s * 1.4, y: H + 0.02, z: -2.15 + i * 0.86, r: 0.36, w: 0.5, steer: 0, drive: 1, side: s, road: true });
  return { vb, wheels, tracked: true, parts: { turret: { vb: tur, at: [0, H + 1.38, -0.2] }, gun: { vb: gun, at: [0, 0.32, -1.32], parent: 'turret' } } };
};

VModels.motorcycle = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.5 };
  // frame, tank, saddle, sidecar
  vb.tube([[0, 0.72, -0.62], [0, 0.95, -0.35], [0, 0.88, 0.25], [0, 0.55, 0.55]], 0.035, 8, P);
  vb.tube([[0, 0.72, -0.62], [0, 0.38, -0.2], [0, 0.4, 0.4]], 0.035, 8, P);
  vb.ellipsoid([0, 0.95, -0.15], [0.17, 0.13, 0.3], 14, 8, P);
  vb.bbox([0, 0.98, 0.32], [0.14, 0.05, 0.2], 0.04, { layer: LAYER.leather, color: [0.25, 0.18, 0.12], kind: VK.plain });
  vb.box([0, 0.5, 0.05], [0.13, 0.15, 0.18], { kind: VK.steel, color: [0.3, 0.3, 0.28] });          // engine block
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) vb.cyl([s * 0.16, 0.55 + i * 0.035, -0.02], 0.08, 0.012, 10, { kind: VK.steel, color: [0.35, 0.35, 0.33], detail: true }, [0, Math.PI / 2, 0]);  // cylinder fins
  vb.tube([[0.12, 0.42, -0.05], [0.18, 0.3, 0.3], [0.2, 0.32, 0.8]], 0.03, 8, { kind: VK.exhaust });
  vb.tube([[0, 0.55, -0.68], [0, 1.08, -0.58]], 0.025, 8, { kind: VK.steel, color: [0.5, 0.5, 0.48] });          // forks
  vb.tube([[-0.36, 1.12, -0.5], [0, 1.08, -0.56], [0.36, 1.12, -0.5]], 0.016, 6, { kind: VK.steel, color: [0.4, 0.4, 0.38] });   // bars
  vb.lathe([[0.09, 0], [0.095, 0.03], [0.001, 0.06]], 12, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 16 }, [0, 0.98, -0.66], [0, Math.PI, 0]);
  vb.bbox([0, 0.78, -0.72], [0.12, 0.03, 0.18], 0.02, P);           // front mudguard
  vb.bbox([0, 0.82, 0.62], [0.12, 0.03, 0.22], 0.02, P);
  // sidecar boat body
  vb.rings([sect(-0.45, 0.12, 0.08, 0.08, 0.6, 10, 2), sect(-0.2, 0.3, 0.2, 0.2, 0.62, 10, 2.2), sect(0.6, 0.32, 0.2, 0.22, 0.62, 10, 2.2), sect(0.9, 0.2, 0.15, 0.15, 0.62, 10, 2)].map((r) => r.map(([x, y, z]) => [x - 0.75, y, z])), P);
  vb.bbox([-0.75, 0.7, 0.45], [0.2, 0.05, 0.2], 0.04, { layer: LAYER.leather, color: [0.25, 0.18, 0.12], kind: VK.plain });
  vb.tube([[0, 0.4, 0.1], [-0.75, 0.4, 0.1]], 0.025, 6, { kind: VK.steel, color: [0.3, 0.3, 0.28] }); vb.tube([[0, 0.45, 0.5], [-0.75, 0.42, 0.5]], 0.025, 6, { kind: VK.steel, color: [0.3, 0.3, 0.28] });
  vb.decal([-1.065, 0.66, 0.3], [-1, 0, 0], [0, 1, 0], [0.3, 0.3], 1);
  const wheels = [{ x: 0, y: 0.32, z: -0.72, r: 0.32, w: 0.11, steer: 1, drive: 0 }, { x: 0, y: 0.32, z: 0.58, r: 0.32, w: 0.12, steer: 0, drive: 1 }, { x: -0.8, y: 0.3, z: 0.25, r: 0.3, w: 0.1, steer: 0, drive: 0 }];
  return { vb, wheels, wheelR: 0.32, wheelW: 0.12, thinWheels: true };
};

VModels.snowmobile = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.4 };
  vb.rings([sect(-1.25, 0.18, 0.12, 0.1, 0.55, 12, 2), sect(-1.0, 0.42, 0.28, 0.16, 0.6, 12, 2.3), sect(-0.4, 0.5, 0.36, 0.18, 0.62, 12, 2.5), sect(0.2, 0.46, 0.22, 0.18, 0.62, 12, 2.5), sect(1.15, 0.42, 0.15, 0.15, 0.55, 12, 2.5)], P);
  vb.bbox([0, 0.88, 0.35], [0.22, 0.07, 0.55], 0.05, { layer: LAYER.leather, color: [0.1, 0.1, 0.1], kind: VK.plain });
  vb.glassRings([[[-0.35, 0.95, -0.55], [0.35, 0.95, -0.55], [0.3, 1.25, -0.4], [-0.3, 1.25, -0.4]].map((p) => p), [[-0.35, 0.95, -0.53], [0.35, 0.95, -0.53], [0.3, 1.25, -0.38], [-0.3, 1.25, -0.38]]], [0.75, 0.85, 0.9], 0.3, [true, true]);
  vb.tube([[-0.3, 1.0, -0.25], [0, 0.95, -0.3], [0.3, 1.0, -0.25]], 0.016, 6, { kind: VK.steel, color: [0.3, 0.3, 0.3] });
  vb.lathe([[0.08, 0], [0.085, 0.03], [0.001, 0.05]], 12, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 16 }, [0, 0.75, -1.18], [0.3, Math.PI, 0]);
  for (const s of [-1, 1]) {
    vb.tube([[s * 0.42, 0.45, -0.6], [s * 0.42, 0.15, -0.65]], 0.025, 6, { kind: VK.steel, color: [0.25, 0.25, 0.24] });
    vb.rings([sect(-1.05, 0.06, 0.02, 0.01, 0.14, 6, 2), sect(-0.85, 0.06, 0.02, 0.01, 0.06, 6, 2), sect(-0.35, 0.06, 0.02, 0.01, 0.04, 6, 2), sect(-0.15, 0.06, 0.02, 0.01, 0.06, 6, 2)].map((r) => r.map(([x, y, z]) => [x + s * 0.42, y, z])), { kind: VK.paint, py: -1, color: [0.15, 0.15, 0.15] });
    vb.decal([s * 0.5, 0.62, -0.4], [s, 0.2, 0], [0, 1, 0], [0.35, 0.25], 100 + 7);
  }
  // rear track tunnel and track
  vb.box([0, 0.4, 0.6], [0.3, 0.12, 0.65], { kind: VK.paint, py: -1, color: [0.2, 0.2, 0.2] });
  { // running boards, a rear grab bar and bumper, hood vents, a contrast stripe, handlebar riser and mirrors
    const blk = { kind: VK.plain, color: [0.08, 0.08, 0.08], rough: 0.6 }, al = { kind: VK.steel, color: [0.55, 0.55, 0.55] };
    for (const s of [-1, 1]) {
      vb.box([s * 0.4, 0.42, 0.45], [0.12, 0.02, 0.5], blk);
      for (let i = 0; i < 4; i++) vb.box([s * 0.4, 0.445, 0.1 + i * 0.22], [0.1, 0.006, 0.02], al);
      vb.box([s * 0.47, 0.7, -0.45], [0.012, 0.025, 0.42], { kind: VK.plain, color: [0.95, 0.95, 0.92], rough: 0.35 });   // stripe
      for (let k = 0; k < 3; k++) vb.box([s * 0.18, 0.95 - k * 0.03, -0.85 + k * 0.08], [0.1, 0.006, 0.015], blk);              // vents
      vb.box([s * 0.34, 1.08, -0.27], [0.04, 0.025, 0.012], { color: [0.05, 0.05, 0.05], metal: 0.6, rough: 0.2, detail: true });
    }
    vb.tube([[-0.28, 0.55, 1.28], [-0.3, 0.6, 1.4], [0.3, 0.6, 1.4], [0.28, 0.55, 1.28]], 0.022, 6, al);
    vb.tube([[-0.25, 0.95, 0.78], [-0.27, 1.0, 0.92], [0.27, 1.0, 0.92], [0.25, 0.95, 0.78]], 0.018, 6, blk);
    vb.box([0, 0.97, -0.26], [0.04, 0.04, 0.04], blk);
  }
  const loop = [[-0.05, 0.36], [0.0, 0.08], [1.2, 0.08], [1.3, 0.3]];
  let acc = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    vb._wrap((mb) => mb.quad([[-0.24, b[1], b[0]], [0.24, b[1], b[0]], [0.24, a[1], a[0]], [-0.24, a[1], a[0]]], [[acc + len, 0], [acc + len, 1], [acc, 1], [acc, 0]], { color: [1, 1, 1] }), { kind: VK.trackL });
    acc += len;
  }
  const wheels = [{ x: -0.42, y: 0.12, z: -0.62, r: 0.12, w: 0.12, steer: 1, drive: 0, ski: 1 }, { x: 0.42, y: 0.12, z: -0.62, r: 0.12, w: 0.12, steer: 1, drive: 0, ski: 1 }, { x: -0.18, y: 0.12, z: 0.65, r: 0.12, w: 0.2, steer: 0, drive: 1, hidden: 1 }, { x: 0.18, y: 0.12, z: 0.65, r: 0.12, w: 0.2, steer: 0, drive: 1, hidden: 1 }];
  return { vb, wheels, wheelR: 0.12, wheelW: 0.12, hideWheels: true };
};

VModels.rover = () => {
  const vb = new VB(), alu = { kind: VK.steel, color: [0.78, 0.77, 0.74] }, dark = { kind: VK.steel, color: [0.35, 0.35, 0.34] };
  const gold = { kind: VK.plain, color: [0.86, 0.63, 0.24], metal: 1, rough: 0.26 }, white = { kind: VK.paint, py: -1, color: [0.9, 0.9, 0.88] };
  const web = { kind: VK.plain, color: [0.6, 0.62, 0.6], layer: LAYER.cloth, rough: 0.9 };
  // a low three-part frame of square tube with honeycomb floor panels
  for (const s of [-1, 1]) { vb.box([s * 0.62, 0.72, 0], [0.035, 0.035, 1.42], alu); for (const z of [-1.0, 1.0]) vb.tube([[s * 0.62, 0.72, z], [s * 0.86, 0.6, z]], 0.03, 6, alu); }
  for (const z of [-1.42, -0.48, 0.48, 1.42]) vb.box([0, 0.72, z], [0.62, 0.03, 0.03], alu);
  for (const z of [-0.95, 0, 0.95]) vb.box([0, 0.71, z], [0.58, 0.012, 0.45], { kind: VK.steel, color: [0.62, 0.62, 0.6], rough: 0.55 });
  // arched mesh fenders over each wheel, white with a dark trim
  for (const s of [-1, 1]) for (const z of [-1.0, 1.0]) {
    const rings = []; for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.1 + 0.8 * i / 8); const y = 0.4 + Math.sin(a) * 0.52, zz = z - Math.cos(a) * 0.55; rings.push([[s * 0.86, y, zz], [s * 1.12, y, zz], [s * 1.12, y + 0.02, zz], [s * 0.86, y + 0.02, zz]]); }
    vb.rings(rings, white, [true, true]);
    vb.tube(rings.map((r) => [s * 1.12, r[0][1] + 0.01, r[0][2]]), 0.012, 4, dark);
  }
  // the forward chassis: gold foil batteries and electronics, a mirror radiator on top
  vb.bbox([0, 0.92, -1.15], [0.5, 0.17, 0.22], 0.03, gold);
  vb.box([0, 1.1, -1.15], [0.48, 0.012, 0.2], { kind: VK.plain, color: [0.06, 0.08, 0.14], metal: 0.5, rough: 0.15 });
  for (const s of [-1, 1]) vb.bbox([s * 0.42, 0.88, -1.32], [0.08, 0.12, 0.06], 0.02, white);
  // two folding seats of tube and webbing, a footrest, lap belts
  for (const s of [-1, 1]) {
    const x = s * 0.33;
    vb.tube([[x - 0.22, 0.75, -0.15], [x - 0.22, 0.88, 0.15], [x - 0.22, 1.35, 0.32]], 0.018, 5, alu);
    vb.tube([[x + 0.22, 0.75, -0.15], [x + 0.22, 0.88, 0.15], [x + 0.22, 1.35, 0.32]], 0.018, 5, alu);
    vb.box([x, 0.86, 0.0], [0.21, 0.012, 0.17], web); vb.box([x, 1.12, 0.25], [0.21, 0.2, 0.012], web, [[1, 0, 0], [0, 0.92, 0.38], [0, -0.38, 0.92]]);
    vb.box([x, 0.76, -0.5], [0.2, 0.02, 0.1], alu);
  }
  // the console between and ahead of the seats: a panel, attitude and heading dials, the T-handle controller
  vb.tube([[0, 0.73, -0.45], [0, 1.05, -0.62]], 0.025, 6, alu);
  vb.bbox([0, 1.12, -0.64], [0.2, 0.11, 0.05], 0.015, { kind: VK.interior });
  vb.gauge([-0.09, 1.14, -0.585], [0, 0.25, 1], [0, 1, 0], 0.04, 0, 'speed', 20); vb.gauge([0.09, 1.14, -0.585], [0, 0.25, 1], [0, 1, 0], 0.04, 3, 'hp', 1);
  vb.tube([[0, 0.76, -0.3], [0, 0.98, -0.3]], 0.015, 5, dark); vb.box([0, 1.0, -0.3], [0.07, 0.012, 0.012], dark);
  // the high-gain umbrella antenna with ribs, the low-gain helix, the colour camera on its mast
  vb.tube([[0.5, 0.75, -1.25], [0.5, 1.95, -1.25]], 0.018, 6, alu);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; vb.tube([[0.5, 2.0, -1.25], [0.5 + Math.cos(a) * 0.48, 2.12, -1.25 + Math.sin(a) * 0.48]], 0.006, 3, alu); }
  vb.lathe([[0.001, 0], [0.24, 0.05], [0.49, 0.12]], 20, { kind: VK.plain, color: [0.82, 0.82, 0.8], rough: 0.7, layer: LAYER.cloth }, [0.5, 2.0, -1.25], [-Math.PI / 2, 0, 0]);
  vb.tube([[-0.5, 0.75, -1.25], [-0.5, 1.5, -1.25]], 0.014, 5, alu); vb.tube([[-0.5, 1.5, -1.25], [-0.5, 1.95, -1.25]], 0.035, 8, gold);
  vb.tube([[0, 0.75, -1.38], [0, 1.4, -1.4]], 0.016, 5, alu); vb.bbox([0, 1.47, -1.42], [0.07, 0.07, 0.12], 0.015, white); vb.cyl([0, 1.47, -1.56], 0.035, 0.06, 10, dark);
  // the aft tool carrier: a rack of tongs, a scoop and sample bags
  vb.box([0, 0.95, 1.32], [0.5, 0.2, 0.08], { kind: VK.steel, color: [0.65, 0.65, 0.62] });
  for (let i = 0; i < 4; i++) vb.tube([[-0.36 + i * 0.24, 0.8, 1.42], [-0.36 + i * 0.24, 1.45, 1.42]], 0.012, 4, dark);
  vb.bbox([0.25, 1.1, 1.2], [0.14, 0.1, 0.06], 0.02, { kind: VK.plain, color: [0.85, 0.82, 0.75], layer: LAYER.cloth });
  vb.decal([0, 0.735, 0.95], [0, 1, 0], [0, 0, -1], [0.38, 0.38], 1);
  const wheels = [];
  for (const [x, z, steer] of [[-0.98, -1.0, 1], [0.98, -1.0, 1], [-0.98, 1.0, -1], [0.98, 1.0, -1]]) wheels.push({ x, y: 0.4, z, r: 0.4, w: 0.23, steer, drive: 1, mesh: 1 });
  return { vb, wheels, wheelR: 0.4, wheelW: 0.23, meshWheels: true };
};

// woven wire-mesh wheel for the rover
function meshWheelModel(vb, r, w) {
  // a woven wire tyre (grey mesh, open look from the rough steel layer), riveted titanium chevrons, a dished hub
  vb.lathe([[r * 0.9, -w * 0.5], [r * 0.985, -w * 0.32], [r * 0.985, w * 0.32], [r * 0.9, w * 0.5]], 24, { kind: VK.steel, color: [0.5, 0.49, 0.46], rough: 0.85 }, [0, 0, 0], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    for (const e of [-1, 1]) vb.box([e * w * 0.2, ca * r, sa * r], [w * 0.2, 0.01, r * 0.07], { kind: VK.steel, color: [0.72, 0.7, 0.66] }, [[1, 0, 0], [0, ca, sa], [0, -sa, ca]]);
  }
  vb.lathe([[r * 0.88, -w * 0.4], [r * 0.5, -w * 0.25], [r * 0.32, -w * 0.3], [0.001, -w * 0.32]], 16, { kind: VK.steel, color: [0.66, 0.65, 0.62] }, [0, 0, 0], [0, Math.PI / 2, 0]);
  vb.lathe([[0.001, w * 0.3], [r * 0.3, w * 0.25], [r * 0.88, w * 0.4]], 16, { kind: VK.steel, color: [0.66, 0.65, 0.62] }, [0, 0, 0], [0, Math.PI / 2, 0]);
  vb.cyl([w * 0.34, 0, 0], r * 0.16, 0.06, 10, { kind: VK.steel, color: [0.4, 0.4, 0.38] }, [0, Math.PI / 2, 0]);
}

// ---------------------------------------------------------------- sea models
VModels.speedboat = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 0.8 };
  // a glossy deep-V hull: white topsides with a flare, a hard chine, a blue bottom, an open cockpit well
  const GEL = { kind: VK.plain, color: [0.93, 0.93, 0.9], rough: 0.22, metal: 0 }, BOT = { kind: VK.plain, color: [0.1, 0.22, 0.42], rough: 0.35 };
  const sta = [[-3.0, 0.03, 1.05], [-2.55, 0.42, 1.0], [-1.7, 0.82, 0.95], [-0.6, 0.98, 0.92], [0.8, 1.0, 0.9], [2.0, 0.98, 0.88], [2.6, 0.95, 0.88]];
  const top = [], bot = [];
  for (const [z, w, ys] of sta) {
    const kz = (z + 3) / 5.6, chineY = 0.42 + (1 - Math.min(1, kz * 2.5)) * 0.25, keel = 0.0 + (1 - Math.min(1, kz * 2.2)) * 0.32;
    top.push([[-w, ys, z], [-w * 1.02, (ys + chineY) / 2, z], [-w * 0.97, chineY, z], [w * 0.97, chineY, z], [w * 1.02, (ys + chineY) / 2, z], [w, ys, z]]);
    bot.push([[-w * 0.97, chineY, z], [-w * 0.6, keel + (chineY - keel) * 0.45, z], [0, keel, z], [w * 0.6, keel + (chineY - keel) * 0.45, z], [w * 0.97, chineY, z]]);
  }
  // topsides: port side then starboard side as open strips (no lid over the deck)
  vb.rings(top.map((r) => r.slice(0, 3)), GEL, [false, false]);
  vb.rings(top.map((r) => r.slice(3)), GEL, [false, false]);
  vb._wrap((mb) => loftRings(mb, bot, Object.assign({ open: true }, BOT), [false, false]), BOT);
  vb.rings(top.map((r) => [[r[0][0], r[0][1] - 0.02, r[0][2]], [r[0][0] * 0.99, r[0][1] + 0.03, r[0][2]], [r[0][0] * 0.94, r[0][1] + 0.03, r[0][2]]]), { kind: VK.plain, color: [0.12, 0.25, 0.48], rough: 0.3 }, [false, false]);   // a coloured rub rail
  vb.rings(top.map((r) => [[r[5][0], r[5][1] - 0.02, r[5][2]], [r[5][0] * 0.99, r[5][1] + 0.03, r[5][2]], [r[5][0] * 0.94, r[5][1] + 0.03, r[5][2]]]), { kind: VK.plain, color: [0.12, 0.25, 0.48], rough: 0.3 }, [false, false]);
  // foredeck with a gentle crown from the bow back to the windscreen (wound to face up), and the transom
  for (let i = 0; i < 3; i++) { const a = top[i], b = top[i + 1], crown = (q) => q[1] + 0.08 * Math.abs(q[0]) / 1.0; vb._wrap((mb) => mb.quad([[a[0][0], a[0][1], a[0][2]], [b[0][0], b[0][1], b[0][2]], [0, b[0][1] + 0.08, b[0][2]], [0, a[0][1] + 0.08, a[0][2]]], [[0, 0], [0, 1], [1, 1], [1, 0]], GEL, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]), GEL); vb._wrap((mb) => mb.quad([[0, a[5][1] + 0.08, a[5][2]], [0, b[5][1] + 0.08, b[5][2]], [b[5][0], b[5][1], b[5][2]], [a[5][0], a[5][1], a[5][2]]], [[0, 0], [0, 1], [1, 1], [1, 0]], GEL, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]), GEL); void crown; }
  { const t = top[top.length - 1], bb = bot[bot.length - 1]; vb._wrap((mb) => { mb.quad([t[0], t[2], t[3], t[5]].map((q) => [q[0], q[1], q[2] + 0.01]), [[0, 0], [1, 0], [1, 1], [0, 1]], GEL, [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]]); mb.quad([bb[0], bb[2], bb[2], bb[4]].map((q) => [q[0], q[1], q[2] + 0.01]), [[0, 0], [1, 0], [1, 1], [0, 1]], BOT, [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]]); }, GEL); }
  vb.box([0, 0.5, 0.95], [0.88, 0.02, 1.7], { kind: VK.plain, color: [0.8, 0.8, 0.76], rough: 0.5 });       // cockpit sole
  vb.box([0, 0.8, 1.9], [0.86, 0.02, 0.62], { kind: VK.deck, color: [0.78, 0.62, 0.42] });            // teak swim deck aft
  vb.bbox([0, 0.95, -0.4], [0.85, 0.16, 0.08], 0.03, P);                     // console
  vb.glassQuad([[-0.8, 1.1, -0.45], [0.8, 1.1, -0.45], [0.75, 1.42, -0.25], [-0.75, 1.42, -0.25]], [0.7, 0.8, 0.85], 0.2);
  vb.box([0, 1.05, -0.3], [0.5, 0.03, 0.12], { kind: VK.interior });
  vb.gauge([-0.25, 1.09, -0.36], [0, 0.5, 1], [0, 1, 0], 0.04, 0); vb.gauge([-0.12, 1.09, -0.36], [0, 0.5, 1], [0, 1, 0], 0.035, 3);
  vb.lathe([[0.16, -0.012], [0.18, 0], [0.16, 0.012]], 16, { color: [0.85, 0.85, 0.85], rough: 0.3 }, [-0.25, 1.12, -0.15], [-0.6, 0, 0]);
  const seat = { layer: LAYER.leather, color: [0.75, 0.72, 0.65], kind: VK.plain };
  for (const s of [-1, 1]) { vb.bbox([s * 0.35, 0.92, 0.2], [0.25, 0.08, 0.22], 0.05, seat); vb.bbox([s * 0.35, 1.15, 0.42], [0.25, 0.2, 0.05], 0.05, seat); }
  vb.bbox([0, 0.92, 1.4], [0.8, 0.08, 0.35], 0.05, seat);
  vb.bbox([0, 0.95, 2.35], [0.35, 0.22, 0.25], 0.05, { kind: VK.paint, py: -1, color: [0.15, 0.15, 0.15] });   // outboard cowling
  vb.box([0, 0.35, 2.6], [0.06, 0.45, 0.1], { kind: VK.steel, color: [0.3, 0.3, 0.3] });
  for (const s of [-1, 1]) { vb.tube([[s * 0.95, 1.1, -1.5], [s * 0.98, 1.12, 2.0]], 0.02, 6, { kind: VK.steel, color: [0.8, 0.8, 0.78] }); vb.decal([s * 1.0, 0.75, -1.6], [s, 0.25, 0], [0, 1, 0], [0.5, 0.33], 100 + 9); }
  vb.decal([0, 0.9, -2.1], [0, 1, 0], [0, 0, -1], [0.5, 0.5], 1);
  return { vb, hull: { len: 5.5, beam: 2.0, draft: 0.35, deckY: 0.78 } };
};

VModels.gunboat = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 1.0 };
  const st = [[-6.2, 0.02, 1.25, 0.3], [-5.6, 0.7, 1.3, 0.75], [-4.0, 1.55, 1.35, 0.95], [-1.0, 1.85, 1.4, 1.0], [2.5, 1.85, 1.4, 1.0], [5.2, 1.75, 1.35, 0.9], [6.0, 1.6, 1.3, 0.7]];
  const hull = st.map(([z, w, ht, hb]) => { const ring = []; for (let s = 0; s < 16; s++) { const a = (s / 16) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); const up = sn > 0; ring.push([w * Math.sign(c) * Math.pow(Math.abs(c), up ? 0.55 : 0.85), 0.9 + (up ? sn * ht * 0.75 : sn * hb * (0.5 + 0.5 * Math.abs(sn))), z]); } return ring; });
  vb.rings(hull, P);
  vb.box([0, 1.9, 0], [1.75, 0.03, 5.8], { kind: VK.deck, color: [0.7, 0.66, 0.6] });
  // wheelhouse
  vb.bbox([0, 2.6, -0.5], [1.05, 0.7, 1.4], 0.06, P);
  vb.bbox([0, 3.35, -0.5], [1.15, 0.05, 1.55], 0.03, P);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) vb.glassQuad([[s * 1.055, 2.75, -1.6 + i * 0.75], [s * 1.055, 2.75, -1.05 + i * 0.75], [s * 1.055, 3.15, -1.05 + i * 0.75], [s * 1.055, 3.15, -1.6 + i * 0.75]].map((p) => s > 0 ? p : [p[0], p[1], p[2]]), [0.7, 0.8, 0.85], 0.25);
  for (let i = 0; i < 3; i++) vb.glassQuad([[-0.95 + i * 0.66, 2.75, -1.905], [-0.4 + i * 0.66, 2.75, -1.905], [-0.4 + i * 0.66, 3.15, -1.905], [-0.95 + i * 0.66, 3.15, -1.905]], [0.7, 0.8, 0.85], 0.25);
  vb.tube([[0, 3.4, 0.2], [0, 5.3, 0.4]], 0.06, 8, P); vb.box([0, 4.8, 0.36], [0.6, 0.03, 0.03], P);   // mast and yard
  vb.lathe([[0.001, 0], [0.25, 0.02], [0.25, 0.08], [0.001, 0.1]], 12, { kind: VK.paint, py: -1 }, [0, 4.4, 0.3], [-Math.PI / 2, 0, 0]);    // radar dome
  vb.lathe([[0.18, 0], [0.2, 0.06], [0.001, 0.1]], 12, { kind: VK.lamp, color: [1, 0.95, 0.85], emissive: 14 }, [0.5, 3.45, -1.7], [0, Math.PI, 0]);   // searchlight
  for (const s of [-1, 1]) { vb.tube([[s * 1.7, 2.3, -5.0], [s * 1.8, 2.32, 5.0]], 0.025, 6, { kind: VK.steel, color: [0.6, 0.6, 0.58] }); for (let i = 0; i < 9; i++) vb.tube([[s * 1.72, 1.92, -4.5 + i * 1.15], [s * 1.75, 2.3, -4.5 + i * 1.15]], 0.02, 5, { kind: VK.steel, color: [0.6, 0.6, 0.58], detail: true }); }
  for (const s of [-1, 1]) { vb.decal([s * 1.86, 1.5, -4.2], [s, 0.15, 0], [0, 1, 0], [0.9, 0.62], 100 + 56); vb.decal([s * 1.06, 2.6, -0.5], [s, 0, 0], [0, 1, 0], [0.6, 0.6], 1); }
  vb.lathe([[0.3, -0.25], [0.3, 0.25]], 10, { kind: VK.paint, py: -1, color: [0.9, 0.9, 0.9] }, [0.9, 2.25, 4.0], [0, 0, 0]);   // life raft canisters
  vb.lathe([[0.3, -0.25], [0.3, 0.25]], 10, { kind: VK.paint, py: -1, color: [0.9, 0.9, 0.9] }, [-0.9, 2.25, 4.0], [0, 0, 0]);
  vb.box([0, 2.1, 5.3], [0.6, 0.18, 0.35], { kind: VK.paint, py: 0.4 });
  // bow turret (twin autocannon) and stern machine gun
  const tur = new VB();
  tur.lathe([[0.6, 0], [0.62, 0.2], [0.5, 0.45], [0.001, 0.5]], 16, P, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  tur.bbox([0, 0.45, 0.0], [0.55, 0.25, 0.45], 0.08, P);
  const gun = new VB();
  for (const s of [-1, 1]) { gun.cyl([s * 0.18, 0, -0.7], 0.045, 1.4, 10, { kind: VK.steel, color: [0.2, 0.2, 0.19] }); gun.cyl([s * 0.18, 0, -1.45], 0.06, 0.14, 10, { kind: VK.steel, color: [0.12, 0.12, 0.11] }); }
  gun.box([0, 0, 0], [0.3, 0.12, 0.2], { kind: VK.paint, py: -1 });
  const mg = new VB(); mgModel(mg, 1.1, { shield: true });
  return { vb, hull: { len: 12, beam: 3.7, draft: 0.95, deckY: 1.9 }, parts: { turret: { vb: tur, at: [0, 1.93, -3.9] }, gun: { vb: gun, at: [0, 0.5, -0.3], parent: 'turret' }, sternGun: { vb: mg, at: [0, 2.35, 5.0] } } };
};

VModels.landingcraft = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 1.0 };
  // a flat-bottomed box hull with a hinged bow ramp and a raised stern cockpit
  // hull: a lofted flat-bottomed section with rounded chines; the bottom rises toward the bow
  const hs = (z, lift, w = 1.6) => [[-w, 0.72, z], [w, 0.72, z], [w * 1.01, 0.4, z], [w * 0.92, 0.08 + lift, z], [w * 0.5, lift, z], [-w * 0.5, lift, z], [-w * 0.92, 0.08 + lift, z], [-w * 1.01, 0.4, z]];
  vb.rings([hs(-3.6, 0.4, 1.52), hs(-2.8, 0.12, 1.6), hs(0, 0, 1.62), hs(4.4, 0, 1.6), hs(4.78, 0.06, 1.55)], P);
  vb.tube([[-1.66, 0.42, -3.4], [-1.68, 0.42, 4.7]], 0.06, 6, { kind: VK.plain, color: [0.12, 0.1, 0.08], rough: 0.8 });   // rubbing strakes
  vb.tube([[1.66, 0.42, -3.4], [1.68, 0.42, 4.7]], 0.06, 6, { kind: VK.plain, color: [0.12, 0.1, 0.08], rough: 0.8 });
  for (const s of [-1, 1]) {
    vb.box([s * 1.55, 1.15, 0.4], [0.08, 0.5, 4.0], P);                                                  // armoured side walls
    vb.tube([[s * 1.58, 1.67, -3.55], [s * 1.58, 1.67, 4.35]], 0.05, 6, P);                              // coaming rail
    for (let i = 0; i < 9; i++) vb.box([s * 1.64, 1.1, -3.1 + i * 0.9], [0.03, 0.52, 0.035], P);        // outside stiffeners
    vb.cyl([s * 1.2, 1.7, 3.9], 0.07, 0.25, 8, { kind: VK.steel, color: [0.25, 0.25, 0.24] }, [Math.PI / 2, 0, 0]);   // bitts
  }
  // exhaust stacks out of the stern bulkhead
  for (const x of [-0.6, -0.1]) vb.tube([[x, 1.25, 4.6], [x, 1.85, 4.6], [x, 1.95, 4.75]], 0.07, 8, { kind: VK.exhaust });
  { const ring = []; for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI * 2; ring.push([1.62, 1.15 + Math.sin(a) * 0.24, 3.2 + Math.cos(a) * 0.24]); } vb.tube(ring, 0.045, 6, { kind: VK.plain, color: [0.9, 0.45, 0.15], rough: 0.6 }); }   // life ring
  vb.box([0, 0.72, 0.6], [1.47, 0.02, 4.0], { kind: VK.deck, color: [0.6, 0.57, 0.52] });
  vb.box([0, 1.25, 4.4], [1.6, 0.6, 0.35], P);
  vb.bbox([0.95, 2.1, 3.9], [0.5, 0.35, 0.45], 0.05, P);   // armoured helm
  vb.box([0.95, 2.25, 3.44], [0.4, 0.05, 0.02], { kind: VK.darkglass });
  vb.decal([1.64, 1.2, 1.5], [1, 0, 0], [0, 1, 0], [0.9, 0.6], 100 + 44);
  vb.decal([-1.64, 1.2, 1.5], [-1, 0, 0], [0, 1, 0], [0.9, 0.6], 100 + 44);
  for (const s of [-1, 1]) vb.decal([s * 1.64, 1.25, -1.5], [s, 0, 0], [0, 1, 0], [0.6, 0.6], 1);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) vb.box([s * 1.47, 1.3, -2.6 + i * 1.2], [0.03, 0.05, 0.05], { kind: VK.steel, color: [0.3, 0.3, 0.3], detail: true });
  const ramp = new VB();
  ramp.box([0, 0.8, -0.06], [1.5, 0.8, 0.07], P);
  for (let i = 0; i < 7; i++) ramp.box([0, 0.15 + i * 0.22, 0.03], [1.4, 0.02, 0.02], { kind: VK.steel, color: [0.3, 0.3, 0.3], detail: true });
  const mg = new VB(); mgModel(mg, 1.0, { shield: true });
  return { vb, hull: { len: 9.2, beam: 3.3, draft: 0.5, deckY: 0.72, box: true }, parts: { ramp: { vb: ramp, at: [0, 0.05, -3.6] }, sternGun: { vb: mg, at: [-0.9, 1.9, 4.2] } } };
};

VModels.submarine = () => {
  const vb = new VB(), P = { kind: VK.paint, py: 1.2 };
  const prof = [[0.05, -9], [0.6, -8.4], [1.05, -7.2], [1.3, -5.5], [1.35, -2], [1.35, 3], [1.2, 5.5], [0.85, 7.3], [0.4, 8.6], [0.08, 9.3]];
  vb.lathe(prof.map(([r, z]) => [r, z]), 20, P, [0, 1.3, 0]);
  // flattened casing deck on top
  vb.box([0, 2.62, -1.0], [0.55, 0.06, 6.2], { kind: VK.deck, color: [0.45, 0.43, 0.4] });
  // dark red anti-fouling below the waterline, casing sides with free-flood holes, a deck gun, a bridge rail
  { const red = { kind: VK.plain, color: [0.36, 0.1, 0.08], rough: 0.7 }, rs = [];
    for (const [r, z] of prof.slice(1, -1)) { const ring = []; for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; ring.push([Math.cos(a) * r * 1.012, Math.min(1.3 + Math.sin(a) * r * 1.012, 0.95), z]); } rs.push(ring); }
    vb.rings(rs, red); }
  for (const s of [-1, 1]) { vb.box([s * 0.57, 2.45, -1.0], [0.02, 0.15, 6.2], P); for (let i = 0; i < 36; i++) vb.box([s * 0.595, 2.42, -6.8 + i * 0.33], [0.006, 0.04, 0.09], { color: [0.03, 0.03, 0.03], detail: true }); }
  vb.cyl([0, 2.8, -3.6], 0.18, 0.3, 12, { kind: VK.steel, color: [0.3, 0.3, 0.3] }, [Math.PI / 2, 0, 0]);
  vb.bbox([0, 3.0, -3.6], [0.16, 0.14, 0.3], 0.04, P);
  vb.lathe([[0.06, 0], [0.05, -1.6], [0.065, -1.65]], 10, { kind: VK.steel, color: [0.22, 0.22, 0.22] }, [0, 3.02, -3.8]);
  { const ring = []; for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI * 2; ring.push([Math.cos(a) * 0.48, 4.25, -0.8 + Math.sin(a) * 1.25]); } vb.tube(ring, 0.02, 4, { kind: VK.steel, color: [0.3, 0.3, 0.3], detail: true }); for (let k = 0; k < 16; k += 2) vb.tube([[ring[k][0], 3.98, ring[k][2]], ring[k]], 0.015, 4, { kind: VK.steel, color: [0.3, 0.3, 0.3], detail: true }); }
  // conning tower (sail)
  vb.rings([sect(-2.4, 0.12, 0.05, 0.05, 3.2, 12, 2), sect(-2.0, 0.5, 0.7, 0.3, 3.1, 12, 2.2), sect(0.3, 0.5, 0.75, 0.3, 3.1, 12, 2.2), sect(1.4, 0.3, 0.5, 0.3, 3.0, 12, 2)], P);
  vb.box([0, 3.95, -0.8], [0.42, 0.06, 1.2], P);
  vb.tube([[0, 3.9, -0.1], [0, 5.2, -0.1]], 0.05, 6, { kind: VK.steel, color: [0.3, 0.3, 0.3] });   // periscope
  vb.tube([[0.15, 3.9, 0.2], [0.15, 4.8, 0.2]], 0.04, 6, { kind: VK.steel, color: [0.3, 0.3, 0.3] });
  for (const s of [-1, 1]) {
    vb.decal([s * 0.5, 3.3, -0.8], [s, 0, 0], [0, 1, 0], [1.1, 0.75], 100 + 33);
    vb.box([s * 1.6, 1.3, -6.5], [0.45, 0.03, 0.4], P);               // bow planes
    vb.box([s * 0.9, 1.3, 8.4], [0.55, 0.03, 0.35], P);               // stern planes
  }
  vb.box([0, 1.3, 8.5], [0.03, 0.9, 0.4], P);                          // rudder
  const prop = new VB();
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; prop.box([Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0], [0.32, 0.12, 0.02], { kind: VK.plain, color: [0.65, 0.45, 0.25], metal: 1, rough: 0.35 }, [[Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0.35, 0.94]]); }
  prop.lathe([[0.001, -0.2], [0.14, -0.1], [0.14, 0.1], [0.001, 0.25]], 10, { kind: VK.plain, color: [0.65, 0.45, 0.25], metal: 1, rough: 0.35 });
  return { vb, hull: { len: 18, beam: 2.7, draft: 1.5, deckY: 2.62, sub: true }, parts: { prop: { vb: prop, at: [0, 1.3, 9.4] } } };
};
