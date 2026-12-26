// 에스비 증권: 로그인, 첫 화면, 시세, 뉴스
import { hills, lineChart, spark } from './chart.js';
import { $, ask, button, dialog, el, formDialog, pct, session, toast, tone, when, won } from './common.js';
import { calc, strategy } from './plan.js';

export const G = { krStock: ['국내 개별주', 'kr'], usStock: ['미국 개별주', 'us'], krEtf: ['국내 ETF', 'kr'], usEtf: ['미국 ETF', 'us'] };
const PAGES = { home: ['홈', home], market: ['시세', market], strategy: ['투자전략', () => strategy(view)], news: ['뉴스', news], calc: ['적립 계산기', () => calc(view)] };
const view = $('#view'), ui = { sel: '', tab: 'all', q: '', sort: 'base', days: 65, news: 'market' }, papers = {};
export const S = { items: [], settings: {}, fx: 0 };
let q = null, page = '', timer;

export const usd = (i) => i.group.startsWith('us');
export const money = (i, v) => (usd(i) ? `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : won(v));
// 보유 기록: 종목마다 [계좌, 수량, 평균 매수가(그 종목의 통화)]
const holds = (i) => S.settings.hold?.[i.id] || [];
function held() {
  const box = {};
  for (const i of S.items) for (const [name, n, avg] of holds(i)) { const fx = usd(i) ? S.fx : 1, a = (box[name] ||= { name, cost: 0, value: 0, n: 0 }); a.cost += n * avg * fx; a.value += n * (i.price || avg) * fx; a.n++; }
  return Object.values(box);
}
function editHold(i, k, done) {
  const h = holds(i)[k], number = (v) => parseFloat(String(v).replace(/[^\d.]/g, '')) || 0;
  formDialog(h ? '보유 기록 고치기' : '보유 기록 추가', [['name', '계좌 이름 (예: 토스증권, ISA)', 'text!'], ['n', '수량 (0으로 저장하면 지워집니다)', 'text!'], ['avg', `평균 매수가 (${usd(i) ? '달러' : '원'})`, 'text!']], h ? { name: h[0], n: String(h[1]), avg: String(h[2]) } : { name: held()[0]?.name || '' }, async (d) => {
    const list = [...holds(i)], row = [d.name.trim(), number(d.n), number(d.avg)];
    if (row[1] && !row[2]) throw new Error('평균 매수가를 숫자로 적어 주세요.');
    if (h) list.splice(k, 1, row); else list.push(row);
    (S.settings.hold ||= {})[i.id] = list.filter((x) => x[0] && x[1] > 0); save(); done();
  });
}
const gain = (cost, value) => el('small', { class: tone(value - cost) }, `${value >= cost ? '+' : '-'}${won(Math.abs(value - cost))}${cost ? ` (${pct((value / cost - 1) * 100)})` : ''}`);
export const live = () => S.items.filter((i) => i.price);
const back = (i, n) => { const s = i.series.slice(-n - 1); return s.length > n / 2 ? (i.price / s[0] - 1) * 100 : null; };
const flag = (g) => el('img', { src: `static/flag-${G[g][1]}.webp`, width: 26, height: 26, alt: '' });

// ---------- 자료 ----------
function put(quotes) {
  q = quotes; S.fx = q.fx;
  for (const i of S.items) {
    const v = q.items[i.id];
    if (!v) { i.price = 0; continue; }
    const n = v.c.length;
    Object.assign(i, { series: v.c, dates: v.d, time: v.time, price: v.c[n - 1], prev: v.c[Math.max(0, n - 2)] });
    i.rate = (i.price / i.prev - 1) * 100;
  }
}
function take(s) { S.items = s.items; S.settings = s.settings; put(s.quotes); if (!S.items.some((i) => i.id === ui.sel)) ui.sel = S.items[0]?.id || ''; }
let saving = Promise.resolve();
// 저장은 차례대로 하나씩 보냅니다. 연달아 바꾸면 마지막 상태만 보냅니다.
export function save() {
  clearTimeout(timer);
  timer = setTimeout(() => { timer = 0; saving = saving.then(send); }, 700);
}
async function send() {
  try { S.settings.rev = (await ask('save', { rev: S.settings.rev, settings: S.settings })).rev; }
  catch (e) { if (e.status === 401) return; if (e.status === 409) toast(e.message, '새로 고침', () => location.reload()); else toast(`저장하지 못했습니다. ${e.message}`, '다시 저장', save); }
}
addEventListener('beforeunload', (e) => { if (timer) e.preventDefault(); });
let busy = false;
async function refresh(force) {
  if (busy) return;
  busy = true;
  document.querySelectorAll('.reload').forEach((b) => { b.disabled = true; b.textContent = '받는 중'; });
  try { put((await ask('quotes', { force })).quotes); } catch (e) { if (e.status !== 401) toast(`시세를 새로 받지 못했습니다. ${e.message}`); }
  busy = false;
  // 글을 쓰는 중이면 화면을 다시 그리지 않습니다
  if (session.get() && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && ['home', 'market', 'strategy'].includes(page)) draw(); else document.querySelectorAll('.reload').forEach((b) => { b.disabled = false; b.textContent = '새로 받기'; });
}
setInterval(() => { if (session.get() && q && !document.hidden && Date.now() - q.at > 5 * 60000) refresh(); }, 60000);
export function stampBar() {
  const bad = (q.failed || []).map((id) => (id === 'fx' ? '환율' : S.items.find((i) => i.id === id)?.name)).filter(Boolean);
  return el('div', { class: 'stamp' }, el('span', {}, q.at ? `${when(q.at)}에 받음` : '아직 받은 시세가 없습니다'), bad.length > 0 && el('span', { class: 'late' }, `마지막 시세로 표시: ${bad.length > 3 ? `${bad.length}개` : bad.join(', ')}`), button('새로 받기', () => refresh(true), { class: 'btn small reload', disabled: busy }));
}

// ---------- 첫 화면 ----------
function home() {
  const list = live(), up = list.filter((i) => tone(i.rate) === 'up').length, down = list.filter((i) => tone(i.rate) === 'down').length;
  // 그룹 흐름: 종목마다 석 달 전을 1로 두고 평균
  const lines = Object.keys(G).map((id) => {
    const a = list.filter((i) => i.group === id && i.series.length >= 60).map((i) => i.series.slice(-60));
    return { id, line: a.length ? Array.from({ length: 60 }, (_, k) => a.reduce((s, x) => s + x[k] / x[0], 0) / a.length) : null };
  }).filter((x) => x.line);
  const memos = S.items.filter((i) => S.settings.memo[i.id]), mine = held(), heads = el('ul', { class: 'heads' }, el('li', { class: 'dim' }, '뉴스를 불러오는 중입니다.'));
  view.replaceChildren(
    el('section', { class: 'hero' }, hills(lines),
      el('div', { class: 'wrap' }, el('div', { class: 'say' },
        el('h1', {}, !list.length ? '아직 받은 시세가 없습니다' : up === down ? [`오른 종목과 내린 종목이`, el('br'), `${up}개씩 같습니다`] : [`${list.length}종목 가운데`, el('br'), el('em', { class: up > down ? 'up' : 'down' }, `${Math.max(up, down)}종목`), `이 ${up > down ? '올랐습니다' : '내렸습니다'}`]),
        stampBar(),
        el('p', { class: 'fx' }, '원/달러 환율 ', el('b', {}, S.fx ? `${S.fx.toLocaleString('ko-KR')}원` : '없음')),
        lines.length > 0 && el('ul', { class: 'ridge' }, lines.map(({ id, line }) => { const r = (line.at(-1) - 1) * 100; return el('li', { class: id }, el('i'), G[id][0], el('b', { class: tone(r) }, pct(r))); }), el('li', { class: 'dim' }, '산의 능선은 최근 3개월 평균 흐름입니다'))),
      el('img', { class: 'me', src: 'static/character.webp', width: 755, height: 789, alt: '' }))),
    el('div', { class: 'wrap boards' }, Object.keys(G).map((g) => el('section', { class: `board ${g}` }, el('h2', {}, flag(g), G[g][0]),
      el('ul', {}, S.items.filter((i) => i.group === g).map((i) => el('li', {}, el('a', { href: `#market/${i.id}` }, el('span', {}, i.name), i.price ? el('b', { class: tone(i.rate) }, pct(i.rate)) : el('small', {}, '시세 없음')))))))),
    el('div', { class: 'wrap two' },
      el('section', {}, el('div', { class: 'head' }, el('h2', {}, '방금 나온 뉴스'), el('a', { href: '#news' }, '모두 보기')), heads),
      el('section', {}, mine.length > 0 && [el('div', { class: 'head' }, el('h2', {}, '내 보유 주식')), el('ul', { class: 'holds' }, mine.map((a) => el('li', {}, el('b', {}, a.name, el('small', {}, `${a.n}종목`)), el('span', {}, won(a.value), gain(a.cost, a.value))))), el('p', { class: 'dim' }, '미국 종목은 산 금액도 지금 환율로 바꿔 계산합니다.')], el('div', { class: 'head' }, el('h2', {}, '내 투자 메모')), memos.length ? el('ul', { class: 'memos' }, memos.map((i) => el('li', { class: i.group }, el('a', { href: `#market/${i.id}` }, el('b', {}, i.name), el('p', {}, S.settings.memo[i.id]))))) : el('p', { class: 'dim' }, '시세 화면에서 종목을 고르고 산 이유나 지켜볼 점을 적어 두면 여기에 모입니다.'))));
  getNews('market').then((d) => heads.replaceChildren(...d.items.slice(0, 6).map(newsRow)), (e) => heads.replaceChildren(el('li', { class: 'dim' }, e.message)));
}

// ---------- 시세 ----------
const SORT = { base: ['기본순', () => 0], up: ['상승률 높은순', (a, b) => (b.rate ?? -99) - (a.rate ?? -99)], down: ['하락률 높은순', (a, b) => (a.rate ?? 99) - (b.rate ?? 99)], name: ['이름순', (a, b) => a.name.localeCompare(b.name, 'ko')] };
function market() {
  const list = el('ul', { class: 'list' }), detail = el('div', { class: 'card detail', id: 'detail' }), tabs = el('div', { class: 'chips', role: 'group', 'aria-label': '종목 분류' });
  const rows = () => {
    tabs.replaceChildren(...[['all', '전체'], ...Object.entries(G).map(([k, v]) => [k, v[0]]), ['fav', '관심']].map(([k, n]) => button(n, () => { ui.tab = k; rows(); tabs.querySelector('[aria-pressed=true]').focus(); }, { 'aria-pressed': String(ui.tab === k) })));
    const s = ui.q.toLowerCase().replace(/\s+/g, ''), a = S.items.filter((i) => (ui.tab === 'all' || (ui.tab === 'fav' ? S.settings.fav.includes(i.id) : i.group === ui.tab)) && (!s || (i.name + i.code).toLowerCase().replace(/\s+/g, '').includes(s))).sort(SORT[ui.sort][1]);
    list.replaceChildren(...(a.length ? a.map((i) => el('li', {}, el('button', { type: 'button', class: i.group, 'aria-current': String(i.id === ui.sel), onclick: () => { history.replaceState(null, '', `#market/${i.id}`); ui.sel = i.id; rows(); show(); if (matchMedia('(max-width:900px)').matches) detail.scrollIntoView({ behavior: 'smooth' }); } },
      el('span', {}, el('b', {}, i.name, S.settings.fav.includes(i.id) && el('i', { class: 'star' }, '★')), el('small', {}, G[i.group][0])), i.price ? spark(i.series) : el('span'), el('span', { class: 'pr' }, i.price ? [el('b', {}, money(i, i.price)), el('small', { class: tone(i.rate) }, pct(i.rate))] : el('small', {}, '시세 없음'))))) : [el('li', { class: 'dim' }, s ? '검색 결과가 없습니다.' : '이 분류에는 종목이 없습니다.')]));
  };
  const show = () => { const i = S.items.find((x) => x.id === ui.sel); if (i) one(detail, i, rows); else detail.replaceChildren(el('p', { class: 'dim' }, '종목을 추가해 주세요.')); };
  view.replaceChildren(el('div', { class: 'wrap page' },
    el('div', { class: 'title' }, el('h1', {}, '시세'), stampBar()),
    el('div', { class: 'market' },
      el('div', { class: 'card' }, el('div', { class: 'tools' }, el('input', { type: 'search', placeholder: '종목명이나 코드', 'aria-label': '종목 검색', value: ui.q, oninput: (e) => { ui.q = e.target.value; rows(); } }),
        el('select', { 'aria-label': '정렬', onchange: (e) => { ui.sort = e.target.value; rows(); } }, Object.entries(SORT).map(([k, v]) => el('option', { value: k, selected: ui.sort === k }, v[0])))), tabs, list, button('종목 추가', () => edit(), { class: 'btn wide' })), detail)));
  rows(); show();
}
function one(box, i, rows) {
  const chart = el('div', { class: 'chart', id: 'price', tabindex: 0, role: 'img' }), hilo = el('p', { class: 'dim' }), fav = () => S.settings.fav.includes(i.id);
  const range = el('div', { class: 'seg', role: 'group', 'aria-label': '차트 기간' }, [[22, '1개월'], [65, '3개월'], [250, '1년']].map(([d, n]) => button(n, () => { ui.days = d; line(); }, { 'data-d': d })));
  const line = () => {
    range.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.d === ui.days)));
    const s = i.series.slice(-ui.days), ds = i.dates.slice(-ui.days), n = s.length, day = (k) => { const [y, m, d] = ds[k].split('-'); return `${ds[0].slice(0, 4) === ds[n - 1].slice(0, 4) ? '' : `${y}. `}${+m}. ${+d}.`; };
    hilo.textContent = `${n < ui.days * .8 ? `거래 ${n}일치, ` : ''}최고 ${money(i, Math.max(...s))}, 최저 ${money(i, Math.min(...s))}`;
    lineChart(chart, { series: [{ data: s, color: i.group }], fmtY: (v) => (usd(i) ? `$${v.toLocaleString('en-US')}` : v.toLocaleString('ko-KR')), xLabels: [...new Set([0, Math.floor((n - 1) / 2), n - 1])].map((k) => [k, day(k)]), tip: (k) => [day(k), money(i, s[k])], label: `${i.name} 종가 그래프. 시작 ${money(i, s[0])}, 마지막 ${money(i, s[n - 1])}. 좌우 화살표로 날짜별 값을 볼 수 있습니다.` });
  };
  const star = button('', () => { S.settings.fav = fav() ? S.settings.fav.filter((x) => x !== i.id) : [...S.settings.fav, i.id]; paint(); rows(); save(); }, { class: 'btn small' });
  const paint = () => { star.textContent = fav() ? '★ 관심 종목' : '☆ 관심 추가'; star.setAttribute('aria-pressed', String(fav())); };
  paint();
  const memo = el('textarea', { rows: 4, maxlength: 2000, placeholder: '산 이유, 지켜볼 점, 정리할 조건을 적어 두세요.', oninput: () => { S.settings.memo[i.id] = memo.value; save(); } });
  memo.value = S.settings.memo[i.id] || '';
  const lo = i.price ? Math.min(...i.series) : 0, hi = i.price ? Math.max(...i.series) : 0;
  box.className = `card detail ${i.group}`;
  box.replaceChildren(...[
    el('div', { class: 'head' }, el('div', {}, el('h2', {}, i.name), el('p', { class: 'dim' }, `${G[i.group][0]} · ${i.code}${i.price ? ` · ${when(i.time)} 시세` : ''}`)), star),
    i.price ? [el('p', { class: 'price' }, el('strong', {}, money(i, i.price)), el('span', { class: tone(i.rate) }, `${pct(i.rate)} (${i.price >= i.prev ? '+' : '-'}${money(i, Math.abs(i.price - i.prev))})`), usd(i) && S.fx && el('small', {}, `약 ${won(i.price * S.fx)}`)),
      el('p', {}, i.desc), el('div', { class: 'bar' }, range, hilo), chart,
      el('dl', { class: 'facts' }, [['1개월', 21], ['3개월', 63], ['1년', 243]].map(([n, d]) => { const r = back(i, d); return el('div', {}, el('dt', {}, `${n} 전보다`), el('dd', { class: r == null ? 'dim' : tone(r) }, r == null ? '기록 없음' : pct(r))); }),
        el('div', { class: 'spot' }, el('dt', {}, '1년 가격 범위에서 지금 위치'), el('dd', {}, el('span', { class: 'track', style: { '--at': `${hi > lo ? (i.price - lo) / (hi - lo) * 100 : 50}%` } }, el('i')), el('small', {}, el('span', {}, money(i, lo)), el('span', {}, money(i, hi))))))]
      : el('p', { class: 'dim' }, '이 종목의 시세를 아직 받지 못했습니다. 종목코드를 확인하거나 새로 받기를 눌러 주세요.'),
    el('div', { class: 'head hold' }, el('h3', {}, '보유 기록'), button('추가', () => editHold(i, -1, () => one(box, i, rows)), { class: 'btn small' })),
    holds(i).length > 0 && el('ul', { class: 'holds' }, holds(i).map(([name, n, avg], k) => { const fx = usd(i) ? S.fx : 1; return el('li', {}, el('b', {}, name, el('small', {}, `${n.toLocaleString('ko-KR')}주, 평균 ${money(i, avg)}`)), el('span', {}, won(n * (i.price || avg) * fx), gain(n * avg * fx, n * (i.price || avg) * fx)), button('고치기', () => editHold(i, k, () => one(box, i, rows)), { class: 'btn small' })); })),
    el('label', { class: 'field' }, el('span', {}, '내 투자 메모'), memo),
    el('div', { class: 'row' }, button('이 종목 뉴스', () => { ui.news = i.id; location.hash = 'news'; }, { class: 'btn small' }), button('종목 고치기', () => edit(i), { class: 'btn small' }), button('목록에서 빼기', async () => {
      if (!confirm(`${i.name}을(를) 목록에서 뺄까요? 메모와 보유 기록도 함께 지워집니다.`)) return;
      try { await settle(); take(await ask('remove', { id: i.id })); toast(`${i.name}을(를) 뺐습니다.`); draw(); } catch (e) { toast(e.message); }
    }, { class: 'btn small' }))].flat().filter(Boolean));
  if (i.price) line();
}
// 저장 대기 중인 메모를 먼저 보냅니다
async function settle() { if (timer) { clearTimeout(timer); timer = 0; saving = saving.then(send); } await saving; }
function edit(i) {
  const names = Object.values(G).map((v) => v[0]);
  formDialog(i ? '종목 고치기' : '종목 추가', [['group', '분류', 'pick!', names], ['name', '이름', 'text!'], ['code', '종목코드 (예: 005930, AAPL)', 'text!'], ['desc', '설명', 'text'], ['news', '뉴스 검색어 (비우면 이름으로 찾음)', 'text'], ['us', '미국 자산에 투자하는 국내 ETF인가요?', 'pick!', ['아니요', '예']]],
    i ? { ...i, group: G[i.group][0], us: i.us ? '예' : '아니요' } : {}, async (d) => {
      await settle();
      const before = new Set(S.items.map((x) => x.id));
      take(await ask('item', { id: i?.id, data: { ...d, group: Object.keys(G)[names.indexOf(d.group)], us: d.us === '예' } }));
      ui.sel = i?.id || S.items.find((x) => !before.has(x.id)).id; ui.tab = 'all'; ui.q = '';
      history.replaceState(null, '', `#market/${ui.sel}`);
      toast('저장했습니다.'); draw();
    });
}

// ---------- 뉴스 ----------
async function getNews(key, force) {
  const old = papers[key];
  if (old && !force && Date.now() - old.at < 5 * 60000) return old;
  return (papers[key] = await ask('news', { key, force }));
}
function ago(t) {
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return !t ? '' : m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
}
const named = (title) => S.items.filter((i) => i.group.endsWith('Stock') && (i.name.length < 3 ? new RegExp(`(^|[^A-Za-z가-힣])${i.name.replace(/[^\w가-힣]/g, '')}(㈜|\\(주\\)|[,\\s·…]|$)`).test(title) : title.includes(i.name)));
const newsRow = (n) => el('li', {}, el('a', { href: n.link, target: '_blank', rel: 'noopener noreferrer' }, n.title), el('p', {}, `${n.source} · ${ago(n.time)}`, named(n.title).map((i) => el('a', { class: `tag ${i.group}`, href: `#market/${i.id}` }, i.name))));
function news() {
  const list = el('ul', { class: 'news' }), at = el('span', { role: 'status' }), find = el('input', { type: 'search', placeholder: '제목에서 찾기', 'aria-label': '기사 제목 검색', oninput: () => paint() });
  let data = null, turn = 0;
  const seg = el('div', { class: 'seg', role: 'group', 'aria-label': '뉴스 분류' }, [['market', '증시'], ['economy', '경제']].map(([k, n]) => button(n, () => load(k), { 'data-k': k })));
  const pick = el('select', { 'aria-label': '종목별 뉴스', onchange: () => load(pick.value || 'market') }, el('option', { value: '' }, '종목별 뉴스'), Object.entries(G).map(([g, v]) => el('optgroup', { label: v[0] }, S.items.filter((i) => i.group === g).map((i) => el('option', { value: i.id }, i.name)))));
  const paint = () => {
    if (!data) return;
    const s = find.value.trim().toLowerCase(), a = data.items.filter((n) => !s || `${n.title}${n.source}`.toLowerCase().includes(s));
    list.replaceChildren(...(a.length ? a.map(newsRow) : [el('li', { class: 'dim' }, s ? '검색어가 들어간 기사가 없습니다.' : '최근 기사가 없습니다.')]));
    at.textContent = `${when(data.at)} 기준${data.failed.length ? ` (${data.failed.join(', ')}은 받지 못함)` : ''}`;
  };
  const load = async (key, force) => {
    const my = ++turn;
    ui.news = key; data = null;
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === key)));
    pick.value = S.items.some((i) => i.id === key) ? key : '';
    at.textContent = '불러오는 중'; list.replaceChildren(...Array.from({ length: 5 }, () => el('li', { class: 'ghost' })));
    try { const d = await getNews(key, force); if (my === turn) { data = d; paint(); } } catch (e) { if (my === turn) { at.textContent = ''; list.replaceChildren(el('li', { class: 'dim' }, e.message)); } }
  };
  view.replaceChildren(el('div', { class: 'wrap page' }, el('div', { class: 'title' }, el('h1', {}, '뉴스'), el('div', { class: 'stamp' }, at, button('새로 받기', () => load(ui.news, true), { class: 'btn small' }))),
    el('div', { class: 'tools news-tools' }, seg, pick, find), list, el('p', { class: 'dim' }, '제목을 누르면 언론사 원문이 새 창에서 열립니다. 출처: 연합뉴스, 한국경제, Google 뉴스')));
  load(ui.news);
}

// ---------- 화면 이동 ----------
function draw() {
  const [p, id] = location.hash.slice(1).split('/');
  page = PAGES[p] ? p : 'home';
  if (id && S.items.some((i) => i.id === id)) ui.sel = id;
  document.title = page === 'home' ? '에스비 증권' : `${PAGES[page][0]} | 에스비 증권`;
  $('#nav').querySelectorAll('a').forEach((a) => (a.hash === `#${page}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  PAGES[page][1]();
}
addEventListener('hashchange', () => { if (q) { draw(); scrollTo(0, 0); } });
let wide = innerWidth;
addEventListener('resize', () => { if (q && innerWidth !== wide) { wide = innerWidth; clearTimeout(draw.t); draw.t = setTimeout(() => { if (!/INPUT|TEXTAREA/.test(document.activeElement?.tagName) && !$('dialog[open]')) draw(); }, 200); } });
$('#nav').append(...Object.entries(PAGES).map(([k, v]) => el('a', { href: `#${k}` }, v[0])));

function open(s) { take(s); $('#login').hidden = true; $('#app').hidden = false; draw(); if (Date.now() - q.at > 60000) refresh(); }
session.ended = () => { session.set(''); q = null; clearTimeout(timer); timer = 0; document.querySelectorAll('dialog').forEach((d) => d.remove()); view.replaceChildren(); $('#app').hidden = true; $('#login').hidden = false; };
$('#logout').addEventListener('click', async () => { await settle(); ask('logout').catch(() => {}); session.ended(); });
$('#login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, b = $('button', f), err = $('.error', f);
  err.hidden = true; b.disabled = true; b.textContent = '확인하는 중';
  try { const r = await ask('login', { password: f.password.value }); session.set(r.admin); f.reset(); open(r.state); } catch (x) { err.textContent = x.message; err.hidden = false; }
  b.disabled = false; b.textContent = '로그인';
});
if (session.get()) { const b = $('#login button'); b.disabled = true; b.textContent = '여는 중'; ask('state').then(open).catch((x) => { if (x.status !== 401) { $('#login .error').textContent = x.message; $('#login .error').hidden = false; } }).finally(() => { b.disabled = false; b.textContent = '로그인'; }); }
