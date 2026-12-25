/**
 * 戦いの中で言うこと。言葉のすべてと、いつ言うか。描画は知らないので、check:karu が、結末までに全部を1度ずつ言えるかを調べる。
 * 決まり: 戦いの中で言うもの（SPOKEN）は、必ず1度は出し、2度は出さない（保存の said）。きっかけは強化で進んだ量で、時間だけでは進まない。
 * 目覚める前（AWAKE より前の姿）は、まだただの人なので、ほとんどを頭の横のつぶやきで出す。目覚めてからは、大きく映してよい。
 * 熱い言葉は技に乗せて短く。雑談は小さく、間を空けて。改行は行（縦書きなら列）の変わり目。
 */
import type { Sim } from './sim';

/** 種類。CHAT のほかは、シェーダーと同じ番号 */
export const ASK = 0, REPLY = 1, NATURE = 2, DREAD = 3, WISH = 4, CHAT = 5;
/** 目覚める姿。ここから先は、答えも大きく映す */
export const AWAKE = 4;
/** 大きく映さず、つぶやきにする印。文の頭に付ける */
const LOW = '~';
/** 問いと答え。戦いの中の問いは、群れの言葉と同じ、読めない字で青く映す。最初（問いは無い）と最後の組は、始まりと終わりに mind.ts が出す */
export const CARDS: [ask: string, reply: string][] = [
  ['', '今...\n行くぞ...'], ['なぜ一人だけ\n生きている', '~……おれが\n聞きたい'], ['この力は\n何だ', '~呪いだ\nそれでいい'], ['いくつ喰った', '~数える気はない'],
  ['彼女は\nまだ彼女か', '~……\n確かめに行く'], ['魂は\nうまいか', '~味はしない'], ['憎いか', '憎い\nだから歩ける'], ['魔王は\nまだか', '~近い\n鐘が聞こえる'],
  ['おまえはもう\n人ではない', 'それが\nどうした'], ['なぜ\n誰もいない', 'みんな死んだ\nおれの前で'], ['死んだ仲間が\n見ているぞ', '見ていろ\nすぐに終わる'], ['悪魔が悪魔を\n裁いていいか', '裁く\n迷わない'],
  ['呪いに\n喰われるぞ', '先に\nおれが喰う'], ['おれは\n何を殺した', '昨日までの\nおれだ'], ['人か魔か', 'どちらでもいい\n隣にいられるなら'], ['すべて従えた\n満足か', '一人足りない'],
  ['ここが底か', '底など\nなかった'], ['角のある女を\nまだ愛せるか', '角なら\nおれにもある'], ['魔王を倒して\nどうする', '連れて帰る'], ['帰る家は\nもうないぞ', '建てる'],
  ['憎しみが消えたら\n何が残る', 'はじめから\n一つしかない'], ['あの目は...', '俺だ...'],
];
/** 姿ごとの、問いの始まりの番号 */
const FROM = [0, 2, 4, 6, 8, 10, 14, 15, 16, 18, 21, 22];
/** 技の本性。その技を放った瞬間に出す */
export const NATURES: string[][] = [
  ['~まだ足りない', '~浅い', '~手がしびれた', '~……浮いたな\nおれがやったのか', '……できた'], ['~逃がすか', '~みんなの剣だ\n借りるぞ', '~足もとだ', '~耳が\nきんとする', 'もっとだ'], ['~速すぎて\n自分でも見えない', '~……行きすぎた', '~月の形に斬れた', '喰われる前に\n喰う', 'おれに\n触るな'],
  ['~重い\nちょうどいい', '~通りが坂になった', '折れるものか', '~この町にはもう\n誰もいない', '全部背負う'], ['足りない', '逃がさない', 'おれを見ろ', 'どけ', 'これが\nおれだ'], ['どれも\n同じ顔だ', '道をあけろ', '名は\nもう書いた', '静かだ', 'また\nおまえたちか'],
  ['底を\n見てこい', '悪でいい', 'この手で\n抱けるのか', '噛み砕け', 'もう隠さない'], ['届かぬものは\nない', '黙れ', '……寒い', '誰もいない', 'おれが王だ'], ['高さは\n何もくれない', '羽など\nくれてやる', '見るな', '裁くのは\nおれだ', '罰なら\nあとで受ける'],
  ['全部\nこっちへ来い', '引き返せ', '朝は\nおれが返す', '落ちろ', 'もう届く'], ['暗くていい\n灯がある', '静かに\n眠れ', 'この一瞬が\n欲しかった', 'その向こうに\nいるのか', 'もう離さない'],
];
/** 群れの言葉。画面には読めない字（tongue.ts）で映すので、意味は伝わらない。目覚めてからは、怯えている。姿ごと */
export const DREADS: string[][] = [
  ['一人で来たぞ\n喰っていいか'], ['また来たぞ\nあいつだ'], ['竜か\nいや竜の骨だ'], ['重い音がする\n近い'], ['狼だ', '赤い目の\n狼がいる'], ['足音がしない\nどこだ', 'もう\n斬られている'], ['角がある\n仲間か', '仲間ではない'], ['目を合わせるな', '王が替わった'], ['上だ', '空から来るぞ'], ['門を閉めろ', 'あれは星か\nいや 歩いている'], ['陛下だ\nなぜ外にいる', '陛下が\n二人いる'],
];
/** 大きな相手（data.ts の BOSSES の順）が、はじめて倒れるときの最後の言葉。これも読めない字で映し、姿見の通り名にも添える */
export const WISHES = ['あの夜の\n生き残りか', '飛べぬ翼は\n重かった', '空はもう\n閉じている', '腹の中で\nまだ鳴っている', '鍵は初めから\nかかっていない', '右は\nおまえにやる', '脱いでも脱いでも\n私だった', 'おまえの終わりも\n見えている', 'これで\n晴れる', 'やっと\n声が出た', '次は\nおまえが着ろ', '舟賃は\nいらない', '雨漏りは\n直しておいた', 'どれが顔か\n忘れた', '熱くて\n手放せなかった', 'やっと\n眠れる', '強いものに\n倒されたかった', '月は\n甘くなかった', '火は\nおまえが持て', '最後まで\n似なかった', '終わりの鐘を\n鳴らせ', '止まると\n静かだな', 'こんなに\n軽いのか', '厚みのあるやつは\n嫌いだ', 'ここまで来たのは\nおまえが二番目だ', '壁の向こうには\n何があった', '外は\n明るいか', 'その目は\n私の目だ'];
/** 雑談。姿ごと。戦いながら、ふと漏らすこと */
export const CHATS: string[][] = [
  ['魂が触れると\n冷たいのに体が熱くなる', '団長の声が\nまだ耳に残っている', '灯は消さない...'],
  ['大剣は団長のものだ\nようやく持てた', '腹が減らない\nいつからだ', 'この赤が好きだと\n言っていた'],
  ['竜の骨が\n勝手に体に合っていく', '魂は場所で色が違う', '鴉が一羽\nずっとついてくる'],
  ['この鎧は\nもう脱げない', '重いほうが\n考えずにすむ', '灯の油が減らない\n誰が足しているんだ', '石畳がまた割れた\n団長に叱られる'],
  ['三つ先の通りで\n悪魔が震えている', '影が先に走っていく\n急いでいるのはおれも同じだ', '月を見ると\n吠えたくなる', '爪が伸びた\n手はつなげるだろうか'],
  ['鎧の中が空になった\n痛む所がなくて助かる', '足音がしない\n騎士団では叱られた歩き方だ', '魂はどこへ入っていくのだろう\n中は空のはずだ', '寒くはない\n灯がある'],
  ['翼が片方しかない\nもう片方は要らない', '角が門につかえた\n門のほうを壊した', '剣が脈を打っている\nおれの心臓はどこだ', 'この顔を見たら\nあいつは笑うだろうか', '悪魔の言葉がわかるようになった\n命乞いばかりだ'],
  ['剣が四本浮いている\n仲間の剣に似ている', '玉座は硬い\n隣が空いている', '伏せろと言うと全員伏せた\nつまらない', '王と呼ばれても\n探し物は一つだけだ'],
  ['光輪がまぶしい\n灯のほうがいい', '羽がよく抜ける\n白いのは取っておく', '落ちるのは速かった\n迎えに行くにはちょうどいい', '飛ぶための翼ではない\nお前を包むためのものだ'],
  ['星は熱いと聞いていた\nおれのほうが熱い', '胸の中で星が流れた\n願いごとは一つしかない', 'ずいぶん遠くへ来た\n帰り道は覚えている', '婚礼の鐘が鳴っている\n止めに行く', '銀河が渦を巻いている\nあいつにも見せたい'],
  ['輪郭だけになった\nそれでも手は覚えている', 'あの夜と同じ匂いがする', '我が覇道...'],
];
/** 着いた所での雑談（data.ts の PLACES の順） */
export const STREET = ['知っている通りだ\nよく二人で歩いた', '静かだ\n鐘つきの爺さんはどうした', '水の底なのに息ができる\nもう人ではないらしい', '落としたものが\n空へ落ちていった', 'この角は\nさっきも曲がった', '朝の光だ\n……目が痛い', '祭りの匂いだ\n花嫁は泣いていないか', '寝息が聞こえる\nよく知っている寝息だ', '星にも\nつまずく石がある', '悪魔の背が全部同じだ\n見わたしやすい', '踏むたびに揺れる\n生きているのか', '城が見えた\n回り道はしない', '重い\n昨日のおれなら潰れていた', '横を向いたら\n消えそうだ', '骨が鳴る\nここまで来た奴がいたのか', 'よもや我にとっては...', '斬る前に倒れている\n名前を呼ばれた気がした', 'この奥だ'];

export interface Say { kind: number; text: string; id: string; /** 本性の、技の姿 */ form: number; /** 問いのあとに続ける答え */ reply?: string }
/** 姿ごとに、技に乗せないものを、種類が続かないように並べる */
const ORDER: Say[][] = CHATS.map((chats, f) => {
  const l: [number, Say][] = [], put = (n: number, i: number, off: number, s: Omit<Say, 'form'>) => l.push([(i + off) / n, { ...s, form: f }]);
  const cards = CARDS.map((c, i) => [c, i] as const).filter(([, i]) => i && i < CARDS.length - 1 && i >= FROM[f] && i < FROM[f + 1]);
  cards.forEach(([[ask, reply], i], n) => put(cards.length, n, 0.5, { kind: ASK, text: ask, reply, id: `q${i}` })); DREADS[f].forEach((text, i) => put(DREADS[f].length, i, 0.62, { kind: DREAD, text, id: `d${f}.${i}` })); chats.forEach((text, i) => put(chats.length, i, 0.3, { kind: CHAT, text, id: `c${f}.${i}` }));
  return l.sort((a, b) => a[0] - b[0]).map((v) => v[1]);
});
/** 戦いの中で言うもの。通しで約20分なので、物語に要るものだけに絞る。残りは、姿見で読める（kept） */
const SPOKEN = new Set('q1 q3 q4 q6 q7 q8 q12 q14 q15 q16 q17 q18 q19 q20 c0.1 c1.0 c1.1 c2.0 c3.0 c3.3 c4.0 c4.3 c5.0 c5.3 c6.3 c6.4 c7.0 c7.1 c8.2 c8.3 c9.2 c9.3 c10.0 c10.1 c10.2 p0 p1 p2 p5 p6 p7 p11 p17 n0.4 n1.4 n2.3 n3.2 n4.4 n5.3 n6.2 n7.4 n8.3 n9.2 n10.4 d4.1 d6.1 d7.1 d8.1 d10.1'.split(' '));
/** つぶやきにするものは、雑談として出す */
export const lowly = (text: string) => text.startsWith(LOW), plain = (text: string) => (lowly(text) ? text.slice(LOW.length) : text);
const nature = (k: number, j: number): Say => ({ kind: lowly(NATURES[k][j]) ? CHAT : NATURE, text: plain(NATURES[k][j]), id: `n${k}.${j}`, form: k }), street = (i: number): Say => ({ kind: CHAT, text: STREET[i], id: `p${i}`, form: 0 });
/** 言葉の全部の印 */
const everyLine = (): string[] => [...ORDER.flat().map((v) => v.id), ...NATURES.flatMap((l, k) => l.map((_, j) => `n${k}.${j}`)), ...STREET.map((_, i) => `p${i}`), ...WISHES.map((_, i) => `w${i}`)];

/** 戦いの中で出す言葉の印 */
export const allLines = (): string[] => everyLine().filter((id) => SPOKEN.has(id) || id.startsWith('w'));
/** 口に出さなかった言葉。いまの姿・着いた所までのぶん（姿見に並べる） */
export const kept = (form: number, at: number): string[] => [...ORDER.slice(0, form + 1).flat().filter((v) => !SPOKEN.has(v.id) && v.kind !== DREAD).map((v) => (v.reply ? plain(v.reply) : v.text)), ...NATURES.slice(0, form + 1).flatMap((l, k) => l.map((_, j) => nature(k, j))).filter((v) => !SPOKEN.has(v.id)).map((v) => v.text), ...STREET.slice(0, at + 1).filter((_, i) => !SPOKEN.has(`p${i}`))].map((t) => t.replace(/\n/g, ' '));

/** 次に何を言うか。返したものは、言ったことにする */
export function createTalk(sim: Sim) {
  const s = sim.save, fresh = (v: Say) => SPOKEN.has(v.id) && !s.said.includes(v.id); let last = s.time;
  const say = (v: Say): Say => { sim.once(v.id); last = s.time; return v; };
  return {
    /** 技を放った。まだ言っていない本性があれば */
    cast(k: number, j: number): Say | null { if (j > 4 || k > sim.form || s.time - last < 9) return null; const v = nature(k, j); return fresh(v) ? say(v) : null; },
    /** ほかのこと。着いた所の雑談 → 前の姿で言い残したこと → いまの姿の順。いまの姿のものは、月の進みに合わせて散らす */
    next(): Say | null {
      const wait = s.time - last, f = sim.form, at = sim.place(); if (wait < 11) return null;
      const left = [...ORDER.slice(0, f).flat(), ...NATURES.slice(0, f).flatMap((l, k) => l.map((_, j) => nature(k, j))), ...STREET.slice(0, at).map((_, i) => street(i))].filter(fresh), rush = left.length > 2; // 早く進む人には、言い残しが増えるほど間を詰める
      if (!rush && wait < 14) return null; if (fresh(street(at))) return say(street(at)); if (!rush && wait < 16) return null; if (left.length) return say(left[0]);
      const l = ORDER[f].filter(fresh), done = ORDER[f].length - l.length; return l.length && (f === ORDER.length - 1 ? wait > 18 : sim.reach() >= (done + 0.4) / ORDER[f].length) ? say(l[0]) : null;
    },
    /** ほかの所で言葉が出た。続けて言わない */
    hush() { last = Math.max(last, s.time - 6); },
  };
}
