/**
 * 仕上げのシェーダー。明るいところをぼかして足し（ブルーム）、文字の裏を抑えてから、sRGB に戻して画面へ出す。
 * 前提: srcTex(uv) = 元の絵、srcPx() = その大きさ（px）、bloomTex(uv) = ブルームの結果。uv は左下が (0, 0)
 */

/** ぼかしの段数・取り出す明るさ・足す強さ（横長の画面 / スマホ幅） */
export const BLOOM = { levels: 5, threshold: 0.2, strength: 0.42, strengthSmall: 0.32 };

export const POST_CORE = (small: boolean) => /* wgsl */ `
fn box4(uv: vec2f) -> vec3f {
  let d: vec2f = 1.0 / srcPx();
  return 0.25 * (srcTex(uv - d) + srcTex(uv + d * vec2f(1.0, -1.0)) + srcTex(uv + d * vec2f(-1.0, 1.0)) + srcTex(uv + d));
}
// 縮小の1段目。明るい部分だけを取り出す（しきい値の手前はなめらかに立ち上げる）
fn bright(uv: vec2f) -> vec4f {
  let c: vec3f = box4(uv);
  let top: f32 = max(c.x, max(c.y, c.z));
  let knee: f32 = ${(BLOOM.threshold * 0.5).toFixed(3)};
  let soft: f32 = clamp(top - ${BLOOM.threshold.toFixed(3)} + knee, 0.0, 2.0 * knee);
  return vec4f(c * max(soft * soft / (4.0 * knee), top - ${BLOOM.threshold.toFixed(3)}) / max(top, 0.0001), 1.0);
}
fn down(uv: vec2f) -> vec4f { return vec4f(box4(uv), 1.0); }
// 1段小さい絵を 3×3 のテントで拡大し、加算で足し戻す
fn up(uv: vec2f) -> vec4f {
  let d: vec2f = 1.0 / srcPx();
  let x: vec2f = vec2f(d.x, 0.0);
  let y: vec2f = vec2f(0.0, d.y);
  return vec4f((srcTex(uv) * 4.0
    + (srcTex(uv - x) + srcTex(uv + x) + srcTex(uv - y) + srcTex(uv + y)) * 2.0
    + srcTex(uv - x - y) + srcTex(uv + x - y) + srcTex(uv - x + y) + srcTex(uv + x + y)) / 16.0, 1.0);
}
/* 本文の列（横長の画面では左寄り、縦長では全幅）の裏を少し暗くし、強い光を押さえて、文字を読みやすくする。
   章の中（S_body.y）では、光の色味を残したまま輝度 0.07 を上限にする（--smoke の文字が 4.5:1 を保つ値）。
   文字のない区間（[data-interlude]）が見えている帯（S_body.zw）と、灯台の灯のまわりでは、抑えずに景色をそのまま見せる */
fn readable(c: vec3f, uv: vec2f) -> vec3f {
  // 境目が線に見えないよう、章の余白の中から長くぼかす
  let band: f32 = smoothstep(S_body.z - 0.1, S_body.z + 0.26, uv.y) * (1.0 - smoothstep(S_body.w - 0.26, S_body.w + 0.1, uv.y));
  // 灯台のまわりには小さな文字がないので、灯をそのまま見せる
  let b: vec2f = (uv - S_beam.xw) * vec2f(S_view.w, 1.0);
  let open: f32 = max(band, S_beam.z * exp(-b.x * b.x * 26.0 - b.y * b.y * 150.0) * smoothstep(0.85, 1.1, S_view.w));
  var m: f32 = mix(0.75, 1.0 - smoothstep(0.42, 0.66, uv.x), smoothstep(0.85, 1.1, S_view.w)) * (1.0 - open);
  // 日の出の水平線のすぐ上には文字を置かないので、暗くせず朝の光をそのまま見せる
  m *= 1.0 - S_sea.y * step(S_sea.x, uv.y) * (1.0 - smoothstep(0.12, 0.2, uv.y - S_sea.x));
  let base: vec3f = mix(c, c / (1.0 + c * 0.9) * 0.82, m);
  let lum: f32 = dot(base, vec3f(0.2126, 0.7152, 0.0722));
  // 強く抑えたところ（文字の裏の月や雲）は、茶色く濁らないよう青い影の色へ寄せる
  let cut: f32 = lum / (0.07 + lum);
  let capped: vec3f = mix(base * (0.07 / (0.07 + lum)), vec3f(0.62, 1.0, 1.62) * 0.07 * cut, 0.85 * cut * cut);
  return mix(base, capped, S_body.y * (1.0 - open) * (1.0 - smoothstep(S_body.x, S_body.x + 0.22, uv.x)));
}
fn composite(uv: vec2f) -> vec4f {
  let c: vec3f = clamp(readable(srcTex(uv) + bloomTex(uv) * ${(small ? BLOOM.strengthSmall : BLOOM.strength).toFixed(3)}, uv), vec3f(0.0), vec3f(1.0));
  let s: vec3f = mix(c * 12.92, 1.055 * pow(c, vec3f(0.4166667)) - 0.055, step(vec3f(0.0031308), c));
  // 暗い空のなだらかな濃淡が縞にならないよう、8bit に丸める前に1段ぶんだけ散らす
  let n: f32 = fract(52.9829189 * fract(dot(floor(uv * srcPx()), vec2f(0.06711056, 0.00583715)))) - 0.5;
  return vec4f(s + n / 255.0, 1.0);
}
`;
export type PostName = 'bright' | 'down' | 'up' | 'composite';
