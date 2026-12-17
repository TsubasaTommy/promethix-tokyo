# 技術タグのマスコット 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tech の「言語」「フレームワーク」のタグにマウスを乗せると、その技術のマスコット / ロゴが光の粒で火の核のそばに組み上がる。

**Architecture:** `seaside.ts` の「Canvas 2D の図形 → 粒」を `sprites.ts` に切り出して共有し、新しい `mascots.ts` が別の描画呼び出しとして描く。組み上がり・崩れは状態を持たない頂点シェーダーがスロットの uniform から算出する。`scene.ts` が DOM の hover を `FrameState` に書き、`webgpu.ts` が渡す。

**Tech Stack:** Astro 6 / TypeScript strict / WebGPU（WGSL）/ OffscreenCanvas 2D

**Spec:** `docs/superpowers/specs/2026-12-18-tech-mascots-design.md`

## Global Constraints

- 外部ライブラリを足さない。公式のロゴ画像は使わず、Canvas 2D で描き起こす。
- WebGPU 版だけ・`canHover()` のときだけ・動きを減らす設定では出さない（`gim` があるとき）。WebGL2 版は `FrameState` の新しい値を無視する。
- 本文の列に重ねない。到着点は核の中心 `f.glowAt`（横長の画面では本文の列より右）。
- アニメーションのための毎フレームのレイアウト読み取りはしない（タグの位置は pointerenter のときだけ測る）。
- コード・コメント・コミットは中立な日本語。
- テストランナーは無い。各タスクの検証は `pnpm build` の成功と、ブラウザ（Orca）での目視・スクリーンショット。

## Review Focus

- タグからタグへ素早く移る: スロットが尽きても落ちず、古いものから崩す（スロット 4 つ、空きが無ければ最古を奪う）。
- 乗せたままスクロールして Tech の外へ出る: `pointerleave` が来なくても 2.4 秒で崩れて消える。核が別の形に移っても出発点・到着点は破綻しない。
- 縦長 / 狭い画面（860px 以下）: 到着点 `glowAt` が画面外や本文の上になる場合でも、画面内に収める（x を 0.12〜0.88、y を 0.15〜0.85 に clamp）。
- ブラウザのタブを離れて戻る / dt が大きいフレーム: 経過時間を進めるだけで状態が壊れない。
- 「各種フレームワーク対応可能」に乗せ続ける: 0.9 秒おきに次を出しつつ、スロットを使い切らない。

---

### Task 1: 絵 → 粒を `sprites.ts` に切り出す

**Files:**
- Create: `src/lib/stage/sprites.ts`
- Modify: `src/lib/stage/seaside.ts`

**Interfaces:**
- Produces: `type Layer`, `type SpriteDef`, `poly`, `rects`, `line`, `ellipse`, `rasterize(def: SpriteDef): { pts: number[]; cols: number[] }`（`seaside.ts` の現行と同じシグネチャ）

- [ ] Step 1: 上記を `seaside.ts` から `sprites.ts` へ移し、`seaside.ts` は import する（振る舞いは変えない）。
- [ ] Step 2: `pnpm build` → Complete。`?sea=ship` で海辺の客船が従来どおり出ることを目視。
- [ ] Step 3: コミット。

### Task 2: タグの印と `FrameState`

**Files:**
- Create: `src/lib/mascot-keys.ts`
- Modify: `src/pages/index.astro`, `src/lib/stage/scene.ts`, `src/lib/stage/webgl2.ts`（必要なら型だけ）

**Interfaces:**
- Produces: `export type MascotKey = 'go' | 'php' | 'python' | 'typescript' | 'rust' | 'csharp' | 'laravel' | 'octane' | 'echo' | 'fastapi' | 'svelte' | 'react' | 'vue' | 'astro' | 'any'`、`export const MASCOT_OF: Record<string, MascotKey>`（キーは `techStack` の表示名そのまま）
- Produces: `FrameState.mascot: string`（空文字 = なし）、`FrameState.mascotFrom: [number, number]`（タグの中心。画面の割合、左下 0,0）

- [ ] Step 1: `index.astro` の `techStack` の `<li>` に `data-mascot={MASCOT_OF[t]}`（無いものは属性なし）。Gopher のクレジット（`Go Gopher: Renée French, CC BY 4.0`）を Tech の章の下に小さく出す。文字がフォントのサブセットにあるか確認する。
- [ ] Step 2: `scene.ts` で `gim && canHover()` のとき `[data-mascot]` に pointerenter / pointerleave を付け、`f.mascot` / `f.mascotFrom` を書く。destroy で外す。
- [ ] Step 3: `pnpm build` → Complete。`dist/index.html` に `data-mascot="rust"` などが 15 個あることを grep で確認。
- [ ] Step 4: コミット。

### Task 3: `mascots.ts` を作って描く

**Files:**
- Create: `src/lib/stage/mascots.ts`
- Modify: `src/lib/stage/webgpu.ts`

**Interfaces:**
- Consumes: Task 1 の `rasterize` など、Task 2 の `FrameState.mascot` / `mascotFrom` / `MascotKey`
- Produces: `createMascots(o: { device: GPUDevice; common: string; frameBuf: GPUBuffer; hdr: GPUTextureFormat }): { update(f: FrameState, cssW: number, cssH: number): void; draw(rp: GPURenderPassEncoder): void; destroy(): void }`

- [ ] Step 1: `MASCOT_SPRITES: Record<Exclude<MascotKey,'any'>, SpriteDef>` を描く（設計書の一覧。高さ約 120px、原点は中心、粒の種類 1 = 瞬く灯り）。
- [ ] Step 2: スロット 4 つ。スロットの uniform: 出発点・到着点（画面の割合）・倍率・不透明度 / 組み上がりの経過秒・崩れの経過秒（-1 = まだ）・乱数 / CSS の幅・高さ・時刻。JS 側で 2.4 秒たつか mascot が変わったら崩れ始め、崩れて 1.2 秒で解放。`any` は 0.9 秒おきにフレームワークの形を倍率 0.6 で順に出す。
- [ ] Step 3: 頂点シェーダー: 粒ごとに遅れ `h1(i)*0.35`、0.7 秒の二次ベジェ（出発点 → 弧 → 形の点）、飛行中は火の色 `#ff8a3d` から形の色へ、組み上がった後は上下に揺れて灯りが瞬く。崩れは上向きの火の粉（上昇＋ゆらぎ、色は火の色、1 秒で消える）。合成は `seaside.ts` と同じ premultiplied の上塗り。
- [ ] Step 4: `webgpu.ts` で `seaside` と並べて update / draw / destroy（3 箇所の destroy すべて）。
- [ ] Step 5: `pnpm build` → Complete。ブラウザで Tech までスクロールし、Go / Rust / React / 各種 に乗せたスクリーンショットで、形が読めること・本文に重ならないことを確認。シェーダーのエラーがコンソールに `[stage]` で出ていないこと。
- [ ] Step 6: コミット。

### Task 4: CLAUDE.md を更新

**Files:** Modify: `CLAUDE.md`

- [ ] Step 1: `src/lib/stage/` の説明に `sprites.ts` / `mascots.ts`、遊べる仕掛けにマスコット、編集ガイドに `mascot-keys.ts` を追記。
- [ ] Step 2: `pnpm build` → Complete。コミット。
