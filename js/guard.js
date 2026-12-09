/* BuryatGo — местный античит.
   Файл открыт вместе с игрой, это только первая сетка.
   Облако всё равно сверяет числа и при повторе закрывает аккаунт. */
window.BG_GUARD = (function () {
  'use strict';
  const KEY = 'buryatgo_ac_v1';
  let trustPremium = false;
  let trustModules = false;
  let trustBuzzy = 0;

  function num(v) { const n = Math.round(+v || 0); return n > 0 ? n : 0; }
  function doneCount(s) {
    const L = (s && s.lessons) || {};
    let n = 0;
    Object.keys(L).forEach(k => { if (L[k] && L[k].done) n++; });
    return n;
  }
  function days(a, b) {
    if (!a || !b || String(a).length < 10 || String(b).length < 10) return 0;
    const pa = String(a).slice(0, 10).split('-').map(Number);
    const pb = String(b).slice(0, 10).split('-').map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
  }
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function owner() {
    try {
      const C = window.BG_CLOUD;
      if (C && C.user && String(C.user() || '').toLowerCase() === 'wistiks') return true;
    } catch (e) {}
    return false;
  }
  function modsOf(s) {
    return Array.isArray(s && s.boughtModules) ? s.boughtModules.filter(x => typeof x === 'string') : [];
  }
  function pack(s) {
    return {
      buzzy: num(s.buzzy), buzzyEarned: num(s.buzzyEarned), xp: num(s.xp),
      xpByDay: s.xpByDay || {}, week: s.week || null,
      lessons: s.lessons || {}, premium: s.premium || null,
      modRewards: s.modRewards || {}, weekBonusDay: s.weekBonusDay || '',
      payId: s._payId || '', strikes: num(s._acStrikes),
      lessonsN: doneCount(s), premiumUntil: (s.premium && s.premium.until) || '',
      mods: modsOf(s)
    };
  }
  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  function write(s) {
    try { localStorage.setItem(KEY, JSON.stringify(pack(s))); } catch (e) {}
  }
  function violations(b, a) {
    const v = [];
    let allow = 900;
    const bFree = !!(b.modRewards && b.modRewards.free3);
    const aFree = !!(a.modRewards && a.modRewards.free3);
    const bAll = !!(b.modRewards && b.modRewards.all15);
    const aAll = !!(a.modRewards && a.modRewards.all15);
    if (aFree && !bFree && a.lessonsN >= 3) allow += 1000;
    if (aAll && !bAll && a.lessonsN >= 15) allow += 50000;
    if (a.weekBonusDay && a.weekBonusDay !== b.weekBonusDay) allow += 1000;
    allow += Math.max(0, trustBuzzy);
    if (a.buzzy - b.buzzy > allow) v.push('буузы');
    if (a.buzzyEarned - b.buzzyEarned > allow) v.push('буузы');
    if (a.xp - b.xp > 40) v.push('опыт');
    if (a.lessonsN - b.lessonsN > 2) v.push('уроки');
    const life = a.premiumUntil === '9999-12-31';
    const wasLife = b.premiumUntil === '9999-12-31';
    if (life && !wasLife && !trustPremium && a.payId === b.payId) v.push('super');
    if (!life && a.premiumUntil && a.premiumUntil > (b.premiumUntil || today())) {
      const base = b.premiumUntil && b.premiumUntil > today() ? b.premiumUntil : today();
      if (days(base, a.premiumUntil) > 21) v.push('срок super');
    }
    const added = (a.mods || []).filter(id => (b.mods || []).indexOf(id) < 0);
    if (added.length && !trustModules) v.push('modules');
    return v;
  }
  function rollback(state, b) {
    state.buzzy = b.buzzy;
    state.buzzyEarned = b.buzzyEarned;
    state.xp = b.xp;
    state.xpByDay = b.xpByDay || {};
    state.week = b.week;
    state.lessons = b.lessons || {};
    state.premium = b.premium || null;
    state.modRewards = b.modRewards || {};
    state.weekBonusDay = b.weekBonusDay || '';
    state.boughtModules = (b.mods || []).slice();
  }

  function screen(state) {
    if (!state || owner()) { if (state) write(state); trustPremium = false; trustModules = false; trustBuzzy = 0; return null; }
    if (state.admin) state.admin = false;
    const now = pack(state);
    const prev = read();
    const grant = trustBuzzy;
    const modsOk = trustModules;
    const premOk = trustPremium;
    trustPremium = false; trustModules = false; trustBuzzy = 0;
    if (!prev) { write(state); return null; }
    const extra = grant;
    trustBuzzy = extra; trustModules = modsOk; trustPremium = premOk;
    const bad = violations(prev, now);
    trustPremium = false; trustModules = false; trustBuzzy = 0;
    if (!bad.length) { write(state); return null; }
    rollback(state, prev);
    const economy = bad.indexOf('буузы') >= 0 || bad.indexOf('опыт') >= 0 || bad.indexOf('уроки') >= 0;
    if (economy) state._acStrikes = (prev.strikes || 0) + 1;
    if ((state._acStrikes || 0) >= 4) state._acBan = 'Античит: ' + bad.join(', ');
    write(state);
    return { bad: bad, ban: state._acBan || '' };
  }

  return {
    screen: screen,
    accept: function (state) { if (state) write(state); trustPremium = false; trustModules = false; trustBuzzy = 0; },
    trustPremium: function () { trustPremium = true; },
    trustModules: function () { trustModules = true; },
    trustGrant: function (n) { trustBuzzy = Math.max(0, Math.round(+n || 0)); },
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} }
  };
})();
