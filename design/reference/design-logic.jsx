
const DEV = ['GCP','Go','PHP','Echo','Laravel','Laravel Octane (FrankenPHP)','gRPC','MySQL','PostgreSQL','BigQuery'];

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

function hex2rgb(h) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')) ;
  const n = m ? parseInt(m[1], 16) : 0x1f6feb;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

class Component extends DCLogic {
  renderVals() {
    return {
      nav: [
        { id: 'about', href: '#about', label: 'About' },
        { id: 'services', href: '#services', label: 'Services' },
        { id: 'works', href: '#works', label: 'Works' },
        { id: 'tech', href: '#tech', label: 'Tech' },
        { id: 'process', href: '#process', label: 'Process' },
        { id: 'faq', href: '#faq', label: 'FAQ' },
        { id: 'company', href: '#company', label: 'Company' },
        { id: 'contact', href: '#contact', label: 'Contact' },
      ],
      strengths: [
        { no: '01', title: '自社プロダクトで磨かれた設計力', body: '私たちは受託だけでなく、自分たちでもサービスを企画・開発・運用している現役チームです。要件に最適な技術スタックで、長く運用に耐えるアーキテクチャを組みます。' },
        { no: '02', title: '最新AIを開発プロセスに活用', body: '設計レビュー・コード生成・テスト・ドキュメント整備など、開発フローのあらゆる工程に生成AIを組み込んでいます。従来と比べて品質と速度を同時に引き上げ、プロダクトをより確実にお届けします。' },
        { no: '03', title: '長く使える品質を最優先', body: '「動くシステム」ではなく「長く安心して使えるシステム」を最重要視しています。テスト自動化・コードレビュー・継続的なリファクタリングを徹底し、リリース後の運用で苦労しない実装を行います。' },
      ],
      services: [
        { no: '01', title: 'Webアプリ開発, API構築', body: 'マイクロサービス・SaaS・社内ツール・LPまで、要件に合わせた最適なスタックで構築します。自社プロダクトで磨いた設計力をそのまま提供します。', tags: DEV },
        { no: '02', title: '業務システム開発', body: '請求・記録・スケジューリングなど、複雑な業務プロセスを長期運用に耐える設計でシステム化します。要件整理から実装・運用までワンストップ。', tags: DEV },
        { no: '03', title: '運用・保守', body: 'リリース後の改善・保守運用を月額契約で安定して継続できます。システムやDBのパフォーマンス改善もお任せください。', tags: ['GCP','Go','PHP','PostgreSQL','MySQL'] },
      ],
      works: [
        { no: '01', category: 'Webアプリ・SaaS', intro: 'エンドユーザー向けの大規模Webサービスを、設計から継続運用まで。', items: [
          { name: '総合業務支援システム（基幹）', desc: '継続稼働中・数百Issue規模をモノレポで継続開発する基幹システム。', tech: ['PHP / Laravel','Nuxt (Vue)','TypeScript','AWS (ECS / Aurora / CloudFront)','OpenAPI (TypeSpec)'] },
          { name: '事業者向けマッチングプラットフォーム（SaaS）', desc: 'フロント / API / バックエンドを分割管理するSaaS型基盤。', tech: ['PHP / Laravel','React + Vite','AWS CDK','Terraform'] },
          { name: '専門職向け業務SaaS', desc: '認証基盤・IaC を含めフルスタックで構築。', tech: ['Python / FastAPI','React 19','PostgreSQL','AWS Cognito','Terraform'] },
          { name: '利用者向けポータル', desc: 'モダンスタックで軽量・高速に構築。', tech: ['Go / Echo','Svelte 5','PostgreSQL','GCP (Cloud Run / Cloud SQL)'] },
        ] },
        { no: '02', category: '業務システム・社内基盤', intro: '複雑な業務プロセスを長期運用に耐える設計でシステム化。', items: [
          { name: '営業・採用管理プラットフォーム（社内基幹）', desc: 'データ基盤連携を含む統合管理システム。', tech: ['PHP / Laravel','React + Inertia.js','MySQL','AWS (ECS / CDK)','Snowflake 連携'] },
          { name: '社内報告・伝達システム', desc: 'コンポーネント駆動で内製。', tech: ['PHP / Laravel','Next.js','Storybook','Docker'] },
          { name: '紹介・マッチングサービス', desc: 'Next.js ベースの軽量Web。', tech: ['PHP','TypeScript','Tailwind CSS'] },
          { name: '求人情報サイト（リニューアル含む）', desc: '既存サービスの刷新・機能拡張。', tech: ['PHP / Laravel','TypeScript','Docker'] },
        ] },
        { no: '03', category: 'API・マイクロサービス・共通基盤', intro: '再利用可能なAPI・サーバーレス基盤を内製。', items: [
          { name: '法定書類 電子伝送API', desc: '法定書類を電子伝送する専用API。', tech: ['C# / .NET'] },
          { name: 'URL短縮サービス', desc: 'サーバーレス構成のAPIサービス。', tech: ['TypeScript','AWS (Lambda / DynamoDB / API Gateway)','CDK'] },
          { name: '各種コード解決API群', desc: '金融機関・市区町村・郵便番号などのマイクロサービス。', tech: ['TypeScript'] },
        ] },
        { no: '04', category: '業務自動化・データ基盤', intro: 'スプレッドシート連携やバッチで業務を自動化・効率化。', items: [
          { name: '勤怠・経費入力の自動化', desc: 'スプレッドシート連携の入力自動化ツール。', tech: ['TypeScript (Google Apps Script)'] },
          { name: 'データ集計基盤', desc: '集計バッチ・データ基盤の構築。', tech: ['PHP / Laravel','Docker'] },
          { name: 'マスタデータ管理', desc: '郵便番号等のデータ管理・API化。', tech: ['Python'] },
        ] },
      ],
      marquee: ['Go','PHP','TypeScript','Python','C#','Laravel','React','Next.js','Svelte','Terraform','AWS','GCP','gRPC','PostgreSQL'],
      techStack: [
        { category: '言語', items: ['Go','PHP','Python','TypeScript','C# / .NET'] },
        { category: 'フレームワーク', items: ['Laravel','Laravel Octane (FrankenPHP)','Echo','FastAPI','React','Next.js','Vue / Nuxt','Svelte','Inertia.js'] },
        { category: 'インフラ・クラウド', items: ['GCP (Cloud Run / Cloud SQL)','AWS (ECS / Lambda / Aurora / Cognito)','Terraform','AWS CDK','Docker','gRPC'] },
        { category: 'データ基盤・その他', items: ['MySQL','PostgreSQL','DynamoDB','BigQuery','Snowflake','OpenAPI (TypeSpec)','Google Apps Script'] },
      ],
      flow: [
        { no: '01', title: 'ヒアリング・ご相談', body: '課題・目的・ご予算をうかがい、最適な進め方をご提案します。' },
        { no: '02', title: '要件定義・設計', body: 'やるべきことを整理し、長期運用を見据えた設計に落とし込みます。' },
        { no: '03', title: '開発・実装', body: '自社プロダクトで磨いた設計力で、品質を保ちながら構築します。' },
        { no: '04', title: 'テスト・リリース', body: 'テスト自動化とレビューで品質を担保し、安全にリリースします。' },
        { no: '05', title: '運用・保守', body: 'リリース後の改善・保守も継続的にご支援します。' },
      ],
      plans: [
        { no: '01', title: '請負（プロジェクト受託）', body: '要件を固めて一括で開発・納品。新規システム開発やリニューアルに最適です。' },
        { no: '02', title: '月額保守・運用', body: 'リリース後の改善・保守・パフォーマンス改善を、月額契約で安定して継続します。' },
        { no: '03', title: 'スポット相談・技術顧問', body: '設計レビューや技術相談など、単発・短期のご支援にも対応します。' },
      ],
      faqs: [
        { q: '対応エリアはどこですか？', a: '東京都内に拠点を置いていますが、打ち合わせはオンライン中心のため、全国どこからのご依頼にも対応できます。' },
        { q: '費用の目安は？お見積りは無料ですか？', a: 'お見積りは無料です。プロジェクトの規模・要件に応じて個別にお見積りし、小さく始めて段階的に広げるスモールスタートにも対応します。' },
        { q: '契約形態は選べますか？', a: '請負（プロジェクト受託）／月額保守・運用／スポット相談・技術顧問の3形態をご用意しています。新規開発から継続的な改善まで、ご状況に合わせてお選びいただけます。' },
        { q: 'どんな技術スタックに対応していますか？', a: 'Go / Echo、PHP / Laravel（Octane・FrankenPHP）、Python / FastAPI、TypeScript、React / Next.js / Vue / Nuxt / Svelte、GCP / AWS、Terraform / CDK などに対応します。要件に最適なスタックを選定します。' },
        { q: '既存システムの保守やリファクタリングだけでも依頼できますか？', a: '可能です。運用・保守、データベースやシステムのパフォーマンス改善、技術的負債の解消・リファクタリングのみのご依頼も承ります。' },
        { q: '開発にAIをどのように活用していますか？品質は大丈夫ですか？', a: '設計レビュー・コード生成・テスト・ドキュメント整備などの工程に生成AIを組み込み、品質と速度を同時に高めています。テスト自動化とコードレビューで品質を担保します。' },
        { q: '小規模・短期の相談でも対応してもらえますか？', a: '対応します。設計レビューや技術相談など、単発・短期のご支援はスポット相談・技術顧問の形でお受けしています。' },
        { q: 'お問い合わせから開発開始までの流れと期間は？', a: 'ヒアリング → 要件定義・設計 → 開発・実装 → テスト・リリース → 運用・保守、という流れで進めます。お問い合わせには最短当日中にご返信します。' },
      ],
      overview: [
        { label: '会社名', value: 'Promethix合同会社 (Promethix LLC)' },
        { label: '代表社員', value: '山本 翼' },
        { label: '設立', value: '2026年7月' },
        { label: '事業内容', value: 'Webアプリ・業務システムの受託開発' },
        { label: '所在地', value: '〒150-0044 東京都渋谷区円山町5番3号 MIEUX渋谷ビル8階' },
      ],
    };
  }

  componentDidMount() {
    this._cleanup = [];
    this.applyTheme();
    this.runIntro();
    this.initReveal();
    this.initCursor();
    this.initChrome();
    this.initCounters();
    this.initCopy();
    this.initParticles();
  }

  componentDidUpdate() { this.applyTheme(); }

  componentWillUnmount() { (this._cleanup || []).forEach((f) => { try { f(); } catch (e) {} }); }

  applyTheme() {
    const ac = this.props.accent || '#1f6feb';
    document.documentElement.style.setProperty('--ac', ac);
    document.documentElement.style.scrollSnapType =
      this.props.snapScroll === false ? 'none' : 'y proximity';
    this._acc = hex2rgb(ac);
  }

  runIntro() {
    const el = document.querySelector('[data-intro]');
    if (!el) return;
    if (this.props.introOverlay === false) { el.style.display = 'none'; return; }
    const num = el.querySelector('[data-intro-num]');
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / 1100);
      if (num) num.textContent = String(Math.round(p * 100)).padStart(3, '0');
      if (p < 1) requestAnimationFrame(tick);
      else {
        el.style.opacity = '0';
        el.style.visibility = 'hidden';
        setTimeout(() => { el.style.display = 'none'; }, 800);
      }
    };
    requestAnimationFrame(tick);
  }

  initReveal() {
    const els = Array.from(document.querySelectorAll('[data-reveal]'));
    els.forEach((el) => {
      const kind = el.getAttribute('data-reveal');
      el.style.opacity = '0';
      if (kind === 'wipe') { el.style.clipPath = 'inset(0 0 112% 0)'; el.style.transform = 'translateY(0.16em)'; }
      else { el.style.transform = 'translateY(26px)'; }
      el.style.transition = 'opacity .85s cubic-bezier(.16,1,.3,1), transform .85s cubic-bezier(.16,1,.3,1), clip-path 1s cubic-bezier(.16,1,.3,1)';
    });
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        obs.unobserve(el);
        const d = parseInt(el.getAttribute('data-reveal-delay') || '0', 10);
        setTimeout(() => {
          el.style.opacity = '1';
          el.style.transform = 'none';
          if (el.getAttribute('data-reveal') === 'wipe') el.style.clipPath = 'inset(0 0 -20% 0)';
        }, d);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });
    els.forEach((el) => obs.observe(el));
    this._cleanup.push(() => obs.disconnect());
  }

  initCursor() {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const ring = document.querySelector('[data-cursor]');
    if (!ring) return;
    let x = innerWidth / 2, y = innerHeight / 2, tx = x, ty = y, s = 1, ts = 1, raf = 0;
    const move = (e) => { tx = e.clientX; ty = e.clientY; ring.style.opacity = '1'; };
    const over = (e) => {
      const hit = e.target && e.target.closest && e.target.closest('a,button,[data-magnetic]');
      ts = hit ? 1.9 : 1;
      ring.style.background = hit ? 'rgba(31,111,235,0.12)' : 'transparent';
    };
    const loop = () => {
      x += (tx - x) * 0.16; y += (ty - y) * 0.16; s += (ts - s) * 0.14;
      ring.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) scale(' + s.toFixed(3) + ')';
      raf = requestAnimationFrame(loop);
    };
    addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerover', over, { passive: true });
    loop();
    this._cleanup.push(() => { cancelAnimationFrame(raf); removeEventListener('pointermove', move); removeEventListener('pointerover', over); });

    // magnetic buttons
    const mags = Array.from(document.querySelectorAll('[data-magnetic]'));
    mags.forEach((el) => {
      const enter = (e) => {
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.28;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.36;
        el.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
        el.style.transition = 'transform .12s ease-out, background .2s ease, border-color .2s ease';
      };
      const leave = () => {
        el.style.transform = 'translate(0,0)';
        el.style.transition = 'transform .45s cubic-bezier(.16,1,.3,1), background .2s ease, border-color .2s ease';
      };
      el.addEventListener('pointermove', enter);
      el.addEventListener('pointerleave', leave);
      this._cleanup.push(() => { el.removeEventListener('pointermove', enter); el.removeEventListener('pointerleave', leave); });
    });
  }

  initChrome() {
    const bar = document.querySelector('[data-progress]');
    const links = Array.from(document.querySelectorAll('[data-nav]'));
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? scrollY / max : 0;
      if (bar) bar.style.width = (p * 100).toFixed(2) + '%';
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    this._cleanup.push(() => removeEventListener('scroll', onScroll));

    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((a) => {
          const on = a.getAttribute('data-nav') === e.target.id;
          a.style.color = on ? '#14141a' : '#5c5c66';
          a.style.fontWeight = on ? '700' : '600';
        });
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    document.querySelectorAll('section[id]').forEach((s) => obs.observe(s));
    this._cleanup.push(() => obs.disconnect());
  }

  initCounters() {
    const els = Array.from(document.querySelectorAll('[data-count]'));
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        obs.unobserve(el);
        const to = parseInt(el.getAttribute('data-count'), 10) || 0;
        const t0 = performance.now();
        const tick = (now) => {
          const p = Math.min(1, (now - t0) / 1400);
          el.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3))));
          if (p < 1) requestAnimationFrame(tick);
        };
        setTimeout(() => requestAnimationFrame(tick), 2100);
      });
    }, { threshold: 0.4 });
    els.forEach((el) => obs.observe(el));
    this._cleanup.push(() => obs.disconnect());
  }

  initCopy() {
    const btn = document.querySelector('[data-copy]');
    if (!btn) return;
    const badge = btn.querySelector('[data-copy-badge]');
    let timer;
    const onClick = async () => {
      clearTimeout(timer);
      try { await navigator.clipboard.writeText(btn.getAttribute('data-copy') || ''); }
      catch (e) { if (badge) badge.textContent = 'コピーできませんでした'; timer = setTimeout(() => { if (badge) badge.textContent = 'Click to copy'; }, 2600); return; }
      if (badge) { badge.textContent = 'コピーしました'; badge.style.color = '#7fa9f5'; }
      timer = setTimeout(() => { if (badge) { badge.textContent = 'Click to copy'; badge.style.color = '#8a8a92'; } }, 2000);
    };
    btn.addEventListener('click', onClick);
    this._cleanup.push(() => { btn.removeEventListener('click', onClick); clearTimeout(timer); });
  }

  sampleGlyph(text, font, cap) {
    const W = 1000, H = 560;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = font;
    x.fillText(text, W / 2, H / 2);
    const d = x.getImageData(0, 0, W, H).data;
    const pts = [];
    for (let y = 0; y < H; y += 2) {
      for (let px = 0; px < W; px += 2) {
        if (d[(y * W + px) * 4 + 3] > 140) pts.push([px - W / 2, y - H / 2]);
      }
    }
    for (let i = pts.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = pts[i]; pts[i] = pts[j]; pts[j] = t; }
    return { pts: pts.slice(0, cap), glyphH: 400 };
  }

  async initParticles() {
    const canvas = document.querySelector('[data-hero-canvas]');
    const hero = document.getElementById('hero');
    if (!canvas || !hero) return;
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: false });
    if (!gl) return;
    try { await document.fonts.ready; } catch (e) {}

    const cap = Math.max(2000, Math.min(40000, this.props.particleCount || 18000));
    const sampled = this.sampleGlyph('PX', '800 400px Syne, sans-serif', cap);
    const pts = sampled.pts;
    if (!pts.length) return;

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

    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(prog)); return; }
    gl.useProgram(prog);

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const mk = (data, name, size) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    mk(target, 'aTarget', 2);
    mk(seed, 'aSeed', 3);

    const U = {};
    ['uPix','uCenter','uPtr','uBlastP','uTime','uDisp','uBlast','uDpr','uFade','uInk','uAcc','uIn'].forEach((k) => { U[k] = gl.getUniformLocation(prog, k); });

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    const dpr = Math.min(devicePixelRatio || 1, 2);
    let cw = 0, ch = 0;
    const resize = () => {
      cw = canvas.clientWidth; ch = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(cw * dpr));
      canvas.height = Math.max(1, Math.round(ch * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let ptr = [2, 2], disp = 0, dispT = 0, blastT = 99, blastP = [0, 0], visible = true;
    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      ptr = [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)];
    };
    const onLeave = () => { ptr = [2, 2]; };
    const onClick = (e) => {
      const r = canvas.getBoundingClientRect();
      blastP = [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)];
      blastT = 0;
    };
    hero.addEventListener('pointermove', onMove, { passive: true });
    hero.addEventListener('pointerleave', onLeave, { passive: true });
    hero.addEventListener('click', onClick);

    const onScroll = () => {
      const h = hero.offsetHeight || innerHeight;
      dispT = Math.min(1, Math.max(0, scrollY / (h * 0.85)));
      visible = scrollY < h * 1.2;
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    const start = performance.now();
    let last = start, raf = 0;
    const ink = [0.078, 0.078, 0.102];
    const draw = (now) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!visible || document.hidden) return;
      disp += (dispT - disp) * 0.09;
      blastT += dt;
      const glyphScale = (Math.min(ch, cw * 0.62) * 0.42) / 400;
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniform2f(U.uPix, (2 * glyphScale) / cw, (-2 * glyphScale) / ch);
      gl.uniform2f(U.uCenter, 0.62, 0.40);
      gl.uniform2f(U.uPtr, ptr[0], ptr[1]);
      gl.uniform2f(U.uBlastP, blastP[0], blastP[1]);
      gl.uniform1f(U.uTime, (now - start) / 1000);
      gl.uniform1f(U.uDisp, disp);
      gl.uniform1f(U.uBlast, blastT < 2.5 ? 0.55 * Math.exp(-2.4 * blastT) : 0);
      gl.uniform1f(U.uDpr, dpr);
      gl.uniform1f(U.uFade, 1 - disp * 0.7);
      gl.uniform1f(U.uIn, 1);
      gl.uniform3f(U.uInk, ink[0], ink[1], ink[2]);
      const a = this._acc || [0.122, 0.435, 0.922];
      gl.uniform3f(U.uAcc, a[0], a[1], a[2]);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, n);
    };
    raf = requestAnimationFrame(draw);

    this._cleanup.push(() => {
      cancelAnimationFrame(raf); ro.disconnect();
      hero.removeEventListener('pointermove', onMove);
      hero.removeEventListener('pointerleave', onLeave);
      hero.removeEventListener('click', onClick);
      removeEventListener('scroll', onScroll);
    });
  }
}
