/** 手応え。名を斬る・薙いだ数・技の名乗り・大技の帯・飛び散る火の粉。どれも DOM だけで動き、進み方には触れない */
import { after, cancel } from './clock';
import type { Word } from './data';
import type { Span } from './ways';
export const ruby = ([t, r]: Word) => (!r ? t : `<ruby>${t}<rt>${r}</rt></ruby>`);
const OUT = 'cubic-bezier(.16,.9,.24,1)', SLAM = 'cubic-bezier(.1,.9,.2,1)';

/** 斜めに斬る。el の中身を上下2枚に分け、斬り筋が走ったあと、ずれて落ちる。終わりまでのミリ秒を返す */
export function sever(el: HTMLElement, calm: boolean, wait = 260): number {
  if (calm) return void el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1500, fill: 'forwards' }), 1500;
  const html = el.innerHTML; el.innerHTML = `<span class="cut__half">${html}</span><span class="cut__half" aria-hidden="true">${html}</span><i class="cut__edge"></i>`; el.classList.add('cut');
  const [up, low, edge] = el.children as unknown as HTMLElement[], line = (x: number) => { const y = 66 - x * 0.32; return `polygon(-12% 70.5%, ${x}% ${y - 0.9}%, ${x}% ${y + 0.9}%, -12% 69.5%)`; };
  up.style.clipPath = 'polygon(-30% -60%, 130% -60%, 130% 24.4%, -30% 75.6%)'; low.style.clipPath = 'polygon(-30% 75.6%, 130% 24.4%, 130% 170%, -30% 170%)';
  edge.animate([{ clipPath: line(-10), opacity: 1 }, { clipPath: line(112), opacity: 1, offset: 0.3 }, { clipPath: line(112), opacity: 0 }], { duration: 420, delay: wait, fill: 'both', easing: 'ease-out' });
  const slide = (n: HTMLElement, x: number, y: number, r: number) => n.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${x * 0.35}px, ${y * 0.16}px)`, opacity: 1, offset: 0.16, easing: 'cubic-bezier(.6,0,.9,.5)' }, { transform: `translate(${x}px, ${y}px) rotate(${r}deg)`, opacity: 0 }], { duration: 1150, delay: wait + 200, fill: 'both', easing: SLAM });
  slide(up, 46, -26, 1.5); slide(low, -46, 74, -3); return wait + 1350;
}

/** 火の粉。x, y は画面の位置。同時に120個まで */
/** 押すと act。repeat なら、押し続けている間は、first のあと every ごとにくり返す（ミリ秒） */
export function holdable(el: HTMLElement, act: () => void, repeat = true, first = 340, every = 55) {
  el.addEventListener('click', () => act()); if (!repeat) return;
  let hold = 0; const stop = () => cancel(hold), again = () => { if (!el.matches(':active')) return; /* 止めている間に指を離したときも、ここで終わる */ act(); hold = after(every, again); };
  el.addEventListener('pointerdown', (e) => { if (e.button) return; stop(); hold = after(first, again); }); for (const n of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(n, stop);
}

let alive = 0;
export function sparks(x: number, y: number, n: number, hue = '255, 160, 70', force = 1) {
  for (let i = 0; i < n && alive < 120; i++) {
    const p = document.createElement('i'), a = -Math.PI / 2 + (Math.random() - 0.5) * 2.3, v = (50 + Math.random() * 130) * force, dx = Math.cos(a) * v, dy = Math.sin(a) * v, len = 5 + Math.random() * 12; p.className = 'spark'; p.style.cssText = `left:${x}px;top:${y}px;height:${len}px;--hue:${hue}`; document.body.append(p); alive++;
    p.animate([{ transform: `rotate(${a + 1.57}rad)`, opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${a + 1.57}rad)`, opacity: 1, offset: 0.45 }, { transform: `translate(${dx * 1.35}px, ${dy * 0.55 + 60}px) rotate(3.1rad) scale(.3)`, opacity: 0 }], { duration: 420 + Math.random() * 380, easing: 'cubic-bezier(.1,.7,.5,1)' }).onfinish = () => { p.remove(); alive--; };
  }
}

/** 何体斬ったか。数, 呼び名 */
const RANKS: [number, string][] = [[100, '百鬼斬り'], [500, '五百鬼斬り'], [1e3, '千鬼斬り'], [5e3, '五千鬼斬り'], [1e4, '一万鬼斬り'], [5e4, '五万鬼斬り'], [1e5, '十万鬼斬り'], [5e5, '五十万鬼斬り'], [1e6, '百万鬼斬り'], [1e7, '千万鬼斬り'], [1e8, '一億鬼斬り']];
export function createFeel(calm: boolean, onRank: (n: number) => void) {
  const $ = (q: string) => document.querySelector<HTMLElement>(q)!, box = $('[data-chain]'), num = $('[data-chain-n]'), rank = $('[data-chain-rank]'), calls = $('[data-calls]'), band = $('[data-band]'), fell = $('[data-fell]'), cut = $('[data-cutin]'), prize = $('[data-spoils]'), surge = $('[data-surge]'), horn = $('[data-horn]'), soar = $('[data-soar]'); let cutOff = 0, leaps: number[] = [];
  let total = 0, seen = 0, idle = 9, hit = 0, waits = 0, step = 0, ranked = 0, bandIn = 6, text = '', fellOff = 0, rebirthOff = 0, stillOff = 0, cuts: number[] = [], slash: number[] = [];
  /** 倒した相手の名を、すぐに片づける */
  const hush = () => { slash.forEach(cancel); cancel(fellOff); fell.hidden = true; };
  const reset = () => { total = seen = step = 0; idle = 9; box.classList.remove('is-on'); rank.textContent = ''; };
  return {
    reset,
    /** 毎フレーム。kills は、このフレームに薙いだ人数。hold の間は、薙がなくても数が切れない */
    frame(dt: number, kills: number, hold = false) {
      bandIn -= dt; waits -= dt; ranked -= dt; idle = kills || (hold && total) ? 0 : idle + dt; total += kills; hit += kills;
      if (idle > 2.6) { if (total) { total = seen = step = hit = 0; box.classList.remove('is-on'); } return; }
      if (total < 5) return; seen = Math.min(total, seen + Math.max(1, (total - seen) * Math.min(1, dt * 14))); const t = Math.floor(seen).toLocaleString('ja-JP');
      if (t !== text) num.textContent = text = t; box.classList.add('is-on');
      if (hit >= Math.max(4, total * 0.012) && waits <= 0) { waits = 0.13; const k = Math.min(1, 0.35 + hit / (60 + total * 0.12)); hit = 0; if (!calm) num.animate([{ transform: `scale(${1 + k * 0.3}) skewX(-7deg)`, color: '#fff' }, { transform: 'none' }], { duration: 240, easing: SLAM }); }
      let r = step; while (r < RANKS.length && total >= RANKS[r][0]) r++;
      if (r > step) { step = r; rank.textContent = RANKS[r - 1][1]; if (ranked <= 0) { ranked = 1.5; onRank(r); if (!calm) { rank.animate([{ transform: 'scale(2.1)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.3 }, { transform: 'scale(1)', opacity: 1 }], { duration: 520, easing: SLAM }); const b = num.getBoundingClientRect(); sparks(b.left + b.width * 0.5, b.bottom, 26, undefined, 1.8); } } }
    },
    /** 技の名乗り。大技は、空いていれば画面を横切る帯で出す */
    call(name: Word, heavy: boolean, hue: string, free: boolean) {
      if (heavy && free && bandIn <= 0 && !calm) {
        bandIn = 13; band.style.setProperty('--hue', hue); band.innerHTML = `<b>${ruby(name)}</b>`;
        band.animate([{ clipPath: 'polygon(0 46%, 0 46%, 0 54%, 0 54%)', opacity: 1 }, { clipPath: 'polygon(0 46%, 100% 40%, 100% 46%, 0 54%)', opacity: 1, offset: 0.09 }, { clipPath: 'polygon(0 14%, 100% 0, 100% 86%, 0 100%)', opacity: 1, offset: 0.17 }, { clipPath: 'polygon(0 14%, 100% 0, 100% 86%, 0 100%)', opacity: 1, offset: 0.8 }, { clipPath: 'polygon(0 55%, 100% 43%, 100% 44%, 0 56%)', opacity: 0 }], { duration: 1250, easing: 'ease-out', fill: 'both' });
        band.firstElementChild!.animate([{ transform: 'translateX(26vw) skewX(-8deg)' }, { transform: 'translateX(1.5vw) skewX(-8deg)', offset: 0.2 }, { transform: 'translateX(-1.5vw) skewX(-8deg)', offset: 0.8 }, { transform: 'translateX(-20vw) skewX(-8deg)' }], { duration: 1250, fill: 'both' }); return;
      }
      const n = document.createElement('p'); n.innerHTML = ruby(name); n.style.setProperty('--hue', hue); if (heavy) n.className = 'is-heavy'; calls.append(n); while (calls.children.length > 3) calls.firstElementChild!.remove();
      n.animate(calm ? [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }] : [{ opacity: 0, transform: 'translateX(70px) scale(1.25) skewX(-14deg)' }, { opacity: 1, transform: 'none', offset: 0.09 }, { opacity: 1, transform: 'translateX(-6px)', offset: 0.68 }, { opacity: 0, transform: 'translateX(-34px)' }], { duration: 1500, easing: OUT }).onfinish = () => n.remove();
    },
    /** 転生。画面が細くなり、夜の終わり方（said）が出て、言葉が一字ずつ打ち込まれ、姿が変わる瞬間に斬れる。2度目からは短く、way（0〜4）で字の置き方と入り方が変わる */
    rebirth(name: Word, said: string, coin: string, hue: string, first: boolean, way: number, /** 寄り道では、場面を先に見せ、名は後から出す */ { aside, lead, body: long, swap }: Span, /** 終わり方の文を出しておく（秒） */ stay: number) {
      hush();
      cuts.forEach(cancel); const el = $('[data-rebirth]'), ahead = lead * 1000, body = long * 1000, T = ahead + body, at = ahead + body * swap, gone = at + (first ? 4900 : 4200); el.hidden = false; el.style.setProperty('--hue', hue); el.classList.toggle('is-first', first); el.classList.toggle('is-long', aside); el.classList.add('is-still'); calls.replaceChildren(); band.getAnimations({ subtree: true }).forEach((a) => a.finish()); cancel(stillOff); stillOff = after(T - 300, () => el.classList.remove('is-still')); el.dataset.way = first ? '' : String(way);
      el.innerHTML = `<i></i><i></i><b>${[...name[0]].map((c) => `<u>${c}</u>`).join('')}</b><small>${name[1]}</small><span>${coin}</span><p>${said}</p>`; const [top, low, b, rt, gift, tale] = [...el.children] as HTMLElement[], bar = (n: HTMLElement, d: number) => n.animate([{ transform: `translateY(${d * 100}%)` }, { transform: 'none', offset: 700 / T }, { transform: 'none', offset: 1 - 600 / T }, { transform: `translateY(${d * 100}%)` }], { duration: T, easing: 'ease-in-out', fill: 'both' });
      bar(top, -1); bar(low, 1);
      tale.animate([{ opacity: 0 }, { opacity: 1, offset: 600 / (stay * 1000) }, { opacity: 1, offset: 1 - 450 / (stay * 1000) }, { opacity: 0 }], { duration: stay * 1000, delay: 250, fill: 'both' });
      if (calm) { b.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: body, delay: ahead, fill: 'both' }); rt.style.opacity = '0'; }
      else {
        const gap = first ? 420 : 240, d0 = first || aside ? at - 2300 : at - 1150; ([...b.children] as HTMLElement[]).forEach((u, i) => u.animate([{ opacity: 0, transform: first ? 'scale(4.6)' : ['scale(4.6)', 'translateY(-70vh)', `translateX(${i % 2 ? 60 : -60}vw) skewX(-20deg)`, 'scale(.1) rotate(-40deg)', 'scaleX(9)'][way] }, { opacity: 1, transform: 'scale(.94)', offset: 0.7 }, { opacity: 1, transform: 'none' }], { duration: 230, delay: d0 + i * gap, fill: 'both', easing: SLAM }));
        b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }], { duration: at - ahead, delay: ahead, fill: 'both', easing: 'linear' }); rt.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }], { duration: Math.max(300, at - d0 - gap), delay: d0 + gap, fill: 'both' });
        cuts = [after(at - 160, () => sever(b, calm, 0)), after(at + 620, () => { b.style.visibility = 'hidden'; })];
      }
      gift.animate([{ opacity: 0, transform: 'translate(-50%, 26px)' }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.1 }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.88 }, { opacity: 0, transform: 'translate(-50%, -10px)' }], { duration: first ? 4400 : 3900, delay: at + (first ? 400 : 200), fill: 'both' });
      cancel(rebirthOff); rebirthOff = after(Math.max(T, gone), () => (el.hidden = true));
    },
    /** 必殺技の切り込み。斜めの帯が開いて、赤い目の絵と技の名が走り、斬り裂かれて閉じる。sec は出しておく秒 */
    cutin(name: Word, art: string, hue: string, sec: number, /** 技の名の代わりに、悪魔の字を映す */ foreign = false) {
      cancel(cutOff); cut.hidden = false; cut.style.setProperty('--hue', hue); cut.innerHTML = `<i style="background-image:url('${art}')"></i><u></u><b${foreign ? ' class="tongue"' : ''}>${ruby(name)}</b>`; const [pic, edge, word] = [...cut.children] as HTMLElement[], T = sec * 1000, ends = { duration: T, fill: 'both' as const };
      if (calm) for (const n of [pic, edge, word]) n.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], ends);
      else {
        const thin = 'polygon(0 61%, 0 61%, 0 63%, 0 63%)', line = 'polygon(0 61%, 100% 37%, 100% 39%, 0 63%)', wide = 'polygon(0 24%, 100% 0, 100% 76%, 0 100%)';
        pic.animate([{ clipPath: thin }, { clipPath: line, offset: 0.09, easing: SLAM }, { clipPath: wide, offset: 0.2 }, { clipPath: wide, offset: 0.86, easing: 'ease-in' }, { clipPath: line, offset: 0.96 }, { clipPath: line, opacity: 0 }], ends);
        pic.animate([{ backgroundSize: '128%', backgroundPosition: '66% 50%' }, { backgroundSize: '112%', backgroundPosition: '46% 46%', offset: 0.22, easing: 'linear' }, { backgroundSize: '106%', backgroundPosition: '40% 46%' }], ends);
        edge.animate([{ opacity: 0, transform: 'scaleX(0)' }, { opacity: 1, transform: 'none', offset: 0.2 }, { opacity: 1, transform: 'none', offset: 0.86 }, { opacity: 0, transform: 'scaleY(.05)' }], ends);
        word.animate([{ opacity: 0, transform: 'translateX(46vw) skewX(-16deg)' }, { opacity: 0, transform: 'translateX(46vw) skewX(-16deg)', offset: 0.16, easing: SLAM }, { opacity: 1, transform: 'translateX(1vw) skewX(-10deg)', offset: 0.3, easing: 'linear' }, { opacity: 1, transform: 'translateX(-1.6vw) skewX(-10deg)', offset: 0.87 }, { opacity: 0, transform: 'translateX(-30vw) skewX(-24deg)' }], ends);
      }
      cutOff = after(T, () => { cut.hidden = true; cut.replaceChildren(); });
    },
    /** 連鎖でまとめて得た魂。必殺技のときは中央に大きく、小さな連鎖は右に */
    spoils(n: number, amount: string, big: boolean) {
      prize.className = `spoils${big ? '' : ' is-small'}`; prize.innerHTML = `<b>魂 ＋${amount}</b><span>${n.toLocaleString('ja-JP')}体をまとめて喰らった</span>`; prize.getAnimations().forEach((a) => a.cancel());
      prize.animate(calm ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }] : [{ opacity: 0, transform: 'scale(1.9)' }, { opacity: 1, transform: 'scale(.96)', offset: 0.09, easing: OUT }, { opacity: 1, transform: 'none', offset: 0.8 }, { opacity: 0, transform: 'translateY(-26px)' }], { duration: big ? 2600 : 1700, easing: SLAM });
      if (big && !calm) sparks(innerWidth / 2, innerHeight * 0.44, 44, '255, 90, 60', 2.4);
    },
    /** 魂の倍率。勢いが上がるたびに、大きく打ち直す。押し切られると、砕けて ×1 に戻る */
    surge(times: number, rose: boolean) {
      surge.hidden = false; surge.dataset.at = String([1, 2, 3, 5, 10, 20, 50, 100].indexOf(times)); surge.innerHTML = `<small>魂</small><b>×${times}</b>`; const b = surge.lastElementChild as HTMLElement; if (calm) return;
      b.animate(rose ? [{ transform: 'scale(2.3) skewX(-12deg)', color: '#fff' }, { transform: 'scale(.94)', offset: 0.45 }, { transform: 'none' }] : [{ transform: 'translateX(-14px) scale(1.4)', color: '#ff4632' }, { transform: 'translateX(12px)', offset: 0.2 }, { transform: 'translateX(-8px)', offset: 0.4 }, { transform: 'none' }], { duration: rose ? 420 : 700, easing: SLAM });
      if (rose && times >= 10) { const r = b.getBoundingClientRect(); sparks(r.left + r.width / 2, r.top + r.height / 2, times >= 100 ? 46 : 18, '255, 150, 60', times >= 100 ? 2.6 : 1.5); }
    },
    /** 中ボスの波が来る */
    rush(n: number) {
      horn.innerHTML = `<b>中ボス</b><em>${n}体</em>`; horn.getAnimations().forEach((a) => a.cancel());
      horn.animate(calm ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }] : [{ opacity: 0, transform: 'translate(-50%, 0) scale(3)' }, { opacity: 1, transform: 'translate(-50%, 0) scale(.95)', offset: 0.1 }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.8 }, { opacity: 0, transform: 'translate(-50%, 0) scaleX(1.3)' }], { duration: 1900, easing: SLAM });
    },
    /** 中ボスを倒して、魂がまとまって入った */
    bounty(amount: string, left: number) {
      prize.className = 'spoils is-small'; prize.innerHTML = `<b>魂 ＋${amount}</b><span>${left ? `中ボス あと${left}体` : '中ボスを全部倒した'}</span>`; prize.getAnimations().forEach((a) => a.cancel());
      prize.animate(calm ? [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }] : [{ opacity: 0, transform: 'scale(1.7)' }, { opacity: 1, transform: 'none', offset: 0.14 }, { opacity: 1, transform: 'none', offset: 0.8 }, { opacity: 0, transform: 'translateY(-20px)' }], { duration: 1500, easing: SLAM });
    },
    /** 大きな相手を倒して、強化がまとめて跳ね上がった。段の数が駆け上がり、最後に倍率を打ち込む。each は、段が上がるたびに呼ばれる */
    leap(rows: [name: string, by: number][], times: string, each: (i: number) => void) {
      const T = 900; soar.hidden = false; soar.innerHTML = `<p>${rows.map(([n]) => `<span>${n}<b>＋0</b></span>`).join('')}</p><strong>得る魂が ${times}倍</strong>`; soar.getAnimations({ subtree: true }).forEach((a) => a.cancel()); leaps.forEach(cancel);
      const nums = [...soar.querySelectorAll('b')], N = Math.max(...rows.map((r) => r[1])), strong = soar.querySelector('strong')!;
      leaps = Array.from({ length: N }, (_, i) => after((T * (i + 1)) / N, () => { rows.forEach(([, by], j) => { if (i < by) nums[j].textContent = `＋${i + 1}`; }); each(i); if (!calm) soar.firstElementChild!.animate([{ transform: 'translateY(-7px)' }, { transform: 'none' }], 90); }));
      strong.animate([{ opacity: 0, transform: 'scale(3)' }, { opacity: 1, transform: 'scale(.94)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: calm ? 1 : 300, delay: T, fill: 'backwards', easing: SLAM });
      leaps.push(after(T + 150, () => { if (!calm) sparks(innerWidth / 2, innerHeight * 0.5, 60, '255, 190, 90', 3); }));
      soar.animate([{ opacity: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }], { duration: 3400, fill: 'forwards' }).onfinish = () => { soar.hidden = true; };
    },
    /** 奪った通り名を叫ぶ。字が、群れを斬って走る */
    shout(text: string, k: number, hue: string) {
      if (calm) return; const p = document.createElement('p'); p.className = 'shout'; p.style.setProperty('--hue', hue); p.textContent = text; p.style.fontSize = `${Math.min(15, 74 / Math.max(4, text.length)) * Math.min(1.3, k)}vw`; box.parentElement!.append(p);
      p.animate([{ opacity: 0, transform: 'translate(-34vw, 4vh) skewX(-16deg) scale(.5)' }, { opacity: 1, transform: 'translate(0, 0) skewX(-12deg) scale(1)', offset: 0.24, easing: 'linear' }, { opacity: 1, transform: 'translate(3vw, -.6vh) skewX(-12deg) scale(1.03)', offset: 0.62, easing: 'ease-in' }, { opacity: 0, transform: 'translate(70vw, -9vh) skewX(-26deg) scale(1.3)' }], { duration: 1500, easing: 'cubic-bezier(.1,.9,.2,1)' }).onfinish = () => p.remove();
    },
    /** 大きな相手を倒した。名を読ませてから斬り、斬れた名の下から、新しく付いた呼び名が残る。title が無ければ、前に倒した相手。消えるまでの秒を返す */
    fell(name: Word, title: string, onCut: () => void): number {
      hush(); fell.hidden = false; fell.innerHTML = `<b>${ruby(name)}</b><span>${title ? '倒した' : 'また倒した'}</span>${title ? `<p><strong>「${title}」</strong>と呼ばれるようになった</p>` : ''}`;
      const [b, s, t] = [...fell.children] as HTMLElement[], cut = title ? 1500 : 1700, all = title ? 6600 : 3300;
      if (!calm) b.animate([{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 170, easing: SLAM });
      s.animate([{ opacity: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }], { duration: title ? cut + 350 : all - 500, delay: 200, fill: 'both' });
      t?.animate([{ opacity: 0, transform: calm ? 'none' : 'translateY(22px) scale(.94)' }, { opacity: 1, transform: 'none', offset: 0.09 }, { opacity: 1, transform: 'none', offset: 0.88 }, { opacity: 0, transform: 'none' }], { duration: all - cut - 500, delay: cut + 500, fill: 'both', easing: 'ease-out' });
      slash = [after(cut, () => { sever(b, calm, 0); onCut(); if (!calm) sparks(innerWidth / 2, innerHeight * 0.32, 40, '255, 150, 70', 2.6); })]; fellOff = after(all, () => (fell.hidden = true)); return all / 1000;
    },
  };
}
