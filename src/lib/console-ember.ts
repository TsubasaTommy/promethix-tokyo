/**
 * 開発者ツールを開いた人にだけ見える、コンソールの小さな炎と挨拶。
 */

import { company } from '@/data/site';

const FLAME = [
  '            .',
  '           ( )',
  '          (   )',
  '         ( ( ) )',
  '        (  ) (  )',
  '         \\  \'  /',
  '      ~~~~\'---\'~~~~',
].join('\n');

export function greetConsole(): void {
  console.log(`%c${FLAME}`, 'color:#ff8a3d;font-family:monospace;line-height:1.15;font-size:12px');
  console.log('%cPromethix LLC — 技術力をあなたへ。', 'color:#ffd58a;font-size:14px;font-weight:bold');
  console.log(
    [
      '背面の炎は、WebGPU のコンピュートシェーダーで毎フレーム解いている 3D の流体シミュレーションです（ライブラリなし）。',
      '火の核を長押しすると火を受け取れます。お問い合わせのボタンまで運んでみてください。',
      `ご相談はこちらへ: ${company.email}`,
    ].join('\n')
  );
}
