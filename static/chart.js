// 선 그래프: 손가락, 마우스, 화살표 키로 값을 짚어 볼 수 있습니다.
import { el, svg } from './common.js?v=6';
function ticks(lo, hi, n) {
  const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw * 0.999), out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toPrecision(12));
  return out;
}
export function lineChart(box, o) {
  const W = box.clientWidth, H = box.clientHeight;
  if (!W) return;
  const all = o.series.flatMap((s) => s.data);
  let lo = o.zero ? 0 : Math.min(...all), hi = Math.max(...all);
  const pad = o.zero ? 0 : (hi - lo) * 0.08;
  lo -= pad; hi += o.zero ? hi * 0.05 : pad;
  const tk = ticks(lo, hi, 4), n = o.series[0].data.length, mL = 4, mR = Math.max(...tk.map((t) => o.fmtY(t).length)) * 7.5 + 18, mT = 12, mB = 28;
  const x = (i) => mL + (n > 1 ? i / (n - 1) : 0) * (W - mL - mR), y = (v) => mT + (1 - (v - lo) / (hi - lo || 1)) * (H - mT - mB);
  const path = (d) => d.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(''), first = o.series[0], id = `fade-${box.id}`;
  const dots = o.series.map((s) => svg('circle', { r: 5, class: `dot ${s.color}` })), rule = svg('line', { y1: mT, y2: H - mB, class: 'rule' }), cur = svg('g', { visibility: 'hidden' }, rule, dots);
  const tip = el('div', { class: 'tip', hidden: true });
  const label = (t, props) => { const e = svg('text', props); e.textContent = t; return e; };
  box.replaceChildren(svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' },
    svg('defs', {}, svg('linearGradient', { id, x1: 0, x2: 0, y1: 0, y2: 1, class: first.color }, svg('stop', { offset: 0, 'stop-color': 'currentColor', 'stop-opacity': .28 }), svg('stop', { offset: 1, 'stop-color': 'currentColor', 'stop-opacity': 0 }))),
    tk.map((t) => [svg('line', { x1: mL, x2: W - mR, y1: y(t), y2: y(t), class: 'grid' }), label(o.fmtY(t), { x: W - mR + 10, y: y(t) + 4 })]),
    o.xLabels.map(([i, t], k, a) => label(t, { x: x(i), y: H - 6, 'text-anchor': k === 0 ? 'start' : k === a.length - 1 ? 'end' : 'middle' })),
    svg('path', { d: `${path(first.data)}L${x(n - 1)} ${H - mB}L${x(0)} ${H - mB}Z`, fill: `url(#${id})` }),
    [...o.series].reverse().map((s) => [svg('path', { d: path(s.data), class: `line ${s.color}` }), svg('circle', { cx: x(n - 1), cy: y(s.data[n - 1]), r: 5, class: `dot ${s.color}` })]), cur), tip);
  box.setAttribute('aria-label', o.label);
  let at = n - 1;
  const show = (i) => {
    at = Math.max(0, Math.min(n - 1, i));
    const px = x(at);
    cur.setAttribute('visibility', 'visible');
    rule.setAttribute('x1', px); rule.setAttribute('x2', px);
    dots.forEach((c, k) => { c.setAttribute('cx', px); c.setAttribute('cy', y(o.series[k].data[at])); });
    tip.hidden = false;
    tip.replaceChildren(...o.tip(at).map((t, k) => el(k === 1 ? 'b' : 'span', {}, t)));
    tip.style.left = `${Math.max(0, px + 14 + tip.offsetWidth > W ? px - tip.offsetWidth - 14 : px + 14)}px`;
  };
  const hide = () => { cur.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  box.onpointermove = box.onpointerdown = (e) => show(Math.round((e.clientX - box.getBoundingClientRect().left - mL) / (W - mL - mR) * (n - 1)));
  box.onpointerleave = box.onblur = hide;
  box.onkeydown = (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); show(tip.hidden ? at : at + d); }
    if (e.key === 'Escape') hide();
  };
}
// 목록에 쓰는 작은 선
export function spark(s) {
  s = s.slice(-30);
  const lo = Math.min(...s), hi = Math.max(...s);
  return svg('svg', { class: 'spark', width: 72, height: 28, 'aria-hidden': 'true' }, svg('polyline', { points: s.map((v, i) => `${(i * 68 / (s.length - 1 || 1) + 2).toFixed(1)},${(25 - (v - lo) / (hi - lo || 1) * 22).toFixed(1)}`).join(' ') }));
}
// 첫 화면의 산: 그룹마다 고른 비중으로 담았을 때의 최근 3개월 흐름을 능선으로 그립니다.
export function hills(groups) {
  const W = 1440, H = 420, n = 48;
  return svg('svg', { class: 'hills', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, groups.map(({ id, line }, k) => {
    const lo = Math.min(...line), hi = Math.max(...line), top = 40 + k * 66, room = 120;
    const p = Array.from({ length: n }, (_, i) => { const f = i / (n - 1) * (line.length - 1), a = Math.floor(f), b = Math.min(line.length - 1, a + 1), v = line[a] + (line[b] - line[a]) * (f - a); return [i / (n - 1) * W, top + (1 - (v - lo) / (hi - lo || 1)) * room]; });
    let d = `M0 ${H}L${p[0].map((v) => v.toFixed(1)).join(' ')}`;
    for (let i = 1; i < n; i++) { const [x0, y0] = p[i - 1], [x1, y1] = p[i], m = ((x0 + x1) / 2).toFixed(1); d += `C${m} ${y0.toFixed(1)} ${m} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`; }
    return svg('path', { d: `${d}L${W} ${H}Z`, class: `hill ${id}` });
  }));
}
