// 투자전략(계좌마다 담을 종목 표, 금리와 환율, 나의 원칙), 종목 점검(내 기준으로 종목 보기), 가계부 연결
import { S, draw, held, holds, live, money, saveBook, stampBar } from './app.js?v=5';
import { dot, flat, linkName, noBook, title } from './accounts.js?v=5';
import { ask, button, el, formDialog, pct, toast, tone, won } from './common.js?v=5';
import { SERVER } from './config.js?v=5';
import { check, fxLevel, rateLevel, total, ymd } from './model.js?v=5';

const dec = (v) => parseFloat(String(v).replace(/[^\d.]/g, '')) || 0;
const itemOf = (name) => S.items.find((i) => flat(i.name) === flat(name));
async function linkCode(renew) {
  try { const { key } = await ask('linkCode', { renew }); await navigator.clipboard.writeText(`${SERVER}|${key}`); toast('연결 코드를 복사했습니다.'); } catch (e) { toast(e.status ? e.message : `복사하지 못했습니다. ${e.message}`); }
}
// 가계부에 보낼 계좌 고르기. 끈 계좌는 서버가 보내지 않습니다. 은행과 현금은 원래 보내지 않아 목록에 없습니다.
function shareList() {
  const b = S.book;
  if (!b) return null;
  if (S.version < 3) return el('p', { class: 'late' }, '보낼 계좌를 고르려면 서버 코드를 새 버전으로 배포해 주세요. 지금은 금액이 있는 투자 계좌를 모두 보냅니다.');
  const mine = held(), own = b.accounts.filter((a) => a.kind !== 'cash'), names = new Set(own.map((a) => flat(linkName(a)))), off = () => (b.off ||= []);
  const rows = [
    ...own.map((a) => { const h = a.cost || a.value ? a : mine.find((x) => flat(x.name) === flat(linkName(a))); return { name: title(a), no: a.no, as: linkName(a), h, from: h && h !== a, on: () => a.share !== false, set: (v) => { a.share = v; } }; }),
    ...mine.filter((h) => !names.has(flat(h.name))).map((h) => ({ name: h.name, as: h.name, h, from: true, on: () => !off().some((x) => flat(x) === flat(h.name)), set: (v) => { b.off = off().filter((x) => flat(x) !== flat(h.name)); if (!v) b.off.push(h.name); } })),
  ];
  const sum = el('p', { class: 'dim', role: 'status' }), boxes = [];
  const paint = () => { const on = rows.filter((r) => r.on() && r.h); sum.textContent = on.length ? `가계부로 ${on.length}개 계좌, 평가액 ${won(on.reduce((s, r) => s + r.h.value, 0))}을 보냅니다.` : '가계부로 보내는 계좌가 없습니다.'; boxes.forEach((x, k) => { x.checked = rows[k].on(); }); };
  const all = (v) => { rows.forEach((r) => r.set(v)); paint(); saveBook(); };
  const list = el('ul', { class: 'share' }, rows.map((r) => {
    const box = el('input', { type: 'checkbox', onchange: () => { r.set(box.checked); paint(); saveBook(); } });
    boxes.push(box);
    return el('li', {}, el('label', { class: 'use' }, box, el('span', {}, el('b', {}, r.name, r.no && el('small', {}, r.no)), el('small', {}, `가계부 이름: ${r.as}${r.from ? ' (보유 기록으로 계산)' : ''}`)), el('span', { class: r.h ? '' : 'dim' }, r.h ? won(r.h.value) : '금액 없음')));
  }));
  paint();
  return [el('div', { class: 'head' }, el('h3', {}, '보낼 계좌 고르기'), el('div', { class: 'row' }, button('모두 선택', () => all(true), { class: 'btn small' }), button('모두 해제', () => all(false), { class: 'btn small' }))), sum, list];
}
const linkCard = () => el('section', { class: 'card' }, el('p', { class: 'dim' }, '고른 계좌의 원금과 평가액만 가계부의 자산·연금에서 불러올 수 있습니다. 예수금과 은행 잔액은 보내지 않습니다. 고르면 저절로 저장되고, 가계부에는 10분쯤 안에 반영됩니다. 가계부 표에 이미 적은 금액은 바뀌지 않습니다.'), shareList(),
  el('p', { class: 'dim' }, '처음 연결할 때 코드를 복사해 가계부의 설정 > 주식투자전략 연결에 붙여 넣으세요. 이미 연결했다면 다시 하지 않아도 됩니다. 코드는 다른 사람에게 보내지 마세요.'),
  el('div', { class: 'row' }, button('가계부 연결 코드 복사', () => linkCode(false), { class: 'btn small' }), button('코드 새로 만들기', () => { if (confirm('예전 코드로 연결한 가계부는 끊깁니다. 새로 만들까요?')) linkCode(true); }, { class: 'btn small' })));

// 현금 목표와 견주기
export function cashLine() {
  const t = total(S.book.accounts), keep = S.book.limit.keep, now = t.sum ? t.cash / t.sum * 100 : 0, gap = t.sum * keep / 100 - t.cash;
  return !t.sum ? `현금 목표 ${keep}%` : `현금 ${now.toFixed(1)}%, 목표 ${keep}%${Math.abs(gap) < 1 ? '와 같음' : `보다 ${won(Math.abs(gap))} ${gap > 0 ? '적음' : '많음'}`}`;
}
function editPlan(a) {
  const b = S.book, names = [...new Set([...S.items.map((i) => i.name), ...Object.values(b.plan).flat()])].filter(Boolean);
  formDialog(`${title(a)}에 담을 종목`, b.slots.map((s, i) => [`p${i}`, `${s.name || `${i + 1}번째 칸`} ${s.w}%`, 'text', names]), Object.fromEntries((b.plan[a.id] || []).map((v, i) => [`p${i}`, v])), async (v) => {
    b.plan[a.id] = b.slots.map((s, i) => v[`p${i}`].trim()); saveBook(); draw();
  }, '목록에서 고르거나 직접 적습니다. 담지 않을 칸은 비웁니다.');
}
function editSlots() {
  const b = S.book, n = Math.min(20, b.slots.length + 2);
  formDialog('칸 이름과 비중 고치기', Array.from({ length: n }, (_, i) => [[`n${i}`, `${i + 1}번째 칸`, 'text half'], [`w${i}`, '비중(%)', 'num half']]).flat(), Object.fromEntries(b.slots.flatMap((s, i) => [[`n${i}`, s.name], [`w${i}`, String(s.w)]])), async (v) => {
    const keep = Array.from({ length: n }, (_, i) => i).filter((i) => v[`n${i}`].trim());
    if (!keep.length) throw new Error('칸을 하나 이상 남겨 주세요.');
    b.slots = keep.map((i) => ({ name: v[`n${i}`].trim(), w: Math.min(100, dec(v[`w${i}`])) }));
    for (const id of Object.keys(b.plan)) b.plan[id] = keep.map((i) => b.plan[id][i] || '');
    saveBook(); draw();
  }, '이름을 지우면 그 칸에 적은 종목도 함께 없어집니다. 빈 줄에 적으면 칸이 늘어납니다.');
}
function editLimit() {
  const l = S.book.limit;
  formDialog('기준값 고치기', [['keep', '현금 목표(%)', 'num! half'], ['stop', '손절매: 산 값에서 내린 폭(%)', 'num! half'], ['t0', '고점에서 내린 폭 1단계(%)', 'num! half'], ['t1', '고점에서 내린 폭 2단계(%)', 'num! half'], ['f0', '달러 살 환율, 낮은 쪽(원)', 'num! half'], ['f1', '달러 살 환율, 높은 쪽(원)', 'num! half'],
    ...[['u', '미국 국채'], ['k', '한국 국채']].flatMap(([c, n]) => ['안전', '경계', '위험'].map((x, i) => [`${c}${i}`, `${n} ${x}(%)`, 'num! third']))],
  { keep: l.keep, stop: l.stop, t0: l.trail[0], t1: l.trail[1], f0: l.fx[0], f1: l.fx[1], u0: l.us[0], u1: l.us[1], u2: l.us[2], k0: l.kr[0], k1: l.kr[1], k2: l.kr[2] }, async (v) => {
    const n = (...k) => k.map((x) => dec(v[x])), up = (a, name) => { if (a.some((x, i) => !x || a[i - 1] > x)) throw new Error(`${name}은 작은 값부터 차례로 적어 주세요.`); return a; };
    const next = { keep: Math.min(100, dec(v.keep)), stop: Math.min(100, dec(v.stop)), trail: up(n('t0', 't1'), '고점에서 내린 폭'), fx: up(n('f0', 'f1'), '달러 살 환율'), us: up(n('u0', 'u1', 'u2'), '미국 국채 기준'), kr: up(n('k0', 'k1', 'k2'), '한국 국채 기준') };
    S.book.limit = next; saveBook(); draw();
  });
}
function planCard() {
  const b = S.book, list = b.accounts.filter((a) => a.kind !== 'cash'), w = Math.round(b.slots.reduce((a, s) => a + s.w, 0) * 100) / 100;
  const note = el('input', { value: b.note, maxlength: 200, 'aria-label': '표에 붙인 메모', placeholder: '메모', oninput: () => { b.note = note.value; saveBook(); } });
  return el('section', { class: 'card book' }, el('div', { class: 'head' }, el('h2', {}, '계좌마다 담을 종목'), button('칸과 비중 고치기', editSlots, { class: 'btn small' })), note,
    el('p', { class: w > 100 ? 'late' : 'dim' }, `비중 합계 ${w}%${w > 100 ? '. 100%를 넘었습니다' : ''}. ${cashLine()}`),
    el('div', { class: 'scroll' }, el('table', { class: 'slots' }, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, '계좌'), b.slots.map((s) => el('th', { scope: 'col' }, s.name, el('b', {}, `${s.w}%`))), el('th'))),
      el('tbody', {}, list.map((a) => { const p = b.plan[a.id] || []; return el('tr', {}, el('th', { scope: 'row' }, el('b', {}, title(a)), a.no && el('small', {}, a.no), a.end && el('i', { class: 'mark' }, '정리할 계좌')),
        b.slots.map((s, i) => el('td', { class: p[i] ? '' : 'empty', 'data-k': `${s.name} ${s.w}%` }, p[i] && el('span', { class: `pick ${itemOf(p[i])?.group || ''}` }, p[i]))), el('td', { class: 'act' }, button('고치기', () => editPlan(a), { class: 'btn small', 'aria-label': `${title(a)}에 담을 종목 고치기` }))); })))));
}
function rateCard() {
  const b = S.book, l = b.limit, badge = (x) => x && el('b', { class: `level ${x[1]}` }, x[0]);
  const line = (key, name) => {
    const at = el('small', {}), out = el('span'), show = () => { const r = b.rates[key]; at.textContent = `안전 ${l[key][0]}%, 경계 ${l[key][1]}%, 위험 ${l[key][2]}%${r?.at ? ` · ${dot(r.at)} 적음` : ''}`; out.replaceChildren(badge(rateLevel(r?.v, l[key])) || ''); };
    const input = el('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '예: 4.25', 'aria-label': `${name} 금리(%)`, value: b.rates[key]?.v ?? '', onfocus: () => input.select(), oninput: () => { const v = dec(input.value); if (v) b.rates[key] = { v, at: ymd() }; else delete b.rates[key]; show(); saveBook(); } });
    show();
    return el('li', {}, el('div', {}, el('b', {}, name), at), el('label', {}, input, '%'), out);
  };
  return el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, '금리와 환율'), button('기준값 고치기', editLimit, { class: 'btn small' })),
    el('ul', { class: 'rates' }, line('us', '미국 국채 10년'), line('kr', '한국 국채 10년'),
      el('li', {}, el('div', {}, el('b', {}, '원/달러 환율'), el('small', {}, `달러 살 때 ${l.fx[0].toLocaleString('ko-KR')}~${l.fx[1].toLocaleString('ko-KR')}원`)), el('span', { class: 'fxnow' }, S.fx ? `${S.fx.toLocaleString('ko-KR')}원` : '없음'), el('span', {}, badge(fxLevel(S.fx, l.fx))))),
    el('p', { class: 'dim' }, '금리는 직접 적고, 환율은 시세와 함께 저절로 들어옵니다.'));
}
// 상단 메뉴 '종목 점검'
export function checkPage(view) {
  const page = (...x) => view.replaceChildren(el('div', { class: 'wrap page stack' }, el('div', { class: 'title' }, el('h1', {}, '내 기준으로 종목 보기'), stampBar()), ...x));
  if (!S.book) { page(noBook()); return; }
  const l = S.book.limit, list = live().map((i) => { const h = holds(i), n = h.reduce((a, x) => a + x[1], 0); return { i, own: n > 0, ...check(i.series, n ? h.reduce((a, x) => a + x[1] * x[2], 0) / n : 0, l) }; }).sort((a, b) => b.own - a.own);
  const cell = (k, v) => el('td', { 'data-k': k, class: v == null ? 'dim' : tone(v) }, v == null ? '-' : pct(v));
  const hit = list.filter((r) => r.marks.length).length, own = list.filter((r) => r.own).length;
  page(el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, !list.length ? '점검할 종목이 없습니다' : hit ? `표시가 붙은 종목 ${hit}개` : '표시가 붙은 종목이 없습니다'), button('기준값 고치기', editLimit, { class: 'btn small' })),
    el('p', { class: 'dim' }, `${list.length ? `시세가 있는 ${list.length}종목${own ? `(보유 ${own}종목)` : ''}을 견주었습니다. ` : ''}시세 화면에 보유 기록을 적은 종목이 위에 나옵니다. 산 값보다 ${l.stop}% 이상, 고점보다 ${l.trail[0]}%나 ${l.trail[1]}% 이상 내렸거나 마지막 거래일에 50일선을 넘나들면 이름 아래에 표시합니다. 고점은 최근 1년의 가장 높은 종가입니다. 매매 권유가 아닙니다.`),
    list.length ? el('div', { class: 'scroll' }, el('table', { class: 'check' }, el('thead', {}, el('tr', {}, ['종목', '지금 값', '산 값보다', '고점보다', '50일선보다'].map((t) => el('th', { scope: 'col' }, t)))), el('tbody', {}, list.map((r) => el('tr', { class: r.i.group }, el('th', { scope: 'row' }, el('a', { href: `#market/${r.i.id}` }, r.i.name), r.own && el('small', {}, '보유'), r.marks.map((m) => el('i', { class: 'mark' }, m))), el('td', { class: 'price1' }, money(r.i, r.i.price)), cell('산 값보다', r.buy), cell('고점보다', r.high), cell('50일선보다', r.line)))))) : el('p', { class: 'dim' }, '아직 받은 시세가 없습니다.')));
}
// 계좌 > 가계부 연결
export function linkPage(view) {
  view.replaceChildren(el('div', { class: 'wrap page stack' }, el('div', { class: 'title' }, el('h1', {}, '가계부 연결')), linkCard()));
}
export function guide(view) {
  const b = S.book, page = (...x) => view.replaceChildren(el('div', { class: 'wrap page stack' }, el('div', { class: 'title' }, el('h1', {}, '투자전략'), stampBar()), ...x));
  if (!b) { page(noBook()); return; }
  page(planCard(), el('div', { class: 'halves' }, rateCard(),
    el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, '나의 원칙'), button('고치기', () => formDialog('나의 원칙', [['rules', '한 줄에 하나씩 적습니다', 'long']], { rules: b.rules.join('\n') }, async (v) => { b.rules = v.rules.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 30); saveBook(); draw(); }), { class: 'btn small' })), b.rules.length ? el('ol', { class: 'rules' }, b.rules.map((r) => el('li', {}, r))) : el('p', { class: 'dim' }, '아직 적은 원칙이 없습니다.'))),
  el('p', { class: 'dim' }, '종목별 점검은 ', el('a', { href: '#check' }, '종목 점검'), '에, 가계부 연결 코드는 ', el('a', { href: '#link' }, '계좌의 가계부 연결'), '에 있습니다.'));
}
