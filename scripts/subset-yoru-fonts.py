#!/usr/bin/env python3
"""『名を刈る夜』（/yoru と /karu）だけで使うフォントを作る。会社サイトのフォント（subset-fonts.py）とは別に持つ。

    python3 scripts/subset-yoru-fonts.py --check    # 足りない文字がないかだけ調べる（通信しない）
    python3 scripts/subset-yoru-fonts.py --apply    # 作り直す（要ネットワーク。Google Fonts に送るのは文字だけ）
"""
import importlib.util
import re
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location('subset_fonts', Path(__file__).with_name('subset-fonts.py'))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)

OUT = base.ROOT / 'public' / 'yoru' / 'fonts'
CSS = base.SRC / 'styles' / 'yoru-fonts.css'
NAMES = ('data.ts', 'index.ts', 'sim.ts', 'format.ts', 'tree.ts', 'deck.ts', 'feel.ts', 'rites.ts', 'bowl.ts', 'movie.ts', 'grain.ts', 'omens.ts', 'mirror.ts', 'chiefs.ts', 'husks.ts', 'ways.ts', 'whisper.ts', 'mind.ts', 'lines.ts', 'menu.ts')
# ファイルの後ろに付ける名前 → 文字を集める所。-karu には、/yoru の側に無い文字だけを入れる（一度に頼める文字数に上限があるため）
SOURCES = {page: [base.SRC / 'pages' / f'{page}.astro', *(base.SRC / 'lib' / page / n for n in NAMES if (base.SRC / 'lib' / page / n).exists())] for page in ('yoru', 'karu')}
FACES = [('Zen Old Mincho', 700), ('Zen Old Mincho', 900), ('Zen Kaku Gothic New', 400)]


def collect() -> dict[str, set[str]]:
    seen = {chr(c) for a, b in ((0x20, 0x7E), (0x3000, 0x30FF)) for c in range(a, b + 1)}
    sets: dict[str, set[str]] = {}
    for i, (page, files) in enumerate(SOURCES.items()):
        chars = set(seen) if i == 0 else set()
        for p in files:
            chars |= set(base.strip_comments(p.read_text(encoding='utf-8')))
        sets['' if i == 0 else f'-{page}'] = {c for c in chars if c.isprintable()} - (set() if i == 0 else seen)
        seen |= chars
    return sets


def main() -> int:
    sets = collect()
    if '--apply' in sys.argv:
        OUT.mkdir(parents=True, exist_ok=True)
        css = ['/* 自動生成: scripts/subset-yoru-fonts.py --apply */']
        for family, weight in FACES:
            for tail, chars in sets.items():
                body, span = base.request_face(family, weight, chars)
                name = f'{base.slug(family)}-{weight}{tail}.woff2'
                (OUT / name).write_bytes(body)
                css.append(f"@font-face {{ font-family: '{family}'; font-weight: {weight}; font-display: swap; src: url('/yoru/fonts/{name}') format('woff2'); unicode-range: {span}; }}")
                print(f'  ✓ {name} {len(body) // 1024} KB')
        CSS.write_text('\n'.join(css) + '\n', encoding='utf-8')
    have = set().union(*(base.parse_range(m) for m in re.findall(r'unicode-range: ([^;]+);', CSS.read_text(encoding='utf-8'))))
    lack = ''.join(sorted(c for c in set().union(*sets.values()) if ord(c) >= 0x4E00 and ord(c) not in have))
    print(f'足りない漢字: {lack}' if lack else '足りない漢字はありません。')
    return 1 if lack else 0


if __name__ == '__main__':
    sys.exit(main())
