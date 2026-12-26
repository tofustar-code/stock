// 투자전략과 적립 계산기. 정해진 규칙으로 계산하며 규칙은 아래 PRESET, SHORT, CAP에서 바꿉니다.
import { G, S, live, save, stampBar, usd } from './app.js';
import { lineChart } from './chart.js';
import { ask, button, el, short, toast, won } from './common.js';
import { SERVER } from './config.js';

const PRESET = { // 그룹별 목표 비율(%). 나머지는 현금
  safe: { name: '안정형', krStock: 10, usStock: 5, krEtf: 35, usEtf: 30 },
  mid: { name: '균형형', krStock: 15, usStock: 20, krEtf: 25, usEtf: 30 },
  growth: { name: '성장형', krStock: 20, usStock: 35, krEtf: 15, usEtf: 25 },
};
const SHORT = 0.7, CAP = 10; // 3년 미만이면 투자 비율을 70%로 줄임, 한 종목 최대 비율(%)
const KEYS = ['krStock', 'usStock', 'krEtf', 'usEtf'];
const weights = (risk, term) => Object.fromEntries(KEYS.map((g) => [g, Math.round(PRESET[risk][g] * (term === 'short' ? SHORT : 1))]));

function make(s) {
  const all = live(), rows = [];
  for (const g of KEYS) {
    const list = all.filter((i) => i.group === g), score = (i) => (s.ex.includes(i.id) ? 0 : S.settings.fav.includes(i.id) ? 2 : 1), sum = list.reduce((a, i) => a + score(i), 0);
    for (const i of list) {
      const w = sum ? Math.min(CAP, s.w[g] * score(i) / sum) : 0, unit = usd(i) ? i.price * S.fx : i.price, qty = unit ? Math.floor(s.amount * w / 100 / unit) : 0;
      rows.push({ i, w, unit, qty, cost: qty * unit });
    }
  }
  const spent = rows.reduce((a, r) => a + r.cost, 0), share = (f) => (s.amount ? rows.filter(f).reduce((a, r) => a + r.cost, 0) / s.amount * 100 : 0);
  return { rows, spent, share };
}
function checks(s, p) {
  const out = [], few = p.rows.filter((r) => r.w && !r.qty), us = p.share((r) => usd(r.i) || r.i.us), same = p.rows.filter((r) => r.qty && /S&P\s?500/.test(`${r.i.name}${r.i.desc}`));
  if (few.length) out.push([1, `금액이 적어 한 주도 담지 못한 종목이 ${few.length}개 있습니다: ${few.slice(0, 4).map((r) => r.i.name).join(', ')}${few.length > 4 ? ' 등' : ''}`]);
  out.push([us > 60, `미국 자산이 전체의 ${us.toFixed(0)}%입니다. 이 부분은 환율에도 영향을 받습니다.`]);
  if (same.length > 1) out.push([1, `${same.map((r) => r.i.name).join(', ')}은 같은 S&P500 지수를 따라가 서로 겹칩니다.`]);
  out.push([0, `한 종목은 ${CAP}%를 넘지 않게 나눴습니다.`]);
  return out;
}
async function linkCode(renew) {
  try { const { key } = await ask('linkCode', { renew }); await navigator.clipboard.writeText(`${SERVER}|${key}`); toast('연결 코드를 복사했습니다.'); } catch (e) { toast(e.status ? e.message : `복사하지 못했습니다. ${e.message}`); }
}
export function strategy(view) {
  const s = (S.settings.strat ||= { risk: 'mid', term: 'long', w: weights('mid', 'long'), ex: [], amount: 10000000 }), out = el('div', { class: 'result' }), table = el('tbody'), cash = el('p', { class: 'left', role: 'status' });
  // 가계부에서 '남은 현금으로 투자전략 짜 보기'를 눌렀을 때 넘어온 금액
  try { const n = +localStorage.getItem('stock-amount'); localStorage.removeItem('stock-amount'); if (n > 0) { s.amount = Math.min(1e11, Math.floor(n)); save(); } } catch { /* 저장소를 쓸 수 없는 브라우저 */ }
  const seg = (label, key, opts) => el('div', { class: 'field' }, el('span', {}, label), el('div', { class: 'seg', role: 'group', 'aria-label': label }, opts.map(([k, n]) => button(n, () => { s[key] = k; s.w = weights(s.risk, s.term); KEYS.forEach((g) => { inputs[g].value = s.w[g]; }); paint(); save(); }, { 'data-k': `${key}-${k}` }))));
  const inputs = Object.fromEntries(KEYS.map((g) => [g, el('input', { type: 'number', min: 0, max: 100, inputmode: 'numeric', value: s.w[g], oninput: (e) => { s.w[g] = Math.max(0, Math.min(100, Math.round(+e.target.value) || 0)); paint(); save(); } })]));
  const amount = el('input', { inputmode: 'numeric', autocomplete: 'off', value: s.amount.toLocaleString('ko-KR'), oninput: (e) => { s.amount = Math.min(1e11, +e.target.value.replace(/\D/g, '') || 0); e.target.value = s.amount ? s.amount.toLocaleString('ko-KR') : ''; paint(); save(); } });
  const form = el('div', { class: 'card form' }, el('label', { class: 'field' }, el('span', {}, '투자할 금액(원)'), amount), seg('투자 성향', 'risk', Object.entries(PRESET).map(([k, v]) => [k, v.name])), seg('투자 기간', 'term', [['short', '3년 미만'], ['long', '3년 이상']]),
    el('fieldset', {}, el('legend', {}, '목표 비율 직접 조정'), KEYS.map((g) => el('label', { class: g }, el('i'), G[g][0], el('span', {}, inputs[g], '%'))), cash),
    el('p', { class: 'dim' }, `그룹 안에서는 고르게 나누고 관심 종목(★)은 2배로 담습니다. 정해진 규칙으로 계산한 예시이며 투자 자문이 아닙니다.`));
  function paint() {
    form.querySelectorAll('[data-k]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === `risk-${s.risk}` || b.dataset.k === `term-${s.term}`)));
    const total = KEYS.reduce((a, g) => a + s.w[g], 0), p = make(s), own = weights(s.risk, s.term), name = KEYS.some((g) => own[g] !== s.w[g]) ? '직접 조정한' : PRESET[s.risk].name;
    cash.textContent = total > 100 ? `합계가 ${total}%입니다. 100% 이하로 맞춰 주세요.` : `나머지 현금 ${100 - total}%`;
    cash.classList.toggle('late', total > 100);
    if (total > 100) { out.replaceChildren(el('p', { class: 'dim' }, '목표 비율의 합계를 100% 이하로 맞추면 결과가 나옵니다.')); table.replaceChildren(); return; }
    const parts = [...KEYS.map((g) => [g, G[g][0], p.share((r) => r.i.group === g)]), ['cash', '현금', s.amount ? (1 - p.spent / s.amount) * 100 : 100]];
    out.replaceChildren(el('p', { class: 'dim' }, `${name} 전략으로 나누면`), el('p', { class: 'big' }, won(p.spent)), el('p', {}, `${p.rows.filter((r) => r.qty).length}종목에 나눠 담고 현금 ${won(s.amount - p.spent)}이 남습니다.`),
      el('div', { class: 'mix', 'aria-hidden': 'true' }, parts.filter((x) => x[2] > .3).map(([g, , v]) => el('i', { class: g, style: { 'flex-grow': v } }, v >= 8 ? `${v.toFixed(0)}%` : ''))),
      el('ul', { class: 'legend' }, parts.map(([g, n, v]) => el('li', { class: g }, el('i'), n, el('b', {}, `${v.toFixed(1)}%`)))),
      el('ul', { class: 'checks' }, checks(s, p).map(([w, t]) => el('li', { class: w ? 'warn' : '' }, el('b', {}, w ? '확인' : '양호'), t))));
    table.replaceChildren(...p.rows.map((r) => el('tr', { class: r.i.group }, el('td', {}, el('label', { class: 'use' }, el('input', { type: 'checkbox', checked: !s.ex.includes(r.i.id), 'data-i': r.i.id, onchange: (e) => { s.ex = e.target.checked ? s.ex.filter((x) => x !== r.i.id) : [...s.ex, r.i.id]; paint(); table.querySelector(`[data-i="${CSS.escape(r.i.id)}"]`)?.focus(); save(); } }), el('i'), r.i.name, S.settings.fav.includes(r.i.id) && ' ★')),
      el('td', {}, `${r.w.toFixed(1)}%`), el('td', {}, won(r.unit)), el('td', {}, el('b', {}, `${r.qty.toLocaleString('ko-KR')}주`)), el('td', {}, won(r.cost)))));
  }
  view.replaceChildren(el('div', { class: 'wrap page' }, el('div', { class: 'title' }, el('h1', {}, '투자전략'), stampBar()), el('div', { class: 'plan' }, form, out),
    el('section', { class: 'card' }, el('h2', {}, '종목별 수량'), el('p', { class: 'dim' }, '체크를 끄면 그 종목을 빼고 다시 나눕니다. 미국 종목은 지금 환율로 바꿔 계산했습니다.'), el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['종목', '목표 비중', '한 주 가격', '수량', '금액'].map((t) => el('th', {}, t)))), table)),
    el('section', { class: 'card' }, el('h2', {}, '가계부와 연결'), el('p', { class: 'dim' }, '시세 화면에 적은 보유 기록의 평가 금액을 가계부 자산에 더합니다. 복사한 코드를 가계부의 설정 > 주식투자전략 연결에 붙여 넣으세요. 다른 사람에게는 보내지 마세요.'),
      el('div', { class: 'row' }, button('가계부 연결 코드 복사', () => linkCode(false), { class: 'btn small' }), button('코드 새로 만들기', () => { if (confirm('예전 코드로 연결한 가계부는 끊깁니다. 새로 만들까요?')) linkCode(true); }, { class: 'btn small' }))))));
  paint();
}

const kept = { month: 300000, year: 20, rate: 5 };
export function calc(view) {
  const box = el('div', { class: 'chart', id: 'grow', tabindex: 0, role: 'img' }), out = el('div', { class: 'result' }), body = el('tbody'), total = el('p', { class: 'big', role: 'status' }), lab = el('p', { class: 'dim' }), split = el('p');
  const range = (key, label, min, max, step, fmt) => { const o = el('output', {}, fmt(kept[key])); return el('label', { class: 'field slide' }, el('span', {}, label, o), el('input', { type: 'range', min, max, step, value: kept[key], oninput: (e) => { kept[key] = +e.target.value; o.textContent = fmt(kept[key]); paint(); } })); };
  out.append(lab, total, split, el('ul', { class: 'legend' }, el('li', { class: 'usStock' }, el('i'), '예상 평가금액'), el('li', { class: 'cash' }, el('i'), '넣은 원금')), box, el('details', {}, el('summary', {}, '연도별 표로 보기'), el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['기간', '넣은 원금', '예상 수익', '예상 평가금액'].map((t) => el('th', {}, t)))), body))));
  view.replaceChildren(el('div', { class: 'wrap page' }, el('div', { class: 'title' }, el('h1', {}, '적립 계산기')), el('div', { class: 'plan' }, el('div', { class: 'card form' }, range('month', '매달 넣을 금액', 50000, 3000000, 50000, won), range('year', '기간', 1, 40, 1, (v) => `${v}년`), range('rate', '연 수익률 가정', 0, 12, 0.5, (v) => `${v}%`),
    el('p', { class: 'dim' }, '수익률은 직접 정한 가정값입니다. 매달 말 납입, 월 복리로 계산하며 세금과 수수료, 물가는 반영하지 않습니다.')), out)));
  function paint() {
    const { month: m, year: y } = kept, r = kept.rate / 1200, val = [0], pri = [0];
    let v = 0;
    for (let k = 1; k <= y * 12; k++) { v = v * (1 + r) + m; if (k % 12 === 0) { val.push(v); pri.push(m * k); } }
    lab.textContent = `${y}년 뒤 예상 금액`; total.textContent = won(v); split.textContent = `원금 ${won(pri[y])}, 수익 ${won(v - pri[y])}`;
    const mid = Math.floor(y / 2);
    lineChart(box, { zero: true, series: [{ data: val, color: 'usStock' }, { data: pri, color: 'cash' }], fmtY: short, xLabels: [[0, '시작'], ...(mid ? [[mid, `${mid}년`]] : []), [y, `${y}년`]], tip: (i) => [i ? `${i}년 뒤` : '시작', `평가 ${won(val[i])}`, `원금 ${won(pri[i])}`], label: `적립 예상 그래프. ${y}년 뒤 ${won(v)}, 원금 ${won(pri[y])}.` });
    body.replaceChildren(...val.slice(1).map((x, i) => el('tr', {}, [`${i + 1}년`, won(pri[i + 1]), won(x - pri[i + 1]), won(x)].map((t) => el('td', {}, t)))));
  }
  paint();
}
