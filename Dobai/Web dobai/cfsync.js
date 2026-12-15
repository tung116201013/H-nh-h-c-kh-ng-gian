/* dự phòng: nếu trang chưa nạp hộp thoại riêng (dbdlg) thì dùng tạm hộp thoại trình duyệt */
if (typeof window !== 'undefined' && !window.dbConfirm) { window.dbAlert = m => { alert(m); return Promise.resolve(); }; window.dbConfirm = m => Promise.resolve(confirm(m)); window.dbPrompt = (m, d) => Promise.resolve(prompt(m, d)); }
/* Tài khoản + đồng bộ dữ liệu lên Cloudflare (D1). Không đăng nhập vẫn dùng bình thường (lưu trên máy). */
(() => {
  'use strict';
  if (window.__cfsync) return; window.__cfsync = true;

  const API_BASE = 'https://dobai-api.bh13.workers.dev';   // địa chỉ Worker API
  const CHUNK = 700000;                                              // cắt file thành phần ~700KB
  const MAX_CLOUD_BYTES = 50 * 1048576;                              // >50 MB: bắt buộc chỉ lưu trên máy
  const SCAN_MS = 30000;
  const LS_INTERNAL = /^(cfsync:|ai_anon_id$)/;
  const isSyncLs = (k) => !!k && !LS_INTERNAL.test(k);
  const OWNER_KEY = 'cfsync:owner';
  const STORES = [
    { db: 'dc', store: 'kv', kp: null },
    { db: 'dc-kho', store: 'kv', kp: null },
    { db: 'dc-chat-history', store: 'chats', kp: 'id' },
    { db: 'sk_db', store: 'skills', kp: 'name' },
    { db: 'dc-libsync', store: 'kv', kp: null },   // Kho thư viện (khối lib-sync đóng gói từng thư viện vào đây)
  ];
  const NSLS = 'ls';
  const nsIdb = (s) => `idb:${s.db}/${s.store}`;
  const LABEL = { ls: 'Cài đặt & tiến độ', 'idb:dc/kv': 'Dữ liệu chính', 'idb:dc-kho/kv': 'Kho dữ liệu', 'idb:dc-chat-history/chats': 'Cuộc chat', 'idb:dc-libsync/kv': 'Kho thư viện', 'idb:sk_db/skills': 'Kỹ năng' };

  let user = null, busy = false, pending = false, lastMsg = '', lastOk = 0, lastErr = '';
  let me = null;
  const ICON = { free: '', plus: '⭐', pro: '💎', ultra: '🚀', admin: '🛡️', founder: '👑' };
  const emitMe = () => { try { window.dispatchEvent(new CustomEvent('cfs:me')); } catch { } };
  window.CFS = {
    api: API_BASE, call: (p, o) => call(p, o),
    get token() { return getTok(); }, get user() { return user; }, get me() { return me; },
    get role() { return (me && me.role) || 'free'; }, get rank() { return (me && me.rank) || 0; },
    can: (f) => !!(user && me && !me.banned && me.feat && me.feat[f]),
    open: (tab) => (user ? openAccount(tab || 'acc') : showLogin()),
    openStats: () => (user ? openAccount('stats') : showLogin()),
  };

  /* ---------- tiện ích ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => /^https?:\/\//i.test(String(u || '')) ? u : '';
  const fmtT = (t) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const fmtD = (t) => new Date(t).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const fmtMB = (n) => n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(0, Math.round(n / 1024)) + ' KB';
  const getTok = () => { try { return localStorage.getItem('cfsync:tok'); } catch { return null; } };
  const setTok = (t) => { try { t ? Storage.prototype.setItem.call(localStorage, 'cfsync:tok', t) : localStorage.removeItem('cfsync:tok'); } catch { } };
  const getOwner = () => { try { return localStorage.getItem(OWNER_KEY) || ''; } catch { return ''; } };
  const setOwner = (v) => { try { v ? Storage.prototype.setItem.call(localStorage, OWNER_KEY, v) : localStorage.removeItem(OWNER_KEY); } catch { } };
  const autoOn = () => { try { return localStorage.getItem('cfsync:auto') !== '0'; } catch { return true; } };
  const setAuto = (v) => { try { Storage.prototype.setItem.call(localStorage, 'cfsync:auto', v ? '1' : '0'); } catch { } };
  const autoCleanOn = () => { try { return localStorage.getItem('cfsync:auto_clean') === '1'; } catch { return false; } };
  const setAutoClean = (v) => { try { Storage.prototype.setItem.call(localStorage, 'cfsync:auto_clean', v ? '1' : '0'); } catch { } };
  const lsSetRaw = (k, v) => { try { Storage.prototype.setItem.call(localStorage, k, v); } catch (e) { console.warn('[cfsync] ls', e); } };
  const hash53 = (str) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + str.length.toString(36); };
  const sha256 = async (blob) => { const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); };
  const toB64 = (blob) => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.onerror = () => no(fr.error); fr.readAsDataURL(blob); });
  async function call(path, opt = {}) {
    const t = getTok();
    return fetch(API_BASE + path, { ...opt, headers: { ...(t ? { authorization: 'Bearer ' + t } : {}), ...(opt.headers || {}) } });
  }
  const errOf = async (r, d) => (await r.json().catch(() => ({}))).error || d;

  /* ---------- IndexedDB ---------- */
  const openDb = (s) => new Promise((ok, no) => {
    const r = indexedDB.open(s.db, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(s.store)) r.result.createObjectStore(s.store, s.kp ? { keyPath: s.kp } : undefined); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
  });
  async function idbAll(s) {
    const db = await openDb(s);
    try {
      return await new Promise((ok, no) => {
        const out = [], q = db.transaction(s.store, 'readonly').objectStore(s.store).openCursor();
        q.onsuccess = () => { const c = q.result; if (c) { out.push([c.key, c.value]); c.continue(); } else ok(out); };
        q.onerror = () => no(q.error);
      });
    } finally { db.close(); }
  }
  async function idbPut(s, key, val) {
    const db = await openDb(s);
    try { await new Promise((ok, no) => { const t = db.transaction(s.store, 'readwrite'); s.kp ? t.objectStore(s.store).put(val) : t.objectStore(s.store).put(val, key); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); }
  }
  async function idbDel(s, key) {
    const db = await openDb(s);
    try { await new Promise((ok, no) => { const t = db.transaction(s.store, 'readwrite'); t.objectStore(s.store).delete(key); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); }
  }
  async function idbClear(s) {
    const db = await openDb(s);
    try { await new Promise((ok, no) => { const t = db.transaction(s.store, 'readwrite'); t.objectStore(s.store).clear(); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); }
  }
  function clearNamedDb(name) {
    return new Promise((ok) => {
      try {
        const r = indexedDB.open(name);
        r.onerror = () => ok();
        r.onsuccess = () => {
          const db = r.result;
          try {
            const names = [...db.objectStoreNames];
            if (!names.length) { db.close(); return ok(); }
            const t = db.transaction(names, 'readwrite');
            names.forEach(n => t.objectStore(n).clear());
            t.oncomplete = t.onerror = t.onabort = () => { db.close(); ok(); };
          } catch { try { db.close(); } catch { } ok(); }
        };
      } catch { ok(); }
    });
  }
  async function clearLocalUserData() {
    try {
      const ks = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isSyncLs(k) || /^cfsync:m:/.test(k)) ks.push(k); }
      ks.forEach(k => { try { Storage.prototype.removeItem.call(localStorage, k); } catch { } });
    } catch { }
    for (const s of STORES) { try { await idbClear(s); } catch (e) { console.warn('[cfsync] clear', s.db, e); } }
    await clearNamedDb('dc-lib');
  }
  async function deleteLocalItem(e) {
    if (e.ns === NSLS) { try { Storage.prototype.removeItem.call(localStorage, e.k); } catch { } return; }
    if (e.s) await idbDel(e.s, e.key);
  }

  /* ---------- mã hoá giá trị (Blob/ArrayBuffer -> tham chiếu) ---------- */
  function encode(v, blobs) {
    if (v === null || typeof v !== 'object') return v;
    if (v instanceof Blob) { const ph = { $blob: null, k: (v instanceof File) ? 'file' : 'blob', t: v.type, n: v.name || '', s: v.size, lm: v.lastModified || 0 }; blobs.push([ph, v]); return ph; }
    if (v instanceof ArrayBuffer) { const ph = { $blob: null, k: 'ab', s: v.byteLength }; blobs.push([ph, new Blob([v])]); return ph; }
    if (ArrayBuffer.isView(v)) { const ph = { $blob: null, k: 'view:' + v.constructor.name, s: v.byteLength }; blobs.push([ph, new Blob([v])]); return ph; }
    if (v instanceof Date) return { $date: v.getTime() };
    if (Array.isArray(v)) return v.map(x => encode(x, blobs));
    const o = {}; for (const k of Object.keys(v)) o[k] = encode(v[k], blobs); return o;
  }
  const sigOf = (enc) => hash53(JSON.stringify(enc, (k, x) => (x && x.$blob === null ? { ...x, lm: 0 } : x)));
  const rebuild = async (v, blob) => {
    if (v.k === 'file') return new File([blob], v.n || 'file', { type: v.t || '', lastModified: v.lm || Date.now() });
    if (v.k === 'ab') return await blob.arrayBuffer();
    if (v.k && v.k.startsWith('view:')) { const C = window[v.k.slice(5)] || Uint8Array; return new C(await blob.arrayBuffer()); }
    return blob;
  };
  async function decode(v, fromBackup, localHint) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return Promise.all(v.map((x, i) => decode(x, fromBackup, Array.isArray(localHint) ? localHint[i] : undefined)));
    if ('$date' in v) return new Date(v.$date);
    if ('$blob' in v) {
      if (v.$localOnly || !v.$blob) {
        if (localHint instanceof Blob && (!v.s || localHint.size === v.s)) return localHint;
        if (localHint instanceof ArrayBuffer && (!v.s || localHint.byteLength === v.s)) return localHint;
        if (ArrayBuffer.isView(localHint) && (!v.s || localHint.byteLength === v.s)) return localHint;
        return rebuild(v, new Blob([], { type: v.t || '' }));
      }
      if (fromBackup) { const b = await (await fetch('data:application/octet-stream;base64,' + (v.$data || ''))).blob(); return rebuild(v, v.t ? new Blob([b], { type: v.t }) : b); }
      const mr = await call('/api/blob/' + v.$blob); if (!mr.ok) throw new Error('thiếu file ' + String(v.$blob).slice(0, 8));
      const meta = await mr.json();
      const parts = await Promise.all(Array.from({ length: meta.parts }, async (_, i) => {
        const pr = await call('/api/blob/' + v.$blob + '/' + i); if (!pr.ok) throw new Error('thiếu phần file');
        return (await fetch('data:application/octet-stream;base64,' + await pr.text())).blob();
      }));
      return rebuild(v, new Blob(parts, { type: v.t || '' }));
    }
    const o = {};
    for (const k of Object.keys(v)) o[k] = await decode(v[k], fromBackup, localHint && typeof localHint === 'object' ? localHint[k] : undefined);
    return o;
  }

  /* ---------- quét dữ liệu trên máy ---------- */
  async function scanLocal() {
    const map = new Map(), failed = new Set();
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isSyncLs(k)) map.set(NSLS + '\u0001' + k, { ns: NSLS, k, val: localStorage.getItem(k) }); } } catch { failed.add(NSLS); }
    for (const s of STORES) {
      let rows; try { rows = await idbAll(s); } catch (e) { console.warn('[cfsync] đọc', s.db, e); failed.add(nsIdb(s)); continue; }
      for (const [key, val] of rows) { const k = JSON.stringify(key); map.set(nsIdb(s) + '\u0001' + k, { ns: nsIdb(s), k, s, key, val }); }
    }
    return { map, failed };
  }

  /* ---------- sổ theo dõi (manifest) ---------- */
  const mkey = () => 'cfsync:m:' + (user && (user.email || user.id));
  const loadM = () => { try { return JSON.parse(localStorage.getItem(mkey()) || 'null'); } catch { return null; } };
  const saveM = (m) => lsSetRaw(mkey(), JSON.stringify(m));
  const itemUrl = (ns, k) => `/api/item?ns=${encodeURIComponent(ns)}&k=${encodeURIComponent(k)}`;

  async function applyRemote(it, localHint) {
    if (it.ns === NSLS) {
      if (it.deleted) { try { Storage.prototype.removeItem.call(localStorage, it.k); } catch { } return; }
      const r = await call(itemUrl(it.ns, it.k)); if (!r.ok) throw new Error('đọc mục lỗi');
      lsSetRaw(it.k, (await r.json()).v); return;
    }
    const s = STORES.find(x => nsIdb(x) === it.ns); if (!s) return;
    const key = JSON.parse(it.k);
    if (it.deleted) { await idbDel(s, key); return; }
    const r = await call(itemUrl(it.ns, it.k)); if (!r.ok) throw new Error('đọc mục lỗi');
    const val = await decode((await r.json()).v, false, localHint);
    if (s.kp && val && typeof val === 'object') val[s.kp] = key;
    await idbPut(s, key, val);
  }

  async function pushBlob(blob) {
    const h = await sha256(blob);
    const head = await call('/api/blob/' + h, { method: 'HEAD' });
    if (head.status !== 200) {
      const n = Math.max(1, Math.ceil(blob.size / CHUNK));
      for (let i = 0; i < n; i++) {
        const b64 = await toB64(blob.slice(i * CHUNK, (i + 1) * CHUNK));
        const r = await call('/api/blob/' + h + '/' + i, { method: 'PUT', body: b64, headers: { 'content-type': 'text/plain' } });
        if (!r.ok) throw new Error(await errOf(r, 'tải file lỗi'));
      }
      const dr = await call('/api/blob/' + h + '/done', { method: 'POST', body: JSON.stringify({ size: blob.size, type: blob.type || '', parts: n }), headers: { 'content-type': 'application/json' } });
      if (!dr.ok) throw new Error(await errOf(dr, 'chốt file lỗi'));
    }
    return h;
  }
  async function pushItem(e, sig) {
    const blobs = []; const v = e.ns === NSLS ? e.val : encode(e.val, blobs);
    let skippedBig = 0;
    for (const [ph, blob] of blobs) {
      if (blob.size > MAX_CLOUD_BYTES) { ph.$localOnly = true; ph.$blob = null; skippedBig++; continue; }
      ph.$blob = await pushBlob(blob);
    }
    const body = JSON.stringify({ v });
    if (body.length > MAX_CLOUD_BYTES) return { skippedBig: skippedBig + 1, itemSkipped: true };
    const r = await call(itemUrl(e.ns, e.k), { method: 'PUT', body, headers: { 'x-sig': sig, 'content-type': 'application/json' } });
    if (!r.ok) throw new Error(await errOf(r, 'lưu lỗi'));
    return { skippedBig };
  }

  /* ---------- đồng bộ ---------- */
  const idOf = (it) => it.ns + '\u0001' + it.k;
  const TAB_ID = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const LOCK_KEY = 'cfsync:lock';
  const KEEP_LOCAL_NS = new Set([NSLS, 'idb:dc/kv', 'idb:dc-chat-history/chats', 'idb:sk_db/skills']);
  function acquireSyncLock() {
    try {
      const now = Date.now(), raw = localStorage.getItem(LOCK_KEY);
      if (raw) {
        const lk = JSON.parse(raw);
        if (lk && lk.id !== TAB_ID && now - (lk.t || 0) < 12000) return false;
      }
      Storage.prototype.setItem.call(localStorage, LOCK_KEY, JSON.stringify({ id: TAB_ID, t: now }));
      const check = JSON.parse(localStorage.getItem(LOCK_KEY) || '{}');
      return check.id === TAB_ID;
    } catch { return true; }
  }
  function releaseSyncLock() {
    try {
      const raw = localStorage.getItem(LOCK_KEY);
      if (raw && JSON.parse(raw).id === TAB_ID) localStorage.removeItem(LOCK_KEY);
    } catch { }
  }
  window.addEventListener('pagehide', releaseSyncLock);
  window.addEventListener('beforeunload', releaseSyncLock);
  async function sync(initial, opts = {}) {
    if (!user) return;
    if (busy) { pending = true; return; }
    if (!acquireSyncLock()) {
      if (initial && !opts._retried) setTimeout(() => sync(initial, { ...opts, _retried: true }), 1500);
      return;
    }
    busy = true; setStatus('syncing');
    const syncOwner = (user && (user.email || user.id)) || '';
    try {
      let M = loadM();
      const mode = opts.mode || '';                                  // 'pull' = lấy đè từ đám mây, 'push' = gửi đè lên, 'merge' = chỉ lấy mục chưa có trên máy
      if (!M || mode === 'pull') M = { since: 0, items: {}, offloaded: {} };
      else if (mode === 'push') M = { since: M.since, items: {}, offloaded: {} };
      else if (mode === 'merge') M = { since: 0, items: M.items || {}, offloaded: {} };
      if (!M.offloaded) M.offloaded = {};
      const first = !loadM() || mode === 'pull';                      // lần đầu trên máy này: ưu tiên bản trên đám mây (không áp dụng cho 'merge')
      const prevIds = new Set(Object.keys(M.items));
      const doClean = autoCleanOn() && mode !== 'pull' && mode !== 'merge';

      const { map: local, failed } = await scanLocal();
      let hasLocalChat = false;
      for (const e of local.values()) { if (e.ns === 'idb:dc-chat-history/chats') { hasLocalChat = true; break; } }
      const fetchSince = (!hasLocalChat && !failed.has('idb:dc-chat-history/chats')) ? 0 : Math.max(0, (M.since || 0) - 1);

      const ir = await call('/api/index?since=' + fetchSince);
      if (ir.status === 401) { setTok(null); user = null; setStatus(''); toast('Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.'); return; }
      if (!ir.ok) throw new Error('index ' + ir.status);
      const { items: remote, now } = await ir.json();

      // Kiểm tra lại xem tab khác có vừa đổi tài khoản/đăng xuất trong lúc gọi mạng không
      const curOwnerNow = getOwner();
      if (syncOwner && curOwnerNow && syncOwner !== curOwnerNow) return;

      const changed = new Set();
      for (const [id, e] of local) { e._sig = sigOf(e.ns === NSLS ? e.val : encode(e.val, [])); if (M.items[id] !== e._sig) changed.add(id); }

      const handled = new Set();          // mục vừa nhận/đã khớp: KHÔNG gửi lại, KHÔNG coi là bị xoá
      const remoteDel = new Set(remote.filter(r => r.deleted).map(idOf));

      /* an toàn: đám mây báo xoá quá nhiều mục trên máy này thì hỏi trước */
      const toKill = remote.filter(r => r.deleted && local.has(idOf(r)) && !changed.has(idOf(r)));
      let allowKill = true;
      if (toKill.length >= 5 && toKill.length > local.size * 0.4 && !opts.force) {
        allowKill = !initial && (await dbConfirm(`Đám mây báo đã xoá ${toKill.length} mục đang có trên máy này. Xoá luôn trên máy?\n\nChọn Hủy để GIỮ dữ liệu và gửi lại lên đám mây.`));
      }

      let applied = 0, pushed = 0, skippedBig = 0, cleaned = 0;
      const keepLocalIds = new Set();
      const toApply = [];
      for (const it of remote) {
        const id = idOf(it), have = local.get(id);
        if (it.deleted) {
          if (have && !changed.has(id) && allowKill) { toApply.push({ it, prev: undefined }); handled.add(id); }
          else if (have) { /* giữ bản trên máy, sẽ gửi lại */ }
          else handled.add(id);
          delete M.items[id]; delete M.offloaded[id];           // mục giữ lại trên máy sẽ được gửi lên lại ở bước dưới
          continue;
        }
        if (M.items[id] === it.sig && (have || (doClean && !KEEP_LOCAL_NS.has(it.ns)))) continue;
        if (have && have._sig === it.sig) { M.items[id] = it.sig; delete M.offloaded[id]; handled.add(id); continue; }
        if (have && mode === 'merge') { continue; }                    // chế độ merge: tuyệt đối không ghi đè dữ liệu đang có trên máy
        if (have && changed.has(id) && !first) continue;            // máy này mới sửa -> giữ bản máy, đẩy lên sau
        if (doClean && !have && !KEEP_LOCAL_NS.has(it.ns)) { M.items[id] = it.sig; M.offloaded[id] = it.sig; handled.add(id); continue; }
        toApply.push({ it, prev: have && have.val, id });
        handled.add(id);
      }
      if (toApply.length) {
        let idx = 0;
        const workers = Array.from({ length: Math.min(6, toApply.length) }, async () => {
          while (idx < toApply.length) {
            const job = toApply[idx++];
            await applyRemote(job.it, job.prev);
            applied++;
            if (!job.it.deleted && job.id) { delete M.offloaded[job.id]; M.items[job.id] = job.it.sig; }
          }
        });
        await Promise.all(workers);
      }

      /* gửi thay đổi trên máy lên */
      for (const [id, e] of local) {
        if (handled.has(id) || M.items[id] === e._sig) continue;
        const pr = await pushItem(e, e._sig);
        if (pr && pr.skippedBig) skippedBig += pr.skippedBig;
        if (pr && (pr.skippedBig || pr.itemSkipped)) keepLocalIds.add(id);
        M.items[id] = e._sig; delete M.offloaded[id];
        if (!pr || !pr.itemSkipped) pushed++;
      }

      /* mục đã bị xoá ở máy này (không tính mục đã tự dọn lên mây) -> xoá (mềm) trên đám mây */
      const gone = [...prevIds].filter(id => !local.has(id) && !M.offloaded[id] && !handled.has(id) && !remoteDel.has(id) && !failed.has(id.split('\u0001')[0]) && M.items[id] !== undefined);
      let doKill = true;
      if (gone.length >= 5 && gone.length > prevIds.size * 0.4 && !opts.force) {
        doKill = !initial && (await dbConfirm(`Máy này vừa mất ${gone.length} mục. Xoá luôn trên đám mây?\n\nChọn Hủy để giữ dữ liệu trên đám mây (xem Tài khoản > Tải lại từ đám mây để lấy về).`));
      }
      if (doKill) for (const id of gone) { const [ns, k] = id.split('\u0001'); const r = await call(itemUrl(ns, k), { method: 'DELETE' }); if (r.ok) { delete M.items[id]; delete M.offloaded[id]; } }

      /* đồng bộ xong -> xóa dữ liệu đã đồng bộ đang lưu trên máy (giữ lại file >50 MB và dữ liệu cốt lõi) */
      if (doClean) {
        for (const [id, e] of local) {
          if (KEEP_LOCAL_NS.has(e.ns) || keepLocalIds.has(id) || M.items[id] !== e._sig) continue;
          if (e.ns !== NSLS && e.val && typeof e.val === 'object') {
            const b = []; encode(e.val, b);
            if (b.some(([, blob]) => blob.size > MAX_CLOUD_BYTES)) continue;
          }
          await deleteLocalItem(e);
          M.offloaded[id] = e._sig;
          cleaned++;
        }
      }

      M.since = now; saveM(M); lastOk = Date.now(); lastErr = '';
      lastMsg = (pushed || applied ? `↑${pushed} ↓${applied}` : 'không có thay đổi') + (cleaned ? ` · Đã dọn ${cleaned} mục trên máy` : '') + (skippedBig ? ` · ${skippedBig} tệp >50MB giữ trên máy` : '');
      setStatus('ok');
      if (applied) {
        const last = Number(sessionStorage.getItem('cfsync:rl') || 0);
        if (opts.reload || (initial && Date.now() - last > 5000)) { sessionStorage.setItem('cfsync:rl', String(Date.now())); location.reload(); }
        else toast('Có dữ liệu mới từ thiết bị khác. Bấm để tải lại.', () => location.reload());
      }
    } catch (e) { console.warn('[cfsync]', e); lastErr = String(e.message || e); setStatus('err'); }
    finally { busy = false; releaseSyncLock(); if (pending) { pending = false; setTimeout(() => sync(false), 800); } if ($('#cfs-acc')) renderAccount(); }
  }

  /* ---------- giao diện ---------- */
  const css = document.createElement('style');
  css.textContent = `
#cfs-btn{display:none!important}
#cfs-btn{position:fixed;right:12px;bottom:12px;z-index:2147483000;display:flex;align-items:center;gap:8px;font:600 13px/1.2 system-ui,sans-serif;background:#1f2937;color:#fff;border:0;border-radius:22px;padding:8px 14px 8px 9px;box-shadow:0 4px 16px #0006;cursor:pointer;max-width:75vw}
#cfs-btn.cf-err{background:#b91c1c}#cfs-btn.ok{background:#166534}
#cfs-btn .cf-av{width:24px;height:24px;border-radius:50%;background:#ffffff33;display:grid;place-items:center;font-size:13px;overflow:hidden;flex:0 0 24px}
#cfs-btn .cf-av img{width:100%;height:100%;object-fit:cover}
#cfs-ov{--bg:#f3f5f9;--card:#fff;--ink:#17233B;--mute:#5b6b82;--line:#e1e6ee;--acc:#1b2f7b;--soft:#eaeefb;--bad:#b91c1c;--ok:#15803d;color-scheme:light;position:fixed;inset:0;z-index:2147483001;background:var(--bg);display:flex;font:14px/1.5 var(--u-font,"Be Vietnam Pro",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif);color:var(--ink)}
#cfs-ov *{box-sizing:border-box}
#cfs-ov .cf-sheet{width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;background:var(--bg)}
#cfs-ov .cf-bar2{flex:0 0 auto;display:flex;align-items:center;gap:6px;height:56px;padding:0 10px 0 6px;padding-top:env(safe-area-inset-top,0px);background:#fff;border-bottom:1px solid var(--line)}
#cfs-ov .cf-bar2 button{flex:0 0 auto;display:flex;align-items:center;gap:6px;min-height:44px;padding:0 12px;border:0;background:none;color:var(--acc);font:600 15px/1 inherit;font-family:inherit;cursor:pointer;border-radius:10px}
#cfs-ov .cf-bar2 button:active{background:var(--soft)}
#cfs-ov .cf-bar2 b{flex:1;text-align:center;font-size:16px;margin-right:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cfs-ov .cf-page{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;width:100%;max-width:640px;margin:0 auto;padding:14px 14px calc(28px + env(safe-area-inset-bottom,0px))}
#cfs-ov .cf-page.cf-wide{max-width:800px}
#cfs-ov h2{margin:0;font-size:18px;font-weight:700;letter-spacing:-.01em}
#cfs-ov h3{margin:0 0 4px;font-size:14px;font-weight:700;color:var(--ink)}
#cfs-ov .cf-top{display:flex;align-items:center;gap:12px;margin-bottom:14px}
#cfs-ov .cf-big{width:56px;height:56px;border-radius:50%;background:var(--acc);color:#fff;display:grid;place-items:center;font-size:21px;font-weight:700;overflow:hidden;flex:0 0 56px;border:2px solid #fff;box-shadow:0 0 0 1px var(--line)}
#cfs-ov .cf-big img{width:100%;height:100%;object-fit:cover}
#cfs-ov .cf-who{min-width:0;flex:1}#cfs-ov .cf-who b{display:block;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#cfs-ov .cf-who span{color:var(--mute);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}
#cfs-ov .cf-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 16px 14px;margin-bottom:12px}
#cfs-ov .cf-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0}
#cfs-ov .cf-card h3+.cf-row{padding-top:4px}
#cfs-ov .cf-card .cf-row+.cf-row{border-top:1px solid var(--line)}
#cfs-ov .cf-card .cf-row.cf-leg{border-top:0;padding:3px 0}
#cfs-ov .cf-row small{color:var(--mute)}
#cfs-ov .cf-pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:600;background:#e7f6ec;color:var(--ok)}
#cfs-ov .cf-pill::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}
#cfs-ov .cf-pill.cf-err{background:#fdeaea;color:var(--bad);margin:0;font-size:12px}#cfs-ov .cf-pill.cf-busy{background:var(--soft);color:var(--acc)}
#cfs-ov button.cf-b{font-family:inherit;font-size:14px;font-weight:600;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid var(--line);background:#fff;color:var(--ink);cursor:pointer;line-height:1.2}
#cfs-ov button.cf-b:active{background:var(--soft)}
#cfs-ov button.cf-b.cf-p{background:var(--acc);border-color:var(--acc);color:#fff}
#cfs-ov button.cf-b.cf-p:active{background:#14235f}
#cfs-ov button.cf-b.cf-d{color:var(--bad);border-color:#efc3c3;background:#fff}
#cfs-ov button.cf-b:disabled{opacity:.5}
#cfs-ov button:focus-visible,#cfs-ov input:focus-visible,#cfs-ov select:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
#cfs-ov .cf-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
#cfs-ov .cf-btns .cf-full{flex:1 1 100%}#cfs-ov .cf-btns .cf-half{flex:1 1 calc(50% - 4px)}
#cfs-ov .cf-meter{height:8px;border-radius:99px;background:#e9edf4;overflow:hidden;display:flex;margin:8px 0 10px}
#cfs-ov .cf-meter i{display:block;height:100%}
#cfs-ov .cf-leg{display:flex;align-items:center;gap:8px;font-size:13px}
#cfs-ov .cf-leg i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px}
#cfs-ov .cf-sw{position:relative;width:48px;height:28px;flex:0 0 48px}
#cfs-ov .cf-sw input{opacity:0;position:absolute;inset:0;width:100%;height:100%;margin:0;z-index:2}
#cfs-ov .cf-sw span{position:absolute;inset:0;border-radius:99px;background:#cbd2de;transition:.2s}
#cfs-ov .cf-sw span::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:.2s;box-shadow:0 1px 3px rgba(15,23,42,.3)}
#cfs-ov .cf-sw input:checked+span{background:var(--acc)}#cfs-ov .cf-sw input:checked+span::after{left:23px}
#cfs-ov .cf-tr{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 0;border-top:1px solid var(--line)}
#cfs-ov .cf-tr div{min-width:0}#cfs-ov .cf-tr b{display:block;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#cfs-ov .cf-tr small{color:var(--mute)}
#cfs-ov .cf-err{color:var(--bad);font-size:13px;margin:6px 0 0}
#cfs-ov .cf-hint{color:var(--mute);font-size:13px;margin:6px 0 0}
#cfs-ov .cf-note{background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;color:var(--mute);font-size:12.5px;margin:14px 0 0}
#cfs-ov ul.cf-ft{list-style:none;padding:0;margin:12px 0 4px}#cfs-ov ul.cf-ft li{padding:6px 0 6px 28px;position:relative}
#cfs-ov ul.cf-ft li::before{content:"✓";position:absolute;left:0;top:7px;width:18px;height:18px;border-radius:50%;background:#dcfce7;color:var(--ok);font-size:11px;font-weight:700;display:grid;place-items:center}
#cfs-ov .cf-login{text-align:left}
#cfs-ov .cf-logo{width:48px;height:48px;border-radius:14px;background:var(--acc);color:#fff;display:grid;place-items:center;font-size:24px;margin:2px 0 12px}
#cfs-ov .cf-gwrap{min-height:44px;display:flex;justify-content:center;margin-top:14px}
#cfs-ov .cf-in{flex:1;min-width:0;font-family:inherit;font-size:14px;height:44px;padding:0 12px;border-radius:12px;border:1px solid var(--line);background:#fff;color:var(--ink);letter-spacing:.03em}
#cfs-ov .cf-in::placeholder{color:#97a3b6;letter-spacing:0}
#cfs-ov select.cf-in,#cfs-ov textarea.cf-in{letter-spacing:0}#cfs-ov textarea.cf-in{height:auto;padding:10px 12px}
#cfs-ov .cf-role{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:99px;font-weight:700;font-size:13px;background:#eef1f6;color:var(--ink);border:1px solid var(--line)}
#cfs-ov .cf-r-plus{background:#fef3c7;color:#92400e;border-color:#f5dc8a}#cfs-ov .cf-r-pro{background:#e0e9ff;color:#1e3a8a;border-color:#c3d3fb}#cfs-ov .cf-r-ultra{background:#ede9fe;color:#5b21b6;border-color:#d8cdfa}#cfs-ov .cf-r-admin{background:#fee2e2;color:#991b1b;border-color:#f6c0c0}#cfs-ov .cf-r-founder{background:#fff4d6;color:#7a4a00;border-color:#f1d28a}
#cfs-ov .cf-feat{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
#cfs-ov .cf-feat>div{display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:10px;background:var(--bg);font-size:13px;line-height:1.25;min-width:0}
#cfs-ov .cf-feat>div.off{color:var(--mute)}
#cfs-ov .cf-feat small{display:block;font-size:11px;color:var(--mute)}
#cfs-ov .cf-ic{flex:0 0 20px;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:10px;font-style:normal;font-weight:700;background:#e6eaf1;color:var(--mute)}
#cfs-ov .cf-ic.on{background:#dcfce7;color:var(--ok);font-size:12px}
#cfs-ov .cf-card .cf-row.cf-redeem{border-top:1px solid var(--line);margin-top:12px;padding-top:12px}
#cfs-ov .cf-tabs{display:flex;gap:6px;overflow:auto;margin:0 0 12px;padding-bottom:2px}#cfs-ov .cf-tabs button{flex:0 0 auto;min-height:40px}
#cfs-ov .cf-tabs button.on{background:var(--acc);color:#fff;border-color:var(--acc)}
#cfs-ov .cf-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
#cfs-ov .cf-stat{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 14px}#cfs-ov .cf-stat b{display:block;font-size:22px;line-height:1.2}#cfs-ov .cf-stat small{color:var(--mute)}
#cfs-ov .cf-u{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line);cursor:pointer}
#cfs-ov .cf-u .cf-av2{width:36px;height:36px;border-radius:50%;background:var(--acc);color:#fff;display:grid;place-items:center;font-weight:700;overflow:hidden;flex:0 0 36px}#cfs-ov .cf-u .cf-av2 img{width:100%;height:100%;object-fit:cover}
#cfs-ov .cf-u div{min-width:0;flex:1}#cfs-ov .cf-u b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#cfs-ov .cf-u small{color:var(--mute);display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cfs-ov .cf-kv{display:grid;grid-template-columns:110px 1fr;gap:4px 10px;font-size:13px}#cfs-ov .cf-kv span:nth-child(odd){color:var(--mute)}#cfs-ov .cf-kv span{overflow-wrap:anywhere}
#cfs-ov pre.cf-pre{white-space:pre-wrap;word-break:break-word;background:var(--bg);border:1px solid var(--line);padding:10px;border-radius:12px;font:12px/1.5 ui-monospace,Menlo,monospace;max-height:50vh;overflow:auto}
#cfs-ov .cf-msg{padding:8px 10px;border-radius:12px;margin:6px 0;background:var(--bg);font-size:13px;white-space:pre-wrap;word-break:break-word}#cfs-ov .cf-msg.u{background:var(--soft)}#cfs-ov .cf-msg small{display:block;color:var(--mute);margin-bottom:2px}
#cfs-ov .cf-code{font:600 15px ui-monospace,Menlo,monospace;letter-spacing:.06em}
#cfs-ov .cf-bar{height:6px;border-radius:9px;background:var(--acc);min-width:2px}
#cfs-ov .cf-chk{display:flex;align-items:center;gap:8px;padding:6px 0}
#cfs-ov .cf-prev{max-width:100%;max-height:60vh;border-radius:12px;display:block;margin:8px auto}
#cfs-ov .cf-hero{background:linear-gradient(135deg,#0f172a 0%,#1b2f7b 55%,#2563eb 100%);color:#fff;border-radius:18px;padding:16px;margin-bottom:12px;box-shadow:0 10px 26px rgba(27,47,123,.22)}
#cfs-ov .cf-hero .cf-top{margin-bottom:10px}
#cfs-ov .cf-hero .cf-big{border-color:rgba(255,255,255,.45);box-shadow:none;background:rgba(255,255,255,.16)}
#cfs-ov .cf-hero .cf-who b{color:#fff}#cfs-ov .cf-hero .cf-who span{color:rgba(255,255,255,.82)}
#cfs-ov .cf-hero-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid rgba(255,255,255,.16)}
#cfs-ov .cf-hero-meta small{color:rgba(255,255,255,.85);font-size:12px}
#cfs-ov .cf-hero-bar{height:6px;border-radius:99px;background:rgba(255,255,255,.18);overflow:hidden;margin-top:10px}
#cfs-ov .cf-hero-bar i{display:block;height:100%;background:linear-gradient(90deg,#38bdf8,#34d399);border-radius:99px}
#cfs-ov .cf-seg{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;background:#e6eaf2;padding:4px;border-radius:14px;margin-bottom:14px}
#cfs-ov .cf-seg button{min-height:40px;border:0;background:transparent;border-radius:10px;font:600 12.5px/1.2 inherit;font-family:inherit;color:var(--mute);cursor:pointer;padding:6px 4px;transition:.15s;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cfs-ov .cf-seg button.on{background:#fff;color:var(--acc);box-shadow:0 2px 6px rgba(15,23,42,.1)}
#cfs-ov .cf-kpi{display:grid;grid-template-columns:repeat(2,1fr);gap:9px;margin-bottom:12px}
#cfs-ov .cf-kpi .cf-stat{padding:12px 14px;border-radius:14px;background:linear-gradient(145deg,#ffffff,#f8fafc);border:1px solid #e2e8f0;box-shadow:0 4px 12px -2px rgba(15,23,42,.05),0 1px 2px rgba(15,23,42,.04);position:relative;overflow:hidden}
#cfs-ov .cf-kpi .cf-stat.hl-blue{background:linear-gradient(145deg,#eff6ff,#ffffff);border-color:#bfdbfe}
#cfs-ov .cf-kpi .cf-stat.hl-teal{background:linear-gradient(145deg,#ecfdf5,#ffffff);border-color:#a7f3d0}
#cfs-ov .cf-kpi .cf-stat.hl-amber{background:linear-gradient(145deg,#fffbeb,#ffffff);border-color:#fde68a}
#cfs-ov .cf-kpi .cf-stat.hl-violet{background:linear-gradient(145deg,#f5f3ff,#ffffff);border-color:#ddd6fe}
#cfs-ov .cf-kpi .cf-stat b{font-size:19px;margin:2px 0;letter-spacing:-.01em}
#cfs-ov .cf-kpi .cf-stat .cf-kic{font-size:12px;color:var(--mute);display:flex;align-items:center;justify-content:space-between;font-weight:600}
#cfs-ov .cf-tools{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:8px}
#cfs-ov .cf-tool{display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:11px 12px;border-radius:12px;border:1px solid var(--line);background:#f8fafc;color:var(--ink);cursor:pointer;text-align:left;font-family:inherit}
#cfs-ov .cf-tool:active{background:var(--soft);border-color:#c7d2fe}
#cfs-ov .cf-tool b{font-size:13.5px;font-weight:700;display:flex;align-items:center;gap:6px}
#cfs-ov .cf-tool small{font-size:11.5px;color:var(--mute);line-height:1.3}
#cfs-ov .cf-danger{border-color:#f5c2c7;background:#fffafa}
#cfs-ov .cf-danger h3{color:var(--bad)}
#cfs-ov .cf-sechead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
#cfs-ov .cf-sechead h2{font-size:16px}
#cfs-ov .cf-chart-r{display:grid;grid-template-columns:76px 1fr 56px;align-items:center;gap:8px;padding:6px 0;font-size:12.5px}
#cfs-ov .cf-chart-t{height:8px;border-radius:99px;background:#e9edf4;overflow:hidden}
#cfs-ov .cf-chart-t i{display:block;height:100%;background:linear-gradient(90deg,#2563eb,#14b8a6);border-radius:99px}
#cfs-ov .cf-chart-r small{text-align:right;color:var(--mute)}
#cfs-ov .cf-diag{padding:10px 12px;border-radius:11px;background:#f8fafc;border:1px solid var(--line);font-size:12.5px;margin-top:8px}
#cfs-ov .cf-diag.ok{background:#ecfdf5;border-color:#a7f3d0;color:#065f46}
#cfs-ov .cf-diag.bad{background:#fef2f2;border-color:#fecaca;color:#991b1b}
#cfs-ov .cf-tkbar{display:flex;height:10px;border-radius:99px;overflow:hidden;background:#e9edf4;margin:8px 0;gap:1px}
#cfs-ov .cf-tkbar i{display:block;height:100%;min-width:2px}
#cfs-ov .cf-tkleg{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 10px;font-size:12px;margin-top:6px}
#cfs-ov .cf-tkleg span{display:flex;align-items:center;gap:6px;min-width:0}
#cfs-ov .cf-tkleg i{width:9px;height:9px;border-radius:3px;flex:0 0 auto}
#cfs-ov .cf-ai-item{padding:7px 0;border-top:1px solid #eef2f7;font-size:12.5px}
#cfs-ov .cf-ai-item:first-child{border-top:0}
#cfs-ov .cf-ai-top{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
#cfs-ov .cf-ai-top b{font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cfs-ov .cf-ai-sub{display:flex;justify-content:space-between;gap:8px;color:var(--mute);font-size:11.5px;margin-top:2px}
#cfs-ov .cf-badge{display:inline-block;padding:1px 7px;border-radius:99px;font-size:11px;font-weight:700;background:#eef2ff;color:#1d4ed8}
#cfs-ov .cf-badge.ok{background:#ecfdf5;color:#047857}#cfs-ov .cf-badge.warn{background:#fffbeb;color:#b45309}#cfs-ov .cf-badge.bad{background:#fef2f2;color:#b91c1c}
#cfs-ov .cf-pills{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px}
#cfs-ov .cf-fpill{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:99px;border:1px solid var(--line);background:#f8fafc;color:var(--ink);font:600 12px/1.2 inherit;cursor:pointer}
#cfs-ov .cf-fpill i{width:8px;height:8px;border-radius:50%;flex:0 0 auto}
#cfs-ov .cf-fpill.on{background:var(--acc);border-color:var(--acc);color:#fff}
#cfs-ov .cf-sbar{display:flex;height:9px;border-radius:99px;overflow:hidden;background:#e9edf4;gap:1px}
#cfs-ov .cf-sbar i{display:block;height:100%;min-width:2px}
#cfs-ov .cf-subtabs{display:flex;gap:5px;overflow-x:auto;padding:2px 0 10px;margin-bottom:8px;scrollbar-width:none}
#cfs-ov .cf-subtabs::-webkit-scrollbar{display:none}
#cfs-ov .cf-subtab{flex:0 0 auto;padding:7px 11px;border-radius:10px;border:1px solid var(--line);background:#f8fafc;color:var(--mute);font:600 12px/1.2 inherit;cursor:pointer;white-space:nowrap}
#cfs-ov .cf-subtab.on{background:var(--acc);border-color:var(--acc);color:#fff;box-shadow:0 2px 6px rgba(37,99,235,.22)}
#cfs-ov .cf-ctl{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;align-items:center}
#cfs-ov .cf-sg{display:inline-flex;background:#e6eaf2;padding:3px;border-radius:9px;gap:2px}
#cfs-ov .cf-sg button{border:0;background:transparent;padding:4px 8px;border-radius:7px;font:600 11.5px/1.2 inherit;color:var(--mute);cursor:pointer}
#cfs-ov .cf-sg button.on{background:#fff;color:var(--acc);box-shadow:0 1px 3px rgba(15,23,42,.1)}
#cfs-ov .cf-svg{width:100%;height:auto;display:block;user-select:none}
#cfs-ov .cf-svg .gl{stroke:#e5e9f2;stroke-width:1}
#cfs-ov .cf-svg .ax{fill:#64748b;font:500 10px system-ui,sans-serif}
#cfs-ov .cf-svg .hit{fill:transparent;cursor:pointer}
#cfs-ov .cf-svg .hl{fill:rgba(37,99,235,.08)}
#cfs-ov .cf-lgd{display:flex;flex-wrap:wrap;gap:6px 10px;margin-top:7px;font-size:11.5px;color:var(--mute)}
#cfs-ov .cf-lgd span{display:inline-flex;align-items:center;gap:4px}
#cfs-ov .cf-lgd i{width:8px;height:8px;border-radius:2px;display:inline-block}
#cfs-ov .cf-lgd i.dash{width:12px;height:0;border-top:2px dashed #111827;background:none}
#cfs-ov .cf-tip{margin-top:8px;padding:9px 11px;border-radius:10px;background:#f8fafc;border:1px solid var(--line);font-size:12px}
#cfs-ov .cf-tip.empty{color:var(--mute);text-align:center}
#cfs-ov .cf-tip-r{display:flex;align-items:center;gap:6px;padding:2px 0;font-size:12px}
#cfs-ov .cf-tip-r i{width:8px;height:8px;border-radius:50%;flex:0 0 auto}
#cfs-ov .cf-tip-r span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cfs-ov .cf-dw{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
#cfs-ov .cf-dn{width:136px;height:136px;flex:0 0 auto;cursor:pointer;filter:drop-shadow(0 4px 10px rgba(37,99,235,.12))}
#cfs-ov .cf-dn .dn1{font:700 15px system-ui,sans-serif;fill:var(--ink)}
#cfs-ov .cf-dn .dn2{font:500 10.5px system-ui,sans-serif;fill:var(--mute)}
#cfs-ov .cf-lgs{flex:1;min-width:170px;display:flex;flex-direction:column;gap:4px}
#cfs-ov .cf-lgb{display:flex;align-items:center;gap:6px;padding:5px 8px;border-radius:8px;border:1px solid transparent;background:#f8fafc;cursor:pointer;font:500 12px/1.2 inherit;text-align:left;color:var(--ink)}
#cfs-ov .cf-lgb.on{background:#eff6ff;border-color:#93c5fd}
#cfs-ov .cf-lgb i{width:9px;height:9px;border-radius:3px;flex:0 0 auto}
#cfs-ov .cf-lgb span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cfs-ov .cf-lgb b{font-size:11.5px;color:var(--mute)}
#cfs-ov .cf-keypick{margin-top:8px;padding:8px 10px;border-radius:11px;background:#f8fafc;border:1px solid #e2e8f0}
#cfs-ov .cf-keypick-h{display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11.5px;margin-bottom:6px;flex-wrap:wrap}
#cfs-ov .cf-keypick-btns{display:flex;flex-wrap:wrap;gap:5px}
#cfs-ov .cf-kbtn{padding:5px 9px;border-radius:8px;border:1px solid var(--line);background:#fff;color:var(--ink);font:600 11.5px/1.2 inherit;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
#cfs-ov .cf-kbtn.on{background:var(--acc);border-color:var(--acc);color:#fff}
#cfs-ov .cf-kbtn.act:not(.on){border-color:#16a34a;background:#f0fdf4;color:#15803d}
#cfs-ov .cf-kbtn.cd{opacity:.72}
#cfs-ov .cf-hm{overflow-x:auto;margin:6px 0}
#cfs-ov .cf-hm table{border-collapse:separate;border-spacing:3px;width:100%}
#cfs-ov .cf-hm th{font:600 10px system-ui,sans-serif;color:var(--mute);text-align:center;padding:0 2px}
#cfs-ov .cf-hm th.rk{text-align:left;padding-right:5px;white-space:nowrap}
#cfs-ov .cf-hm td{height:16px;min-width:12px;border-radius:4px;cursor:pointer}
#cfs-ov .cf-hm td.on{outline:2px solid #0f172a;outline-offset:1px}
#cfs-ov .cf-kcard{border:1px solid var(--line);border-radius:12px;margin-bottom:7px;overflow:hidden;background:#fff}
#cfs-ov .cf-kcard.cur{border-color:#86efac;background:#f0fdf455}
#cfs-ov .cf-khead{width:100%;display:flex;align-items:center;gap:8px;padding:9px 11px;border:0;background:transparent;cursor:pointer;text-align:left;font-family:inherit;color:var(--ink)}
#cfs-ov .cf-khead .dot{width:9px;height:9px;border-radius:50%;flex:0 0 auto}
#cfs-ov .cf-khead .nm{flex:1;min-width:0;font-size:12.5px}
#cfs-ov .cf-khead .nm b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cfs-ov .cf-khead .vv{text-align:right;font-size:12.5px}
#cfs-ov .cf-khead .vv small{display:block;font-size:10.5px;color:var(--mute)}
#cfs-ov .cf-kbody{padding:0 11px 10px;border-top:1px solid #eef2f7;font-size:12px}
#cfs-ov .cf-sp{width:76px;height:24px;flex:0 0 auto}
#cfs-ov .cf-bar-r{display:grid;grid-template-columns:36px 1fr 72px;gap:6px;align-items:center;margin:4px 0;font-size:11.5px}
#cfs-ov .cf-bar-r small{text-align:right;color:var(--mute)}
#cfs-ov .cf-chart-wrap{background:linear-gradient(180deg,#f8fafc,#ffffff);border:1px solid #e2e8f0;border-radius:12px;padding:8px 8px 4px;margin-top:4px}
#cfs-ov .cf-spd-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:8px}
#cfs-ov .cf-spd-box{padding:11px 12px;border-radius:13px;border:1px solid #e2e8f0;background:linear-gradient(145deg,#ffffff,#f8fafc)}
#cfs-ov .cf-spd-box.tps{background:linear-gradient(145deg,#ecfeff,#ffffff);border-color:#a5f3fc}
#cfs-ov .cf-spd-box.ttft{background:linear-gradient(145deg,#faf5ff,#ffffff);border-color:#e9d5ff}
#cfs-ov .cf-spd-top{display:flex;align-items:center;justify-content:space-between;font-size:11.5px;font-weight:700;color:var(--mute);margin-bottom:4px}
#cfs-ov .cf-spd-val{font-size:20px;font-weight:800;letter-spacing:-.02em;color:var(--ink);line-height:1.15}
#cfs-ov .cf-spd-sub{font-size:11px;color:var(--mute);margin-top:4px;line-height:1.35}
#cfs-ov .cf-meter{height:6px;border-radius:99px;background:#e2e8f0;overflow:hidden;margin-top:7px}
#cfs-ov .cf-meter i{display:block;height:100%;border-radius:99px;transition:width .3s ease}
#cfs-ov .cf-pill-spd{display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:99px;font-size:10.5px;font-weight:700;background:#f1f5f9;color:#334155;border:1px solid #e2e8f0;white-space:nowrap}
#cfs-ov .cf-pill-spd.tps{background:#ecfeff;color:#0e7490;border-color:#a5f3fc}
#cfs-ov .cf-pill-spd.ttft{background:#faf5ff;color:#7e22ce;border-color:#e9d5ff}
@media(prefers-reduced-motion:reduce){#cfs-ov .cf-sw span,#cfs-ov .cf-sw span::after,#cfs-ov .cf-meter i{transition:none}}
#cfs-ov.cf-modal{background:rgba(15,23,42,.62);align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(3px)}
#cfs-ov.cf-modal .cf-pop{position:relative;width:100%;max-width:420px;max-height:92vh;overflow-y:auto;background:#fff;border-radius:20px;padding:20px 18px 18px;box-shadow:0 18px 48px rgba(15,23,42,.38)}
#cfs-ov.cf-modal .cf-x{position:absolute;top:12px;right:12px;width:36px;height:36px;border-radius:50%;border:1px solid var(--line);background:#f8fafc;color:var(--mute);font-size:18px;line-height:1;display:grid;place-items:center;cursor:pointer;padding:0}
#cfs-ov.cf-modal .cf-x:hover,#cfs-ov.cf-modal .cf-x:active{background:var(--soft);color:var(--ink)}
#cfs-toast{position:fixed;left:12px;right:12px;bottom:64px;z-index:2147483002;background:#17233B;color:#fff;border-radius:12px;padding:12px;font:14px system-ui,sans-serif;text-align:center;cursor:pointer;box-shadow:0 4px 16px #0006}`;
  document.head.appendChild(css);

  const btn = document.createElement('button'); btn.id = 'cfs-btn'; document.body.appendChild(btn);
  function setStatus(st) {
    btn.className = st === 'ok' ? 'ok' : st === 'err' ? 'err' : '';
    const ini = user ? ((user.name || user.email || '?')[0] || '?').toUpperCase() : '☁';
    const avUrl = user && safeUrl(user.picture);
    const av = avUrl ? `<img src="${esc(avUrl)}" referrerpolicy="no-referrer" alt="">` : esc(ini);
    const txt = !user ? 'Đăng nhập' : st === 'syncing' ? 'Đang đồng bộ…' : st === 'err' ? 'Lỗi đồng bộ' : `Đã đồng bộ ${lastOk ? fmtT(lastOk) : ''}`;
    btn.innerHTML = `<span class="cf-av">${user ? av : '☁'}</span><span>${esc(txt)}</span>`;
    document.querySelectorAll('[data-cfs-open]').forEach(b => { b.textContent = user ? '☁ ' + (user.name || user.email || 'Tài khoản') + ' · ' + txt : '☁ Đăng nhập Google & đồng bộ'; });
    if ($('#cfs-acc')) renderAccount();
  }
  function toast(msg, fn) { let t = $('#cfs-toast'); if (t) t.remove(); t = document.createElement('div'); t.id = 'cfs-toast'; t.textContent = msg; t.onclick = () => { t.remove(); fn && fn(); }; document.body.appendChild(t); setTimeout(() => t.remove(), 14000); }
  function overlay(inner, title, backFn) {
    closeOv(); const o = document.createElement('div'); o.id = 'cfs-ov';
    o.innerHTML = `<div class="cf-sheet"><div class="cf-bar2"><button type="button" id="cf-back" aria-label="Quay lại">‹ Quay lại</button><b>${esc(title || '')}</b></div><div class="cf-page">${inner}</div></div>`;
    $('#cf-back', o).onclick = backFn || closeOv;
    document.body.appendChild(o); try { document.documentElement.style.overflow = 'hidden'; document.body.style.overflow = 'hidden'; } catch { } return o;
  }
  const closeOv = () => { const o = $('#cfs-ov'); if (o) o.remove(); try { document.documentElement.style.overflow = ''; document.body.style.overflow = ''; } catch { } };

  function markLoginPromptDone() {
    lsSetRaw('dc:loginPrompt', 'done');
    try { window.dispatchEvent(new CustomEvent('cfs:login-prompt-done')); } catch { }
  }
  function modalOverlay(inner) {
    closeOv(); const o = document.createElement('div'); o.id = 'cfs-ov'; o.className = 'cf-modal';
    o.innerHTML = `<div class="cf-pop" role="dialog" aria-modal="true" aria-label="Đăng nhập Google"><button type="button" class="cf-x" id="cfs-xtop" aria-label="Đóng">✕</button>${inner}</div>`;
    document.body.appendChild(o); try { document.documentElement.style.overflow = 'hidden'; document.body.style.overflow = 'hidden'; } catch { } return o;
  }

  /* --- đăng nhập --- */
  async function showLogin(opts = {}) {
    const first = !!opts.first;
    const body = `<div class="cf-login"><div class="cf-logo">☁</div><h2>${first ? 'Đăng nhập tài khoản Google' : 'Lưu dữ liệu lên đám mây'}</h2>
      <p class="cf-hint">Đăng nhập Google để dữ liệu không bị mất khi thoát ra vào lại, và dùng được trên mọi thiết bị.</p>
      <ul class="cf-ft"><li>Lưu chữ, cuộc chat, tiến độ học</li><li>Lưu cả file và ảnh trong kho</li><li>Tự đồng bộ, có thùng rác khôi phục 30 ngày</li></ul>
      <div id="cfs-g" class="cf-gwrap"></div><p class="cf-err" id="cfs-err"></p>
      <p class="cf-note">Quản trị viên của dịch vụ có thể xem dữ liệu lưu trên đám mây của bạn (chat, tệp) để hỗ trợ và quản lý; mọi lần xem đều được ghi nhật ký.</p>
      <div class="cf-btns"><button class="cf-b cf-full" id="cfs-x">Để sau (chỉ lưu trên máy này)</button></div></div>`;
    const o = first ? modalOverlay(body) : overlay(body, 'Đăng nhập');
    const dismiss = () => {
      document.removeEventListener('keydown', onEsc);
      closeOv();
      if (first) markLoginPromptDone();
    };
    const onEsc = (e) => { if (e.key === 'Escape') dismiss(); };
    if (first) {
      document.addEventListener('keydown', onEsc);
      const xt = $('#cfs-xtop', o); if (xt) xt.onclick = dismiss;
    }
    $('#cfs-x', o).onclick = dismiss;
    try {
      const cfg = await (await call('/api/config')).json();
      if (!window.google || !google.accounts) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok; s.onerror = () => no(new Error('Không tải được thư viện Google')); document.head.appendChild(s); });
      google.accounts.id.initialize({
        client_id: cfg.clientId,
        callback: async (resp) => {
          const r = await call('/auth/google', { method: 'POST', body: JSON.stringify({ credential: resp.credential }), headers: { 'content-type': 'application/json' } });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) { const e = $('#cfs-err'); if (e) e.textContent = j.error || 'Lỗi đăng nhập'; return; }
          document.removeEventListener('keydown', onEsc);
          await onAuthSuccess(j.token, j.user);
        },
      });
      google.accounts.id.renderButton($('#cfs-g', o), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'vi', width: 280 });
    } catch (e) { const el = $('#cfs-err'); if (el) el.textContent = String(e.message || e); }
  }
  async function onAuthSuccess(token, u) {
    const newOwner = (u && (u.email || u.id)) || '';
    const prevOwner = getOwner();
    const switched = !!(prevOwner && newOwner && prevOwner !== newOwner);
    lsSetRaw('dc:loginPrompt', 'done');
    setTok(token); user = u; closeOv(); setStatus('syncing');
    if (switched) {
      toast('Đang đổi tài khoản… dọn dữ liệu cũ và tải dữ liệu mới.');
      await clearLocalUserData();
      setOwner(newOwner);
      await loadMe();
      await sync(true, { mode: 'pull', reload: true, force: true });
      location.reload();
      return;
    }
    setOwner(newOwner);
    await loadMe();
    await sync(true, { reload: true });
    try { window.dispatchEvent(new CustomEvent('cfs:login-prompt-done')); } catch { }
  }
  async function doLogout(skipConfirm) {
    if (!skipConfirm && !(await dbConfirm('Đăng xuất? Dữ liệu trên đám mây vẫn an toàn.\nDữ liệu đồng bộ trên máy này sẽ được dọn sạch để tránh lẫn khi đổi tài khoản.'))) return;
    setTok(null); setOwner(''); user = null; me = null;
    await clearLocalUserData();
    closeOv(); setStatus(''); emitMe();
    location.reload();
  }

  /* --- trang tài khoản & thống kê --- */
  let trash = null, showTrash = false, accMsg = '', accTab = 'acc';
  async function loadMe() { try { const r = await call('/api/me'); if (r.ok) { me = await r.json(); emitMe(); } } catch { } }
  let usage = null, localStats = null, chatAiStats = null, aiDiag = null, provFilter = 'all';
  let aiSub = 'ov', aiRange = 7, aiMetric = 'r', aiCtype = 'bar', aiTip = null, aiPrvFilter = 'all', aiOpenK = -1, aiFcScope = '', aiSelModel = '';
  const fmtNum = (n) => Number(n || 0).toLocaleString('vi-VN');
  const fmtTok = (n) => {
    const v = Number(n || 0);
    if (v >= 1e6) return (v / 1e6).toFixed(2).replace(/\.00$/, '') + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(Math.round(v));
  };
  const PROV_CLR = {
    'Google Gemini': '#2563eb', 'xKiro': '#0ea5e9', 'Workers AI (CF)': '#f59e0b',
    'Pollinations': '#eab308', 'Netlify': '#14b8a6', 'Groq': '#f97316',
    'Z.ai': '#3b82f6', 'Cohere': '#10b981', 'Xingchi (GPT)': '#06b6d4',
    'OpenRouter': '#64748b', 'Gonka': '#a855f7', 'Itera': '#8b5cf6',
    'ApiNex': '#ec4899', '100milionseek': '#6366f1', 'Khác': '#94a3b8'
  };
  const KM_TO_PROV = { g: 'Google Gemini', xk: 'xKiro', za: 'Z.ai', co: 'Cohere', xc: 'Xingchi (GPT)', gq: 'Groq', it: 'Itera', ap: 'ApiNex', hm: '100milionseek', gk: 'Gonka', or: 'OpenRouter', nl: 'Netlify', pl: 'Pollinations', cf: 'Workers AI (CF)' };
  const ALL_PROVS = [
    { code: 'g', prov: 'Google Gemini', note: 'Miễn phí theo dự án (RPM/TPM/RPD)' },
    { code: 'xk', prov: 'xKiro', note: 'Qwen miễn phí · Claude/Mistral/Cohere' },
    { code: 'za', prov: 'Z.ai', note: 'GLM-4.7/4.5/4.6v Flash miễn phí' },
    { code: 'xc', prov: 'Xingchi (GPT)', note: 'Trạm công ích GPT-4o / GPT-4.1 / GPT-5' },
    { code: 'co', prov: 'Cohere', note: 'Command A / Command R (Trial)' },
    { code: 'gq', prov: 'Groq', note: 'Llama 3.3 / GPT-OSS · tốc độ cực nhanh' },
    { code: 'it', prov: 'Itera', note: 'Auto miễn phí 30M token/tháng' },
    { code: 'ap', prov: 'ApiNex', note: 'Tạo ảnh / model thử nghiệm' },
    { code: 'hm', prov: '100milionseek', note: 'DeepSeek V4.1 Flash miễn phí' },
    { code: 'or', prov: 'OpenRouter', note: 'Model :free (20 RPM)' },
    { code: 'gk', prov: 'Gonka', note: 'Gói miễn phí 6 RPM' },
    { code: 'nl', prov: 'Netlify', note: 'Hạng Pro trở lên' },
    { code: 'pl', prov: 'Pollinations', note: 'Hạng Pro trở lên (khóa trên server)' },
    { code: 'cf', prov: 'Workers AI (CF)', note: '10.000 Neurons/ngày trên Worker' }
  ];
  function provOfModel(m) {
    const s = String(m || '');
    if (/^ap:/i.test(s)) return 'ApiNex';
    if (/^za:/i.test(s)) return 'Z.ai';
    if (/^gq:/i.test(s)) return 'Groq';
    if (/^it:/i.test(s)) return 'Itera';
    if (/^co:/i.test(s)) return 'Cohere';
    if (/^xc:/i.test(s)) return 'Xingchi (GPT)';
    if (/^hm:/i.test(s)) return '100milionseek';
    if (/^pl:/i.test(s)) return 'Pollinations';
    if (/^cf:|^@cf\//i.test(s)) return 'Workers AI (CF)';
    if (/^nl:/i.test(s)) return 'Netlify';
    if (/^or:/i.test(s)) return 'OpenRouter';
    if (/^gk:/i.test(s)) return 'Gonka';
    if (/^xk:|claude/i.test(s)) return 'xKiro';
    if (/gemini|gemma|hydrogen|learnlm/i.test(s)) return 'Google Gemini';
    return 'Khác';
  }
  async function loadUsage() { try { const r = await call('/api/usage'); if (r.ok) usage = await r.json(); } catch { } }
  async function loadLocalStats() {
    try {
      const { map } = await scanLocal();
      const byNs = {};
      for (const e of map.values()) byNs[e.ns] = (byNs[e.ns] || 0) + 1;
      localStats = { total: map.size, byNs, ts: Date.now() };
    } catch { }
  }
  async function loadChatAiStats() {
    try {
      const pairs = await idbAll(STORES[2]); // dc-chat-history / chats
      let userMsgs = 0, aiMsgs = 0, errMsgs = 0, tot = 0, fresh = 0, ca = 0, out = 0, th = 0;
      let msSum = 0, msCnt = 0, ttftSum = 0, ttftCnt = 0, ttftMin = 0, ttftMax = 0;
      let tpsSum = 0, tpsCnt = 0, tpsMax = 0, tpsExactCnt = 0, exan = 0, exaUsd = 0, jina = 0;
      const byModel = {}, byProv = {}, dailyChat = {}, dailyProv = {}, topChats = [];
      const hourly = Array.from({ length: 24 }, () => ({ ok: 0, err: 0 }));
      const addProv = (p, meta) => {
        if (!byProv[p]) byProv[p] = { prov: p, code: (meta && meta.code) || '', note: (meta && meta.note) || '', color: PROV_CLR[p] || '#94a3b8', n: 0, tot: 0, fresh: 0, ca: 0, out: 0, th: 0, msSum: 0, msCnt: 0, ttftSum: 0, ttftCnt: 0, ttftMin: 0, ttftMax: 0, tpsSum: 0, tpsCnt: 0, tpsMax: 0, models: new Set(), kstToday: 0, kstErr: 0, kst7d: 0, keys: null, keyList: null };
        else if (meta) { if (!byProv[p].code && meta.code) byProv[p].code = meta.code; if (!byProv[p].note && meta.note) byProv[p].note = meta.note; }
        return byProv[p];
      };
      ALL_PROVS.forEach(ap => addProv(ap.prov, ap));
      const addDP = (day, pv, r, t, e) => {
        if (!day || !pv) return;
        const dd = dailyProv[day] || (dailyProv[day] = {});
        const c = dd[pv] || (dd[pv] = { r: 0, t: 0, e: 0 });
        c.r += r || 0; c.t += t || 0; c.e += e || 0;
      };
      for (const [, c] of pairs) {
        if (!c || !Array.isArray(c.msgs)) continue;
        let cAi = 0, cTot = 0;
        const cDay = c.ts ? new Date(c.ts).toISOString().slice(0, 10) : '';
        for (const m of c.msgs) {
          if (!m) continue;
          if (m.r === 'user') userMsgs++;
          else if (m.r === 'err') {
            errMsgs++;
            if (m.ts) hourly[new Date(m.ts).getHours()].err++;
          } else if (m.r === 'model') {
            aiMsgs++; cAi++;
            const u = m.u || {};
            const mCa = Math.min(u.ca || 0, u.inp || 0);
            const mFresh = Math.max(0, (u.inp || 0) - mCa);
            const mOut = u.out || 0, mTh = u.th || 0;
            const mTot = u.tot || ((u.inp || 0) + mOut);
            fresh += mFresh; ca += mCa; out += mOut; th += mTh; tot += mTot; cTot += mTot;
            if (m.ms > 0) { msSum += m.ms; msCnt++; }
            const mTtft = m.ttft > 0 ? m.ttft : 0;
            if (mTtft) {
              ttftSum += mTtft; ttftCnt++;
              if (!ttftMin || mTtft < ttftMin) ttftMin = mTtft;
              if (mTtft > ttftMax) ttftMax = mTtft;
            }
            const mExactTps = m.tps > 0 ? m.tps : 0;
            const mTps = mExactTps || ((m.ms > 0 && (mOut + mTh) > 0) ? Math.round(((mOut + mTh) / (m.ms / 1000)) * 10) / 10 : 0);
            if (mTps > 0) {
              tpsSum += mTps; tpsCnt++;
              if (mExactTps) tpsExactCnt++;
              if (mTps > tpsMax) tpsMax = mTps;
            }
            if (m.jt) {
              exan += m.jt.exan || 0; exaUsd += m.jt.exa || 0;
              jina += (m.jt.deep || 0) + (m.jt.search || 0) + (m.jt.read || 0);
            }
            const mk = m.model || 'Không rõ model', pv = provOfModel(mk);
            const bm = byModel[mk] || (byModel[mk] = { model: mk, prov: pv, n: 0, tot: 0, ca: 0, out: 0, msSum: 0, msCnt: 0, ttftSum: 0, ttftCnt: 0, ttftMin: 0, ttftMax: 0, tpsSum: 0, tpsCnt: 0, tpsMax: 0 });
            bm.n++; bm.tot += mTot; bm.ca += mCa; bm.out += mOut;
            if (m.ms > 0) { bm.msSum += m.ms; bm.msCnt++; }
            if (mTtft) { bm.ttftSum += mTtft; bm.ttftCnt++; if (!bm.ttftMin || mTtft < bm.ttftMin) bm.ttftMin = mTtft; if (mTtft > bm.ttftMax) bm.ttftMax = mTtft; }
            if (mTps > 0) { bm.tpsSum += mTps; bm.tpsCnt++; if (mTps > bm.tpsMax) bm.tpsMax = mTps; }
            const bp = addProv(pv);
            bp.n++; bp.tot += mTot; bp.fresh += mFresh; bp.ca += mCa; bp.out += mOut; bp.th += mTh; bp.models.add(mk);
            if (m.ms > 0) { bp.msSum += m.ms; bp.msCnt++; }
            if (mTtft) { bp.ttftSum += mTtft; bp.ttftCnt++; if (!bp.ttftMin || mTtft < bp.ttftMin) bp.ttftMin = mTtft; if (mTtft > bp.ttftMax) bp.ttftMax = mTtft; }
            if (mTps > 0) { bp.tpsSum += mTps; bp.tpsCnt++; if (mTps > bp.tpsMax) bp.tpsMax = mTps; }
            if (m.ts) hourly[new Date(m.ts).getHours()].ok++;
            const dStr = m.ts ? new Date(m.ts).toISOString().slice(0, 10) : cDay;
            if (dStr) {
              const dc = dailyChat[dStr] || (dailyChat[dStr] = { day: dStr, n: 0, tot: 0, byProv: {} });
              dc.n++; dc.tot += mTot; dc.byProv[pv] = (dc.byProv[pv] || 0) + 1;
              addDP(dStr, pv, 1, mTot, 0);
            }
          }
        }
        topChats.push({ id: c.id, title: c.title || 'Cuộc trò chuyện', n: c.msgs.length, aiMsgs: cAi, tot: cTot, ts: c.ts || 0 });
      }
      let kst = null;
      if (typeof window !== 'undefined' && window.KST) {
        try {
          const K = window.KST, dKey = typeof K.ptDay === 'function' ? K.ptDay() : '';
          const dayObj = (K.S && K.S.days && dKey && K.S.days[dKey]) || {};
          let req = 0, inp = 0, kOut = 0, err = 0, keysUsed = 0;
          for (const kIdx of Object.keys(dayObj)) {
            const km = dayObj[kIdx]; if (!km || typeof km !== 'object') continue;
            let has = false;
            for (const md of Object.keys(km)) {
              const v = km[md]; if (!v || typeof v !== 'object') continue;
              if (v.r || v.i || v.o || v.e) has = true;
              req += v.r || 0; inp += v.i || 0; kOut += v.o || 0; err += v.e || 0;
            }
            if (has) keysUsed++;
          }
          if (req || err) { const gp = addProv('Google Gemini'); gp.kstToday += req; gp.kstErr += err; }
          if (K.S && K.S.days) {
            const allD = Object.keys(K.S.days).sort();
            const d7Set = new Set(allD.slice(-7));
            for (const dk of allD.slice(-30)) {
              const dObj = K.S.days[dk] || {};
              let dr = 0, dt = 0, de = 0;
              for (const km of Object.values(dObj)) {
                if (!km || typeof km !== 'object') continue;
                for (const v of Object.values(km)) {
                  if (!v) continue;
                  dr += v.r || 0; dt += (v.i || 0) + (v.o || 0); de += v.e || 0;
                }
              }
              if (d7Set.has(dk)) addProv('Google Gemini').kst7d += dr;
              if ((dr || dt || de) && (!dailyProv[dk] || !dailyProv[dk]['Google Gemini'])) addDP(dk, 'Google Gemini', dr, dt, de);
              else if (dailyProv[dk] && dailyProv[dk]['Google Gemini']) dailyProv[dk]['Google Gemini'].e += de;
            }
          }
          if (K.S && K.S.prov) {
            const tp = (dKey && K.S.prov[dKey]) || {};
            for (const [pName, pv] of Object.entries(tp)) {
              if (!pv || typeof pv !== 'object') continue;
              const norm = KM_TO_PROV[pName] || pName;
              const bp = addProv(norm);
              bp.kstToday += pv.r || 0; bp.kstErr += pv.e || 0;
            }
            const allP = Object.keys(K.S.prov).sort();
            const p7Set = new Set(allP.slice(-7));
            for (const dk of allP.slice(-30)) {
              for (const [pName, pv] of Object.entries(K.S.prov[dk] || {})) {
                if (!pv || typeof pv !== 'object') continue;
                const norm = KM_TO_PROV[pName] || pName;
                if (p7Set.has(dk)) addProv(norm).kst7d += pv.r || 0;
                if (!dailyProv[dk] || !dailyProv[dk][norm]) addDP(dk, norm, pv.r || 0, (pv.i || 0) + (pv.o || 0), pv.e || 0);
                else dailyProv[dk][norm].e += pv.e || 0;
              }
            }
          }
          const now = Date.now();
          let rbqCount = 0;
          if (K.rbq && typeof K.rbq === 'object') {
            for (const v of Object.values(K.rbq)) if (v && (v.until > now || v > now)) rbqCount++;
          }
          const advice = typeof K.advice === 'function' ? (K.advice() || []) : [];
          const logs = Array.isArray(K.log) ? K.log.slice(0, 6) : [];
          kst = { day: dKey, req, inp, out: kOut, err, keysUsed, rbqCount, advice, logs };
        } catch { }
      }
      if (typeof window !== 'undefined' && window.KEYMGR && typeof window.KEYMGR.summary === 'function') {
        try {
          const sum = window.KEYMGR.summary() || {};
          for (const [code, ks] of Object.entries(sum)) {
            if (!Array.isArray(ks) || !ks.length) continue;
            const bp = addProv(KM_TO_PROV[code] || code);
            let act = 0, cd = 0, dead = 0;
            for (const k of ks) { if (k.state === 'DEAD') dead++; else if (k.state === 'COOLDOWN') cd++; else act++; }
            bp.keys = { total: ks.length, active: act, cooldown: cd, dead };
          }
          const pst = window.KEYMGR.provState || {};
          for (const pvObj of Object.values(pst)) {
            if (!pvObj || !pvObj.hourly) continue;
            for (const [hr, hv] of Object.entries(pvObj.hourly)) {
              const h = parseInt(hr, 10);
              if (h >= 0 && h < 24 && hv) { hourly[h].ok += hv.ok || 0; hourly[h].err += hv.err || 0; }
            }
          }
        } catch { }
      }
      let multiKeys = [], geminiInfo = null;
      if (typeof window !== 'undefined' && window.AI_KEYS) {
        try {
          if (typeof window.AI_KEYS.list === 'function') {
            multiKeys = window.AI_KEYS.list() || [];
            for (const mk of multiKeys) {
              const bp = addProv(mk.name, { code: mk.code });
              bp.keyList = mk;
              if (!bp.keys && Array.isArray(mk.keys)) {
                let act = 0, cd = 0, dead = 0;
                for (const k of mk.keys) { if (k.state === 'DEAD') dead++; else if (k.dead || k.state === 'COOLDOWN') cd++; else act++; }
                bp.keys = { total: mk.keys.length, active: act, cooldown: cd, dead };
              }
            }
          }
          if (typeof window.AI_KEYS.geminiInfo === 'function') geminiInfo = window.AI_KEYS.geminiInfo();
        } catch { }
      }
      const models = Object.values(byModel).sort((a, b) => b.tot - a.tot || b.n - a.n);
      const providers = Object.values(byProv).map(p => ({ ...p, modelCount: p.models.size, models: undefined }))
        .sort((a, b) => (b.tot - a.tot) || (b.n - a.n) || (b.kst7d - a.kst7d) || ((b.keys ? b.keys.total : 0) - (a.keys ? a.keys.total : 0)) || a.prov.localeCompare(b.prov));
      const chatDays = Object.values(dailyChat).sort((a, b) => b.day.localeCompare(a.day)).slice(0, 7);
      topChats.sort((a, b) => b.tot - a.tot || b.n - a.n);
      chatAiStats = {
        chats: pairs.length, userMsgs, aiMsgs, errMsgs,
        tot, fresh, ca, out, th, msSum, msCnt,
        ttftSum, ttftCnt, ttftMin, ttftMax, tpsSum, tpsCnt, tpsMax, tpsExactCnt,
        exan, exaUsd, jina, models, providers, chatDays, dailyProv, hourly, multiKeys, geminiInfo,
        topChats: topChats.slice(0, 5), kst, ts: Date.now()
      };
    } catch { }
  }
  async function loadTrash() { try { const r = await call('/api/trash'); if (r.ok) trash = (await r.json()).items; } catch { } }
  const tabTitle = (t) => t === 'stats' ? 'Thống kê & Lưu trữ' : t === 'ai' ? 'Thống kê AI & Khóa' : t === 'sync' ? 'Đồng bộ & Công cụ' : 'Tài khoản';
  async function openAccount(tab) {
    if (tab && ['acc', 'stats', 'ai', 'sync'].includes(tab)) accTab = tab;
    overlay('<div id="cfs-acc"></div>', tabTitle(accTab)); renderAccount();
    loadLocalStats().then(renderAccount);
    loadChatAiStats().then(renderAccount);
    await loadMe(); renderAccount();
    await loadUsage(); renderAccount();
  }
  function roleCard() {
    if (!me || !me.role) return '';
    const feats = me.features || {}, until = me.until ? 'Hết hạn ' + new Date(me.until).toLocaleDateString('vi-VN') : (me.role === 'free' ? 'Gói cơ bản' : 'Vĩnh viễn');
    const need = { 0: 'Thường', 1: 'Plus', 2: 'Pro', 3: 'Ultra' };
    const fl = '<div class="cf-feat">' + Object.keys(feats).map(k => `<div class="${me.feat[k] ? '' : 'off'}"><i class="cf-ic ${me.feat[k] ? 'on' : ''}">${me.feat[k] ? '✓' : '🔒'}</i><span>${esc(feats[k].label)}${feats[k].min > 0 ? `<small>từ ${need[feats[k].min]}</small>` : ''}</span></div>`).join('') + '</div>';
    return `<div class="cf-card"><h3>🏅 Gói dịch vụ &amp; Quyền hạn</h3>
      <div class="cf-row"><span class="cf-role cf-r-${me.role}">${ICON[me.role] || ''} ${esc(me.roleName)}</span><small>${esc(until)}</small></div>
      ${fl}
      ${me.rank < 5 ? `<div class="cf-row cf-redeem"><input id="a-code" placeholder="Nhập mã nâng cấp: XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" class="cf-in"><button class="cf-b cf-p" id="a-redeem">Áp dụng</button></div>` : ''}
    </div>`;
  }
  function statsSection() {
    const used = me ? me.used : 0, quota = me ? me.quota : 1, pct = Math.min(100, used / quota * 100);
    const itB = me ? me.items.size : 0, flB = me ? me.files.size : 0, freeB = Math.max(0, quota - used);
    const lcChats = localStats ? (localStats.byNs['idb:dc-chat-history/chats'] || 0) : '—';
    const nsOrder = ['idb:dc-chat-history/chats', 'idb:dc-kho/kv', 'idb:dc-libsync/kv', 'idb:dc/kv', 'idb:sk_db/skills', 'ls'];
    return `
    <div class="cf-sechead"><h2>📊 Thống kê lưu trữ</h2><button class="cf-b" id="st-refresh" style="min-height:36px;padding:0 12px;font-size:13px">↻ Làm mới</button></div>
    <div class="cf-kpi">
      <div class="cf-stat"><div class="cf-kic"><span>Dung lượng mây</span><span>💾</span></div><b>${fmtMB(used)}</b><small>${pct.toFixed(pct < 10 ? 1 : 0)}% của ${fmtMB(quota)}</small></div>
      <div class="cf-stat"><div class="cf-kic"><span>Chat trên máy</span><span>💬</span></div><b>${lcChats}</b><small>Trên mây: ${me ? me.items.n : '—'} mục</small></div>
      <div class="cf-stat"><div class="cf-kic"><span>Tệp &amp; Ảnh</span><span>🗂️</span></div><b>${me ? me.files.n : '—'}</b><small>${fmtMB(flB)}</small></div>
      <div class="cf-stat"><div class="cf-kic"><span>Thùng rác</span><span>🗑️</span></div><b>${me ? me.trash : '—'}</b><small>Tự xoá sau 30 ngày</small></div>
    </div>
    <div class="cf-card"><h3>☁️ Phân bổ dung lượng đám mây</h3>
      <div class="cf-row"><b>${fmtMB(used)} đã dùng</b><small>Còn trống ${fmtMB(freeB)}</small></div>
      <div class="cf-meter"><i style="width:${itB / quota * 100}%;background:#2563eb"></i><i style="width:${flB / quota * 100}%;background:#14b8a6"></i></div>
      <div class="cf-row cf-leg"><span><i style="background:#2563eb"></i>Chữ, cài đặt &amp; cuộc chat (${me ? me.items.n : 0} mục)</span><small>${fmtMB(itB)}</small></div>
      <div class="cf-row cf-leg"><span><i style="background:#14b8a6"></i>File &amp; ảnh (${me ? me.files.n : 0} tệp)</span><small>${fmtMB(flB)}</small></div>
    </div>
    <div class="cf-card"><div class="cf-sechead" style="margin-bottom:4px"><h3>📱 Dữ liệu đang lưu trên máy</h3><button class="cf-b" id="st-scan" style="min-height:32px;padding:0 10px;font-size:12px">Quét lại</button></div>
      ${!localStats ? '<p class="cf-hint">Đang quét IndexedDB &amp; LocalStorage…</p>' :
        nsOrder.map(ns => `<div class="cf-row cf-leg"><span>${esc(LABEL[ns] || ns)}</span><small><b>${localStats.byNs[ns] || 0}</b> mục</small></div>`).join('') +
        `<p class="cf-hint">Tổng ${localStats.total} mục trên trình duyệt · cập nhật lúc ${fmtT(localStats.ts)}</p>`}
    </div>`;
  }
  function aiStatsSection() {
    const cs = chatAiStats;
    const K = (typeof window !== 'undefined' && window.KST) ? window.KST : null;
    const provs = (cs && cs.providers) || [];
    const multiKeys = (cs && cs.multiKeys) || [];
    const gInfo = cs && cs.geminiInfo;
    if (provFilter !== 'all' && !provs.some(p => p.prov === provFilter)) provFilter = 'all';

    /* ---- SVG & Chart Helpers ---- */
    const niceMax = (v) => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, v)))), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };
    const ptDay = (t) => K && typeof K.ptDay === 'function' ? K.ptDay(t) : new Date(t).toISOString().slice(0, 10);
    const dayList = (n) => { const a = [], t = Date.now(); for (let k = n - 1; k >= 0; k--) a.push(ptDay(t - k * 864e5)); return a; };
    const arc = (cx, cy, r0, r1, a0, a1) => {
      const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)], lg = a1 - a0 > Math.PI ? 1 : 0;
      const A = p(r1, a0), B = p(r1, a1), C = p(r0, a1), D = p(r0, a0);
      return 'M' + A + 'A' + r1 + ',' + r1 + ' 0 ' + lg + ' 1 ' + B + 'L' + C + 'A' + r0 + ',' + r0 + ' 0 ' + lg + ' 0 ' + D + 'Z';
    };
    const svgDonut = (items, selId, centerLabel, fmtFn) => {
      items = items.filter(x => x.v > 0).sort((a, b) => b.v - a.v);
      const tot = items.reduce((a, x) => a + x.v, 0);
      if (!tot) return '<p class="cf-hint">Chưa có dữ liệu trong khoảng này.</p>';
      let a = 0, g = '<circle cx="68" cy="68" r="52" fill="none" stroke="#f1f5f9" stroke-width="24"/>';
      items.forEach(x => {
        const a1 = a + x.v / tot * 2 * Math.PI, dim = selId !== 'all' && String(selId) !== String(x.id);
        g += `<path data-prov="${esc(x.id)}" d="${arc(68, 68, 40, 64, a, Math.min(a1, a + 2 * Math.PI - 0.0001))}" fill="${x.color}" stroke="#fff" stroke-width="1.2" opacity="${dim ? .26 : 1}"/>`;
        a = a1;
      });
      const svg = `<svg viewBox="0 0 136 136" class="cf-dn">${g}<text x="68" y="65" text-anchor="middle" class="dn1">${esc(fmtFn(tot))}</text><text x="68" y="81" text-anchor="middle" class="dn2">${esc(centerLabel)}</text></svg>`;
      const lgs = items.slice(0, 8).map(x => `<button type="button" data-prov="${esc(x.id)}" class="cf-lgb ${String(selId) === String(x.id) ? 'on' : ''}"><i style="background:${x.color}"></i><span>${esc(x.label)}</span><b>${esc(fmtFn(x.v))} · ${Math.round(x.v / tot * 100)}%</b></button>`).join('');
      return `<div class="cf-dw">${svg}<div class="cf-lgs">${lgs}</div></div>`;
    };
    const svgChart = (scope, days, series, getv, type, unitLbl, fmtFn) => {
      if (!series.length) return '<p class="cf-hint">Chưa có dữ liệu trong khoảng này.</p>';
      const W = 600, H = 200, pl = 42, pr = 8, pt = 10, pb = 24, n = days.length, bw = (W - pl - pr) / n;
      const per = days.map(d => series.map(s => getv(s.id, d))), tot = per.map(a => a.reduce((x, y) => x + y, 0));
      const max = niceMax(Math.max(1, ...tot)), X = i => pl + bw * (i + .5), Y = v => pt + (H - pt - pb) * (1 - v / max);
      let defs = '', g = '';
      for (let j = 0; j <= 4; j++) { const v = max * j / 4, y = Y(v); g += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="gl"/><text x="${pl - 5}" y="${y + 3}" text-anchor="end" class="ax">${esc(fmtFn(v))}</text>`; }
      const step = Math.ceil(n / 8);
      days.forEach((d, i) => { if (i % step === 0 || i === n - 1) g += `<text x="${X(i)}" y="${H - 7}" text-anchor="middle" class="ax">${esc(d.slice(5))}</text>`; });
      const hl = aiTip && aiTip.s === scope ? days.indexOf(aiTip.d) : -1;
      if (hl >= 0) g += `<rect x="${X(hl) - bw / 2}" y="${pt}" width="${bw}" height="${H - pt - pb}" class="hl"/>`;
      if (type === 'bar') {
        per.forEach((a, i) => { let acc = 0; a.forEach((v, k) => { if (!v) return; const y0 = Y(acc), y1 = Y(acc + v); acc += v; g += `<rect x="${X(i) - bw * .34}" y="${y1}" width="${bw * .68}" height="${Math.max(1.5, y0 - y1)}" rx="3" fill="${series[k].color}" opacity="${hl >= 0 && hl !== i ? .72 : 1}"/>`; }); });
      } else {
        const yBase = Y(0);
        series.forEach((s, k) => {
          const gid = `cf-gr-${scope}-${k}`;
          defs += `<linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${s.color}" stop-opacity=".26"/><stop offset="100%" stop-color="${s.color}" stop-opacity=".02"/></linearGradient>`;
          const pts = per.map((a, i) => X(i) + ',' + Y(a[k])).join(' ');
          if (n > 1) g += `<polygon points="${X(0)},${yBase} ${pts} ${X(n - 1)},${yBase}" fill="url(#${gid})"/>`;
          g += `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
          per.forEach((a, i) => { if (a[k] > 0) g += `<circle cx="${X(i)}" cy="${Y(a[k])}" r="${hl === i ? 4.5 : 3.3}" fill="${s.color}" stroke="#fff" stroke-width="1.3"/>`; });
        });
        if (series.length > 1) g += `<polyline points="${tot.map((v, i) => X(i) + ',' + Y(v)).join(' ')}" fill="none" stroke="#111827" stroke-width="1.6" stroke-dasharray="4 3"/>`;
      }
      days.forEach((d, i) => { g += `<rect data-aitip="${scope}" data-aid="${esc(d)}" x="${X(i) - bw / 2}" y="${pt}" width="${bw}" height="${H - pt - pb}" class="hit"/>`; });
      const lg = series.slice(0, 10).map(s => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('') + (type !== 'bar' && series.length > 1 ? '<span><i class="dash"></i>Tổng</span>' : '');
      let tip = '<div class="cf-tip empty">Chạm vào một cột / điểm trên biểu đồ để xem chi tiết từng ngày.</div>';
      if (aiTip && aiTip.s === scope && days.indexOf(aiTip.d) >= 0) {
        const rows = series.map(s => [s, getv(s.id, aiTip.d)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
        const dTot = rows.reduce((a, x) => a + x[1], 0);
        tip = `<div class="cf-tip"><b>${esc(aiTip.d)}</b> · ${esc(fmtFn(dTot))} ${esc(unitLbl)}${rows.length ? '' : ' — chưa có dữ liệu'}${rows.map(x => `<div class="cf-tip-r"><i style="background:${x[0].color}"></i><span>${esc(x[0].label)}</span><b>${esc(fmtFn(x[1]))}</b></div>`).join('')}</div>`;
      }
      return `<div class="cf-chart-wrap"><svg class="cf-svg" viewBox="0 0 ${W} ${H}">${defs ? `<defs>${defs}</defs>` : ''}${g}</svg></div><div class="cf-lgd">${lg}</div>${tip}`;
    };
    const svgHourly = (hourly) => {
      if (!hourly || !hourly.some(h => h.ok || h.err)) return '<p class="cf-hint">Chưa có dữ liệu theo khung giờ.</p>';
      const W = 600, H = 130, pl = 28, pr = 6, pt = 8, pb = 20, bw = (W - pl - pr) / 24, nowH = new Date().getHours();
      const mx = niceMax(Math.max(1, ...hourly.map(h => h.ok + h.err)));
      const Y = v => pt + (H - pt - pb) * (1 - v / mx);
      let g = `<defs><linearGradient id="cf-hr-ok" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#93c5fd"/></linearGradient><linearGradient id="cf-hr-now" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#60a5fa"/></linearGradient></defs>`;
      for (let j = 0; j <= 2; j++) { const v = mx * j / 2, y = Y(v); g += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="gl"/><text x="${pl - 4}" y="${y + 3}" text-anchor="end" class="ax">${fmtTok(v)}</text>`; }
      hourly.forEach((hv, h) => {
        const x = pl + bw * h + 2, w = Math.max(2, bw - 4), yOk = Y(hv.ok), yAll = Y(hv.ok + hv.err);
        if (aiTip && aiTip.s === 'hr' && aiTip.h === h) g += `<rect x="${pl + bw * h}" y="${pt}" width="${bw}" height="${H - pt - pb}" class="hl"/>`;
        if (hv.ok) g += `<rect x="${x}" y="${yOk}" width="${w}" height="${Math.max(1.5, Y(0) - yOk)}" rx="3" fill="url(#${h === nowH ? 'cf-hr-now' : 'cf-hr-ok'})"/>`;
        if (hv.err) g += `<rect x="${x}" y="${yAll}" width="${w}" height="${Math.max(1.5, yOk - yAll)}" rx="2" fill="#dc2626"/>`;
        if (h % 3 === 0) g += `<text x="${pl + bw * h + bw / 2}" y="${H - 5}" text-anchor="middle" class="ax">${h}h</text>`;
        g += `<rect data-aitip="hr" data-aih="${h}" x="${pl + bw * h}" y="${pt}" width="${bw}" height="${H - pt - pb}" class="hit"/>`;
      });
      g += `<line x1="${pl + bw * nowH + bw / 2}" x2="${pl + bw * nowH + bw / 2}" y1="${pt}" y2="${H - pb}" stroke="#dc2626" stroke-width="1.4" stroke-dasharray="3 3"/>`;
      let tip = '<div class="cf-tip empty">Chạm vào một cột giờ (0h–23h) để xem chi tiết. Vạch đỏ = giờ hiện tại.</div>';
      if (aiTip && aiTip.s === 'hr' && hourly[aiTip.h]) {
        const hv = hourly[aiTip.h];
        tip = `<div class="cf-tip"><b>${aiTip.h}:00 – ${aiTip.h}:59</b> · Thành công: <b>${hv.ok}</b> lượt · Lỗi: <b style="color:${hv.err ? 'var(--bad)' : 'inherit'}">${hv.err}</b> lượt</div>`;
      }
      return `<div class="cf-chart-wrap"><svg class="cf-svg" viewBox="0 0 ${W} ${H}">${g}</svg></div><div class="cf-lgd"><span><i style="background:#3b82f6"></i>Thành công</span><span><i style="background:#dc2626"></i>Lỗi</span><span><i class="dash" style="border-color:#dc2626"></i>Hiện tại (${nowH}h)</span></div>${tip}`;
    };
    const svgSpark = (vals, color) => {
      const w = 76, h = 24, m = Math.max(1, ...vals);
      return `<svg class="cf-sp" viewBox="0 0 ${w} ${h}"><polyline points="${vals.map((v, i) => (vals.length > 1 ? i / (vals.length - 1) * (w - 4) + 2 : w / 2) + ',' + (h - 3 - (h - 6) * v / m)).join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/></svg>`;
    };
    const renderKeyPicker = (mk) => {
      const act = mk.active ?? 0, pk = mk.pick ?? -1, actK = mk.keys[act];
      const actLabel = `Khóa ${act + 1}${actK ? ' (…' + actK.tail + ')' : ''}`;
      return `<div class="cf-keypick">
        <div class="cf-keypick-h">
          <span>🔑 Đang dùng: <b style="color:var(--ok)">${esc(actLabel)}</b> · <small>${pk < 0 ? 'Tự động luân phiên' : 'Đã cố định Khóa ' + (pk + 1)}</small></span>
          <span class="cf-badge ${mk.keys.some(k => k.dead || k.state === 'COOLDOWN') ? 'warn' : 'ok'}">${mk.keys.filter(k => !k.dead && k.state !== 'COOLDOWN').length}/${mk.keys.length} sẵn sàng</span>
        </div>
        <div class="cf-keypick-btns">
          <button type="button" class="cf-kbtn ${pk < 0 ? 'on' : ''}" data-ak="${esc(mk.code)}:-1">⚡ Tự động</button>
          ${mk.keys.map((k, i) => {
            const isCd = k.dead || k.state === 'COOLDOWN' || k.state === 'DEAD';
            const sub = k.tot ? ` · ${k.tot}${k.e429 ? '/' + k.e429 + '⚠' : ''}` : '';
            return `<button type="button" class="cf-kbtn ${pk === i ? 'on' : act === i ? 'act' : ''} ${isCd ? 'cd' : ''}" data-ak="${esc(mk.code)}:${i}" title="Đuôi …${esc(k.tail)}${isCd ? ' (đang nghỉ/lỗi)' : ''}">Khóa ${i + 1} (…${esc(k.tail)})${act === i ? ' ●' : ''}${sub}</button>`;
          }).join('')}
        </div>
      </div>`;
    };

    /* ---- Server Usage (/api/usage) ---- */
    const NAMES = { cf: 'Workers AI (Cloudflare)', nl: 'Netlify (AI)', px: 'Cổng /px (Groq, Z.ai, Cohere…)', pk: 'Pollinations', br: 'Trình duyệt AI' };
    const GW_CLR = { cf: '#f59e0b', nl: '#14b8a6', px: '#6366f1', pk: '#eab308', br: '#ec4899' };
    const ks = Object.keys(NAMES), uRows = (usage && usage.rows) || [], uToday = (usage && usage.today) || '', uDay = {};
    uRows.forEach(r => { if (NAMES[r.kind]) (uDay[r.day] = uDay[r.day] || {})[r.kind] = r.n; });
    const uDays = Object.keys(uDay).sort().reverse().slice(0, 7), uT = uDay[uToday] || {};
    const todayTotal = ks.reduce((a, k) => a + (uT[k] || 0), 0);
    const weekTotal = uDays.reduce((s, d) => s + ks.reduce((a, k) => a + (uDay[d][k] || 0), 0), 0);
    const gwTotals = {}; ks.forEach(k => { gwTotals[k] = uDays.reduce((s, d) => s + (uDay[d][k] || 0), 0); });
    const b = (usage && usage.br) || {}, pc = (a, z) => z ? Math.min(100, a / z * 100) : 0;
    const barCol = (p) => p >= 95 ? '#dc2626' : p >= 80 ? '#d97706' : '#2563eb';
    const bar = (a, z, col) => `<div class="cf-meter"><i style="width:${pc(a, z)}%;background:${col || barCol(pc(a, z))}"></i></div>`;

    /* ---- Summary KPIs ---- */
    const totalKeys = provs.reduce((s, p) => s + (p.keys ? p.keys.total : 0), 0);
    const activeKeys = provs.reduce((s, p) => s + (p.keys ? p.keys.active : 0), 0);
    const usedProvs = provs.filter(p => p.n > 0 || p.kst7d > 0).length;
    const cachePct = cs && (cs.fresh + cs.ca) > 0 ? Math.round(cs.ca / (cs.fresh + cs.ca) * 100) : 0;
    const avgSec = cs && cs.msCnt ? (cs.msSum / cs.msCnt / 1000).toFixed(1) + 's' : '—';
    const fmtMs = (ms) => !ms || ms <= 0 ? '—' : ms >= 1000 ? (ms / 1000).toFixed(2) + 's' : Math.round(ms) + 'ms';
    const avgTps = cs && cs.tpsCnt ? (cs.tpsSum / cs.tpsCnt) : 0;
    const avgTtft = cs && cs.ttftCnt ? (cs.ttftSum / cs.ttftCnt) : 0;
    const kst = cs && cs.kst;

    const SUBTABS = [
      ['ov', '📊 Tổng quan & Biểu đồ'],
      ['prv', `🏢 Nhà cung cấp (${provs.length})`],
      ['keys', `🔑 Khóa (${totalKeys || (gInfo ? gInfo.total : 0)})`],
      ['fc', '🔮 Dự đoán & Hạn mức']
    ];
    let body = '';

    /* ================= SUBTAB 1: TỔNG QUAN & BIỂU ĐỒ ================= */
    if (aiSub === 'ov') {
      const days = dayList(aiRange);
      const metricName = aiMetric === 't' ? 'Token' : aiMetric === 'e' ? 'Lỗi' : 'Yêu cầu';
      const fmtVal = (v) => aiMetric === 't' ? fmtTok(v) : fmtNum(Math.round(v));
      const dp = (cs && cs.dailyProv) || {};
      const activeProvs = provs.filter(p => {
        if (provFilter !== 'all' && p.prov !== provFilter) return false;
        return days.some(d => dp[d] && dp[d][p.prov] && (aiMetric === 't' ? dp[d][p.prov].t : aiMetric === 'e' ? dp[d][p.prov].e : dp[d][p.prov].r) > 0);
      });
      const chartSeries = activeProvs.map(p => ({ id: p.prov, label: p.prov, color: p.color }));
      const getDv = (pv, d) => { const c = dp[d] && dp[d][pv]; return !c ? 0 : aiMetric === 't' ? c.t : aiMetric === 'e' ? c.e : c.r; };
      const donutItems = provs.map(p => ({ id: p.prov, label: p.prov, v: aiMetric === 't' ? p.tot : aiMetric === 'e' ? p.kstErr : (p.n || p.kst7d), color: p.color }));
      const visModels = cs ? (provFilter === 'all' ? cs.models : cs.models.filter(m => m.prov === provFilter)) : [];
      const maxModTot = visModels.length ? Math.max(1, visModels[0].tot || visModels[0].n) : 1;
      const tkSum = cs ? Math.max(1, cs.fresh + cs.ca + cs.out + cs.th) : 1;
      const ctlHtml = `<div class="cf-ctl">
        <div class="cf-sg">${[[1, 'Hôm nay'], [7, '7 ngày'], [30, '30 ngày']].map(x => `<button type="button" data-airange="${x[0]}" class="${aiRange === x[0] ? 'on' : ''}">${x[1]}</button>`).join('')}</div>
        <div class="cf-sg">${[['r', 'Lượt'], ['t', 'Token'], ['e', 'Lỗi']].map(x => `<button type="button" data-aimetric="${x[0]}" class="${aiMetric === x[0] ? 'on' : ''}">${x[1]}</button>`).join('')}</div>
        <div class="cf-sg">${[['bar', 'Cột'], ['line', 'Đường']].map(x => `<button type="button" data-aictype="${x[0]}" class="${aiCtype === x[0] ? 'on' : ''}">${x[1]}</button>`).join('')}</div>
      </div>`;

      const speedCard = !cs ? '' : (() => {
        const tpsBarPct = avgTps ? Math.min(100, Math.max(4, Math.round(avgTps / 120 * 100))) : 0;
        const ttftBarPct = avgTtft ? Math.min(100, Math.max(8, Math.round(Math.max(0, 1 - avgTtft / 5000) * 100))) : 0;
        return `<div class="cf-card"><h3>⚡ Hiệu năng &amp; Tốc độ nhả Token</h3>
          <div class="cf-spd-grid">
            <div class="cf-spd-box tps">
              <div class="cf-spd-top"><span>Tốc độ nhả token</span><span>⚡</span></div>
              <div class="cf-spd-val">${avgTps ? avgTps.toFixed(1) + ' <small style="font-size:12px;font-weight:600;color:var(--mute)">tok/s</small>' : '—'}</div>
              <div class="cf-meter"><i style="width:${tpsBarPct}%;background:linear-gradient(90deg,#06b6d4,#2563eb)"></i></div>
              <div class="cf-spd-sub">${avgTps ? `Đỉnh <b>${cs.tpsMax.toFixed(1)}</b> tok/s · ${cs.tpsExactCnt ? `${cs.tpsExactCnt} lượt đo chuẩn` : 'Ước lượng lịch sử'}` : 'Hãy chat 1 lượt để bắt đầu đo'}</div>
            </div>
            <div class="cf-spd-box ttft">
              <div class="cf-spd-top"><span>Chờ token đầu (TTFT)</span><span>⏱</span></div>
              <div class="cf-spd-val">${avgTtft ? fmtMs(avgTtft) : '—'}</div>
              <div class="cf-meter"><i style="width:${ttftBarPct}%;background:linear-gradient(90deg,#8b5cf6,#ec4899)"></i></div>
              <div class="cf-spd-sub">${avgTtft ? `Nhanh nhất <b>${fmtMs(cs.ttftMin)}</b> · Chậm <b>${fmtMs(cs.ttftMax)}</b>` : 'Đo từ lúc gửi tới token đầu'}</div>
            </div>
          </div>
        </div>`;
      })();

      body = `
      ${provFilter !== 'all' ? `<div class="cf-row" style="margin-bottom:8px;padding:6px 10px;background:#eff6ff;border-radius:10px"><span>Đang lọc: <b>${esc(provFilter)}</b></span><button type="button" class="cf-b" data-prov="all" style="min-height:28px;padding:0 10px;font-size:12px">Bỏ lọc</button></div>` : ''}
      ${ctlHtml}
      ${speedCard}
      <div class="cf-card"><h3>🍩 Tỷ lệ theo Nhà cung cấp (chạm để lọc)</h3>
        ${!cs ? '<p class="cf-hint">Đang tổng hợp dữ liệu…</p>' : svgDonut(donutItems, provFilter, metricName, fmtVal)}
      </div>
      <div class="cf-card"><h3>📈 Xu hướng ${aiRange} ngày theo Nhà cung cấp</h3>
        ${!cs ? '<p class="cf-hint">Đang vẽ biểu đồ…</p>' : svgChart('ov', days, chartSeries, getDv, aiCtype, metricName.toLowerCase(), fmtVal)}
      </div>
      <div class="cf-card"><h3>🕒 Hoạt động theo Khung giờ (0h–23h)</h3>
        ${!cs ? '<p class="cf-hint">Đang tổng hợp…</p>' : svgHourly(cs.hourly)}
      </div>
      <div class="cf-card"><h3>🪙 Phân bổ Token &amp; Tìm kiếm</h3>
        ${!cs ? '<p class="cf-hint">Đang phân tích lịch sử chat…</p>' : cs.aiMsgs === 0 ? '<p class="cf-hint">Chưa có phản hồi AI nào.</p>' : `
        <div class="cf-row"><b>Tổng ${fmtNum(cs.tot)} tokens</b><small>${fmtNum(cs.userMsgs)} hỏi · ${fmtNum(cs.aiMsgs)} đáp${cs.errMsgs ? ` · <span style="color:var(--bad)">${cs.errMsgs} lỗi</span>` : ''}</small></div>
        <div class="cf-tkbar">
          ${cs.fresh ? `<i style="width:${cs.fresh / tkSum * 100}%;background:#4f7cff" title="Input mới"></i>` : ''}
          ${cs.ca ? `<i style="width:${cs.ca / tkSum * 100}%;background:#14b8a6" title="Cache"></i>` : ''}
          ${cs.out ? `<i style="width:${cs.out / tkSum * 100}%;background:#f59e0b" title="Output"></i>` : ''}
          ${cs.th ? `<i style="width:${cs.th / tkSum * 100}%;background:#a78bfa" title="Suy luận"></i>` : ''}
        </div>
        <div class="cf-tkleg">
          <span><i style="background:#4f7cff"></i>Input mới: <b>${fmtTok(cs.fresh)}</b></span>
          <span><i style="background:#14b8a6"></i>Cache (${cachePct}%): <b>${fmtTok(cs.ca)}</b></span>
          <span><i style="background:#f59e0b"></i>Output: <b>${fmtTok(cs.out)}</b></span>
          <span><i style="background:#a78bfa"></i>Suy luận: <b>${fmtTok(cs.th)}</b></span>
        </div>
        ${(cs.exan || cs.jina) ? `<div class="cf-row" style="margin-top:8px;padding-top:8px;border-top:1px solid #eef2f7"><span>Tìm kiếm web (Exa / Jina)</span><small><b>${cs.exan}</b> Exa (~$${cs.exaUsd.toFixed(4)}) · <b>${cs.jina}</b> Jina</small></div>` : ''}`}
      </div>
      ${visModels.length ? `<div class="cf-card"><h3>🧠 Top Model đã dùng${provFilter !== 'all' ? ' · ' + esc(provFilter) : ''} (${visModels.length})</h3>
        ${visModels.slice(0, 8).map(m => {
          const w = Math.max(4, Math.round((m.tot || m.n) / maxModTot * 100));
          const mSec = m.msCnt ? (m.msSum / m.msCnt / 1000).toFixed(1) + 's' : '—';
          const mTps = m.tpsCnt ? (m.tpsSum / m.tpsCnt).toFixed(1) + ' tok/s' : '';
          const mTtft = m.ttftCnt ? fmtMs(m.ttftSum / m.ttftCnt) : '';
          return `<div class="cf-ai-item">
            <div class="cf-ai-top"><b>${esc(m.model)}</b><span class="cf-badge">${m.n} lượt</span></div>
            <div class="cf-chart-t" style="margin:5px 0 3px;height:6px"><i style="width:${w}%;background:${PROV_CLR[m.prov] || 'var(--acc)'}"></i></div>
            <div class="cf-ai-sub"><span>${esc(m.prov)} · ${fmtTok(m.tot)} tok (Out ${fmtTok(m.out)}${m.ca ? `, Cache ${fmtTok(m.ca)}` : ''})</span><span>TB ${mSec}</span></div>
            ${(mTps || mTtft) ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px">${mTps ? `<span class="cf-pill-spd tps">⚡ ${mTps}</span>` : ''}${mTtft ? `<span class="cf-pill-spd ttft">⏱ TTFT ${mTtft}</span>` : ''}</div>` : ''}
          </div>`;
        }).join('')}
      </div>` : ''}
      ${cs && cs.topChats.length ? `<div class="cf-card"><h3>🔥 Top cuộc chat dùng nhiều Token nhất</h3>
        ${cs.topChats.map(c => `<div class="cf-ai-item">
          <div class="cf-ai-top"><b>${esc(c.title)}</b><small style="color:var(--acc);font-weight:700">${fmtTok(c.tot)} tok</small></div>
          <div class="cf-ai-sub"><span>${c.aiMsgs} lượt AI · ${c.n} tin nhắn</span><span>${c.ts ? fmtD(c.ts) : ''}</span></div>
        </div>`).join('')}
      </div>` : ''}
      <div class="cf-card"><h3>⚡ Cổng API Máy chủ (/api/usage)</h3>
        ${!usage ? '<p class="cf-hint">Đang tải số liệu…</p>' : `
        ${ks.filter(k => uT[k] || gwTotals[k]).map(k => `<div class="cf-row cf-leg"><span><i style="background:${GW_CLR[k]}"></i>${esc(NAMES[k])}</span><small>Hôm nay <b>${uT[k] || 0}</b> · 7 ngày <b>${gwTotals[k] || 0}</b></small></div>`).join('') || '<p class="cf-hint">Chưa có lượt gọi nào qua máy chủ trong 7 ngày qua.</p>'}
        <div class="cf-row" style="margin-top:8px;padding-top:8px;border-top:1px solid #eef2f7"><span>Trình duyệt AI hôm nay</span><small>${b.usedSec || 0} / ${b.capSec || 0}s (Hệ thống: ${b.allSec || 0}/${b.allCapSec || 0}s)</small></div>
        ${bar(b.usedSec || 0, b.capSec || 0)}`}
      </div>`;

    /* ================= SUBTAB 2: ĐẦY ĐỦ NHÀ CUNG CẤP API & CHỌN KEY ================= */
    } else if (aiSub === 'prv') {
      const provTokSum = Math.max(1, provs.reduce((s, p) => s + (p.tot || p.n || p.kst7d), 0));
      const fProvs = provs.filter(p => {
        if (aiPrvFilter === 'multi') return p.keyList && p.keyList.keys && p.keyList.keys.length >= 2;
        if (aiPrvFilter === 'used') return p.n > 0 || p.kst7d > 0 || p.kstToday > 0;
        if (aiPrvFilter === 'err') return p.kstErr > 0 || (p.keys && (p.keys.cooldown || p.keys.dead));
        return true;
      });
      body = `
      <div class="cf-card"><h3>🏢 Đầy đủ Nhà cung cấp API (${provs.length})</h3>
        <div class="cf-pills">
          <button type="button" class="cf-fpill ${aiPrvFilter === 'all' ? 'on' : ''}" data-aiprovf="all">Tất cả (${provs.length})</button>
          <button type="button" class="cf-fpill ${aiPrvFilter === 'multi' ? 'on' : ''}" data-aiprovf="multi">🔑 Nhiều khóa (${multiKeys.length})</button>
          <button type="button" class="cf-fpill ${aiPrvFilter === 'used' ? 'on' : ''}" data-aiprovf="used">Đã dùng (${usedProvs})</button>
          <button type="button" class="cf-fpill ${aiPrvFilter === 'err' ? 'on' : ''}" data-aiprovf="err">⚠ Có lỗi/chờ</button>
        </div>
        <div class="cf-sbar" style="height:10px;margin-bottom:10px">
          ${provs.filter(p => (p.tot || p.n || p.kst7d) > 0).map(p => `<i style="width:${(p.tot || p.n || p.kst7d) / provTokSum * 100}%;background:${p.color}" title="${esc(p.prov)}: ${fmtTok(p.tot)} tok · ${p.n} lượt"></i>`).join('')}
        </div>
        ${!fProvs.length ? '<p class="cf-hint">Không có nhà cung cấp nào khớp bộ lọc.</p>' : fProvs.map(p => {
          const pPct = Math.round((p.tot || p.n || p.kst7d) / provTokSum * 100);
          const pSec = p.msCnt ? (p.msSum / p.msCnt / 1000).toFixed(1) + 's' : '—';
          const pTps = p.tpsCnt ? (p.tpsSum / p.tpsCnt).toFixed(1) + ' tok/s' : '';
          const pTtft = p.ttftCnt ? fmtMs(p.ttftSum / p.ttftCnt) : '';
          const pCache = (p.fresh + p.ca) > 0 ? Math.round(p.ca / (p.fresh + p.ca) * 100) : 0;
          const kBadge = p.keys ? `<span class="cf-badge ${p.keys.cooldown || p.keys.dead ? 'warn' : 'ok'}">${p.keys.active}/${p.keys.total} khóa</span>` : '';
          const usedBadge = (p.n || p.kst7d) ? `<span class="cf-badge">${p.n || p.kst7d} lượt${pPct ? ' (' + pPct + '%)' : ''}</span>` : '<span class="cf-badge" style="background:#f1f5f9;color:#64748b">Chưa dùng</span>';
          return `<div class="cf-ai-item">
            <div class="cf-ai-top"><b><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${p.color};margin-right:6px"></span>${esc(p.prov)}</b><span>${kBadge} ${usedBadge}</span></div>
            ${p.note ? `<div class="cf-ai-sub"><span>${esc(p.note)}</span></div>` : ''}
            <div class="cf-ai-sub"><span>Token: <b>${fmtTok(p.tot)}</b> (Out ${fmtTok(p.out)}${pCache ? ` · Cache ${pCache}%` : ''})</span><span>TB ${pSec} · ${p.modelCount} model</span></div>
            ${(pTps || pTtft) ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px">${pTps ? `<span class="cf-pill-spd tps">⚡ ${pTps}</span>` : ''}${pTtft ? `<span class="cf-pill-spd ttft">⏱ TTFT ${pTtft}</span>` : ''}</div>` : ''}
            ${(p.kstToday || p.kst7d || p.kstErr) ? `<div class="cf-ai-sub"><span>Hôm nay <b>${p.kstToday}</b> req · 7 ngày <b>${p.kst7d}</b> req</span><span style="color:${p.kstErr ? 'var(--bad)' : 'var(--mute)'}">${p.kstErr ? p.kstErr + ' lỗi' : 'Ổn định'}</span></div>` : ''}
            ${p.keyList && p.keyList.keys && p.keyList.keys.length >= 2 ? renderKeyPicker(p.keyList) : ''}
          </div>`;
        }).join('')}
      </div>`;

    /* ================= SUBTAB 3: KHÓA API & BẢN ĐỒ NHIỆT ================= */
    } else if (aiSub === 'keys') {
      const days = dayList(aiRange);
      const gkTotal = gInfo ? gInfo.total : 0;
      const S = K ? K.S : { days: {} };
      const kname = (i) => (gInfo && gInfo.keys[i]) ? gInfo.keys[i].name : ('Khóa ' + (i + 1));
      /* Heatmap: Khóa Gemini × Ngày */
      let heatHtml = '<p class="cf-hint">Chưa có dữ liệu khóa Gemini.</p>';
      if (gkTotal > 0) {
        const rows = Array.from({ length: gkTotal }, (_, i) => ({
          i, v: days.map(d => {
            let n = 0; const kd = (S.days[d] || {})[i];
            if (kd) Object.values(kd).forEach(c => { n += aiMetric === 'e' ? (c.e || 0) : aiMetric === 't' ? ((c.i || 0) + (c.o || 0)) : (c.r || 0); });
            return n;
          })
        }));
        const mx = Math.max(1, ...rows.map(r => Math.max(...r.v)));
        let hm = `<div class="cf-hm"><table><tr><th></th>${days.map((d, k) => `<th>${days.length <= 14 || k % 5 === 0 || k === days.length - 1 ? esc(d.slice(8)) : ''}</th>`).join('')}</tr>`;
        rows.forEach(r => {
          hm += `<tr><th class="rk">K${r.i + 1}</th>${r.v.map((v, k) => {
            const on = aiTip && aiTip.s === 'cell' && aiTip.i === r.i && aiTip.d === days[k];
            return `<td data-aitip="cell" data-aii="${r.i}" data-aid="${esc(days[k])}" class="${on ? 'on' : ''}" style="background:${v ? 'rgba(37,99,235,' + (0.16 + 0.84 * v / mx).toFixed(2) + ')' : '#eef1f6'}"></td>`;
          }).join('')}</tr>`;
        });
        hm += '</table></div>';
        let tip = '<div class="cf-tip empty">Chạm vào một ô để xem khóa đó dùng model nào trong ngày.</div>';
        if (aiTip && aiTip.s === 'cell' && days.indexOf(aiTip.d) >= 0) {
          const kd = (S.days[aiTip.d] || {})[aiTip.i] || {}, ms = Object.keys(kd);
          tip = `<div class="cf-tip"><b>${esc(kname(aiTip.i))}</b> · ${esc(aiTip.d)}${ms.length ? ms.map(m => `<div class="cf-tip-r"><span>${esc(m)}</span><b>${kd[m].r} lượt · ${fmtTok(kd[m].i + kd[m].o)} tok${kd[m].e ? ' · ' + kd[m].e + '×429' : ''}</b></div>`).join('') : ' — không dùng'}</div>`;
        }
        heatHtml = hm + tip;
      }
      /* Chi tiết từng khóa Gemini */
      let gCards = '';
      if (gInfo && gInfo.keys && K) {
        const mSel = aiSelModel || K.last || 'gemini-2.5-flash';
        const dToday = S.days[ptDay(Date.now())] || {};
        gCards = gInfo.keys.map(gk => {
          const i = gk.idx, isCur = i === gInfo.active, open = aiOpenK === i;
          const vals = days.map(d => { let n = 0; const kd = (S.days[d] || {})[i]; if (kd) Object.values(kd).forEach(c => { n += c.r || 0; }); return n; });
          const totR = vals.reduce((a, b) => a + b, 0);
          let h = null; try { h = K.head(i, mSel, 0); } catch { }
          const stTxt = gk.reserved ? '🔒 Việc nhẹ' : gk.dead ? '⏳ Tạm nghỉ' : (!h || h.ok) ? '✅ Sẵn sàng' : h.why === 'day' ? '⛔ Hết ngày' : '⏱ Chờ ' + Math.ceil(h.wait / 1000) + 's';
          const td = dToday[i] || {};
          let tdR = 0, tdTok = 0, tdE = 0; Object.values(td).forEach(c => { tdR += c.r || 0; tdTok += (c.i || 0) + (c.o || 0); tdE += c.e || 0; });
          const barM = (lbl, u, lim) => `<div class="cf-bar-r"><span>${lbl}</span><div class="cf-meter"><i style="width:${Math.min(100, lim ? u / lim * 100 : 0)}%;background:${u >= lim ? '#dc2626' : u >= lim * .7 ? '#f59e0b' : '#16a34a'}"></i></div><small>${fmtTok(u)} / ${fmtTok(lim)}</small></div>`;
          return `<div class="cf-kcard ${isCur ? 'cur' : ''}">
            <button type="button" class="cf-khead" data-aiopenk="${i}">
              <span class="dot" style="background:${gk.dead ? '#dc2626' : isCur ? '#16a34a' : '#2563eb'}"></span>
              <span class="nm"><b>${isCur ? '▶ ' : ''}${esc(gk.name)} (…${esc(gk.tail)})</b><small style="color:var(--mute)">${stTxt} · Hôm nay ${tdR} lượt</small></span>
              ${svgSpark(vals, isCur ? '#16a34a' : '#2563eb')}
              <span class="vv"><b>${totR}</b><small>${aiRange} ngày</small></span>
            </button>
            ${open ? `<div class="cf-kbody">
              ${h ? barM('RPM', h.u.rpm, h.lim.rpm) + barM('TPM', h.u.tpm, h.lim.tpm) + barM('RPD', h.u.rpd, h.lim.rpd) : ''}
              <div class="cf-ai-sub"><span>Hôm nay: <b>${tdR}</b> lượt · <b>${fmtTok(tdTok)}</b> token${tdE ? ' · <b style="color:var(--bad)">' + tdE + ' lỗi 429</b>' : ''}</span><span>Nhóm dự án: #${esc(K.grp(i))}</span></div>
            </div>` : ''}
          </div>`;
        }).join('');
      }
      body = `
      <div class="cf-card"><h3>🔑 Chọn nhanh Key (Nhà cung cấp từ 2 key)</h3>
        ${!multiKeys.length ? '<p class="cf-hint">Không có nhà cung cấp nào có từ 2 khóa trở lên.</p>' : multiKeys.map(mk => `
          <div style="margin-bottom:10px">
            <div class="cf-ai-top" style="margin-bottom:4px"><b><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${mk.color};margin-right:6px"></span>${esc(mk.name)} (${mk.keys.length} khóa)</b></div>
            ${renderKeyPicker(mk)}
          </div>
        `).join('')}
      </div>
      <div class="cf-card">
        <div class="cf-sechead" style="margin-bottom:6px"><h3>🟩 Bản đồ nhiệt Gemini (${aiRange} ngày)</h3>
          <div class="cf-sg">${[[7, '7d'], [14, '14d'], [30, '30d']].map(x => `<button type="button" data-airange="${x[0]}" class="${aiRange === x[0] ? 'on' : ''}">${x[1]}</button>`).join('')}</div>
        </div>
        ${heatHtml}
      </div>
      ${gCards ? `<div class="cf-card"><h3>📋 Chi tiết ${gkTotal} khóa Gemini (chạm để mở)</h3>${gCards}</div>` : ''}`;

    /* ================= SUBTAB 4: DỰ ĐOÁN & HẠN MỨC ================= */
    } else {
      const scopes = (K && typeof K.scopes === 'function') ? K.scopes() : [];
      if (!aiFcScope || scopes.indexOf(aiFcScope) < 0) aiFcScope = scopes[0] || '';
      const f = (K && aiFcScope) ? (aiFcScope.indexOf('p:') === 0 ? K.fcProv(aiFcScope.slice(2)) : K.fcModel(aiFcScope)) : null;
      const li = (K && aiFcScope && typeof K.limInfo === 'function') ? K.limInfo(aiFcScope) : null;
      const hm = (t) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const RISK_LBL = { ok: ['✅ Đủ dùng đến lúc tính lại', 'ok'], tight: ['⚠ Sát giới hạn', 'warn'], short: ['⛔ Dự kiến thiếu lượt', 'bad'], out: ['⛔ Đã hết lượt', 'bad'], probe: ['🔎 Đang dò giới hạn thật', 'warn'], na: ['Chưa đủ dữ liệu', ''] };
      let fcSvg = '<p class="cf-hint">Chưa đủ dữ liệu để vẽ dự báo (cần dùng AI vài ngày).</p>';
      if (f && f.slots && f.slots.length && f.known) {
        const sl = f.slots, W = 600, H = 165, pl = 38, pr = 8, pt = 10, pb = 24, n = sl.length, bw = (W - pl - pr) / n;
        const top = niceMax(Math.max(1, f.cap || 0, f.demand, ...sl.map(x => x.r)));
        const X = i => pl + bw * (i + .5), Y = v => pt + (H - pt - pb) * (1 - Math.min(v, top) / top);
        let g = '';
        for (let j = 0; j <= 3; j++) { const v = top * j / 3, y = Y(v); g += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="gl"/><text x="${pl - 5}" y="${y + 3}" text-anchor="end" class="ax">${fmtTok(v)}</text>`; }
        sl.forEach((s, i) => {
          g += `<rect x="${X(i) - bw * .34}" y="${Y(s.r)}" width="${bw * .68}" height="${Math.max(1, Y(0) - Y(s.r))}" rx="2" fill="#93c5fd"/>`;
          if (i % Math.ceil(n / 8) === 0) g += `<text x="${X(i)}" y="${H - 7}" text-anchor="middle" class="ax">${new Date(s.t).getHours()}h</text>`;
        });
        g += `<polyline points="${sl.map((s, i) => X(i) + ',' + Y(s.c)).join(' ')}" fill="none" stroke="#1e3a8a" stroke-width="2.2"/>`;
        if (f.cap != null) g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(f.cap)}" y2="${Y(f.cap)}" stroke="#dc2626" stroke-width="1.6" stroke-dasharray="5 4"/>`;
        fcSvg = `<svg class="cf-svg" viewBox="0 0 ${W} ${H}">${g}</svg><div class="cf-lgd"><span><i style="background:#93c5fd"></i>Dự kiến mỗi giờ</span><span><i style="background:#1e3a8a"></i>Cộng dồn</span><span><i class="dash" style="border-color:#dc2626"></i>Lượt còn lại</span></div>`;
      }
      const rk = f ? (RISK_LBL[f.risk] || RISK_LBL.na) : RISK_LBL.na;
      body = `
      <div class="cf-card"><h3>🔮 Dự báo hết lượt &amp; Hạn mức</h3>
        ${!scopes.length ? '<p class="cf-hint">Chưa có dữ liệu tự học. Hãy dùng AI vài lần để hệ thống ghi nhận giới hạn.</p>' : `
        <div class="cf-pills">${scopes.slice(0, 10).map(sc => `<button type="button" class="cf-fpill ${sc === aiFcScope ? 'on' : ''}" data-aifcs="${esc(sc)}">${esc(sc.replace(/^p:/, ''))}</button>`).join('')}</div>
        <div class="cf-row"><span class="cf-badge ${rk[1]}">${rk[0]}</span><small>Tính lại lúc <b>${f ? hm(f.reset) : '—'}</b></small></div>
        ${f ? `<div class="cf-ai-sub" style="margin-bottom:8px"><span>Còn lại: <b>${f.cap == null ? '—' : Math.round(f.cap)}</b> · Đã dùng: <b>${Math.round(f.used)}</b> · Cần thêm: <b>~${Math.round(f.demand)}</b></span>${f.deplete ? `<span>Hết lúc <b>${hm(f.deplete)}</b></span>` : ''}</div>` : ''}
        ${fcSvg}
        ${li ? `<div style="margin-top:10px;border-top:1px solid #eef2f7;padding-top:8px">
          <div class="cf-ai-sub"><span>RPM: <b>${li.rpm.v != null ? fmtNum(li.rpm.v) : '—'}</b></span><span>TPM: <b>${li.tpm.v != null ? fmtTok(li.tpm.v) : '—'}</b></span><span>RPD: <b>${li.rpd.v != null ? fmtNum(li.rpd.v) : '—'}</b></span></div>
        </div>` : ''}`}
      </div>
      ${kst && ((kst.advice && kst.advice.length) || (kst.logs && kst.logs.length)) ? `<div class="cf-card"><h3>💡 Gợi ý &amp; Nhật ký chọn khóa</h3>
        ${(kst.advice || []).map(a => `<div class="cf-diag ${a.lv === 'bad' ? 'bad' : 'ok'}" style="margin-bottom:6px">${esc(typeof a === 'string' ? a : (a.t || a.msg || a.text || ''))}</div>`).join('')}
        ${(kst.logs || []).slice(0, 5).map(l => `<div class="cf-ai-sub"><span>${esc((l && (l.m || l.model || l.msg)) || 'API call')}</span><span>${esc((l && (l.st || l.status || (l.ok === false ? 'Lỗi' : 'OK'))) + (l && l.ms ? ' ' + l.ms + 'ms' : ''))}</span></div>`).join('')}
      </div>` : ''}
      <div class="cf-card"><h3>📡 Chẩn đoán, Đồng bộ &amp; Xuất báo cáo</h3>
        ${aiDiag ? `<div class="cf-diag ${aiDiag.ok ? 'ok' : 'bad'}">${esc(aiDiag.msg)}</div>` : ''}
        <div class="cf-btns">
          <button type="button" class="cf-b cf-half" id="ai-ping">⚡ Ping API ngay</button>
          <button type="button" class="cf-b cf-half" id="ai-export">📥 Xuất JSON AI</button>
          <button type="button" class="cf-b cf-half" id="ai-csv">📊 Xuất CSV 30 ngày</button>
          <button type="button" class="cf-b cf-half" id="st-kst">⚙ Chỉnh hạn mức tay</button>
        </div>
      </div>`;
    }

    return `
    <div class="cf-sechead"><h2>🤖 Thống kê AI &amp; Khóa API</h2><button class="cf-b" id="st-refresh" style="min-height:36px;padding:0 12px;font-size:13px">↻ Làm mới</button></div>
    <div class="cf-kpi">
      <div class="cf-stat hl-blue"><div class="cf-kic"><span>Phản hồi &amp; API</span><span>⚡</span></div><b>${cs ? fmtNum(cs.aiMsgs) : '—'}</b><small>Server hôm nay: ${usage ? fmtNum(todayTotal) : '—'} · 7d: ${usage ? fmtNum(weekTotal) : '—'}</small></div>
      <div class="cf-stat hl-teal"><div class="cf-kic"><span>Tổng Token</span><span>🪙</span></div><b>${cs ? fmtTok(cs.tot) : '—'}</b><small>${cs ? (cachePct ? `Cache tiết kiệm ${cachePct}%` : `${fmtNum(cs.userMsgs)} câu hỏi`) : 'Đang quét…'}</small></div>
      <div class="cf-stat hl-amber"><div class="cf-kic"><span>Nhà cung cấp &amp; Khóa</span><span>🔑</span></div><b>${usedProvs}/${provs.length || 14}</b><small>${activeKeys}/${totalKeys || (gInfo ? gInfo.total : 0)} khóa sẵn sàng</small></div>
      <div class="cf-stat hl-violet"><div class="cf-kic"><span>Tốc độ &amp; TTFT</span><span>🚀</span></div><b>${aiDiag ? (aiDiag.ok ? aiDiag.ms + 'ms' : 'Lỗi') : (avgTps ? avgTps.toFixed(1) + ' tok/s' : avgSec)}</b><small>${aiDiag ? esc(aiDiag.sub || '') : (avgTtft ? `TTFT ${fmtMs(avgTtft)} · Tổng ${avgSec}` : (cs && cs.msCnt ? 'TB ' + Math.round(cs.msSum / cs.msCnt) + 'ms/lượt' : 'Chưa đo tốc độ'))}</small></div>
    </div>
    <div class="cf-subtabs">${SUBTABS.map(t => `<button type="button" class="cf-subtab ${aiSub === t[0] ? 'on' : ''}" data-aisub="${t[0]}">${t[1]}</button>`).join('')}</div>
    ${body}`;
  }
  function syncSection(stat) {
    return `
    <div class="cf-card"><h3>☁️ Trạng thái &amp; Tự động đồng bộ</h3>
      <div class="cf-row"><span>Trạng thái</span>${stat}</div>
      ${lastMsg ? `<div class="cf-row"><small>Lần gần nhất</small><small>${esc(lastMsg)}</small></div>` : ''}
      <div class="cf-row"><span>Tự động đồng bộ<br><small>Mỗi 30 giây khi đang mở trang</small></span><label class="cf-sw"><input type="checkbox" id="a-auto" ${autoOn() ? 'checked' : ''}><span></span></label></div>
      <div class="cf-row"><span>Dọn tệp nặng sau khi đồng bộ<br><small>Chỉ dọn kho file ≤ 50 MB để nhẹ máy (luôn giữ lịch sử chat &amp; cài đặt)</small></span><label class="cf-sw"><input type="checkbox" id="a-autoclean" ${autoCleanOn() ? 'checked' : ''}><span></span></label></div>
      ${lastErr ? `<p class="cf-err">${esc(lastErr)}</p>` : ''}
      <div class="cf-btns"><button class="cf-b cf-p cf-full" id="a-sync" ${busy ? 'disabled' : ''}>🔄 Đồng bộ${autoCleanOn() ? ' &amp; dọn' : ''} ngay</button><button class="cf-b cf-half" id="a-pull" ${busy ? 'disabled' : ''}>⬇ Tải lại từ đám mây</button><button class="cf-b cf-half" id="a-push" ${busy ? 'disabled' : ''}>⬆ Gửi tất cả lên</button></div>
    </div>
    <div class="cf-card"><h3>🛠️ Công cụ sửa chữa đồng bộ</h3>
      <p class="cf-hint" style="margin-top:2px">Dùng khi thấy thiếu lịch sử chat hoặc kẹt trạng thái đang đồng bộ giữa các tab.</p>
      <div class="cf-btns"><button class="cf-b cf-half" id="a-reset-cursor" ${busy ? 'disabled' : ''}>🩹 Đặt lại con trỏ &amp; tải lại</button><button class="cf-b cf-half" id="a-unlock">🔓 Mở khóa đa tab</button></div>
    </div>
    <div class="cf-card"><h3>🗑️ Thùng rác (30 ngày)</h3>
      <div class="cf-row"><span>Mục đã xoá${me ? ` · ${me.trash}` : ''}<br><small>Tự động xoá hẳn sau 30 ngày</small></span><button class="cf-b" id="a-trash">${showTrash ? 'Ẩn' : 'Xem'}</button></div>
      ${showTrash ? (trash === null ? '<p class="cf-hint">Đang tải…</p>' : trash.length ? trash.map((t, i) => `<div class="cf-tr"><div><b>${esc(LABEL[t.ns] || t.ns)} · ${esc(String(t.k).replace(/^"|"$/g, '').slice(0, 40))}</b><small>${fmtD(t.updated)} · ${fmtMB(t.size)}</small></div><button class="cf-b" data-rs="${i}">Khôi phục</button></div>`).join('') : '<p class="cf-hint">Thùng rác trống.</p>') : ''}
    </div>
    <div class="cf-card"><h3>📦 Sao lưu thủ công (JSON)</h3>
      <p class="cf-hint" style="margin-top:2px">Xuất toàn bộ dữ liệu đang có trên máy ra file JSON để lưu trữ, hoặc khôi phục lại từ file.</p>
      <div class="cf-btns"><button class="cf-b cf-half" id="a-exp">⬇ Tải bản sao lưu</button><button class="cf-b cf-half" id="a-imp">⬆ Nhập từ sao lưu</button><input type="file" id="a-file" accept=".json,application/json" hidden></div>
    </div>`;
  }
  function renderAccount() {
    const box = $('#cfs-acc'); if (!box || !user) return;
    if (me && me.banned) { box.innerHTML = `<div class="cf-card"><h3>🔒 Tài khoản bị khóa</h3><p>${esc(me.reason || 'Liên hệ quản trị viên để biết thêm.')}</p><div class="cf-btns"><button class="cf-b" id="a-out2">Đăng xuất</button><button class="cf-b" id="a-close2">Đóng</button></div></div>`; $('#a-close2', box).onclick = closeOv; $('#a-out2', box).onclick = () => doLogout(true); return; }
    const stat = busy ? '<span class="cf-pill cf-busy">Đang đồng bộ…</span>' : lastErr ? '<span class="cf-pill cf-err">Lỗi</span>' : lastOk ? `<span class="cf-pill">Đã đồng bộ ${fmtT(lastOk)}</span>` : '<span class="cf-pill cf-busy">Chưa đồng bộ</span>';
    const picUrl = safeUrl(user.picture);
    const pic = picUrl ? `<img src="${esc(picUrl)}" referrerpolicy="no-referrer" alt="">` : esc(((user.name || user.email || '?')[0] || '?').toUpperCase());
    const used = me ? me.used : 0, quota = me ? me.quota : 1, pct = Math.min(100, used / quota * 100);
    const barTitle = $('.cf-bar2 b', $('#cfs-ov'));
    if (barTitle) barTitle.textContent = tabTitle(accTab);
    box.innerHTML = `
    <div class="cf-hero">
      <div class="cf-top"><div class="cf-big">${pic}</div><div class="cf-who"><b>${esc(user.name || 'Tài khoản')}</b><span>${esc(user.email)}</span></div></div>
      <div class="cf-hero-meta">${me ? `<span class="cf-role cf-r-${me.role}">${ICON[me.role] || ''} ${esc(me.roleName)}</span>` : '<span></span>'}<small>${me ? `${fmtMB(used)} / ${fmtMB(quota)} (${pct.toFixed(pct < 10 ? 1 : 0)}%)` : 'Đang tải…'}</small></div>
      <div class="cf-hero-bar"><i style="width:${me ? pct : 0}%"></i></div>
    </div>
    <div class="cf-seg">
      <button type="button" data-atab="acc" class="${accTab === 'acc' ? 'on' : ''}">👤 Tài khoản</button>
      <button type="button" data-atab="stats" class="${accTab === 'stats' ? 'on' : ''}">📊 Thống kê</button>
      <button type="button" data-atab="ai" class="${accTab === 'ai' ? 'on' : ''}">🤖 AI &amp; Khóa</button>
      <button type="button" data-atab="sync" class="${accTab === 'sync' ? 'on' : ''}">☁️ Đồng bộ</button>
    </div>
    ${accMsg ? `<p class="cf-note" style="margin:0 0 12px;color:var(--ink)">${esc(accMsg)}</p>` : ''}
    ${accTab === 'acc' ? `
      ${roleCard()}
      <div class="cf-card"><h3>🧰 Công cụ nhanh</h3>
        <div class="cf-tools">
          <button type="button" class="cf-tool" id="a-files"><b>📁 Tệp của tôi</b><small>Xem, tải hoặc nén .zip tệp trong kho</small></button>
          <button type="button" class="cf-tool" id="a-kst-q"><b>🔑 Khóa AI &amp; Hạn mức</b><small>Kiểm tra RPM, TPM, RPD các model</small></button>
          <button type="button" class="cf-tool" id="a-sync-q"><b>🔄 Đồng bộ ngay</b><small>${lastOk ? 'Lần cuối ' + fmtT(lastOk) : 'Đẩy &amp; tải dữ liệu'}</small></button>
          ${me && me.rank >= 4 ? `<button type="button" class="cf-tool" id="a-adm"><b>🛡️ Quản trị viên</b><small>Quản lý người dùng &amp; hệ thống</small></button>` : `<button type="button" class="cf-tool" id="a-exp-q"><b>📦 Sao lưu JSON</b><small>Xuất toàn bộ dữ liệu ra máy</small></button>`}
        </div>
      </div>
      <div class="cf-card"><h3>🔐 Bảo mật &amp; Phiên đăng nhập</h3>
        <div class="cf-row"><span>Tự động đồng bộ</span><small>${autoOn() ? 'Đang bật (30s)' : 'Đang tắt'}</small></div>
        <div class="cf-row"><span>Trạng thái đồng bộ</span>${stat}</div>
        <div class="cf-btns"><button class="cf-b cf-half" id="a-out">Đăng xuất</button><button class="cf-b cf-half" id="a-out-all">🔒 Đăng xuất mọi thiết bị</button></div>
        <p class="cf-hint">Đăng xuất sẽ dọn dữ liệu đồng bộ trên máy này để không lẫn với tài khoản khác (dữ liệu trên đám mây vẫn an toàn).</p>
      </div>
      <div class="cf-card cf-danger"><h3>⚠️ Vùng nguy hiểm</h3>
        <p class="cf-hint" style="margin-top:2px">Xoá toàn bộ dữ liệu đang lưu trên đám mây (không hoàn tác được).</p>
        <div class="cf-btns"><button class="cf-b cf-d cf-full" id="a-del">Xoá toàn bộ dữ liệu trên đám mây</button></div>
      </div>
    ` : accTab === 'stats' ? statsSection() : accTab === 'ai' ? aiStatsSection() : syncSection(stat)}`;
    box.querySelectorAll('[data-atab]').forEach(b => b.onclick = () => {
      accTab = b.dataset.atab; accMsg = ''; renderAccount();
      if (accTab === 'stats') { loadLocalStats().then(renderAccount); loadMe().then(renderAccount); }
      if (accTab === 'ai') { loadUsage().then(renderAccount); loadChatAiStats().then(renderAccount); }
    });
    const on = (id, fn) => { const e = $(id, box); if (e) e.onclick = fn; };
    const keepScroll = (fn) => {
      const sc = box.closest('.cf-b2') || box.parentElement;
      const y = sc ? sc.scrollTop : 0;
      fn();
      if (sc) sc.scrollTop = y;
    };
    box.querySelectorAll('[data-prov]').forEach(b => b.onclick = () => keepScroll(() => {
      const pv = b.dataset.prov || 'all';
      provFilter = (pv !== 'all' && provFilter === pv) ? 'all' : pv;
      renderAccount();
    }));
    box.querySelectorAll('[data-aisub]').forEach(b => b.onclick = () => { aiSub = b.dataset.aisub || 'ov'; aiTip = null; renderAccount(); });
    box.querySelectorAll('[data-airange]').forEach(b => b.onclick = () => keepScroll(() => { aiRange = parseInt(b.dataset.airange, 10) || 7; aiTip = null; renderAccount(); }));
    box.querySelectorAll('[data-aimetric]').forEach(b => b.onclick = () => keepScroll(() => { aiMetric = b.dataset.aimetric || 'r'; renderAccount(); }));
    box.querySelectorAll('[data-aictype]').forEach(b => b.onclick = () => keepScroll(() => { aiCtype = b.dataset.aictype || 'bar'; renderAccount(); }));
    box.querySelectorAll('[data-aiprovf]').forEach(b => b.onclick = () => keepScroll(() => { aiPrvFilter = b.dataset.aiprovf || 'all'; renderAccount(); }));
    box.querySelectorAll('[data-aiopenk]').forEach(b => b.onclick = () => keepScroll(() => { const idx = parseInt(b.dataset.aiopenk, 10); aiOpenK = aiOpenK === idx ? -1 : idx; renderAccount(); }));
    box.querySelectorAll('[data-aifcs]').forEach(b => b.onclick = () => keepScroll(() => { aiFcScope = b.dataset.aifcs || ''; renderAccount(); }));
    box.querySelectorAll('[data-aitip]').forEach(b => b.onclick = () => keepScroll(() => {
      const s = b.dataset.aitip;
      if (s === 'hr') aiTip = { s: 'hr', h: parseInt(b.dataset.aih, 10) };
      else if (s === 'cell') aiTip = { s: 'cell', i: parseInt(b.dataset.aii, 10), d: b.dataset.aid };
      else aiTip = { s, d: b.dataset.aid };
      renderAccount();
    }));
    box.querySelectorAll('[data-ak]').forEach(b => b.onclick = () => keepScroll(() => {
      if (typeof window === 'undefined' || !window.AI_KEYS || typeof window.AI_KEYS.select !== 'function') return;
      const pts = String(b.dataset.ak || '').split(':');
      window.AI_KEYS.select(pts[0], parseInt(pts[1], 10));
      loadChatAiStats().then(() => keepScroll(renderAccount));
    }));
    on('#a-close', closeOv);
    on('#a-adm', openAdmin);
    on('#a-files', () => { closeOv(); if (typeof FM !== 'undefined') FM.show(); });
    on('#a-kst-q', () => { accTab = 'ai'; aiSub = 'keys'; renderAccount(); loadUsage().then(renderAccount); loadChatAiStats().then(renderAccount); });
    on('#a-sync-q', () => { accTab = 'sync'; renderAccount(); sync(false, { reload: !autoCleanOn() }).then(loadMe).then(renderAccount); });
    on('#a-exp-q', exportBackup);
    on('#a-redeem', async () => {
      const inp = $('#a-code', box), code = inp.value.trim(); if (!code) return; const b = $('#a-redeem', box); b.disabled = true;
      const r = await call('/api/redeem', { method: 'POST', body: JSON.stringify({ code }), headers: { 'content-type': 'application/json' } });
      const j = await r.json().catch(() => ({}));
      accMsg = r.ok ? `🎉 Đã nâng cấp lên ${j.roleName}${j.until ? ' đến ' + new Date(j.until).toLocaleDateString('vi-VN') : ' (vĩnh viễn)'}` : (j.error || 'Mã không hợp lệ');
      await loadMe(); renderAccount();
    });
    on('#st-refresh', async () => { const b = $('#st-refresh', box); if (b) b.disabled = true; await Promise.all([loadMe(), loadUsage(), loadLocalStats(), loadChatAiStats()]); renderAccount(); });
    on('#st-scan', async () => { await loadLocalStats(); renderAccount(); });
    on('#st-kst', () => { if (typeof KSTUI !== 'undefined' && typeof KSTUI.show === 'function') { closeOv(); KSTUI.show(); } else toast('Chưa tải bảng hạn mức chi tiết.'); });
    on('#ai-ping', async () => {
      const b = $('#ai-ping', box); if (b) { b.disabled = true; b.textContent = 'Đang kiểm tra…'; }
      const t0 = Date.now();
      try {
        const r = await call('/cf/models');
        const ms = Date.now() - t0;
        const j = await r.json().catch(() => ({}));
        const n = Array.isArray(j.data) ? j.data.length : (Array.isArray(j.models) ? j.models.length : 0);
        aiDiag = r.ok ? { ok: true, ms, sub: n ? n + ' model CF' : 'Kết nối tốt', msg: `✓ Máy chủ phản hồi ${ms}ms · HTTP ${r.status}${n ? ` · ${n} model Workers AI sẵn sàng` : ''}` }
          : { ok: false, ms, sub: 'HTTP ' + r.status, msg: `⚠ Máy chủ trả về HTTP ${r.status} (${ms}ms)` };
      } catch (e) { aiDiag = { ok: false, ms: 0, sub: 'Lỗi mạng', msg: '✕ Không kết nối được: ' + (e && e.message || e) }; }
      renderAccount();
    });
    on('#ai-export', async () => {
      if (!chatAiStats) await loadChatAiStats();
      const payload = { exportedAt: new Date().toISOString(), account: me ? { email: me.email, role: me.role } : null, usage, chatAiStats };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const u = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = u; a.download = 'dobai-ai-stats-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
      toast('📥 Đã tải xuống báo cáo thống kê AI (JSON)');
    });
    on('#ai-csv', () => {
      const K = (typeof window !== 'undefined' && window.KST) ? window.KST : null;
      if (!K || !K.S || !K.S.days) { toast('Chưa có dữ liệu KST để xuất CSV.'); return; }
      const rows = [['ngay', 'khoa', 'model', 'luot', 'token_vao', 'token_ra', 'loi_429']];
      Object.keys(K.S.days).sort().slice(-30).forEach(d => {
        const dd = K.S.days[d] || {};
        Object.keys(dd).forEach(k => Object.keys(dd[k] || {}).forEach(m => {
          const c = dd[k][m]; rows.push([d, 'Khóa ' + (+k + 1), m, c.r || 0, c.i || 0, c.o || 0, c.e || 0]);
        }));
      });
      const b = new Blob(['\ufeff' + rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
      const u = URL.createObjectURL(b), a = document.createElement('a');
      a.href = u; a.download = 'thong-ke-khoa-api.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
      toast('📊 Đã xuất CSV 30 ngày');
    });
    const swAuto = $('#a-auto', box); if (swAuto) swAuto.onchange = (e) => setAuto(e.target.checked);
    const swClean = $('#a-autoclean', box); if (swClean) swClean.onchange = (e) => {
      setAutoClean(e.target.checked);
      if (!e.target.checked) {
        const M = loadM();
        if (M && M.offloaded && Object.keys(M.offloaded).length) { sync(false, { mode: 'merge', reload: false, force: false }).then(loadMe).then(renderAccount); return; }
      }
      renderAccount();
    };
    on('#a-sync', () => sync(false, { reload: !autoCleanOn() }).then(loadMe).then(renderAccount));
    on('#a-pull', async () => { if ((await dbConfirm('Lấy toàn bộ dữ liệu từ đám mây và ghi đè bản trên máy này (với các mục trùng)?'))) sync(false, { mode: 'pull', reload: true, force: true }).then(loadMe).then(renderAccount); });
    on('#a-push', async () => { if ((await dbConfirm('Gửi toàn bộ dữ liệu trên máy này lên đám mây (ghi đè các mục trùng)?'))) sync(false, { mode: 'push', force: true }).then(loadMe).then(renderAccount); });
    on('#a-reset-cursor', async () => {
      if (!(await dbConfirm('Đặt lại con trỏ đồng bộ và tải lại toàn bộ index từ đám mây? (Không xoá dữ liệu hiện có)'))) return;
      try { localStorage.removeItem(mkey()); } catch { }
      sync(false, { mode: 'pull', reload: true, force: true }).then(loadMe).then(renderAccount);
    });
    on('#a-unlock', () => { try { localStorage.removeItem(LOCK_KEY); } catch { } accMsg = '🔓 Đã giải phóng khóa đồng bộ đa tab.'; renderAccount(); });
    on('#a-trash', async () => { showTrash = !showTrash; if (showTrash) { trash = null; renderAccount(); await loadTrash(); } renderAccount(); });
    box.querySelectorAll('[data-rs]').forEach(b => b.onclick = async () => {
      const t = trash[+b.dataset.rs]; b.disabled = true;
      const r = await call('/api/restore', { method: 'POST', body: JSON.stringify({ ns: t.ns, k: t.k }), headers: { 'content-type': 'application/json' } });
      accMsg = r.ok ? 'Đã khôi phục. Đang đồng bộ về máy…' : 'Không khôi phục được.';
      await loadTrash(); await loadMe(); renderAccount(); if (r.ok) sync(false, { reload: true });
    });
    on('#a-exp', exportBackup);
    on('#a-imp', () => $('#a-file', box).click());
    const fInp = $('#a-file', box); if (fInp) fInp.onchange = (e) => e.target.files[0] && importBackup(e.target.files[0]);
    on('#a-out', () => doLogout(false));
    on('#a-out-all', async () => {
      if (!(await dbConfirm('Đăng xuất khỏi TẤT CẢ thiết bị đang đăng nhập tài khoản này?'))) return;
      try { await call('/api/logout-all', { method: 'POST' }); } catch { }
      doLogout(true);
    });
    on('#a-del', async () => {
      if (!(await dbConfirm('XOÁ TOÀN BỘ dữ liệu của bạn trên đám mây? Không khôi phục được. Dữ liệu trên máy này không bị xoá.'))) return;
      const t = (await dbPrompt('Gõ XOA để xác nhận:')); if (t !== 'XOA') return;
      const r = await call('/api/purge', { method: 'POST', body: JSON.stringify({ confirm: 'XOA' }), headers: { 'content-type': 'application/json' } });
      if (r.ok) { try { localStorage.removeItem(mkey()); } catch { } accMsg = 'Đã xoá dữ liệu trên đám mây.'; await loadMe(); renderAccount(); } else accMsg = 'Không xoá được.';
      renderAccount();
    });
  }

  /* --- Trang quản trị (admin trở lên) --- */
  const adm = { tab: 'over', q: '', uid: null, ns: null, view: null, data: null, msg: '' };
  const aj = async (p, o = {}) => { const r = await call('/api/admin/' + p, o.body ? { ...o, headers: { 'content-type': 'application/json' } } : o); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Lỗi'); return j; };
  const post = (p, b) => aj(p, { method: 'POST', body: JSON.stringify(b) });
  const ago = (t) => { if (!t) return 'chưa từng'; const m = (Date.now() - t) / 60000; return m < 1 ? 'vừa xong' : m < 60 ? Math.round(m) + ' phút trước' : m < 1440 ? Math.round(m / 60) + ' giờ trước' : Math.round(m / 1440) + ' ngày trước'; };
  const rname = (r) => (me && me.roles.find(x => x.id === r) || { name: r }).name;
  const roleTag = (r) => `<span class="cf-role cf-r-${r}">${ICON[r] || ''} ${esc(rname(r))}</span>`;
  const avatar = (u) => { const p = safeUrl(u && u.picture); return p ? `<img src="${esc(p)}" referrerpolicy="no-referrer" alt="">` : esc(((u.name || u.email || '?')[0] || '?').toUpperCase()); };
  async function openAdmin() { adm.tab = 'over'; adm.uid = null; adm.view = null; const o = overlay('<div id="cfs-adm"></div>', 'Quản trị', () => { closeOv(); openAccount(); }); $('.cf-page', o).classList.add('cf-wide'); renderAdmin(); }
  async function renderAdmin() {
    const box = $('#cfs-adm'); if (!box) return;
    const tabs = [['over', 'Tổng quan'], ['users', 'Người dùng'], ['data', 'Dữ liệu'], ['codes', 'Mã nâng cấp'], ['log', 'Nhật ký']];
    box.innerHTML = `<div class="cf-tabs">${tabs.map(t => `<button class="cf-b ${adm.tab === t[0] && !adm.uid ? 'on' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div><div id="ad-body"><p class="cf-hint">Đang tải…</p></div>`;
    box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { adm.tab = b.dataset.t; adm.uid = null; adm.view = null; renderAdmin(); });
    const body = $('#ad-body', box);
    try {
      if (adm.uid) await adminUser(body);
      else if (adm.tab === 'over') await adminOver(body);
      else if (adm.tab === 'users') await adminUsers(body);
      else if (adm.tab === 'data') await adminData(body);
      else if (adm.tab === 'codes') await adminCodes(body);
      else await adminLog(body);
    } catch (e) { body.innerHTML = `<p class="cf-err">${esc(e.message || e)}</p>`; }
  }
  async function downloadServerBackup(btn, statusEl) {
    if (btn) btn.disabled = true;
    const say = (m) => { if (statusEl) statusEl.textContent = m; };
    try {
      say('Đang lấy danh sách bảng trên máy chủ…');
      const meta = await aj('export');
      const out = { v: 1, exportedAt: meta.exportedAt || Date.now(), exportedBy: meta.exportedBy || '', tables: {} };
      const tables = meta.tables || [];
      let totalRows = 0;
      for (const t of tables) {
        const rows = [];
        let offset = 0;
        while (offset !== null) {
          say(`Đang tải bảng ${t.name}: ${rows.length} / ${t.count} dòng…`);
          const page = await aj('export?table=' + encodeURIComponent(t.name) + '&offset=' + offset + '&limit=' + (t.batch || 200));
          if (Array.isArray(page.rows)) rows.push(...page.rows);
          offset = page.nextOffset;
        }
        out.tables[t.name] = rows;
        totalRows += rows.length;
      }
      saveBlob(new Blob([JSON.stringify(out)], { type: 'application/json' }), 'server-backup-' + new Date().toISOString().slice(0, 10) + '.json');
      say(`✅ Đã tải xong ${tables.length} bảng (${totalRows} dòng).`);
    } catch (e) {
      say('Lỗi tải sao lưu: ' + (e.message || e));
    } finally {
      if (btn) btn.disabled = false;
    }
  }
  async function adminOver(body) {
    const d = await aj('overview'), u = d.users || {}, use = d.usage || [];
    const nl = {}; use.filter(x => x.kind === 'nl').forEach(x => nl[x.day] = x.n); const days = []; for (let i = 13; i >= 0; i--) days.push(new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
    const mx = Math.max(1, ...days.map(x => nl[x] || 0)), tot = d.storage.total, lim = 500 * 1048576;
    body.innerHTML = `<div class="cf-grid">
      <div class="cf-stat"><b>${u.n || 0}</b><small>Tài khoản</small></div><div class="cf-stat"><b>${u.a1 || 0}</b><small>Hoạt động 24 giờ</small></div>
      <div class="cf-stat"><b>${u.a7 || 0}</b><small>Hoạt động 7 ngày</small></div><div class="cf-stat"><b>${u.new7 || 0}</b><small>Mới trong 7 ngày</small></div>
      <div class="cf-stat"><b>${u.bn || 0}</b><small>Đang bị khóa</small></div><div class="cf-stat"><b>${d.codes.u || 0}/${d.codes.n || 0}</b><small>Mã đã dùng / đã tạo</small></div></div>
    <div class="cf-card" style="margin-top:12px"><h3>Theo hạng</h3>${Object.keys(d.byRole).sort((a, b) => me.roles.findIndex(x => x.id === a) - me.roles.findIndex(x => x.id === b)).map(r => `<div class="cf-row">${roleTag(r)}<b>${d.byRole[r]}</b></div>`).join('')}</div>
    <div class="cf-card"><h3>Dung lượng cơ sở dữ liệu</h3><div class="cf-row"><b>${fmtMB(tot)}</b><small>giới hạn miễn phí D1 ≈ 500 MB</small></div>
      <div class="cf-meter"><i style="width:${Math.min(100, tot / lim * 100)}%;background:${tot / lim > .8 ? '#dc2626' : '#2563eb'}"></i></div>
      <div class="cf-row"><small>${d.items.n} mục dữ liệu · ${d.storage.files.n} tệp (${fmtMB(d.storage.files.s)})</small></div>
      <div class="cf-btns"><button class="cf-b cf-p cf-full" id="ad-exp-srv">💾 Tải toàn bộ dữ liệu máy chủ (JSON)</button></div>
      <p class="cf-hint" id="ad-exp-st">Tải theo từng bảng nhỏ để an toàn trên Cloudflare Free, dùng khi đổi máy chủ hoặc lưu trữ.</p></div>
    <div class="cf-card"><h3>Lượt dùng Netlify (14 ngày)</h3><div style="display:flex;align-items:flex-end;gap:3px;height:70px">${days.map(x => `<div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;height:100%" title="${x}: ${nl[x] || 0}"><div class="cf-bar" style="height:${(nl[x] || 0) / mx * 100}%"></div></div>`).join('')}</div>
      <div class="cf-row"><small>${days[0].slice(5)}</small><small>Tổng: ${days.reduce((a, x) => a + (nl[x] || 0), 0)} lượt</small><small>${days[13].slice(5)}</small></div></div>`;
    $('#ad-exp-srv', body).onclick = () => downloadServerBackup($('#ad-exp-srv', body), $('#ad-exp-st', body));
  }
  async function adminUsers(body) {
    body.innerHTML = `<input class="cf-in" id="ad-q" placeholder="Tìm theo tên / email" style="width:100%;box-sizing:border-box" value="${esc(adm.q)}"><div id="ad-list"><p class="cf-hint">Đang tải…</p></div><div class="cf-btns" id="ad-more-w"></div>`;
    let offset = 0, rows = [];
    const load = async (append) => {
      if (!append) { offset = 0; rows = []; }
      const d = await aj('users?q=' + encodeURIComponent(adm.q) + '&limit=200&offset=' + offset), list = $('#ad-list', body), mw = $('#ad-more-w', body);
      rows.push(...d.users); offset += d.users.length;
      list.innerHTML = rows.length ? rows.map(u => `<div class="cf-u" data-id="${esc(u.id)}"><div class="cf-av2">${avatar(u)}</div><div><b>${esc(u.name || u.email)} ${u.banned ? '🔒' : ''}</b><small>${esc(u.email)} · ${ago(u.last_seen)}${u.ip ? ' · ' + esc(u.ip) : ''}</small><small>${fmtMB(u.isize + u.fsize)} · ${u.items} mục · ${u.files} tệp</small></div>${roleTag(u.eff)}</div>`).join('') : '<p class="cf-hint">Không có ai.</p>';
      list.querySelectorAll('[data-id]').forEach(el => el.onclick = () => { adm.uid = el.dataset.id; adm.ns = null; adm.view = null; renderAdmin(); });
      mw.innerHTML = d.hasMore ? '<button class="cf-b cf-full" id="ad-umore">Tải thêm</button>' : '';
      const mb = $('#ad-umore', mw); if (mb) mb.onclick = () => load(true);
    };
    let t; $('#ad-q', body).oninput = (e) => { adm.q = e.target.value; clearTimeout(t); t = setTimeout(() => load(false).catch(() => { }), 300); };
    await load(false);
  }
  async function adminData(body) {
    let mode = 'items', q = '', ns = '', offset = 0, rows = [];
    body.innerHTML = `<div class="cf-card"><h3>Dữ liệu toàn hệ thống</h3>
      <div class="cf-tabs" style="margin-bottom:8px"><button class="cf-b on" id="gd-m-items">Mục dữ liệu</button><button class="cf-b" id="gd-m-blobs">Tệp / Ảnh / Video</button></div>
      <div class="cf-row"><input class="cf-in" id="gd-q" placeholder="Tìm theo khóa, email, tên hoặc loại tệp…"><button class="cf-b cf-p" id="gd-go">Tìm</button></div>
      <div id="gd-list"><p class="cf-hint">Đang tải…</p></div><div class="cf-btns" id="gd-more"></div><div id="gd-view"></div></div>`;
    const load = async (append) => {
      if (!append) { offset = 0; rows = []; }
      const list = $('#gd-list', body), mw = $('#gd-more', body);
      if (mode === 'items') {
        const d = await aj('all-items?q=' + encodeURIComponent(q) + '&ns=' + encodeURIComponent(ns) + '&limit=100&offset=' + offset);
        rows.push(...d.items); offset += d.items.length;
        list.innerHTML = rows.length ? rows.map((it, i) => `<div class="cf-tr"><div><b>${esc(LABEL[it.ns] || it.ns)} · ${esc(String(it.k).replace(/^"|"$/g, '').slice(0, 46))}${it.deleted ? ' 🗑' : ''}</b><small>${esc(it.email || it.uid)} · ${new Date(it.updated).toLocaleString('vi-VN')} · ${fmtMB(it.size)}</small></div><button class="cf-b" data-gi="${i}">Mở</button></div>`).join('') : '<p class="cf-hint">Không có dữ liệu.</p>';
        list.querySelectorAll('[data-gi]').forEach(b => b.onclick = () => { const it = rows[+b.dataset.gi]; openAdminItemView({ id: it.uid, email: it.email }, it, $('#gd-view', body), () => load(false)); });
        mw.innerHTML = d.hasMore ? '<button class="cf-b cf-full" id="gd-mbtn">Tải thêm</button>' : '';
      } else {
        const d = await aj('all-blobs?q=' + encodeURIComponent(q) + '&limit=100&offset=' + offset);
        rows.push(...d.blobs); offset += d.blobs.length;
        const ic = (t) => /^image/.test(t) ? '🖼️' : /^video/.test(t) ? '🎬' : /^audio/.test(t) ? '🎵' : /pdf/.test(t) ? '📕' : '📄';
        list.innerHTML = rows.length ? rows.map((b, i) => `<div class="cf-tr"><div><b>${ic(b.type || '')} ${esc(b.type || 'không rõ')}</b><small>${esc(b.email || b.uid)} · ${fmtMB(b.size)} · ${new Date(b.created).toLocaleString('vi-VN')} · ${b.hash.slice(0, 8)}</small></div><span><button class="cf-b" data-gv="${i}">Xem</button> <button class="cf-b" data-gd="${i}">Tải</button> <button class="cf-b cf-d" data-gx="${i}">Xoá</button></span></div>`).join('') : '<p class="cf-hint">Không có tệp.</p>';
        list.querySelectorAll('[data-gv]').forEach(btn => btn.onclick = () => previewAdminBlob(rows[+btn.dataset.gv].uid, rows[+btn.dataset.gv], $('#gd-view', body)));
        list.querySelectorAll('[data-gd]').forEach(btn => btn.onclick = async () => { const b = rows[+btn.dataset.gd]; btn.disabled = true; try { saveBlob(await fetchBlob(b.uid, b), 'tep-' + b.hash.slice(0, 8) + '.' + ((b.type || '').split('/')[1] || 'bin').split(';')[0].replace(/[^a-z0-9]/gi, '')); } catch (e) { dbAlert(e.message); } btn.disabled = false; });
        list.querySelectorAll('[data-gx]').forEach(btn => btn.onclick = async () => { const b = rows[+btn.dataset.gx]; if (!(await dbConfirm('Xoá tệp này khỏi máy chủ?'))) return; await aj('blob?uid=' + encodeURIComponent(b.uid) + '&hash=' + encodeURIComponent(b.hash), { method: 'DELETE' }); load(false); });
        mw.innerHTML = d.hasMore ? '<button class="cf-b cf-full" id="gd-mbtn">Tải thêm</button>' : '';
      }
      const mb = $('#gd-mbtn', mw); if (mb) mb.onclick = () => load(true);
    };
    $('#gd-m-items', body).onclick = () => { mode = 'items'; $('#gd-m-items', body).classList.add('on'); $('#gd-m-blobs', body).classList.remove('on'); $('#gd-view', body).innerHTML = ''; load(false); };
    $('#gd-m-blobs', body).onclick = () => { mode = 'blobs'; $('#gd-m-blobs', body).classList.add('on'); $('#gd-m-items', body).classList.remove('on'); $('#gd-view', body).innerHTML = ''; load(false); };
    $('#gd-go', body).onclick = () => { q = $('#gd-q', body).value.trim(); load(false); };
    $('#gd-q', body).onkeydown = (e) => { if (e.key === 'Enter') { q = $('#gd-q', body).value.trim(); load(false); } };
    await load(false);
  }
  const FNAME = { netlify: 'Khóa Netlify', pollinations: 'Khóa Pollinations', sync: 'Đồng bộ', upload: 'Tải tệp lên', ai: 'Chat AI', search: 'Tra mạng', tts: 'Đọc to' };
  async function exportUserBackup(u, btn, statusEl) {
    if (btn) btn.disabled = true;
    const say = (m) => { if (statusEl) statusEl.textContent = m; };
    try {
      say('Đang lấy danh sách mục…');
      const items = [];
      let offset = 0;
      while (true) {
        const d = await aj('items?uid=' + encodeURIComponent(u.id) + '&limit=500&offset=' + offset);
        items.push(...d.items); offset += d.items.length;
        if (!d.hasMore) break;
      }
      const out = { v: 1, t: Date.now(), user: { id: u.id, email: u.email, name: u.name }, items: [], blobs: [] };
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        say(`Đang tải mục ${i + 1} / ${items.length}…`);
        const r = await call('/api/admin/item?uid=' + encodeURIComponent(u.id) + '&ns=' + encodeURIComponent(it.ns) + '&k=' + encodeURIComponent(it.k));
        if (r.ok) { const j = await r.json().catch(() => null); out.items.push({ ...it, v: j && j.v }); }
      }
      let boff = 0;
      while (true) {
        const bd = await aj('blobs?uid=' + encodeURIComponent(u.id) + '&limit=200&offset=' + boff);
        out.blobs.push(...bd.blobs); boff += bd.blobs.length;
        if (!bd.hasMore) break;
      }
      saveBlob(new Blob([JSON.stringify(out)], { type: 'application/json' }), 'user-' + (u.email || u.id).replace(/[^a-z0-9._-]/gi, '_') + '-' + new Date().toISOString().slice(0, 10) + '.json');
      say(`✅ Đã tải ${out.items.length} mục (kèm danh mục ${out.blobs.length} tệp).`);
    } catch (e) { say('Lỗi: ' + (e.message || e)); }
    finally { if (btn) btn.disabled = false; }
  }
  async function adminUser(body) {
    const d = await aj('user?id=' + encodeURIComponent(adm.uid)), u = d.user;
    const mine = me.rank, canEdit = u.email !== user.email && rankOfRole(u.eff) < mine;
    const opts = me.roles.filter(r => r.id !== 'founder' && rankOfRole(r.id) < mine).map(r => `<option value="${r.id}" ${r.id === u.eff ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
    const ed = canEdit;
    const useRows = (d.usage || []).slice(0, 12);
    body.innerHTML = `<div class="cf-btns" style="margin:0 0 10px"><button class="cf-b" id="ad-back">← Danh sách</button></div>
    <div class="cf-top"><div class="cf-big">${avatar(u)}</div><div class="cf-who"><b>${esc(u.name || '')}</b><span>${esc(u.email)}</span>${roleTag(u.eff)}</div></div>
    <div class="cf-card"><h3>Thông tin</h3><div class="cf-kv">
      <span>ID</span><span>${esc(u.id)}</span><span>Địa chỉ IP</span><span>${esc(u.ip || '—')} ${u.country ? '(' + esc(u.country) + ')' : ''}</span><span>Thiết bị</span><span>${esc(u.ua || '—')}</span>
      <span>Hoạt động</span><span>${ago(u.last_seen)}</span><span>Tạo lúc</span><span>${u.created ? new Date(u.created).toLocaleString('vi-VN') : '—'}</span><span>Số lần đăng nhập</span><span>${u.logins || 0}</span>
      <span>Hạng gốc</span><span>${esc(rname(u.role || 'free'))}${u.role_until ? ' · đến ' + new Date(u.role_until).toLocaleDateString('vi-VN') : ''}</span>${u.banned ? `<span>Khóa</span><span>${esc(u.ban_reason || 'có')}</span>` : ''}</div></div>
    ${ed ? `<div class="cf-card"><h3>Quản lý</h3>
      <div class="cf-row"><select class="cf-in" id="ad-role">${opts}</select><input class="cf-in" id="ad-days" type="number" min="0" placeholder="Số ngày (0 = vĩnh viễn)" style="max-width:150px"><button class="cf-b cf-p" id="ad-setrole">Đặt hạng</button></div>
      <h3 style="margin-top:12px">Chặn tính năng riêng</h3>${Object.keys(FNAME).map(k => `<label class="cf-chk"><input type="checkbox" data-deny="${k}" ${u.deny.includes(k) ? 'checked' : ''}> ${FNAME[k]}</label>`).join('')}
      <div class="cf-btns"><button class="cf-b" id="ad-savedeny">Lưu chặn</button></div>
      <h3 style="margin-top:12px">Khóa tài khoản &amp; Phiên</h3><div class="cf-row"><input class="cf-in" id="ad-reason" placeholder="Lý do" value="${esc(u.ban_reason || '')}"><button class="cf-b ${u.banned ? '' : 'cf-d'}" id="ad-ban">${u.banned ? 'Mở khóa' : 'Khóa'}</button><button class="cf-b" id="ad-revoke">🔒 Thu hồi mọi phiên</button></div>
      <h3 style="margin-top:12px">Ghi chú nội bộ</h3><div class="cf-row"><input class="cf-in" id="ad-note" value="${esc(u.note || '')}"><button class="cf-b" id="ad-savenote">Lưu</button></div></div>` : '<p class="cf-hint">Bạn không đủ quyền chỉnh tài khoản này.</p>'}
    ${adm.msg ? `<p class="cf-hint">${esc(adm.msg)}</p>` : ''}
    ${useRows.length ? `<div class="cf-card"><h3>Lượt sử dụng gần đây</h3>${useRows.map(x => `<div class="cf-tr"><div><b>${esc(x.day)} · ${esc(x.kind)}</b></div><small>${x.n} lượt</small></div>`).join('')}</div>` : ''}
    <div class="cf-card"><h3>Lịch sử IP</h3>${d.ips.length ? d.ips.map(i => `<div class="cf-tr"><div><b>${esc(i.ip)} ${i.country ? '· ' + esc(i.country) : ''}</b><small>${new Date(i.t).toLocaleString('vi-VN')} · ${esc((i.ua || '').slice(0, 70))}</small></div></div>`).join('') : '<p class="cf-hint">Chưa có.</p>'}</div>
    <div class="cf-card"><h3>Dữ liệu (${fmtMB(d.ns.reduce((a, x) => a + x.s, 0))})</h3>${d.ns.map(n => `<div class="cf-tr"><div><b>${esc(LABEL[n.ns] || n.ns)}</b><small>${n.n - (n.del || 0)} mục${n.del ? ' · ' + n.del + ' đã xoá' : ''} · ${fmtMB(n.s)}</small></div><button class="cf-b" data-ns="${esc(n.ns)}">Xem</button></div>`).join('') || '<p class="cf-hint">Chưa có dữ liệu.</p>'}<div class="cf-btns"><button class="cf-b cf-half" id="ad-files">📁 Xem tệp</button><button class="cf-b cf-half" id="ad-uexp">📦 Tải dữ liệu (JSON)</button></div><p class="cf-hint" id="ad-uexp-st"></p></div>
    <div id="ad-sub"></div>`;
    $('#ad-back', body).onclick = () => { adm.uid = null; renderAdmin(); };
    const act = async (fn, ok) => { try { await fn(); adm.msg = ok; } catch (e) { adm.msg = 'Lỗi: ' + e.message; } renderAdmin(); };
    if (ed) {
      $('#ad-setrole', body).onclick = () => act(() => post('user', { id: u.id, role: $('#ad-role', body).value, days: Number($('#ad-days', body).value) || 0 }), 'Đã đặt hạng');
      $('#ad-savedeny', body).onclick = () => act(() => post('user', { id: u.id, deny: [...body.querySelectorAll('[data-deny]')].filter(c => c.checked).map(c => c.dataset.deny) }), 'Đã lưu chặn tính năng');
      $('#ad-ban', body).onclick = async () => { if (!u.banned && !(await dbConfirm('Khóa tài khoản này?'))) return; act(() => post('user', { id: u.id, banned: !u.banned, reason: $('#ad-reason', body).value }), u.banned ? 'Đã mở khóa' : 'Đã khóa'); };
      $('#ad-revoke', body).onclick = async () => { if (!(await dbConfirm('Thu hồi tất cả phiên đăng nhập của tài khoản này?'))) return; act(() => post('user', { id: u.id, revokeSessions: true }), 'Đã thu hồi toàn bộ phiên đăng nhập'); };
      $('#ad-savenote', body).onclick = () => act(() => post('user', { id: u.id, note: $('#ad-note', body).value }), 'Đã lưu ghi chú');
    }
    body.querySelectorAll('[data-ns]').forEach(b => b.onclick = () => adminItems(u, b.dataset.ns));
    $('#ad-files', body).onclick = () => adminFiles(u);
    $('#ad-uexp', body).onclick = () => exportUserBackup(u, $('#ad-uexp', body), $('#ad-uexp-st', body));
  }
  const rankOfRole = (r) => (me.roles || []).findIndex(x => x.id === r);
  async function openAdminItemView(u, it, out, onChanged) {
    out.innerHTML = '<p class="cf-hint">Đang tải…</p>';
    try {
      const r = await call('/api/admin/item?uid=' + encodeURIComponent(u.id) + '&ns=' + encodeURIComponent(it.ns) + '&k=' + encodeURIComponent(it.k));
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Lỗi');
      const j = await r.json(), v = j && j.v;
      let h = `<div class="cf-btns" style="margin:8px 0"><button class="cf-b" id="ai-edit">✏️ Sửa JSON</button>${it.deleted ? '<button class="cf-b" id="ai-res">♻️ Khôi phục</button>' : '<button class="cf-b cf-d" id="ai-del">🗑 Xoá mềm</button>'}<button class="cf-b cf-d" id="ai-purge">Xoá hẳn</button></div><div id="ai-body"></div>`;
      out.innerHTML = h;
      const bodyEl = $('#ai-body', out);
      if (it.ns === 'idb:dc-chat-history/chats' && v && Array.isArray(v.msgs)) bodyEl.innerHTML = `<h3>${esc(v.title || 'Cuộc chat')}</h3>` + v.msgs.map(m => `<div class="cf-msg ${m.r === 'user' ? 'u' : ''}"><small>${esc(m.r)}${m.model ? ' · ' + esc(m.model) : ''}</small>${esc(m.t || '')}</div>`).join('');
      else { const t = typeof v === 'string' ? v : JSON.stringify(v, null, 2); const big = t.length > 60000; bodyEl.innerHTML = `<pre class="cf-pre">${esc(big ? t.slice(0, 60000) + '\n… (còn ' + (t.length - 60000) + ' ký tự)' : t)}</pre>`; }
      $('#ai-edit', out).onclick = () => {
        const raw = typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v, null, 2);
        bodyEl.innerHTML = `<textarea class="cf-in" id="ai-ta" style="width:100%;min-height:220px;font:12px/1.5 ui-monospace,Menlo,monospace">${esc(raw)}</textarea><div class="cf-btns"><button class="cf-b cf-p" id="ai-save">Lưu thay đổi</button><button class="cf-b" id="ai-cancel">Hủy</button></div><p class="cf-err" id="ai-err"></p>`;
        $('#ai-cancel', bodyEl).onclick = () => openAdminItemView(u, it, out, onChanged);
        $('#ai-save', bodyEl).onclick = async () => {
          try {
            const parsed = JSON.parse($('#ai-ta', bodyEl).value);
            await aj('item', { method: 'PUT', body: JSON.stringify({ uid: u.id, ns: it.ns, k: it.k, v: parsed }) });
            toast('Đã lưu mục đã sửa.');
            if (onChanged) onChanged();
            openAdminItemView(u, it, out, onChanged);
          } catch (e) { $('#ai-err', bodyEl).textContent = 'Lỗi: ' + (e.message || e); }
        };
      };
      const delBtn = $('#ai-del', out);
      if (delBtn) delBtn.onclick = async () => {
        if (!(await dbConfirm('Xoá mềm mục này?'))) return;
        await aj('item?uid=' + encodeURIComponent(u.id) + '&ns=' + encodeURIComponent(it.ns) + '&k=' + encodeURIComponent(it.k), { method: 'DELETE' });
        toast('Đã xoá mềm.'); it.deleted = 1; if (onChanged) onChanged(); openAdminItemView(u, it, out, onChanged);
      };
      const resBtn = $('#ai-res', out);
      if (resBtn) resBtn.onclick = async () => {
        await post('item/restore', { uid: u.id, ns: it.ns, k: it.k });
        toast('Đã khôi phục.'); it.deleted = 0; if (onChanged) onChanged(); openAdminItemView(u, it, out, onChanged);
      };
      $('#ai-purge', out).onclick = async () => {
        if (!(await dbConfirm('XOÁ VĨNH VIỄN mục này khỏi máy chủ? Không khôi phục được.'))) return;
        await aj('item?uid=' + encodeURIComponent(u.id) + '&ns=' + encodeURIComponent(it.ns) + '&k=' + encodeURIComponent(it.k) + '&purge=1', { method: 'DELETE' });
        toast('Đã xoá vĩnh viễn.'); out.innerHTML = '<p class="cf-hint">Đã xoá.</p>'; if (onChanged) onChanged();
      };
    } catch (e) { out.innerHTML = `<p class="cf-err">${esc(e.message)}</p>`; }
  }
  async function adminItems(u, ns) {
    const sub = $('#ad-sub');
    sub.innerHTML = `<div class="cf-card"><h3>${esc(LABEL[ns] || ns)}</h3><div class="cf-row"><input class="cf-in" id="ai-q" placeholder="Lọc theo khóa…"><button class="cf-b cf-p" id="ai-go">Tìm</button></div><div id="ai-list"><p class="cf-hint">Đang tải…</p></div><div class="cf-btns" id="ai-more"></div><div id="ad-item"></div></div>`;
    let q = '', offset = 0, rows = [];
    const load = async (append) => {
      if (!append) { offset = 0; rows = []; }
      const d = await aj('items?uid=' + encodeURIComponent(u.id) + '&ns=' + encodeURIComponent(ns) + '&q=' + encodeURIComponent(q) + '&limit=200&offset=' + offset);
      rows.push(...d.items); offset += d.items.length;
      const list = $('#ai-list', sub), mw = $('#ai-more', sub);
      list.innerHTML = rows.map((it, i) => `<div class="cf-tr"><div><b>${esc(String(it.k).replace(/^"|"$/g, '').slice(0, 50))}${it.deleted ? ' 🗑' : ''}</b><small>${new Date(it.updated).toLocaleString('vi-VN')} · ${fmtMB(it.size)}</small></div><button class="cf-b" data-i="${i}">Mở</button></div>`).join('') || '<p class="cf-hint">Trống.</p>';
      list.querySelectorAll('[data-i]').forEach(b => b.onclick = () => openAdminItemView(u, rows[+b.dataset.i], $('#ad-item', sub), () => load(false)));
      mw.innerHTML = d.hasMore ? '<button class="cf-b cf-full" id="ai-mbtn">Tải thêm</button>' : '';
      const mb = $('#ai-mbtn', mw); if (mb) mb.onclick = () => load(true);
    };
    $('#ai-go', sub).onclick = () => { q = $('#ai-q', sub).value.trim(); load(false); };
    $('#ai-q', sub).onkeydown = (e) => { if (e.key === 'Enter') { q = $('#ai-q', sub).value.trim(); load(false); } };
    await load(false);
    sub.scrollIntoView({ behavior: 'smooth' });
  }
  async function fetchBlob(uid, b) {
    const parts = [];
    for (let i = 0; i < Math.max(1, b.parts); i++) { const r = await call('/api/admin/blob?uid=' + encodeURIComponent(uid) + '&hash=' + b.hash + '&n=' + i); if (!r.ok) throw new Error('thiếu phần file'); parts.push(await (await fetch('data:application/octet-stream;base64,' + await r.text())).blob()); }
    return new Blob(parts, { type: b.type || 'application/octet-stream' });
  }
  async function previewAdminBlob(uid, b, p) {
    p.innerHTML = '<p class="cf-hint">Đang tải tệp…</p>';
    try {
      const blob = await fetchBlob(uid, b), url = URL.createObjectURL(blob), t = b.type || '';
      p.innerHTML = /^image/.test(t) ? `<img class="cf-prev" src="${url}">` : /^video/.test(t) ? `<video class="cf-prev" controls src="${url}"></video>` : /^audio/.test(t) ? `<audio controls src="${url}" style="width:100%"></audio>` : /pdf/.test(t) ? `<iframe class="cf-prev" style="width:100%;height:60vh;border:0" src="${url}"></iframe>` : /^text|json|xml|javascript/.test(t) ? `<pre class="cf-pre">${esc((await blob.text()).slice(0, 60000))}</pre>` : '<p class="cf-hint">Không xem trước được định dạng này, hãy bấm Tải.</p>';
    } catch (e) { p.innerHTML = `<p class="cf-err">${esc(e.message)}</p>`; }
  }
  const saveBlob = (blob, name) => { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 8000); };
  async function adminFiles(u) {
    const sub = $('#ad-sub');
    sub.innerHTML = '<div class="cf-card"><h3>Tệp</h3><div id="af-list"><p class="cf-hint">Đang tải…</p></div><div class="cf-btns" id="af-more"></div><div id="ad-prev"></div></div>';
    let offset = 0, rows = [];
    const ic = (t) => /^image/.test(t) ? '🖼️' : /^video/.test(t) ? '🎬' : /^audio/.test(t) ? '🎵' : /pdf/.test(t) ? '📕' : '📄';
    const load = async (append) => {
      if (!append) { offset = 0; rows = []; }
      const d = await aj('blobs?uid=' + encodeURIComponent(u.id) + '&limit=200&offset=' + offset);
      rows.push(...d.blobs); offset += d.blobs.length;
      const list = $('#af-list', sub), mw = $('#af-more', sub);
      list.innerHTML = rows.map((b, i) => `<div class="cf-tr"><div><b>${ic(b.type || '')} ${esc(b.type || 'không rõ')}</b><small>${fmtMB(b.size)} · ${new Date(b.created).toLocaleString('vi-VN')} · ${b.hash.slice(0, 8)}</small></div><span><button class="cf-b" data-v="${i}">Xem</button> <button class="cf-b" data-d="${i}">Tải</button> <button class="cf-b cf-d" data-x="${i}">Xoá</button></span></div>`).join('') || '<p class="cf-hint">Chưa có tệp.</p>';
      list.querySelectorAll('[data-v]').forEach(btn => btn.onclick = () => previewAdminBlob(u.id, rows[+btn.dataset.v], $('#ad-prev', sub)));
      list.querySelectorAll('[data-d]').forEach(btn => btn.onclick = async () => { const b = rows[+btn.dataset.d]; btn.disabled = true; try { saveBlob(await fetchBlob(u.id, b), 'tep-' + b.hash.slice(0, 8) + '.' + ((b.type || '').split('/')[1] || 'bin').split(';')[0].replace(/[^a-z0-9]/gi, '')); } catch (e) { dbAlert(e.message); } btn.disabled = false; });
      list.querySelectorAll('[data-x]').forEach(btn => btn.onclick = async () => { const b = rows[+btn.dataset.x]; if (!(await dbConfirm('Xoá tệp này khỏi máy chủ?'))) return; await aj('blob?uid=' + encodeURIComponent(u.id) + '&hash=' + encodeURIComponent(b.hash), { method: 'DELETE' }); load(false); });
      mw.innerHTML = d.hasMore ? '<button class="cf-b cf-full" id="af-mbtn">Tải thêm</button>' : '';
      const mb = $('#af-mbtn', mw); if (mb) mb.onclick = () => load(true);
    };
    await load(false);
    sub.scrollIntoView({ behavior: 'smooth' });
  }
  async function adminCodes(body) {
    const d = await aj('codes'), mine = me.rank;
    const opts = me.roles.filter(r => !['free', 'founder'].includes(r.id) && rankOfRole(r.id) < mine).map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('');
    const st = (c) => c.revoked ? '🚫 đã thu hồi' : c.used_by ? '✅ ' + esc(c.used_email || 'đã dùng') : (c.expires && c.expires < Date.now()) ? '⌛ hết hạn' : '🟢 chưa dùng';
    body.innerHTML = `<div class="cf-card"><h3>Tạo mã dùng một lần</h3>
      <div class="cf-row"><select class="cf-in" id="cd-role">${opts}</select><input class="cf-in" id="cd-days" type="number" min="0" placeholder="Số ngày hiệu lực hạng (0 = vĩnh viễn)"></div>
      <div class="cf-row"><input class="cf-in" id="cd-count" type="number" min="1" max="20" value="1" style="max-width:90px"><input class="cf-in" id="cd-exp" type="number" min="0" placeholder="Mã hết hạn sau … ngày (bỏ trống = không)"></div>
      <div class="cf-row"><input class="cf-in" id="cd-note" placeholder="Ghi chú (tuỳ chọn)"><button class="cf-b cf-p" id="cd-make">Tạo mã</button></div><div id="cd-out"></div>
      <p class="cf-hint">Người nhận chỉ cần nhập mã trong mục ☁ Tài khoản → “Nhập mã nâng cấp”. Mỗi mã chỉ dùng được một lần.</p></div>
    <div class="cf-card"><h3>Danh sách mã</h3>${d.codes.map(c => `<div class="cf-tr"><div><b class="cf-code">${esc(c.code)}</b><small>${esc(rname(c.role))} · ${c.days ? c.days + ' ngày' : 'vĩnh viễn'} · ${st(c)} · ${esc(c.created_by || '')}${c.note ? ' · ' + esc(c.note) : ''}</small></div><span><button class="cf-b" data-cp="${esc(c.code)}">Chép</button>${!c.used_by && !c.revoked ? ` <button class="cf-b cf-d" data-rv="${esc(c.code)}">Thu hồi</button>` : ''}</span></div>`).join('') || '<p class="cf-hint">Chưa có mã.</p>'}</div>`;
    const cp = async (t) => { try { navigator.clipboard.writeText(t); toast('Đã chép ' + t); } catch { (await dbPrompt('Sao chép mã:', t)); } };
    $('#cd-make', body).onclick = async () => {
      try { const r = await post('code', { role: $('#cd-role', body).value, days: Number($('#cd-days', body).value) || 0, count: Number($('#cd-count', body).value) || 1, expDays: Number($('#cd-exp', body).value) || 0, note: $('#cd-note', body).value });
        $('#cd-out', body).innerHTML = `<div class="cf-msg">${r.codes.map(c => `<div class="cf-code">${c}</div>`).join('')}<div class="cf-btns"><button class="cf-b" id="cd-all">Chép tất cả</button></div></div>`; $('#cd-all', body).onclick = () => cp(r.codes.join('\n'));
      } catch (e) { $('#cd-out', body).innerHTML = `<p class="cf-err">${esc(e.message)}</p>`; }
    };
    body.querySelectorAll('[data-cp]').forEach(b => b.onclick = () => cp(b.dataset.cp));
    body.querySelectorAll('[data-rv]').forEach(b => b.onclick = async () => { if (!(await dbConfirm('Thu hồi mã này?'))) return; await post('code/revoke', { code: b.dataset.rv }); renderAdmin(); });
  }
  async function adminLog(body) {
    const d = await aj('audit');
    body.innerHTML = `<div class="cf-card"><h3>Nhật ký thao tác quản trị</h3>${d.audit.map(a => `<div class="cf-tr"><div><b>${esc(a.action)} · ${esc(a.target || '')}</b><small>${new Date(a.t).toLocaleString('vi-VN')} · ${esc(a.actor)}${a.detail ? ' · ' + esc(a.detail) : ''}</small></div></div>`).join('') || '<p class="cf-hint">Trống.</p>'}</div>`;
  }

  /* --- sao lưu / nhập --- */
  async function exportBackup() {
    try {
      accMsg = 'Đang tạo bản sao lưu…'; renderAccount();
      const { map } = await scanLocal(), out = { v: 1, t: Date.now(), items: [] };
      for (const e of map.values()) {
        if (e.ns === NSLS) { out.items.push({ ns: e.ns, k: e.k, v: e.val }); continue; }
        const blobs = [], v = encode(e.val, blobs);
        for (const [ph, b] of blobs) ph.$data = await toB64(b);
        out.items.push({ ns: e.ns, k: e.k, v });
      }
      const u = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' })), a = document.createElement('a');
      a.href = u; a.download = 'sao-luu-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
      accMsg = `Đã tạo bản sao lưu (${out.items.length} mục).`;
    } catch (e) { accMsg = 'Không tạo được: ' + (e.message || e); }
    renderAccount();
  }
  async function importBackup(file) {
    try {
      const j = JSON.parse(await file.text()); if (!j || !Array.isArray(j.items)) throw new Error('File không đúng định dạng');
      if (!(await dbConfirm(`Nhập ${j.items.length} mục từ bản sao lưu? Các mục trùng sẽ bị ghi đè trên máy này.`))) return;
      let n = 0;
      for (const it of j.items) {
        if (it.ns === NSLS) { if (isSyncLs(it.k)) { lsSetRaw(it.k, it.v); n++; } continue; }
        const s = STORES.find(x => nsIdb(x) === it.ns); if (!s) continue;
        const key = JSON.parse(it.k), val = await decode(it.v, true);
        if (s.kp && val && typeof val === 'object') val[s.kp] = key;
        await idbPut(s, key, val); n++;
      }
      accMsg = `Đã nhập ${n} mục. Đang tải lại…`; renderAccount();
      setTimeout(() => location.reload(), 900);
    } catch (e) { accMsg = 'Không nhập được: ' + (e.message || e); renderAccount(); }
  }

  btn.onclick = () => (user ? openAccount('acc') : showLogin());
  document.addEventListener('click', e => {
    const s = e.target.closest && e.target.closest('[data-cfs-stats]');
    if (s) { user ? openAccount('stats') : showLogin(); return; }
    const t = e.target.closest && e.target.closest('[data-cfs-open]');
    if (t) (user ? openAccount('acc') : showLogin());
  });
  try { setStatus(''); } catch (e) {}

  /* ---------- khởi động ---------- */
  (async () => {
    setStatus('');
    try {
      const r = getTok() ? await call('/api/me') : null;
      if (r && r.status === 401) setTok(null);
      if (r && r.ok) {
        me = await r.json(); user = me.user; emitMe();
        const curOwner = (user && (user.email || user.id)) || '';
        const prevOwner = getOwner();
        if (me.banned) { setStatus('err'); toast('🔒 Tài khoản bị khóa' + (me.reason ? ': ' + me.reason : '')); }
        else if (prevOwner && curOwner && prevOwner !== curOwner) {
          await clearLocalUserData();
          setOwner(curOwner);
          setStatus('syncing');
          await sync(true, { mode: 'pull', reload: true, force: true });
          location.reload();
          return;
        } else {
          if (curOwner && !prevOwner) setOwner(curOwner);
          setStatus('syncing');
          await sync(true);
        }
      }
      else if (r && r.status === 403) { const j = await r.json().catch(() => ({})); toast(j.error || 'Tài khoản bị khóa'); }
    } catch { }
    const needPrompt = !user && (() => { try { return localStorage.getItem('dc:loginPrompt') !== 'done'; } catch { return false; } })();
    if (needPrompt) showLogin({ first: true });
    else try { window.dispatchEvent(new CustomEvent('cfs:login-prompt-done')); } catch { }
    setInterval(() => { if (user && autoOn() && !document.hidden && !(me && me.banned)) sync(false); }, SCAN_MS);
    setInterval(() => { if (user && !document.hidden) loadMe(); }, 300000);
    document.addEventListener('visibilitychange', () => { if (user && autoOn() && document.hidden) sync(false); });
    window.addEventListener('online', () => user && autoOn() && sync(false));
    window.addEventListener('storage', (e) => {
      if (e.key === OWNER_KEY || e.key === 'cfsync:tok') {
        const cur = (user && (user.email || user.id)) || '';
        if (e.key === OWNER_KEY && e.newValue !== cur) location.reload();
        if (e.key === 'cfsync:tok' && !e.newValue && user) location.reload();
      }
    });
  })();
})();
