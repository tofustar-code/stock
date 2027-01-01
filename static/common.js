// 화면이 함께 쓰는 기능
import { amount } from './model.js?v=7';
import { SERVER } from './config.js?v=7';
// 조금 오래된 브라우저(2022년 이전)에는 없는 기능을 채웁니다.
AbortSignal.timeout ??= (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
export const $ = (sel, root = document) => root.querySelector(sel);
if (window.top !== window) { document.documentElement.replaceChildren(); throw new Error('허용되지 않는 화면입니다.'); }

// 글자는 항상 텍스트로만 넣습니다.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else if (k === 'style') Object.entries(v).forEach(([p, x]) => node.style.setProperty(p, x));
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat(Infinity).filter((c) => c != null && c !== false && c !== ''));
  return node;
}
export const button = (label, onclick, props = {}) => el('button', { type: 'button', onclick, ...props }, label);

const READ = new Set(['state', 'quotes', 'news']), OPEN = new Set(['login', 'resume', 'logout']), KEY = 'stock-admin', wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const session = { get: () => sessionStorage.getItem(KEY) || '', set: (v) => (v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY)), ended: () => {} };
// 이 기기에서 자동 로그인: 비밀번호가 아니라 서버가 이 기기에 준 열쇠를 둡니다. 저장소를 막아 둔 브라우저에서는 쓰지 않습니다.
const KEEP = 'stock-keep';
export const keep = {
  get: () => { try { return localStorage.getItem(KEEP) || ''; } catch { return ''; } },
  set: (v) => { try { if (v) localStorage.setItem(KEEP, v); else localStorage.removeItem(KEEP); return true; } catch { return false; } },
};
let resuming;
// 여러 요청이 한꺼번에 끊겨도 한 번만 다시 로그인합니다
export function resume() {
  const key = keep.get();
  return (resuming ||= ask('resume', { keep: key }).then((r) => {
    if (keep.get() !== key) throw Object.assign(new Error('로그아웃했습니다.'), { status: 401 }); // 기다리는 동안 로그아웃함
    session.set(r.admin);
    return r.state;
  }).catch((e) => { if (e.status === 401 && keep.get() === key) keep.set(''); throw e; }).finally(() => { resuming = null; }));
}
function device() {
  const ua = navigator.userAgent;
  return `${/Windows/.test(ua) ? 'Windows PC' : /Android/.test(ua) ? '안드로이드' : /iPhone|iPad/.test(ua) ? '아이폰·아이패드' : '기타 기기'} ${/Edg\//.test(ua) ? 'Edge' : /Whale\//.test(ua) ? '웨일' : /Chrome/.test(ua) ? 'Chrome' : '브라우저'}`;
}
export async function ask(action, body = {}) {
  if (!SERVER) throw new Error('아직 서버 주소가 없습니다. 설치 안내에 따라 config.js에 주소를 넣어 주세요.');
  for (let left = READ.has(action) ? 2 : 0, again = false; ; left--) {
    const sent = session.get();
    let data;
    try {
      data = await (await fetch(SERVER, { method: 'POST', body: JSON.stringify({ action, admin: sent, body: action === 'login' ? { ...body, device: device() } : body }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(READ.has(action) ? 40000 : 60000) })).json();
    } catch {
      if (left > 0) { await wait(900); continue; }
      throw new Error('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.');
    }
    // 오래 쉬어 로그인이 끊겼으면 자동 로그인으로 잇고 같은 요청을 다시 보냅니다(끊긴 요청은 서버에서 처리되지 않았습니다)
    if (data.status === 401 && !OPEN.has(action) && !again && keep.get()) {
      again = true;
      if (session.get() === sent) try { await resume(); } catch (e) { if (e.status === 401) session.ended(e.message); throw e; }
      left++;
      continue;
    }
    if (data.error) { if (data.status === 401 && !OPEN.has(action)) session.ended(); throw Object.assign(new Error(data.error), { status: data.status }); }
    return data;
  }
}
let timer;
export function toast(message, label, action) {
  $('.toast')?.remove();
  const t = el('div', { class: 'toast', role: 'status' }, message, label && button(label, () => { t.remove(); action(); }));
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(t);
  clearTimeout(timer);
  timer = setTimeout(() => t.remove(), label ? 9000 : 4500);
}
export function dialog(title, ...content) {
  const d = el('dialog', { class: 'dialog', 'aria-label': title }, el('h2', {}, title), ...content);
  d.addEventListener('close', () => { const t = $('.toast', d); if (t) document.body.append(t); d.remove(); }); // 창에 떠 있던 알림은 남깁니다
  document.body.append(d);
  d.showModal();
  return d;
}
// 입력 창. fields: [이름, 제목, 종류, 고를 값]
export function formDialog(title, fields, value, onsave, note) {
  const error = el('p', { class: 'error', role: 'alert', hidden: true }), ok = el('button', { class: 'btn main' }, '저장');
  let dirty = false;
  const inputs = fields.map(([key, label, type, options], n) => {
    const [t, size] = type.replace('!', '').split(' '), need = type.includes('!'), list = t === 'text' && options ? `list-${key}` : null;
    const input = t === 'long' ? el('textarea', { name: key, rows: 5, maxlength: 300000 }) : t === 'pick' ? el('select', { name: key }, !need && el('option', { value: '' }, '고르지 않음'), options.map((o) => el('option', {}, o))) : el('input', { name: key, type: t === 'date' ? 'date' : t === 'password' ? 'password' : 'text', maxlength: 500, inputmode: t === 'num' ? 'decimal' : null, autocomplete: 'off', list });
    input.value = value[key] ?? (t === 'pick' && need ? options[0] : '');
    input.required = need;
    return el('label', { class: `field ${size || ''}` }, el('span', {}, label), input, list && el('datalist', { id: list }, options.map((o) => el('option', { value: o }))));
  });
  const leave = () => { if (!dirty || confirm('저장하지 않은 내용이 사라집니다. 닫을까요?')) d.close(); };
  const form = el('form', { oninput: () => { dirty = true; }, onsubmit: async (e) => {
    e.preventDefault();
    error.hidden = true;
    ok.disabled = true;
    try { await onsave(Object.fromEntries(new FormData(form))); d.close(); } catch (err) { error.textContent = err.message; error.hidden = false; ok.disabled = false; }
  } }, note && el('p', { class: 'warn dim' }, note), el('div', { class: 'fields' }, inputs), error, el('div', { class: 'actions' }, button('취소', leave, { class: 'btn' }), ok));
  const d = dialog(title, form);
  d.addEventListener('cancel', (e) => { e.preventDefault(); leave(); });
  return d;
}
// 금액 칸: 적는 동안 쉼표를 넣고, 누르면 전체를 골라 바로 새로 적을 수 있습니다.
export function amountInput(value, onchange, props = {}) {
  const show = (v) => (v ? v.toLocaleString('ko-KR') : '');
  const i = el('input', { inputmode: 'numeric', autocomplete: 'off', class: 'won', ...props, onfocus: () => setTimeout(() => { if (document.activeElement === i) i.select(); }), oninput: () => {
    const right = i.value.slice(i.selectionStart).replace(/\D/g, '').length, v = amount(i.value);
    i.value = v || /^0/.test(i.value) ? v.toLocaleString('ko-KR') : '';
    let at = i.value.length;
    for (let k = right; k > 0 && at > 0; at--) if (/\d/.test(i.value[at - 1])) k--;
    i.setSelectionRange(at, at);
    onchange(v);
  } });
  i.set = (v) => { i.value = show(v); };
  i.set(value);
  return i;
}
// 늘거나 준 금액과 비율
export const gain = (n) => el('span', { class: Math.round(n) > 0 ? 'up' : Math.round(n) < 0 ? 'down' : '' }, `${n > 0 ? '+' : ''}${won(n)}`);
export const rate = (r) => (r == null ? '-' : el('span', { class: tone(r * 100) }, pct(r * 100)));
export function svg(tag, props = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) if (v != null && v !== false) node.setAttribute(k, v);
  node.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return node;
}
export const won = (n) => `${(Math.round(n) || 0).toLocaleString('ko-KR')}원`;
export const short = (n) => (n >= 1e8 ? `${+(n / 1e8).toFixed(1)}억` : n >= 1e4 ? `${Math.round(n / 1e4).toLocaleString('ko-KR')}만` : Math.round(n).toLocaleString('ko-KR'));
export const tone = (n) => (Math.round(n * 100) > 0 ? 'up' : Math.round(n * 100) < 0 ? 'down' : '');
export const pct = (n) => `${{ up: '▲ ', down: '▼ ' }[tone(n)] || ''}${Math.abs(n).toFixed(2)}%`;
export const when = (t) => new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
