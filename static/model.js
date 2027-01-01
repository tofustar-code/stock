// 계산만 모은 파일입니다. '주식연구' 시트의 수식과 같습니다.
// 기본 탭: 손익 = 평가액 - 원금, 수익률 = 손익 / 원금, 합계 = 예수금 + 평가액, 계 = 세로 합
export const row = (a) => ({ cost: a.cost, value: a.value, cash: a.cash, gain: a.value - a.cost, rate: a.cost ? (a.value - a.cost) / a.cost : null, sum: a.cash + a.value });
export function total(list) {
  const t = { cost: 0, value: 0, cash: 0 };
  for (const a of list) { t.cost += a.cost; t.value += a.value; t.cash += a.cash; }
  return row(t);
}
// 일자별 탭: 합계 = 평가액 + 예수금 - 투자금 인출. 전일대비와 누적 수익은 시트에 수식이 없어 아래처럼 정했습니다.
// 전일대비 = 이번 합계 - 바로 앞 기록의 합계, 누적 수익 = 첫 기록 뒤로 늘어난 금액 + 그동안 인출한 금액
export function daily(list) {
  let prev = null, acc = 0;
  return [...list].sort((a, b) => (a.date < b.date ? -1 : 1)).map((d) => {
    const r = { ...d, ...row(d) };
    r.sum -= d.out;
    r.diff = prev ? r.sum - prev.sum : null;
    if (prev) acc += r.diff + d.out;
    r.acc = prev ? acc : null;
    return (prev = r);
  });
}
export const outs = (list) => list.reduce((a, d) => a + d.out, 0);

// ---------- 입력 읽기 ----------
// 금액: 쉼표와 '원'은 빼고 소수점 아래는 버립니다.
export const amount = (v) => Math.min(1e12, +String(v).split('.')[0].replace(/\D/g, '') || 0);
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// 날짜: 2026-11-12, 2026. 11. 12., 11/12를 읽습니다. 연도가 없으면 오늘까지의 가장 가까운 해로 봅니다.
export function readDate(v, today = ymd()) {
  const n = String(v).match(/\d+/g) || [];
  if (n.length < 2 || !/^\s*\d/.test(v)) return '';
  let [y, m, d] = n[0].length === 4 ? n.map(Number) : [0, +n[0], +n[1]];
  if (!y) { y = +today.slice(0, 4); if (`${y}-${pad(m)}-${pad(d)}` > today) y--; }
  const t = new Date(y, m - 1, d);
  return y >= 2000 && y < 2100 && t.getMonth() === m - 1 && t.getDate() === d ? ymd(t) : '';
}
// 시트에서 복사한 칸. 줄은 줄바꿈, 칸은 탭으로 나뉩니다.
export const cells = (text) => text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t'));
// 일자별 탭의 열 순서: 일자, 원금, 평가액, 손익, 수익률, 예수금, 합계, 전일대비, 누적 수익, 투자금 인출
export function readDays(text, today) {
  const by = {};
  for (const c of cells(text)) {
    const date = readDate(c[0], today), d = { date, cost: amount(c[1] ?? ''), value: amount(c[2] ?? ''), cash: amount(c[5] ?? ''), out: amount(c[9] ?? '') };
    if (date && (d.cost || d.value || d.cash || d.out)) by[date] = d;
  }
  return Object.values(by);
}

// ---------- 내 기준과 견주기 ----------
// 국채 금리: [안전, 경계, 위험]
export const rateLevel = (v, [safe, warn, risk]) => (!v ? null : v >= risk ? ['위험', 'bad'] : v >= warn ? ['경계', 'warn'] : v > safe ? ['안전과 경계 사이', 'mid'] : ['안전', 'good']);
export const fxLevel = (v, [lo, hi]) => (!v ? null : v > hi ? [`기준보다 ${Math.round(v - hi).toLocaleString('ko-KR')}원 높음`, 'mid'] : v < lo ? [`기준보다 ${Math.round(lo - v).toLocaleString('ko-KR')}원 낮음`, 'good'] : ['매수 기준 안', 'good']);
// 종목: 산 값 대비, 1년 최고 종가 대비, 50일 평균 대비(%). avg는 평균 매수가(없으면 0)
export function check(series, avg, { stop, trail }) {
  const now = series.at(-1), ma = (end) => (end >= 50 ? series.slice(end - 50, end).reduce((a, v) => a + v, 0) / 50 : 0), n = series.length, m1 = ma(n), m0 = ma(n - 1), p = (a, b) => Math.round((a / b - 1) * 10000) / 100;
  const r = { buy: avg ? p(now, avg) : null, high: p(now, Math.max(...series)), line: m1 ? p(now, m1) : null, marks: [] };
  if (r.buy != null && stop && r.buy <= -stop) r.marks.push(`손절매 -${stop}%`);
  if (r.high <= -trail[0]) r.marks.push(`고점 -${r.high <= -trail[1] ? trail[1] : trail[0]}%`);
  if (m1 && m0) { const a = now >= m1, b = series[n - 2] >= m0; if (a !== b) r.marks.push(a ? '50일선 위로' : '50일선 아래로'); }
  return r;
}

// ---------- 투자전략 적합도(100점) ----------
// 담을 종목에 적었는지, 그룹 목표 비율, 내 기준을 지키는지, 50일선. 배점을 바꾸려면 FIT만 고칩니다.
export const FIT = { plan: 40, group: 20, limit: 25, line: 15 };
// plan: 계좌마다 적은 비중의 합, top: 그 합이 가장 큰 종목의 값, group: 그룹 목표 비율, most: 가장 큰 그룹 비율, out: 수량 계산에서 뺀 종목
export function fit({ plan, top, group, most, out, buy, high, line, limit }) {
  const { stop, trail } = limit, cut = buy != null && stop && buy <= -stop, drop = -high;
  const parts = [
    ['담을 종목', plan && top ? FIT.plan * (.6 + .4 * plan / top) : 0, FIT.plan, plan ? '내 전략에 적은 종목' : '내 전략에 적지 않은 종목'],
    ['그룹 비율', out || !most ? 0 : FIT.group * group / most, FIT.group, out ? '수량 계산에서 뺀 종목' : `이 그룹의 목표 비율 ${group}%`],
    ['내 기준', cut || drop >= trail[1] ? 0 : drop >= trail[0] ? FIT.limit / 2 : FIT.limit, FIT.limit, cut ? `산 값보다 ${stop}% 넘게 내림` : drop >= trail[1] ? `고점보다 ${trail[1]}% 넘게 내림` : drop >= trail[0] ? `고점보다 ${trail[0]}% 넘게 내림` : '고점과 손절매 기준 안'],
    ['흐름', line == null ? 0 : line >= 0 ? FIT.line : 0, FIT.line, line == null ? '50일 기록이 없음' : line >= 0 ? '50일선 위' : '50일선 아래'],
  ].map(([n, got, max, why]) => [n, Math.round(got), max, why]);
  return { parts, out, score: parts.reduce((a, p) => a + p[1], 0) };
}
// 날마다의 n일 평균. 앞쪽 n-1일은 빠집니다
export const average = (s, n) => Array.from({ length: Math.max(0, s.length - n + 1) }, (_, k) => s.slice(k, k + n).reduce((a, v) => a + v, 0) / n);
// 최근 60거래일에 하루 평균 몇 % 움직였는지(오르내림을 가리지 않음)
export function swing(series) {
  const s = series.slice(-61);
  return s.length < 21 ? 0 : s.slice(1).reduce((a, v, k) => a + Math.abs(v / s[k] - 1), 0) / (s.length - 1) * 100;
}
