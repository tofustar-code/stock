// 종목점검: 첫 화면 '이 종목 집중 탐구'(적합도 상위 세 종목)와 '내 기준으로 종목 보기'(적합도순 표)
// 점수 배분은 model.js의 FIT에서 바꿉니다. 사용자가 적은 전략과 기준, 받은 시세만으로 계산합니다.
import { G, S, back, getNews, groupLines, holds, live, money, newsRow, showNews, stampBar, usd } from './app.js?v=7';
import { flat, noBook, title } from './accounts.js?v=7';
import { hills, lineChart } from './chart.js?v=7';
import { button, el, pct, tone, won } from './common.js?v=7';
import { editLimit } from './guide.js?v=7';
import { FIT, average, check, fit, swing } from './model.js?v=7';
import { strategy } from './plan.js?v=7';

const PICKS = 3;
// 종목마다 기준과 견주고 적합도를 매겨 높은 순으로 늘어놓습니다
function ranked() {
  const b = S.book, s = strategy(), most = Math.max(...Object.values(s.w)), plans = {};
  for (const a of b.accounts) {
    if (a.kind === 'cash') continue;
    const sum = {};
    (b.plan[a.id] || []).forEach((name, k) => { if (name && b.slots[k]) sum[flat(name)] = (sum[flat(name)] || 0) + b.slots[k].w; });
    for (const [name, w] of Object.entries(sum)) (plans[name] ||= []).push({ account: title(a), w });
  }
  const weight = (p) => p.reduce((x, y) => x + y.w, 0), top = Math.max(0, ...S.items.map((i) => weight(plans[flat(i.name)] || [])));
  const list = live().map((i) => {
    const h = holds(i), n = h.reduce((a, x) => a + x[1], 0), avg = n ? h.reduce((a, x) => a + x[1] * x[2], 0) / n : 0, plan = plans[flat(i.name)] || [], c = check(i.series, avg, b.limit);
    return { i, n, avg, own: n > 0, plan, ...c, ...fit({ plan: weight(plan), top, group: s.w[i.group], most, out: s.ex.includes(i.id), ...c, limit: b.limit }) };
  });
  list.sort((x, y) => y.score - x.score || weight(y.plan) - weight(x.plan) || y.own - x.own || x.i.name.localeCompare(y.i.name, 'ko'));
  const known = new Set(S.items.map((i) => flat(i.name))), lost = [...new Set(Object.values(b.plan).flat())].filter((n) => n && !known.has(flat(n)));
  return { list, lost, planned: Object.keys(plans).length > 0, s };
}
const how = ({ lost, planned }) => el('details', { class: 'how' }, el('summary', {}, '적합도는 이렇게 계산합니다'),
  el('ul', {}, [[FIT.plan, '담을 종목', '투자전략의 계좌마다 담을 종목에 적었는지, 적은 비중이 큰지'], [FIT.group, '그룹 비율', '투자전략의 수량 계산에서 정한 그룹별 목표 비율이 큰지. 체크를 끈 종목은 0점'], [FIT.limit, '내 기준', '고점에서 내린 폭과 손절매 기준을 지키고 있는지'], [FIT.line, '흐름', '지금 값이 50일선 위에 있는지']].map(([p, n, t]) => el('li', {}, el('b', {}, `${n} ${p}점`), ` ${t}`))),
  !planned && el('p', {}, '아직 담을 종목을 적지 않아 나머지 항목으로만 견주었습니다. ', el('a', { href: '#strategy' }, '담을 종목 적기')),
  lost.length > 0 && el('p', {}, `담을 종목에 적었지만 시세 목록에서 같은 이름을 찾지 못해 뺀 것: ${lost.slice(0, 8).join(', ')}${lost.length > 8 ? ` 외 ${lost.length - 8}개` : ''}`),
  el('p', {}, '내가 정한 전략과 얼마나 맞는지 보는 점수입니다. 앞으로 오를 가능성을 뜻하지 않으며 매매 권유가 아닙니다.'));

// ---------- 이 종목 집중 탐구 ----------
const side = (v) => (v >= 0 ? '위' : '아래'), change = (v) => (v == null ? '기록 없음' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);
function notes(r, mid) {
  const { i } = r, l = S.book.limit, hi = Math.max(...i.series), m = swing(i.series), out = [];
  const big = [...r.plan].sort((a, b) => b.w - a.w)[0];
  out.push(['전략', `${big ? `${r.plan.length > 1 ? `계좌 ${r.plan.length}곳에` : `${big.account}에`} 담기로 한 종목입니다. 가장 큰 비중은 ${big.account}의 ${big.w}%입니다.` : '담을 종목에는 아직 적지 않았습니다.'} ${r.own ? `지금 ${r.n.toLocaleString('ko-KR')}주를 갖고 있습니다.` : '보유 기록은 없습니다.'}`]);
  out.push(['흐름', `최근 1개월 ${change(back(i, 21))}, 3개월 ${change(back(i, 63))}, 1년 ${change(back(i, 243))}입니다.${r.line == null ? '' : ` 지금 값은 50일선보다 ${Math.abs(r.line).toFixed(1)}% ${side(r.line)}입니다.`}`]);
  if (m) out.push(['변동', `최근 60거래일 동안 하루 평균 ${m.toFixed(1)}% 움직였습니다. 내 종목의 중간값 ${mid.toFixed(1)}%${Math.abs(m - mid) < .15 ? '와 비슷합니다.' : m > mid ? '보다 많이 움직입니다.' : '보다 적게 움직입니다.'}`]);
  const line = (v, name) => `${name} ${money(i, v)}(${i.price > v ? `지금보다 ${((1 - v / i.price) * 100).toFixed(1)}% 아래` : '이미 지남'})`;
  out.push(['기준', `내 기준이 되는 값은 ${[line(hi * (1 - l.trail[0] / 100), `고점 -${l.trail[0]}%`), line(hi * (1 - l.trail[1] / 100), `고점 -${l.trail[1]}%`), r.own && l.stop && line(r.avg * (1 - l.stop / 100), `손절매 -${l.stop}%`)].filter(Boolean).join(', ')}입니다.`]);
  const care = [r.marks.length && `${r.marks.join(', ')} 표시가 붙었습니다.`, r.out && '수량 계산에서 체크를 끈 종목입니다.', (usd(i) || i.us) && `미국 자산이라 원/달러 환율에도 영향을 받습니다.`, i.series.length < 200 && `시세 기록이 ${i.series.length}거래일뿐이라 1년 비교는 정확하지 않습니다.`].filter(Boolean);
  out.push(['확인', care.length ? care.join(' ') : '지금 걸린 기준이 없습니다.', care.length > 0]);
  return out;
}
function study(r, k, mid) {
  const { i } = r, chart = el('div', { class: 'chart', id: `study-${k}`, tabindex: 0, role: 'img' }), heads = el('ul', { class: 'heads' }, el('li', { class: 'dim' }, '뉴스를 불러오는 중입니다.'));
  const ma = i.series.length >= 114, memo = S.settings.memo[i.id];
  const node = el('article', { class: `card study ${i.group}` },
    el('div', { class: 'head' }, el('div', {}, el('h2', {}, `${k + 1}. ${i.name}`), el('p', { class: 'dim' }, [G[i.group][0], i.code, i.desc].filter(Boolean).join(' · '))), el('p', { class: 'fit' }, '적합도 ', el('b', {}, `${r.score}점`))),
    el('div', { class: 'plan' },
      el('div', {}, el('ul', { class: 'parts' }, r.parts.map(([n, got, max, why]) => el('li', {}, el('b', {}, n), el('span', { class: 'meter', 'aria-hidden': 'true' }, el('i', { style: { width: `${max ? got / max * 100 : 0}%` } })), el('span', {}, `${got}/${max}점`), el('small', {}, why)))),
        el('dl', { class: 'facts' }, [['산 값보다', r.buy], ['고점보다', r.high], ['50일선보다', r.line]].map(([n, v]) => el('div', {}, el('dt', {}, n), el('dd', { class: v == null ? 'dim' : tone(v) }, v == null ? (n === '산 값보다' ? '보유 없음' : '기록 없음') : pct(v)))))),
      el('div', {}, el('p', { class: 'price' }, el('strong', {}, money(i, i.price)), el('span', { class: tone(i.rate) }, pct(i.rate)), usd(i) && S.fx && el('small', {}, `약 ${won(i.price * S.fx)}`)),
        chart, el('ul', { class: 'legend' }, el('li', { class: i.group }, el('i'), '종가(최근 3개월)'), ma && el('li', { class: 'cash' }, el('i'), '50일선')))),
    el('ul', { class: 'checks' }, notes(r, mid).map(([n, t, warn]) => el('li', { class: warn ? 'warn' : '' }, el('b', {}, n), el('span', {}, t)))),
    memo && el('p', { class: 'memo' }, el('b', {}, '내 메모'), memo),
    el('div', { class: 'head' }, el('h3', {}, '최근 뉴스'), el('div', { class: 'row' }, button('뉴스 더 보기', () => showNews(i.id), { class: 'btn small' }), el('a', { class: 'btn small', href: `#market/${i.id}` }, '시세에서 보기'))), heads);
  getNews(i.id).then((d) => heads.replaceChildren(...(d.items.length ? d.items.slice(0, 3).map(newsRow) : [el('li', { class: 'dim' }, '최근 기사가 없습니다.')])), (e) => heads.replaceChildren(el('li', { class: 'dim' }, e.message)));
  return { node, draw: () => {
    const s = i.series.slice(-65), d = i.dates.slice(-65), n = s.length, day = (x) => `${+d[x].slice(5, 7)}. ${+d[x].slice(8)}.`, avg = ma && average(i.series, 50).slice(-65);
    lineChart(chart, { series: [{ data: s, color: i.group }, ...(avg ? [{ data: avg, color: 'cash' }] : [])], fmtY: (v) => (usd(i) ? `$${v.toLocaleString('en-US')}` : v.toLocaleString('ko-KR')), xLabels: [...new Set([0, Math.floor((n - 1) / 2), n - 1])].map((x) => [x, day(x)]), tip: (x) => [day(x), money(i, s[x]), ...(avg ? [`50일선 ${money(i, avg[x])}`] : [])], label: `${i.name} 최근 3개월 종가 그래프. 시작 ${money(i, s[0])}, 마지막 ${money(i, s[n - 1])}. 좌우 화살표로 날짜별 값을 볼 수 있습니다.` });
  } };
}
export function focusPage(view) {
  const head = (...x) => el('section', { class: 'hero' }, hills(groupLines()), el('div', { class: 'wrap' }, el('div', { class: 'say' }, el('p', {}, '내 투자전략과 가장 잘 맞는 종목'), el('h1', {}, '이 종목 집중 탐구'), ...x, stampBar()), el('img', { class: 'me', src: 'static/character.webp', width: 755, height: 789, alt: '' })));
  if (!S.book) { view.replaceChildren(head(), el('div', { class: 'wrap over' }, noBook())); return; }
  const all = ranked(), picks = all.list.slice(0, PICKS), moves = all.list.map((r) => swing(r.i.series)).filter(Boolean).sort((a, b) => a - b), mid = moves[Math.floor(moves.length / 2)] || 0;
  const cards = picks.map((r, k) => study(r, k, mid));
  view.replaceChildren(head(picks.length > 0 && el('ol', { class: 'picks' }, picks.map((r, k) => el('li', {}, button([el('span', {}, `${k + 1}. ${r.i.name}`), el('b', {}, `${r.score}점`)], () => cards[k].node.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })))))),
    el('div', { class: 'wrap over stack' }, cards.length ? cards.map((c) => c.node) : el('p', { class: 'card dim' }, '아직 받은 시세가 없습니다. 새로 받기를 눌러 주세요.'), how(all), el('p', {}, el('a', { href: '#check' }, '모든 종목을 적합도순으로 보기'))));
  cards.forEach((c) => c.draw());
}

// ---------- 내 기준으로 종목 보기 ----------
export function checkPage(view) {
  const page = (...x) => view.replaceChildren(el('div', { class: 'wrap page stack' }, el('div', { class: 'title' }, el('h1', {}, '내 기준으로 종목 보기'), stampBar()), ...x));
  if (!S.book) { page(noBook()); return; }
  const l = S.book.limit, all = ranked(), { list } = all, hit = list.filter((r) => r.marks.length).length, own = list.filter((r) => r.own).length;
  const cell = (k, v) => el('td', { 'data-k': k, class: v == null ? 'dim' : tone(v) }, v == null ? '-' : pct(v));
  page(el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, !list.length ? '점검할 종목이 없습니다' : hit ? `표시가 붙은 종목 ${hit}개` : '표시가 붙은 종목이 없습니다'), button('기준값 고치기', editLimit, { class: 'btn small' })),
    el('p', { class: 'dim' }, `${list.length ? `시세가 있는 ${list.length}종목${own ? `(보유 ${own}종목)` : ''}을 투자전략 적합도가 높은 순서로 놓았습니다. ` : ''}산 값보다 ${l.stop}% 이상, 고점보다 ${l.trail[0]}%나 ${l.trail[1]}% 이상 내렸거나 마지막 거래일에 50일선을 넘나들면 이름 아래에 표시합니다. 고점은 최근 1년의 가장 높은 종가입니다. 매매 권유가 아닙니다.`), how(all),
    list.length ? el('div', { class: 'scroll' }, el('table', { class: 'check' }, el('thead', {}, el('tr', {}, ['종목', '적합도', '지금 값', '산 값보다', '고점보다', '50일선보다'].map((t) => el('th', { scope: 'col' }, t)))), el('tbody', {}, list.map((r, k) => el('tr', { class: r.i.group }, el('th', { scope: 'row' }, el('a', { href: `#market/${r.i.id}` }, `${k + 1}. ${r.i.name}`), el('small', { class: 'fit1' }, `적합도 ${r.score}점`), r.own && el('small', {}, '보유'), r.marks.map((m) => el('i', { class: 'mark' }, m))), el('td', { class: 'score' }, el('b', {}, `${r.score}점`)), el('td', { class: 'price1' }, money(r.i, r.i.price)), cell('산 값보다', r.buy), cell('고점보다', r.high), cell('50일선보다', r.line)))))) : el('p', { class: 'dim' }, '아직 받은 시세가 없습니다.')));
}
