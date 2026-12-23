import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { App } from '@capacitor/app';
import { HOL } from './holidays.js';

const VERSION = __APP_VERSION__;
const NATIVE = Capacitor.isNativePlatform();
const KEY = 'shiftcal.v1';
const EXTRA = ['휴가', '교육'];
const OFF = '주간(휴무)';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const key = (y, m, d) => y + '-' + p2(m + 1) + '-' + p2(d);
const clone = o => JSON.parse(JSON.stringify(o));

let now = new Date();
let todayK = key(now.getFullYear(), now.getMonth(), now.getDate());
const DEF = { ann: [], rng: [], fs: 1, skin: 'linen', pattern: ['주', '당', '비'], anchor: todayK, over: {}, memo: {}, ev: {}, t: 0 };
let S = clone(DEF);
let Y = now.getFullYear(), M = now.getMonth(), selK = todayK;

/* ---------- storage: on this phone only ----------
   Preferences = UserDefaults (iOS) / SharedPreferences (Android).
   Both are included in the phone's own iCloud / Google backup. */
async function load() {
  try {
    const { value } = await Preferences.get({ key: KEY });
    if (value) return JSON.parse(value);
  } catch (e) { /* fall through */ }
  return null;
}
let saveChain = Promise.resolve();
function save() {
  S.t = Date.now();
  const json = JSON.stringify(S);
  saveChain = saveChain.then(() => Preferences.set({ key: KEY, value: json })).catch(() => {});
  return saveChain;
}
function normalize(o) {
  const s = Object.assign(clone(DEF), o || {});
  if (!Array.isArray(s.pattern) || !s.pattern.length) s.pattern = clone(DEF.pattern);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.anchor)) s.anchor = todayK;
  for (const f of ['over', 'memo', 'ev']) if (!s[f] || typeof s[f] !== 'object' || Array.isArray(s[f])) s[f] = {};
  for (const f of ['ann', 'rng']) if (!Array.isArray(s[f])) s[f] = [];
  return s;
}

/* ---------- calendar logic (unchanged from the artifact) ---------- */
function dayNum(k) { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; }
function shiftOf(k) {
  if (S.over[k]) return S.over[k];
  const P = S.pattern; if (!P.length) return '';
  const i = dayNum(k) - dayNum(S.anchor);
  const s = P[((i % P.length) + P.length) % P.length];
  if (s === '주') { const [y, m, d] = k.split('-').map(Number), w = new Date(y, m - 1, d).getDay(); if (HOL[k] || w === 0 || w === 6) return OFF; }
  return s;
}
const SHC = { '주': 'sh-ju', '당': 'sh-dang', '비': 'sh-bi', '주간(휴무)': 'sh-off', '휴가': 'sh-vac' };
function clean(v) { return v.split('\n').map(x => x.trim()).filter(Boolean).join('\n'); }
function addDays(k, n) { const [y, m, d] = k.split('-').map(Number); const t = new Date(y, m - 1, d + n); return key(t.getFullYear(), t.getMonth(), t.getDate()); }
function rngOn(k) { return (S.rng || []).filter(r => r.s <= k && k <= r.e); }
function md(k) { const [, m, d] = k.split('-').map(Number); return m + '/' + d; }
function occ(a, y) { const [, m, d] = a.d.split('-').map(Number); let dd = d; if (m === 2 && d === 29 && new Date(y, 1, 29).getMonth() !== 1) dd = 28; return key(y, m - 1, dd); }
function yrsAt(a, k) { return +k.slice(0, 4) - +a.d.slice(0, 4); }
function annOn(k) { return (S.ann || []).filter(a => a.t === 'y' ? (k >= a.d && occ(a, +k.slice(0, 4)) === k) : a.d === k); }
function annInfo(a) {
  if (a.t === 'p' && a.d <= todayK) { const n = dayNum(todayK) - dayNum(a.d) + 1; return { k: a.d, sort: 1e7 + n, big: 'D+' + n.toLocaleString('ko-KR'), sub: '' }; }
  let k = a.d;
  if (a.t === 'y') { const y = now.getFullYear(); k = occ(a, y); if (k < todayK) k = occ(a, y + 1); }
  const diff = dayNum(k) - dayNum(todayK); if (diff < 0) return null;
  const yr = a.t === 'y' ? yrsAt(a, k) : 0;
  return { k, sort: diff, big: diff === 0 ? 'D-Day' : 'D-' + diff, sub: yr > 0 ? yr + '주년' : '', today: diff === 0 };
}
function renderDday() {
  const L = (S.ann || []).map((a, i) => ({ a, i, f: annInfo(a) })).filter(x => x.f).sort((x, y) => x.f.sort - y.f.sort);
  $('dday').innerHTML = L.map(x => '<button class="' + (x.f.today ? 'tod' : '') + '" data-go="' + x.f.k + '"><span>' + esc(x.a.n) + '</span><b>' + x.f.big + '</b>' + (x.f.sub ? '<small>' + x.f.sub + '</small>' : '') + '</button>').join('');
}
function renderAnnList() {
  const T = { y: '매년', o: '한 번', p: 'D+ 세기' };
  $('annList').innerHTML = (S.ann || []).length ? S.ann.map((a, i) => '<li><span class="an"><b>' + esc(a.n) + '</b><small>' + a.d.replace(/-/g, '.') + ' · ' + T[a.t] + '</small></span><button class="del" data-a="' + i + '" aria-label="삭제">✕</button></li>').join('') : '<li class="empty">아직 기념일이 없어요</li>';
}
function badge(s) {
  if (!s) return '';
  if (s === OFF) return '<span class="st s-주 off">주</span><span class="offl">(휴무)</span>';
  const cls = (s === '주' || s === '당' || s === '비') ? 's-' + s : s === '휴가' ? 's-x s-vac' : 's-x';
  return '<span class="st ' + cls + '">' + esc(s.slice(0, 2)) + '</span>';
}
function render() {
  $('title').textContent = Y + '.' + p2(M + 1);
  const first = new Date(Y, M, 1), start = 1 - first.getDay();
  const dim = new Date(Y, M + 1, 0).getDate();
  const weeks = Math.ceil((first.getDay() + dim) / 7);
  let h = ''; const cnt = {};
  for (let i = 0; i < weeks * 7; i++) {
    const dt = new Date(Y, M, start + i), y = dt.getFullYear(), m = dt.getMonth(), d = dt.getDate();
    const k = key(y, m, d), out = m !== M, dow = dt.getDay(), hol = HOL[k], s = shiftOf(k);
    if (!out && s) cnt[s] = (cnt[s] || 0) + 1;
    const cls = ['c', out ? 'out' : '', dow === 0 ? 'sun' : '', dow === 6 ? 'sat' : '', hol ? 'hol' : '', k === todayK ? 'isToday' : '', k === selK ? 'sel' : '', SHC[s] || (s ? 'sh-x' : '')].join(' ');
    const evs = rngOn(k).map(r => { const st = r.s === k, en = r.e === k; return '<span class="ev rg' + (st ? ' rs' : '') + (en ? ' re' : '') + ((st || dow === 0) ? '' : ' gh') + '">' + esc(r.t) + '</span>'; }).join('') + (S.ev[k] || []).map(e => '<span class="ev">' + esc(e) + '</span>').join('');
    h += '<button class="' + cls + '" data-k="' + k + '" aria-label="' + (m + 1) + '월 ' + d + '일 ' + esc(s) + (hol ? ' ' + hol : '') + '"><span class="dn"><b>' + d + (annOn(k).length ? '<i class="star">★</i>' : '') + '</b>' + (hol ? '<small>' + hol + '</small>' : '') + '</span>' + badge(s) + evs + '</button>';
  }
  $('grid').innerHTML = h;
  const order = [...new Set([...S.pattern, ...EXTRA, ...Object.keys(cnt)])].filter(s => cnt[s]);
  $('sum').innerHTML = order.map(s => '<span class="chip">' + badge(s) + cnt[s] + '일</span>').join('');
  const mk = Y + '-' + p2(M + 1);
  $('memoLbl').textContent = (M + 1) + '월 메모';
  $('icsBtn').textContent = (M + 1) + '월을 캘린더로 내보내기';
  if (document.activeElement !== $('memo')) $('memo').value = S.memo[mk] || '';
}
function move(n) { if (memoDirty) saveMemo(); memoState(''); M += n; if (M < 0) { M = 11; Y--; } if (M > 11) { M = 0; Y++; } render(); }
$('prev').onclick = () => move(-1);
$('next').onclick = () => move(1);
$('goToday').onclick = () => { if (memoDirty) saveMemo(); Y = now.getFullYear(); M = now.getMonth(); selK = todayK; render(); };
let tx = null, ty = 0;
$('grid').addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
$('grid').addEventListener('touchend', e => { if (tx === null) return; const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1); });
document.addEventListener('keydown', e => { if (document.body.classList.contains('open')) { if (e.key === 'Escape') closeAll(); return; } if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return; if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1); });

/* sheets */
function show(el) { document.body.classList.add('open'); el.classList.add('on'); }
function isOpen() { return document.body.classList.contains('open'); }
function closeAll() { document.body.classList.remove('open'); document.querySelectorAll('.sheet').forEach(s => s.classList.remove('on')); render(); }
$('scrim').onclick = closeAll; $('dClose').onclick = closeAll;
const WD = ['일', '월', '화', '수', '목', '금', '토'];
function fillDay() {
  const [y, m, d] = selK.split('-').map(Number); const dow = new Date(y, m - 1, d).getDay();
  $('dTitle').textContent = m + '월 ' + d + '일 (' + WD[dow] + ')' + (HOL[selK] ? ' · ' + HOL[selK] : '');
  $('dAnn').textContent = annOn(selK).map(a => '★ ' + a.n + (a.t === 'y' && yrsAt(a, selK) > 0 ? ' (' + yrsAt(a, selK) + '주년)' : '')).join('  ');
  const cur = S.over[selK] || '';
  const opts = [''].concat([...new Set([...S.pattern, ...EXTRA, ...(cur ? [cur] : [])])]);
  $('shiftOpts').innerHTML = opts.map(o => '<button class="opt' + (o === cur ? ' on' : '') + '" data-s="' + esc(o) + '">' + (o ? esc(o) : '자동 (' + esc(autoShift(selK)) + ')') + '</button>').join('');
  const L = S.ev[selK] || [];
  const RL = rngOn(selK).map(r => '<li><textarea class="evEd" rows="2" data-r="' + S.rng.indexOf(r) + '" maxlength="80" aria-label="일정 수정">' + esc(r.t) + '</textarea><small class="rgd">' + md(r.s) + '~' + md(r.e) + '</small><button class="del" data-r="' + S.rng.indexOf(r) + '" aria-label="삭제">✕</button></li>').join('');
  $('evList').innerHTML = (L.length || RL) ? RL + L.map((e, i) => '<li><textarea class="evEd" rows="2" data-i="' + i + '" maxlength="80" aria-label="일정 수정">' + esc(e) + '</textarea><button class="del" data-i="' + i + '" aria-label="삭제">✕</button></li>').join('') : '<li class="empty">일정 없음</li>';
}
function autoShift(k) { const o = S.over[k]; delete S.over[k]; const s = shiftOf(k); if (o) S.over[k] = o; return s; }
$('grid').addEventListener('click', e => { const c = e.target.closest('.c'); if (!c) return; selK = c.dataset.k; fillDay(); render(); show($('daySheet')); });
$('shiftOpts').addEventListener('click', e => { const b = e.target.closest('.opt'); if (!b) return; const s = b.dataset.s; if (s && S.over[selK] !== s) S.over[selK] = s; else delete S.over[selK]; save(); fillDay(); render(); });
$('evList').addEventListener('click', e => { const b = e.target.closest('.del'); if (!b) return; if (b.dataset.r !== undefined) { S.rng.splice(+b.dataset.r, 1); save(); fillDay(); render(); return; } const L = S.ev[selK] || []; L.splice(+b.dataset.i, 1); if (!L.length) delete S.ev[selK]; save(); fillDay(); render(); });
$('evList').addEventListener('change', e => { const t = e.target.closest('.evEd'); if (!t) return; if (t.dataset.r !== undefined) { const v = clean(t.value), i = +t.dataset.r; if (v) S.rng[i].t = v; else S.rng.splice(i, 1); save(); setTimeout(() => { fillDay(); render(); }, 0); return; } const L = S.ev[selK] || [], v = clean(t.value), i = +t.dataset.i; if (v) L[i] = v; else L.splice(i, 1); if (!L.length) delete S.ev[selK]; save(); setTimeout(() => { fillDay(); render(); }, 0); });
$('evForm').addEventListener('submit', e => { e.preventDefault(); const v = clean($('evIn').value); if (!v) return; const n = +$('evDays').value || 1; if (n > 1) { S.rng.push({ s: selK, e: addDays(selK, n - 1), t: v }); S.rng.sort((a, b) => a.s < b.s ? -1 : 1); } else (S.ev[selK] = S.ev[selK] || []).push(v); $('evIn').value = ''; $('evDays').value = '1'; save(); fillDay(); render(); });
function openSettings() { renderAnnList(); $('patIn').value = S.pattern.join(','); $('ancIn').value = S.anchor; $('clrOver').textContent = '날짜별 근무 변경 초기화'; show($('setSheet')); }
$('setBtn').onclick = openSettings;
$('clrOver').onclick = () => { S.over = {}; save(); $('clrOver').textContent = '초기화됨'; };
const FS = [.88, 1, 1.15, 1.3], FSN = ['작게', '보통', '크게', '아주 크게'];
const SK = [['linen', '리넨', ['#f6f3ed', '#b88d2e', '#46597a']], ['mono', '모노', ['#fbfbfa', '#111', '#8c2f39']], ['midnight', '미드나잇', ['#15171c', '#d8c39a', '#93a9cc']]];
function applySkin() {
  const v = SK.some(x => x[0] === S.skin) ? S.skin : 'linen';
  document.documentElement.dataset.skin = v;
  $('skins').innerHTML = SK.map(x => '<button class="skin' + (x[0] === v ? ' on' : '') + '" data-v="' + x[0] + '"><i>' + x[2].map(c => '<b style="background:' + c + ';box-shadow:0 0 0 1px rgba(0,0,0,.12)"></b>').join('') + '</i>' + x[1] + '</button>').join('');
  if (NATIVE) {
    // Style.Light = dark text for light backgrounds; Style.Default follows the phone's setting.
    const st = v === 'linen' ? Style.Light : v === 'midnight' ? Style.Dark : Style.Default;
    StatusBar.setStyle({ style: st }).catch(() => {});
  }
}
$('skins').addEventListener('click', e => { const b = e.target.closest('.skin'); if (!b) return; S.skin = b.dataset.v; applySkin(); render(); save(); });
function applyFs() { const i = FS[S.fs] ? S.fs : 1; document.documentElement.style.setProperty('--k', FS[i]); $('fsIn').value = i; $('fsLbl').textContent = FSN[i]; }
$('fsIn').addEventListener('input', () => { S.fs = +$('fsIn').value; applyFs(); render(); });
$('fsIn').addEventListener('change', save);
$('sSave').onclick = () => {
  const P = $('patIn').value.split(/[,\s]+/).map(s => s.trim()).filter(Boolean).slice(0, 20);
  if (P.length) S.pattern = P;
  if (/^\d{4}-\d{2}-\d{2}$/.test($('ancIn').value)) S.anchor = $('ancIn').value;
  $('welcome').hidden = true; save(); closeAll();
};
$('dday').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.go, [y, m] = k.split('-').map(Number); if (memoDirty) saveMemo(); Y = y; M = m - 1; selK = k; render(); });
$('annAdd').onclick = () => { const n = $('annName').value.trim(), d = $('annDate').value, t = $('annType').value; if (!n) { $('annName').focus(); return; } if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { $('annDate').focus(); return; } (S.ann = S.ann || []).push({ n, d, t }); $('annName').value = ''; $('annDate').value = ''; save(); renderAnnList(); renderDday(); render(); };
$('annList').addEventListener('click', e => { const b = e.target.closest('.del'); if (!b) return; S.ann.splice(+b.dataset.a, 1); save(); renderAnnList(); renderDday(); render(); });
let memoDirty = false;
function memoState(t) { $('memoSt').textContent = t; $('memoSave').disabled = !memoDirty; }
function saveMemo() { if (!memoDirty) return; const mk = Y + '-' + p2(M + 1), v = $('memo').value.replace(/\s+$/, ''); if (v) S.memo[mk] = v; else delete S.memo[mk]; memoDirty = false; save(); memoState('저장됐어요 ✓'); }
$('memo').addEventListener('input', () => { memoDirty = true; memoState('저장하지 않은 변경이 있어요'); });
$('memoSave').addEventListener('click', () => { saveMemo(); $('memo').blur(); });
$('memo').addEventListener('blur', () => { if (memoDirty) saveMemo(); });

/* ---------- files: share sheet on the phone, download in a browser ---------- */
async function shareFile(name, text, mime, title) {
  if (NATIVE) {
    const r = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title, files: [r.uri], dialogTitle: title });
    return;
  }
  // iPhone Safari / home-screen web app: open the share sheet with the file when it can.
  const file = new File([text], name, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return; }
    catch (e) { if (e && e.name === 'AbortError') throw new Error('cancel'); }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const cancelled = e => /cancel/i.test(String(e && (e.message || e.errorMessage || e)));

/* ---------- export to calendar (.ics) ----------
   Replaces the artifact's Google Calendar connector, which only works inside Claude.
   UIDs are stable, so importing the same month again updates instead of duplicating. */
function shiftName(s) { return s === '주' ? '주간' : s === '당' ? '당직' : s === '비' ? '비번' : s === OFF ? '휴무' : s; }
const TRX = /(?<!\d)(오전|오후)?\s*(\d{1,2})\s*(?::\s*(\d{2})|시(?!간)\s*(?:(\d{1,2})\s*분|(반))?)/;
function parseTime(t) {
  const m = t.match(TRX); if (!m) return null;
  let h = +m[2]; const mi = m[3] != null ? +m[3] : m[4] != null ? +m[4] : m[5] ? 30 : 0;
  if (m[1] === '오후' && h < 12) h += 12; if (m[1] === '오전' && h === 12) h = 0;
  if (h > 23 || mi > 59) return null;
  const rest = t.replace(m[0], ' ').replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').trim();
  return { h, mi, rest };
}
function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
const icsTxt = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsDate = k => k.replace(/-/g, '');
function icsLocal(k, h, mi) { const [y, m, d] = k.split('-').map(Number), t = new Date(y, m - 1, d, h, mi); return t.getFullYear() + p2(t.getMonth() + 1) + p2(t.getDate()) + 'T' + p2(t.getHours()) + p2(t.getMinutes()) + '00'; }
function fold(line) {
  // RFC 5545: lines longer than 75 octets are folded. Split on characters, not bytes inside one.
  const enc = new TextEncoder(); if (enc.encode(line).length <= 75) return line;
  const out = []; let cur = '', n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; } cur += ch; n += b; }
  out.push(cur); return out.join('\r\n ');
}
function buildIcs(y, m) {
  const dim = new Date(y, m + 1, 0).getDate(), f = key(y, m, 1), l = key(y, m, dim);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const seq = Math.floor(Date.now() / 1000);
  const V = [];
  const add = (uid, sum, start, end, allDay, busy) => {
    V.push('BEGIN:VEVENT', 'UID:' + uid + '@shiftcal', 'DTSTAMP:' + stamp, 'SEQUENCE:' + seq,
      allDay ? 'DTSTART;VALUE=DATE:' + start : 'DTSTART:' + start,
      allDay ? 'DTEND;VALUE=DATE:' + end : 'DTEND:' + end,
      'SUMMARY:' + icsTxt(sum), 'DESCRIPTION:' + icsTxt('근무달력에서 내보냄'),
      'TRANSP:' + (busy ? 'OPAQUE' : 'TRANSPARENT'), 'END:VEVENT');
  };
  let n = 0;
  for (let k = f; k <= l; k = addDays(k, 1)) {
    const s = shiftOf(k);
    // One shift per date: the UID is the date, so a changed shift replaces the old one.
    if (s) { add('shift-' + icsDate(k), '[근무] ' + shiftName(s), icsDate(k), icsDate(addDays(k, 1)), true, s === '당'); n++; }
    for (const x of (S.ev[k] || [])) {
      const t = String(x).replace(/\s*\n\s*/g, ' ').trim(); if (!t) continue;
      const tm = parseTime(t), uid = 'ev-' + icsDate(k) + '-' + hash(t);
      if (tm) add(uid, tm.rest || t, icsLocal(k, tm.h, tm.mi), icsLocal(k, tm.h + 1, tm.mi), false, true);
      else add(uid, t, icsDate(k), icsDate(addDays(k, 1)), true, false);
      n++;
    }
  }
  for (const g of (S.rng || [])) if (g.s <= l && g.e >= f) {
    const t = String(g.t).replace(/\s*\n\s*/g, ' ').trim(); if (!t) continue;
    add('rg-' + icsDate(g.s) + '-' + hash(t), t, icsDate(g.s), icsDate(addDays(g.e, 1)), true, false); n++;
  }
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//shiftcal//근무달력 ' + VERSION + '//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-TIMEZONE:Asia/Seoul', ...V, 'END:VCALENDAR'];
  return { text: lines.map(fold).join('\r\n') + '\r\n', n };
}
$('icsBtn').onclick = async () => {
  if (memoDirty) saveMemo();
  const { text, n } = buildIcs(Y, M);
  if (!n) { $('icsMsg').textContent = (M + 1) + '월에는 내보낼 근무나 일정이 없어요.'; return; }
  try {
    await shareFile('근무달력-' + Y + '-' + p2(M + 1) + '.ics', text, 'text/calendar', (M + 1) + '월 근무와 일정');
    $('icsMsg').textContent = (M + 1) + '월 ' + n + '개를 캘린더 파일로 만들었어요. 근무가 바뀐 날은 다시 내보내면 고쳐지지만, 달력에서 지운 일정은 캘린더에서 직접 지워 주세요.';
  } catch (e) {
    if (!cancelled(e)) $('icsMsg').textContent = '파일을 만들지 못했어요. 다시 눌러 주세요.';
  }
};

/* ---------- backup / restore ---------- */
$('bkOut').onclick = async () => {
  if (memoDirty) saveMemo();
  const d = new Date(), name = '근무달력-백업-' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '.json';
  try {
    await shareFile(name, JSON.stringify({ app: 'shiftcal', v: 1, data: S }, null, 1), 'application/json', '근무달력 백업');
    $('bkMsg').textContent = '백업 파일을 만들었어요. 메일이나 드라이브에 보관해 두세요.';
  } catch (e) {
    if (!cancelled(e)) $('bkMsg').textContent = '백업 파일을 만들지 못했어요. 다시 눌러 주세요.';
  }
};
$('bkIn').onclick = () => { $('bkFile').value = ''; $('bkFile').click(); };
$('bkFile').addEventListener('change', async () => {
  const f = $('bkFile').files && $('bkFile').files[0]; if (!f) return;
  try {
    const o = JSON.parse(await f.text());
    const data = o && o.app === 'shiftcal' ? o.data : null;
    if (!data || typeof data !== 'object') throw new Error('not a backup');
    if (!confirm('백업 파일로 지금 데이터를 바꿀까요? 지금 있는 근무 변경, 일정, 메모는 백업 내용으로 바뀌어요.')) return;
    S = normalize(data); await save();
    applyFs(); applySkin(); renderDday(); renderAnnList(); render();
    $('patIn').value = S.pattern.join(','); $('ancIn').value = S.anchor;
    $('bkMsg').textContent = '백업을 불러왔어요 ✓';
  } catch (e) {
    $('bkMsg').textContent = '근무달력 백업 파일이 아니에요. 다른 파일을 골라 주세요.';
  }
});

/* ---------- app lifecycle ---------- */
function refreshToday() {
  const d = new Date(), k = key(d.getFullYear(), d.getMonth(), d.getDate());
  if (k === todayK) return;
  const wasViewingToday = Y === now.getFullYear() && M === now.getMonth();
  now = d; todayK = k;
  if (wasViewingToday) { Y = now.getFullYear(); M = now.getMonth(); }
  renderDday(); render();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshToday(); else if (memoDirty) saveMemo(); });
if (NATIVE) {
  App.addListener('backButton', () => { if (isOpen()) closeAll(); else App.minimizeApp(); });
  App.addListener('pause', () => { if (memoDirty) saveMemo(); });
}

(async () => {
  const stored = await load();
  S = normalize(stored);
  $('ver').textContent = '근무달력 ' + VERSION;
  applyFs(); applySkin(); renderDday(); render(); memoState('');
  if (NATIVE) SplashScreen.hide().catch(() => {});
  else {
    // Web app: work offline, and ask the browser not to clear this site's data.
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }
  if (!stored) { await save(); $('welcome').hidden = false; openSettings(); }
})();
