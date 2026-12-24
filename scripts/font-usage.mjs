// どの書体・太さで、どの文字が画面に出ているかを調べて JSON で出す（subset-fonts.py が使う）。
//
//   node scripts/font-usage.mjs < 動的な文言.json
//
// 標準入力には、スクリプトがあとから入れる文言を { セレクタ: 文字列 } で渡す（その要素の書体で数える）。
// 出力は { "Zen Old Mincho|700": "使っている文字", … }。先に `pnpm build` しておくこと。
import { readFileSync } from 'node:fs';
import { withChrome } from './chrome.mjs';

const dynamic = readFileSync(0, 'utf8').trim() || '{}';
const collect = `(() => {
  for (const [selector, text] of Object.entries(${dynamic})) for (const el of document.querySelectorAll(selector)) el.textContent = text;
  const out = {};
  const add = (style, text) => {
    const key = style.fontFamily.split(',')[0].replace(/["']/g, '').trim() + '|' + style.fontWeight;
    out[key] = [...new Set((out[key] ?? '') + text)].join('');
  };
  const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (nodes.nextNode()) {
    const el = nodes.currentNode.parentElement;
    if (el && !el.closest('script, style, noscript, template')) add(getComputedStyle(el), nodes.currentNode.data.replace(/[ \\t\\r\\n]+/g, ' '));
  }
  for (const el of document.body.querySelectorAll('*')) for (const pseudo of ['::before', '::after']) {
    const style = getComputedStyle(el, pseudo);
    const text = style.content.match(/^"(.*)"$/s);
    if (text) add(style, text[1]);
  }
  return out;
})()`;

const total = {};
await withChrome(async ({ open, run }) => {
  for (const url of ['/', '/404.html']) for (const width of [1440, 390]) {
    await open(url, width, 900);
    for (const [key, text] of Object.entries(await run(collect))) total[key] = [...new Set((total[key] ?? '') + text)].sort().join('');
  }
});
console.log(JSON.stringify(total));
