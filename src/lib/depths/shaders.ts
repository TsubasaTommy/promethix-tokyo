/** 「海図の外」のシェーダー（WebGL2）。光は、手に持つ灯（影つき）と、燭台・常夜灯（壁の影だけを先に焼いておく） */
export const MAX_LIGHTS = 8;
/** 灯の届く距離（m） */
export const LAMP_RANGE = 17;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
precision highp samplerCubeShadow;
`;

/** 光・霧。どのシェーダーも同じ計算を使う */
const LIGHT = `
uniform vec3 uEye;
uniform vec4 uLamp;      /* 手の灯の位置と強さ */
uniform float uTime, uDark, uGain;
uniform int uCount;
uniform vec4 uLP[${MAX_LIGHTS}];  /* 位置と強さ */
uniform vec4 uLC[${MAX_LIGHTS}];  /* 色と、壁の影の層 */
uniform vec3 uAmb, uSunDir, uSunCol;
uniform vec4 uFog;       /* 色と濃さ */
uniform vec4 uGrid;      /* 地図の広さ（1/m）と、有無 */
uniform sampler2DArray uVis;
const vec3 FLAME = vec3(1.0, 0.56, 0.22);
float reachOf(float d2) {
  float k = clamp(1.0 - d2 * d2 / ${(LAMP_RANGE ** 4).toFixed(1)}, 0.0, 1.0);
  return k * k / (d2 + 2.4);
}
float seen(int i, vec3 p) { return uLC[i].a < 0.0 ? 1.0 : smoothstep(0.1, 0.9, texture(uVis, vec3(p.xz * uGrid.xy, uLC[i].a)).r); }
/* 光のまわりの霧の明るさ（視線に沿った積分） */
float halo(vec3 rd, float dist, vec3 l) {
  vec3 q = uEye - l;
  float b = dot(rd, q), s = 1.0 / sqrt(max(dot(q, q) - b * b, 0.004));
  return s * (atan((dist + b) * s) - atan(b * s));
}
vec3 fogged(vec3 c, vec3 p) {
  vec3 v = p - uEye;
  float d = length(v);
  vec3 rd = v / max(d, 1e-4);
  float t = exp(-d * uFog.a);
  vec3 f = uFog.rgb * (1.0 + 2.2 * uDark);
  c = mix(f, c, t);
  float reach = min(d, 40.0);
  c += FLAME * uLamp.a * uFog.a * 0.008 * min(halo(rd, reach, uLamp.xyz), 2.2);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uCount) break;
    float near = exp(-length(uLP[i].xyz - uEye) * uFog.a);
    c += uLC[i].rgb * uLP[i].a * uFog.a * 0.16 * near * min(halo(rd, reach, uLP[i].xyz), 7.0);
  }
  return c;
}`;

export const SOLID_VS = `${HEAD}
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in uint aMat;
layout(location=3) in vec2 aUv;
layout(location=4) in vec3 aCol;
layout(location=5) in uint aBone;
uniform mat4 uVP, uModel, uBones[10];
uniform bool uRig;
out vec3 vP, vN, vC, vL;
out vec2 vUv;
flat out int vM;
void main() {
  mat4 m = uRig ? uBones[int(aBone)] : uModel;
  vec4 p = m * vec4(aPos, 1.0);
  vP = p.xyz;
  vL = aPos + vec3(0.0, float(aBone) * 3.0, 0.0);
  vN = mat3(m) * aNor;
  vC = aCol;
  vUv = aUv;
  vM = int(aMat);
  gl_Position = uVP * p;
}`;

export const SHADOW_FS = `${HEAD}
void main() {}`;

export const SOLID_FS = `${HEAD}
in vec3 vP, vN, vC, vL;
in vec2 vUv;
flat in int vM;
out vec4 o;
uniform sampler2DArray uMat;
uniform samplerCubeShadow uShadow;
uniform sampler2D uOcc, uMirror;
uniform vec2 uRes;
uniform vec4 uCast;     /* 影の有無・遠近の係数2つ・手の揺れ */
uniform vec4 uWet;      /* 床の高さ・ぬれ具合・映り込みの有無・これより下を描かない */
uniform float uGhost;   /* 影の体（0 なら、ふつうの物） */
uniform float uFade;
${LIGHT}
float h3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float castAt(vec3 v) {
  vec3 a = abs(v);
  float m = max(a.x, max(a.y, a.z));
  return texture(uShadow, vec4(v, uCast.y + uCast.z / m));
}
float shadowed(vec3 p, vec3 n) {
  if (uCast.x < 0.5) return 1.0;
  vec3 v = p + n * 0.035 - uLamp.xyz;
  float d = length(v);
  vec3 a = normalize(cross(v, vec3(0.3, 1.0, 0.2))), b = normalize(cross(v, a));
  float t = h3(vec3(gl_FragCoord.xy, 1.0)) * 6.283;
  vec2 r = vec2(cos(t), sin(t)) * (0.012 + 0.011 * d);
  float s = castAt(v + a * r.x + b * r.y) + castAt(v - a * r.x - b * r.y) + castAt(v - a * r.y + b * r.x) + castAt(v + a * r.y - b * r.x);
  return s * 0.25;
}
/* 灯の枠が落とす、ゆれる影 */
float cage(vec3 d) {
  float a = atan(d.x, d.z) + uCast.w;
  float bar = smoothstep(0.93, 1.0, abs(cos(a * 2.0)));
  return (1.0 - 0.5 * bar * smoothstep(0.98, 0.7, abs(d.y))) * smoothstep(-0.995, -0.86, d.y);
}
float spec(vec3 n, vec3 v, vec3 l, float rough) {
  vec3 h = normalize(v + l);
  float a = rough * rough, nh = max(dot(n, h), 0.0);
  float d = nh * nh * (a * a - 1.0) + 1.0;
  float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(h, v), 0.0, 1.0), 5.0);
  return a * a / (3.14 * d * d) * f * 0.25 / max(0.12, max(dot(n, v), 0.0));
}
void main() {
  if (vP.y < uWet.w) discard;
  if (vM == 10) { o = vec4(fogged(vC * (1.1 + 0.12 * sin(uTime * 0.9 + vP.x * 3.0)), vP) * uGain, 1.0); return; }
  if (uFade < 0.999) { if (n3(vL * 9.0 + uTime * 0.15) * 0.8 + h3(vec3(gl_FragCoord.xy, 3.0)) * 0.2 > uFade) discard; }
  vec3 view = uEye - vP;
  float dist = length(view);
  view /= dist;
  vec3 n = normalize(vN);
  if (dot(n, view) < 0.0) n = -n;
  vec3 flatN = n;
  vec4 tex = texture(uMat, vec3(vUv, float(vM)));
  /* 面の傾きを、画面の微分から向きに直す */
  vec3 dx = dFdx(vP), dy = dFdy(vP);
  vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec3 px = cross(dy, n), py = cross(n, dx);
  vec3 T = px * ux.x + py * uy.x, B = px * ux.y + py * uy.y;
  float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
  vec2 g = (tex.rg * 2.0 - 1.0) * (vM == 4 || vM == 6 ? 0.6 : 1.0);
  n = normalize(n + (T * g.x + B * g.y) * k);
  vec3 base = vC * vC * tex.b * tex.b * 1.35;
  float rough = tex.a;
  /* 床のぬれ */
  float up = smoothstep(0.85, 0.99, flatN.y) * step(abs(vP.y - uWet.x), 0.12);
  float pool = up * uWet.y * smoothstep(0.42, 0.62, n3(vec3(vP.xz * 0.42, 2.0)) * 0.7 + 0.3 * n3(vec3(vP.xz * 1.7, 5.0)));
  rough = mix(rough, 0.07, pool);
  base *= 1.0 - 0.45 * pool;
  n = normalize(mix(n, flatN, pool * 0.85));
  float metal = vM == 5 ? 1.0 : 0.0;
  /* すみの暗さ */
  vec4 occ = uGrid.z > 0.5 ? texture(uOcc, (vP.xz + flatN.xz * 0.45) * uGrid.xy) : vec4(0.0);
  float ao = 1.0 - 0.72 * occ.r;
  float indoor = occ.g;
  vec3 c = vec3(0.0);
  /* 手の灯 */
  vec3 l = uLamp.xyz - vP;
  float d2 = dot(l, l);
  l *= inversesqrt(d2);
  float e = uLamp.a * reachOf(d2) * shadowed(vP, flatN) * cage(-l);
  float nl = max(dot(n, l), 0.0);
  c += FLAME * e * (base * nl * (1.0 - 0.6 * metal) + spec(n, view, l, rough) * nl * (metal > 0.5 ? base * 14.0 : vec3(1.0)) * 1.4);
  /* 燭台・常夜灯 */
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uCount) break;
    vec3 q = uLP[i].xyz - vP;
    float s2 = dot(q, q);
    float s = uLP[i].a * reachOf(s2);
    if (s < 0.0006) continue;
    s *= seen(i, vP + flatN * 0.3);
    q *= inversesqrt(s2);
    float m = max(dot(n, q), 0.0);
    c += uLC[i].rgb * s * (base * (m * 0.88 + 0.12) + spec(n, view, q, rough) * m * (metal > 0.5 ? base * 14.0 : vec3(1.0)));
  }
  /* 空の光と、目の慣れ */
  float sun = max(dot(n, uSunDir), 0.0) * (1.0 - indoor);
  c += base * (uSunCol * sun + uAmb * (0.55 + 0.45 * n.y) * ao * (1.0 - 0.8 * indoor));
  float rim = pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 2.5);
  c += uDark * vec3(0.045, 0.075, 0.095) * (base * (0.5 + 0.5 * n.y + 0.35 * n.x) * 1.8 + 0.05 * rim) * ao * exp(-dist * 0.075);
  c *= mix(1.0, ao, 0.5);
  /* 影の体。光をほとんど返さず、ふちは煙のようにほどける */
  if (uGhost > 0.0) {
    float edge = 1.0 - max(dot(normalize(vN) * sign(dot(vN, view)), view), 0.0);
    if (uGhost > 0.5 && edge > 0.5 + 0.55 * n3(vP * 7.0 + vec3(0.0, -uTime * 0.5, 0.0))) discard;
    c = c * mix(1.0, 0.3, uGhost) + uGhost * rim * (uDark * vec3(0.012, 0.02, 0.026) + 0.02 * uAmb);
  }
  /* 映り込み */
  if (uWet.z > 0.5 && up > 0.0) {
    float f = 0.03 + 0.97 * pow(1.0 - clamp(dot(flatN, view), 0.0, 1.0), 5.0);
    float gloss = up * mix(0.16 * (1.0 - tex.a), 1.0, pool);
    vec2 suv = gl_FragCoord.xy / uRes + n.xz * 0.05 + g * 0.004;
    c += textureLod(uMirror, suv, mix(3.4, 0.6, pool)).rgb * f * gloss * 0.9;
  }
  o = vec4(fogged(c, vP) * uGain, 1.0);
}`;

/** 水面 */
export const WATER_VS = `${HEAD}
layout(location=0) in vec3 aPos;
uniform mat4 uVP;
out vec3 vP;
void main() { vP = aPos; gl_Position = uVP * vec4(aPos, 1.0); }`;
export const WATER_FS = `${HEAD}
in vec3 vP;
out vec4 o;
uniform sampler2D uMirror;
uniform sampler2DArray uMat;
uniform vec2 uRes;
uniform vec4 uTint;       /* 水の色と、濁り */
uniform vec4 uRing[4];    /* 足もとの波紋（x・z・経った秒・強さ） */
uniform bool uMirrored;
uniform float uSwell;
${LIGHT}
void main() {
  vec3 view = uEye - vP;
  float dist = length(view);
  view /= dist;
  vec2 p = vP.xz;
  vec2 a = texture(uMat, vec3(p * 0.13 + uTime * vec2(0.011, 0.007), 4.0)).rg + texture(uMat, vec3(p * 0.21 - uTime * vec2(0.008, 0.012), 7.0)).rg - 1.0;
  vec2 g = a * 0.09 * uSwell;
  g += uSwell * 0.035 * vec2(cos(p.x * 1.7 + uTime * 0.7 + p.y * 0.6), sin(p.y * 1.3 - uTime * 0.6 + p.x * 0.4));
  for (int i = 0; i < 4; i++) {
    vec2 d = p - uRing[i].xy;
    float r = length(d), t = uRing[i].z;
    float w = exp(-abs(r - t * 1.1) * 5.0) * exp(-t * 1.1) * uRing[i].w;
    g += d / max(r, 0.01) * sin((r - t * 1.1) * 26.0) * w * 0.28;
  }
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  /* 暗がりでも水と分かるように、映り込みを実際より強くする */
  float f = 0.09 + 0.91 * pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 3.2);
  vec3 c = vec3(0.0);
  vec2 suv = gl_FragCoord.xy / uRes;
  if (uMirrored) c = textureLod(uMirror, suv + g * 0.35, 0.4).rgb * f;
  vec3 l = uLamp.xyz - vP;
  float d2 = dot(l, l);
  vec3 h = normalize(view + l * inversesqrt(d2));
  c += FLAME * uLamp.a * reachOf(d2) * (pow(max(dot(n, h), 0.0), 380.0) * 7.0 + 0.02 * uTint.a);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uCount) break;
    vec3 q = uLP[i].xyz - vP;
    float s2 = dot(q, q);
    h = normalize(view + q * inversesqrt(s2));
    c += uLC[i].rgb * uLP[i].a * reachOf(s2) * seen(i, vP) * (pow(max(dot(n, h), 0.0), 260.0) * 5.0 + 0.012 * uTint.a);
  }
  h = normalize(view + uSunDir);
  c += uSunCol * (pow(max(dot(n, h), 0.0), 220.0) * 3.0);
  c += uTint.rgb * uTint.a * (uAmb * 0.6 + uSunCol * 0.12 + uDark * vec3(0.004, 0.008, 0.01));
  float alpha = clamp(f + uTint.a, 0.0, 1.0);
  o = vec4(mix(c / max(alpha, 0.05), fogged(c / max(alpha, 0.05), vP), 0.55) * uGain, alpha);
}`;

/** 壁の字・紙の字・薔薇窓 */
export const DECAL_VS = `${HEAD}
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUv;
layout(location=2) in float aKind;
uniform mat4 uVP;
out vec3 vP;
out vec2 vUv;
flat out float vK;
void main() { vP = aPos; vUv = aUv; vK = aKind; gl_Position = uVP * vec4(aPos, 1.0); gl_Position.z -= 0.0006 * gl_Position.w; }`;
export const DECAL_FS = `${HEAD}
in vec3 vP;
in vec2 vUv;
flat in float vK;      /* 0 刻んだ字 / 1 光る字 / 2 すみの字 / 3 薔薇窓 / 4 輪の字 */
out vec4 o;
uniform sampler2D uText;
uniform float uClip;
${LIGHT}
void main() {
  if (vP.y < uClip) discard;
  vec4 t = texture(uText, vUv);
  vec3 l = uLamp.xyz - vP;
  vec3 lit = FLAME * uLamp.a * reachOf(dot(l, l));
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uCount) break;
    vec3 q = uLP[i].xyz - vP;
    lit += uLC[i].rgb * uLP[i].a * reachOf(dot(q, q)) * seen(i, uEye * 0.02 + vP * 0.98);
  }
  float d = distance(vP, uEye);
  float fog = exp(-d * uFog.a);
  if (vK < 0.5 || vK > 3.5) {
    vec2 px = 1.6 / vec2(textureSize(uText, 0));
    float edge = t.a - texture(uText, vUv + vec2(px.x, -px.y)).a;
    /* 刻んだ溝に、金の箔が残っている */
    float a = t.a * 0.94;
    vec3 c = t.a * vec3(0.92, 0.66, 0.34) * (0.42 - 0.3 * max(edge, 0.0)) * (lit * 1.3 + 0.012 + 0.03 * uDark) + lit * max(-edge, 0.0) * 0.4;
    float w = max(a, max(-edge, 0.0) * 0.6);
    o = vec4(c * fog * uGain, w);
  } else if (vK < 1.5) {
    float flick = 0.86 + 0.14 * sin(uTime * 1.3 + vP.x * 3.0 + vP.z * 2.0);
    float a = t.a * uDark * flick * exp(-d * 0.03);
    o = vec4(vec3(0.2, 0.85, 0.66) * a * 1.15 + lit * t.a * 0.025, 0.0);
    o.rgb *= uGain;
  } else if (vK < 2.5) {
    o = vec4(0.0, 0.0, 0.0, t.a * 0.7);
  } else {
    o = vec4(t.rgb * t.rgb * t.a * (0.3 + 0.16 * uDark) * mix(0.6, 1.0, fog) * uGain, t.a);
  }
}`;

/** 炎とそのまわりの光（板を、いつも目の方へ向ける） */
export const FLAME_VS = `${HEAD}
uniform mat4 uVP;
uniform vec3 uRight, uUp;
uniform vec4 uAt[24];     /* 位置と大きさ */
uniform float uBlue[24];
out vec2 vQ;
flat out float vS, vB;
void main() {
  vec4 a = uAt[gl_InstanceID];
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vQ = q * vec2(1.0, 1.0);
  vS = float(gl_InstanceID) * 3.7 + a.x + a.z;
  vB = uBlue[gl_InstanceID];
  gl_Position = uVP * vec4(a.xyz + (uRight * q.x + vec3(0.0, 1.0, 0.0) * q.y) * a.w * 4.0, 1.0);
}`;
export const FLAME_FS = `${HEAD}
in vec2 vQ;
flat in float vS, vB;
out vec4 o;
uniform float uTime, uGain;
void main() {
  vec2 p = vQ * 4.0;
  float t = uTime * 1.7 + vS;
  float sway = 0.16 * sin(t * 1.9) + 0.1 * sin(t * 4.3 + 1.0);
  float y = p.y + 0.9;
  p.x -= sway * max(y, 0.0) * 0.5;
  /* しずくの形。下がふくらみ、上へ細くなる */
  float u = clamp(y / (2.3 + 0.25 * sin(t * 3.1)), 0.0, 1.0);
  float w = 1.12 * pow(max(u, 1e-4), 0.6) * pow(max(1.0 - u, 1e-4), 1.3);
  float core = smoothstep(w, w * 0.1, abs(p.x)) * smoothstep(0.0, 0.05, w);
  float glow = exp(-dot(vQ, vQ) * 7.0) * smoothstep(1.0, 0.6, length(vQ));
  vec3 c = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.84, 0.55), smoothstep(0.1, 1.0, core)) * core * 4.0 + vec3(1.0, 0.45, 0.15) * glow * 0.32;
  c += vec3(0.1, 0.25, 1.0) * core * smoothstep(0.4, 0.0, y) * 1.5;
  o = vec4(c * vB * uGain, 0.0);
}`;

/** 舞うほこり。状態を持たず、番号と時刻だけから位置を決める */
export const DUST_VS = `${HEAD}
uniform mat4 uVP;
uniform float uPx, uFall;
out float vA;
out vec3 vCol;
${LIGHT}
float h(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  float i = float(gl_VertexID);
  vec3 s = vec3(h(i), h(i + 0.31), h(i + 0.77));
  vec3 box = vec3(11.0, 6.0, 11.0);
  vec3 p = s * box + vec3(sin(uTime * 0.11 + i) * 0.5, -uTime * (0.03 + uFall * h(i + 0.5)), cos(uTime * 0.13 + i * 1.7) * 0.5);
  p = uEye + mod(p - uEye, box) - box * 0.5;
  vec3 l = uLamp.xyz - p;
  vec3 c = FLAME * uLamp.a * reachOf(dot(l, l)) * 0.5 + uAmb * 0.8 + uDark * vec3(0.004, 0.008, 0.01);
  for (int k = 0; k < ${MAX_LIGHTS}; k++) {
    if (k >= uCount) break;
    vec3 q = uLP[k].xyz - p;
    c += uLC[k].rgb * uLP[k].a * reachOf(dot(q, q)) * seen(k, p) * 0.6;
  }
  float d = distance(p, uEye);
  vCol = c * uGain;
  vA = 0.7 * smoothstep(0.7, 1.9, d) * smoothstep(5.5, 3.0, d);
  gl_Position = uVP * vec4(p, 1.0);
  gl_PointSize = clamp(uPx * (0.006 + 0.012 * h(i + 0.9)) / gl_Position.w, 1.0, 9.0);
}`;
export const DUST_FS = `${HEAD}
in float vA;
in vec3 vCol;
out vec4 o;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  o = vec4(vCol * vA * smoothstep(1.0, 0.2, r), 0.0);
}`;

/** 空。町では、はるか上に落ちてきた穴の口が見える。浜では夜明け */
export const FULL_VS = `${HEAD}
out vec2 vUv;
void main() { vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUv * 2.0 - 1.0, 1.0, 1.0); }`;
export const SKY_FS = `${HEAD}
in vec2 vUv;
out vec4 o;
uniform mat4 uRay;
uniform int uKind;
uniform vec3 uEye, uSunDir;
uniform float uTime, uGain, uDark;
uniform vec4 uFog, uLamp;
float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 11.0; a *= 0.5; } return s; }
void main() {
  vec4 q = uRay * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 d = normalize(q.xyz / q.w - uEye);
  vec3 c = uFog.rgb * (1.0 + 2.2 * uDark);
  if (uKind == 1) {
    /* 穴の口。まわりを、流れ着いたものの影がゆっくり回る */
    float up = max(d.y, 0.0);
    vec2 p = d.xz / max(d.y, 0.05) - vec2(0.12, -0.75);
    float r = length(p), a = atan(p.y, p.x);
    float ring = exp(-pow((r - 0.36) / 0.045, 2.0)) * (0.55 + 0.6 * fbm(vec2(a * 2.0 + uTime * 0.02, r * 9.0)));
    float in_ = smoothstep(0.36, 0.2, r);
    float swirl = fbm(vec2(a * 1.5 + r * 3.0 - uTime * 0.015, r * 2.2));
    c += vec3(0.16, 0.12, 0.12) * ring * smoothstep(0.1, 0.4, up) * 0.9;
    c += vec3(0.05, 0.022, 0.02) * in_ * smoothstep(0.1, 0.4, up);
    c += vec3(0.02, 0.026, 0.034) * swirl * smoothstep(0.05, 0.5, up) * exp(-r * 0.5) * (1.0 + uDark);
    /* 手もとの灯が霧を照らすぶん。建物の側（fogged）と同じ式にそろえる */
    vec3 q = uEye - uLamp.xyz;
    float b = dot(d, q), s = 1.0 / sqrt(max(dot(q, q) - b * b, 0.004));
    c += vec3(1.0, 0.56, 0.22) * uLamp.a * uFog.a * 0.008 * min(s * (atan((40.0 + b) * s) - atan(b * s)), 2.2);
  } else if (uKind == 2) {
    float y = d.y;
    float s = max(dot(d, uSunDir), 0.0);
    vec3 zen = vec3(0.11, 0.2, 0.42), hor = vec3(1.05, 0.55, 0.32), mid = vec3(0.6, 0.42, 0.48);
    c = mix(hor, mid, smoothstep(0.0, 0.16, y));
    c = mix(c, zen, smoothstep(0.08, 0.6, y));
    c *= 0.34 + 0.4 * pow(s, 3.0);
    c += vec3(1.3, 0.62, 0.25) * pow(s, 24.0) * 0.55 + vec3(9.0, 5.6, 2.8) * smoothstep(0.99955, 0.9998, s);
    float cl = fbm(d.xz / max(y + 0.12, 0.05) * vec2(0.5, 1.6) + uTime * 0.004);
    float m = smoothstep(0.48, 0.74, cl) * smoothstep(0.02, 0.14, y);
    c = mix(c, mix(vec3(0.2, 0.17, 0.24), vec3(1.0, 0.5, 0.28), pow(s, 2.0)), m * 0.7);
    if (y < 0.0) c = mix(c, uFog.rgb, smoothstep(0.0, -0.05, y));
  }
  o = vec4(c * uGain, 1.0);
}`;

/** にじみ（明るい所を縮めながらぼかす）と、仕上げ */
export const DOWN_FS = `${HEAD}
in vec2 vUv;
out vec4 o;
uniform sampler2D uFrom;
uniform float uCut;
void main() {
  vec2 e = 1.0 / vec2(textureSize(uFrom, 0));
  vec3 c = texture(uFrom, vUv).rgb * 4.0;
  for (int i = 0; i < 4; i++) c += texture(uFrom, vUv + e * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb * 2.0;
  for (int i = 0; i < 4; i++) c += texture(uFrom, vUv + e * 2.0 * vec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0)).rgb;
  c /= 16.0;
  c = min(c, 24.0);
  o = vec4(c * smoothstep(uCut, uCut + 0.8, max(c.r, max(c.g, c.b)) + (uCut > 0.0 ? 0.0 : 1.0)), 1.0);
}`;
export const UP_FS = `${HEAD}
in vec2 vUv;
out vec4 o;
uniform sampler2D uFrom;
void main() {
  vec2 e = 1.0 / vec2(textureSize(uFrom, 0));
  vec3 c = texture(uFrom, vUv).rgb * 4.0;
  for (int i = 0; i < 4; i++) c += texture(uFrom, vUv + e * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb + texture(uFrom, vUv + e * 1.6 * vec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0)).rgb * 2.0;
  o = vec4(c / 16.0, 1.0);
}`;
export const FINAL_FS = `${HEAD}
in vec2 vUv;
out vec4 o;
uniform sampler2D uFrom, uBloom;
uniform float uTime, uDread, uShut, uBright, uDark;
float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
vec3 tone(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec2 p = vUv - 0.5;
  float r = dot(p, p);
  /* 近くにいるときだけ、端がゆがむ */
  vec2 uv = vUv + p * r * 0.09 * uDread * sin(uTime * 1.1 + r * 9.0);
  vec2 split = p * r * (0.006 + 0.022 * uDread);
  vec3 c = vec3(texture(uFrom, uv + split).r, texture(uFrom, uv).g, texture(uFrom, uv - split).b);
  c += texture(uBloom, uv).rgb * 0.16;
  float g = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(c, vec3(g) * vec3(0.92, 1.0, 1.06), 0.28 * uDread + 0.3 * uDark);
  c *= 1.0 - smoothstep(0.12, 0.62, r * (1.0 + 0.9 * uDread)) * 0.85;
  c = tone(c * uBright * 1.25);
  c = pow(c, vec3(1.0 / 2.2));
  c += (h(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * (0.028 + 0.03 * uDread + 0.012 * uDark);
  o = vec4(c * (1.0 - uShut), 1.0);
}`;
