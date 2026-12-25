struct U {
  cam: vec4f,      // x, 高さ, 距離, tan(見下ろし)
  view: vec4f,     // 縦横比, 焦点, 時刻, dt
  hero: vec4f,     // 灯の x,y,z, 進んだ距離
  crowd: vec4f,    // 数, 半径, 速さ, 1フレームに進む距離
  tint: vec4f,     // 技の色, 揺れ
  tint2: vec4f,    // 縁の色, 味方の割合
  misc: vec4f,     // 打撃の数, 種, 硬さ, 白
  top: vec4f, low: vec4f, fog: vec4f, moon: vec4f, sky: vec4f, // 場所の色と形（data.ts の PLACES）
  ex: vec4f,       // 逃げる強さ, 重力, 止まる, 主人公の大きさ
  cut: vec4f,      // 反転, 放射ぼけ, 画面のずれ, ずれの向き
  tone: vec4f,     // 色ずれ, 色を抜く, 暗くする, 画面の持ち上げ
  boss: vec4f, boss2: vec4f, // x, z, 大きさ, いるか / 光る, ほどける, 主人公の高さ, 時刻
  warp: array<vec4f, 4>,     // 画面の x, y, 半径, 強さ（負なら吸い込む）
  light: array<vec4f, 16>,   // 位置+半径 / 色
  spout: array<vec4f, 64>,   // 粒の出どころ。位置+累計 / 速さ+散り / 色+種類 / 広さ, 外向き, 上向き, 寿命
  strike: array<vec4f, 64>,  // x,z,半径,向き / 半角（負なら帯の幅）,持ち上げ,押す力,威力
  gem: vec4f,      // 魂の色, 飛び方*10+形
  body: vec4f,     // 体の x,y,z, 触れたことになる半径
  aura: vec4f, aura2: vec4f, // 体から立つ気の色, 強さ / 高さ, 荒さ, 暗さ, 宙返りの角度
  cine: vec4f,     // 画面の傾き, 前のフレームの人数, 剣の届く長さ, 群れの顔ぶれ（整数部が組、小数部が次の組の混ざる割合）
  chief: vec4f,    // 群れの長: 呼ぶ番号（1フレームだけ。2進で、番号 0〜7 の敵が長に替わる）, はじめの種類（番号ごとに1つずつずれる）, 絵の組, 体力
  lord: vec4f,     // 使わない, 使わない, 使わない, 長の大きさ
  awe: vec4f,      // 群れの畏れ: ひざまずく割合, 行く手をあける強さ, 凍りつく, 集まる速さ
  dusk: vec4f,     // この夜: 月の高さ（0〜1。強化した量で決まる。揺り返しで少しはみ出す）, 月の満ち欠け（光の来る角度）, 雲の多さ, 種
  shade: vec4f,    // 主人公の影: いくつ目の変化まで来ているか（grain.ts の SHADE） / 矢印の画面での場所 x, y（中央が 0、高さが 1）, 気づきの段（0 は差していない。husks.ts の POINTED）
  mind: vec4f, mind2: vec4f, // 心の声: 背景の暗さ, 現れ（0〜1）, 消え（0〜1）, 種類（mind.ts） / 色, 群れの影に透ける強さ
  flow: vec4f, flow2: vec4f, // 流体（fluid.ts の CURRENTS）: 渦, 浮く力, 速さの弱まり, 風 / 消える速さ, 見え方, 濃さ, 光
  flow3: vec4f,    // 煙の色, 体の気の濃さ
  flow4: vec4f,    // 魂見の段: 一体から出る魂の倍率, 粒の大きさ / 流体を映すか（0〜1） / 転生で、体から粒があふれる量（0〜1）
  moons: vec4f,    // 残って稼いだぶんの月: まわりに並ぶ数（小数は、いま満ちていく月）/ 払い（wards.ts）の sink: 石畳へ沈む深さ（0〜1）/ 出ている技の光の数 / 体の気の噴き上がり（0〜1）
  ward: vec4f,     // 払い（wards.ts）: flee 逃げ散る, gone 煙になって消える, gale 縁の嵐に吹き飛ばされる, part 離れて近寄らない（どれも 0〜1）
  sea: vec4f,      // 遠くまで埋める大群（march の tide）: 近くで1体ずつ戦う敵の数, 始まる奥行き, 終わる奥行き, 刃の届く距離の縮め方（小さいほど遠くまで届く）
  sea2: vec4f,     // 霧の濃さ（1 がふつう）, 倒れたときに粒を出す割合, いま出ている打撃の、いちばん遠い届き, 倒れた敵のうち煙になる割合
  flood: vec4f,    // 雪崩: 押し寄せる勢い（0〜1）, 弱い刃をくぐり抜ける割合
  lords: array<vec4f, 8>, // 長ごとの x, z, まわりがあける広さ（0 ならいない）
};
struct Foe { p: vec4f, v: vec4f, s: vec4f }; // 位置+大きさ（8 ごとに、絵の組が1つ上がる） / 速さ+回り / 状態, 経過, 種, 体力
struct Bit { p: vec4f, v: vec4f, c: vec4f }; // 位置+残り / 速さ+寿命 / 色+種類
struct Fx { a: vec4f, b: vec4f, c: vec4f, d: vec4f };
struct Count { kills: atomic<u32>, head: atomic<u32>, got: atomic<u32>, rear: atomic<u32>, born: atomic<u32>, near: atomic<u32>, felled: atomic<u32>, blows: atomic<u32>, /** 長ごとの x, y, z（100倍）と体力 */ lords: array<atomic<i32>, 32> };
@group(0) @binding(0) var<uniform> u: U;

fn hash(n: f32) -> f32 { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
/** 敵の種類。個体差の値から決まり、生まれ直すと変わる: 0 歩く者 1 四つ足 2 大男 3 灯持ち 4 長物 5 鳥 */
fn kindOf(seed: f32) -> f32 { let who = hash(seed * 1.7 + 0.3); return step(0.30, who) + step(0.45, who) + step(0.52, who) + step(0.70, who) + step(0.88, who); }
/** 群れの長か。大きさで見分ける */
fn leads(w: f32) -> bool { return sizeOf(w) > 1.7; }
/** 味方の影。倒れないので、生まれ直しても変わらない番号で決める（個体差で決めると、増え続ける） */
fn allied(i: f32) -> bool { return i > 7.5 && hash(hash(i * 0.731) * 77.0) < u.tint2.w; }
fn sizeOf(w: f32) -> f32 { return w - 8.0 * floor(w / 8.0); }
fn hash2(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(41.3, 289.1))) * 43758.5453); }
fn project(w: vec3f) -> vec4f {
  let d = w - vec3f(u.cam.x, u.cam.y, -u.cam.z);
  let c = 1.0 / sqrt(1.0 + u.cam.w * u.cam.w); let s = u.cam.w * c;
  let depth = d.z * c - d.y * s; let up = d.y * c + d.z * s;
  return vec4f(d.x * u.view.y / u.view.x, up * u.view.y + u.tone.w * depth, depth * depth / 700.0, depth);
}
const G = 256; const CELL = 0.8;
fn cell(p: vec2f) -> vec2i { return vec2i(floor(p / CELL)) + vec2i(90, 60); }

//#compute
/** 生きている粒の番号と、間接描画の引数（粒 / 画面に見える敵 / 倒れて煙になる敵） */
struct Shown { corners: u32, n: atomic<u32>, a: u32, b: u32, corners2: u32, seen: atomic<u32>, a2: u32, b2: u32, corners3: u32, fallen: atomic<u32>, a3: u32, b3: u32 };
@group(0) @binding(5) var<storage, read_write> live: array<u32>;
@group(0) @binding(6) var<storage, read_write> shown: Shown;
/** 前半は画面に見える敵、後半は倒れて煙になる敵の番号 */
@group(0) @binding(9) var<storage, read_write> order: array<u32>;
@group(0) @binding(7) var flowTex: texture_2d<f32>;
@group(0) @binding(8) var flowSmp: sampler;
/** 流体の速さを、その場所の世界の速さに直す */
fn stream(w: vec3f) -> vec2f { let a = project(w); if (a.w < 0.8) { return vec2f(0.0); } let v = textureSampleLevel(flowTex, flowSmp, vec2f(a.x / a.w * 0.5 + 0.5, 0.5 - a.y / a.w * 0.5), 0.0).xy; return clamp(vec2f(v.x, -v.y) * 2.0 * a.w / u.view.y, vec2f(-30.0), vec2f(30.0)); }
fn noise(p: vec2f) -> f32 { let i = floor(p); let f0 = fract(p); let f = f0 * f0 * (3.0 - 2.0 * f0);
  return mix(mix(hash2(i), hash2(i + vec2f(1, 0)), f.x), mix(hash2(i + vec2f(0, 1)), hash2(i + vec2f(1, 1)), f.x), f.y); }
@group(0) @binding(1) var<storage, read_write> foes: array<Foe>;
@group(0) @binding(2) var<storage, read_write> bits: array<Bit>;
@group(0) @binding(3) var<storage, read_write> grid: array<atomic<u32>>;
@group(0) @binding(4) var<storage, read_write> count: Count;
fn at(c: vec2i) -> f32 { if (c.x < 0 || c.y < 0 || c.x >= G || c.y >= G) { return 0.0; } return f32(atomicLoad(&grid[u32(c.y * G + c.x)])); }
@compute @workgroup_size(64) fn fill(@builtin(global_invocation_id) id: vec3u) {
  if (f32(id.x) >= u.sea.x) { return; }
  let f = foes[id.x]; if (f.s.x > 0.5) { return; }
  let c = cell(f.p.xz); if (c.x < 0 || c.y < 0 || c.x >= G || c.y >= G) { return; }
  atomicAdd(&grid[u32(c.y * G + c.x)], 1u);
}
/** 火花。太いもののまわりに、細かい粒を散らす */
fn burst(p: vec3f, v: vec3f, n0: u32, seed: f32) {
  let n = n0 + u32(f32(n0) * 5.0 * u.light[15].w); let h = atomicAdd(&count.head, n); let cap = arrayLength(&bits);
  for (var i = 0u; i < n; i++) {
    let k = seed * 91.0 + f32(i) * 7.3 + u.view.z; let r = vec3f(hash(k) - 0.5, hash(k + 1.0), hash(k + 2.0) - 0.5); let q = hash(k + 4.0);
    let c = select(mix(vec3f(2.4, 0.26, 0.03), vec3f(3.4, 1.15, 0.22), q), u.tint.rgb * 1.5, q > 0.62); let fine = i >= n0; let life = select(0.8, 0.35 + 0.8 * hash(k + 5.0), fine);
    bits[(h + i) % cap] = Bit(vec4f(p + r * vec3f(0.5, 1.0, 0.3), life), vec4f(v * 0.5 + r * vec3f(7.0, 7.5, 5.0) * select(1.0, 0.4 + 1.1 * q, fine), life), vec4f(c, select(1.0, 5.0, fine)));
  }
}
/** 魂。倒した敵から飛び出し、場所ごとの形と飛び方で、体へ帰る。big は大きな敵のぶん */
fn drop(p: vec3f, v: vec3f, n0: u32, seed: f32, big: f32) {
  let n = u32(f32(n0) * u.flow4.x + hash(seed * 17.0 + u.view.z)); // 魂見が1段上がるごとに、少しずつ増える
  let h = atomicAdd(&count.head, n); atomicAdd(&count.born, n); let cap = arrayLength(&bits); let k0 = sqrt(u.ex.w);
  for (var i = 0u; i < n; i++) { let k = seed * 57.0 + f32(i) * 5.9 + u.view.z * 3.0; let r = vec3f(hash(k) - 0.5, hash(k + 1.0), hash(k + 2.0) - 0.5);
    let c = mix(u.gem.rgb * (0.7 + 0.6 * hash(k + 4.0)), vec3f(3.2, 2.3, 1.0), big * 0.45);
    bits[(h + i) % cap] = Bit(vec4f(p + r * vec3f(0.6, 1.0, 0.4), 7.0), vec4f(v * 0.22 + r * vec3f(6.0, 6.5, 4.0) * k0 * (1.0 + big * 0.5), 7.0), vec4f(c, 10.0 + u.gem.w + big * 0.5)); }
}
/** 払いの間か。倒れた敵や消えた敵は、解けるまで戻ってこない */
fn barred() -> f32 { return max(max(u.ward.x, u.ward.y), max(u.ward.z, u.moons.y)); }
/** 縁の嵐に巻かれて飛ばされる敵。画面の端で浮き、外へ弾かれる */
fn swept(i: f32) -> Foe {
  let k = i * 0.53 + u.view.z * 3.1; let side = select(1.0, -1.0, hash(k) > 0.62); let z = (0.4 + 7.0 * hash(k + 2.0)) * u.ex.w; let e = edge(z, side) - u.cam.x; var f = born(i, 0.8); let h = sqrt(u.ex.w);
  f.p = vec4f(u.cam.x + e * (0.74 + 0.14 * hash(k + 3.0)), (0.2 + 2.2 * hash(k + 4.0)) * u.ex.w, z, f.p.w); f.v = vec4f(e * (0.35 + 0.35 * hash(k + 5.0)), (3.0 + 6.0 * hash(k + 6.0)) * h, 2.0 * h * (hash(k + 7.0) - 0.3), (hash(k + 8.0) - 0.4) * 11.0); f.s.x = 1.0; f.s.y = 0.0; f.s.w = 0.0; return f;
}
@compute @workgroup_size(64) fn march(@builtin(global_invocation_id) id: vec3u) {
  let fi = f32(id.x); if (fi >= u.crowd.x) { return; } if (fi >= u.sea.x) { tide(id.x); return; }
  var f = foes[id.x]; let dt = u.view.w; let seed = f.s.z; let ally = allied(fi); let still = max(1.0 - u.ex.z, u.ward.x); let shut = barred(); let deep = u.light[7].w; // 奥行きは、この割合に縮めて測る。刃が育つほど、奥の列まで届く
  if (fi >= u.cine.y) { f = born(fi, 0.75); if (shut > 0.05) { f.s.x = 3.0; } } // いま加わった敵は、遠くから来る
  if (id.x < 8u && ((u32(u.chief.x) >> id.x) & 1u) == 1u) { f = leader(fi); }
  if (f.s.x > 2.5) { // 払われて、いなくなっている
    if (shut < 0.05 && hash(seed * 7.7 + floor(u.view.z * 9.0)) < 0.2) { f = born(fi, 0.8); } else if (!ally && u.ward.z > 0.6 && hash(seed * 9.1 + floor(u.view.z * 6.0 + seed)) < min(0.08, 15.0 / u.crowd.x)) { f = swept(fi); }
    foes[id.x] = f; return;
  }
  let lead = leads(f.p.w); if (lead && f.s.x < 0.5 && id.x < 8u) { let k = id.x * 4u; atomicStore(&count.lords[k], i32(f.p.x * 100.0)); atomicStore(&count.lords[k + 1u], i32(f.p.y * 100.0)); atomicStore(&count.lords[k + 2u], i32(f.p.z * 100.0)); atomicStore(&count.lords[k + 3u], i32(max(0.0, f.s.w))); }
  let chase = select(0.0, 0.85, !allied(fi) && f.s.x < 0.5); // 立っている敵は、主人公の歩みに付いて来る
  f.p.x -= u.crowd.w * 0.86 * (1.0 - chase); f.p.z -= u.crowd.w * 0.5 * (1.0 - chase);
  let kneel = select(0.0, f.v.w, !lead && !ally && f.s.x < 0.5); // ひざまずいている深さ（長だけは、同じ所に打たれた間を持つ）
  f.s.y += dt * select(1.0, still * (1.0 - max(kneel, u.awe.z * select(1.0, 0.0, lead || ally))), f.s.x < 0.5);
  if (f.s.x < 0.5) {
    let r = max(length(f.p.xz), 0.01); let to = -f.p.xz / r; let c = cell(f.p.xz);
    let push = vec2f(at(c - vec2i(1, 0)) - at(c + vec2i(1, 0)), at(c - vec2i(0, 1)) - at(c + vec2i(0, 1)));
    let here = at(c); var run = u.crowd.z * (0.75 + 0.5 * seed); let kind = kindOf(seed); let t = f.s.y; let few = u.crowd.x < 30.0; var air = 0.0;
    // みな、主人公をめがけて来る。大勢のうちは、半分あまりが駆けて飛び込み、残りが間合いを取って囲む。後ろへ回った敵も、向き直って来る
    let rs = length(vec2f(f.p.x, f.p.z * deep)); let past = !lead && !ally && f.p.x < -0.6 * u.ex.w; let rush = !lead && !ally && (past || rusher(seed));
    // 種類ごとの足どり。四つ足は駆けて跳び、大男は重く、灯持ちは離れて囲み、長物は溜めてから踏み込み、鳥は跳ねて滑空する
    if (kind > 0.5 && kind < 1.5) { let q = fract(t * 0.55 + seed); run *= 1.75; if (r > 2.4 * u.ex.w && r < 11.0 * u.ex.w && q > 0.45) { let a = (q - 0.45) / 0.55; air = a * (1.0 - a) * 4.2 * u.ex.w; run *= 1.35; } }
    else if (kind < 0.5) { run *= 1.0 + 0.25 * sin(t * 2.0 + seed * 20.0); }
    else if (kind < 2.5) { run *= 0.6; }
    else if (kind < 3.5) { if (!few && r < (5.0 + 3.0 * seed) * u.ex.w && t < 9.0) { run *= 0.06; } }
    else if (kind < 4.5) { run *= select(0.3, 2.6, fract(t * 0.33 + seed) > 0.68); }
    else { let q = fract(t * 0.16 + seed); let glide = smoothstep(0.55, 0.68, q) * smoothstep(1.0, 0.86, q); air = abs(sin(t * 4.2 + seed * 9.0)) * 0.22 + glide * 1.7 * u.ex.w * step(3.0 * u.ex.w, r); run *= 0.8 + glide; }
    if (f.p.w > 23.0 && (kind < 0.5 || kind > 2.5)) { air += 0.25 + 0.18 * sin(t * 1.7 + seed * 30.0); } // 果ての者たちは、地面に足が着かない
    if (few && !ally) { run *= 1.0 + 0.8 * smoothstep(2.6, 5.0, r / u.ex.w); } // 数人のうちも、遠くからは駆けて来る
    if (rush) { run = max(run, u.crowd.z * 0.85) * (1.35 + 3.4 * u.flood.x); if (u.flood.x > 0.05 && !past) { air = max(air, u.flood.x * u.ex.w * (min(2.2, max(0.0, here - 2.0) * 0.22) * hash(seed * 27.0) + 0.5 * abs(sin(t * 9.0 + seed * 30.0)))); } } // 雪崩のときは、折り重なり、前の者を踏み越えてくる
    if (lead) { run = max(run, u.crowd.z * 0.8); air *= 0.6; }
    let afraid = select(1.0, 0.0, lead) * u.ex.x * smoothstep(u.crowd.y * 0.55, 2.0, r); // 近いほど、背を向けて逃げる
    if (!ally && r < 3.0 * u.ex.w && f.p.x < -0.15 * u.ex.w) { atomicAdd(&count.rear, 1u); }
    if (!ally && f.p.x > -0.6 * u.ex.w && rs < u.cine.z) { atomicAdd(&count.near, 1u); }
    // 間合い。体には触れず、構えて止まり、自分の番が来たら踏み込んで打ち、跳びのく
    let beat = fract(t * (0.2 + 0.14 * hash(seed * 3.7)) + hash(seed * 8.3)); let front0 = min(1.75 + 1.5 * hash(seed * 17.3), max(1.5, u.cine.z * (0.72 + 0.26 * hash(seed * 19.1)) / u.ex.w)); let lunge = smoothstep(0.80, 0.86, beat) * (1.0 - smoothstep(0.88, 0.97, beat)) * select(1.0, 0.0, lead || ally); let hold = (front0 - lunge * (front0 - 1.4)) * u.ex.w;
    if (!ally && !lead && r < 2.0 * u.ex.w && beat > 0.86 && beat - dt * 0.34 <= 0.86) { atomicAdd(&count.blows, 1u); }
    if (!ally && !lead && u.flood.x > 0.2 && r < 3.4 * u.ex.w && hash(seed * 53.0 + u.view.z * 7.0) < dt * 1.2) { atomicAdd(&count.blows, 1u); } // 雪崩の先頭は、着いたそばから打ち込む
    var want = to * run * select(smoothstep(1.25, 2.0, r), clamp((rs - hold) / (0.35 * u.ex.w), -0.9, 1.0) * (1.0 + 1.6 * lunge), !lead) * (1.0 - 1.75 * afraid) + push * 0.55 + vec2f(-to.y, to.x) * sin(seed * 40.0 + u.view.z * 0.7) * 0.35;
    want += (vec2f(hash(seed * 7.0), hash(seed * 13.0)) - 0.5) * max(0.0, here - 1.0) * 1.4;
    if (rush) { // 主人公の体へ、まっすぐ駆け込む。着く所は、ひとりずつ少しずらす（前に厚く、後ろに薄く）
      let turn = (hash(seed * 11.3) - 0.3) * 2.0; let stand = (1.35 + 1.5 * hash(seed * 17.9)) * u.ex.w; let goal = vec2f(cos(turn), max(sin(turn), -0.35)) * stand - f.p.xz; let gl = max(length(goal), 0.01);
      want = goal / gl * min(run, gl * 5.0) * (1.0 - 1.75 * afraid) + push * 0.5 + to * lunge * run * 0.5; }
    if (ally) { let lane = (1.3 + 3.5 * hash(seed * 9.0)) * u.ex.w; want = vec2f(max(run, u.crowd.z * 0.8) * (1.1 + 0.5 * hash(seed * 3.0)), (lane - f.p.z) * 0.6) + push * 0.2; } // 味方の影は、後ろに溜まらず、奥の側を前へ駆け抜けて群れに突っ込む
    if (!ally) { for (var j = 0u; j < 8u; j++) { let o = f.p.xz - u.lords[j].xy; let room = u.lords[j].z * select(1.0, 1.25, lead); if (room <= 0.0 || (lead && j == id.x)) { continue; } let g = length(o); if (g < room) { want += o / max(g, 0.1) * (room - g) * select(5.0, 2.2, lead); } } } // 長のまわりは、道をあける。長どうしも、重ならない
    if (lead) { want -= push * 0.55; }
    var low = 0.0; let pr = u.shade.w; var pg = 9.0; var pe = vec2f(0.0);
    if (pr > 0.5 && !lead && !ally) { let q = project(f.p.xyz + vec3f(0.0, 1.0, 0.0)); if (q.w > 0.6) { pe = vec2f(q.x / q.w * u.view.x, q.y / q.w) * 0.5 - u.shade.yz; pg = length(pe * vec2f(1.0, 0.8)); } }
    let seen = pg < 0.17; let pk = smoothstep(0.17, 0.07, pg); // 矢印の差す所に見えている敵。画面の高さを 1 とした近さ
    if (seen) {
      if (pr < 1.5) { want *= 1.0 - pk; air = max(air, pk * abs(sin(t * 5.0 + seed * 20.0)) * 0.4); } // 足を止めて、背伸びをする
      else if (pr < 2.5) { want = want * (1.0 - pk) + vec2f(select(-1.0, 1.0, pe.x > 0.0), 0.5) * (0.17 - pg) * 60.0 * u.ex.w; } // 左右へ散る
      else if (pr > 3.5) { want = want * (1.0 - pk) - vec2f(pe.x, 0.0) * 9.0 * u.ex.w; air = max(air, pk * abs(sin(t * 4.0 + seed * 20.0)) * (0.8 + 1.4 * seed) * u.ex.w); } // 跳びついて、つかまえようとする
    }
    if (!lead && !ally) {
      // 行く手をあける。手前に残ると道が隠れるので、みな奥へ退く
      if (u.awe.y > 0.0 && f.p.x > -1.5 * u.ex.w) { let w = (1.5 + 0.5 * seed) * u.ex.w; if (f.p.z < w) { want = vec2f(want.x * (1.0 - 0.9 * u.awe.y), want.y * (1.0 - u.awe.y) + (w - f.p.z + 0.6) * 3.2 * u.awe.y); } }
      let wide = 2.6 * u.ex.w; low = select(0.0, 1.0, hash(seed * 5.3 + 0.7) < u.awe.x && r > wide && r < max(u.crowd.y * (0.16 + 0.5 * hash(seed * 9.1)), wide * 1.6));
      if (u.awe.y > 0.6 && f.p.z < 1.3 * u.ex.w) { low = 0.0; }
      want = want * (1.0 + u.awe.w * smoothstep(wide, wide * 3.0, r)) * (1.0 - kneel) * (1.0 - u.awe.z);
    }
    if (seen && pr > 2.5 && pr < 3.5) { low = 1.0; want *= 1.0 - kneel; }
    want *= still;
    // 払い。長だけは消えずに、正面の外へ退く
    let hw = edge(f.p.z, 1.0) - u.cam.x; let h5 = hash(seed * 51.0);
    if (!lead) {
      if (select(u.ward.y, shut, ally) > 0.04 + 0.9 * h5) { // 味方の影は、どの払いでも煙になる
        f.s.x = 2.0; f.s.y = 0.45 + seed * 0.3; f.s.w = 0.0; f.v = vec4f((h5 - 0.5) * 1.5, 0.4, 0.4, 0.0); burst(f.p.xyz + vec3f(0.0, 0.8, 0.0), vec3f(0.0, 2.0, 0.0), 2u, seed); foes[id.x] = f; return; }
      if (u.ward.z > 0.03 + 0.62 * clamp(r / u.crowd.y, 0.0, 1.0)) { f.s.x = 1.0; f.s.y = 0.0; f.s.w = 0.0; f.v = vec4f(-to.x * hw * (0.7 + 0.6 * h5), (4.0 + 6.0 * seed) * sqrt(u.ex.w), -to.y * hw * 0.4, (h5 - 0.4) * 12.0); foes[id.x] = f; return; }
      let deepIn = clamp(u.moons.y * 1.5 - 0.5 * h5, 0.0, 1.0); if (deepIn > 0.0) { want *= 1.0 - min(1.0, deepIn * 6.0); air = -deepIn * 2.5 * sizeOf(f.p.w); if (deepIn >= 1.0 && f.p.y < -2.2 * sizeOf(f.p.w)) { f.s.x = 3.0; foes[id.x] = f; return; } }
    }
    let part = max(u.ward.w, select(0.0, max(u.ward.y, max(u.ward.z, u.moons.y)), lead)); let room = (4.4 + 2.0 * h5) * u.ex.w;
    if (!ally && part > 0.02) { want = mix(want, -to * clamp((room - r) * 3.0, 0.0, max(run * 1.6, hw * 0.4)), part); }
    let flee = select(u.ward.x, max(u.ward.x, barred()), lead); let gun = smoothstep(0.35 * h5, 0.35 * h5 + 0.6, flee); // 近い敵も遠い敵も、少しずつずれて駆け出す
    if (!ally && gun > 0.01) { let side = select(-1.0, 1.0, lead || f.p.x > 0.25 * u.ex.w * (h5 - 0.6)); let goal = u.cam.x + side * hw * (1.08 + 0.5 * h5); low *= 1.0 - gun; want = mix(want, vec2f(clamp((goal - f.p.x) * 4.0, -1.0, 1.0) * hw * (0.95 + 0.6 * h5), (0.4 + seed) * u.ex.w) + push * 0.4, gun); air = max(air, abs(sin(t * 7.0 + seed * 20.0)) * 0.35 * u.ex.w * gun); }
    f.v = vec4f(mix(f.v.x, want.x, min(1.0, dt * 6.0)), 0.0, mix(f.v.z, want.y, min(1.0, dt * 6.0)), select(mix(f.v.w, low, min(1.0, dt * (2.0 + 4.0 * seed))), max(0.0, f.v.w - dt), lead));
    f.p.x += f.v.x * dt; f.p.z += f.v.z * dt; f.p.y = mix(f.p.y, select(air * still, air, air < 0.0), min(1.0, dt * select(14.0, 5.0, air < 0.0)));
    let front = -0.6 + u.cam.z * 0.16 * (hash(seed * 23.0) + 0.6 * noise(vec2f(f.p.x * 0.5, 3.0))) * select(0.0, 1.0, abs(f.p.x) > 1.0); // 手前の端は、ひとりずつずらす
    if (!ally && f.p.z < front && abs(f.p.x) < u.cam.z * 1.3) { f.p.z += dt * (1.2 + (front - f.p.z) * 1.6); }
    // すれ違いざまに斬られていた敵は、背後で一拍おいて倒れる。刃が育つほど、逃れる敵が減る
    if (past && f.s.w > 0.0 && u.light[9].w > 0.5 && kneel < 0.5 && f.p.x < -(0.9 + 2.4 * hash(seed * 33.0)) * u.ex.w && hash(seed * 71.0) < clamp(0.4 + (0.62 - deep) * 2.4, 0.4, 0.97)) {
      f.s.x = 1.0; f.s.y = 0.0; f.s.w = 0.0; f.v = vec4f(-run * 0.45, 2.4 + 3.0 * hash(seed * 31.0), f.v.z * 0.3, (hash(seed * 5.0) - 0.3) * 9.0); atomicAdd(&count.kills, 1u); burst(f.p.xyz + vec3f(0.0, 0.9, 0.0), f.v.xyz, 3u, seed); drop(f.p.xyz + vec3f(0.0, 0.9, 0.0), f.v.xyz, select(2u, 4u, u.crowd.x < 700.0), seed, 0.0); foes[id.x] = f; return; }
    let near = 1.3 * u.ex.w; if (!ally && r < near) { let d = min(near - r, dt * 14.0); f.p.x -= to.x * d; f.p.z -= to.y * d; }
    for (var i = 0u; i < u32(u.misc.x); i++) {
      if (ally || shut > 0.05) { break; } // 払いの間は、技にも引き寄せにも巻き込まない
      let a = u.strike[i * 2u]; let b = u.strike[i * 2u + 1u]; let d = f.p.xz - a.xy; let l = length(d); let dq = vec2f(d.x, d.y * select(deep, 1.0, d.y < 0.0)); let lq = length(dq); var away = d / max(l, 0.3);
      if (b.x < 0.0) { let e = vec2f(cos(a.w), sin(a.w)); let along = dot(d, e); let side = d.x * e.y - d.y * e.x; if (along < -0.5 || along > a.z || abs(side) > -b.x) { continue; } away = e * 0.55 + vec2f(e.y, -e.x) * sign(side) * 0.8; }
      else { if (lq > a.z + 0.3) { continue; } var ang = abs(atan2(dq.y, dq.x) - a.w); ang = min(ang, 6.28318 - ang); if (ang > b.x && l > 0.7) { continue; } }
      if (!lead && b.w > 0.0 && b.w < 90.0 && (hash(seed * 97.0 + floor(u.view.z * 24.0)) < u.flood.y || (u.flood.y > 0.0 && r > 3.6 * u.ex.w && hash(seed * 131.0) < 0.22 * u.flood.x))) { continue; } // 数で押し、刃をくぐり抜けてくる
      if (b.w <= 0.0) { f.p.x += away.x * b.z * dt; f.p.z += away.y * b.z * dt; continue; } // 倒さず、動かすだけ（引き寄せ・押し流し）
      let ward = u.light[11].w; if (!lead && ward > 0.0 && b.z > 0.0 && f.s.w > 0.5) { if (hash(seed * 61.0 + floor(u.view.z * 1.6)) < ward) { // 受け止める（火花を散らして押される）か、跳びのく。同じ相手に、つづけては効かない
        f.s.w = 0.4; let hop = step(0.55, hash(seed * 29.0)); f.v = vec4f(away.x * (7.0 + 6.0 * hop), 0.0, away.y * (7.0 + 6.0 * hop), f.v.w); f.p.x += away.x * 0.3; f.p.z += away.y * 0.3; f.p.y = hop * 0.7 * u.ex.w; if (hop < 0.5) { burst(f.p.xyz + vec3f(-away.x * 0.4, 1.1, -away.y * 0.4), vec3f(-away.x * 7.0, 5.0, -away.y * 7.0), 7u, seed); } break; } }
      if (lead) { if (f.v.w > 0.0) { continue; } f.s.w -= 1.0; f.v.w = 0.3; } // 長は、続けて何度打たれても、一度に1つしか減らない
      else { f.s.w = min(f.s.w, ceil(u.misc.z) * select(1.0, 2.0, sizeOf(f.p.w) > 1.2)) - b.w; } // 打つ側が強くなれば、もう立っている敵も、すぐに柔らかくなる
      if (f.s.w <= 0.0) {
        f.s.x = 1.0; f.s.y = 0.0; let q = 0.7 + 0.6 * hash(seed * 31.0 + u.view.z);
        f.v = vec4f(away.x * b.z * q, b.y * q, away.y * b.z * q, (hash(seed * 5.0) - 0.3) * 13.0); f.s.w = 0.0;
        if (b.w > 90.0 && !lead) { f.s.w = -1.0; f.v = vec4f(away.x * 0.5, 0.0, away.y * 0.5, 0.0); } // 真っ二つ。飛ばずに、その場でずれ落ちる（描くのは foeF）
        if (lead) { atomicAdd(&count.felled, 1u); f.v = vec4f(f.v.x * 0.35, max(4.0, f.v.y * 0.6), f.v.z * 0.35, f.v.w * 0.25); drop(f.p.xyz + vec3f(0.0, 1.8, 0.0), f.v.xyz, 60u, seed + 2.0, 1.0); burst(f.p.xyz + vec3f(0.0, 1.8, 0.0), f.v.xyz, 40u, seed + 4.0); }
        atomicAdd(&count.kills, 1u); let big = select(0.0, 1.0, sizeOf(f.p.w) > 1.2); burst(f.p.xyz + vec3f(0.0, 0.9, 0.0), f.v.xyz, 3u, seed); drop(f.p.xyz + vec3f(0.0, 0.9, 0.0), f.v.xyz, select(select(2u, select(4u, 9u, u.crowd.x < 30.0), u.crowd.x < 700.0), 9u, big > 0.5), seed, big); break;
      } else if (lead) { f.p.x += away.x * 0.12; f.p.z += away.y * 0.12; burst(f.p.xyz + vec3f(0.0, 1.6, 0.0), vec3f(away.x * 6.0, 4.0, away.y * 6.0), 8u, seed + f.s.w); drop(f.p.xyz + vec3f(0.0, 1.6, 0.0), vec3f(away.x * 4.0, 4.0, away.y * 4.0), 3u, seed + f.s.w, 1.0); break;
      } else { f.v.x += away.x * 11.0; f.v.z += away.y * 11.0; f.p.x += away.x * 0.4 * u.ex.w; f.p.z += away.y * 0.4 * u.ex.w; burst(f.p.xyz + vec3f(-away.x * 0.3, 1.1, -away.y * 0.3), vec3f(-away.x * 5.0, 5.0, -away.y * 5.0), select(2u, 6u, u.crowd.x < 200.0), seed + f.s.w); } // 耐えた。のけぞって、火花が散る
    }
  } else {
    f.v.y -= 15.0 * u.ex.y * dt; f.p = vec4f(f.p.xyz + f.v.xyz * dt, f.p.w);
    if (f.p.y < 0.0) { f.p.y = 0.0; f.v = vec4f(f.v.x * 0.4, abs(f.v.y) * 0.25, f.v.z * 0.4, f.v.w * 0.5); }
    let hold = 0.45 / max(u.ex.y, 0.35);
    if (f.s.x < 1.5 && f.s.y > hold + seed * 0.3) { f.s.x = 2.0; f.s.y = 0.45 + seed * 0.3; burst(f.p.xyz + vec3f(0.0, 0.7, 0.0), f.v.xyz * 0.4, 3u, seed + 3.0); }
    if (f.s.x > 1.5 && f.s.y > select(1.25, 1.0, u.crowd.x < 30.0) + seed * 0.3) { if (shut > 0.05) { f.s.x = 3.0; } else { f = born(fi, 0.8); } }
  }
  if (lead && f.s.x < 0.5) { f.p.x = max(f.p.x, 1.9 * u.ex.w + 0.5 * sizeOf(f.p.w)); f.p.z = max(f.p.z, 0.2); foes[id.x] = f; return; }
  if (ally) { if (f.p.x > edge(f.p.z, 1.0) || f.p.x < edge(f.p.z, -1.0) - 12.0 * u.ex.w) { let z = (1.0 + 4.0 * hash(fi * 1.7 + u.misc.y)) * u.ex.w; f.p = vec4f(edge(z, -1.0) - 8.0 * u.ex.w * hash(fi * 2.3 + u.misc.y), 0.0, z, f.p.w); f.v = vec4f(0.0); } foes[id.x] = f; return; }
  if (shut > 0.05) { foes[id.x] = f; return; } // 払いの間は、外へ出たまま待つ
  if (f.p.x < edge(f.p.z, -1.0)) { f = born(fi, 0.75); } // 画面の左へ出た敵は、また正面から来る
  if (f.p.x < -30.0 - u.crowd.y * 0.35 || f.p.z < -9.0 - u.cam.z || length(f.p.xz) > u.crowd.y * 1.25 + 12.0) { f = born(fi, 0.75); }
  foes[id.x] = f;
}
/** 描く敵だけを選り分ける。いなくなった敵と、画面の外の敵は、頂点の計算にも送らない */
@compute @workgroup_size(64) fn sift(@builtin(global_invocation_id) id: vec3u) {
  if (f32(id.x) >= u.crowd.x) { return; } let p = foes[id.x].p; let state = foes[id.x].s.x; if (state > 2.5) { return; }
  if (state >= 0.5 && (f32(id.x) < u.sea.x || roll(id.x, 5u) < u.sea2.w)) { order[arrayLength(&order) / 2u + atomicAdd(&shown.fallen, 1u)] = id.x; }
  if (p.z < 1.0 - u.cam.z) { return; } let a = project(p.xyz); let r = sizeOf(p.w) * 4.5 * u.view.y; // 回っても、真っ二つに広がっても、はみ出さない大きさ
  if (a.w > 1.0 && (abs(a.x) > a.w + r / u.view.x || abs(a.y) > a.w + r)) { return; }
  order[atomicAdd(&shown.seen, 1u)] = id.x;
}
/** 番号ごとに、いつも同じ値（0〜1）。番号が大きくても、並びが見えない */
fn roll(i: u32, k: u32) -> f32 { var h = i * 747796405u + k * 2891336453u + 1u; h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u; h = (h >> 22u) ^ h; return f32(h >> 8u) / 16777216.0; }
/** 大群の1体を置く。画面に見える地面へ、同じ込み具合で散らす。entry なら、画面の右のすぐ外から */
fn spread(i: u32, entry: bool) -> Foe {
  let k = u32(u.view.z * 60.0) * 8u; let a = u.sea.y + u.cam.z; let b = u.sea.z + u.cam.z; let h = roll(i, k); let z = select(sqrt(mix(a * a, b * b, h)) - u.cam.z, mix(u.sea.y, u.sea.z, h), entry);
  let own = roll(i, k + 1u); let big = kindOf(own) == 2.0; let face = floor(u.cine.w) + step(roll(i, k + 2u), fract(u.cine.w)); let size = (0.92 + 0.2 * roll(i, 3u)) * select(1.0, 1.32, big) + 8.0 * face;
  let x = select(mix(edge(z, -1.0), edge(z, 1.0), roll(i, k + 4u)), edge(z, 1.0) + 6.0 * roll(i, k + 4u), entry);
  return Foe(vec4f(x, select(-2.6 * sizeOf(size) - 3.0 * roll(i, k + 5u), 0.0, entry), z, size), vec4f(-u.crowd.z, 0.0, 0.0, 0.0), vec4f(0.0, 0.0, own, floor(u.misc.z + roll(i, k + 6u))));
}
/** 遠くまで埋める大群の1体。押し合いや間合いは計算せず、主人公をめがけて押し寄せる。刃が届くと、近い者から順に吹き飛ぶ */
fn tide(i: u32) {
  let dt = u.view.w; let shut = barred(); var f = foes[i];
  if (f32(i) >= u.cine.y) { f = spread(i, false); if (shut > 0.05) { f.s.x = 3.0; } }
  if (f.s.x > 2.5) { if (shut < 0.05 && roll(i, u32(u.view.z * 60.0) + 77u) < dt * 2.6) { f = spread(i, false); foes[i] = f; } else if (f32(i) >= u.cine.y) { foes[i] = f; } return; } // 倒れた所は、地面から湧いて埋まる
  let slide = select(1.0, 0.12, f.s.x < 0.5); f.p.x -= u.crowd.w * 0.86 * slide; f.p.z -= u.crowd.w * 0.5 * slide; let seed = f.s.z; let kind = kindOf(seed); let size = sizeOf(f.p.w); f.s.y += dt * select(1.0, 1.0 - max(max(u.ex.z, u.awe.z), f.v.w), f.s.x < 0.5);
  if (f.s.x < 0.5) {
    if (shut > 0.05 + 0.6 * roll(i, 9u)) { f.p.y -= dt * 5.0; if (f.p.y < -2.6 * size) { f.s.x = 3.0; } foes[i] = f; return; } // 払いの間は、地面へ沈む
    if (f.s.w < 0.0) { f.s.w += dt; if (f.s.w >= 0.0) { f.s.x = 1.0; f.s.y = 0.0; f.s.w = 0.0; if (roll(i, u32(u.view.z * 60.0) + 31u) < u.sea2.y) { burst(f.p.xyz + vec3f(0.0, 0.9, 0.0), f.v.xyz, 3u, seed); drop(f.p.xyz + vec3f(0.0, 0.9, 0.0), f.v.xyz, 2u, seed, 0.0); } } foes[i] = f; return; } // 刃の波が来るのを待っている
    let low = select(0.0, 1.0, roll(i, 11u) < u.awe.x); f.v.w = mix(f.v.w, low, min(1.0, dt * (2.0 + 4.0 * seed)));
    let run = u.crowd.z * (1.0 + 3.4 * u.flood.x) * (0.8 + 0.6 * seed) * select(select(1.0, 1.7, kind > 0.5 && kind < 1.5), 0.75, kind > 1.5 && kind < 2.5) * (1.0 - f.v.w) * (1.0 - max(u.awe.z, u.ex.z)); 
    // 通りの端からも奥からも、主人公の前へ集まってくる。着く所は、ひとりずつ奥行きをずらして、幾重もの列にする。着いた者は、手前の戦いに呑まれて、奥の新しい敵と入れ替わる
    let rank = roll(i, 13u); let goal = vec2f((roll(i, 14u) - 0.32) * (5.0 + 9.0 * rank) * u.ex.w, u.sea.y * (0.35 + 0.5 * rank)) - f.p.xz; let gl = max(length(goal), 0.01);
    let to = goal / gl * min(run, gl * 1.5); f.v.x = mix(f.v.x, to.x + sin(seed * 40.0 + u.view.z * 0.6) * 0.6, min(1.0, dt * 3.0)); f.v.z = mix(f.v.z, to.y, min(1.0, dt * 3.0));
    f.p.x += f.v.x * dt; f.p.z += f.v.z * dt; if (gl < 1.5 * u.ex.w && roll(i, u32(u.view.z * 60.0) + 55u) < dt * 0.5) { foes[i] = spread(i, false); return; }
    let hop = select(0.0, abs(sin(f.s.y * 5.0 + seed * 20.0)) * 0.55 * size, kind > 4.5 || (kind > 0.5 && kind < 1.5));
    f.p.y = select(min(hop, f.p.y + dt * 9.0), hop, f.p.y >= 0.0);
    if (f.p.x < edge(f.p.z, -1.0)) { foes[i] = spread(i, true); return; } if (f.p.z > u.sea.z * 1.05) { foes[i] = spread(i, false); return; }
    if (length(f.p.xz) * u.sea.w < u.sea2.z) {
      for (var j = 0u; j < u32(u.misc.x); j++) { let a = u.strike[j * 2u]; let b = u.strike[j * 2u + 1u]; if (b.w <= 0.0) { continue; } let d = (f.p.xz - a.xy) * u.sea.w; let l = length(d); var away = d / max(l, 0.01);
        if (b.x < 0.0) { let e = vec2f(cos(a.w), sin(a.w)); let along = dot(d, e); let side = d.x * e.y - d.y * e.x; if (along < 0.0 || along > a.z || abs(side) > -b.x) { continue; } away = e * 0.55 + vec2f(e.y, -e.x) * sign(side) * 0.8; }
        else { if (l > a.z) { continue; } var ang = abs(atan2(d.y, d.x) - a.w); ang = min(ang, 6.28318 - ang); if (ang > b.x) { continue; } }
        if (roll(i, u32(u.view.z * 60.0) + 91u) < max(u.flood.y * 0.8, select(select(0.0, 0.35, b.w < 7.0), 0.6, b.w < 2.0))) { break; } // ふだんの剣では、何割かが残って押し寄せてくる。必殺技は、ひとりも残さない
        f.s.w = min(f.s.w, ceil(u.misc.z)) - b.w; if (f.s.w > 0.0) { break; } let far = l / u.sea.w; let q = 0.6 + 0.8 * roll(i, u32(u.view.z * 60.0)); // 遠いほど高く飛ばし、奥でも見えるようにする
        f.v = vec4f(away.x * b.z * q, (b.y + 3.0) * q * (1.0 + far * 0.006), away.y * b.z * q, (seed - 0.4) * 11.0); f.s.w = -0.001 - far * 0.004; atomicAdd(&count.kills, 1u); break; }
    }
    foes[i] = f; return;
  }
  f.v.y -= 15.0 * u.ex.y * dt; f.p = vec4f(f.p.xyz + f.v.xyz * dt, f.p.w); if (f.p.y < 0.0) { f.p.y = 0.0; f.v = vec4f(f.v.x * 0.4, abs(f.v.y) * 0.25, f.v.z * 0.4, f.v.w * 0.5); }
  if (f.s.x < 1.5 && f.s.y > 0.45 / max(u.ex.y, 0.35) + seed * 0.3) { f.s.x = 2.0; f.s.y = 0.45 + seed * 0.3; } if (f.s.x > 1.5 && f.s.y > 1.25 + seed * 0.3) { f.s.x = 3.0; }
  foes[i] = f;
}
/** 奥行き z の所での、画面の端のすぐ外の x。side は 1 が右、-1 が左 */
fn edge(z: f32, side: f32) -> f32 { let c = 1.0 / sqrt(1.0 + u.cam.w * u.cam.w); return u.cam.x + side * 1.12 * (max(z + u.cam.z, 1.0) * c + u.cam.y * u.cam.w * c) * u.view.x / u.view.y; }
fn rusher(seed: f32) -> bool { return hash(seed * 41.7) < mix(0.62, 0.96, u.flood.x) * smoothstep(10.0, 40.0, u.crowd.x); }
fn laneOf(seed: f32) -> f32 { return (hash(seed * 11.3) * 1.1 - 0.06) * u.cine.z / u.light[7].w; }
/** 長を、正面の少し奥から、横に広がって出す */
fn leader(n: f32) -> Foe {
  var own = 0.0; for (var j = 0; j < 80; j++) { own = hash(u.misc.y + f32(j) * 1.37); if (kindOf(own) == (u.chief.y + n) % 6.0) { break; } }
  let r = (6.0 + u.ex.w * 6.0) * (1.0 + 0.16 * (n % 3.0)); let a = 0.42 + 0.22 * select(-1.0, 1.0, n % 2.0 > 0.5) * ceil(n / 2.0) * 0.6;
  return Foe(vec4f(cos(a) * r, 0.0, sin(a) * r, u.lord.w + 8.0 * u.chief.z), vec4f(0.0), vec4f(0.0, 0.0, own, u.chief.w));
}
fn born(i: f32, near: f32) -> Foe {
  let k = i * 0.37 + u.misc.y; let h = hash(k); let a = select(select(-0.2 + 1.0 * h / 0.7, 0.8 + 0.75 * (h - 0.7) / 0.3, h > 0.7), -0.05 + 0.55 * h, u.crowd.x < 30.0); // 多くは正面から。残りが奥の列を埋める
  let r = (3.5 + u.crowd.y * sqrt(mix(near * near, 1.0, hash(k + 9.0)))) * select(1.0, 0.82, u.crowd.x < 30.0);
  var own = hash(k + 5.0); if (u.crowd.x < 8.0 && kindOf(own) == 2.0) { own = hash(k + 6.0); } // 最初の数人に、硬い大男を混ぜない
  let big = kindOf(own) == 2.0; let face = floor(u.cine.w) + step(hash(k + 21.0), fract(u.cine.w)); let size = (0.92 + 0.2 * hash(i * 3.1)) * select(1.0, 1.32, big) + 8.0 * face;
  var p = vec2f(cos(a), sin(a)) * r; if (rusher(own)) { let z = laneOf(own) + (hash(k + 13.0) - 0.4) * 3.0 * u.ex.w; p = vec2f(edge(z, 1.0) + (0.5 + 0.35 * u.crowd.y * hash(k + 17.0)), z); } // 押し寄せる敵は、画面の右のすぐ外から
  return Foe(vec4f(p.x, 0.0, p.y, size), vec4f(0.0), vec4f(0.0, 0.0, own, floor(u.misc.z + hash(k + 33.0)) * select(1.0, 2.0, big)));
}
@compute @workgroup_size(64) fn init(@builtin(global_invocation_id) id: vec3u) { if (id.x < arrayLength(&foes)) { foes[id.x] = born(f32(id.x), 0.0); } }
/** 粒の種類: 0 魂（灯へ帰る） 1 火花 2 羽・花びら 3 昇る灯 4 吸い込まれる塵 */
@compute @workgroup_size(64) fn emit(@builtin(global_invocation_id) id: vec3u) {
  let n = f32(id.x); var j = 0u; loop { if (j >= 16u) { return; } if (n < u.spout[j * 4u].w) { break; } j++; }
  let a = u.spout[j * 4u]; let b = u.spout[j * 4u + 1u]; let c = u.spout[j * 4u + 2u]; let d = u.spout[j * 4u + 3u];
  let k = n * 3.71 + u.view.z * 53.0; let t = hash(k) * 6.28318; let q = sqrt(hash(k + 1.0)); let out = vec3f(cos(t), 0.0, sin(t));
  let r = vec3f(hash(k + 2.0) - 0.5, hash(k + 3.0) - 0.5, hash(k + 4.0) - 0.5) * 2.0; let life = d.w * (0.55 + 0.6 * hash(k + 5.0));
  let h = atomicAdd(&count.head, 1u) % arrayLength(&bits);
  bits[h] = Bit(vec4f(a.xyz + out * d.x * q + vec3f(0.0, max(0.0, r.y) * d.x * 0.15, 0.0), life), vec4f(b.xyz + r * b.w + out * d.y * (0.5 + 0.7 * hash(k + 6.0)) + vec3f(0.0, d.z * hash(k + 7.0), 0.0), life), vec4f(c.rgb * (0.6 + 0.8 * hash(k + 8.0)), select(c.w, 10.5 + u.gem.w, c.w < 0.5)));
  if (c.w < 0.5) { atomicAdd(&count.born, 1u); bits[h].p.w = 7.0; bits[h].v.w = 7.0; return; }
  let more = u32(6.0 * u.light[15].w); let b0 = bits[h]; for (var i = 0u; i < more; i++) { let e = k + 20.0 + f32(i) * 5.3; let g = vec3f(hash(e), hash(e + 1.0), hash(e + 2.0)) - 0.5; grain(b0.p.xyz + g * d.x * 0.25, b0.v.xyz * (0.45 + 0.75 * hash(e + 3.0)) + g * (1.0 + b.w), b0.c.rgb * (0.3 + 0.6 * hash(e + 4.0)), life * (0.5 + 0.8 * hash(e + 5.0))); }
}

/* ── 細かい粒 ── 技の光・倒れた敵・体の気の、いまの形から毎フレーム生まれ、流体に乗って散る（種類 5） */
@group(0) @binding(10) var<storage, read_write> forms: array<Fx>;
@group(0) @binding(11) var foeArt: texture_2d_array<f32>;
@group(0) @binding(12) var bodyArt: texture_2d<f32>;
fn grain(p: vec3f, v: vec3f, c: vec3f, life: f32) { bits[atomicAdd(&count.head, 1u) % arrayLength(&bits)] = Bit(vec4f(p, life), vec4f(v, life), vec4f(c, 5.0)); }
/** 1つの技の光から、1枚あたりに生む回数（1組は 64） */
const TRIES = 12u;
@compute @workgroup_size(64) fn shed(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_index) m: u32) {
  let n = u32(u.moons.z); if (g.x >= n) { return; } let f = forms[g.x]; let kind = f.c.y; let t = f.c.x; let col = f.d.rgb; let top = max(col.r, max(col.g, col.b));
  if (t > 0.72 || t < 0.0 || top < 0.09) { return; } // 黒い光は、粒を出さない
  let R = f.a.w; let rate = u.light[15].w * u.view.w * 60.0 * min(1.0, 15.0 / f32(n)) * min(1.0, R / (1.6 * u.ex.w)) * (1.0 - t * 0.9);
  for (var j = 0u; j < TRIES; j++) {
    let k = f32(g.x * 768u + m * TRIES + j) * 1.931 + fract(u.view.z * 7.13) * 211.0; if (hash(k) > rate) { continue; }
    let h1 = hash(k + 1.0); let h2 = hash(k + 2.0); let h3 = hash(k + 3.0); let h4 = hash(k + 4.0); let r3 = vec3f(h3, h4, hash(k + 5.0)) - 0.5; let s1 = h1 * 2.0 - 1.0; let s2 = h2 * 2.0 - 1.0; let turn = h1 * 6.28318; let ray = vec2f(cos(turn), sin(turn));
    var q = vec2f(0.0); var go = vec2f(0.0); var lift = 0.0; var white = 0.25; var line = false; // q は絵の中の場所、go は絵の中での向き
    if (kind < 0.5) { let head = mix(-2.35, 2.35, 1.0 - pow(1.0 - min(1.0, t * 2.8), 3.0)); let tail = mix(-2.4, 2.35, smoothstep(0.1, 1.0, t)); let a = mix(head, tail, h1 * h1); let w = 0.56 * sqrt(max(0.0, 1.0 - pow(a / 2.4, 2.0))); let r = 0.965 - w * h2 * h2 * 0.8; q = vec2f(cos(a), sin(a)) * r; go = vec2f(-sin(a), cos(a)) * (1.6 + 2.2 * h3) + vec2f(cos(a), sin(a)) * 0.7 * h4; white = 0.75 * (1.0 - h2); }
    else if (kind < 1.5) { let e = (1.0 - pow(1.0 - t, 3.0)) * 0.93; q = ray * e * (1.0 - 0.10 * h2 * h2); go = ray * (0.5 + 1.8 * h3) * (1.0 - t); lift = 0.25 * h4; white = 0.5; }
    else if (kind < 2.5) { let y = s1 * 0.96; let e = 1.05 - abs(y) * 0.22; q = vec2f(-0.55 + sqrt(max(0.0, e * e - y * y)) - h2 * h2 * 0.35 * (1.0 - y * y), y); go = vec2f(-0.4 - 0.7 * h3, y * 0.3); white = 0.7 * (1.0 - h2); }
    else if (kind < 3.5) { if (h4 > 0.4) { continue; } q = ray * sqrt(h2) * 0.8; lift = 0.5 + 1.6 * h3; }
    else if (kind < 4.5) { if (h4 > 0.5) { continue; } q = ray * select(0.6, 0.93, h2 > 0.4); go = vec2f(-ray.y, ray.x) * 0.3; lift = 0.2 + 0.7 * h3; }
    else if (kind < 5.5) { q = ray * sqrt(h2) * 0.9; lift = 0.6 + 1.7 * h3; }
    else if (kind < 6.5) { q = ray * (0.86 + 0.2 * h2); go = vec2f(-ray.y, ray.x) * 1.4 - ray * 0.8; white = 0.5; }
    else if (kind < 7.5) { q = ray * h2 * 0.8; go = ray * (1.0 + 2.0 * h3); white = 0.6; }
    else if (kind < 9.5) { if (h4 > 0.4) { continue; } q = vec2f(s1 * 0.6, s2 * 0.6); go = vec2f(0.0, -0.6); }
    else if (kind < 10.5) { q = vec2f(s1 * h2 * 0.42, h3 * 2.0 - 1.0); lift = 1.0 + 2.4 * h4; white = 0.6 * (1.0 - h2); }
    else if (kind < 11.5) { q = ray * sqrt(h2) * (0.3 + 0.5 * t); go = ray * (0.8 + 2.4 * h3) * (1.0 - t); lift = 0.4 * h4; white = 0.5; }
    else if (kind > 12.5 && kind < 13.5) { q = vec2f(s1 * 0.38 * (1.0 - h2 * 0.6), h2 * 1.5 - 0.9); lift = 0.6 + 1.4 * h3; }
    else if (kind > 13.5 && kind < 14.5) { q = ray * h2 * h2 * 0.6; go = ray * (2.0 + 5.0 * h3); white = 0.9; }
    else if (kind > 14.5 && kind < 15.5) { q = ray * (0.7 + 0.5 * h2); go = vec2f(-ray.y, ray.x) * 1.8 - ray * 1.2; white = 0.5; }
    else if (kind > 19.5 && kind < 24.5) { line = true; white = 0.6; }
    else { continue; } // 絵そのものを出す技は、形が分からないので出さない
    var w = f.a.xyz; var v = vec3f(0.0);
    if (line) { let d = f.b.xyz - w; let l = max(length(d), 0.01); w += d * h1 + r3 * R * 0.7; v = r3 * R * 2.0 + d / l * R * s2 * 1.5; }
    else if (kind < 9.5) { let ro = f.b.z; let y = f.b.x; let ct = cos(f.b.y); let st = sin(f.b.y); let a = vec2f(q.x * cos(ro) - q.y * sin(ro), q.x * sin(ro) + q.y * cos(ro)) * R; let b = vec2f(go.x * cos(ro) - go.y * sin(ro), go.x * sin(ro) + go.y * cos(ro)) * R;
      w += vec3f(a.x * cos(y) - a.y * ct * sin(y), a.y * st, a.x * sin(y) + a.y * ct * cos(y)); v = vec3f(b.x * cos(y) - b.y * ct * sin(y), b.y * st, b.x * sin(y) + b.y * ct * cos(y)); }
    else { let ro = f.b.z; let a = vec2f(q.x, q.y * f.b.w) * R; let b = go * R; w += vec3f(a.x * cos(ro) - a.y * sin(ro), a.x * sin(ro) + a.y * cos(ro), 0.0); v = vec3f(b.x * cos(ro) - b.y * sin(ro), b.x * sin(ro) + b.y * cos(ro), 0.0); }
    if (w.y < 0.0) { continue; } let fine = u.ex.w * 1.2; v = v + vec3f(0.0, lift * min(R, 3.0 * u.ex.w), 0.0) + r3 * fine;
    grain(w, v, mix(col, vec3f(top), white * 0.6) * (0.35 + 0.9 * h4 * h4) * (0.55 + 0.45 * min(1.0, 14.0 / f32(n))), 0.3 + 0.75 * hash(k + 6.0) * hash(k + 7.0) + 0.15 * lift);
  }
}
/** 倒れた敵が、絵の形のまま細かい粒に崩れる */
@compute @workgroup_size(64) fn crumble(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= atomicLoad(&shown.fallen)) { return; } let i = order[arrayLength(&order) / 2u + id.x]; let f = foes[i]; if (f.s.x < 1.5 || f.s.x > 2.5) { return; }
  let k0 = (f.s.y - 0.45 - f.s.z * 0.3) / 0.75; if (k0 < 0.0 || k0 > 0.95) { return; } let size = sizeOf(f.p.w); let H = 2.15 * size; let kind = kindOf(f.s.z);
  let odds = u.light[15].w * u.view.w * 60.0 * min(1.0, 500.0 / f32(atomicLoad(&shown.fallen)));
  for (var j = 0u; j < 8u; j++) { let k = f32(id.x * 8u + j) * 2.317 + fract(u.view.z * 5.31) * 307.0; if (hash(k) > odds) { continue; }
    let q = vec2f(hash(k + 1.0), hash(k + 2.0)); let t = textureSampleLevel(foeArt, flowSmp, vec2f((8.0 + q.x) / 9.0, (kind + 1.0 - q.y) / 6.0), i32(floor(f.p.w / 8.0)), 1.0); if (t.a < 0.45) { continue; }
    let a = f.s.y * f.v.w; let c = vec2f((q.x - 0.5) * 1.6125 * size, (q.y - 0.45) * H); let w = f.p.xyz + vec3f(c.x * cos(a) - c.y * sin(a), c.x * sin(a) + c.y * cos(a) + H * 0.45, -0.05); if (w.y < 0.0) { continue; }
    let r = vec3f(hash(k + 3.0), hash(k + 4.0), hash(k + 5.0)) - 0.5; grain(w, vec3f(r.x * 1.6, 0.5 + 2.2 * hash(k + 6.0), r.z) * sqrt(u.ex.w), mix(vec3f(2.2, 0.55, 0.10), u.tint.rgb * 1.3, hash(k + 7.0)) * (0.25 + 0.6 * t.g + 0.3 * r.y), 0.5 + 0.9 * hash(k + 8.0)); }
}
/** 体の気。輪郭のうち、上を向いた縁から立ちのぼる */
@compute @workgroup_size(64) fn exhale(@builtin(global_invocation_id) id: vec3u) {
  let k = f32(id.x) * 1.713 + fract(u.view.z * 3.77) * 401.0; if (hash(k) > u.light[15].w * u.view.w * 60.0 * min(1.4, u.aura.w)) { return; }
  let q = vec2f(hash(k + 1.0), hash(k + 2.0)); let uv = vec2f(q.x, 1.0 - q.y); if (textureSampleLevel(bodyArt, flowSmp, uv, 0.0).a < 0.6 || textureSampleLevel(bodyArt, flowSmp, uv + vec2f((hash(k + 3.0) - 0.5) * 0.02, -0.012), 0.0).a > 0.3) { return; }
  let s = u.ex.w; let a = u.aura2.w; let l = vec2f((q.x - 0.5) * 6.4, q.y * 6.4 - 2.65); let w = vec3f((l.x * cos(a) - l.y * sin(a)) * s, (l.x * sin(a) + l.y * cos(a) + 1.05) * s + u.boss2.z, -0.36); if (w.y < 0.02) { return; }
  let r = vec3f(hash(k + 4.0), hash(k + 5.0), hash(k + 6.0)); grain(w, vec3f((r.x - 0.5) * 0.7, 0.7 + 1.9 * r.y * r.y, (r.z - 0.5) * 0.3) * s, u.aura.rgb * (0.4 + 1.0 * r.z * r.z), 0.4 + 0.9 * r.x);
}
@compute @workgroup_size(64) fn drift(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&bits)) { return; }
  if (bits[id.x].p.w <= 0.0) { return; } var b = bits[id.x];
  let dt = u.view.w; b.p.w -= dt; b.p.x -= u.crowd.w * 0.86; b.p.z -= u.crowd.w * 0.5; let kind = b.c.w; let age = b.v.w - b.p.w; let s = f32(id.x) * 0.37; var v = b.v.xyz;
  if (kind > 9.5) { // 魂
    let fl = floor((kind - 10.0) * 0.1); let q = hash(s + 3.0); let to = u.body.xyz - b.p.xyz; let l = length(to); let dir = to / max(l, 0.05); let side = vec3f(-dir.z, 0.0, dir.x); let k = sqrt(u.ex.w); let T = u.view.z;
    var wait = 0.35 + 0.45 * q; if (fl > 0.5 && fl < 2.5) { wait = 0.7 + 0.7 * q; } if (fl > 2.5 && fl < 4.5) { wait = 0.65 + 0.25 * q; } if (fl > 7.5) { wait = 0.8 + 0.3 * q; }
    if (age < wait) {
      if (fl < 0.5 || (fl > 4.5 && fl < 5.5) || (fl > 6.5 && fl < 7.5)) { v = (v - vec3f(0.0, 9.0 * dt, 0.0)) * exp(-1.2 * dt); }
      else if (fl < 1.5) { v = v * exp(-3.2 * dt) + vec3f(sin(T * 3.0 + s) * 9.0, -2.6, cos(T * 2.3 + s) * 5.0) * dt * k; }
      else if (fl < 2.5) { v = v * exp(-2.8 * dt) + vec3f(sin(T * 4.0 + s) * 5.0, 8.0, cos(T * 3.0 + s) * 4.0) * dt * k; }
      else if (fl < 3.5) { v = v * exp(-2.2 * dt) + vec3f(0.0, 24.0 * dt * k, 0.0); }
      else if (fl < 4.5) { v = v * exp(-6.0 * dt); }
      else if (fl < 6.5) { v = v * exp(-3.0 * dt); v.y = (0.12 - b.p.y) * 9.0; }
      else { v = vec3f(v.x, v.y - 42.0 * dt, v.z) * exp(-1.4 * dt); }
    } else {
      let a = age - wait; var sp = (6.0 + 24.0 * a + l * 2.4) * k; if (fl > 2.5 && fl < 3.5) { sp *= 2.0; } if (fl > 3.5 && fl < 4.5) { sp = (1.0 + 110.0 * a * a) * k; } if (fl > 7.5) { sp = (0.4 + 190.0 * a * a) * k; }
      var want = dir * sp; var grip = 5.0 + 9.0 * a;
      if (fl > 4.5 && fl < 5.5) { want = dir * sp * 0.7 + side * sp * 1.1 * exp(-a * 1.1) + vec3f(0.0, sin(a * 7.0 + s) * 1.5, 0.0); }
      if (fl > 5.5 && fl < 6.5) { want += side * sin(age * 12.0 + s) * sp * 0.8; if (l > 1.8 * u.ex.w) { want.y = (0.12 - b.p.y) * 8.0; } }
      if (fl > 6.5 && fl < 7.5) { want += (side + vec3f(0.0, 0.5, 0.0)) * sign(sin(age * 17.0 + s * 5.0)) * sp * 0.95 * exp(-a * 0.8); grip = 40.0; }
      v = mix(v, want, min(1.0, dt * grip)); if (l < u.body.w + length(v) * dt || age > 5.0) { b.p.w = 0.0; atomicAdd(&count.got, 1u); }
    }
  }
  else if (kind < 1.5) { v = (v - vec3f(0.0, 11.0 * dt, 0.0)) * exp(-1.1 * dt); }
  else if (kind < 2.5) { v = v * exp(-2.4 * dt) + vec3f(sin(u.view.z * 2.3 + s) * 2.6, -1.3 + cos(u.view.z * 3.1 + s) * 1.2, cos(u.view.z * 1.9 + s) * 1.4) * dt; }
  else if (kind < 3.5) { v = v * exp(-1.6 * dt) + vec3f(sin(u.view.z * 1.7 + s) * 2.4, 3.6, 0.0) * dt; }
  else if (kind > 4.5) { v = (v - vec3f(0.0, 1.6 * dt, 0.0)) * exp(-3.0 * dt) + vec3f(sin(u.view.z * 3.1 + s) , cos(u.view.z * 2.3 + s * 1.7), 0.0) * 3.0 * dt; } // 細かい粒。すぐに勢いを失い、流れに任せて漂う
  else { let to = u.light[0].xyz - b.p.xyz; let l = max(length(to), 0.2); v = v * exp(-0.6 * dt) + (to / l * 46.0 + vec3f(-to.z, 0.0, to.x) / l * 30.0) * dt; if (l < 0.6) { b.p.w = 0.0; } }
  // 流れに乗る。羽と昇る灯はよく流され、火花と落ちたばかりの魂は少しだけ
  if (u.flow4.z > 0.0) { let grip = select(select(select(select(0.0, 6.0, kind > 4.5), 4.5, kind < 3.5), 3.0, kind < 1.5), select(0.0, 1.6, age < 0.6), kind > 9.5); let f = stream(b.p.xyz); let e = 1.0 - exp(-dt * grip * u.flow4.z); v = vec3f(mix(v.xy, v.xy * 0.75 + f, e), v.z); }
  b.v = vec4f(v, b.v.w); b.p = vec4f(b.p.xyz + v * dt, b.p.w); if (b.p.y < 0.03) { b.p.y = 0.03; b.v.y = abs(b.v.y) * 0.4; }
  bits[id.x] = b; if (b.p.w > 0.0) { live[atomicAdd(&shown.n, 1u)] = id.x; }
}

//#shared
/* 景色（//#scene）と流体（fluid.wgsl）が、どちらも使うもの。noiseTex と tiled は、それぞれが持つ */
 // 位置+大きさ / 向き,倒し,ひねり,縦横比（線なら終点） / 経過,種類,強さ,種 / 色+黒さ
const CORNER = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(0, 1), vec2f(1, 0), vec2f(1, 1), vec2f(0, 1));
/** なめらかな模様。格子の乱数を焼いた表（render.ts の NOISE 四方・くり返す）を、間を取って1回だけ読む。式で作るのと同じ形になる */
fn noise(p: vec2f) -> f32 { let i = floor(p); let f = p - i; return textureSampleLevel(noiseTex, tiled, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0, 0.0).r; }
fn fbm(p: vec2f) -> f32 { return noise(p) * 0.55 + noise(p * 2.13 + 7.1) * 0.29 + noise(p * 4.31 + 3.7) * 0.16; }

//#screen
/* 画面いっぱいの三角形。左上が 0,0。流体と仕上げ（//#post）が使う */
struct Full { @builtin(position) p: vec4f, @location(0) n: vec2f };
fn whole(i: u32) -> Full { let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return Full(vec4f(q * 2.0 - 1.0, 0.0, 1.0), vec2f(q.x, 1.0 - q.y)); }
@vertex fn fullV(@builtin(vertex_index) i: u32) -> Full { return whole(i); }

//#scene
@group(0) @binding(1) var<storage, read> foes: array<Foe>;
@group(0) @binding(2) var<storage, read> bits: array<Bit>;
@group(0) @binding(3) var<storage, read> grid: array<u32>;
@group(0) @binding(4) var<storage, read> fxs: array<Fx>;
@group(0) @binding(5) var atlas: texture_2d_array<f32>;
@group(0) @binding(6) var heroTex: texture_2d<f32>;
@group(0) @binding(7) var moonTex: texture_2d<f32>;
@group(0) @binding(8) var smp: sampler;
@group(0) @binding(9) var bossTex: texture_2d<f32>;
@group(0) @binding(10) var decal: texture_2d<f32>;
@group(0) @binding(11) var farTex: texture_2d<f32>;
@group(0) @binding(12) var wordTex: texture_2d<f32>;
@group(0) @binding(13) var noiseTex: texture_2d<f32>;
@group(0) @binding(14) var tiled: sampler;
@group(0) @binding(15) var<storage, read> live: array<u32>;
@group(0) @binding(16) var<storage, read> order: array<u32>;
/** 近い石の境目。x: 境目までの近さ, y: 石の番号 */
fn cells(p: vec2f) -> vec2f { let i = floor(p); let f = p - i; let at = vec2i(i); var a = 9.0; var b = 9.0; var id = 0.0;
  for (var y = -1; y < 2; y++) { for (var x = -1; x < 2; x++) { let h = textureLoad(noiseTex, (at + vec2i(x, y)) & vec2i(255), 0).rg; let e = vec2f(f32(x), f32(y)) + h - f; let d = dot(e, e); if (d < a) { b = a; a = d; id = h.x; } else if (d < b) { b = d; } } }
  return vec2f(sqrt(b) - sqrt(a), id); }
/** 心の声。n は画面の場所（-1〜1、上が正）。字は一字ずつ、墨がにじむように現れ、答えは火の粉になって上へ、ほかは灰になって下へ散る */
fn words(n: vec2f) -> vec3f {
  if (u.mind.x < 0.004 || u.mind.w > 7.5) { return vec3f(0.0); } let kind = u.mind.w; let T = u.view.z; let up = select(1.0, -1.0, kind > 0.5 && kind < 1.5); let soft = 0.4;
  var q = vec2f(n.x * u.view.x / 1.7778, -n.y) * 0.5 + 0.5; let z = u.mind.z; if (kind > 2.5 && kind < 3.5) { q += vec2f(sin(T * 1.3 + q.x * 31.0), sin(T * 1.7 + q.x * 23.0)) * 0.0035; }
  let grain = fbm(q * vec2f(96.0, 54.0)); q -= vec2f((noise(q * 40.0 + 9.0) - 0.5) * 0.05, up * 0.07 * grain) * z * z; if (abs(q.x - 0.5) > 0.5 || abs(q.y - 0.5) > 0.5) { return vec3f(0.0); }
  let s = textureSampleLevel(wordTex, smp, q, 0.0); let first = s.g / max(s.r, 0.02); let k = clamp((u.mind.y * (1.0 + soft) - first) / soft, 0.0, 1.0);
  let ink = smoothstep(grain * 0.85, grain * 0.85 + 0.16, k) * smoothstep(z * 1.25 - 0.25, z * 1.25, grain + 0.02); let edge = smoothstep(0.35, 0.0, abs(k - 0.55)) * step(0.001, k);
  let a = smoothstep(0.25, 0.75, s.r) * ink; let burn = select(0.0, 1.0, kind > 0.5 && kind < 2.5); let breath = 0.9 + 0.1 * sin(T * 2.1 + q.y * 5.0);
  return u.mind2.rgb * (a * (1.25 + 0.35 * burn) * breath + s.b * (0.16 + 0.28 * burn) * k * (1.0 - z)) + vec3f(1.0, 0.5, 0.16) * a * (edge * 1.6 + smoothstep(0.0, 0.4, z) * 1.4) * (0.35 + burn);
}
/** 心の声が出ている間の、背景の明るさ */
fn hush(n: vec2f) -> f32 { return 1.0 - u.mind.x * (1.0 - 0.25 * smoothstep(0.75, 1.6, length(n * vec2f(1.0, 1.1)))); }
struct Full { @builtin(position) p: vec4f, @location(0) n: vec2f };
@vertex fn fullV(@builtin(vertex_index) i: u32) -> Full { let q = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0; return Full(vec4f(q, 1.0, 1.0), q); }
fn town(a: f32, w: f32, k: f32) -> f32 { let x = a * w; let i = floor(x); let f = abs(fract(x) - 0.5) * 2.0; let r = hash2(vec2f(i, k)); let kind = u.low.w;
  if (kind > 3.5) { let g = fract(x * 0.6) - 0.5; return max(0.12, 1.9 * smoothstep(0.09, 0.05, abs(length(vec2f(g * 2.2, 0.0)) - 0.7 - 0.2 * r)) + 0.3 * r); }
  let roof = 0.35 + 0.35 * r + 0.3 * (1.0 - f); let tall = max(roof * 0.8, (1.35 + r) * pow(max(0.0, 1.0 - f * 1.5), 0.45) - f * 1.4);
  return select(roof, tall, hash2(vec2f(i, k + 3.0)) > select(0.62, 0.2, kind > 2.5)); }
fn lights(w: vec2f) -> vec3f {
  let l = length(w - u.hero.xz) / (0.6 + 0.4 * u.ex.w); var c = vec3f(1.0, 0.42, 0.11) * 1.5 * u.sky.w * (1.0 - u.tone.z * 0.85) / (1.0 + l * l * 0.32);
  for (var i = 0u; i < 8u; i++) { let a = u.light[i * 2u]; let q = u.light[i * 2u + 1u].rgb; if (a.w <= 0.0) { continue; } let f = length(w - a.xz) / a.w; c += q * exp(-f * f * 1.6); }
  return c;
}
fn stars(q: vec2f) -> vec3f { var c = vec3f(0.0); for (var k = 0; k < 3; k++) { let s = 26.0 + f32(k) * 23.0; let g = q * s; let i = floor(g); let h = hash2(i + f32(k) * 17.0); let o = vec2f(hash2(i + 3.1), hash2(i + 9.7)) * 0.7 + 0.15; let d = length(fract(g) - o);
    c += mix(vec3f(0.6, 0.75, 1.0), vec3f(1.0, 0.82, 0.62), hash2(i + 5.0)) * smoothstep(0.09, 0.0, d) * step(0.72, h) * (0.5 + 0.5 * sin(u.view.z * (1.0 + h * 2.0) + h * 90.0)) * (1.3 - f32(k) * 0.3); } return c; }
/** 月の場所。地平線の上を 0 とした高さ */
fn moonAt() -> vec2f { return vec2f(u.sky.x + 0.2 * (u.dusk.x - 0.35), mix(-0.12, u.sky.y + 0.02, 1.0 - (1.0 - u.dusk.x) * abs(1.0 - u.dusk.x))); }
fn sky(n: vec2f) -> vec3f {
  let MOON = u.moon.rgb; let kind = u.top.w; let hor = u.cam.w * u.view.y; let y = n.y - hor; let q = vec2f(n.x * u.view.x, y); let lit = 1.0 - u.tone.z * 0.7;
  let mc = moonAt(); // 月は、強化するたびに昇る。はじめは、屋根の向こうに沈んでいる
  let m = length(q - mc); let R = u.moon.w; let uv = (q - mc) / R; let e = length(uv);
  var c = mix(u.low.rgb, u.top.rgb, smoothstep(0.0, 1.0, y)) + MOON * (0.16 * exp(-m * 3.2));
  if (kind > 0.5 && kind < 4.5) { c += stars(q + vec2f(u.hero.w * 0.0004, 0.0)) * smoothstep(0.02, 0.3, y); }
  if (kind > 1.5 && kind < 2.5) { let a = vec2f(q.x * 0.86 + q.y * 0.5, q.y * 0.86 - q.x * 0.5) - vec2f(0.0, 0.35); let band = exp(-a.y * a.y * 9.0); let f = fbm(a * vec2f(2.2, 5.0) + 3.0); c += (MOON * 0.5 + vec3f(0.12, 0.05, 0.2)) * band * smoothstep(0.35, 0.9, f) * 0.55; c *= 1.0 - band * 0.6 * smoothstep(0.5, 0.75, fbm(a * vec2f(3.0, 9.0) + 20.0)); }
  if (kind > 2.5 && kind < 3.5) { let d = length((q - vec2f(0.2, -1.05)) * vec2f(1.0, 1.25)); let b = smoothstep(1.62, 1.66, d) * smoothstep(2.12, 2.06, d); c += MOON * b * (0.05 + 0.2 * pow(noise(vec2f(d * 70.0, 1.0)), 2.0)); }
  if (e < 1.0) { let z = sqrt(1.0 - e * e); var s = MOON * (0.03 + pow(textureSampleLevel(moonTex, smp, vec2f(0.5 + atan2(uv.x, z) / 6.2832, 0.6667 * (0.5 - asin(uv.y) / 3.1416)), 0.0).r, 2.0) * 1.15);
    if (kind > 3.5 && kind < 4.5) { let f = fbm(uv * (1.6 + z) * 3.0 + vec2f(u.view.z * 0.03, 0.0)); s = MOON * (0.25 + 1.5 * f * f) * (0.35 + 0.65 * z) + MOON * MOON * smoothstep(0.62, 0.8, f) * 1.6; }
    if (kind < 3.5) { let shade = smoothstep(-0.12, 0.3, uv.x * sin(u.dusk.y) + z * cos(u.dusk.y)); s = mix(c + s * 0.03, max(s, c * 0.9), shade); }
    c = mix(c, s, smoothstep(1.0, 0.985, e)); }
  // 真上に来たあと、余分に強化するたびに増える月。大きな月の左右へ、弧を描いて並ぶ
  for (var k = 0; k < 10; k++) { let v = u.moons.x - f32(k); if (v <= 0.0) { break; } let s = select(-1.0, 1.0, k % 2 == 0); let j = f32(k / 2); let r = R * (0.42 - 0.03 * f32(k)); let at = mc + R * vec2f(s * (1.55 + 0.82 * j - 0.04 * j * j), -0.12 - 0.16 * j * j);
    let w = (q - at) / r; let d = length(w); c += MOON * 0.1 * min(v, 1.0) * exp(-max(0.0, d - 1.0) * 1.8); if (d < 1.0) { let z = sqrt(1.0 - d * d); let tex = pow(textureSampleLevel(moonTex, smp, vec2f(0.5 + f32(k) * 0.13 + atan2(w.x, z) / 6.2832, 0.6667 * (0.5 - asin(w.y) / 3.1416)), 0.0).r, 2.0); let g = 3.1416 * (1.0 - min(v, 1.0)); let shade = smoothstep(-0.1, 0.25, w.x * sin(g) + z * cos(g)); c = mix(c, max(MOON * (0.05 + tex), c * 0.9), shade * smoothstep(1.0, 0.94, d)); } }
  if (kind > 3.5 && kind < 4.5) { let a = atan2(uv.y, uv.x); c += MOON * smoothstep(0.0, 0.03, e - 1.0) * exp(-(e - 1.0) * (5.0 - 3.0 * fbm(vec2f(a * 3.0, u.view.z * 0.12)))) * 0.7; }
  if (kind < 1.5) { let cl = vec2f(n.x * u.view.x * 1.2 + u.view.z * 0.012, y * 5.0); let f = fbm(cl * 1.6); c = mix(c, u.low.rgb * 0.6 + MOON * 0.16 * exp(-m * 2.4), smoothstep(0.42 - u.dusk.z, 0.72 - u.dusk.z, f) * select(0.85, 0.45, kind > 0.5)); }
  let az = n.x * u.view.x + u.hero.w * 0.0016;
  let show = u.light[1].w; if (show < 0.99 && u.low.w > 0.5) { let a = u.fog.rgb * 0.8; let b = u.fog.rgb * 0.42;
    c = mix(c, a, smoothstep(0.003, -0.003, y - 0.135 * town(az, 11.0, 1.0))); let near = 0.085 * town(az * 1.4 + 0.3, 6.5, 7.0); c = mix(c, b, smoothstep(0.003, -0.003, y - near));
    let w = vec2f((az * 1.4 + 0.3) * 52.0, y * 74.0); c += vec3f(1.0, 0.45, 0.12) * 0.55 * u.sky.w * step(0.93 + 0.055 * u.dusk.x, hash2(floor(w))) * step(y, near * 0.72) * smoothstep(0.42, 0.3, abs(fract(w.x) - 0.5)) * smoothstep(0.42, 0.3, abs(fract(w.y) - 0.5)) * (1.0 - u.tone.z);
    if (u.low.w > 1.5 && u.low.w < 2.5) { let t = 1.0 - n.y - u.tone.w * 0.5; c = mix(c, a, smoothstep(0.004, -0.004, t - 0.2 * town(az * 0.9 + 4.0, 8.0, 21.0))); c = mix(c, b, smoothstep(0.004, -0.004, t - 0.14 * town(az * 1.3 + 9.0, 5.0, 33.0))); } }
  if (show > 0.01) { // 遠景の絵。端は鏡のように折り返し、月は建物のうしろに隠れる
    let s = abs(fract((az * 0.56 + 0.5) * 0.5) * 2.0 - 1.0); let t = textureSampleLevel(farTex, smp, vec2f(s * 0.998 + 0.001, clamp(1.0 - y / 0.595, 0.002, 0.998)), 0.0);
    let raw = pow(t.rgb, vec3f(2.2)); let hue = u.fog.rgb / max(0.004, dot(u.fog.rgb, vec3f(0.3, 0.6, 0.1))); let p = mix(raw, dot(raw, vec3f(0.3, 0.6, 0.1)) * hue, 0.55) * u.light[3].w + MOON * (0.05 * exp(-m * 2.6)); let keep = smoothstep(1.02, 0.96, e) * (1.0 - t.a); var g = mix(p + c * 0.35 * smoothstep(0.1, 0.4, y), p, t.a); g = mix(g, c, keep);
    // 絵の中の窓の灯。夜が更けるほど、ひとつずつ消える
    let warm = smoothstep(0.03, 0.2, raw.r - raw.b * 1.35) * t.a; let pane = hash2(floor(vec2f(s * 150.0, y * 90.0)) + u.dusk.w); g = mix(g, g * 0.22, warm * step(pane, u.dusk.x * 0.85) * step(0.004, u.sky.w));
    c = mix(c, g, show); }
  // 終わりに、月が太陽へ戻る。絵の手前に、まるごと昇らせる
  let sun = smoothstep(0.3, 0.95, u.light[5].w); if (sun > 0.0) { let up = smoothstep(-0.004, 0.004, y); c = mix(c, vec3f(6.0, 4.1, 2.1) * (1.0 - 0.8 * u.mind.x), smoothstep(R, R * 0.97, m) * sun * up); c += vec3f(1.0, 0.5, 0.18) * (exp(-max(0.0, m - R) * 6.0) * 1.1 + exp(-m * 1.4) * 0.5) * sun * up * (1.0 - 0.7 * u.mind.x); }
  // 遠くの道を、灯を提げた列が渡っていく。夜ごとに数と向きが違う
  var walk = vec3f(0.0);
  if (y > 0.0 && y < 0.1 && u.sky.w > 0.01) { for (var k = 0; k < 3; k++) { let h = hash(u.dusk.w * 3.7 + f32(k) * 5.1); if (h < 0.28) { continue; } let dir = select(-1.0, 1.0, h > 0.64); let n0 = 30.0 - 6.0 * f32(k);
    let x = az * n0 + dir * u.view.z * (0.10 + 0.08 * h); let id = floor(x); let own = hash(id * 1.9 + h * 70.0); if (own < 0.34) { continue; } let gate = smoothstep(0.5, 0.62, noise(vec2f(id * 0.13 + h * 40.0, 3.0)));
    let row = 0.020 + 0.018 * f32(k) + 0.007 * sin(id * 0.31 + h * 20.0) + 0.0022 * abs(sin(u.view.z * 2.4 + own * 9.0)); let d = vec2f((fract(x) - 0.25 - 0.5 * own) / n0, y - row);
    walk += vec3f(1.0, 0.46, 0.13) * u.sky.w * gate * (0.55 + 0.45 * own) * (exp(-dot(d, d) * 220000.0) * 2.6 + exp(-dot(d, d) * 14000.0) * 0.26) * (1.0 - u.tone.z); } }
  return (mix(u.fog.rgb, c, smoothstep(-0.01, mix(0.16, 0.13, show), y)) + walk) * lit;
}
/** 地面の場所 w に落ちる、主人公の影の濃さ。d は、高さ1ぶんの影がどこへ伸びるか */
fn silhouette(w: vec2f, d: vec2f, flip: f32, sway: f32) -> f32 {
  let s = u.ex.w; let h = (w.y + 0.35) / (d.y * s); if (h < 0.02 || h > 3.4) { return 0.0; }
  let x = (w.x / s - d.x * h) * flip + sway * h * h * 0.05 * sin(u.view.z * 1.7 + h * 3.0); let y = h - u.boss2.z / s; if (y < 0.0 || abs(x) > 2.8) { return 0.0; }
  return textureSampleLevel(heroTex, smp, vec2f(x / 6.4 + 0.5, 1.0 - (y + 1.6) / 6.4), 0.0).a * smoothstep(3.4, 1.2, h);
}
@fragment fn backF(i: Full) -> @location(0) vec4f {
  let n = vec2f(i.n.x, i.n.y - u.tone.w); let hor = u.cam.w * u.view.y; if (n.y > hor - 0.002) { let m = vec2f(n.x * u.view.x, n.y - hor) - moonAt(); let keep = smoothstep(u.moon.w * 1.25, u.moon.w * 0.9, length(m)) * 0.7; let s = sky(n) * mix(hush(i.n), 1.0, keep); let w = words(i.n); let over = smoothstep(0.3, 0.65, dot(s, vec3f(0.3, 0.6, 0.1))); let a = clamp(max(w.r, max(w.g, w.b)) * 1.1 - 0.25, 0.0, 1.0); return vec4f(mix(s, vec3f(0.03, 0.014, 0.004), a * over) + w * (1.0 - over), 1.0); } // 明るい所（昇った太陽）の上では、字を墨で書く // 心の声が映っている間も、月だけは暗くしない
  let MOON = u.moon.rgb; let kind = u.fog.w; let c = 1.0 / sqrt(1.0 + u.cam.w * u.cam.w); let s = u.cam.w * c;
  let r = vec3f(n.x * u.view.x / u.view.y, n.y / u.view.y * c - s, c + n.y / u.view.y * s);
  let t = u.cam.y / max(-r.y, 0.0001); let w = vec2f(u.cam.x + r.x * t, -u.cam.z + r.z * t);
  let g = w + u.hero.w * vec2f(0.86, 0.5); let lod = clamp(1.0 - t / 60.0, 0.0, 1.0); let lit = 1.0 - u.tone.z * 0.7; let L = lights(w);
  let mirror = exp(-pow((n.x * u.view.x - u.sky.x - 0.2 * (u.dusk.x - 0.35)) * 1.7, 2.0)) * (0.45 + 0.55 * max(0.0, cos(u.dusk.y * 0.8))); var col = vec3f(0.0);
  if (kind < 0.5) {
    let k = vec2f(g.x * 1.5 + select(0.0, 0.5, fract(floor(g.y * 2.1) * 0.5) > 0.2), g.y * 2.1); let q = abs(fract(k) - 0.5); let id = hash2(floor(k));
    let gap = smoothstep(0.5, 0.40, max(q.x, q.y)); let h = mix(0.7, gap * (0.55 + 0.45 * id), lod); let wet = smoothstep(0.42, 0.72, noise(g * 0.35) * 0.7 + noise(g * 0.9) * 0.3);
    col = (vec3f(0.012, 0.014, 0.018) + u.fog.rgb * 0.55) * h + MOON * mirror * (0.35 + 0.65 * id * lod) * (0.10 + 0.55 * wet) * mix(1.0, 0.5 + 0.5 * gap, lod) * lit + L * h * (0.09 + 0.16 * wet);
  } else if (kind < 1.5) {
    let a = noise(vec2f(g.x * 0.9, g.y * 2.6) + u.view.z * 0.7) + noise(vec2f(g.x * 2.1 - u.view.z * 0.8, g.y * 5.0)); let gl = smoothstep(1.05, 1.5, a); let lamp = exp(-pow((w.x - u.hero.x) * 0.6, 2.0)) * smoothstep(3.0, -8.0, w.y - u.hero.z);
    col = u.fog.rgb * (0.25 + 0.4 * a * 0.5) + MOON * mirror * (0.08 + 1.1 * gl) * lit + L * (0.05 + 0.5 * gl) + vec3f(1.0, 0.42, 0.11) * lamp * gl * 0.5;
  } else if (kind < 2.5) {
    let f = abs(fract(g * 0.32) - 0.5); let line = smoothstep(0.485, 0.5, max(f.x, f.y)) * lod; let k = hash2(floor(g * 0.32 + 0.5));
    col = u.fog.rgb * (0.3 + 0.15 * k) + stars(vec2f(n.x * u.view.x, -n.y + 2.0 * hor)) * 0.35 * lod + MOON * mirror * 0.22 * lit + MOON * line * 0.09 + L * (0.12 + 0.1 * line);
  } else if (kind < 3.5) {
    let v = cells(g * 0.55); let hot = smoothstep(0.09, 0.0, v.x + 0.03 * noise(g * 5.0)); let pulse = 0.6 + 0.4 * sin(u.view.z * 1.2 + v.y * 9.0 + noise(g * 0.2) * 6.0);
    col = (vec3f(0.012, 0.009, 0.010) + u.fog.rgb * 0.35) * (0.5 + 0.7 * noise(g * 3.0)) + MOON * hot * pulse * (0.3 + 0.5 * lod) * lit + MOON * mirror * 0.05 + L * 0.12;
  } else {
    let f = abs(fract(g * 0.5) - 0.5); let line = max(smoothstep(0.47, 0.5, f.x), smoothstep(0.47, 0.5, f.y)); col = u.fog.rgb * 0.7 + MOON * line * 0.14 * lod + L * 0.14;
  }
  let ce = cell(w); var num = 0.0;
  if (ce.x > 0 && ce.y > 0 && ce.x < G - 1 && ce.y < G - 1) { let f = fract(w / CELL); let j = u32(ce.y * G + ce.x);
    num = mix(mix(f32(grid[j]), f32(grid[j + 1u]), f.x), mix(f32(grid[j + 256u]), f32(grid[j + 257u]), f.x), f.y); }
  col *= 1.0 / (1.0 + num * 0.9); let hs = length((w - vec2f(0.15, -0.05)) / u.ex.w * vec2f(1.0, 1.8)); col *= 1.0 - 0.75 * exp(-hs * hs * 4.0);
  let M = u.shade.x; if (M > 0.5) {
    let long = select(1.0, 1.3, M > 5.5); let sway = select(0.0, 1.0, M > 3.5) + select(0.0, 2.2, M > 6.5); let flip = select(1.0, -1.0, M > 9.5 && sin(u.view.z * 0.37) > 0.86);
    let d0 = vec2f(-1.05, 0.95) * long; var a = silhouette(w, d0, flip, sway); if (M > 7.5) { a = max(a, 0.6 * silhouette(w, select(vec2f(-1.7, 0.7), vec2f(0.75, 1.15), M > 8.5) * long, 1.0, sway)); } if (M > 10.5) { a = max(a, 0.45 * silhouette(w, vec2f(-0.1, 1.5) * long, 1.0, sway * 1.5)); }
    let dark = a * min(0.86, 0.5 + 0.07 * M); let own = u.tint.rgb * select(0.0, 0.05, M > 11.5); col = mix(col, own, dark);
    if (M > 4.5) { let e = silhouette(w + vec2f(0.05, 0.09) * u.ex.w, d0, flip, sway); col += u.tint.rgb * max(0.0, e - a) * (0.10 + 0.16 * noise(w * 6.0 + u.view.z * 3.0)); }
    if (M > 2.5) { let eye = (w - (d0 * 1.72 * u.ex.w + vec2f(0.10 * flip * u.ex.w, -0.35))) / u.ex.w; col += vec3f(1.0, 0.45, 0.14) * exp(-dot(eye * vec2f(1.0, 0.8), eye) * 260.0) * 1.6; } }
  return vec4f(mix(u.fog.rgb * lit, col, exp(-t * 0.012 * u.sea2.x)) * hush(i.n) + words(i.n), 1.0);
}
struct FoeV { @builtin(position) p: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) s: vec4f, @location(2) w: vec2f, @location(3) @interpolate(flat) k: f32, @location(4) @interpolate(flat) band: f32, @location(5) n: vec2f, @location(6) @interpolate(flat) l: vec3f }; // w: 奥行き, 絵の中の高さ / l: 足もとに届く光
@vertex fn foeV(@builtin(vertex_index) v: u32, @builtin(instance_index) n: u32) -> FoeV {
  var o: FoeV; let i = order[n]; let f = foes[i]; let halved = f.s.x > 0.5 && f.s.w < -0.5; let q = select(CORNER[v], (CORNER[v] - 0.5) * 1.7 + 0.5, halved); let kind = kindOf(f.s.z); let size = sizeOf(f.p.w);
  let H = 2.15 * size; var l = vec2f((q.x - 0.5) * 1.6125 * size, q.y * H); var frame = 8.0; let ally = allied(f32(i));
  if (f.s.x < 0.5) { frame = floor(fract(f.s.y * (1.0 + 0.4 * f.s.z) * (0.55 + u.crowd.z * 0.18) + f.s.z) * 8.0); }
  else { let a = f.s.y * f.v.w; let c = l - vec2f(0.0, H * 0.45); l = vec2f(c.x * cos(a) - c.y * sin(a), c.x * sin(a) + c.y * cos(a)) + vec2f(0.0, H * 0.45); }
  let turned = f.s.x < 0.5 && (ally || f.v.x > 0.35 || (f.p.x < -0.4 * u.ex.w && f.v.x > -0.6) || (f.v.w > 0.3 && !leads(f.p.w) && f.p.x < 0.0)); let flip = select(1.0, -1.0, turned);
  if (f.s.x < 0.5 && !ally && !leads(f.p.w)) { let b = f.v.w * (0.85 + 0.15 * sin(u.view.z * 1.3 + f.s.z * 40.0)); l = vec2f(l.x * (1.0 + 0.12 * b) - l.y * 0.42 * b, l.y * (1.0 - 0.42 * b)); } // 主人公の方へ、深く身を折る
  if (f.s.x < 0.5 && !ally && !leads(f.p.w) && length(f.p.xz) < 4.2 * u.ex.w) { let beat = fract(f.s.y * (0.2 + 0.14 * hash(f.s.z * 3.7)) + hash(f.s.z * 8.3)); let wind = smoothstep(0.66, 0.78, beat) * (1.0 - smoothstep(0.79, 0.84, beat)); let hit = smoothstep(0.81, 0.86, beat) * (1.0 - smoothstep(0.9, 0.98, beat)); l = vec2f(l.x * (1.0 + 0.1 * hit) + l.y * (0.24 * wind - 0.5 * hit), l.y * (1.0 - 0.1 * wind - 0.14 * hit)); }
  l.x *= flip;
  o.p = project(f.p.xyz + vec3f(l.x, l.y - 0.05, 0.0));
  o.uv = vec2f((frame + q.x) / 9.0, (kind + 1.0 - q.y) / 6.0); o.s = vec4f(f.s.xyz, f.p.y / H); o.w = vec2f(o.p.w, q.y); o.l = vec3f(0.0); if (f32(i) < u.sea.x || f.p.z < 60.0) { o.l = lights(f.p.xz); } o.k = select(select(0.0, 1.0, ally), 2.0 + min(1.0, f.v.w * 3.3), leads(f.p.w)); if (halved) { o.k = -1.0; } o.band = floor(f.p.w / 8.0); o.n = o.p.xy / max(o.p.w, 0.001); return o;
}
@fragment fn foeF(i: FoeV) -> @location(0) vec4f {
  var uv = i.uv; var seam = 0.0; var out = false;
  if (i.k < -0.5) { // 真っ二つ。斬り口に沿って、上と下がずれていく
    let a = 0.25 + (hash(i.s.z * 17.0) - 0.5) * 1.1; let d = vec2f(cos(a), sin(a)); let m = vec2f(-d.y, d.x); let c = vec2f((i.uv.x * 9.0 - 8.5) * 0.75, i.w.y - 0.46); let side = select(-1.0, 1.0, dot(c, m) > 0.0);
    let s = 0.30 * (1.0 - exp(-i.s.y * 2.6)); let src = c - side * (d * s * -0.8 + m * s * 0.32); let on = dot(src, m) * side; seam = smoothstep(0.05, 0.0, on) * exp(-i.s.y * 2.2);
    let q = vec2f(src.x / 0.75 + 0.5, src.y + 0.46); out = on < 0.0 || q.x < 0.02 || q.x > 0.98 || q.y < 0.01 || q.y > 0.99; uv = vec2f((8.0 + q.x) / 9.0, i.uv.y + (i.w.y - q.y) / 6.0);
  }
  let t = textureSampleBias(atlas, smp, uv, i32(i.band), -0.6); if (out || t.a < 0.45 || i.w.y + i.s.w < 0.0) { discard; } // 石畳より下は、見えない
  let l = i.l; let rim = t.g * t.g; let lit = 1.0 - u.tone.z * 0.75; var c = (vec3f(0.012, 0.011, 0.016) + u.fog.rgb * 0.12) * (0.035 + t.r * t.r * 2.8);
  c = c * (0.6 + 4.5 * min(l, vec3f(2.2))) + u.moon.rgb * rim * (0.05 + 0.42 * i.w.y * i.w.y) * lit + min(l, vec3f(1.6)) * rim * 0.42 + vec3f(3.2, 1.5, 0.3) * t.b;
  if (i.k > 1.5) { c = c * 1.5 + u.gem.rgb * rim * 0.75 + vec3f(1.6, 1.3, 1.0) * (i.k - 2.0) * step(i.s.x, 0.5) * (0.12 + rim * 1.4 + t.r * 0.5); } // 群れの長は、縁が魂の色に光る
  else { c += vec3f(5.0, 0.5, 0.25) * seam + max(i.k, 0.0) * u.tint2.rgb * (rim * 0.9 + t.r * t.r * 0.35); }
  if (i.s.x < 0.5) { c = mix(c, vec3f(0.12, 0.125, 0.135) * (0.2 + t.r + rim * 1.6), u.ex.z * 0.85); }
  if (i.s.x > 0.5) { c += u.tint.rgb * exp(-i.s.y * 16.0) * (0.015 + 0.22 * t.r * t.r + 0.5 * rim); }
  if (i.s.x > 1.5) { let k = (i.s.y - 0.45 - i.s.z * 0.3) / 0.75; let n = noise(i.uv * vec2f(9.0, 3.0) * 26.0) * 0.8 + i.w.y * 0.2; if (n < k) { discard; } c += mix(vec3f(3.4, 0.72, 0.09), u.tint.rgb * 2.0, 0.4) * smoothstep(0.08, 0.0, n - k) / (1.0 + min(u.crowd.x, 1e4) * 0.0003); }
  let f = mix(u.fog.rgb * lit, c, exp(-i.w.x * 0.0095 * u.sea2.x)); if (u.mind.x < 0.004) { return vec4f(f, 1.0); }
  return vec4f(f * (1.0 - u.mind.x * 0.72) + words(i.n) * u.mind2.w, 1.0); // 群れは影になり、映った字がうっすら透ける
}
struct BitV { @builtin(position) p: vec4f, @location(0) q: vec2f, @location(1) c: vec3f, @location(2) @interpolate(flat) k: f32 };
@vertex fn bitV(@builtin(vertex_index) v: u32, @builtin(instance_index) n: u32) -> BitV {
  var o: BitV; let i = live[n]; let b = bits[i]; if (b.p.w <= 0.0) { o.p = vec4f(0.0, 0.0, 2.0, 1.0); return o; }
  let q = CORNER[v] * 2.0 - 1.0; let a = project(b.p.xyz); if (a.w < 0.8) { o.p = vec4f(0.0, 0.0, 2.0, 1.0); return o; } let kind = b.c.w; let h = hash(f32(i) * 0.71);
  let e = project(b.p.xyz + b.v.xyz * select(0.035, 0.06, kind > 0.5 && kind < 1.5)); var d = (e.xy / e.w - a.xy / a.w) * vec2f(u.view.x, 1.0); let L = length(d); d = select(vec2f(1.0, 0.0), d / max(L, 1e-5), L > 1e-4);
  var r = max(0.030 * (0.5 + h) * u.view.y / a.w, 0.0016); var len = min(L, 0.09);
  if (kind > 4.5 && kind < 5.5) { r = clamp(0.0075 * (0.45 + h * h * 1.3) * u.view.y / a.w, 0.0007, 0.0021); len = min(L * 0.4, 0.013); } // 細かい粒
  if (kind > 1.5 && kind < 2.5) { let t = u.view.z * (1.0 + h * 2.0) + h * 40.0; d = vec2f(cos(t), sin(t)); len = r * 3.2; r = r * (0.35 + 1.2 * abs(sin(t * 1.7))); }
  if (kind > 9.5) { // 魂。形ごとに、向きと細長さを変える
    let sh = floor(kind - 10.0) % 10.0; let big = step(0.25, fract(kind)); r = max(0.042 * u.flow4.y * (0.65 + 0.6 * h) * (1.0 + big * 0.9) * (0.7 + 0.3 * u.ex.w) * u.view.y / a.w, 0.0022); let run = min(L * 0.32, 0.026);
    if (sh < 0.5) { r *= 0.6; len = max(run * 1.3, r); } else if (sh > 4.5 && sh < 5.5) { len = run; } else if (sh > 6.5 && sh < 7.5) { r *= 0.62; len = r * 2.6 + run; } else if (sh > 8.5) { len = r * 0.7 + run * 0.6; }
    else { let t = u.view.z * (1.5 + h * 3.0) * select(1.0, 0.0, sh > 1.5 && sh < 2.5) + h * 40.0; if (L < 0.02) { d = vec2f(cos(t), sin(t)); } len = run * 0.35; }
  }
  let s = d * q.x * (r + len) + vec2f(-d.y, d.x) * q.y * r;
  o.p = vec4f(a.xy + s / vec2f(u.view.x, 1.0) * a.w, a.z, a.w); o.q = q; o.k = kind; let fade = min(1.0, b.p.w * 2.0);
  o.c = b.c.rgb * fade * (0.8 + 0.5 * sin(h * 90.0 + u.view.z * 14.0)) * min(1.0, a.w / 5.0) / select(1.0, 1.0 + u.crowd.x * 0.00022, kind > 9.5) * (1.0 - 0.8 * u.mind.x); return o;
}
@fragment fn bitF(i: BitV) -> @location(0) vec4f { let k = max(0.0, 1.0 - dot(i.q, i.q));
  if (i.k > 9.5) { let sh = floor(i.k - 10.0) % 10.0; let q = i.q; let x = abs(q.x); let y = abs(q.y); var m = 0.0; let r = length(q);
    if (sh < 0.5) { m = k * k * 1.3; }
    else if (sh < 1.5) { m = smoothstep(0.0, 0.3, 1.0 - dot(q * vec2f(1.0, 1.5) + vec2f(0.0, sin(q.x * 4.0) * 0.35), q * vec2f(1.0, 1.5) + vec2f(0.0, sin(q.x * 4.0) * 0.35))) * (0.5 + 0.5 * q.x); }
    else if (sh < 2.5) { m = smoothstep(0.62, 0.86, r) * smoothstep(1.0, 0.88, r) * 1.1 + exp(-dot(q - vec2f(-0.35, 0.4), q - vec2f(-0.35, 0.4)) * 26.0) + k * 0.10; }
    else if (sh < 3.5) { let f = x * 0.8 + y * 1.25; m = smoothstep(1.0, 0.9, f) * (0.35 + 0.9 * step(0.0, q.y) * step(q.x, 0.15) + 0.35 * step(0.0, q.x)) + smoothstep(0.78, 0.9, f) * smoothstep(1.0, 0.92, f); }
    else if (sh < 4.5) { m = (exp(-y * 15.0) * (1.0 - x) + exp(-x * 15.0) * (1.0 - y)) * 1.1 + exp(-r * r * 22.0); m *= step(r, 1.0); }
    else if (sh < 5.5) { m = exp(-r * r * 15.0) * 1.7 + k * k * 0.45; }
    else if (sh < 6.5) { m = step(x, 0.86) * step(y, 0.6) * (0.45 + 0.5 * step(q.x * 0.7 + q.y, 0.1)); }
    else if (sh < 7.5) { m = smoothstep(0.0, 0.22, 0.75 * (1.0 - x) - y) * 1.3; }
    else if (sh < 8.5) { m = smoothstep(0.6, 0.74, r) * smoothstep(1.0, 0.86, r) * 1.4; }
    else { let w = 0.75 * sqrt(max(0.0, 1.0 - x * x)) * (0.55 - 0.45 * q.x); m = smoothstep(0.0, 0.25, w + 0.25 * step(q.x, 0.0) * k - y) * (0.7 + 0.9 * exp(-dot(q + vec2f(0.4, -0.2), q + vec2f(0.4, -0.2)) * 14.0)); }
    return vec4f(i.c * m, 0.0); } if (i.k > 1.5 && i.k < 2.5) { return vec4f(i.c * smoothstep(0.0, 0.25, k) * (0.55 + 0.45 * i.q.y), 0.0); } return vec4f(i.c * k * k, 0.0); }

/* 降るもの。画面に対して置くだけで、状態は持たない */
struct FallV { @builtin(position) p: vec4f, @location(0) q: vec2f, @location(1) c: vec4f };
@vertex fn fallV(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> FallV {
  var o: FallV; let k = u.sky.z; let n = f32(i); let q = CORNER[v] * 2.0 - 1.0; let z = 0.35 + 0.65 * hash(n * 1.3); let T = u.view.z; var sp = 0.12; var size = vec2f(0.003); var wob = 0.0; var c = vec4f(0.55, 0.62, 0.75, 0.6);
  if (k < 1.5) { sp = 2.2; size = vec2f(0.0011, 0.05); c = vec4f(0.35, 0.45, 0.6, 0.35); } else if (k < 2.5) { sp = 0.13; size = vec2f(0.0036); wob = 0.03; } else if (k < 3.5) { sp = 0.16; size = vec2f(0.0075, 0.0045); wob = 0.07; c = vec4f(0.75, 0.16, 0.2, 0.9); } else if (k < 4.5) { sp = 0.09; size = vec2f(0.003, 0.0022); wob = 0.05; c = vec4f(1.6, 0.55, 0.16, 0.7); } else { sp = -0.11; size = vec2f(0.0048); wob = 0.02; c = vec4f(0.5, 0.95, 0.95, 0.3); }
  if (k > 2.5 && k < 3.5) { let t = T * (1.0 + hash(n)) + n; size = size * vec2f(1.0, 0.25 + abs(sin(t * 1.3))); }
  let y = 1.1 - fract(hash(n * 2.7) + T * sp * z) * 2.2; let x = fract(hash(n * 5.1) - u.hero.w * 0.012 * z + sin(T * 0.8 + n) * wob) * 2.3 - 1.15;
  o.p = vec4f(x + q.x * size.x * z * 1.6 / u.view.x * 2.0 + select(0.0, q.y * 0.006, k < 1.5), y + q.y * size.y * z * 2.0, 0.0, 1.0); o.q = q; o.c = vec4f(c.rgb * z, c.a); return o;
}
@fragment fn fallF(i: FallV) -> @location(0) vec4f { let d = dot(i.q, i.q); let k = select(smoothstep(1.0, 0.3, d), smoothstep(0.55, 0.85, d) * smoothstep(1.0, 0.9, d), u.sky.z > 4.5); return vec4f(i.c.rgb * k * i.c.a * 0.5, 0.0); }

/** 絵の中の、明るくて色の濃い所だけを光らせる */
fn glowing(c: vec3f) -> vec3f { let m = max(c.r, max(c.g, c.b)); let n = min(c.r, min(c.g, c.b)); return c * c * smoothstep(0.75, 0.98, m) * smoothstep(0.28, 0.6, m - n) * 2.4; }
struct HeroV { @builtin(position) p: vec4f, @location(0) uv: vec2f };
@vertex fn heroV(@builtin(vertex_index) v: u32) -> HeroV { let q = CORNER[v]; var o: HeroV; let s = u.ex.w; let a = u.aura2.w; let l = vec2f((q.x - 0.5) * 6.4, q.y * 6.4 - 1.6 - 1.05); let w = vec2f(l.x * cos(a) - l.y * sin(a), l.x * sin(a) + l.y * cos(a)) + vec2f(0.0, 1.05); o.p = project(vec3f(w.x * s, w.y * s + u.boss2.z, -0.35)); o.p.z = 0.0; o.uv = vec2f(q.x, 1.0 - q.y); return o; }
@fragment fn heroF(i: HeroV) -> @location(0) vec4f {
  let t = textureSampleLevel(heroTex, smp, i.uv, 0.0); let l = u.light[1].rgb * u.light[0].w * 0.02 + u.tint.rgb * 0.12; var halo = 0.0;
  if (t.a < 0.99) { for (var k = 0; k < 8; k++) { let a = f32(k) * 0.785; halo += textureSampleLevel(heroTex, smp, i.uv + vec2f(cos(a), sin(a)) * 0.010, 0.0).a * 0.125; } } // 体の内側では使わない
  let e = textureSampleLevel(heroTex, smp, i.uv + vec2f(0.0024, -0.0026), 0.0).a;
  let rim = t.a * (1.0 - e) * 0.42; let c = pow(t.rgb, vec3f(2.2)) * (1.0 - u.tone.z * 0.3) + (u.moon.rgb * 0.35 + min(l, vec3f(1.2))) * rim + glowing(t.rgb);
  // 気。体の形が上へ燃え広がる。体のきわで明るく、上ほど細くちぎれて透ける
  var out = c + u.aura.rgb * rim * u.aura.w * 1.3; var al = max(t.a, halo * 0.6);
  if (u.aura.w > 0.01 && t.a < 0.99) {
    let T = u.view.z; let j = u.aura2.y; let q = i.uv * vec2f(30.0 * j, 7.0); let n = fbm(q + vec2f(0.0, T * 2.6)); let n2 = fbm(q * 2.3 + vec2f(5.0, T * 5.2)); let H = u.aura2.x * (0.55 + 0.9 * n); var f = 0.0; var z = 0.0;
    for (var k = 0; k < 10; k++) { let h = (f32(k) + n2) / 10.0; let w = 1.0 - h; f += w * textureSampleLevel(heroTex, smp, i.uv + vec2f((n - 0.5) * 0.045 * h + (n2 - 0.5) * 0.02 * h, H * h), 0.0).a; z += w; }
    f = f / z; let wisp = smoothstep(0.62 * n2 + 0.10 * n, 0.62 * n2 + 0.10 * n + 0.42, f); let g = u.aura.w * (1.0 - t.a);
    out += u.aura.rgb * (wisp * (0.10 + 0.42 * f) + pow(wisp * f, 3.0) * 0.5 + halo * halo * 0.55) * g; al = max(al, wisp * f * min(1.0, g) * u.aura2.z);
  }
  let edge = smoothstep(0.0, 0.06, i.uv.x) * smoothstep(1.0, 0.94, i.uv.x) * smoothstep(0.0, 0.05, i.uv.y); // 絵の枠で、光がまっすぐ切れないように
  return vec4f(out, min(al, 1.0)) * edge; // まわりを少し暗くして、群れと光から浮かせる
}
struct BossV { @builtin(position) p: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) l: vec3f };
@vertex fn bossV(@builtin(vertex_index) v: u32) -> BossV { let q = CORNER[v]; var o: BossV; let s = u.boss.z; let T = u.boss2.w; var l = vec2f((q.x - 0.5) * s * 1.15, q.y * s * 1.15 - s * 0.075); l.x += sin(T * 1.3) * 0.02 * l.y + l.y * (u.tone.x * 0.02); l.y *= 1.0 + 0.012 * sin(T * 2.1);
  o.p = project(vec3f(u.boss.x + l.x, l.y, u.boss.y)); o.l = lights(vec2f(u.boss.x - 1.0, u.boss.y)); o.uv = vec2f(q.x, 1.0 - q.y); return o; }
@fragment fn bossF(i: BossV) -> @location(0) vec4f {
  // 斬られたあと。斜めの線から上が、線に沿って滑り落ちる（boss.w は、ずれの大きさ）
  var uv = i.uv; let slip = u.boss.w; let nrm = vec2f(-0.33, 0.944); var seam = 0.0;
  if (slip > 0.0) { let c = vec2f(0.5, 0.52); let up = uv - vec2f(0.944, 0.33) * slip * 0.42 + nrm * min(slip, 0.04) * 0.3; let d = dot(uv - c, nrm); let e = dot(up - c, nrm); if (e < 0.0) { uv = up; seam = smoothstep(0.02, 0.0, -e); } else if (d < 0.0) { discard; } else { seam = smoothstep(0.02, 0.0, d); } }
  let w = vec2f(sin(uv.y * 16.0 + u.boss2.w * 2.4), cos(uv.x * 13.0 + u.boss2.w * 1.9)) * 0.0022 * smoothstep(0.2, 1.0, uv.y); let t = textureSampleLevel(bossTex, smp, uv + w, 0.0); if (t.a < 0.02) { discard; }
  let e = textureSampleLevel(bossTex, smp, uv + w + vec2f(0.006, -0.008), 0.0).a; let rim = t.a * (1.0 - e); let l = i.l;
  let ink = pow(t.rgb, vec3f(2.2)); let lit = min(mix(l, vec3f(dot(l, vec3f(0.3, 0.5, 0.2))), 0.45), vec3f(1.1)); // 光は絵の濃淡に掛ける（足すと、一色に潰れる）
  var c = ink * (0.6 + 1.2 * lit + u.tint.rgb * u.boss2.x * 0.7) + u.moon.rgb * rim * 0.7 + u.tint.rgb * u.boss2.x * rim * 1.5;
  let hot = max(0.0, t.r - t.b * 1.6) * smoothstep(0.75, 1.0, t.r); c += mix(vec3f(4.2, 0.12, 0.08), vec3f(3.0, 1.1, 0.2), smoothstep(0.2, 0.45, t.g)) * hot;
  let n = fbm(uv * 22.0) * 0.8 + (1.0 - uv.y) * 0.2; let k = u.boss2.y * 1.1; if (n < k) { discard; } c += (vec3f(3.4, 0.9, 0.14) + u.tint.rgb) * smoothstep(0.09, 0.0, n - k) * step(0.001, k);
  c += vec3f(5.0, 0.5, 0.35) * seam * exp(-slip * 1.6);
  return vec4f(mix(u.fog.rgb, c, 0.92) * t.a, t.a);
}

/* ── 技の光 ── */
/** 地面の光か。敵より後に描くので、いちばん奥に置いて、敵のいる所を避ける */
fn beneath(n: u32) -> bool { return f32(n) < u.light[13].w; }
struct FxV { @builtin(position) p: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) i: u32, @location(2) w: f32 };
@vertex fn fxV(@builtin(vertex_index) v: u32, @builtin(instance_index) n: u32) -> FxV {
  var o: FxV; o.w = 99.0; let f = fxs[n]; let q = CORNER[v] * 2.0 - 1.0; let kind = f.c.y; o.q = q; o.i = n; var w = f.a.xyz;
  if (kind < 9.5) { let ro = f.b.z; let k = vec2f(q.x * cos(ro) - q.y * sin(ro), q.x * sin(ro) + q.y * cos(ro)); let tilt = f.b.y; let l = vec3f(k.x, k.y * sin(tilt), k.y * cos(tilt)) * f.a.w; let y = f.b.x; w += vec3f(l.x * cos(y) - l.z * sin(y), l.y, l.x * sin(y) + l.z * cos(y)); o.p = project(w); }
  else if (kind < 19.5 || kind > 24.5) { let ro = f.b.z; let tw = kind > 24.5; let e = vec2f(q.x * f.a.w * select(1.0, abs(f.b.w), tw), q.y * f.a.w * select(f.b.w, 1.0, tw)); w += vec3f(e.x * cos(ro) - e.y * sin(ro), e.x * sin(ro) + e.y * cos(ro), 0.0); o.p = project(w); }
  else { let a = project(w); let b = project(f.b.xyz); let A = a.xy / max(a.w, 0.5); let B = b.xy / max(b.w, 0.5); var d = (B - A) * vec2f(u.view.x, 1.0); let L = max(length(d), 1e-4); d /= L;
    let t = q.x * 0.5 + 0.5; let wide = f.a.w * u.view.y / max(mix(a.w, b.w, t), 0.5); let pt = mix(A, B, t) + (vec2f(-d.y, d.x) * q.y * wide + d * q.x * wide * 0.5) / vec2f(u.view.x, 1.0); o.p = vec4f(pt, select(0.0, 1.0, beneath(n)), 1.0); o.q = vec2f(q.x, q.y); return o; }
  o.w = o.p.w / u.cam.z; if (o.p.w < 0.6) { o.p.w = 0.6; } o.p.z = select(0.0, o.p.w, beneath(n)); return o;
}
/** 芯の色。白に寄せるが、色は残す */
fn hot(c: vec3f) -> vec3f { let m = max(c.r, max(c.g, max(c.b, 1e-3))); return pow(max(c, vec3f(0.0)) / m, vec3f(0.42)) * (0.75 + 0.45 * m) * min(1.0, m * 4.0); } // ごく暗い色は、芯も光らせない（黒い炎）
/** 地面や空を走る、枝分かれした割れ目。1 に近いほど割れ目の中 */
fn fissure(q: vec2f, sd: f32, reach: f32) -> f32 {
  let r = length(q); let a = atan2(q.y, q.x) + (noise(vec2f(r * 5.0 + sd * 9.0, sd)) - 0.5) * 1.5 + (noise(vec2f(r * 15.0, sd * 3.0)) - 0.5) * 0.35; var k = 0.0;
  for (var j = 0; j < 2; j++) { let n = 5.0 + f32(j) * 6.0; let b = a * n / 6.28318 + sd * 3.0 + f32(j) * 0.4; let id = hash(floor(b) + sd * 7.0 + f32(j) * 31.0); let len = reach * (0.45 + 0.55 * id) * select(1.0, 0.72, j == 1); let d = abs(fract(b) - 0.5) / n * 6.28318 * r; let w = 0.052 * max(0.0, 1.0 - r / max(len, 0.01)) * select(1.0, 0.55, j == 1) + 0.0001; k = max(k, smoothstep(w, w * 0.25, d) * step(r, len)); }
  if (r > reach * 0.55) { return k; } let v = cells(q * 5.0 + sd * 5.0); return max(k, smoothstep(0.06, 0.0, v.x) * smoothstep(reach * 0.55, 0.0, r) * 0.8);
}
/** 種類ごとに、これを決めて別のシェーダーにする（render.ts）。ほかの種類の処理が入らないので軽い */
override KIND: u32 = 99u;
const NONE = vec4f(0.0);
/** 光の面を、細かい粒の集まりに見せる。p は流れに沿った座標（1 が粒の1つぶん）、k は面の濃さ。薄い所ほど、粒がまばらになる */
fn dusty(p: vec2f, k: f32) -> f32 { let i = floor(p); let f = fract(p) - 0.5; let id = hash2(i); let id2 = hash2(i + 71.3); let o = (vec2f(id2, fract(id * 57.0)) - 0.5) * 0.5; let g = f - o; let near = smoothstep(0.30, 0.02, dot(g, g) * 3.2); return mix(k, near * step(id, k * 1.15) * (0.6 + 2.6 * id2 * id2), 0.8 * u.light[15].w); }
@fragment fn fxF(i: FxV) -> @location(0) vec4f {
  let kind = KIND;
  let f = fxs[i.i]; let t = f.c.x; let pw = f.c.z; let sd = f.c.w; let col = f.d.rgb; let mute = 1.0 - 0.95 * u.mind.x; let dark = f.d.w; let q = i.q; let r = length(q); let a = atan2(q.y, q.x); let o = 1.0 - t; let T = u.view.z; let fw = fwidth(r);
  var c = vec3f(0.0); var al = 0.0;
  if (r >= 1.0 && (kind == 7u || kind == 15u || kind == 17u)) { return NONE; }
  switch kind {
    case 0u: { // 斬撃。先端が走り、尾が糸になってほどける
      let head = mix(-2.35, 2.35, 1.0 - pow(1.0 - min(1.0, t * 2.8), 3.0)); let tail = mix(-2.4, 2.35, smoothstep(0.1, 1.0, t)); let g = clamp((a - tail) / max(head - tail, 0.01), 0.0, 1.0); let on = step(a, head) * step(tail, a);
      let w = 0.56 * sqrt(max(0.0, 1.0 - pow(a / 2.4, 2.0))) * (0.25 + 0.75 * g); let s = clamp((r - (0.965 - w)) / max(w, 0.001), 0.0, 1.0) * step(r, 0.985); if (on < 0.5 || r > 0.985 || (s <= 0.0 && r < 0.90)) { return NONE; }
      let fil = fbm(vec2f(r * 34.0 + sd * 9.0, a * 1.1 - t * 2.2)); let body = on * pow(s, 1.25) * smoothstep(0.95 - g * 0.9, 1.15 - g * 0.5, fil * 1.15 + s * 0.4);
      let edge = on * smoothstep(0.90, 0.955, r) * smoothstep(0.985, 0.955, r) * pow(g, 0.6) * smoothstep(0.0, 0.25, 1.0 - pow(abs(a) / 2.4, 3.0)); let tip = on * exp(-pow((a - head) * 9.0, 2.0)) * s;
      let deep = on * smoothstep(0.0, 0.5, s) * (1.0 - s) * g; let sand = dusty(vec2f(r * 150.0, a * 46.0 - t * 30.0 + noise(vec2f(r * 60.0, a * 2.0)) * 5.0), clamp(body, 0.0, 1.0)); c = (col * sand * (0.7 + 1.3 * fil) * 1.35 + hot(col) * (edge * 2.0 + tip * 1.2 + sand * s * s * s * 0.7)) * pow(o, 0.5); al = clamp(body * 0.8 + deep * 0.9 + edge * 0.4, 0.0, 0.92) * dark * pow(o, 0.6); }
    case 1u: { // 衝撃の輪
      let R = (1.0 - pow(1.0 - t, 3.0)) * 0.93; let d = abs(r - R); if (r > R + 0.2 || (r < R * 0.35 && d > 0.26)) { return NONE; } let n = noise(vec2f(a * 9.0 + sd, r * 5.0)); let inn = smoothstep(R * 0.35, R, r) * step(r, R);
      c = (hot(col) * smoothstep(0.02, 0.0, d) * 1.6 + col * dusty(vec2f(a * 50.0, (r - R) * 130.0), smoothstep(0.2, 0.0, d) * (0.25 + n) * 0.8) * 1.1 + col * inn * inn * 0.35 * noise(vec2f(a * 22.0, sd))) * o * o; al = smoothstep(0.26, 0.05, d) * step(r, R) * dark * o; }
    case 2u: { // 三日月
      let b = abs(length(q - vec2f(-0.55, 0.0)) - 1.05 + abs(q.y) * 0.22); let w = max(0.0, 1.0 - q.y * q.y) * 0.18; let g = smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.72, t); let wake = smoothstep(0.55, 0.0, 0.45 - q.x) * step(q.x, 0.48) * (1.0 - q.y * q.y);
      if (b > w * 2.6 + 0.001 && wake <= 0.0) { return NONE; }
      let streak = fbm(vec2f(q.x * 2.0 + t * 7.0, q.y * 26.0 + sd)); c = (hot(col) * smoothstep(w * 0.4 + 0.001, 0.0, b) * 2.2 + col * smoothstep(w * 2.6 + 0.001, 0.0, b) * 0.9 + col * dusty(vec2f(q.x * 60.0 + t * 90.0, q.y * 130.0), clamp(wake * streak * 1.2, 0.0, 1.0)) * streak * 0.9) * g; al = smoothstep(w * 1.6 + 0.001, 0.0, b) * dark * g; }
    case 3u: { // 石畳の割れ目。灼けて、冷える
      let R = 1.0 - pow(1.0 - min(1.0, t * 5.0), 2.0); let line = fissure(q, sd + 0.13, R); let heat = pow(o, 1.8); let near = exp(-r * 2.6) * R;
      c = (hot(col) * smoothstep(0.55, 1.0, line) * heat * 1.9 + col * line * (0.12 + heat * 1.1) + col * near * heat * 0.4) * smoothstep(0.0, 0.12, o); al = max(line, near * 0.55) * 0.92 * smoothstep(0.0, 0.25, o); }
    case 4u: { // 陣。輪・目盛り・読めない字・星形
      let g = smoothstep(0.0, 0.16, t) * smoothstep(1.0, 0.8, t); let spin = T * 0.55 + sd; let w = fw * 1.2 + 0.004; var k = 0.0;
      for (var j = 0; j < 4; j++) { let R = array<f32, 4>(0.96, 0.86, 0.6, 0.3)[j] * (0.6 + 0.4 * smoothstep(0.0, 0.2 + f32(j) * 0.04, t)); k += smoothstep(w * 1.6, 0.0, abs(r - R)); }
      let gl = vec2f(fract((a + spin) / 6.28318 * 36.0), (r - 0.875) / 0.07); let gi = floor((a + spin) / 6.28318 * 36.0); if (gl.y > 0.0 && gl.y < 1.0) { let s = floor(vec2f(gl.x * 5.0, gl.y * 5.0)); k += step(0.52, hash2(s + gi * 7.3 + sd)) * step(0.5, s.x) * step(s.x, 3.5) * 0.9; }
      for (var j = 0; j < 2; j++) { let b = a - spin * (0.7 - f32(j) * 1.6); let n = 3.0 + f32(j); let sec = 6.28318 / n; let h = abs(fract(b / sec) - 0.5) * sec; let d = abs(r * cos(h) - 0.6 * cos(sec * 0.5) ); k += smoothstep(w * 1.8, 0.0, d) * step(r, 0.62); }
      let sw = smoothstep(0.35, 0.0, abs(r - fract(t * 2.5))) * 0.3; c = (col * k * 1.1 + hot(col) * k * sw * 2.4 + col * smoothstep(1.0, 0.2, r) * 0.13) * g; al = smoothstep(1.0, 0.85, r) * dark * g * 0.75; }
    case 5u: { // 燃える地面
      if (r > 1.35) { return NONE; } let n = fbm(q * 4.0 + vec2f(sd * 3.0, -T * 0.9)); let m = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.7); let e = n * m; let l = smoothstep(t * 0.9, t * 0.9 + 0.3, e + 0.12); c = (col * e * 1.5 + hot(col) * smoothstep(0.55, 0.8, e) * 1.1) * l; al = m * dark * 0.7 * o; }
    case 6u: { // 底のない口
      let op = smoothstep(0.0, 0.22, t) * smoothstep(1.0, 0.82, t); let R = op * (0.86 + 0.07 * fbm(vec2f(a * 3.0, T * 0.6 + sd))); let in1 = smoothstep(R, R - 0.03, r); let sw = fbm(vec2f(a * 2.0 + r * 7.0 - T * 1.6, r * 5.0 + T)); let rim = exp(-pow((r - R) * 16.0, 2.0)) * op;
      c = hot(col) * rim * 1.3 + col * exp(-max(0.0, r - R) * 9.0) * step(R, r) * 0.5 * op + col * in1 * pow(sw, 3.0) * r * 1.2; al = in1 * 0.97; }
    case 7u: { // 放射の光
      let g = smoothstep(0.0, 0.12, t) * pow(o, 0.8); let n = pow(noise(vec2f(a * 11.0 + sd, T * 0.4)), 3.0) * 1.6 + pow(noise(vec2f(a * 27.0, sd)), 5.0) * 1.5; let R = min(1.0, t * 4.0); let ring = smoothstep(0.02, 0.0, abs(r - 0.34)) + smoothstep(0.01, 0.0, abs(r - 0.39)); let ray = n * smoothstep(R, 0.3, r) * smoothstep(0.30, 0.42, r);
      c = (hot(col) * ring * 1.5 + mix(col, hot(col), 0.4) * ray * 1.6 + col * exp(-abs(r - 0.36) * 14.0) * 0.6) * g; al = dark * smoothstep(1.0, 0.0, r) * 0.5 * g; }
    case 8u: { // 鉄の顎。上下の牙が噛み合う
      let cl = 1.0 - pow(1.0 - min(1.0, t * 3.4), 4.0); let bow = sqrt(max(0.0, 1.0 - q.x * q.x * 1.08)); let m = mix(0.80, 0.30, cl) * bow; let bite = exp(-pow((t - 0.3) * 13.0, 2.0)); let g = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.72, t); let y = abs(q.y);
      let maw = step(y, m); let gl = noise(vec2f(q.x * 34.0 + sd, q.y * 9.0)); let throat = maw * exp(-y * 5.0) * (0.12 + bite * 1.2); c = col * throat; al = maw * 0.72;
      for (var j = 0; j < 2; j++) { let sg = f32(j) * 2.0 - 1.0; let ux = asin(clamp(q.x, -1.0, 1.0)) * 0.6366 * 4.5 + f32(j) * 0.5 + 20.0; let id = floor(ux) + f32(j) * 17.0; let len = m * (0.95 + 0.6 * hash(id + sd)) + 0.02; let dp = (m - q.y * sg) / len; if (dp < -0.45 || dp > 1.0 || bow < 0.05) { continue; }
        let d0 = max(dp, 0.0); let lean = fract(ux) - 0.5 + q.x * d0 * d0 * 0.5 + 0.10 * d0 * d0; let hw = 0.44 * pow(1.0 - d0, 0.62); let gum = step(-dp * len, 0.10 * bow + 0.05 * hash(id * 3.0) * bow) * step(dp, 0.0); let tooth = smoothstep(0.03, -0.03, abs(lean) - hw) * step(0.0, dp); let k = max(tooth, gum); if (k <= 0.0) { continue; }
        let side = smoothstep(hw * 0.35, hw, lean) * tooth; let tip = smoothstep(0.55, 1.0, d0) * tooth; let back = gum * smoothstep(0.035, 0.0, 0.10 * bow + 0.05 * hash(id * 3.0) * bow + dp * len);
        c = mix(c, vec3f(0.018, 0.018, 0.022) * (0.5 + gl) + col * (0.03 * gl + side * 0.75 + back * 0.55) + hot(col) * (side * tip * 1.2 + tip * bite * 0.8), k); al = max(al, k * 0.98); }
      c = (c + hot(col) * exp(-y * 30.0) * bite * bow * 2.4) * g; al *= g; }
    case 9u: { // 爪の跡、三本
      let k = q.x * 0.5 + 0.5; for (var j = -1; j < 2; j++) { let off = f32(j) * 0.34; let bow = q.y - off - 0.22 * (1.0 - q.x * q.x) + 0.1; let late = clamp(t * 3.2 - abs(f32(j)) * 0.16 - f32(j) * 0.08, 0.0, 1.0); let on = step(k, late); let w = 0.09 * sin(clamp(k, 0.0, 1.0) * 3.14159) * (0.3 + 0.7 * o); let d = abs(bow + (noise(vec2f(q.x * 11.0, sd + f32(j))) - 0.5) * 0.05); c += (hot(col) * smoothstep(w * 0.45 + 0.001, 0.0, d) * 2.0 + col * smoothstep(w * 2.4 + 0.001, 0.0, d) * 0.8) * on * o; al += smoothstep(w * 1.3 + 0.001, 0.0, d) * on * dark * o; } al = min(al, 0.9); }
    case 10u: { // 柱。下から噴き上がる
      let y = q.y * 0.5 + 0.5; let rise = 1.0 - pow(1.0 - min(1.0, t * 3.5), 3.0); if (y > rise) { return NONE; } let w = (0.2 + 0.5 * o) * (0.55 + 0.75 * fbm(vec2f(sd * 7.0, y * 5.0 - T * 5.0))) * (1.0 + 0.9 * exp(-y * 9.0)); let d = abs(q.x + (fbm(vec2f(y * 4.0 - T * 3.0, sd)) - 0.5) * 0.16) / w; let m = smoothstep(rise, rise - 0.25, y) * smoothstep(1.0, 0.55, y); if (m <= 0.0 || d >= 1.0) { return NONE; } let n = fbm(vec2f(q.x * 3.0 + sd, y * 2.2 - T * 3.4)); c = (hot(col) * smoothstep(0.42, 0.0, d) * 1.5 + col * smoothstep(1.0, 0.0, d) * (0.4 + 1.3 * n)) * m * pow(o, 0.7); al = smoothstep(1.0, 0.2, d) * m * dark * o; }
    case 11u: { // 爆炎。白く弾け、煤に変わる
      let g = 1.0 - pow(1.0 - min(1.0, t * 2.2), 3.0); if (r > 1.83 * (0.35 + 0.62 * g) && (t > 0.12 || r > 1.0)) { return NONE; } let n = fbm(q * 2.6 / (0.35 + g) + vec2f(sd * 5.0, -t * 1.6)); let n2 = fbm(q * 6.0 + sd * 3.0 - t * 2.0); let b = 1.0 - r / (0.35 + 0.62 * g) + (n - 0.5) * 1.25 + (n2 - 0.5) * 0.4; let e = smoothstep(0.0, 0.35, b); let heat = clamp(b * 1.7 - t * 1.9 + 0.35, 0.0, 1.0);
      let vein = 1.0 - abs(2.0 * fbm(q * 4.2 + vec2f(sd * 7.0, -t * 2.6)) - 1.0); let h2 = heat * (0.15 + 1.25 * vein * vein); let lit = smoothstep(-0.2, 1.0, q.y * 0.5 + n - r * 0.3);
      c = (col * h2 * 1.5 + hot(col) * pow(h2, 3.0) * 2.0 + (vec3f(0.016, 0.014, 0.017) + col * 0.02) * e * lit * (0.4 + n)) * smoothstep(1.0, 0.75, t); al = e * mix(0.8, 0.92, t) * smoothstep(1.0, 0.6, t); c += hot(col) * exp(-r * 7.0) * exp(-t * 16.0) * 2.6; }
    case 12u: { // 絵（剣・槍・手・狼…）。影の色に、縁だけ光る
      let ix = f32(u32(sd) % 4u); let iy = f32(u32(sd) / 4u); let uv = clamp(vec2f(q.x, -q.y) * 0.5 + 0.5, vec2f(0.012), vec2f(0.988)); let s = (vec2f(ix, iy) + uv) * vec2f(0.25, 0.1111111); let m = textureSampleLevel(decal, smp, s, 0.0); let e = textureSampleLevel(decal, smp, s + vec2f(0.0022, 0.0), 0.0).a + textureSampleLevel(decal, smp, s - vec2f(0.0022, 0.0), 0.0).a + textureSampleLevel(decal, smp, s + vec2f(0.0, 0.00098), 0.0).a + textureSampleLevel(decal, smp, s - vec2f(0.0, 0.00098), 0.0).a; if (m.a + e <= 0.0) { return NONE; }
      let n = fbm(uv * 9.0 + sd) * 0.6 + fbm(uv * 31.0 + sd) * 0.4; let ds = smoothstep(0.62, 1.0, t); let gone = smoothstep(ds * 1.15 - 0.1, ds * 1.15, n + 0.06); let rim = m.a * clamp(1.0 - e * 0.25, 0.0, 1.0) * 2.6; let out = (1.0 - m.a) * e * 0.25; let g = smoothstep(0.0, 0.08, t);
      let hc = hot(col) * min(1.0, 0.12 + max(col.r, max(col.g, col.b)) * 0.75); c = ((col * 0.45 + dot(col, vec3f(0.33)) * 0.4) * m.a * (0.03 + m.r * m.r * 0.38) * (0.45 + 1.1 * fbm(uv * vec2f(13.0, 9.0) + sd)) + hc * rim * 1.1 + col * out * 0.7 + hot(col) * m.a * smoothstep(0.032, 0.0, n + 0.06 - ds * 1.15) * step(0.01, ds) * 2.0) * g * gone * (1.0 - ds * 0.4); al = m.a * dark * g * gone; }
    case 19u: { // 1体ずつ立たせる悪魔と、抜け殻。月の光と、灯の側の暖かさで照らす。布と体が、わずかに息をする
      var uv = clamp(vec2f(q.x, -q.y) * 0.5 + 0.5, vec2f(0.004), vec2f(0.996)); if (fxs[i.i].b.w < 0.0) { uv = vec2f(1.0) - uv; } /* 縦横比が負なら、左右を返す */ let up = 1.0 - uv.y; let soft = select(1.0, 0.0, sd > 15.5);
      uv.x += soft * (sin(T * 1.5 + sd * 2.1) * 0.010 * up * up + sin(T * 3.1 + uv.y * 9.0 + sd) * 0.0035 * smoothstep(0.35, 0.9, uv.y)); uv.y += soft * sin(T * 1.9 + sd) * 0.004 * up; uv = clamp(uv, vec2f(0.004), vec2f(0.996));
      let s = (vec2f(f32(u32(sd) % 4u), 4.0 + f32(u32(sd) / 4u)) + uv) * vec2f(0.25, 0.1111111); let m = textureSampleLevel(decal, smp, s, 0.0); let e = textureSampleLevel(decal, smp, s + vec2f(0.0022, 0.0), 0.0).a + textureSampleLevel(decal, smp, s - vec2f(0.0022, 0.0), 0.0).a + textureSampleLevel(decal, smp, s + vec2f(0.0, 0.00098), 0.0).a; if (m.a <= 0.0) { return NONE; }
      let g = smoothstep(0.0, 0.09, t) * smoothstep(1.0, 0.86, t); let rim = m.a * clamp(1.0 - e * 0.334, 0.0, 1.0) * 2.4; let near = smoothstep(0.75, 0.1, uv.x) * smoothstep(1.1, 0.3, uv.y);
      c = (col * m.r * (0.10 + 0.62 * m.r) + vec3f(0.95, 0.5, 0.2) * m.r * m.r * near * 0.4 + col * rim * (0.10 + 0.42 * smoothstep(0.35, 0.95, uv.x) * smoothstep(1.0, 0.3, uv.y))) * m.a * g; al = m.a * dark * g; }
    case 13u: { // 黒い炎。内側が闇で、縁だけ燃える
      let y = q.y * 0.5 + 0.5; let env = smoothstep(0.0, 0.15, t) * smoothstep(1.0, 0.6, t); let w = (1.0 - y * 0.85) * 0.8 * env; if (w - abs(q.x) + y * 0.55 + 0.12 - smoothstep(0.55, 1.0, y) * 0.55 < 0.0) { return NONE; }
      let n = fbm(vec2f(q.x * 2.4 + sd * 3.0, y * 2.6 - T * 2.1)); let n2 = fbm(vec2f(q.x * 6.0, y * 5.0 - T * 3.6 + sd)); let b = w - abs(q.x + (n - 0.5) * 0.7 * y) + (n2 - 0.5) * 0.4 * y - 0.1 - smoothstep(0.55, 1.0, y) * 0.55; let in1 = smoothstep(0.0, 0.05, b); let rim = exp(-pow(b * 13.0, 2.0)); c = (hot(col) * rim * rim * 0.8 + col * rim * 1.2 + col * 0.05 * in1) * env; al = in1 * 0.96 * env; }
    case 14u: { // 当たりの閃き
      let x = abs(q.x); let y = abs(q.y); let s = pow(o, 1.6); let k = exp(-y * 46.0 / (s + 0.05)) * exp(-x * 3.2 / (s + 0.1)) + exp(-x * 46.0 / (s + 0.05)) * exp(-y * 6.0 / (s + 0.1)) * 0.7 + exp(-r * 13.0) * 1.4; c = (hot(col) * k * 1.8 + col * exp(-r * 5.0) * 0.6) * s; }
    case 15u: { // 黒い孔。光の円盤が巻きつく
      let op = smoothstep(0.0, 0.18, t) * smoothstep(1.0, 0.9, t); let R = 0.27 * op; let e = vec2f(q.x, q.y * 3.4); let d = length(e); let da = atan2(e.y, e.x); let sw = fbm(vec2f(da * 2.0 + log(d + 0.05) * 5.0 + T * 5.0, d * 6.0)); let disk = smoothstep(R * 1.2, R * 1.7, d) * smoothstep(0.98 * op, R * 1.8, d) * (0.3 + 1.6 * sw * sw) * step(-0.02, -q.y + step(R, r) * 9.0); let ph = exp(-pow((r - R * 1.12) * 42.0, 2.0)); let up = exp(-pow((r - R * 1.45) * 15.0, 2.0)) * (0.4 + sw);
      let hole = smoothstep(R * 1.05, R, r); let front = smoothstep(R * 1.2, R * 1.7, d) * smoothstep(0.98 * op, R * 1.8, d) * step(q.y, 0.0); c = (mix(col, hot(col), sw) * disk * 1.5 + hot(col) * ph * 2.0 + col * up * 0.9) * op * mix(1.0, front, hole); al = max(hole, smoothstep(0.6, 0.2, r) * 0.55) * op * (1.0 - 0.6 * front * hole); }
    case 16u: { // 影の獣と、影の騎士。群れの絵を借りる
      let fr = floor(fract(T * 1.9 + sd) * 8.0); let uv = vec2f((fr + clamp(0.5 - q.x * 0.5, 0.01, 0.99)) / 9.0, (1.0 + clamp(0.5 - q.y * 0.5, 0.01, 0.99)) / 6.0); let m = textureSampleLevel(atlas, smp, uv, 0, 0.0); if (m.a + m.g + m.b <= 0.0) { return NONE; } let g = smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.8, t); let fl = fbm(q * 3.0 + vec2f(T * 2.0, sd)); c = (hot(col) * m.g * m.g * 1.3 + hot(col) * m.b * 4.0 + col * m.a * 0.03 + col * m.a * fl * fl * 0.26) * g; al = m.a * 0.92 * g; }
    case 17u: { // 隠れる月。縁だけが燃える
      let g = smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.8, t); let R = 0.42; let d = r - R; let cor = exp(-max(0.0, d) * (7.0 - 4.0 * fbm(vec2f(a * 4.0, T * 0.3 + sd)))) * step(0.0, d); let ring = exp(-pow(d * 60.0, 2.0)); let bead = exp(-pow(length(q - vec2f(cos(0.9), sin(0.9)) * R) * 13.0, 2.0)); c = (col * cor * 1.1 + hot(col) * ring * 2.0 + hot(col) * bead * 5.0 * smoothstep(0.3, 0.5, t)) * g; al = smoothstep(0.01, -0.01, d) * g; }
    case 18u: { // 土煙
      let n = fbm(q * 2.2 + vec2f(sd * 5.0, t * 1.2)); let m = smoothstep(1.0, 0.1, r + (n - 0.5) * 1.1); let g = smoothstep(0.0, 0.15, t) * o; c = col * m * (0.3 + n) * g; al = min(1.0, m * 0.55 * max(1.0, dark)) * g; } // 黒さを 1 より上げると、黒い煙になる
    case 20u: { // 稲妻
      let x = q.x * 0.5 + 0.5; let tk = floor(T * 26.0) + sd * 13.0; var y = q.y; let env = sin(clamp(x, 0.0, 1.0) * 3.14159); y += ((noise(vec2f(x * 7.0, tk)) - 0.5) * 1.1 + (noise(vec2f(x * 23.0, tk + 5.0)) - 0.5) * 0.45) * min(1.0, env * 2.5); let y2 = q.y + ((noise(vec2f(x * 9.0, tk + 9.0)) - 0.5) * 1.7) * env; let g = pow(o, 0.6); c = (hot(col) * smoothstep(0.045, 0.0, abs(y)) * 2.8 + col * exp(-abs(y) * 7.0) * 1.1 + hot(col) * smoothstep(0.02, 0.0, abs(y2)) * 0.9) * g; al = exp(-abs(y) * 5.0) * dark * g; }
    case 21u: { // 鎖
      let L = f.b.w; let x = (q.x * 0.5 + 0.5); let out = min(1.0, t * 5.0); let s = x * L * 3.0; let k = fract(s) - 0.5; let odd = step(0.5, fract(floor(s) * 0.5)); let d = mix(abs(length(vec2f(k * 1.5, q.y * 0.9)) - 0.5), abs(q.y) * 0.8, odd); let m = smoothstep(0.24, 0.1, d) * step(x, out) * smoothstep(1.0, 0.75, t); c = (col * m * 0.5 + hot(col) * smoothstep(0.1, 0.0, d) * m * (0.25 + 2.0 * exp(-pow((x - out) * 14.0, 2.0)))); al = m * 0.9; }
    case 22u: { // 一筋の斬り跡
      let x = q.x * 0.5 + 0.5; let on = smoothstep(min(1.0, t * 9.0) + 0.02, min(1.0, t * 9.0), x); let w = pow(max(0.0, sin(clamp(x, 0.0, 1.0) * 3.14159)), 0.5) * (0.06 + 0.5 * exp(-t * 9.0)) * o; let y = abs(q.y); c = (hot(col) * smoothstep(w + 0.004, 0.0, y) * 2.6 + col * exp(-y * 5.0 / (o + 0.1)) * 0.45 * sin(clamp(x, 0.0, 1.0) * 3.14159)) * on * pow(o, 0.5); al = smoothstep(w * 2.5 + 0.004, w, y) * dark * on * o; }
    case 25u: { // もう1人の自分。主人公のいまの絵を、縁の光る影として写す。負の縦横比なら左右を返す
      let wd = abs(f.b.w); let sx = select(1.0, -1.0, f.b.w < 0.0); let uv = vec2f(0.5 + q.x * wd * sx / 6.4, 1.0 - (q.y + 2.6) / 6.4); let g = smoothstep(0.0, 0.14, t) * smoothstep(1.0, 0.78, t); let m = textureSampleLevel(heroTex, smp, uv, 0.0); var e = 0.0; for (var j = 0; j < 6; j++) { let b = f32(j) * 1.047; e += textureSampleLevel(heroTex, smp, uv + vec2f(cos(b), sin(b)) * 0.0042, 0.0).a / 6.0; } if (m.a + e <= 0.0) { return NONE; }
      let mist = fbm(q * 3.0 + vec2f(T * 0.6, sd * 9.0)); let foot = smoothstep(-1.0, -0.55, q.y) * 0.5 + 0.5; let lum = dot(m.rgb, vec3f(0.3, 0.59, 0.11)); c = (hot(col) * m.a * clamp(1.0 - e, 0.0, 1.0) * 1.3 + col * (1.0 - m.a) * e * 0.4 + col * m.a * (0.025 + lum * lum * 0.35 + mist * mist * 0.16)) * g * foot; al = m.a * 0.94 * g; let k = smoothstep(1.0, 0.86, max(abs(q.x), q.y)); c *= k; al *= k; }
    case 23u: { // 糸と星
      let g = smoothstep(0.0, 0.15, t) * smoothstep(1.0, 0.7, t); let y = abs(q.y); let e = min(length(vec2f((q.x - 0.9) * f.b.w * 5.0, q.y)), length(vec2f((q.x + 0.9) * f.b.w * 5.0, q.y))); c = (col * smoothstep(0.12, 0.0, y) * 0.9 + hot(col) * exp(-e * 5.0) * 1.8) * g; }
    default: { // 光の帯
      let x = q.x * 0.5 + 0.5; let y = abs(q.y); let n = fbm(vec2f(x * 5.0 - T * 6.0, q.y * 2.0 + sd)); let on = smoothstep(min(1.0, t * 6.0) + 0.05, min(1.0, t * 6.0), x); let w = o * 0.8; c = (hot(col) * smoothstep(w * 0.35, 0.0, y) * 2.2 + col * smoothstep(w, 0.0, y) * (0.4 + n)) * on * pow(o, 0.6); al = smoothstep(w, 0.0, y) * dark * on * o; }
  }
  if (kind >= 20u && kind != 21u && kind != 25u) { let e = smoothstep(1.0, 0.5, abs(q.y)) * smoothstep(1.0, 0.9, abs(q.x)); c *= e; al *= e; } // 線の端と縁を、四角く見せない
  if (kind < 20u) { let m = max(abs(q.x), abs(q.y)); let e = smoothstep(1.0, 0.94, m); c *= e; al *= e; } if (kind == 15u || kind == 17u || kind == 7u) { let e = smoothstep(1.0, 0.6, r); c *= e; al *= e; } let close = smoothstep(0.28, 0.62, i.w); c *= close; al *= close; // カメラのすぐ前では消す
  // 明るい光ほど下の光を隠す。何枚重なっても、白へ飛ばずに段の色が残る
  // 弱い所ほど色を濃く、芯だけを白く。火も刃も、この階調で熱く見える
  if (al <= 0.0 && max(c.r, max(c.g, c.b)) <= 0.0) { return NONE; }
  c = max(c, vec3f(0.0)) * pw; let m = max(c.r, max(c.g, max(c.b, 1e-4))); let hue = c / m; let core = smoothstep(1.7, 3.6, m);
  let lim = 1.0 / (1.0 + m * 0.16); c = mix(pow(hue, vec3f(mix(2.3, 1.25, smoothstep(0.1, 1.8, m)))), vec3f(1.0, 0.97, 0.9), core * 0.45) * m * lim; al = max(clamp(al, 0.0, 1.0), 1.0 - exp(-m * lim * 0.62));
  return vec4f(c * mute, al * mute);
}

//#post
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var glow: texture_2d<f32>;
@group(0) @binding(3) var smp: sampler;
@group(0) @binding(4) var haze: texture_2d<f32>;
@group(0) @binding(5) var wordTex: texture_2d<f32>;
fn grit(p: vec2f) -> f32 { let i = floor(p); let f0 = fract(p); let f = f0 * f0 * (3.0 - 2.0 * f0); return mix(mix(hash2(i), hash2(i + vec2f(1.0, 0.0)), f.x), mix(hash2(i + vec2f(0.0, 1.0)), hash2(i + vec2f(1.0, 1.0)), f.x), f.y); }
/** 戦いながらの言葉。技の光に負けないように、いちばん手前へ描き、字のまわりだけを暗く落とす。種類の番号に 8 を足したものが来る */
fn shout(c0: vec3f, n: vec2f) -> vec3f {
  let kind = u.mind.w - 8.0; let T = u.view.z; let z = u.mind.z; var q = vec2f((n.x - 0.5) * u.view.x / 1.7778 + 0.5, n.y); if (kind > 2.5 && kind < 3.5) { q += vec2f(sin(T * 1.3 + q.x * 31.0), sin(T * 1.7 + q.x * 23.0)) * 0.003; }
  let g = grit(q * vec2f(150.0, 84.0)) * 0.6 + grit(q * vec2f(330.0, 186.0)) * 0.4; q -= vec2f((g - 0.5) * 0.03, select(-0.05, 0.05, kind > 0.5 && kind < 1.5) * g) * z * z; if (abs(q.x - 0.5) > 0.5 || abs(q.y - 0.5) > 0.5) { return c0; }
  let s = textureSampleLevel(wordTex, smp, q, 0.0); let k = clamp((u.mind.y * 1.4 - s.g / max(s.r, 0.02)) / 0.4, 0.0, 1.0); let near = smoothstep(0.02, 0.42, s.b) * smoothstep(0.0, 0.25, u.mind.y) * (1.0 - z);
  let a = smoothstep(0.3, 0.7, s.r) * smoothstep(g * 0.8, g * 0.8 + 0.2, k) * smoothstep(z * 1.3 - 0.3, z * 1.3, g + 0.02); let hot = select(0.0, 1.0, kind > 0.5 && kind < 2.5); let tone = u.mind2.rgb / max(0.35, max(u.mind2.r, max(u.mind2.g, u.mind2.b)));
  let ask = step(kind, 0.5); // 問いは、青く光らせる
  var c = c0 * (1.0 - near * mix(0.62, 0.8, hot)) + tone * s.b * (hot * 0.2 + ask * 0.55) * k * (1.0 - z); let edge = smoothstep(0.4, 0.0, abs(k - 0.5)) * step(0.001, k) + smoothstep(0.0, 0.4, z);
  return mix(c, mix(tone, vec3f(1.0), 0.3 - 0.24 * ask) * (1.0 - 0.12 * (1.0 - hot)) * (1.0 + 0.7 * ask) + vec3f(0.5, 0.16, 0.0) * edge * hot, a);
}
@fragment fn brightF(i: Full) -> @location(0) vec4f { let p = 1.0 / vec2f(textureDimensions(src)); var c = vec3f(0.0);
  for (var k = 0; k < 4; k++) { let s = min(textureSampleLevel(src, smp, i.n + p * (vec2f(f32(k & 1), f32(k >> 1u)) * 2.0 - 1.0), 0.0).rgb, vec3f(9.0)); let l = max(s.r, max(s.g, s.b)); c += s * smoothstep(0.55, 1.5, l) * 0.25; } return vec4f(c, 1.0); }
@fragment fn downF(i: Full) -> @location(0) vec4f { let p = 1.0 / vec2f(textureDimensions(src)); var c = vec3f(0.0); for (var k = 0; k < 4; k++) { c += textureSampleLevel(src, smp, i.n + p * (vec2f(f32(k & 1), f32(k >> 1u)) * 2.0 - 1.0), 0.0).rgb * 0.25; } return vec4f(c, 1.0); }
fn blur(uv: vec2f, d: vec2f) -> vec3f { let p = d / vec2f(textureDimensions(src)); var c = textureSampleLevel(src, smp, uv, 0.0).rgb * 0.16; for (var k = 1; k < 7; k++) { let o = p * (f32(k) * 2.0 - 0.5); let w = 0.14 * exp(-f32(k * k) * 0.075); c += (textureSampleLevel(src, smp, uv + o, 0.0).rgb + textureSampleLevel(src, smp, uv - o, 0.0).rgb) * w; } return c * 0.84; }
@fragment fn blurX(i: Full) -> @location(0) vec4f { return vec4f(blur(i.n, vec2f(1.0, 0.0)), 1.0); }
@fragment fn blurY(i: Full) -> @location(0) vec4f { return vec4f(blur(i.n, vec2f(0.0, 1.0)), 1.0); }
@fragment fn gradeF(i: Full) -> @location(0) vec4f {
  let cr = cos(u.cine.x); let sr = sin(u.cine.x); let q0 = (i.n - 0.5) * vec2f(u.view.x, 1.0) / (1.0 + abs(sr) * 1.75); let tilted = vec2f(q0.x * cr - q0.y * sr, q0.x * sr + q0.y * cr) / vec2f(u.view.x, 1.0) + 0.5; // カメラを傾ける。はみ出さないぶんだけ寄る
  var uv = tilted + u.tint.w * (vec2f(hash(u.view.z), hash(u.view.z + 3.0)) - 0.5) * 0.02; let asp = vec2f(u.view.x, 1.0); var seam = 0.0;
  // 画面が、斬られてずれる
  if (abs(u.cut.z) > 0.0001) { let e = vec2f(cos(u.cut.w), sin(u.cut.w)); let d = dot((i.n - vec2f(0.42, 0.46)) * asp, vec2f(-e.y, e.x)); uv += e * sign(d) * u.cut.z / asp; seam = exp(-abs(d) * 420.0) + exp(-abs(d) * 46.0) * 0.25; }
  // 衝撃の輪が景色をゆがめ、黒い孔は吸い込む
  var bend = 0.0;
  for (var k = 0; k < 4; k++) { let w = u.warp[k]; if (w.w == 0.0) { continue; } let d = (i.n - w.xy) * asp; let l = max(length(d), 0.0001); if (w.w > 0.0) { let s = (l - w.z) / (0.05 + w.z * 0.22); let b = exp(-s * s) * w.w; uv -= d / l * b * 0.045 / asp; bend += b; } else { uv += d / l * w.w * w.z * w.z / (l + 0.05) / asp * -0.55 * smoothstep(w.z * 4.5, 0.0, l) * smoothstep(0.0, w.z * 0.9, l); } }
  let d = uv - 0.5; let r = dot(d, d); let ab = d * (r * (0.004 + u.tint.w * 0.02) + u.tone.x * 0.012) + bend * 0.004;
  var c = vec3f(textureSampleLevel(src, smp, uv + ab, 0.0).r, textureSampleLevel(src, smp, uv, 0.0).g, textureSampleLevel(src, smp, uv - ab, 0.0).b);
  if (u.cut.y > 0.01) { let o = vec2f(0.36, 0.52); var s = c; for (var k = 1; k < 9; k++) { s += textureSampleLevel(src, smp, mix(uv, o, f32(k) * 0.016 * u.cut.y), 0.0).rgb; } c = s / 9.0; }
  c += textureSampleLevel(glow, smp, uv, 0.0).rgb * 0.5 + textureSampleLevel(haze, smp, uv, 0.0).rgb * 0.36; c += (u.tint.rgb + 0.8) * seam * smoothstep(0.0, 0.006, abs(u.cut.z)) * 1.6;
  c *= 1.1; let pk = max(c.r, max(c.g, max(c.b, 1e-4))); let pt = clamp((pk * (2.51 * pk + 0.03)) / (pk * (2.43 * pk + 0.59) + 0.14), 0.0, 1.0); let per = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), vec3f(0.0), vec3f(1.0)); c = mix(c / pk * pt, per, 0.38);
  let l = dot(c, vec3f(0.25, 0.6, 0.15)); c = mix(c, vec3f(l), u.tone.y);
  // 一瞬だけ、二色の版画になる
  if (u.cut.x > 0.3) { let k = smoothstep(0.10, 0.2, l); let ink = mix(vec3f(0.93, 0.92, 0.9), min(u.tint.rgb * 0.12, vec3f(0.12)), k); c = ink; }
  c = mix(c, vec3f(0.95, 0.96, 1.0), u.misc.w); c *= 1.0 - smoothstep(0.15, 0.7, r) * 0.6; if (u.mind.x > 0.004 && u.mind.w > 7.5) { c = shout(c, i.n); } c = pow(c, vec3f(1.0 / 2.2)); c += (hash2(i.n * 913.0 + fract(u.view.z)) - 0.5) * 0.02; return vec4f(c, 1.0);
}
