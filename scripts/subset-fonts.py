#!/usr/bin/env python3
"""サイトに実際に出る文字だけを含むフォントサブセットを作り直す。

なぜ必要か
----------
現状の public/fonts/ は Google Fonts が配る「コードポイント順に分割されたチャンク」を
そのまま自己ホストしている（251ファイル / 約3.1MB、CSS は 144KB）。この分割は
コードポイント順であって使用頻度順ではないため、見出し1行を出すだけでも漢字が
16チャンク前後に散らばり、「1文字のために17KB」という事態が大量に起きる。
実測ではファーストビューの表示だけで 61ファイル・786KB が必要だった。

このスクリプトは Google Fonts CSS API の `text=` パラメータを使い、
「このサイトに出る文字だけ」を含む woff2 を書体×ウェイトごとに1つ取得する。
結果、ファイル数は数個、CSS は 1KB 未満になり、初回転送量が大幅に下がる。

fontTools / pyftsubset は不要（Python 標準ライブラリのみ）。ただしネットワークは必要。

使い方
------
    python3 scripts/subset-fonts.py            # 確認のみ（ファイルは書き換えない）
    python3 scripts/subset-fonts.py --apply    # public/fonts.css と public/fonts/ を差し替える
    python3 scripts/subset-fonts.py --check    # いまのフォントに足りない文字がないかだけ調べる（通信しない）

--apply は古いサブセット群を削除してから書き込む。git で差分を確認できる状態で実行すること。
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FONTS_DIR = ROOT / 'public' / 'fonts'
FONTS_CSS = ROOT / 'public' / 'fonts.css'

# 取得する書体と wght の指定（Google Fonts CSS2 API の記法をそのまま渡す）。
# マークアップが実際に要求する組み合わせだけを並べる。
#   Zen Kaku Gothic New … 本文（400）とボタン・nav（700）
#   Zen Old Mincho      … 見出し（700）と、最後の章の題（900）
FAMILIES: list[tuple[str, str]] = [
    ('Zen Kaku Gothic New', '400;700'),
    ('Zen Old Mincho', '700;900'),
]

# woff2 を返させるために必要（古い UA だと ttf が返る）
UA = (
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
    '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
)

# 文字を収集する対象。画面に出る文字列が含まれるファイル
SOURCES = [
    ROOT / 'src' / 'pages' / 'index.astro',
    ROOT / 'src' / 'pages' / '404.astro',
    ROOT / 'src' / 'data' / 'site.ts',
    ROOT / 'src' / 'components' / 'Header.astro',
    ROOT / 'src' / 'components' / 'Footer.astro',
    ROOT / 'src' / 'components' / 'Brand.astro',
    ROOT / 'src' / 'layouts' / 'Base.astro',
    ROOT / 'src' / 'lib' / 'ui-chrome.ts',  # 「コピーしました」等の動的な文字列
]

# ファイルの一部だけが画面に出るもの（ステージの知らせと、CSS の content）
SNIPPETS: list[tuple[Path, str]] = [
    (ROOT / 'src' / 'lib' / 'stage' / 'scene.ts', r"notify\('([^']*)'"),
    (ROOT / 'src' / 'lib' / 'stage' / 'gimmicks.ts', r"notify\('([^']*)'"),
    (ROOT / 'src' / 'styles' / 'global.css', r"content:\s*'([^']*)'"),
]


def strip_comments(src: str) -> str:
    """コメントを落とす。コメント中の漢字までサブセットに含めると text= が無駄に伸びるため。"""
    src = re.sub(r'/\*.*?\*/', ' ', src, flags=re.S)      # /* ... */
    src = re.sub(r'<!--.*?-->', ' ', src, flags=re.S)      # <!-- ... -->
    src = re.sub(r'(?m)^\s*//.*$', ' ', src)               # 行頭の // ...
    return src


def collect_chars() -> set[str]:
    """サイトに出る文字を集める。

    かな・全角記号・ASCII は「後から本文を書き換えても足りなくならない」ように
    範囲まるごと含める。漢字だけはソースに出現するものに限る（全漢字を含めると
    サブセットの意味が無くなるため）。コメントは除外する。
    """
    chars: set[str] = set()

    # 常に含める範囲: ASCII 表示可能・全角記号・ひらがな・カタカナ
    for start, end in [
        (0x20, 0x7E),
        (0x3000, 0x303F),
        (0x3040, 0x309F),
        (0x30A0, 0x30FF),
    ]:
        chars.update(chr(c) for c in range(start, end + 1))

    for path in SOURCES:
        if not path.exists():
            print(f'  ! ソースが見つかりません（スキップ）: {path.relative_to(ROOT)}')
            continue
        chars.update(strip_comments(path.read_text(encoding='utf-8')))
    for path, pattern in SNIPPETS:
        chars.update(''.join(re.findall(pattern, path.read_text(encoding='utf-8'))))

    # 制御文字は除く
    return {c for c in chars if c.isprintable() and c not in '\n\r\t'}


def unicode_range(chars: list[str]) -> str:
    """文字集合を CSS の unicode-range 表記（連続部分をまとめた形）にする。"""
    codes = sorted(ord(c) for c in chars)
    parts: list[str] = []
    start = prev = codes[0]
    for c in codes[1:]:
        if c == prev + 1:
            prev = c
            continue
        parts.append(f'U+{start:X}' if start == prev else f'U+{start:X}-{prev:X}')
        start = prev = c
    parts.append(f'U+{start:X}' if start == prev else f'U+{start:X}-{prev:X}')
    return ', '.join(parts)


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=60) as res:
        return res.read()


def slug(name: str) -> str:
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def missing_chars(chars: set[str]) -> dict[str, str]:
    """いまの public/fonts.css に無い文字を、書体ごとに返す（unicode-range と突き合わせるだけ）。"""
    out: dict[str, str] = {}
    for face in re.findall(r'@font-face\s*\{(.*?)\}', FONTS_CSS.read_text(encoding='utf-8'), re.S):
        family = re.search(r"font-family:\s*'([^']+)'", face)
        weight = re.search(r'font-weight:\s*([^;]+);', face)
        ranges = re.search(r'unicode-range:\s*([^;]+);', face)
        if not family or not ranges:
            continue
        have: set[int] = set()
        for part in ranges.group(1).split(','):
            lo, _, hi = part.strip()[2:].partition('-')
            have.update(range(int(lo, 16), int(hi or lo, 16) + 1))
        lack = ''.join(sorted(c for c in chars if ord(c) not in have and ord(c) >= 0x4E00))
        if lack:
            out[f'{family.group(1)} {weight.group(1) if weight else ""}'] = lack
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--apply', action='store_true', help='public/fonts.css と public/fonts/ を実際に差し替える')
    ap.add_argument('--check', action='store_true', help='いまのフォントに足りない漢字がないかだけ調べる（通信しない）')
    args = ap.parse_args()

    chars = collect_chars()
    if args.check:
        lack = missing_chars(chars)
        for face, missing in lack.items():
            print(f'  ✗ {face}: {missing}')
        print('足りない漢字があります。--apply で作り直してください。' if lack else '足りない漢字はありません。')
        return 1 if lack else 0
    text = ''.join(sorted(chars))
    print(f'対象文字数: {len(chars)}（うち漢字 {sum(1 for c in chars if 0x4E00 <= ord(c) <= 0x9FFF)}）')

    before_files = sorted(FONTS_DIR.glob('*.woff2')) if FONTS_DIR.exists() else []
    before_bytes = sum(f.stat().st_size for f in before_files)
    print(f'現状: {len(before_files)} ファイル / {before_bytes / 1024 / 1024:.2f} MB'
          f' / CSS {FONTS_CSS.stat().st_size / 1024:.1f} KB' if FONTS_CSS.exists() else '')

    downloaded: list[tuple[str, bytes]] = []  # (ファイル名, 中身)
    css_blocks: list[str] = []

    def request_faces(
        family: str, wght: str, subset: list[str], split: bool = False
    ) -> list[dict[str, str | None]]:
        """@font-face を {weight, src, range} の形で返す。

        - `text=` を使うと Google が返す src は `https://fonts.gstatic.com/l/font?kit=...`
          という拡張子の無い URL になる（`.woff2` で終わらない）ので、末尾で判定しない。
        - Google が `unicode-range` を返してきた場合はその値をそのまま使う。
        - URL が長すぎて弾かれた場合は文字集合を2分割して再帰する。この場合 Google 側は
          範囲を返さないので、自分が投げた文字集合から `unicode-range` を組み立てる。
        """
        url = (
            'https://fonts.googleapis.com/css2?family='
            + urllib.parse.quote(family.replace(' ', '+'), safe='+')
            + f':wght@{wght}&display=swap&text='
            + urllib.parse.quote(''.join(subset), safe='')
        )
        try:
            css = fetch(url).decode('utf-8')
        except urllib.error.HTTPError as e:
            if e.code in (400, 413, 414, 431) and len(subset) > 40:
                half = len(subset) // 2
                print(f'    … text= が長すぎたため分割（HTTP {e.code}、{len(subset)}字 → '
                      f'{half}字 + {len(subset) - half}字）')
                return request_faces(family, wght, subset[:half], True) + request_faces(
                    family, wght, subset[half:], True
                )
            raise

        out: list[dict[str, str | None]] = []
        for face in re.findall(r'@font-face\s*\{(.*?)\}', css, re.S):
            weight_m = re.search(r'font-weight:\s*([^;]+);', face)
            src_m = re.search(r'url\((https?://[^)]+)\)', face)
            range_m = re.search(r'unicode-range:\s*([^;]+);', face)
            if not src_m:
                continue
            out.append({
                'weight': weight_m.group(1).strip() if weight_m else '400',
                'src': src_m.group(1),
                'range': range_m.group(1).strip() if range_m else (
                    unicode_range(subset) if split else None
                ),
            })
        return out

    for family, wght in FAMILIES:
        try:
            faces = request_faces(family, wght, sorted(chars))
        except urllib.error.HTTPError as e:
            print(f'  ✗ {family}: HTTP {e.code} で取得できませんでした。')
            return 1
        except urllib.error.URLError as e:
            print(f'  ✗ {family}: 取得できませんでした（{getattr(e, "reason", e)}）。'
                  f' ネットワークを確認してください。')
            return 1

        if not faces:
            print(f'  ✗ {family}: @font-face が返ってきませんでした。書体名を確認してください。')
            return 1

        seen: dict[str, int] = {}
        for face in faces:
            weight = str(face['weight'])
            idx = seen.get(weight, 0)
            seen[weight] = idx + 1
            # 同じウェイトが複数返るのは分割された場合。その時だけ連番を付ける
            same = sum(1 for f in faces if f['weight'] == weight)
            suffix = '' if same == 1 else f'-{idx + 1}'
            name = f'{slug(family)}-{slug(weight)}{suffix}.woff2'
            body = fetch(str(face['src']))
            downloaded.append((name, body))
            ur = f'  unicode-range: {face["range"]};\n' if face['range'] else ''
            css_blocks.append(
                '@font-face {\n'
                f"  font-family: '{family}';\n"
                '  font-style: normal;\n'
                f'  font-weight: {weight};\n'
                '  font-display: swap;\n'
                f"  src: url('/fonts/{name}') format('woff2');\n"
                f'{ur}'
                '}\n'
            )
            print(f'  ✓ {family:22} weight {weight:9} → {name:36} {len(body) / 1024:7.1f} KB')

    after_bytes = sum(len(b) for _, b in downloaded)
    header = (
        '/* 自動生成: scripts/subset-fonts.py --apply\n'
        ' *\n'
        ' * Google Fonts CSS API の text= を使い、このサイトに出る文字だけを含む woff2 を\n'
        ' * 書体×ウェイトごとに1ファイルだけ取得している。\n'
        ' * 本文に新しい漢字を追加したらこのスクリプトを再実行すること\n'
        ' * （サブセットに無い文字はフォールバック書体で表示される）。\n'
        ' */\n\n'
    )
    new_css = header + '\n'.join(css_blocks)

    print()
    print(f'結果: {len(downloaded)} ファイル / {after_bytes / 1024 / 1024:.2f} MB'
          f' / CSS {len(new_css.encode("utf-8")) / 1024:.1f} KB')
    if before_bytes:
        print(f'削減: フォント {(1 - after_bytes / before_bytes) * 100:.1f}% 減')

    if not args.apply:
        print('\n--apply を付けると public/fonts.css と public/fonts/ を差し替えます（今回は変更していません）')
        return 0

    # 差し替え: 古いサブセットを消してから書き込む
    if FONTS_DIR.exists():
        shutil.rmtree(FONTS_DIR)
    FONTS_DIR.mkdir(parents=True)
    for name, body in downloaded:
        (FONTS_DIR / name).write_bytes(body)
    FONTS_CSS.write_text(new_css, encoding='utf-8')
    print(f'\n差し替えました: {FONTS_CSS.relative_to(ROOT)} / {FONTS_DIR.relative_to(ROOT)}')
    print('この後 `pnpm build` を実行し、日本語が正しく表示されることをブラウザで確認してください。')
    return 0


if __name__ == '__main__':
    sys.exit(main())
