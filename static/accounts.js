// 계좌 표('기본' 탭)와 일자별 기록('일자별' 탭)
import { S, draw, held, saveBook, saved } from './app.js?v=3';
import { lineChart } from './chart.js?v=3';
import { amountInput, ask, button, el, formDialog, gain, rate, short, toast, won } from './common.js?v=3';
import { cells, amount, daily, outs, readDays, row, total, ymd } from './model.js?v=3';

const COLS = [['cost', '원금'], ['value', '평가액'], ['cash', '예수금']];
export const title = (a) => [a.org, a.use].filter(Boolean).join(' ');
export const dot = (d) => (d ? `${+d.slice(0, 4)}. ${+d.slice(5, 7)}. ${+d.slice(8)}.` : '');
export const flat = (x) => x.replace(/\s/g, '').toLowerCase();
export const linkName = (a) => a.link || a.use || a.org;
export const noBook = () => el('p', { class: 'card dim' }, '서버 코드가 예전 버전이라 이 표를 쓸 수 없습니다. 설치 안내의 "새 버전으로 바꾸기"대로 Code.gs를 배포한 뒤 새로 고쳐 주세요.');
let picked = false; // 기준일을 직접 골랐으면 금액을 고쳐도 오늘로 바꾸지 않습니다

export function accounts(onchange) {
  if (!S.book) return noBook();
  const b = S.book, body = el('tbody'), foot = el('tr', { class: 'sum' }), status = el('span', { class: 'dim', role: 'status' }), lines = new Map(), inputs = [];
  const date = el('input', { type: 'date', 'aria-label': '기준일', value: b.date || ymd(), max: '2099-12-31', onchange: () => { if (date.value) { b.date = date.value; picked = true; saveBook(); } } });
  saved.show = (t) => { status.textContent = t; };
  const paint = () => {
    for (const [a, r] of lines) { const c = row(a); r.gain.replaceChildren(a.cost || a.value ? gain(c.gain) : '-'); r.rate.replaceChildren(rate(c.rate)); r.sum.textContent = c.sum ? won(c.sum) : '-'; }
    const t = total(b.accounts);
    foot.replaceChildren(el('th', { scope: 'row' }, '계'), ...[['원금', won(t.cost)], ['평가액', won(t.value)], ['손익', gain(t.gain)], ['수익률', rate(t.rate)], ['예수금', won(t.cash)], ['평가액+예수금', won(t.sum)]].map(([k, v]) => el('td', { 'data-k': k }, v)));
    onchange?.();
  };
  const edited = () => { if (!picked) b.date = date.value = ymd(); paint(); saveBook(); };
  const put = (a, key, v) => { if (key === 'cash' || a.kind !== 'cash') a[key] = v; };
  // 시트에서 여러 칸을 복사해 붙이면 아래와 오른쪽 칸까지 채웁니다. 원금부터 다섯 칸 이상이면 손익과 수익률은 건너뜁니다.
  const paste = (e, a, k) => {
    const text = e.clipboardData.getData('text');
    if (!/[\n\t]/.test(text.replace(/\r?\n$/, ''))) return;
    e.preventDefault();
    const grid = cells(text), at = b.accounts.indexOf(a), wide = k === 0 && grid.some((c) => c.length >= 5);
    grid.slice(0, b.accounts.length - at).forEach((line, i) => (wide ? [line[0], line[1], line[4]] : line.slice(0, 3 - k)).forEach((v, j) => put(b.accounts[at + i], COLS[k + j][0], amount(v ?? ''))));
    inputs.forEach((x) => { x.node.set(x.a[x.key]); });
    edited();
    toast(`${Math.min(grid.length, b.accounts.length - at)}줄을 붙여 넣었습니다. 금액을 확인해 주세요.`);
  };
  // Enter를 누르면 같은 열의 다음 계좌로, 끝나면 다음 열로 갑니다.
  const next = (e, key, a) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    const order = COLS.flatMap(([c]) => inputs.filter((x) => x.key === c)), i = order.findIndex((x) => x.a === a && x.key === key), to = order[i + (e.shiftKey ? -1 : 1)];
    if (to) to.node.focus(); else e.target.blur();
  };
  b.accounts.forEach((a, i) => {
    const cell = ([key, name], k) => {
      if (a.kind === 'cash' && key !== 'cash') return el('td', { class: 'none', 'data-k': name });
      const node = amountInput(a[key], (v) => { a[key] = v; edited(); }, { 'aria-label': `${title(a)} ${name}`, enterkeyhint: 'next', placeholder: '0', onkeydown: (e) => next(e, key, a), onpaste: (e) => paste(e, a, k) });
      inputs.push({ a, key, node });
      return el('td', { class: 'in', 'data-k': name }, node);
    };
    const r = { gain: el('td', { 'data-k': '손익', class: 'out' }), rate: el('td', { 'data-k': '수익률', class: 'out' }), sum: el('td', { 'data-k': '평가액+예수금', class: 'out' }) };
    lines.set(a, r);
    if (a.kind === 'cash' && b.accounts[i - 1]?.kind !== 'cash') body.append(el('tr', { class: 'split' }, el('th', { colspan: 7, scope: 'colgroup' }, '은행과 현금 (예수금만 적습니다)')));
    const [cost, value, cash] = COLS.map(cell);
    body.append(el('tr', { class: a.kind }, el('th', { scope: 'row' }, el('button', { type: 'button', class: 'name', title: '계좌 고치기', onclick: () => editAccount(a) }, el('b', {}, a.org), a.use && el('span', {}, a.use), a.no && el('small', {}, a.no), a.end && el('i', { class: 'mark' }, '정리할 계좌'))), cost, value, r.gain, r.rate, cash, r.sum));
  });
  paint();
  const mine = held();
  return el('section', { class: 'card book' },
    el('div', { class: 'head' }, el('h2', {}, '계좌별 현황'), el('label', { class: 'when' }, el('span', {}, '기준일'), date)),
    el('p', { class: 'dim' }, '금액을 누르고 새로 적으면 저절로 저장됩니다. Enter를 누르면 아래 계좌로 갑니다. ', status),
    el('div', { class: 'scroll' }, el('table', { class: 'grid7' }, el('thead', {}, el('tr', {}, ['계좌', '원금', '평가액', '손익', '수익률', '예수금', '평가액+예수금'].map((t) => el('th', { scope: 'col' }, t)))), body, el('tfoot', {}, foot))),
    el('div', { class: 'row end' }, button('계좌 추가', () => editAccount(), { class: 'btn' }), button('이 날짜로 기록 남기기', () => record(b.date || date.value), { class: 'btn main' })),
    el('details', {}, el('summary', {}, '구글 시트에서 옮겨 붙이기'), el('p', { class: 'dim' }, '시트의 "기본" 탭에서 첫 계좌의 원금부터 마지막 계좌의 예수금까지 끌어 복사한 뒤, 여기 첫 계좌의 원금 칸에 붙여 넣습니다. 계좌 순서가 시트와 같아야 합니다. 한 열만 복사해 붙여도 됩니다.')),
    mine.length > 0 && el('div', { class: 'mine' }, el('h3', {}, '시세 화면에 적은 보유 기록'), el('p', { class: 'dim' }, '수량과 지금 시세로 계산한 금액입니다. 미국 종목은 산 금액도 지금 환율로 바꿉니다.'),
      el('ul', { class: 'holds' }, mine.map((h) => {
        const a = b.accounts.find((x) => x.kind !== 'cash' && flat(linkName(x)) === flat(h.name)), same = a && a.cost === Math.round(h.cost) && a.value === Math.round(h.value);
        return el('li', {}, el('b', {}, h.name, el('small', {}, `${h.n}종목`)), el('span', {}, won(h.value), el('small', {}, gain(h.value - h.cost))), a && (same ? el('small', { class: 'dim' }, '표와 같음') : button('표에 넣기', () => { a.cost = Math.round(h.cost); a.value = Math.round(h.value); inputs.forEach((x) => { x.node.set(x.a[x.key]); }); edited(); toast(`${title(a)}에 넣었습니다.`); }, { class: 'btn small' })));
      }))));
}
function editAccount(a) {
  const b = S.book, KIND = ['투자(원금, 평가액, 예수금)', '은행과 현금(예수금만)'], move = (n) => { const i = b.accounts.indexOf(a), j = i + n; if (j < 0 || j >= b.accounts.length) return; b.accounts.splice(i, 1); b.accounts.splice(j, 0, a); saveBook(); draw(); toast(`${title(a)}: ${j + 1}번째`); };
  const d = formDialog(a ? '계좌 고치기' : '계좌 추가', [['org', '증권사나 은행', 'text!'], ['use', '용도 (예: ISA, 연금Ⅰ)', 'text'], ['no', '계좌 (번호 앞자리처럼 알아볼 표시)', 'text'], ['kind', '적을 칸', 'pick!', KIND], ['link', '가계부에 보낼 이름 (예: 토스증권, 연금(1))', 'text'], ['end', '정리할 계좌인가요?', 'pick!', ['아니요', '예']]],
    a ? { ...a, kind: KIND[+(a.kind === 'cash')], end: a.end ? '예' : '아니요' } : {}, async (v) => {
      const next = { org: v.org.trim(), use: v.use.trim(), no: v.no.trim(), link: v.link.trim(), kind: v.kind === KIND[1] ? 'cash' : 'invest', end: v.end === '예' };
      if (!next.org) throw new Error('증권사나 은행 이름을 적어 주세요.');
      if (next.kind === 'cash') { if (a && (a.cost || a.value) && !confirm('원금과 평가액이 지워집니다. 바꿀까요?')) throw new Error('바꾸지 않았습니다.'); next.cost = next.value = 0; }
      if (a) Object.assign(a, next); else {
        const one = { id: `n${Date.now().toString(36)}`, cost: 0, value: 0, cash: 0, ...next }, last = b.accounts.findLastIndex((x) => x.kind === 'invest');
        if (b.accounts.length >= 40) throw new Error('계좌는 40개까지 넣을 수 있습니다.');
        b.accounts.splice(next.kind === 'cash' ? b.accounts.length : last + 1, 0, one);
      }
      saveBook(); draw();
    });
  if (a) d.querySelector('form').prepend(el('div', { class: 'row' }, button('위로', () => move(-1), { class: 'btn small' }), button('아래로', () => move(1), { class: 'btn small' }), button('계좌 지우기', () => { if (!confirm(`${title(a)} 계좌를 표에서 지울까요? 일자별 기록은 그대로 남습니다.`)) return; b.accounts = b.accounts.filter((x) => x !== a); delete b.plan[a.id]; d.close(); saveBook(); draw(); }, { class: 'btn small' })));
}

// ---------- 일자별 ----------
const same = (a, b) => ['cost', 'value', 'cash', 'out'].every((k) => a[k] === b[k]);
async function send(list) { S.days = (await ask('days', { list })).days; }
// 계좌 표의 합계를 그 날짜의 기록으로 남깁니다. 이미 적은 인출 금액은 그대로 둡니다.
async function record(date) {
  const t = total(S.book.accounts), old = S.days.find((d) => d.date === date), d = { date, cost: t.cost, value: t.value, cash: t.cash, out: old?.out || 0 };
  if (!t.sum && !t.cost) { toast('계좌 표에 금액을 먼저 적어 주세요.'); return; }
  if (old && !same(old, d) && !confirm(`${dot(date)} 기록이 이미 있습니다. 지금 합계로 바꿀까요?`)) return;
  try { await send([d]); toast(`${dot(date)} 기록을 남겼습니다.`, '일자별 보기', () => { location.hash = 'daily'; }); } catch (e) { if (e.status !== 401) toast(`기록하지 못했습니다. ${e.message}`); }
}
let shown = 60, days = 0;
export function dailyPage(view, at) {
  const page = (...x) => view.replaceChildren(el('div', { class: 'wrap page' }, ...x));
  if (!S.book) { page(el('div', { class: 'title' }, el('h1', {}, '일자별')), noBook()); return; }
  const list = daily(S.days), last = list.at(-1), sums = total(S.book.accounts), form = {}, preview = el('dl', { class: 'facts' }), error = el('p', { class: 'error', role: 'alert', hidden: true }), note = el('p', { class: 'dim' });
  const FIELDS = [['cost', '원금'], ['value', '평가액'], ['cash', '예수금'], ['out', '투자금 인출']];
  const date = el('input', { type: 'date', value: at || ymd(), max: '2099-12-31', required: true, onchange: () => { date.value ||= ymd(); load(); } });
  const now = () => ({ date: date.value, ...form });
  const paint = () => {
    const d = daily([...S.days.filter((x) => x.date !== date.value), now()]).find((x) => x.date === date.value);
    preview.replaceChildren(...[['손익', gain(d.gain)], ['수익률', rate(d.rate)], ['평가액+예수금', won(d.sum)], ['전일대비', d.diff == null ? '-' : gain(d.diff)]].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))));
  };
  const inputs = Object.fromEntries(FIELDS.map(([k, n], i) => [k, amountInput(0, (v) => { form[k] = v; paint(); }, { 'aria-label': n, placeholder: '0', enterkeyhint: i < 3 ? 'next' : 'done', onkeydown: (e) => { if (e.key === 'Enter' && i < 3 && !e.isComposing) { e.preventDefault(); inputs[FIELDS[i + 1][0]].focus(); } } })]));
  const fill = (d) => { for (const [k] of FIELDS) { form[k] = d[k] || 0; inputs[k].set(form[k]); } paint(); };
  const ok = el('button', { class: 'btn main' }, '저장'), del = button('이 기록 지우기', async () => {
    if (!confirm(`${dot(date.value)} 기록을 지울까요?`)) return;
    try { S.days = (await ask('days', { remove: date.value })).days; toast('지웠습니다.'); dailyPage(view); } catch (e) { toast(e.message); }
  }, { class: 'btn' });
  const again = button('계좌 합계로 바꾸기', () => { fill({ ...sums, out: form.out }); again.hidden = true; note.textContent = '계좌 표의 지금 합계를 넣었습니다. 저장을 눌러야 바뀝니다.'; }, { class: 'btn small' });
  const load = () => {
    const old = S.days.find((d) => d.date === date.value);
    del.hidden = !old;
    again.hidden = !old || !(sums.sum || sums.cost) || date.value !== (S.book.date || ymd()) || same(old, { ...sums, out: old.out });
    fill(old || (sums.sum || sums.cost ? { ...sums, out: 0 } : {}));
    note.textContent = old ? '이미 남긴 기록입니다. 고친 뒤 저장하면 바뀝니다.' : sums.sum || sums.cost ? '계좌 표의 합계를 넣어 두었습니다. 다르면 고쳐 주세요.' : '금액을 적고 저장합니다. 계좌 표를 먼저 적으면 합계가 저절로 들어옵니다.';
  };
  const box = el('form', { class: 'card form day', onsubmit: async (e) => {
    e.preventDefault(); error.hidden = true;
    if (!form.cost && !form.value && !form.cash && !form.out) { error.textContent = '금액을 하나 이상 적어 주세요.'; error.hidden = false; return; }
    ok.disabled = true;
    try { await send([now()]); toast(`${dot(date.value)} 기록을 저장했습니다.`); dailyPage(view); } catch (x) { error.textContent = x.message; error.hidden = false; ok.disabled = false; }
  } }, el('label', { class: 'field' }, el('span', {}, '일자'), date), el('div', { class: 'pair' }, FIELDS.map(([k, n]) => el('label', { class: 'field' }, el('span', {}, n), inputs[k]))), note, again, preview, error, el('div', { class: 'row end' }, del, ok));
  const chart = el('div', { class: 'chart', id: 'sum', tabindex: 0, role: 'img' }), body = el('tbody'), more = button('더 보기', () => { shown += 120; rows(); }, { class: 'btn wide' });
  const rows = () => {
    body.replaceChildren(...[...list].reverse().slice(0, shown).map((d) => el('tr', {}, el('th', { scope: 'row' }, el('button', { type: 'button', class: 'name', title: '고치기', onclick: () => { date.value = d.date; load(); box.scrollIntoView({ behavior: 'smooth' }); } }, el('b', {}, dot(d.date)))),
      ...[['원금', won(d.cost)], ['평가액', won(d.value)], ['손익', gain(d.gain)], ['수익률', rate(d.rate)], ['예수금', won(d.cash)], ['평가액+예수금', won(d.sum)], ['전일대비', d.diff == null ? '-' : gain(d.diff)], ['누적 수익', d.acc == null ? '-' : gain(d.acc)], ['투자금 인출', d.out ? won(d.out) : '-']].map(([k, v]) => el('td', { 'data-k': k, class: (k === '투자금 인출' && !d.out) ? 'empty' : '' }, v)))));
    more.hidden = list.length <= shown;
  };
  const seg = el('div', { class: 'seg', role: 'group', 'aria-label': '그래프 기간' }, [[31, '1개월'], [92, '3개월'], [0, '전체']].map(([n, t]) => button(t, () => { days = n; graph(); }, { 'data-d': n })));
  const graph = () => {
    seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.d === days)));
    const from = days ? ymd(new Date(Date.parse(last.date) - days * 864e5)) : '', s = list.filter((d) => d.date >= from), n = s.length;
    lineChart(chart, { series: [{ data: s.map((d) => d.sum), color: 'usStock' }, { data: s.map((d) => d.cost), color: 'cash' }], fmtY: short, xLabels: [...new Set([0, Math.floor((n - 1) / 2), n - 1])].map((k) => [k, dot(s[k].date).slice(6)]), tip: (k) => [dot(s[k].date), won(s[k].sum), `원금 ${won(s[k].cost)}`], label: `평가액과 예수금 합계 그래프. ${dot(s[0].date)} ${won(s[0].sum)}, ${dot(s[n - 1].date)} ${won(s[n - 1].sum)}.` });
  };
  page(el('div', { class: 'title' }, el('h1', {}, '일자별'), button('시트에서 붙여넣기', () => pasteDays(view), { class: 'btn small' })),
    el('div', { class: 'plan' }, box, el('div', { class: 'result' }, last ? [el('p', { class: 'dim' }, `${dot(last.date)} 평가액+예수금`), el('p', { class: 'big' }, won(last.sum)),
      el('ul', { class: 'legend' }, el('li', {}, '누적 수익 ', el('b', {}, last.acc == null ? '-' : gain(last.acc))), el('li', {}, '총인출금액 ', el('b', {}, won(outs(S.days))))), list.length > 1 && [el('div', { class: 'bar' }, seg, el('ul', { class: 'legend' }, el('li', { class: 'usStock' }, el('i'), '평가액+예수금'), el('li', { class: 'cash' }, el('i'), '원금'))), chart]] : el('p', { class: 'dim' }, '기록이 두 개 이상 모이면 흐름을 그래프로 보여 줍니다.'))),
    list.length > 0 && el('section', { class: 'card' }, el('h2', {}, `기록 ${list.length}개`), el('p', { class: 'dim' }, '날짜를 누르면 고칠 수 있습니다. 인출한 날에는 인출하기 전 평가액과 예수금을 적습니다. 합계에서 인출한 돈을 뺍니다.'), el('div', { class: 'scroll' }, el('table', { class: 'grid7 days' }, el('thead', {}, el('tr', {}, ['일자', '원금', '평가액', '손익', '수익률', '예수금', '평가액+예수금', '전일대비', '누적 수익', '투자금 인출'].map((t) => el('th', { scope: 'col' }, t)))), body)), more,
      el('p', { class: 'dim' }, '전일대비는 바로 앞 기록과의 차이입니다. 누적 수익은 첫 기록 뒤로 늘어난 금액에 인출한 돈을 더한 값입니다. 새로 넣은 돈도 늘어난 금액에 들어갑니다.')));
  load(); rows();
  if (list.length > 1) graph();
}
function pasteDays(view) {
  formDialog('시트에서 붙여넣기', [['text', '"일자별" 탭에서 일자부터 투자금 인출까지 열 개 열을 끌어 복사해 붙여 넣으세요', 'long!']], {}, async (v) => {
    const list = readDays(v.text), old = list.filter((d) => S.days.some((x) => x.date === d.date && !same(x, d))).length;
    if (!list.length) throw new Error('날짜와 금액이 있는 줄을 찾지 못했습니다. 일자 열부터 복사했는지 확인해 주세요.');
    if (!confirm(`${dot(list[0].date)}부터 ${dot(list.at(-1).date)}까지 ${list.length}일치를 넣습니다.${old ? ` 이미 있는 ${old}일은 새 금액으로 바뀝니다.` : ''} 계속할까요?`)) throw new Error('넣지 않았습니다.');
    await send(list); dailyPage(view); toast(`${list.length}일치를 넣었습니다.`);
  });
}
