#!/usr/bin/env python3
"""サイトに実際に出る文字だけを含むフォントを作り直す。

書体×太さごとに2ファイルに分ける。

    zen-old-mincho-700.woff2        … その書体・太さで、いま画面に出ている文字
    zen-old-mincho-700-more.woff2   … 残り（かな・記号・ほかの箇所で使う漢字）

どちらにも unicode-range を付けるので、ブラウザは2つ目を「1つ目に無い文字が出たとき」だけ
取りに行く。本文を少し直しただけなら表示は崩れず、作り直すまで転送量が増えるだけで済む。

取得には Google Fonts CSS API の `text=` を使う（送るのは文字だけ）。
fontTools は不要（Python 標準ライブラリのみ）。どの書体で何の文字が出ているかは
scripts/font-usage.mjs が、ビルド済みのページを手元の Chrome で開いて調べる。

使い方
------
    python3 scripts/subset-fonts.py --check    # 足りない漢字がないかだけ調べる（通信しない）
    python3 scripts/subset-fonts.py --apply    # 作り直す（先に pnpm build。要ネットワーク・Chrome）

--apply は古いファイルを削除してから書き込む。git で差分を確認できる状態で実行すること。
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FONTS_DIR = ROOT / 'public' / 'fonts'
FONTS_CSS = ROOT / 'src' / 'styles' / 'fonts.css'

# 取得する書体と太さ。マークアップが実際に要求する組み合わせだけを並べる。
#   Zen Kaku Gothic New … 本文（400）とボタン・nav（700）
#   Zen Old Mincho      … 見出し（700）と、最後の章の題（900）
FAMILIES: dict[str, list[int]] = {
    'Zen Kaku Gothic New': [400, 700],
    'Zen Old Mincho': [700, 900],
}

# woff2 を返させるために必要（古い UA だと ttf が返る）
UA = (
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
    '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
)

SRC = ROOT / 'src'

# 文字を収集する対象。画面に出る文字列が含まれるファイル
SOURCES = [
    SRC / 'pages' / 'index.astro',
    SRC / 'pages' / '404.astro',
    SRC / 'data' / 'site.ts',
    SRC / 'components' / 'Header.astro',
    SRC / 'components' / 'Footer.astro',
    SRC / 'components' / 'Brand.astro',
    SRC / 'layouts' / 'Base.astro',
]

# 404 の奥の「海図の外」の文章。開いた人だけが使うので、出てくる書体の -more にだけ入れる
# （全部に入れると、1回に頼める文字数を超える）
STORY = SRC / 'lib' / 'depths' / 'story.ts'
STORY_FACES = {('Zen Kaku Gothic New', 400), ('Zen Old Mincho', 700)}

# スクリプトがあとから入れる文言: (ファイル, 取り出す正規表現, 入れる先の要素)。
# 要素は「どの書体で出るか」を調べるのに使う
NOTIFY = r"notify\('([^']*)'"
DYNAMIC: list[tuple[Path, str, str]] = [
    (SRC / 'lib' / 'ui-chrome.ts', r"badge\.textContent = '([^']*)'", '[data-copy-badge]'),
    (SRC / 'lib' / 'stage' / 'scene.ts', NOTIFY, '[data-stage-toast]'),
    (SRC / 'lib' / 'stage' / 'play.ts', NOTIFY, '[data-stage-toast]'),
    (SRC / 'lib' / 'stage' / 'sky.ts', r"'([^']*)'|`([^`]*)`", '[data-star-name]'),  # 星座の名前と旅の時刻
]

# どのファイルにも必ず入れる文字（数字はカウントアップで 0〜9 のすべてが出る）
ALWAYS = ' 0123456789'


def strip_comments(src: str) -> str:
    """コメントを落とす。コメント中の漢字まで含めると無駄に大きくなるため。"""
    src = re.sub(r'/\*.*?\*/', ' ', src, flags=re.S)      # /* ... */
    src = re.sub(r'<!--.*?-->', ' ', src, flags=re.S)      # <!-- ... -->
    src = re.sub(r'(?m)(^|\s)//.*$', ' ', src)             # // ...
    return src


def dynamic_texts() -> dict[str, str]:
    """あとから入る文言を、入れる先の要素ごとにまとめる。"""
    out: dict[str, str] = {}
    for path, pattern, selector in DYNAMIC:
        found = re.findall(pattern, strip_comments(path.read_text(encoding='utf-8')))
        out[selector] = out.get(selector, '') + ''.join(''.join(m) for m in found)
    return out


def collect_chars() -> set[str]:
    """サイトに出る文字を集める。

    かな・全角記号・ASCII は「後から本文を書き換えても足りなくならない」ように
    範囲まるごと含める。漢字だけはソースに出現するものに限る。
    """
    chars: set[str] = set()
    for start, end in [(0x20, 0x7E), (0x3000, 0x303F), (0x3040, 0x309F), (0x30A0, 0x30FF)]:
        chars.update(chr(c) for c in range(start, end + 1))
    for path in SOURCES:
        chars.update(strip_comments(path.read_text(encoding='utf-8')))
    for text in dynamic_texts().values():
        chars.update(text)
    css = (SRC / 'styles' / 'global.css').read_text(encoding='utf-8')
    chars.update(''.join(re.findall(r"content:\s*'([^']*)'", css)))
    return {c for c in chars if c.isprintable()}


def story_chars(face: tuple[str, int]) -> set[str]:
    if face not in STORY_FACES:
        return set()
    return {c for c in strip_comments(STORY.read_text(encoding='utf-8')) if c.isprintable()}


def pick_weight(weights: list[int], want: int) -> int:
    """CSS の書体選びと同じ規則で、want に使われる太さを返す。"""
    heavier = [w for w in weights if w >= want]
    lighter = [w for w in reversed(weights) if w <= want]
    order = heavier + lighter if want > 500 else lighter + heavier
    return order[0]


def measure_usage() -> dict[tuple[str, int], set[str]]:
    """書体×太さごとに、いま画面に出ている文字を返す。"""
    run = subprocess.run(
        ['node', str(ROOT / 'scripts' / 'font-usage.mjs')],
        input=json.dumps(dynamic_texts(), ensure_ascii=False), capture_output=True, text=True, timeout=120,
    )
    if run.returncode:
        raise SystemExit(f'文字の集計に失敗しました。先に pnpm build を実行してください。\n{run.stderr.strip()}')
    out: dict[tuple[str, int], set[str]] = {}
    for key, text in json.loads(run.stdout).items():
        family, weight = key.split('|')
        if family in FAMILIES:
            out.setdefault((family, pick_weight(FAMILIES[family], int(weight))), set(ALWAYS)).update(text)
    return out


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=60) as res:
        return res.read()


def parse_range(text: str) -> set[int]:
    """CSS の unicode-range を文字番号の集合にする。"""
    codes: set[int] = set()
    for part in text.split(','):
        lo, _, hi = part.strip()[2:].partition('-')
        codes.update(range(int(lo, 16), int(hi or lo, 16) + 1))
    return codes


def format_range(codes: set[int]) -> str:
    """文字番号の集合を、連続部分をまとめた unicode-range にする。"""
    runs: list[list[int]] = []
    for c in sorted(codes):
        if runs and c == runs[-1][1] + 1:
            runs[-1][1] = c
        else:
            runs.append([c, c])
    return ', '.join(f'U+{a:x}' if a == b else f'U+{a:x}-{b:x}' for a, b in runs)


def request_face(family: str, weight: int, chars: set[str]) -> tuple[bytes, str]:
    """chars だけを含む woff2 と、その unicode-range を返す。"""
    css = fetch(
        'https://fonts.googleapis.com/css2?family=' + urllib.parse.quote(family.replace(' ', '+'), safe='+')
        + f':wght@{weight}&display=swap&text=' + urllib.parse.quote(''.join(sorted(chars)), safe='')
    ).decode('utf-8')
    faces = re.findall(r'@font-face\s*\{(.*?)\}', css, re.S)
    if len(faces) != 1:
        raise SystemExit(f'{family} {weight}: @font-face が {len(faces)} 個返ってきました（1個のはず）')
    # text= で返る src は拡張子の無い URL（https://fonts.gstatic.com/l/font?kit=…）
    src = re.search(r'url\((https://[^)]+)\)', faces[0])
    span = re.search(r'unicode-range:\s*([^;]+);', faces[0])
    if not src or not span:
        raise SystemExit(f'{family} {weight}: 返ってきた CSS を読めませんでした')
    # 頼んでいない仮名（濁点を外した形など）も範囲に入って返るので、頼んだ文字だけに絞る。
    # 絞らないと2つのファイルの範囲が重なり、両方を読み込んでしまう
    return fetch(src.group(1)), format_range(parse_range(span.group(1)) & {ord(c) for c in chars})


def slug(name: str) -> str:
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def missing_chars(chars: set[str]) -> dict[str, str]:
    """いまのフォントに無い漢字を、書体×太さごとに返す（unicode-range と突き合わせるだけ）。"""
    have: dict[str, set[int]] = {}
    for face in re.findall(r'@font-face\s*\{(.*?)\}', FONTS_CSS.read_text(encoding='utf-8'), re.S):
        family, weight, ranges = (re.search(p, face) for p in (
            r"font-family:\s*'([^']+)'", r'font-weight:\s*([^;]+);', r'unicode-range:\s*([^;]+);'))
        codes = have.setdefault(f'{family.group(1)} {weight.group(1)}', set())
        codes.update(parse_range(ranges.group(1)))
    lack: dict[str, str] = {}
    for face, codes in have.items():
        family, weight = face.rsplit(' ', 1)
        need = chars | story_chars((family, int(weight)))
        lack[face] = ''.join(sorted(c for c in need if ord(c) >= 0x4E00 and ord(c) not in codes))
    return {face: text for face, text in lack.items() if text}


HEADER = """/* 自動生成: scripts/subset-fonts.py --apply
 *
 * 書体×太さごとに「いま画面に出ている文字」と「残り（-more）」の2ファイルに分けてある。
 * -more は、1つ目に無い文字が出たときだけブラウザが取りに行く。
 * 本文に新しい漢字を追加したらスクリプトを再実行すること。
 */

"""


def main() -> int:
    ap = argparse.ArgumentParser()
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument('--apply', action='store_true', help='src/styles/fonts.css と public/fonts/ を作り直す')
    mode.add_argument('--check', action='store_true', help='足りない漢字がないかだけ調べる（通信しない）')
    args = ap.parse_args()

    chars = collect_chars()
    if args.check:
        lack = missing_chars(chars)
        for face, missing in lack.items():
            print(f'  ✗ {face}: {missing}')
        print('足りない漢字があります。--apply で作り直してください。' if lack else '足りない漢字はありません。')
        return 1 if lack else 0

    usage = measure_usage()
    files: dict[str, bytes] = {}
    css: list[str] = []
    for family, weights in FAMILIES.items():
        for weight in weights:
            used = usage.get((family, weight), set(ALWAYS))
            for suffix, subset in (('', used), ('-more', (chars | story_chars((family, weight))) - used)):
                name = f'{slug(family)}-{weight}{suffix}.woff2'
                files[name], span = request_face(family, weight, subset)
                css.append(
                    '@font-face {\n'
                    f"  font-family: '{family}';\n"
                    '  font-style: normal;\n'
                    f'  font-weight: {weight};\n'
                    '  font-display: swap;\n'
                    f"  src: url('/fonts/{name}') format('woff2');\n"
                    f'  unicode-range: {span};\n'
                    '}\n'
                )
                print(f'  ✓ {name:36} {len(subset):4}字 {len(files[name]) / 1024:7.1f} KB')

    shutil.rmtree(FONTS_DIR, ignore_errors=True)
    FONTS_DIR.mkdir(parents=True)
    for name, body in files.items():
        (FONTS_DIR / name).write_bytes(body)
    FONTS_CSS.write_text(HEADER + '\n'.join(css), encoding='utf-8')
    first = sum(len(b) for n, b in files.items() if '-more' not in n)
    print(f'ふだん読み込む分 {first / 1024:.0f} KB / 全体 {sum(map(len, files.values())) / 1024:.0f} KB')
    return 0


if __name__ == '__main__':
    sys.exit(main())
