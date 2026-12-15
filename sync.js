// Тренажёры QA IT PUNK: прогресс на всех устройствах.
// Тренажёры и роадмап лежат на одном адресе (mentorstas.github.io), поэтому здесь виден вход ученика в роадмап.
// Если ученик вошёл — решённые задачи сохраняются в ту же таблицу, что и прогресс роадмапа (запись «tr:<тренажёр>»),
// и подтягиваются на телефоне/другом компьютере. Не вошёл — всё как раньше, прогресс только в этом браузере.
(function () {
  var API = 'https://script.google.com/macros/s/AKfycbxbLz2goLWjfB99_Q-wq-qyK9XWGqre9q0xtNbrX9MCZQ_jePAtlkloYEI3sVLUrr2Jnw/exec';
  var KEYS = ['thr1', 'tyt1', 'tdt2', 'rqt1', 'mob1', 'tool1', 'web1', 'api1', 'sql1', 'aqa1'];
  // только сам прогресс: решено / ошибки / ответ показан / найденные баги. Черновики в редакторах и т.п. — локально
  var FIELDS = ['s', 'e', 'r', 'f', 'sev', 'ty', 'hl', 'hits', 'cu', 'fa'];
  var LS = window.localStorage, rawSet = LS.setItem.bind(LS), quiet = false;

  function auth() { try { var a = JSON.parse(LS.getItem('itpunk-rm-auth') || 'null'); return a && a.e && a.t ? a : null; } catch (e) { return null; } }
  function jget(k) { try { return JSON.parse(LS.getItem(k) || 'null'); } catch (e) { return null; } }
  function num(k) { return +(LS.getItem(k) || 0); }
  function empty(st) { return !st || FIELDS.every(function (f) { var v = st[f]; return v == null || v === 0 || (typeof v === 'object' && !Object.keys(v).length); }); }
  function pick(st) { var o = {}; FIELDS.forEach(function (f) { if (st && st[f] != null) o[f] = st[f]; }); return o; }

  // объединяем два прогресса: словари — по ключам, числа — большее, остальное — с той стороны, что новее
  function union(a, b, bNewer) {
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      var o = {}, k;
      for (k in a) o[k] = a[k];
      for (k in b) o[k] = k in o ? union(o[k], b[k], bNewer) : b[k];
      return o;
    }
    if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
    if (a == null) return b;
    if (b == null) return a;
    return bNewer ? b : a;
  }
  // l, r: {p: прогресс, at: время последнего изменения, z: время сброса}
  function merge(l, r) {
    if (!r) return l;
    if (r.z > l.at) return r;          // на другом устройстве прогресс сбросили позже, чем здесь что-то решали
    if (l.z > r.at) return l;
    return {p: union(l.p, r.p, r.at > l.at), at: Math.max(l.at, r.at), z: Math.max(l.z || 0, r.z || 0)};
  }
  function local(k) {
    var st = jget(k), at = num(k + '-at');
    // прогресс, набранный до появления синхронизации, считаем свежим — чтобы он не потерялся
    if (!at && !empty(st)) { at = Date.now(); rawSet(k + '-at', String(at)); }
    return {p: pick(st), at: at, z: num(k + '-z')};
  }
  function writeLocal(k, m) {
    var st = jget(k) || {};
    FIELDS.forEach(function (f) { if (m.p[f] != null) st[f] = m.p[f]; else if (f !== 'fa') delete st[f]; });
    quiet = true;
    try { rawSet(k, JSON.stringify(st)); rawSet(k + '-at', String(m.at)); rawSet(k + '-z', String(m.z || 0)); prev[k] = st; } finally { quiet = false; }
  }
  function remote(doc, k) { var x = doc && doc.q && doc.q['tr:' + k]; if (!x || !x[0]) return null; try { return JSON.parse(x[0]); } catch (e) { return null; } }

  // тренажёр сохранил прогресс — запоминаем время, сброс отмечаем отдельно, отправляем в таблицу
  var prev = {};
  KEYS.forEach(function (k) { prev[k] = jget(k); });
  LS.setItem = function (k, v) {
    if (KEYS.indexOf(k) >= 0 && !(k in prev)) prev[k] = jget(k);
    rawSet(k, v);
    if (quiet || KEYS.indexOf(k) < 0) return;
    var now = Date.now(), st = null;
    try { st = JSON.parse(v); } catch (e) {}
    // сброс — только если прогресс был и стал пустым (пустое сохранение на новом устройстве сбросом не считается)
    if (empty(st) && !empty(prev[k])) rawSet(k + '-z', String(now));
    if (!empty(st) || !empty(prev[k])) rawSet(k + '-at', String(now));
    prev[k] = st;
    dirty[k] = 1; schedule();
  };

  var dirty = {}, timer = null, busy = false;
  function schedule() { clearTimeout(timer); timer = setTimeout(push, 1500); }
  function post(body, keepalive) {
    return fetch(API, {method: 'POST', body: JSON.stringify(body), keepalive: !!keepalive, redirect: 'follow'})
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
  }
  function docFor(keys) {
    var q = {}, now = Date.now();
    keys.forEach(function (k) {
      var l = local(k), j = JSON.stringify(l);
      // ячейка таблицы не резиновая: если запись слишком большая, отправляем только главное — что решено
      if (j.length > 6000) { l.p = {s: l.p.s, f: l.p.f}; j = JSON.stringify(l); }
      q['tr:' + k] = [j, now];
    });
    return {d: {}, q: q};
  }
  // получить прогресс из таблицы, слить со своим, отправить общий результат
  function pull(keys, after) {
    var a = auth(); if (!a || busy) return;
    busy = true;
    post({action: 'sync', email: a.e, token: a.t, p: {d: {}, q: {}}})
      .then(function (r) {
        if (!r || !r.ok) return;
        var changed = [], up = [];
        keys.forEach(function (k) {
          var l = local(k), m = merge(l, remote(r.p, k));
          if (JSON.stringify(m.p) !== JSON.stringify(l.p) || m.z !== l.z) { writeLocal(k, m); changed.push(k); }
          if (JSON.stringify(m) !== JSON.stringify(remote(r.p, k))) up.push(k);
        });
        if (up.length) return post({action: 'sync', email: a.e, token: a.t, p: docFor(up)}).then(function () { return changed; });
        return changed;
      })
      .then(function (changed) { if (changed && changed.length && after) after(changed); })
      .catch(function () { /* нет сети — синхронизируемся в следующий раз */ })
      .then(function () { busy = false; });
  }
  function push(keepalive) {
    var keys = Object.keys(dirty); if (!keys.length) return;
    var a = auth(); if (!a) { dirty = {}; return; }
    if (keepalive === true) { dirty = {}; post({action: 'sync', email: a.e, token: a.t, p: docFor(keys)}, true).catch(function () {}); return; }
    if (busy) { schedule(); return; }
    dirty = {};
    pull(keys);   // перед отправкой подмешиваем то, что могли решить на другом устройстве
  }

  var page = (location.pathname.split('/').pop() || 'index.html').replace('.html', '');
  var ME = document.currentScript && document.currentScript.dataset.key;   // отдельная ссылка (/sql/) говорит ключ сама
  var PAGE_KEY = ME || {theory: 'thr1', types: 'tyt1', design: 'tdt2', req: 'rqt1', mobile: 'mob1', tools: 'tool1', web: 'web1', api: 'api1', sql: 'sql1', aqa: 'aqa1'}[page];
  var keysHere = PAGE_KEY ? [PAGE_KEY] : (page === 'index' || page === '' ? KEYS : []);

  function onChanged() {
    if (PAGE_KEY) {
      // тренажёр читает прогресс при загрузке — перезагружаем один раз, чтобы показать подтянутые задачи
      var f = 'trsync-reload-' + PAGE_KEY, last = +(sessionStorage.getItem(f) || 0);
      if (Date.now() - last > 15000) { sessionStorage.setItem(f, String(Date.now())); location.reload(); }
    } else {
      window.dispatchEvent(new Event('pageshow'));   // главная тренажёров пересчитывает карточки по этому событию
    }
  }
  function start() { if (keysHere.length) pull(keysHere, onChanged); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') start();
    else push(true);
  });
  window.addEventListener('pagehide', function () { push(true); });

  // подпись на главной: где хранится прогресс
  function note() {
    if (PAGE_KEY || (page !== 'index' && page !== '')) return;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n;
    while ((n = walker.nextNode())) {
      if (n.nodeValue.indexOf('Прогресс сохраняется в этом браузере') >= 0) {
        n.nodeValue = n.nodeValue.replace('Прогресс сохраняется в этом браузере.', auth()
          ? 'Прогресс сохраняется на всех твоих устройствах — ты вошёл в роадмап.'
          : 'Прогресс сохраняется в этом браузере. Войди в роадмап — и он будет на всех твоих устройствах.');
        break;
      }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', note); else note();

  window.__trSync = {merge: merge, union: union, local: local, pull: pull, keys: KEYS};
})();
