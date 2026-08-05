/**
 * Hero セクション用パーティクル演出（依存ライブラリなしの生 WebGL2）。
 *
 * Canvas 2D で文字 "PX" を巨大に描いて `getImageData` から不透明ピクセルを
 * 座標として抽出し、その点群を WebGL2 の `POINTS` として描画する。各点は
 * 画面下方から目標位置へイージングで集束し、ポインタで反発、クリックで爆発、
 * スクロールで散開してフェードする。
 *
 * シェーダー文字列（VERT / FRAG）は移植元と一字一句同一。uniform 名・計算式・
 * 定数を変更すると見た目が変わるため、絶対に書き換えないこと。
 */

const VERT = `#version 300 es
precision highp float;
in vec2 aTarget;
in vec3 aSeed;
uniform vec2 uPix, uCenter, uPtr, uBlastP;
uniform float uTime, uDisp, uBlast, uDpr, uIn;
out float vSeed;
void main(){
  float t = clamp((uTime - aSeed.x*0.9) / 1.5, 0.0, 1.0) * uIn;
  float e = 1.0 - pow(1.0 - t, 3.0);
  vec2 startPix = aTarget + vec2((aSeed.y-0.5)*300.0, -1100.0 - aSeed.z*800.0);
  vec2 pix = mix(startPix, aTarget, e);
  pix += 7.0 * vec2(sin(uTime*0.8 + aSeed.x*40.0), cos(uTime*0.65 + aSeed.y*33.0)) * e;
  vec2 clip = pix * uPix + uCenter;
  vec2 d = clip - uPtr;
  float f = smoothstep(0.30, 0.0, length(d * vec2(1.0, 0.62)));
  clip += normalize(d + 1e-4) * f * 0.14;
  vec2 bd = clip - uBlastP;
  clip += normalize(bd + 1e-4) * uBlast * (0.35 + aSeed.z*0.9) * smoothstep(1.3, 0.0, length(bd));
  clip += vec2((aSeed.y-0.5)*2.4, (aSeed.z-0.5)*1.5) * uDisp;
  gl_Position = vec4(clip, 0.0, 1.0);
  gl_PointSize = (1.1 + aSeed.z*2.1) * uDpr * (1.0 - 0.45*uDisp);
  vSeed = aSeed.z;
}`;

const FRAG = `#version 300 es
precision highp float;
in float vSeed;
uniform vec3 uInk, uAcc;
uniform float uFade;
out vec4 o;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float a = smoothstep(1.0, 0.15, length(p));
  vec3 col = mix(uInk, uAcc, smoothstep(0.5, 1.0, vSeed));
  o = vec4(col, a * uFade * (0.5 + 0.5*vSeed));
}`;

export interface HeroParticlesOptions {
  /** 最大点数。既定 18000。実装側で 2000..40000 にクランプ */
  particleCount?: number;
  /** アクセント色（#rrggbb）。既定 '#1f6feb' */
  accent?: string;
}

export interface HeroParticlesHandle {
  /** アクセント色をあとから変える */
  setAccent(hex: string): void;
  destroy(): void;
}

interface GlyphSample {
  pts: Array<[number, number]>;
  glyphH: number;
}

type UniformName =
  | 'uPix'
  | 'uCenter'
  | 'uPtr'
  | 'uBlastP'
  | 'uTime'
  | 'uDisp'
  | 'uBlast'
  | 'uDpr'
  | 'uFade'
  | 'uInk'
  | 'uAcc'
  | 'uIn';

const UNIFORM_NAMES: readonly UniformName[] = [
  'uPix',
  'uCenter',
  'uPtr',
  'uBlastP',
  'uTime',
  'uDisp',
  'uBlast',
  'uDpr',
  'uFade',
  'uInk',
  'uAcc',
  'uIn',
];

/** #rrggbb → 0..1 の RGB。無効な値は既定アクセント色にフォールバックする */
function hex2rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  const n = m ? parseInt(m[1], 16) : 0x1f6feb;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Canvas 2D に文字を巨大に描いて不透明ピクセルの座標群を抽出する */
function sampleGlyph(text: string, font: string, cap: number): GlyphSample {
  const W = 1000;
  const H = 560;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) return { pts: [], glyphH: 400 };
  x.fillStyle = '#000';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = font;
  x.fillText(text, W / 2, H / 2);
  const d = x.getImageData(0, 0, W, H).data;
  const pts: Array<[number, number]> = [];
  for (let y = 0; y < H; y += 2) {
    for (let px = 0; px < W; px += 2) {
      if (d[(y * W + px) * 4 + 3] > 140) pts.push([px - W / 2, y - H / 2]);
    }
  }
  for (let i = pts.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    const t = pts[i];
    pts[i] = pts[j];
    pts[j] = t;
  }
  return { pts: pts.slice(0, cap), glyphH: 400 };
}

function compileShader(gl: WebGL2RenderingContext, type: GLenum, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn('[hero-particles]', gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

/**
 * canvas と、スクロール量・ポインタ判定の基準にする hero 要素を渡す。
 * WebGL2 が使えない、またはシェーダーのコンパイル/リンクに失敗した場合は
 * console.warn を出して null を返す（例外は投げない）。呼び出し側は
 * null のときに静的表示へフォールバックすること。
 */
export async function initHeroParticles(
  canvas: HTMLCanvasElement,
  hero: HTMLElement,
  options?: HeroParticlesOptions
): Promise<HeroParticlesHandle | null> {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: false });
  if (!gl) {
    console.warn('[hero-particles] WebGL2 context is not available.');
    return null;
  }

  try {
    // document.fonts.ready は「すでに要求済み」のフォントしか待たない。
    // Canvas2D の fillText はフォント読み込みを待たないため、明示的に "PX" の字形を
    // 読み込んでからサンプリングしないと、初回アクセス時だけフォールバック書体の
    // 字形で点群が作られてしまう（以後も再サンプリングされない）
    await document.fonts.load('800 400px Syne', 'PX');
    await document.fonts.ready;
  } catch {
    // フォント読み込みに失敗しても、フォールバックのシステムフォントでサンプリングを続行する
  }

  // モバイルGPU保護: 幅の狭いビューポートでは点数を落とす
  const isMobile = typeof matchMedia === 'function' && matchMedia('(max-width: 800px)').matches;
  let requested = options?.particleCount ?? 18000;
  if (isMobile) requested *= 0.45;
  const cap = Math.max(2000, Math.min(40000, Math.round(requested)));

  const sampled = sampleGlyph('PX', '800 400px Syne, sans-serif', cap);
  const pts = sampled.pts;
  if (!pts.length) {
    console.warn('[hero-particles] glyph sampling produced no points.');
    return null;
  }

  const n = pts.length;
  const target = new Float32Array(n * 2);
  const seed = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    target[i * 2] = pts[i][0];
    target[i * 2 + 1] = pts[i][1];
    seed[i * 3] = Math.random();
    seed[i * 3 + 1] = Math.random();
    seed[i * 3 + 2] = Math.random();
  }

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) {
    console.warn('[hero-particles] shader compilation failed.');
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    console.warn('[hero-particles] failed to create WebGL program.');
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('[hero-particles]', gl.getProgramInfoLog(program));
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);

  const vao = gl.createVertexArray();
  if (!vao) {
    console.warn('[hero-particles] failed to create VAO.');
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    gl.deleteProgram(program);
    return null;
  }
  gl.bindVertexArray(vao);

  const buffers: WebGLBuffer[] = [];
  const bindAttribBuffer = (data: Float32Array, name: string, size: number): void => {
    const b = gl.createBuffer();
    if (!b) return;
    buffers.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, name);
    if (loc < 0) return;
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  bindAttribBuffer(target, 'aTarget', 2);
  bindAttribBuffer(seed, 'aSeed', 3);

  const U = {} as Record<UniformName, WebGLUniformLocation | null>;
  UNIFORM_NAMES.forEach((k) => {
    U[k] = gl.getUniformLocation(program, k);
  });

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let cw = 0;
  let ch = 0;
  const resize = (): void => {
    cw = canvas.clientWidth;
    ch = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(cw * dpr));
    canvas.height = Math.max(1, Math.round(ch * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();

  let accentRgb = hex2rgb(options?.accent || '#1f6feb');
  const ink: [number, number, number] = [0.078, 0.078, 0.102];

  // フレーム落ち対策: 描画点数（drawArrays の count）を落とすだけで、
  // バッファの再アップロードは行わない。実際の描画点数は data-particles で確認できる。
  let drawCount = n;
  canvas.dataset.particles = String(drawCount);

  const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** 集束完了状態を1フレームだけ描く（reduced-motion / アクセント色変更の再描画に使う） */
  const renderStatic = (): void => {
    const glyphScale = (Math.min(ch, cw * 0.62) * 0.42) / 400;
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.uniform2f(U.uPix, (2 * glyphScale) / cw, (-2 * glyphScale) / ch);
    gl.uniform2f(U.uCenter, 0.62, 0.4);
    gl.uniform2f(U.uPtr, 2, 2);
    gl.uniform2f(U.uBlastP, 0, 0);
    gl.uniform1f(U.uTime, 10);
    gl.uniform1f(U.uDisp, 0);
    gl.uniform1f(U.uBlast, 0);
    gl.uniform1f(U.uDpr, dpr);
    gl.uniform1f(U.uFade, 1);
    gl.uniform1f(U.uIn, 1);
    gl.uniform3f(U.uInk, ink[0], ink[1], ink[2]);
    gl.uniform3f(U.uAcc, accentRgb[0], accentRgb[1], accentRgb[2]);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, drawCount);
  };

  const cleanupFns: Array<() => void> = [];
  let raf = 0;

  if (reducedMotion) {
    // prefers-reduced-motion: アニメーションループを回さず、集束完了状態を1フレームだけ描く。
    // リサイズ時のみ再描画する。
    renderStatic();
    const ro = new ResizeObserver(() => {
      resize();
      renderStatic();
    });
    ro.observe(canvas);
    cleanupFns.push(() => ro.disconnect());
  } else {
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    cleanupFns.push(() => ro.disconnect());

    let ptr: [number, number] = [2, 2];
    let disp = 0;
    let dispT = 0;
    let blastT = 99;
    let blastP: [number, number] = [0, 0];
    let visible = true;

    const onMove = (e: PointerEvent): void => {
      const r = canvas.getBoundingClientRect();
      ptr = [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)];
    };
    const onLeave = (): void => {
      ptr = [2, 2];
    };
    const onClick = (e: MouseEvent): void => {
      const r = canvas.getBoundingClientRect();
      blastP = [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)];
      blastT = 0;
    };
    hero.addEventListener('pointermove', onMove, { passive: true });
    hero.addEventListener('pointerleave', onLeave, { passive: true });
    hero.addEventListener('click', onClick);
    cleanupFns.push(() => {
      hero.removeEventListener('pointermove', onMove);
      hero.removeEventListener('pointerleave', onLeave);
      hero.removeEventListener('click', onClick);
    });

    const onScroll = (): void => {
      const h = hero.offsetHeight || window.innerHeight;
      dispT = Math.min(1, Math.max(0, window.scrollY / (h * 0.85)));
      visible = window.scrollY < h * 1.2;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    cleanupFns.push(() => window.removeEventListener('scroll', onScroll));

    const start = performance.now();
    let last = start;
    // フレーム落ち対策: 直近フレームが 34ms を超え続けた回数を数え、
    // 20フレーム程度続いたら描画点数を 0.6 倍に落とす（一方向のみ、以後は戻さない）
    let slowStreak = 0;
    let downgraded = false;

    const draw = (now: number): void => {
      raf = requestAnimationFrame(draw);
      const frameMs = now - last;
      const dt = Math.min(0.05, frameMs / 1000);
      last = now;
      if (!visible || document.hidden) return;

      if (!downgraded) {
        if (frameMs > 34) {
          slowStreak += 1;
          if (slowStreak >= 20) {
            downgraded = true;
            drawCount = Math.max(1, Math.round(n * 0.6));
            canvas.dataset.particles = String(drawCount);
          }
        } else {
          slowStreak = 0;
        }
      }

      disp += (dispT - disp) * 0.09;
      blastT += dt;
      const glyphScale = (Math.min(ch, cw * 0.62) * 0.42) / 400;
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(U.uPix, (2 * glyphScale) / cw, (-2 * glyphScale) / ch);
      gl.uniform2f(U.uCenter, 0.62, 0.4);
      gl.uniform2f(U.uPtr, ptr[0], ptr[1]);
      gl.uniform2f(U.uBlastP, blastP[0], blastP[1]);
      gl.uniform1f(U.uTime, (now - start) / 1000);
      gl.uniform1f(U.uDisp, disp);
      gl.uniform1f(U.uBlast, blastT < 2.5 ? 0.55 * Math.exp(-2.4 * blastT) : 0);
      gl.uniform1f(U.uDpr, dpr);
      gl.uniform1f(U.uFade, 1 - disp * 0.7);
      gl.uniform1f(U.uIn, 1);
      gl.uniform3f(U.uInk, ink[0], ink[1], ink[2]);
      gl.uniform3f(U.uAcc, accentRgb[0], accentRgb[1], accentRgb[2]);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, drawCount);
    };
    raf = requestAnimationFrame(draw);
    cleanupFns.push(() => cancelAnimationFrame(raf));
  }

  return {
    setAccent(hex: string): void {
      accentRgb = hex2rgb(hex);
      if (reducedMotion) renderStatic();
    },
    destroy(): void {
      cleanupFns.forEach((fn) => {
        try {
          fn();
        } catch {
          // クリーンアップ中の例外は無視して残りの後始末を続ける
        }
      });
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
      gl.deleteVertexArray(vao);
      buffers.forEach((b) => gl.deleteBuffer(b));
    },
  };
}
