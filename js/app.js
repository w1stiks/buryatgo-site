/* BuryatGo — логика приложения: навигация, уроки, магазин, профиль, лиги, настройки, paywall */
(function () {
  'use strict';
  const APP_VERSION = 'BETA 1.12.31';
  window.BG_APP_VERSION = APP_VERSION;

  // Global lesson swipe-down lock
  (function lockLessonSwipe() {
    let sy = 0;
    document.addEventListener('touchstart', e => {
      if (ui.view !== 'lesson') return;
      sy = e.touches[0].clientY;
    }, { passive: true, capture: true });
    document.addEventListener('touchmove', e => {
      if (ui.view !== 'lesson') return;
      const dy = e.touches[0].clientY - sy;
      const body = document.getElementById('lBody');
      // Block pull-down when at top of lesson
      if (dy > 6 && body && body.scrollTop <= 1) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, { passive: false, capture: true });
  })();

  const D = window.BG_DATA, S = window.BG_STORE, A = window.BG_AUDIO, M = window.BG_MASCOT;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const st = () => S.state;
  const NAME_MAX = 10;
  function clipName(v) { return Array.from(String(v || '').trim()).slice(0, NAME_MAX).join('').trim(); }
  function isHiddenName(v) {
    const n = String(v || '').trim().toLowerCase();
    return n === 'гость' || n === 'guest';
  }
  if (S.state && S.state.name && Array.from(S.state.name).length > NAME_MAX) { S.state.name = clipName(S.state.name); S.save(); }
  const isGuest = () => {
    const s = st();
    if (s.guest) return true;
    const C = window.BG_CLOUD;
    return !!(s.onboarded && (!C || !C.user || !C.user()));
  };

  /* ───────────────── Утилиты ───────────────── */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function shuffle(a, rnd) { rnd = rnd || Math.random; a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  const sample = (a, n) => shuffle(a).slice(0, n);
  const uniq = a => Array.from(new Set(a));
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  function plural(n, f) { const a = Math.abs(n) % 100, b = a % 10; if (a > 10 && a < 20) return f[2]; if (b > 1 && b < 5) return f[1]; if (b === 1) return f[0]; return f[2]; }
  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  function humanDate(k) { const d = S.parseDay(k); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  const norm = s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[.,!?;:«»"—–-]/g, '').replace(/\s+/g, ' ').trim();
  const BZ_IMG = '<img class=bz-img src=assets/images/buuza.png alt=Бууза draggable=false>';
  const GER_SVG = window.BG_ART.yurtSvg('ger-svg');
  const STEPPE_SVG = window.BG_ART.steppe();

  /* Огонёк (анимированное пламя) — замена свечи в окне серии */
  function flameSvg(on, size) {
    size = size || 92;
    return `<svg class="flame ${on ? 'on' : 'off'}" width="${size}" height="${Math.round(size * 1.2)}" viewBox="0 0 100 120" role="img" aria-label="Огонёк">
      <defs><radialGradient id="flG" cx="50%" cy="72%" r="62%"><stop offset="0" stop-color="#FFF3B0"/><stop offset=".45" stop-color="#FFC21A"/><stop offset="1" stop-color="#FF5A00"/></radialGradient></defs>
      <ellipse class="fl-glow" cx="50" cy="110" rx="30" ry="6" fill="rgba(255,110,0,.28)"/>
      <g class="fl-body"><path class="fl-outer" d="M50 6 C62 30 86 44 84 74 C82 98 66 110 50 110 C34 110 18 98 16 74 C15 56 26 46 32 34 C34 48 40 54 46 56 C44 36 42 22 50 6 Z" fill="url(#flG)"/>
      <path class="fl-inner" d="M50 50 C58 64 68 72 66 88 C64 100 57 104 50 104 C43 104 36 100 34 88 C33 78 40 72 44 64 C46 72 49 74 52 74 C50 66 48 58 50 50 Z" fill="#FFF6C8"/></g></svg>`;
  }
  /* Флаг и герб Республики Бурятия (стилизованные SVG) */
  let flagUid = 0;
  function flagSvg(cls) {
    const k = 'rbf' + (++flagUid);
    const w1 = 'M7 5C22 1 34 9 50 5S66 2 70 4V34C62 32 56 37 46 36S22 30 7 35Z';
    const w2 = 'M7 4C20 7 34 1 50 5S64 8 70 5V35C60 38 54 32 44 34S20 38 7 34Z';
    const anim = `<animate attributeName="d" values="${w1};${w2};${w1}" dur="3.6s" repeatCount="indefinite"/>`;
    return `<svg class="rb-flag ${cls || ''}" viewBox="0 0 72 40" role="img" aria-label="Флаг Республики Бурятия">
      <defs><clipPath id="${k}c"><path d="${w1}">${anim}</path></clipPath>
        <linearGradient id="${k}g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".25" stop-color="#fff" stop-opacity=".3"/><stop offset=".45" stop-color="#000" stop-opacity=".12"/><stop offset=".7" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity=".14"/>
          <animateTransform attributeName="gradientTransform" type="translate" values="-.25 0;.25 0;-.25 0" dur="3.6s" repeatCount="indefinite"/></linearGradient>
        <linearGradient id="${k}p" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFE28A"/><stop offset=".5" stop-color="#E0A800"/><stop offset="1" stop-color="#9C7300"/></linearGradient></defs>
      <rect x="2" y="3" width="3.2" height="37" rx="1.6" fill="url(#${k}p)"/><circle cx="3.6" cy="2.9" r="2.6" fill="#F2B705" stroke="#B88A00" stroke-width=".6"/>
      <g clip-path="url(#${k}c)">${window.BG_MASCOT.flagRect(4, 1, 76)}<rect x="4" y="0" width="68" height="40" fill="url(#${k}g)"/></g>
      <path d="${w1}" fill="none" stroke="rgba(0,0,0,.2)" stroke-width=".7">${anim}</path></svg>`;
  }
  function flagPoleSvg() {
    return `<svg class="flag-pole" viewBox="0 0 52 84" aria-hidden="true"><path d="M4 6 V84" stroke="#8B5A2B" stroke-width="3.5" stroke-linecap="round"/><circle cx="4" cy="5" r="3.5" fill="#F2B705"/><g class="wave">${window.BG_MASCOT.flagRect(6, 7, 44)}</g></svg>`;
  }
  function gerbSvg(cls) {
    const M_ = window.BG_MASCOT;
    return `<svg class="rb-gerb ${cls || ''}" viewBox="0 0 100 112" role="img" aria-label="Герб Бурятии">
      <path d="M34 88 Q26 102 30 112 L40 104 L44 92 Z M66 88 Q74 102 70 112 L60 104 L56 92 Z" fill="#74C0FC" stroke="#fff" stroke-width="1.5"/>
      <circle cx="50" cy="50" r="47" fill="#74C0FC" stroke="#F2B705" stroke-width="3"/>
      <circle cx="50" cy="50" r="41" fill="none" stroke="#fff" stroke-width="2.4" stroke-dasharray="6 4"/>
      <clipPath id="gerbClip"><circle cx="50" cy="50" r="36"/></clipPath>
      <g clip-path="url(#gerbClip)"><rect x="0" y="0" width="100" height="100" fill="#0F5BB5"/>
        <path d="M10 74 L28 56 L40 66 L54 50 L68 62 L80 54 L92 66 V100 H10 Z" fill="#2F9E44"/>
        <path d="M54 50 L59 55 L54 54 L49 56 Z M28 56 L32 60 L24 60 Z" fill="#fff"/>
        <rect x="0" y="74" width="100" height="30" fill="#1E6BC6"/>
        <path d="M12 80 q5 -3 10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 M12 87 q5 -3 10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0" stroke="#fff" stroke-opacity=".7" stroke-width="1.8" fill="none"/></g>
      ${M_.soyombo(39, 16, 1.1)}
      <circle cx="50" cy="50" r="36" fill="none" stroke="#F2B705" stroke-width="2.5"/></svg>`;
  }
  /* Фон сцены магазина: облака у солнца и горы за персонажем */
  const CLOUD = '<svg viewBox="0 0 120 50" aria-hidden="true"><path d="M18 44 Q2 44 4 32 Q6 22 20 24 Q22 8 42 10 Q54 0 68 10 Q84 4 90 20 Q110 18 114 32 Q116 44 100 44 Z" fill="#fff"/><path d="M24 36 q8 -6 16 0 M58 32 q8 -7 16 0" stroke="#CFE0F7" stroke-width="3" fill="none" stroke-linecap="round"/></svg>';
  const STAGE_SKY = `<div class="clouds" aria-hidden="true"><div class="cloud c1">${CLOUD}</div><div class="cloud c2">${CLOUD}</div><div class="cloud c3">${CLOUD}</div></div>`;
  const horseState = () => { const s = st(); if (!s.horses || !Array.isArray(s.horses.owned)) s.horses = { owned: [], main: null, freeUsed: false }; if (s.horses.owned.length && !s.horses.freeUsed) s.horses.freeUsed = true; return s.horses; };
  const petsState = () => { const s = st(); if (!s.pets || typeof s.pets.sheep !== 'number' || !isFinite(s.pets.sheep)) s.pets = { sheep: 10, starter: true }; if (!s.pets.starter) { s.pets.starter = true; s.pets.sheep = Math.max(10, s.pets.sheep); S.save(); } s.pets.sheep = Math.max(0, Math.min(D.sheepMax || 13, Math.floor(s.pets.sheep))); return s.pets; };
  const BZI = '<img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false>';
  const stageHorses = () => {
    const hs = horseState();
    if (!S.isPremium()) { const lh = hs.lucky && D.horses.find(h => h.id === hs.lucky); return lh ? [lh] : []; }
    const ids = hs.owned.filter(id => id !== hs.main).concat(hs.owned.indexOf(hs.main) >= 0 ? [hs.main] : []);
    if (hs.lucky && ids.indexOf(hs.lucky) < 0 && ids.length < 3) ids.unshift(hs.lucky);
    return ids.map(id => D.horses.find(h => h.id === id)).filter(Boolean);
  };
  const ownsHorse = () => stageHorses().length > 0;
  const doneUnitCount = () => D.units.filter(u => u.lessons.every(l => ((st().lessons || {})[l.id] || {}).done)).length;
  function grantModuleHorse() {
    if (doneUnitCount() < 3) return null;
    const hs = horseState();
    if (hs.lucky) return null;
    const pick = D.horses[Math.floor(Math.random() * D.horses.length)];
    hs.lucky = pick.id;
    const s = st();
    if (!s.modRewards) s.modRewards = {};
    s.modRewards.horse3 = pick.id;
    S.save();
    return pick;
  }
  /* v1.8.3: дошёл ли игрок до n-го модуля (все уроки предыдущих модулей пройдены) */
  const reachedUnit = (n) => D.units.slice(0, Math.max(0, n - 1)).every(u => u.lessons.every(l => ((st().lessons || {})[l.id] || {}).done));
  const stageScene = (compact) => {
    const s = st();
    if (!s.nyInstalled) s.nyInstalled = {};
    const ny = {
      garland: !!s.nyInstalled.ny_garland,
      tree: !!s.nyInstalled.ny_tree,
      treeIndoor: !!s.nyInstalled.ny_tree_indoor,
      horse: !!s.nyInstalled.ny_horse,
      dog: !!s.nyInstalled.ny_dog
    };
    return `<div class="scene" aria-hidden="true">${window.BG_ART.scene({ compact: !!compact, horses: stageHorses(), sheep: petsState().sheep, kennel: !!(s.dog && s.dog.house), ny })}</div>`;
  };

  if (D.words && D.words.buuza) D.words.buuza.emoji = BZ_IMG;
  D.units.forEach(u => { if (u.icon === '\u{1F95F}' || u.icon === '🥟') u.icon = BZ_IMG; });
  /* v1.10: свои записи голоса. Файлы лежат в www/audio/ и называются по коду слова (amar.m4a, sain.mp3...).
     Если записи нет — слово озвучивает синтезатор, как раньше. */
  const normWord = s => String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е').replace(/[!?.,…«»"“”:;—–-]/g, ' ').replace(/\s+/g, ' ').trim();
  const WORD_BY_TEXT = {};
  Object.keys(D.words || {}).forEach(id => { const w = D.words[id]; w._id = id; const k = normWord(w.bu); if (k && !WORD_BY_TEXT[k]) WORD_BY_TEXT[k] = id; });
  /* Сначала пробуем audio/<код>.m4a, потом .mp3, потом синтезатор. Отсутствующие файлы запоминаются. */
  function audioFor(id) {
    if (!id || !A.hasFile) return null;
    const k = String(id).toLowerCase().replace(/^audio\//, '').replace(/\.(m4a|mp3)$/, '');
    return A.hasFile(k) ? 'audio/' + k + '.m4a' : null;
  }
  const audioOf = w => (w && A.fileFor ? A.fileFor(w.bu) : null);
  /* Phrase audio map: normalized text -> filename */
  const PHRASE_AUDIO = {
    'амар мэндэ сэсэг': 'p01_amar_mende_seseg',
    'баяртай бато': 'p02_bayartay_bato',
    'сайн байна гүт': 'p03_sayn_bayna_gut',
    'һайн баярлаа': 'p04_hayn_bayarlaa',
    'минии нэрэ бато': 'p05_minii_nere_bato',
    'тиимэ би сэсэг': 'p06_tiime_bi_seseg',
    'хөхэ тэнгэри': 'p07_hohe_tengeri',
    'улаан шара ногоон': 'p08_ulaan_shara_nogoon',
    'сагаан һара': 'p09_sagaan_hara',
    'минии эжы': 'p10_minii_ezhy',
    'минии аба': 'p11_minii_aba',
    'минии гэр бүлэ': 'p12_minii_ger_bule',
    'би сай уунаб': 'p13_bi_say_uunab',
    'бууза амтатай': 'p14_buuza_amtatay',
    'байгал далай': 'p15_baygal_dalay',
    'минии морин': 'p16_minii_morin',
    'һайн нохой': 'p17_hayn_nohoy',
    'минии хонин': 'p18_minii_honin',
    'минии дэгэл': 'p19_minii_degel',
    'шэнэ малгай': 'p20_shene_malgay',
    'минии гэр': 'p21_minii_ger',
    'минии толгой': 'p22_minii_tolgoy',
    'хоёр нюдэн': 'p23_hoyor_nyuden',
    'хоёр гар': 'p24_hoyor_gar',
    'ута үһэн': 'p25_uta_uhen',
    'хүйтэн үбэл': 'p26_huyten_ubel',
    'халуун зун': 'p27_haluun_zun',
    'сахаһан орожо байна': 'p28_sahan_orozho_bayna',
    'бороо орожо байна': 'p29_boroo_orozho_bayna',
    'би ябанаб': 'p30_bi_yabanab',
    'бато унтана': 'p31_bato_untana',
    'би ном уншанаб': 'p32_bi_nom_unshanab',
    'минии багша': 'p33_minii_bagsha',
    'би һургуулида ябанаб': 'p34_bi_hurguulida_yabanab',
    'шэнэ ном': 'p35_shene_nom',
    'минии дэбтэр': 'p36_minii_debter',
    'сагаан һараар': 'p37_sagaan_haraar',
    'һайн дуун': 'p38_hayn_duun',
    'һайн наадан': 'p39_hayn_naadan',
    'нэгэн хоёр гурбан': 'p40_negen_hoyor_gurban',
    'табан бууза': 'p41_taban_buuza',
    'нэгэн үдэр': 'p42_negen_uder',
    'гурбан жэл': 'p43_gurban_zhel',
    'байгал нуур': 'p44_baygal_nuur',
    'ольхон арал': 'p45_olhon_aral',
    'томо загаһан': 'p46_tomo_zagahan',
    'нуурай эрэ': 'p47_nuuray_ere',
    'би сайд дуратай': 'p48_bi_sayd_duratay',
    'эхэ баяшалан': 'p49_ehe_bayashalan',
    'ухаатай хүбүүн': 'p50_uhaatay_hubuun',
    'зоригтой бато': 'p51_zorigtoy_bato',
    'хото руу ябанаб': 'p52_hoto_ruu_yabanab',
    'урта зам': 'p53_urta_zam',
    'шэнэ гүүр': 'p54_shene_guur',
    'тэргэнэй буудал': 'p55_tergenay_buudal',
    'нуурай эрье': 'p47_nuuray_ere',
    'эхэ баясхалан': 'p49_ehe_bayashalan',
    'тэргэнай буудал': 'p55_tergenay_buudal',
    'амар мэндэ': 'p56_amar_mende',
    'сайн байна': 'p57_sayn_bayna',
    'баярлаа': 'p58_bayarlaa',
    'һайн': 'p59_hayn',
    'баяртай': 'p60_bayartay'
  };
  function speakPhrase(words) {
    if (!words || !words.length) return;
    const text = words.join(' ');
    const file = A.fileFor ? A.fileFor(text) : null;
    if (!file) { console.warn('Нет озвучки для фразы:', text); return; }
    speak(text, false, file);
  }
  const leagueAcc = n => n.replace(/ая$/, 'ую');
  const leaguePrep = n => n.replace(/ая$/, 'ой');
  /* v1.11: наполненность пиал (чай/молоко). false — пиала пустая после обряда */
  const cupsState = () => { const s = st(); if (!s.cups || typeof s.cups !== 'object') s.cups = {}; return s.cups; };
  const isCupEmpty = id => cupsState()[id] === false;
  M.cupEmpty = id => id === 'buuza_plate' ? (st().buuz || 0) <= 0 : isCupEmpty(id);
  const LIFETIME_UNTIL = '9999-12-31';
  const isLifetime = p => !!(p && (p.plan === 'lifetime' || p.until === LIFETIME_UNTIL));
  const premUntil = p => isLifetime(p) ? 'навсегда' : 'до ' + humanDate(p.until);

  /* ───────────────── Нативный мост Android ───────────────── */
  function bridge(fn) {
    const args = Array.prototype.slice.call(arguments, 1);
    try { if (window.AndroidBridge && typeof window.AndroidBridge[fn] === 'function') return window.AndroidBridge[fn].apply(window.AndroidBridge, args); } catch (e) { console.warn('bridge', fn, e); }
    return undefined;
  }
  const native = bridge('isNative') === true;
  /* iOS-сборка (Capacitor): плагины доступны через window.Capacitor.Plugins */
  const capPlugin = name => (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins) ? window.Capacitor.Plugins[name] : null;

  /* ───────────────── Звук, вибрация, озвучка ───────────────── */
  const SFX_GROUP = { click: 'sfxClick', pop: 'sfxClick', popper: 'sfxClick', correct: 'sfxCorrect', complete: 'sfxCorrect', coin: 'sfxCorrect', streak: 'sfxCorrect', wrong: 'sfxWrong' };
  function sfx(n) { if (st().settings[SFX_GROUP[n]] !== false) A.play(n); }
  function haptic(kind) {
    if (!st().settings.haptics) return;
    if (native) { bridge('haptic', kind); return; }
    const hp = capPlugin('Haptics');
    if (hp) {
      try { if (kind === 'error' || kind === 'success') hp.notification({ type: kind === 'error' ? 'ERROR' : 'SUCCESS' }); else hp.impact({ style: 'LIGHT' }); } catch (e) {}
      return;
    }
    if (navigator.vibrate) { try { navigator.vibrate(kind === 'error' ? [30, 40, 30] : kind === 'success' ? [15, 30, 25] : 8); } catch (e) {} }
  }
  /* Текст на экране не меняется; синтезатор получает фонетическую запись («Баяртай» → «Баяртэ»). */
  const PRON_RULES = Object.keys(D.pron || {}).map(k => ({
    re: new RegExp('(^|[^а-яёөүһ])(' + k + ')(?=$|[^а-яёөүһ])', 'giu'),
    to: D.pron[k]
  }));
  function pronounce(text) {
    let t = String(text == null ? '' : text);
    PRON_RULES.forEach(r => {
      t = t.replace(r.re, (m, pre, w) => pre + (w[0] !== w[0].toLowerCase() ? r.to[0].toUpperCase() + r.to.slice(1) : r.to));
    });
    return t;
  }
  function speak(text, slow, audio, onEnded, vol) {
    if (!st().settings.tts) { if (typeof onEnded === 'function') setTimeout(onEnded, 0); return; }
    const cfg = st().settings;
    const kids = ageOf() === 'kids';
    let file = Array.isArray(audio) ? audio[0] : audio;
    if (!file && A.fileFor) file = A.fileFor(text);
    const base = (cfg.ttsRate === 0.85 ? 0.92 : (cfg.ttsRate || 0.92)) * (kids && file ? 1.12 : 1);
    if (!file && A.isBuryat && A.isBuryat(text)) {
      console.warn('Нет озвучки для фразы:', text);
      if (typeof onEnded === 'function') setTimeout(onEnded, 0);
      return;
    }
    A.speak(file ? String(text || '') : pronounce(text), base * (slow ? 0.75 : 1), file || null, cfg.voice || '', onEnded, vol);
  }

  /* ───────────────── Тосты, конфетти, модалки ───────────────── */
  let toastTimer = null;
  function toast(msg, ms) {
    const t = $('#toast');
    t.innerHTML = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms || 2200);
  }

  let confettiRun = 0;
  function confetti() {
    const c = $('#confetti');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = c.clientWidth, H = c.clientHeight;
    c.width = W * dpr; c.height = H * dpr;
    const x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = ['#58CC02', '#1CB0F6', '#FFC800', '#FF4B4B', '#CE82FF', '#FF9600'];
    const P = [];
    for (let i = 0; i < 110; i++) P.push({ x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35, vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 13 - 4,
      w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[i % colors.length] });
    const id = ++confettiRun, t0 = performance.now();
    function frame(t) {
      if (id !== confettiRun) return;
      const el = t - t0;
      x.clearRect(0, 0, W, H);
      P.forEach(p => {
        p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.globalAlpha = Math.max(0, 1 - el / 2600);
        x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore();
      });
      if (el < 2600) requestAnimationFrame(frame); else x.clearRect(0, 0, W, H);
    }
    requestAnimationFrame(frame);
  }

  let modalOpts = null;
  function openModal(html, opts) {
    opts = opts || {};
    modalOpts = opts;
    const o = $('#overlay');
    o.className = 'overlay show' + (opts.full ? ' full' : '');
    o.innerHTML = (opts.full ? '' : '<div class="backdrop"></div>') + '<div class="modal' + (opts.center ? ' center' : '') + '">' + html + '</div>';
    const bd = $('.backdrop', o);
    if (bd) bd.addEventListener('click', () => { if (!(modalOpts && modalOpts.locked)) closeModal(); });
    return $('.modal', o);
  }
  function closeModal() {
    const o = $('#overlay');
    o.className = 'overlay'; o.innerHTML = '';
    const cb = modalOpts && modalOpts.onClose;
    modalOpts = null;
    if (cb) cb();
  }
  const modalOpen = () => $('#overlay').classList.contains('show');

  function confirmBox(o) {
    const m = openModal(`<div class="big-emo">${o.emoji || '🤔'}</div><h2>${o.title}</h2><p>${o.text || ''}</p>
      <div class="stack"><button class="btn ${o.okClass || ''}" data-ok>${o.ok || 'Да'}</button>
      <button class="btn ghost dark" data-cancel>${o.cancel || 'Отмена'}</button></div>`, { center: true });
    $('[data-ok]', m).onclick = () => { closeModal(); if (o.onOk) o.onOk(); };
    $('[data-cancel]', m).onclick = () => { closeModal(); if (o.onCancel) o.onCancel(); };
  }

  function bump(id) { const e = document.getElementById(id); if (e) { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); } }
  const mini = () => M.svg(st().equip, { cls: 'static' });

  /* ───────────────── Навигация ───────────────── */
  const ui = { loc: 'home', riding: false, rideHorse: null, ritual: false, tab: 'home', view: 'home', shopSlot: 'hat', lesson: null, lbTimer: null, onbStep: 0, onbName: '', onbGoal: 20, onbHero: 'bato', nyPlaying: false };

  function setChrome(top, tabs) {
    $('#topbar').classList.toggle('hidden', !top);
    $('#tabbar').classList.toggle('hidden', !tabs);
    $('#screen').classList.toggle('full', !tabs);
  }
  function syncFs() {
    const phone = window.matchMedia('(hover: none), (pointer: coarse), (max-width: 900px)').matches;
    const on = !!document.fullscreenElement || (!!ui.shopFold && ui.view === 'profile' && phone);
    document.body.classList.toggle('fs-on', on);
  }
  function applyShopFold(askTurn) {
    const on = ui.view === 'profile' && !!ui.shopFold;
    document.body.classList.toggle('shop-fold', on);
    syncFs();
    const o = screen.orientation;
    const phone = window.matchMedia('(max-width: 900px), (hover: none), (pointer: coarse)').matches;
    if (on && phone && askTurn) {
      const turn = () => { if (o && o.lock) o.lock('landscape').catch(() => {}); };
      const el = document.documentElement;
      if (el.requestFullscreen) el.requestFullscreen().then(turn).catch(turn);
      else turn();
    } else if (!on) {
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
      if (o && o.unlock) { try { o.unlock(); } catch (e) {} }
      syncFs();
    }
  }
  function go(view) {
    ui.view = view;
    if (['home', 'shop', 'leagues', 'profile'].indexOf(view) >= 0) ui.tab = view;
    render(true);
  }
  function render(askTurn) {
    if (ui.lbTimer) { clearInterval(ui.lbTimer); ui.lbTimer = null; }
    if (ui.clkTimer) { clearInterval(ui.clkTimer); ui.clkTimer = null; }
    const scr = $('#screen');
    scr.scrollTop = 0;
    document.body.dataset.view = ui.view;
    applyShopFold(!!askTurn);
    $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === ui.tab));
    switch (ui.view) {
      case 'home': setChrome(true, true); renderHome(scr); break;
      case 'shop': setChrome(true, true); renderShop(scr); break;
      case 'profile': setChrome(true, true); renderProfile(scr); break;
      case 'leagues': setChrome(true, true); renderLeagues(scr); break;
      case 'settings': setChrome(false, true); renderSettings(scr); break;
      case 'developer': setChrome(false, true); renderDeveloper(scr); break;
      case 'onboarding': setChrome(false, false); renderOnboarding(scr); break;
      case 'lesson': setChrome(false, false); renderLessonShell(scr); break;
      default: ui.view = 'home'; setChrome(true, true); renderHome(scr);
    }
    renderTop();
  }

  function renderTop() {
    const s = st();
    const active = s.lastActive === S.today();
    const prem = S.isPremium();
    $('#topbar').innerHTML = `
      <span class="ver-badge" title="Версия">${APP_VERSION}</span>
      <button class="stat-chip chip-streak ${active ? '' : 'off'}" id="tStreak"><span class="ic">🔥</span><span>${s.streak}</span></button>
      <button class="stat-chip chip-buzzy" id="tBuzzy"><span class="ic"><img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false></span><span>${fmt(s.buzzy)}</span></button>
      <button class="stat-chip chip-xp" id="tXp"><span class="ic">⚡</span><span>${fmt(s.xp)}</span></button>
      <button class="stat-chip chip-super" id="tSuper">${prem ? ('SUPER ✓' + (isLifetime(s.premium) ? '' : ' · ' + Math.max(0, S.diffDays(S.today(), s.premium.until)) + ' дн.')) : 'SUPER'}</button>
      ${isOwner() ? '<button class="stat-chip" id="tAdmin" style="background:#FFD700;color:#111;font-weight:900">⚙️</button>' : ''}`;
    $('#tStreak').onclick = () => streakModal();
    $('#tBuzzy').onclick = () => go('shop');
    $('#tXp').onclick = () => go('profile');
    $('#tSuper').onclick = () => (prem ? go('settings') : openPaywall());
    const adm = $('#tAdmin');
    if (adm) adm.onclick = () => { ui.prevView = ui.view; ui.devAuth = true; go('developer'); };
  }

  /* ───────────────── Главная / карта ───────────────── */
  function lessonState(gi) {
    const unit = D.lessonIndex[gi].unit, lesson = D.lessonIndex[gi].lesson;
    const rec = st().lessons[lesson.id];
    const done = !!(rec && rec.done);
    const lessons = st().lessons || {};
    let open = true, blockedAt = -1;
    for (let i = 0; i < gi; i++) {
      if (!((lessons[D.lessonIndex[i].lesson.id] || {}).done)) { open = false; blockedAt = i; break; }
    }
    return { done, open, blockedAt, premiumLocked: !hasModule(unit), times: rec ? rec.times : 0 };
  }
  function currentGi() {
    for (let i = 0; i < D.lessonIndex.length; i++) { const x = lessonState(i); if (!x.done && x.open) return i; }
    return -1;
  }
  function ring(p, color) {
    const r = 24, c = 2 * Math.PI * r, v = Math.min(1, p);
    return `<svg class="ring" viewBox="0 0 56 56"><circle cx="28" cy="28" r="${r}" stroke="#E5E5E5" stroke-width="7" fill="none"/>
      <circle cx="28" cy="28" r="${r}" stroke="${color}" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}"
      stroke-dashoffset="${(c * (1 - v)).toFixed(1)}" transform="rotate(-90 28 28)"/>
      <text x="28" y="33" text-anchor="middle" font-size="14" font-weight="900" fill="#3C3C3C" font-family="sans-serif">${v >= 1 ? '✓' : Math.round(v * 100) + '%'}</text></svg>`;
  }

  function hasModule(unit) {
    if (!unit || !(unit.superOnly || unit.premium)) return true;
    if (S.isPremium()) return true;
    const s = st();
    return Array.isArray(s.boughtModules) && s.boughtModules.indexOf(unit.id) >= 0;
  }
  function dayMods() {
    const s = st();
    const today = S.today();
    if (!s.dayMods || s.dayMods.day !== today || !Array.isArray(s.dayMods.ids)) s.dayMods = { day: today, ids: [] };
    return s.dayMods;
  }
  function moduleAllowedToday(unit) {
    if (S.isPremium()) return true;
    const bought = Array.isArray(st().boughtModules) && st().boughtModules.indexOf(unit.id) >= 0;
    if (bought) return true;
    const d = dayMods();
    if (d.ids.indexOf(unit.id) >= 0) return true;
    const done = unit.lessons.every(l => ((st().lessons || {})[l.id] || {}).done);
    if (done) return true;
    return d.ids.length < 3;
  }
  function markModuleToday(unit) {
    if (S.isPremium()) return;
    const done = unit.lessons.every(l => ((st().lessons || {})[l.id] || {}).done);
    if (done) return;
    const d = dayMods();
    if (d.ids.indexOf(unit.id) < 0) { d.ids.push(unit.id); S.save(); }
  }
  const NODE_ORN = `<svg class="node-svg" viewBox="0 0 64 64" aria-hidden="true"><g fill="#fff">${[0,60,120,180,240,300].map(a => `<g transform="rotate(${a} 32 32)"><rect x="30.4" y="8" width="3.2" height="18" rx="1.6"/><path d="M32 15l-5.5-3.6 1.5 4.6zM32 15l5.5-3.6-1.5 4.6z"/></g>`).join('')}<circle cx="32" cy="32" r="4.2"/></g></svg>`;
  const NODE_FLAKE = `<svg class="node-svg" viewBox="0 0 64 64" aria-hidden="true"><g fill="#fff">${[0,60,120,180,240,300].map(a => `<g transform="rotate(${a} 32 32)"><rect x="30.3" y="7" width="3.4" height="20" rx="1.6"/><path d="M32 14l-6-4 1.6 5.2zM32 14l6-4-1.6 5.2zM32 22l-7-3.2 2 5.4zM32 22l7-3.2-2 5.4z"/></g>`).join('')}<circle cx="32" cy="32" r="3.4"/></g></svg>`;
  const NODE_LOCK = `<svg class="node-svg" viewBox="0 0 64 64" aria-hidden="true"><rect x="16" y="28" width="32" height="24" rx="6" fill="#D7E6F6" stroke="#7E9BBF" stroke-width="3"/><path d="M24 28 V22 a8 8 0 0 1 16 0 V28" fill="none" stroke="#7E9BBF" stroke-width="3"/><circle cx="32" cy="40" r="3" fill="#5C7FA6"/></svg>`;

  function renderHome(scr) {
    const s = st();
    const today = S.todayXp(), goal = s.settings.dailyGoal;
    const cur = currentGi();
    const offsets = [0, 52, 84, 40, -18, -64, -30, 22];
    let gi = 0, html = '';
    D.units.forEach((u, ui_) => {
      const locked = !hasModule(u);
      const buy = locked ? `<button type="button" class="mod-buy" data-buyu="${u.id}">Купить этот модуль · ${fmt(D.prices.module)} ₽</button>` : '';
      html += `${u.superOnly && (ui_ === 0 || !D.units[ui_ - 1].superOnly) ? `<div class="super-divider"><span>Модули для Суперпользователей</span><small>Можно открыть все в Super или купить один за ${fmt(D.prices.module)} ₽</small></div>` : ''}<section class="unit ${ui_ % 2 ? 'unit-r' : 'unit-l'}${u.superOnly ? ' super-unit' : ''}" style="--uc:${u.color};--us:${u.shade}"><div class="unit-head">
        <div><div class="u-t">Модуль ${ui_ + 1}${u.superOnly ? ' · SUPER' : ''}</div><div class="u-n">${esc(u.title)}</div><div class="u-s">${esc(u.subtitle)}</div></div>
        <div class="u-ic">${u.icon}</div></div>
        ${buy}
        <div class="path">`;
      u.lessons.forEach((l, li) => {
        const x = lessonState(gi);
        const isCur = gi === cur;
        let cls = '', style = '', icon = NODE_FLAKE;
        if (!x.open) { cls = 'locked'; icon = NODE_LOCK; }
        else if (x.premiumLocked) { cls = 'premium-lock'; icon = '👑'; }
        else if (x.done) { cls = 'done'; icon = NODE_ORN; }
        else { cls = 'open'; style = `background:var(--uc);box-shadow:0 7px 0 var(--us)`; icon = NODE_FLAKE; }
        html += `<div class="node-wrap" style="margin-left:${offsets[gi % offsets.length]}px">
          ${isCur && !x.premiumLocked ? '<div class="start-bubble">Старт</div><div class="node-current-ring"></div>' : ''}
          <button class="node ${cls}" data-gi="${gi}" style="${style}" aria-label="${esc(l.title)}">${icon}${x.done ? `<span class="crown">×${x.times}</span>` : ''}</button>
          <div class="node-label">${esc(l.title)}</div></div>`;
        gi++;
      });
      if (ui_ === 0) html += `<div class="map-mascot" id="mapMascot" style="left:6px;top:232px">${M.svg(s.equip, { mood: 'happy' })}</div>${dogHtml('map')}`;
      html += '</div></section>';
    });
    const pct = goal ? Math.max(0, Math.min(100, Math.round(today / goal * 100))) : 0;
    scr.innerHTML = `<div class="view">
      <div class="today-bar" aria-label="Сегодня">
        <span>Сегодня</span>
        <b>${today} / ${goal} XP</b>
        <i style="width:${pct}%"></i>
        <em>${dayMods().ids.length}/3</em>
      </div>
      ${html}
      <button type="button" class="rb-banner rb-mini" id="rbCard">${gerbSvg()}<div class="rb-t"><b>Буряад Республика</b><span>Буряад хэлэн - манай баялиг</span></div>${flagSvg('waving')}</button>
      <div class="steppe">${STEPPE_SVG}</div>
      <div class="info-plate" role="note"><span class="ip-ic">📣</span><p>В скором времени ожидается обновление приложений. Следите за нами в <b>Telegram</b> или MAX</p></div></div>`;
    $$('.node', scr).forEach(b => { b.onclick = () => openLessonStart(+b.dataset.gi); });
    const mm = $('#mapMascot', scr);
    if (mm) mm.onclick = () => mascotTap(mm, mm.parentElement, null);
    const mdw = $('.dog-wrap.map', scr); if (mdw) mdw.onclick = e => { e.stopPropagation(); dogTap(mdw, null); };
    $$('[data-pw]', scr).forEach(b => { b.onclick = () => openPaywall(); });
    $$('[data-buyu]', scr).forEach(b => { b.onclick = e => { e.stopPropagation(); openModuleOffer(b.getAttribute('data-buyu')); }; });
    const curEl = $('.node-current-ring', scr);
    if (curEl && cur > 1) setTimeout(() => curEl.parentElement.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120);
  }

  function openLessonStart(gi) {
    const x = lessonState(gi);
    const unit = D.lessonIndex[gi].unit, lesson = D.lessonIndex[gi].lesson;
    if (x.premiumLocked) { openModuleOffer(unit.id); return; }
    if (!x.open) {
      const prev = x.blockedAt >= 0 ? D.lessonIndex[x.blockedAt] : null;
      toast(prev && prev.unit !== unit ? '🔒 Сначала пройдите предыдущий модуль' : '🔒 Сначала пройдите предыдущий урок');
      haptic('error');
      return;
    }
    if (!moduleAllowedToday(unit)) { dayLimitModal(); return; }
    const words = lesson.words.map(w => `<span style="display:inline-block;border:2px solid var(--line);border-radius:10px;padding:4px 9px;margin:3px;font-weight:800">${D.words[w].emoji} ${esc(D.words[w].bu)}</span>`).join('');
    const m = openModal(`<div class="big-emo">${unit.icon}</div><h2>${esc(lesson.title)}</h2>
      <p>${esc(unit.title)} · урок ${unit.lessons.indexOf(lesson) + 1} из ${unit.lessons.length}</p>
      <div style="text-align:center;margin:-6px 0 16px">${words}</div>
      <p style="margin-bottom:14px">${x.done ? 'Повторение: +5 XP · +4 <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false>' : 'Награда: +10 XP · +10 <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false>'}</p>
      <div class="stack"><button class="btn" id="goLesson" style="background:${unit.color};box-shadow:0 4px 0 ${unit.shade}">${x.done ? 'Повторить' : 'Начать'}</button></div>`);
    $('#goLesson', m).onclick = () => { closeModal(); startLesson(gi); };
  }

  /* ───────────────── Движок урока ───────────────── */
  function wordPoolFor(unit, lesson) {
    let p = uniq(unit.lessons.reduce((a, l) => a.concat(l.words), []).concat(lesson.review));
    if (p.length < 4) p = uniq(p.concat(D.units[0].lessons.reduce((a, l) => a.concat(l.words), [])));
    return p;
  }
  function optionsFor(w, pool, n) {
    const ru = D.words[w].ru;
    return shuffle([w].concat(sample(pool.filter(x => x !== w && D.words[x].ru !== ru), n - 1)));
  }
  function buildQueue(unit, lesson) {
    const pool = wordPoolFor(unit, lesson);
    const age = ageOf();
    if (age === 'kids') return kidsQueue(lesson, pool);
    // std removed
    const first = !((st().lessons[lesson.id] || {}).done);
    const q = [];
    lesson.words.forEach(w => {
      if (first || !st().words[w]) q.push({ type: 'intro', w });
      q.push({ type: 'choose_ru', w, opts: optionsFor(w, pool, 4) });
    });
    const mid = [];
    sample(lesson.words, Math.min(2, lesson.words.length)).forEach(w => mid.push({ type: 'listen', w, opts: optionsFor(w, pool, 4) }));
    sample(lesson.words, Math.min(2, lesson.words.length)).forEach(w => mid.push({ type: 'speak', w }));
    sample(lesson.words, Math.min(3, lesson.words.length)).forEach(w => mid.push({ type: 'choose_bu', w, opts: optionsFor(w, pool, 3) }));
    sample(lesson.review, Math.min(2, lesson.review.length)).forEach(w => mid.push({ type: 'choose_ru', w, opts: optionsFor(w, pool, 4) }));
    shuffle(mid).forEach(e => q.push(e));
    lesson.phrases.forEach((p, i) => q.push({ type: 'build', phrase: p, dir: i % 2 === 0 ? 'bu2ru' : 'ru2bu' }));
    const mp = uniq(lesson.words.concat(lesson.review));
    if (mp.length >= 3) q.push({ type: 'match', pairs: sample(mp, Math.min(5, mp.length)) });
    return q;
  }

  function startLesson(gi, resume) {
    const x = lessonState(gi);
    const unit = D.lessonIndex[gi].unit, lesson = D.lessonIndex[gi].lesson;
    if (!x.open) { toast('🔒 Сначала пройдите предыдущие модули'); haptic('error'); return; }
    if (x.premiumLocked) { openModuleOffer(unit.id); return; }
    if (!moduleAllowedToday(unit)) { dayLimitModal(); return; }
    markModuleToday(unit);
    if (resume && resume.queue && resume.queue.length) {
      ui.lesson = { age: ageOf(), gi, unit, lesson, queue: resume.queue, done: resume.done || 0, mistakes: resume.mistakes || 0, combo: 0, maxCombo: resume.maxCombo || 0, answered: resume.answered || 0, correct: resume.correct || 0, startedAt: Date.now(),
        cur: null, ready: false, answer: null, checked: false, evaluate: null, finished: false, onContinue: null };
    } else {
      ui.lesson = { age: ageOf(), gi, unit, lesson, queue: buildQueue(unit, lesson), done: 0, mistakes: 0, combo: 0, maxCombo: 0, answered: 0, correct: 0, startedAt: Date.now(),
        cur: null, ready: false, answer: null, checked: false, evaluate: null, finished: false, onContinue: null };
    }
    saveLesson();
    if (window.BG_SPEECH && ui.lesson.queue.some(function (e) { return e.type === 'speak'; })) {
      window.BG_SPEECH.ensureModel().catch(function () {});
    }
    go('lesson');
    nextExercise();
  }

  function renderLessonShell(scr) {
    scr.innerHTML = `<div class="lesson view age-${ageOf()}" style="position:relative">
      <div class="lesson-top"><button class="x-btn" id="lQuit" aria-label="Выйти">✕</button><div class="progress"><i id="lProg"></i></div><div class="combo" id="lCombo"></div></div>
      <div class="lesson-body" id="lBody"></div>
      <div class="lesson-foot" id="lFoot"></div>
      <div class="sheet" id="lSheet"></div></div>`;
    $('#lQuit').onclick = quitLesson;
    // Hard block any swipe-down in lesson (prevents skip button reveal)
    const lesson = $('.lesson', scr);
    if (lesson) {
      let sy = 0;
      const block = e => {
        if (e.touches && e.touches.length) {
          const dy = e.touches[0].clientY - sy;
          if (dy > 8) e.preventDefault();
        }
      };
      lesson.addEventListener('touchstart', e => { sy = e.touches[0].clientY; }, { passive: true });
      lesson.addEventListener('touchmove', block, { passive: false });
      lesson.addEventListener('touchend', () => { sy = 0; }, { passive: true });
    }
  }

  function quitLesson() {
    confirmBox({ emoji: '😢', title: 'Подождите, не уходите!', text: 'Если выйдете сейчас, прогресс этого урока пропадёт.',
      ok: 'Продолжить урок', cancel: 'Выйти', onCancel: () => { ui.lesson = null; clearLesson(); go('home'); } });
  }
  function saveLesson() {
    try {
      const L = ui.lesson;
      if (L && !L.finished && L.queue) {
        const rest = L.cur ? [L.cur].concat(L.queue) : L.queue.slice();
        localStorage.setItem('bg_lesson', JSON.stringify({ gi: L.gi, done: Math.max(0, L.done - (L.cur ? 1 : 0)), queue: rest, mistakes: L.mistakes, answered: L.answered, correct: L.correct, maxCombo: L.maxCombo }));
      } else localStorage.removeItem('bg_lesson');
    } catch (e) {}
  }
  function clearLesson() { try { localStorage.removeItem('bg_lesson'); } catch (e) {} }
  function resumeLesson() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('bg_lesson') || 'null'); } catch (e) {}
    if (!saved || saved.gi == null || !saved.queue || !saved.queue.length) return;
    const x = lessonState(saved.gi);
    if (!x.open || x.done) { clearLesson(); return; }
    openModal(`<div class="modal-body" style="text-align:center">
      <h2>Незаконченный урок</h2>
      <p style="color:#B8D4FF">Вы вышли из урока. Продолжить с того же места?</p>
      <div class="stack" style="margin-top:12px">
        <button class="btn" id="resYes">Продолжить урок</button>
        <button class="btn ghost" id="resNo">Начать заново</button>
      </div>
    </div>`, { locked: true });
    $('#resYes').onclick = () => { closeModal(); startLesson(saved.gi, saved); };
    $('#resNo').onclick = () => { closeModal(); clearLesson(); };
  }

  function updateProgress() {
    const L = ui.lesson, p = $('#lProg');
    if (!p) return;
    const total = L.done + L.queue.length + (L.cur ? 1 : 0);
    p.style.width = (total ? (L.done / total) * 100 : 100) + '%';
  }
  function updateCombo() {
    const L = ui.lesson, c = $('#lCombo');
    if (!c) return;
    c.textContent = L.combo >= 2 ? '🔥' + L.combo : '';
    if (L.combo >= 2) bump('lCombo');
  }
  function setReady(b) { ui.lesson.ready = b; const c = $('#lCheck'); if (c) c.disabled = !b; }

  function nextExercise() {
    const L = ui.lesson;
    if (!L) return;
    L.cur = L.queue.shift() || null;
    if (!L.cur) { updateProgress(); setTimeout(finishLesson, 250); return; }
    L.checked = false; L.ready = false; L.answer = null; L.evaluate = null;
    L.done++;
    saveLesson();
    updateProgress();
    renderExercise();
  }

  function renderExercise() {
    const L = ui.lesson, ex = L.cur, body = $('#lBody'), foot = $('#lFoot');
    body.style.pointerEvents = '';
    body.scrollTop = 0;
    foot.innerHTML = '<button class="btn" id="lCheck" data-silent disabled>Проверить</button>';
    body.innerHTML = '<div class="ex-anim" id="exRoot"></div>';
    const R = { intro: exIntro, choose_ru: exChooseRu, listen: exListen, choose_bu: exChooseBu, speak: exSpeak, build: exBuild, match: exMatch, k_intro: exKidsIntro, k_pick: exKidsPick, k_match: exKidsMatch }[ex.type];
    R(ex, $('#exRoot'), foot);
    if (L.age === 'std') stdHint(ex, $('#exRoot'));
    $('#lCheck').onclick = onCheck;
  }

  function onCheck() {
    const L = ui.lesson;
    if (!L || !L.cur) return;
    if (L.cur.type === 'intro' || L.cur.type === 'k_intro') { L.done++; sfx('pop'); nextExercise(); return; }
    if (!L.ready || L.checked || !L.evaluate) return;
    doCheck();
  }

  function requeue(ex) { const c = Object.assign({}, ex); if (c.opts) c.opts = shuffle(c.opts); return c; }

  function doCheck() {
    const L = ui.lesson;
    const r = L.evaluate();
    L.checked = true; L.answered++;
    $('#lBody').style.pointerEvents = 'none';
    if (r.ok) {
      L.correct++; L.combo++; L.maxCombo = Math.max(L.maxCombo, L.combo); L.done++;
      sfx('correct'); haptic('success');
      if (r.onOk) r.onOk();
    } else {
      L.mistakes++; L.combo = 0;
      L.queue.push(requeue(L.cur));
      sfx('wrong'); haptic('error');
    }
    if (r.mark) r.mark(r.ok);
    updateCombo();
    showSheet(r.ok, r);
  }

  const PRAISE = ['Отлично!', 'Правильно!', 'Супер!', 'Молодец!', 'Һайн! Хорошо!', 'Так держать!'];
  function showSheet(ok, r) {
    const L = ui.lesson, sh = $('#lSheet');
    if (L && L.age === 'kids') return kidsSheet(ok, r);
    if (L && L.age === 'std' && ok && L.cur && L.cur.w && L.cur.type !== 'listen') setTimeout(() => speak(L.cur.w.bu, false, audioOf(L.cur.w)), 260);
    const combo = ok && L.combo >= 3 ? `<div style="font-size:14px;font-weight:800;color:var(--orange)">🔥 ${L.combo} правильных подряд</div>` : '';
    const bodyTxt = ok ? (r.okText ? esc(r.okText) : '') : (r.correctText ? 'Правильный ответ: <b>' + esc(r.correctText) + '</b>' : '');
    sh.className = 'sheet ' + (ok ? 'good' : 'wrong');
    sh.innerHTML = `<div class="s-head"><div class="s-ic">${ok ? '✅' : '❌'}</div><div>${ok ? PRAISE[Math.floor(Math.random() * PRAISE.length)] : 'Ошибка'}${combo}</div></div>
      <div class="s-body">${bodyTxt}</div>
      <button class="btn ${ok ? '' : 'wrongbtn'}" id="sNext">Продолжить</button>`;
    void sh.offsetWidth;
    sh.classList.add('show');
    $('#sNext').onclick = () => { sh.classList.remove('show'); nextExercise(); };
  }

  function sayLocked() {
    if (A && A.playing && A.playing()) { toast('Ещё идёт звук'); return true; }
    return false;
  }
  function bindSay(root, text, audio) {
    const say = $('[data-say]', root), slow = $('[data-slow]', root);
    const anim = b => { b.classList.remove('playing'); void b.offsetWidth; b.classList.add('playing'); };
    if (say) say.onclick = () => { if (sayLocked()) return; anim(say); speak(text, false, audio); };
    if (slow) slow.onclick = () => { if (sayLocked()) return; anim(slow); speak(text, true, audio); };
  }

  function bindChoice(root, sel, correctId, info, onPick) {
    const L = ui.lesson;
    $$(sel, root).forEach(b => {
      b.onclick = () => {
        $$(sel, root).forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
        L.answer = b.dataset.id;
        setReady(true);
        if (onPick) onPick(b.dataset.id);
      };
    });
    L.evaluate = () => {
      const ok = L.answer === correctId;
      return Object.assign({
        ok,
        mark() {
          $$(sel, root).forEach(x => {
            x.classList.remove('sel');
            if (x.dataset.id === correctId) x.classList.add('ok');
            else if (x.dataset.id === L.answer) x.classList.add('bad');
            else x.classList.add('dim');
          });
        }
      }, info());
    };
  }

  function exIntro(ex, root, foot) {
    const w = D.words[ex.w];
    root.innerHTML = `<div class="ex-kind">✨ Новое слово</div><div class="ex-title">Запомните</div>
      <div class="intro-card"><div class="emo">${w.emoji}</div><div class="bu">${esc(w.bu)}</div><div class="ru">${esc(w.ru)}</div>
      ${pronounce(w.bu) !== w.bu ? `<div class="pron-hint">🔊 Звучит как «${esc(pronounce(w.bu))}»</div>` : ''}
      ${w.note ? `<div class="note">💡 ${esc(w.note)}</div>` : ''}
      <div style="display:flex;gap:12px;justify-content:center;margin-top:18px">
        <button class="spk" data-silent data-say aria-label="Прослушать">🔊</button>
        <button class="spk" data-silent data-slow aria-label="Медленно" style="background:#fff;border:2px solid var(--line);box-shadow:0 3px 0 var(--line)">🐢</button></div></div>`;
    bindSay(root, w.bu, audioOf(w));
    setTimeout(() => speak(w.bu, false, audioOf(w)), 350);
    const b = $('#lCheck', foot);
    b.disabled = false; b.textContent = 'Продолжить';
    ui.lesson.ready = true;
  }

  function exChooseRu(ex, root) {
    const w = D.words[ex.w];
    root.innerHTML = `<div class="ex-kind">🧩 Выберите перевод</div><div class="ex-title">Что это значит?</div>
      <div class="speech"><div class="mini-m">${mini()}</div><div class="bubble"><button class="spk" data-silent data-say>🔊</button><span>${esc(w.bu)}</span></div></div>
      <div class="grid2">${ex.opts.map(id => { const o = D.words[id]; return `<button class="card-opt" data-id="${id}"><span class="emo">${o.emoji}</span><span>${esc(o.ru)}</span></button>`; }).join('')}</div>`;
    bindSay(root, w.bu, audioOf(w));
    setTimeout(() => speak(w.bu, false, audioOf(w)), 300);
    bindChoice(root, '.card-opt', ex.w, () => ({ correctText: w.ru, okText: w.bu + ' — ' + w.ru }));
  }

  function exListen(ex, root, foot) {
    const w = D.words[ex.w];
    root.innerHTML = `<div class="ex-kind">🎧 Аудирование</div><div class="ex-title">Что вы услышали?</div>
      <div class="listen-btns"><button class="big-spk" data-silent data-say aria-label="Прослушать">🔊</button><button class="big-spk slow" data-silent data-slow aria-label="Медленно">🐢</button></div>
      <div class="grid2">${ex.opts.map(id => { const o = D.words[id]; return `<button class="card-opt" data-id="${id}"><span class="emo">${o.emoji}</span><span>${esc(o.ru)}</span></button>`; }).join('')}</div>`;
    bindSay(root, w.bu, audioOf(w));
    setTimeout(() => speak(w.bu, false, audioOf(w)), 350);
    bindChoice(root, '.card-opt', ex.w, () => ({ correctText: w.bu + ' — ' + w.ru, okText: w.bu + ' — ' + w.ru }));
    foot.insertAdjacentHTML('afterbegin', '<button class="btn ghost dark skip" id="lSkip">Не могу слушать</button>');
    $('#lSkip', foot).onclick = () => { if (ui.lesson.checked) return; ui.lesson.done++; nextExercise(); };
  }

  function exChooseBu(ex, root) {
    const w = D.words[ex.w];
    root.innerHTML = `<div class="ex-kind">💬 Выберите ответ</div><div class="ex-title">Как сказать «${esc(w.ru)}» ${w.emoji}?</div>
      <div class="list-opt">${ex.opts.map((id, i) => `<button class="row-opt" data-id="${id}"><span class="num">${i + 1}</span><span>${esc(D.words[id].bu)}</span></button>`).join('')}</div>`;
    bindChoice(root, '.row-opt', ex.w, () => ({ correctText: w.bu, okText: w.bu + ' — ' + w.ru }),
      id => speak(D.words[id].bu, false, audioOf(D.words[id])));
  }

  function exSpeak(ex, root, foot) {
    const w = D.words[ex.w];
    const SP = window.BG_SPEECH;
    root.innerHTML = `<div class="ex-kind">🎤 Произнесите</div>
      <div class="ex-title">Скажите по-бурятски: <b>${esc(w.bu)}</b> ${w.emoji}</div>
      <div style="text-align:center;margin:18px 0;color:#B8D4FF">${esc(w.ru)}</div>
      <div style="text-align:center">
        <button class="btn blue" id="micBtn" style="font-size:18px;padding:14px 28px">🎤 Произнести</button>
        <div id="recStatus" style="margin-top:12px;min-height:24px;color:#8FB3E8"></div>
        <div id="recResult" style="margin-top:8px;font-weight:700"></div>
      </div>`;
    const btn = $('#micBtn', root);
    const status = $('#recStatus', root);
    const result = $('#recResult', root);
    let busy = false;

    btn.onclick = async () => {
      if (busy || ui.lesson.checked) return;
      busy = true;
      btn.disabled = true;
      status.textContent = 'Слушаю... говорите';
      result.textContent = '';
      try {
        if (!SP || !SP.recognize) throw new Error('Распознавание не загрузилось');
        const text = await SP.recognize(3200);
        const ok = SP.isSimilar(text, w.bu);
        result.textContent = text ? ('Услышал: «' + text + '»') : 'Ничего не услышал';
        status.textContent = ok ? 'Похоже правильно' : 'Не похоже. Скажите ещё раз или пропустите';
        result.style.color = ok ? '#7DFFB3' : '#FFB4B4';
        setReady(true);
        ui.lesson.answer = { text, ok };
      } catch (e) {
        status.textContent = (SP && SP.humanError) ? SP.humanError(e) : 'Не получилось записать';
        console.warn(e);
      } finally {
        busy = false;
        btn.disabled = false;
      }
    };

    status.textContent = 'Скачиваю распознавание (один раз)...';
    if (SP && SP.ensureModel) {
      SP.ensureModel().then(function () {
        if (!busy) status.textContent = 'Нажмите кнопку и скажите слово';
      }).catch(function () {
        if (!busy) status.textContent = 'Не скачалась модель. Нужен интернет';
      });
    }

    // Кнопка «Проверить» станет активной после попытки
    ui.lesson.evaluate = () => {
      const ans = ui.lesson.answer || {};
      const ok = !!ans.ok;
      return {
        ok,
        correctText: w.bu,
        okText: w.bu + ' — ' + w.ru,
        mark(good) { /* можно подсветить кнопку */ }
      };
    };

    // Сразу разрешаем пропуск, если модель не загрузится
    foot.insertAdjacentHTML('afterbegin', '<button class="btn ghost dark skip" id="lSkipSpeak">Пропустить</button>');
    $('#lSkipSpeak', foot).onclick = () => { if (ui.lesson.checked) return; ui.lesson.done++; nextExercise(); };
  }

  function exBuild(ex, root) {
    const L = ui.lesson, p = ex.phrase;
    const toRu = ex.dir === 'bu2ru';
    const src = toRu ? p.bu : p.ru, tgt = toRu ? p.ru : p.bu, lang = toRu ? 'ru' : 'bu';
    const tnorm = tgt.map(norm);
    const pool = wordPoolFor(L.unit, L.lesson);
    const distract = uniq(shuffle(pool).reduce((a, id) => a.concat(D.words[id][lang].split(/\s+/)), [])
      .map(t => t.replace(/[.,!?]/g, '')).filter(t => t && tnorm.indexOf(norm(t)) < 0)).slice(0, 2);
    const tiles = shuffle(tgt.concat(distract)).map(t => ({ t }));
    const srcText = src.join(' '), tgtText = tgt.join(' ');
    root.innerHTML = `<div class="ex-kind">🧱 Конструктор фраз</div><div class="ex-title">${toRu ? 'Переведите на русский' : 'Переведите на бурятский'}</div>
      <div class="speech"><div class="mini-m">${mini()}</div><div class="bubble">${toRu ? '<button class="spk" data-silent data-say>🔊</button>' : ''}<span>${esc(srcText)}</span></div></div>
      <div class="answer-area" id="ans"></div>
      <div class="bank" id="bank">${tiles.map((o, i) => `<button class="tile" data-i="${i}">${esc(o.t)}</button>`).join('')}</div>`;
    if (toRu) { bindSay(root, srcText); setTimeout(() => speakPhrase(src), 300); }
    const ans = $('#ans', root), bank = $('#bank', root);
    const chosen = [];
    function draw() {
      ans.innerHTML = chosen.map(i => `<button class="tile" data-i="${i}">${esc(tiles[i].t)}</button>`).join('');
      $$('.tile', bank).forEach(b => b.classList.toggle('ghost', chosen.indexOf(+b.dataset.i) >= 0));
      $$('.tile', ans).forEach(b => { b.onclick = () => { const k = chosen.indexOf(+b.dataset.i); if (k >= 0) chosen.splice(k, 1); draw(); }; });
      setReady(chosen.length > 0);
    }
    $$('.tile', bank).forEach(b => {
      b.onclick = () => {
        const i = +b.dataset.i;
        if (chosen.indexOf(i) >= 0) return;
        chosen.push(i);
        if (lang === 'bu') speak(tiles[i].t);
        draw();
      };
    });
    L.evaluate = () => {
      const given = chosen.map(i => tiles[i].t).join(' ');
      const ok = norm(given) === norm(tgtText);
      return {
        ok, correctText: tgtText,
        okText: toRu ? srcText + ' — ' + tgtText : tgtText + ' — ' + srcText,
        mark(good) { $$('.tile', ans).forEach(t => t.classList.add(good ? 'ok' : 'bad')); },
        onOk() { if (!toRu) setTimeout(() => speak(tgtText), 200); }
      };
    };
  }

  function exMatch(ex, root, foot) {
    const L = ui.lesson, ids = ex.pairs;
    const left = shuffle(ids), right = shuffle(ids);
    root.innerHTML = `<div class="ex-kind">🔗 Пары</div><div class="ex-title">Соедините пары слов</div>
      <div class="match-grid">${left.map((id, i) => `<button class="row-opt" data-side="l" data-id="${id}">${esc(D.words[id].bu)}</button><button class="row-opt" data-side="r" data-id="${right[i]}">${D.words[right[i]].emoji} ${esc(D.words[right[i]].ru)}</button>`).join('')}</div>`;
    $('#lCheck', foot).textContent = 'Найдите все пары';
    let selL = null, selR = null, matched = 0, busy = false;
    $$('.row-opt', root).forEach(b => {
      b.onclick = () => {
        if (busy || b.classList.contains('done')) return;
        const side = b.dataset.side;
        $$(`.row-opt[data-side="${side}"]`, root).forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
        if (side === 'l') { selL = b; speak(D.words[b.dataset.id].bu, false, audioOf(D.words[b.dataset.id])); } else selR = b;
        if (!selL || !selR) return;
        const a = selL, c = selR; selL = null; selR = null;
        a.classList.remove('sel'); c.classList.remove('sel');
        if (a.dataset.id === c.dataset.id) {
          a.classList.add('ok'); c.classList.add('ok');
          sfx('pop'); haptic('light');
          setTimeout(() => { a.classList.add('done'); c.classList.add('done'); }, 300);
          matched++;
          if (matched === ids.length) {
            setTimeout(() => {
              L.evaluate = () => ({ ok: true, okText: 'Все пары найдены!' });
              L.ready = true;
              doCheck();
            }, 450);
          }
        } else {
          a.classList.add('bad'); c.classList.add('bad');
          L.mistakes++; L.combo = 0; updateCombo();
          sfx('wrong'); haptic('error');
          busy = true;
          setTimeout(() => { a.classList.remove('bad'); c.classList.remove('bad'); busy = false; }, 550);
        }
      };
    });
  }

  function finishLesson() {
    const L = ui.lesson, s = st();
    if (!L || L.finished) return;
    if (L.startedAt && Date.now() - L.startedAt < 4000) {
      toast('Слишком быстро. Античит не засчитал урок');
      return;
    }
    clearLesson();
    const rec = s.lessons[L.lesson.id] || { done: false, times: 0, best: 0 };
    const first = !rec.done;
    const acc = L.answered ? Math.round((L.correct / L.answered) * 100) : 100;
    const perfect = L.mistakes === 0;
    let xp = first ? 10 : 5;
    if (perfect) xp += 5;
    if (L.maxCombo >= 5) xp += 3;
    const beforeToday = S.todayXp();
    const streakGrew = S.bumpStreak();
    /* v1.12: «Неделя огня» — каждые 7 дней без пропусков = +1000 Бууз */
    if (streakGrew && s.streak > 0 && s.streak % 7 === 0 && s.weekBonusDay !== S.today()) {
      s.weekBonusDay = S.today(); s.buzzy += D.weekStreakBonus; s.buzzyEarned += D.weekStreakBonus; S.save();
      setTimeout(() => { toast('🔥 Неделя огня! ' + s.streak + ' дней без пропусков — бонус +' + D.weekStreakBonus + ' ' + BZI); confetti(); }, 1600);
    }
    let bz = first ? 10 : 4;
    if (perfect) bz += 5;
    const streakBonus = streakGrew ? Math.min(s.streak, 10) * 2 : 0;
    bz += streakBonus;
    const prem = S.isPremium();
    if (prem) bz *= 2;
    S.addXp(xp);
    s.buzzy += bz; s.buzzyEarned += bz;
    rec.done = true; rec.times++; rec.best = Math.max(rec.best, acc); rec.last = S.today();
    s.lessons[L.lesson.id] = rec;
    L.lesson.words.forEach(w => { s.words[w] = (s.words[w] || 0) + 1; });
    // Module completion rewards
    const doneUnits = doneUnitCount();
    if (!s.modRewards) s.modRewards = {};
    if (doneUnits >= 3 && !s.modRewards.free3) {
      s.modRewards.free3 = true;
      s.buzzy += 1000; s.buzzyEarned += 1000;
      setTimeout(() => { toast('🎉 3 модуля пройдены! +1 000 Бууз'); confetti(); }, 2000);
    }
    const horseGift = grantModuleHorse();
    if (horseGift) setTimeout(() => { toast('🐎 За 3 модуля вам достался конь: ' + horseGift.name + '!'); confetti(); }, 2800);
    if (doneUnits >= 15 && !s.modRewards.all15) {
      s.modRewards.all15 = true;
      s.buzzy += 50000; s.buzzyEarned += 50000;
      setTimeout(() => { toast('🏆 Все 15 модулей! +50 000 Бууз'); confetti(); }, 2500);
    }
    s.stats.lessons++; s.stats.answers += L.answered; s.stats.correct += L.correct;
    if (perfect) s.stats.perfect++;
    const goal = s.settings.dailyGoal;
    const goalHit = beforeToday < goal && S.todayXp() >= goal;
    S.save();
    L.finished = true;
    renderResult({ xp, bz, acc, perfect, streakGrew, streakBonus, goalHit, first, prem, combo: L.maxCombo });
  }

  function renderResult(res) {
    const L = ui.lesson, scr = $('#screen');
    const extras = [];
    if (res.perfect) extras.push('🎯 Без ошибок: +5 XP, +5 <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false>');
    if (res.combo >= 5) extras.push('🔥 Комбо ×' + res.combo + ': +3 XP');
    if (res.streakBonus) extras.push('📅 Бонус за серию: +' + res.streakBonus + ' <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false>');
    if (res.prem) extras.push('👑 Super: Буузы ×2');
    scr.innerHTML = `<div class="view result">
      <div class="r-m jump">${M.svg(st().equip, { mood: 'happy', cls: 'wave' })}</div>
      <h1>${res.perfect ? 'Идеально! 🎯' : 'Урок пройден!'}</h1>
      <div class="muted" style="font-weight:800">${esc(L.lesson.title)} · ${esc(L.unit.title)}</div>
      <div class="r-stats">
        <div class="r-stat" style="border-color:#FFC800"><div class="h" style="background:#FFC800">Опыт</div><div class="v" style="color:#E0A800">⚡ ${res.xp}</div></div>
        <div class="r-stat" style="border-color:#FF9600"><div class="h" style="background:#FF9600">Буузы</div><div class="v" style="color:#E08600"><img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false> ${res.bz}</div></div>
        <div class="r-stat" style="border-color:#58CC02"><div class="h" style="background:#58CC02">Точность</div><div class="v" style="color:#46A302">🎯 ${res.acc}%</div></div>
      </div>
      ${extras.length ? `<div style="margin:-12px 0 24px;font-weight:800;color:var(--muted);font-size:14px;line-height:1.8">${extras.join('<br>')}</div>` : ''}
      <button class="btn" id="rNext">Продолжить</button></div>`;
    sfx('complete'); haptic('success');
    setTimeout(confetti, 150);
    L.onContinue = () => {
      const lessonId = L.lesson.id;
      ui.lesson = null;
      const s2 = st();
      if (s2.tutorial && s2.tutorial.on && !s2.tutorial.lesson) {
        s2.tutorial.lesson = true; s2.tutorial.step = 1; S.save();
        go('home');
        setTimeout(tutorialModal, 400);
        return;
      }
      go('home');
      if (st().lobby) setTimeout(openLobby, 500);
      const chain = [];
      if (res.streakGrew) chain.push(cb => streakModal(cb, true));
      if (res.goalHit) chain.push(cb => goalModal(cb));
      if (res.first && lessonId === 'u1l3' && !S.isPremium()) chain.push(cb => { openPaywall(); cb(); });
      const run = i => { if (i < chain.length) chain[i](() => run(i + 1)); else checkAchievements(); };
      run(0);
    };
    $('#rNext').onclick = () => L.onContinue();
  }

  function weekRow() {
    const s = st(), start = S.dayKey(S.weekStart()), today = S.today();
    let h = '<div style="display:flex;justify-content:space-between;gap:4px;margin:0 0 18px">';
    for (let i = 0; i < 7; i++) {
      const k = S.addDays(start, i), on = (s.xpByDay[k] || 0) > 0, isT = k === today;
      h += `<div style="flex:1;text-align:center"><div style="font-size:12px;font-weight:900;color:${isT ? 'var(--orange)' : '#AFAFAF'}">${WD[S.parseDay(k).getDay()]}</div>
        <div style="margin:4px auto 0;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:17px;background:${on ? 'var(--orange)' : 'var(--line)'};color:#fff">${on ? '🔥' : ''}</div></div>`;
    }
    return h + '</div>';
  }

  function streakModal(onClose, celebrate) {
    const s = st();
    if (celebrate) { sfx('streak'); haptic('success'); }
    const active = s.lastActive === S.today();
    const m = openModal(`<div class="big-emo flame-wrap">${flameSvg(active)}</div>
      <h2 style="font-size:44px;color:var(--orange);margin:0">${s.streak}</h2>
      <p>${plural(s.streak, ['день', 'дня', 'дней'])} подряд! ${active ? 'Сегодня вы уже позанимались — возвращайтесь завтра.' : 'Пройдите урок сегодня, чтобы продлить серию.'}</p>
      ${weekRow()}
      ${weekBonusHtml()}
      <p style="font-size:14px;margin-top:-6px">🧊 Заморозок: ${s.freezes} · Рекорд: ${s.bestStreak}</p>
      <button class="btn gold" data-ok>${celebrate ? 'Так держать!' : 'Понятно'}</button>`, { center: true, onClose });
    $('[data-ok]', m).onclick = () => closeModal();
  }

  function goalModal(onClose) {
    const s = st();
    const m = openModal(`<div class="big-emo">🎯</div><h2>Дневная цель выполнена!</h2>
      <p>${S.todayXp()} XP из ${s.settings.dailyGoal}. Бато вами гордится!</p>
      <button class="btn" data-ok>Ура!</button>`, { center: true, onClose });
    sfx('coin'); confetti();
    $('[data-ok]', m).onclick = () => closeModal();
  }

  function checkAchievements() {
    const s = st(), got = [];
    D.achievements.forEach(a => {
      if (s.unlockedAchievements.indexOf(a.id) < 0 && a.metric(s) >= a.goal) {
        s.unlockedAchievements.push(a.id);
        s.buzzy += 20; s.buzzyEarned += 20;
        got.push(a);
      }
    });
    if (!got.length) return;
    S.save();
    renderTop();
    got.forEach((a, i) => setTimeout(() => { toast(a.icon + ' Достижение «' + a.title + '»! +20 <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false>', 2600); sfx('coin'); bump('tBuzzy'); }, i * 2800 + 400));
  }

  /* ───────────────── Магазин персонажа ───────────────── */

  const HAND_ICONS = {
    axe: `<svg viewBox="0 0 64 64" width="64" height="64"><rect x="28" y="20" width="8" height="36" rx="2" fill="#8B4513"/><path d="M20 16 L36 16 L40 24 L32 28 L24 24 Z" fill="#C0C0C0" stroke="#888" stroke-width="1"/><path d="M22 18 L34 18 L36 22 L30 24 L24 22 Z" fill="#E0E0E0"/></svg>`
  };
  const NY_ICONS = {
    ny_garland: `<svg viewBox="0 0 64 64" width="64" height="64"><path d="M8 20 Q32 8 56 20" stroke="#FFD43B" stroke-width="2" fill="none"/><circle cx="16" cy="22" r="4" fill="#FF4B4B"/><circle cx="28" cy="16" r="4" fill="#FFD43B"/><circle cx="40" cy="18" r="4" fill="#1CB0F6"/><circle cx="52" cy="22" r="4" fill="#58CC02"/><circle cx="16" cy="22" r="6" fill="#FF4B4B" opacity=".3"/><circle cx="28" cy="16" r="6" fill="#FFD43B" opacity=".3"/><circle cx="40" cy="18" r="6" fill="#1CB0F6" opacity=".3"/><circle cx="52" cy="22" r="6" fill="#58CC02" opacity=".3"/></svg>`,
    ny_tree: `<svg viewBox="0 0 64 64" width="64" height="64"><polygon points="32,8 48,28 40,28 52,44 12,44 24,28 16,28" fill="#2F8F5B"/><rect x="28" y="44" width="8" height="10" fill="#8B4513"/><polygon points="32,4 34,10 28,10" fill="#FF4B4B"/><circle cx="24" cy="32" r="3" fill="#FF4B4B"/><circle cx="40" cy="36" r="3" fill="#FFD43B"/><circle cx="32" cy="40" r="3" fill="#1CB0F6"/><ellipse cx="32" cy="56" rx="14" ry="4" fill="#fff" opacity=".6"/></svg>`,
    ny_garland2: `<svg viewBox="0 0 64 64" width="64" height="64"><path d="M6 32 Q20 20 32 32 Q44 44 58 32" stroke="#FFD43B" stroke-width="3" fill="none"/><circle cx="14" cy="26" r="5" fill="#FF4B4B"/><circle cx="28" cy="38" r="5" fill="#FFD43B"/><circle cx="42" cy="26" r="5" fill="#1CB0F6"/><circle cx="56" cy="34" r="5" fill="#58CC02"/><circle cx="14" cy="26" r="7" fill="#FF4B4B" opacity=".3"/><circle cx="28" cy="38" r="7" fill="#FFD43B" opacity=".3"/></svg>`,
    ny_horse: `<svg viewBox="0 0 64 64" width="64" height="64"><ellipse cx="32" cy="36" rx="18" ry="10" fill="#8B4513"/><circle cx="48" cy="28" r="7" fill="#8B4513"/><rect x="28" y="32" width="20" height="8" fill="#C92A2A"/><path d="M28 32 L32 28 L36 32" fill="#FFD43B"/><circle cx="46" cy="26" r="2" fill="#333"/><path d="M50 22 L52 16 L48 18" stroke="#FFD43B" stroke-width="2" fill="none"/><circle cx="52" cy="15" r="2" fill="#FFD43B"/></svg>`,
    ny_dog: `<svg viewBox="0 0 64 64" width="64" height="64"><ellipse cx="32" cy="40" rx="14" ry="10" fill="#D4A574"/><circle cx="32" cy="26" r="9" fill="#D4A574"/><ellipse cx="24" cy="20" rx="4" ry="6" fill="#D4A574"/><ellipse cx="40" cy="20" rx="4" ry="6" fill="#D4A574"/><circle cx="28" cy="24" r="2" fill="#333"/><circle cx="36" cy="24" r="2" fill="#333"/><ellipse cx="32" cy="30" rx="3" ry="2" fill="#333"/><polygon points="32,10 28,20 36,20" fill="#FF4B4B"/><circle cx="32" cy="8" r="3" fill="#fff"/><rect x="22" y="36" width="20" height="10" rx="3" fill="#C92A2A"/><path d="M26 40 L32 44 L38 40" stroke="#fff" stroke-width="1" fill="none"/></svg>`,
    ny_tree_indoor: `<svg viewBox="0 0 64 64" width="64" height="64"><polygon points="32,6 46,24 40,24 50,40 14,40 24,24 18,24" fill="#2F8F5B"/><rect x="28" y="40" width="8" height="8" fill="#8B4513"/><rect x="24" y="48" width="16" height="6" rx="2" fill="#C92A2A"/><polygon points="32,2 34,8 30,8" fill="#FFD43B"/><circle cx="24" cy="30" r="2" fill="#FFD43B"/><circle cx="40" cy="34" r="2" fill="#FFD43B"/><circle cx="32" cy="36" r="2" fill="#FF4B4B"/><rect x="26" y="52" width="4" height="6" fill="#1CB0F6"/><rect x="34" y="52" width="4" height="6" fill="#FF4B4B"/></svg>`
  };
  function itemPreview(it) {
    if (it.id === 'ny_horse') return window.BG_ART.horseSvg(null, 'horse-svg', true);
    if (it.id === 'ny_dog') return window.BG_ART.dogSvg('dog-svg', null, { ny: true });
    if (HAND_ICONS[it.id]) return HAND_ICONS[it.id];
    if (NY_ICONS[it.id]) return NY_ICONS[it.id];
    if (it.dog) return window.BG_ART.dogSvg('dog-svg', null, { [it.slot]: it.id });
    if (it.slot === 'bonus' || it.offer) return `<div class="bonus-icon">${it.icon || '🧊'}</div>`;
    if (it.food) return M.preview('buuza_plate');
    return M.preview(it.id);
  }
  function renderItem(it) {
    const s = st();
    const owned = s.owned.indexOf(it.id) >= 0, eq = it.slot === 'ny' ? !!(s.nyInstalled && s.nyInstalled[it.id]) : s.equip[it.slot] === it.id;
    const wear = it.wear || it.id === 'ny_horse' || it.id === 'ny_dog' || /^Костюм/.test(it.name || '');
    let tag = '';
    if (eq) tag = `<span class="tag">${it.slot === 'ny' ? (wear ? 'Надето' : 'Установлено') : 'Надето'}</span>`;
    else if (owned && !it.consumable) tag = '<span class="tag" style="background:var(--blue)">Есть</span>';
    else if (it.premiumOnly) tag = '<span class="tag super">SUPER</span>';
    const onLabel = it.slot === 'ny' ? (wear ? '✔ Надето' : '✔ Установлено') : '✔ Надето';
    const offLabel = it.slot === 'ny' ? (wear ? 'Надеть' : 'Поставить') : 'Надеть';
    const price = it.consumable ? `<img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false> ${it.price}` : owned ? (eq ? onLabel : offLabel) : `<img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false> ${it.price}`;
    return `<button class="item-card ${eq ? 'equipped' : ''}" data-id="${it.id}">${tag}<div class="pv">${itemPreview(it)}</div><div class="nm">${esc(it.name)}</div><div class="price">${price}</div></button>`;
  }
  function shopMeadowHtml() {
    const s = st();
    const horses = stageHorses();
    const fest = !!(s.nyInstalled && s.nyInstalled.ny_horse);
    const coat = s.horseCoat ? ' coat-on' : '';
    const hs = horses.map((h, i) => `<div class="shop-horse h${i}">${window.BG_ART.horseSvg(h, 'horse-svg' + coat, fest)}</div>`).join('');
    const d = dogState();
    const dog = d ? `<div class="dog-wrap shopd" aria-hidden="true"><div class="dog-turn">${window.BG_ART.dogSvg('dog-svg', null, dogWearOf())}</div><div class="dog-name">${esc(d.name)}</div></div>` : '';
    const cls = 'mascot-stage v4 shop-meadow' + (horses.length ? ' has-horse' : '') + (d ? ' has-dog' : '') + (horses.length > 1 ? ' has-herd' : '');
    return `<div class="${cls}" id="shopStage"><div class="scene" aria-hidden="true">${window.BG_ART.meadow()}</div>${STAGE_SKY}<div class="say" id="say"></div>${hs}<div class="mascot-hold" id="mHold">${M.svg(s.equip, { mood: 'happy', cls: 'wave' })}</div>${dog}</div>`;
  }
  function renderShop(scr) {
    const s = st();
    const park = document.getElementById('app');
    if (snowFx && park && snowFx.parentElement !== park) park.appendChild(snowFx);
    const items = D.items.filter(i => (i.cat || i.slot) === ui.shopSlot && i.slot !== 'datsan' && !(i.quest && s.owned.indexOf(i.id) < 0));
    scr.innerHTML = `<div class="view">
      ${shopMeadowHtml()}
      <div class="shop-rest">
      <div class="wallet">
        <div><span class="big"><img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false></span><div><div class="big" id="wBuzzy">${fmt(s.buzzy)}</div><div class="muted" style="font-size:12px;font-weight:800">Буузы</div></div></div>
        <div><span class="big">🧊</span><div><div class="big">${s.freezes}</div><div class="muted" style="font-size:12px;font-weight:800">Заморозки</div></div></div>
      </div>
      ${S.isPremium()
        ? `<div class="shop-super on"><b>👑 Super уже ваша</b><span>${esc(premUntil(s.premium))}</span></div>`
        : `<button class="shop-super" id="shopSuper" type="button"><b>👑 BuryatGo Super</b><span>Все модули без лимита · <s>${fmt(D.prices.lifetime)} ₽</s> ${fmt(D.prices.sale)} ₽</span></button>`}
      <div class="seg">${D.slots.filter(sl => sl.id !== 'datsan').map(sl => `<button data-slot="${sl.id}" class="${ui.shopSlot === sl.id ? 'on' : ''}">${sl.icon} ${esc(sl.name)}</button>`).join('')}<button data-slot="pets" class="${ui.shopSlot === 'pets' ? 'on' : ''}">🐾 Питомцы</button></div>
      <div class="shop-grid">${ui.shopSlot === 'pets' ? petsGrid() : (ui.shopSlot === 'outfit' ? (function(){
        const cats = { degel: 'Дэгэлы', pants: 'Штаны', vest: 'Жилеты', other: 'Другое' };
        const groups = {};
        items.forEach(it => { const c = it.style === 'degel' ? 'degel' : it.style === 'pants' ? 'pants' : it.style === 'vest' ? 'vest' : 'other'; (groups[c] = groups[c] || []).push(it); });
        let html = '';
        Object.keys(cats).forEach(c => { if (!groups[c]) return; html += '<div class="shop-cat">' + cats[c] + '</div>'; groups[c].forEach(it => { html += renderItem(it); }); });
        return html;
      })() : items.map(it => {
        const owned = s.owned.indexOf(it.id) >= 0, eq = it.slot === 'ny' ? !!(s.nyInstalled && s.nyInstalled[it.id]) : s.equip[it.slot] === it.id;
        const wear = it.wear || it.id === 'ny_horse' || it.id === 'ny_dog';
        let tag = '';
        if (eq) tag = `<span class="tag">${it.slot === 'ny' ? (wear ? 'Надето' : 'Установлено') : 'Надето'}</span>`;
        else if (owned && !it.consumable) tag = '<span class="tag" style="background:var(--blue)">Есть</span>';
        else if (it.premiumOnly) tag = '<span class="tag super">SUPER</span>';
        const onLabel = it.slot === 'ny' ? (wear ? '✔ Надето' : '✔ Установлено') : '✔ Надето';
        const offLabel = it.slot === 'ny' ? (wear ? 'Надеть' : 'Поставить') : 'Надеть';
        const price = it.consumable ? `<img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false> ${it.price}` : owned ? (eq ? onLabel : offLabel) : `<img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false> ${it.price}`;
        const refill = !!(it.cup && owned && isCupEmpty(it.id));
        if (refill) tag = '<span class="tag" style="background:#868E96">Пустая</span>';
        return `<button class="item-card ${eq ? 'equipped' : ''} ${refill ? 'refill' : ''}" data-id="${it.id}" ${refill ? 'data-refill="1"' : ''}>${tag}<div class="pv">${itemPreview(it)}</div><div class="nm">${esc(it.name)}${it.id === 'buuza_plate' && owned ? ' · 🥟' + (s.buuz || 0) : ''}${it.offer ? ' · ' + ((s.offerInv || {})[it.offer] || 0) + ' шт.' : ''}</div><div class="price">${refill ? `🔄 Наполнить ${BZI} ${D.cupRefill}` : price}</div></button>`;
      }).join(''))}</div>
      <p class="disclaimer">Купленное сразу видно здесь: одежда на Бато, наряд на собаке, конь рядом. Двор с юртой — в профиле. Нажмите на Бато — он скажет фразу.</p></div></div>`;
    $$('.seg button', scr).forEach(b => { b.onclick = () => { ui.shopSlot = b.dataset.slot; renderShop(scr); }; });
    const shopSuper = $('#shopSuper', scr);
    if (shopSuper) shopSuper.onclick = () => openPaywall();
    $$('.item-card', scr).forEach(b => { b.onclick = () => b.dataset.refill ? (refillCup(D.itemsById[b.dataset.id]) && refreshShop(true)) : b.dataset.lucky ? luckyModal() : b.dataset.pet ? sheepModal() : b.dataset.horse ? horseModal(b.dataset.horse) : itemModal(b.dataset.id); });
    const hold = $('#mHold', scr);
    if (hold) hold.onclick = () => { if (ui.skating || ui.sheltered === 'yurt') return; mascotTap(hold, $('#shopStage', scr), mascotTalk); };
    $$('[data-dog]', scr).forEach(b => { b.onclick = () => (b.dataset.dog === 'house' ? kennelModal() : dogModal()); });
    $$('[data-coat]', scr).forEach(b => { b.onclick = coatModal; });
  }

  /* ───────── v1.11: обряд брызганья (сэржэм) ─────────
     Бато с полной пиалой чая/молока: поворот к горам → три взмаха рукой с брызгами → пиала пустеет → поворот обратно. */

  /* ───────── v1.15: возраст, теги статусов, боты ───────── */
  const AGES = [
    { id: 'kids', label: 'Детский', tag: 'ДЕТСКИЙ', emoji: '🧸', d: 'Картинки и озвучка — читать не нужно' },
    { id: 'big', label: 'Взрослый', tag: 'ВЗРОСЛЫЙ', emoji: '🎓', d: 'Полный режим: текст, карточки, конструктор фраз' }
  ];
  const ageOf = () => { const a = st().age; return a === 'kids' || a === 'big' ? a : 'big'; };
  const ageInfo = id => AGES.find(a => a.id === id) || AGES[2];
  const isAdmin = () => isOwner() && devRemembered();
  const TAGS = { admin: ['ADMIN', 'tg-admin'], super: ['SUPER', 'tg-super'], kids: ['ДЕТСКИЙ', 'tg-kids'], std: ['Стандарт', 'tg-std'], big: ['ВЗРОСЛЫЙ', 'tg-big'], owner: ['OWNER', 'tg-owner'] };
  function tagHtml(kind, upper) {
    const t = TAGS[kind]; if (!t) return '';
    return `<span class="utag ${t[1]}">${upper ? t[0].toUpperCase() : t[0]}</span>`;
  }
  function tagsFor(o, withAge, upper) {
    let h = '';
    if (o.owner) h += tagHtml('owner');
    if (o.admin) h += tagHtml('admin');
    if (o.premium) h += tagHtml('super');
    if (withAge) {
      const age = o.age === 'kids' ? 'kids' : 'big';
      h += tagHtml(age, upper);
    }
    return h ? `<span class="utags">${h}</span>` : '';
  }
  const isOwner = () => { const C = window.BG_CLOUD; return !!(C && C.user && String(C.user()).toLowerCase() === 'wistiks'); };
  const verifyMark = owner => owner ? '<svg class="verify" viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="12" r="10" fill="#1DA1F2"/><path d="M7 12.5l3 3 7-7" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '';
  const myTags = (withAge, upper) => tagsFor({ owner: isOwner(), admin: isAdmin(), premium: S.isPremium(), age: st().age }, withAge, upper);

  /* Боты лиг: категория выдаётся случайно один раз и навсегда хранится в состоянии (локально + Firebase) */
  const BOT_CATS = ['kids', 'big', 'super'];
  function botCat(name) {
    const s = st();
    if (!s.bots || typeof s.bots !== 'object') s.bots = {};
    let c = s.bots[name];
    if (c === 'std' || BOT_CATS.indexOf(c) < 0) { c = Math.random() < 0.5 ? 'kids' : 'big'; s.bots[name] = c; ui.botsDirty = true; }
    return c;
  }
  const botTag = name => { const c = botCat(name); return `<span class="utags">${c === 'super' ? tagHtml('super') : tagHtml(c, true)}</span>`; };

  function ageButtons(cur) {
    return AGES.map(a => `<button class="age-opt ${cur === a.id ? 'on' : ''}" data-age="${a.id}"><span class="ae">${a.emoji}</span><span class="at"><b>${a.label}</b><small>${a.d}</small></span></button>`).join('');
  }
  function setAge(id) {
    const s = st(); s.age = id; S.save(); sfx('pop'); haptic('success');
    toast(ageInfo(id).emoji + ' Режим уроков: ' + ageInfo(id).tag);
    if (id === 'kids') setTimeout(() => kidsVoice('Привет! Будем учиться вместе!'), 300);
  }
  function ageModal(onDone, locked) {
    const m = openModal(`<h2>Сколько лет ученику?</h2><p>От возраста зависит формат уроков.</p><div class="stack age-list">${ageButtons(st().age)}</div>`, { center: true, locked: !!locked });
    $$('[data-age]', m).forEach(b => { b.onclick = () => { setAge(b.dataset.age); closeModal(); if (onDone) onDone(); }; });
  }

  /* ───────── v1.15: уроки по возрасту ───────── */
  function picOpts(w, pool, n) {
    const seen = [D.words[w].emoji], ru = D.words[w].ru;
    const rest = shuffle(pool.filter(x => x !== w && D.words[x] && D.words[x].ru !== ru)).filter(x => {
      const e = D.words[x].emoji; if (!e || seen.indexOf(e) >= 0) return false; seen.push(e); return true;
    });
    return shuffle([w].concat(rest.slice(0, n - 1)));
  }
  function distinctPics(ids, n) {
    const seen = [], out = [];
    shuffle(ids).forEach(id => { const e = D.words[id] && D.words[id].emoji; if (e && seen.indexOf(e) < 0 && out.length < n) { seen.push(e); out.push(id); } });
    return out;
  }
  function kidsQueue(lesson, pool) {
    const q = [];
    lesson.words.forEach(w => { q.push({ type: 'k_intro', w }); q.push({ type: 'k_pick', w, opts: picOpts(w, pool, 3) }); });
    shuffle(lesson.words.concat(sample(lesson.review, Math.min(2, lesson.review.length)))).forEach(w => q.push({ type: 'k_pick', w, opts: picOpts(w, pool, 4) }));
    const mp = distinctPics(uniq(lesson.words.concat(lesson.review)), 4);
    if (mp.length >= 3) q.push({ type: 'k_match', pairs: mp });
    return q;
  }
  function stdQueue(lesson, pool) {
    const first = !((st().lessons[lesson.id] || {}).done), q = [], mid = [];
    lesson.words.forEach(w => {
      if (first || !st().words[w]) q.push({ type: 'intro', w });
      q.push({ type: 'listen', w, opts: optionsFor(w, pool, 4) });
    });
    lesson.words.forEach(w => mid.push({ type: 'choose_ru', w, opts: optionsFor(w, pool, 4) }));
    sample(lesson.words, Math.min(1, lesson.words.length)).forEach(w => mid.push({ type: 'choose_bu', w, opts: optionsFor(w, pool, 3) }));
    sample(lesson.review, Math.min(2, lesson.review.length)).forEach(w => mid.push({ type: 'listen', w, opts: optionsFor(w, pool, 4) }));
    shuffle(mid).forEach(e => q.push(e));
    if (lesson.phrases[0]) q.push({ type: 'build', phrase: lesson.phrases[0], dir: 'bu2ru' });
    const mp = uniq(lesson.words.concat(lesson.review));
    if (mp.length >= 3) q.push({ type: 'match', pairs: sample(mp, Math.min(4, mp.length)) });
    return q;
  }
  /* Голосовая инструкция, затем (по желанию) слово */

  const KIDS_AUDIO = {
    'Послушай и повтори': 'k_listen_repeat',
    'Послушай и нажми на картинку': 'k_listen_tap',
    'Нажми на звук, а потом на картинку': 'k_sound_then_pic',
    'Молодец!': 'k_molodec',
    'Умница!': 'k_umnica',
    'Отлично!': 'k_otlichno',
    'Здорово!': 'k_zdorovo',
    'Ура! Правильно!': 'k_ura',
    'Ой! Это вот так.': 'k_oy',
    'Привет! Будем учиться вместе!': 'k_hello'
  };
  let kVoiceT = null;
  function kidsVoice(text, then) {
    clearTimeout(kVoiceT);
    const L = ui.lesson;
    if (L && !L.seenInstr) L.seenInstr = {};
    const key = text;
    if (L && L.seenInstr[key]) { if (typeof then === 'function') then(); return; }
    if (L) L.seenInstr[key] = true;
    const id = KIDS_AUDIO[text];
    const audio = id ? audioFor(id) : null;
    const done = () => { if (ui.lesson && typeof then === 'function') then(); };
    speak(text, false, audio, done);
  }
  const kSpk = () => '<button class="k-spk" data-silent data-ksay aria-label="Прослушать">🔊</button>';
  function kBindSay(root, w) { $$('[data-ksay]', root).forEach(b => { b.onclick = e => { e.stopPropagation(); if (sayLocked()) return; clearTimeout(kVoiceT); speak(w.bu, false, audioOf(w)); b.classList.remove('ping'); void b.offsetWidth; b.classList.add('ping'); }; }); }
  function exKidsIntro(ex, root, foot) {
    const w = D.words[ex.w];
    root.innerHTML = `<div class="k-wrap"><div class="k-head">👂</div><button class="k-pic big" data-ksay data-silent>${w.emoji || '🔊'}</button><div class="k-meaning">${esc(w.ru || '')}</div>${kSpk()}</div>`;
    kBindSay(root, w);
    kidsVoice('Послушай и повтори', () => speak(w.bu, false, audioOf(w)));
    const b = $('#lCheck', foot); b.disabled = false; b.innerHTML = '▶'; b.classList.add('k-next');
    ui.lesson.ready = true;
  }
  function exKidsPick(ex, root) {
    const w = D.words[ex.w];
    root.innerHTML = `<div class="k-wrap"><div class="k-head">👂 → 👆</div>${kSpk()}<div class="k-grid n${ex.opts.length}">${ex.opts.map(id => `<button class="card-opt k-pic" data-id="${id}">${D.words[id].emoji}</button>`).join('')}</div></div>`;
    kBindSay(root, w);
    $('#lCheck').innerHTML = '👆';
    kidsVoice('Послушай и нажми на картинку', () => speak(w.bu, false, audioOf(w)));
    bindChoice(root, '.k-pic', ex.w, () => ({ kids: w.emoji, kidsWord: w }), () => setTimeout(() => { const L = ui.lesson; if (L && !L.checked && L.ready) doCheck(); }, 380));
  }
  function exKidsMatch(ex, root, foot) {
    const L = ui.lesson, ids = ex.pairs, left = shuffle(ids), right = shuffle(ids);
    const COL = ['#1CB0F6', '#FF9600', '#CE82FF', '#58CC02', '#FF4B4B'];
    root.innerHTML = `<div class="k-wrap"><div class="k-head">🔊 ↔ 🖼️</div><div class="match-grid k-match">${left.map((id, i) => `<button class="row-opt k-snd" data-side="l" data-id="${id}" style="--c:${COL[i % 5]}">🔊</button><button class="row-opt k-pic2" data-side="r" data-id="${right[i]}">${D.words[right[i]].emoji}</button>`).join('')}</div></div>`;
    $('#lCheck', foot).innerHTML = '🔊 ↔ 🖼️';
    kidsVoice('Нажми на звук, а потом на картинку');
    let selL = null, selR = null, matched = 0, busy = false;
    $$('.row-opt', root).forEach(b => {
      b.onclick = () => {
        if (busy || b.classList.contains('done')) return;
        const side = b.dataset.side;
        $$(`.row-opt[data-side="${side}"]`, root).forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
        if (side === 'l') { selL = b; if (!sayLocked()) { const w = D.words[b.dataset.id]; clearTimeout(kVoiceT); speak(w.bu, false, audioOf(w)); } } else selR = b;
        if (!selL || !selR) return;
        const a = selL, c = selR; selL = selR = null; a.classList.remove('sel'); c.classList.remove('sel');
        if (a.dataset.id === c.dataset.id) {
          a.classList.add('ok'); c.classList.add('ok'); sfx('pop'); haptic('light');
          setTimeout(() => { a.classList.add('done'); c.classList.add('done'); }, 300);
          if (++matched === ids.length) setTimeout(() => { L.evaluate = () => ({ ok: true }); L.ready = true; doCheck(); }, 450);
        } else {
          a.classList.add('bad'); c.classList.add('bad'); L.mistakes++; L.combo = 0; updateCombo(); sfx('wrong'); haptic('error'); busy = true;
          setTimeout(() => { a.classList.remove('bad'); c.classList.remove('bad'); busy = false; }, 550);
        }
      };
    });
  }
  const PRAISE_K = ['Молодец!', 'Умница!', 'Отлично!', 'Здорово!', 'Ура! Правильно!'];
  function kidsSheet(ok, r) {
    const sh = $('#lSheet');
    sh.className = 'sheet k-sheet ' + (ok ? 'good' : 'wrong');
    sh.innerHTML = `<div class="k-res"><span class="k-big">${ok ? '🌟' : '🙈'}</span>${r.kids ? `<span class="k-ans">${r.kids}</span>` : ''}</div><button class="btn ${ok ? '' : 'wrongbtn'} k-next" id="sNext" aria-label="Дальше">▶</button>`;
    void sh.offsetWidth; sh.classList.add('show');
    clearTimeout(kVoiceT);
    const pText = ok ? PRAISE_K[Math.floor(Math.random() * PRAISE_K.length)] : 'Ой! Это вот так.';
    const pId = KIDS_AUDIO[pText];
    const L = ui.lesson;
    speak(pText, false, pId ? audioFor(pId) : null, null, 0.45);
    if (!ok && r.kidsWord) kVoiceT = setTimeout(() => speak(r.kidsWord.bu, false, audioOf(r.kidsWord)), 1300);
    $('#sNext').onclick = () => { sh.classList.remove('show'); nextExercise(); };
  }
  /* Standart: голосовая подсказка — медленно проговаривает слово задания */
  function stdHint(ex, root) {
    const w = ex.w && D.words[ex.w]; if (!w || ex.type === 'intro') return;
    root.insertAdjacentHTML('afterbegin', '<button class="v-hint" data-silent id="vHint">🗣️ Подсказка</button>');
    $('#vHint', root).onclick = e => { e.stopPropagation(); if (sayLocked()) return; speak(w.bu, true, audioOf(w)); };
  }

  /* ───────── v1.15: юрта изнутри и «Шагай наадан» ───────── */
  function tween(ms, fn, ease) {
    const e = ease || (t => 1 - Math.pow(1 - t, 3));
    return new Promise(res => {
      const t0 = performance.now();
      const step = now => { const t = Math.min(1, (now - t0) / ms); fn(e(t), t); if (t < 1) requestAnimationFrame(step); else res(); };
      requestAnimationFrame(step);
    });
  }
  function sleeveOf() {
    const out = D.itemsById[st().equip.outfit] || D.itemsById.tshirt_green || {};
    return { c: out.style === 'vest' ? (out.shirt || '#FBF4E6') : (out.color || '#58CC02'), cuff: out.style === 'degel' ? (out.trim || '#FFD43B') : (out.dark || 'rgba(0,0,0,.18)') };
  }
  function yurtHit(stage, scr) {
    const y = stage.querySelector('.scene-svg .yurt'); if (!y) return;
    const sr = stage.getBoundingClientRect(), r = y.getBoundingClientRect(); if (!r.width) return;
    const b = document.createElement('button'); b.className = 'yurt-hit'; b.setAttribute('aria-label', 'Зайти в юрту');
    b.style.left = (r.left - sr.left) + 'px'; b.style.top = (r.top - sr.top) + 'px';
    b.style.width = r.width + 'px'; b.style.height = (r.height * .82) + 'px';
    b.onclick = e => { e.stopPropagation(); enterYurt(stage); };
    stage.insertBefore(b, stage.firstChild.nextSibling);
  }
  async function enterYurt(stage) {
    if (ui.ritual || ui.riding || ui.skating || ui.sheltered || ui.eating || ui.yurtBusy || ui.loc !== 'home') return;
    const hold = $('#mHold', stage), y = stage.querySelector('.scene-svg .yurt');
    if (!hold || !y) return;
    ui.yurtBusy = true; sfx('pop'); haptic('light');
    const yr = y.getBoundingClientRect();
    hold.classList.add('walk');
    hold.style.transition = 'transform 1s cubic-bezier(.45,.05,.4,1), opacity .5s ease .5s';
    moveTo(hold, yr.left + yr.width * .5, yr.bottom - yr.height * .1, .3);
    hold.style.opacity = '0';
    await wait12(1020);
    ui.loc = 'yurt';
    hold.classList.remove('walk'); hold.style.transition = 'none'; hold.style.transform = ''; hold.style.opacity = '';
    hold.classList.add('away');
    mountYurt(stage, false);
    await wait12(60); hold.style.transition = '';
    ui.yurtBusy = false;
  }
  function mountYurt(stage, instant) {
    const old = $('.yurt-in', stage); if (old) old.remove();
    const el = document.createElement('div'); el.className = 'yurt-in' + (instant ? ' on' : '');
    const eq = Object.assign({}, st().equip, { hand: null });
    el.innerHTML = window.BG_YURT.interior(M.svg(eq, { mood: 'happy', cls: 'static' }), sleeveOf(), { tree: !!(st().nyInstalled && st().nyInstalled.ny_tree_indoor) }) +
      '<div class="yi-res" id="yiRes">🎲 Нажмите на руку Бато — он бросит шагаи</div>';
    stage.appendChild(el);
    if (!instant) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    $('.yi-door', el).addEventListener('click', e => { e.stopPropagation(); exitYurt(stage); });
    $('.yi-hand', el).addEventListener('click', e => { e.stopPropagation(); throwShagai(el); });
    window.BG_YURT.bind($('.yi-svg', el));
  }
  async function exitYurt(stage) {
    if (ui.yurtBusy || ui.shagai) return;
    const el = $('.yurt-in', stage), hold = $('#mHold', stage);
    ui.yurtBusy = true; sfx('pop'); haptic('light');
    const door = el && $('.yi-door', el); if (door) door.classList.add('open');
    await wait12(260);
    if (el) { el.classList.remove('on'); await wait12(420); el.remove(); }
    ui.loc = 'home';
    if (hold) {
      const y = stage.querySelector('.scene-svg .yurt');
      hold.style.transition = 'none'; hold.classList.remove('away');
      if (y) {
        const yr = y.getBoundingClientRect();
        moveTo(hold, yr.left + yr.width * .5, yr.bottom - yr.height * .1, .3); hold.style.opacity = '0';
        void hold.offsetWidth;
        hold.classList.add('walk');
        hold.style.transition = 'transform 1s cubic-bezier(.45,.05,.4,1), opacity .4s ease';
        hold.style.transform = ''; hold.style.opacity = '';
        await wait12(1020);
        hold.classList.remove('walk');
      }
      hold.style.transition = '';
    }
    ui.yurtBusy = false;
    wxSync(stage, false);
  }
  async function throwShagai(el) {
    if (ui.shagai || ui.yurtBusy) return;
    ui.shagai = true;
    const Y = window.BG_YURT, sv = $('.yi-svg', el), palm = $('.yi-palm', el), bones = $('.yi-bones', el), res = $('#yiRes', el), hint = $('.yi-hint', el);
    if (hint) hint.remove();
    bones.innerHTML = ''; res.classList.remove('win');
    res.textContent = '✋ Бато достаёт шагаи из кармана…';
    haptic('light');
    const H = Y.HAND, P = Y.POCKET, U = Y.RAISE, T = Y.TOSS;
    const setH = (x, y, r, sc) => Y.setHand(sv, x, y, r, sc);
    const io = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const lerp = (A, B, t) => [A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t];
    await tween(460, t => { const [x, y] = lerp(H, P, t); setH(x, y - 7 * Math.sin(Math.PI * t), -12 * t, 1 - .14 * t); }, io);
    await wait12(220);
    palm.innerHTML = Y.palmBones(); sfx('pop');
    await tween(440, t => { const [x, y] = lerp(P, U, t); setH(x, y, -12 + 2 * t, .86 + .14 * t); }, io);
    await tween(300, t => setH(U.x + 2.5 * Math.sin(t * Math.PI * 4), U.y + 1.5 * Math.sin(t * Math.PI * 8), -10, 1), t => t);
    await tween(170, t => { const [x, y] = lerp(U, T, t); setH(x, y, -10 + 32 * t, 1); }, t => t * t);
    palm.innerHTML = '';
    sfx('pop'); haptic('medium');
    const rolls = [0, 1, 2, 3].map(() => Y.roll());
    const x0 = T.x, y0 = T.y - 5;
    const slots = shuffle(Y.SLOTS.slice());
    tween(420, t => { const [x, y] = lerp(T, H, t); setH(x, y, 22 - 22 * t, 1); }, io);
    await Promise.all(rolls.map((side, i) => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'yi-bone');
      g.innerHTML = `<g class="yi-rot">${Y.bone('tumble')}</g>`; g.setAttribute('transform', `translate(${x0} ${y0}) scale(.4)`);
      bones.appendChild(g);
      const rot = $('.yi-rot', g);
      const tx = slots[i] + (Math.random() - .5) * 8, ty = Y.SLOT_Y + (Math.random() - .5) * 6, tr = (Math.random() - .5) * 60;
      const spin = (Math.random() < .5 ? -1 : 1) * (360 + Math.random() * 280), dur = 680 + i * 80;
      return wait12(i * 55).then(() => tween(dur, (e, t) => {
        const x = x0 + (tx - x0) * e, y = y0 + (ty - y0) * e - 30 * Math.sin(Math.PI * t) * (1 - t * .25);
        g.setAttribute('transform', `translate(${x} ${y}) scale(${.4 + .4 * e})`);
        rot.setAttribute('transform', `rotate(${spin * (1 - e) + tr})`);
      }, t => t)).then(() => {
        rot.innerHTML = Y.bone(side.id);
        bones.insertAdjacentHTML('beforeend', `<text class="yi-lbl" x="${tx.toFixed(1)}" y="${Y.LBL_Y}" text-anchor="middle">${side.bu}</text>`);
        sfx('pop');
        return tween(200, (e, t) => g.setAttribute('transform', `translate(${tx} ${ty - 4 * Math.sin(Math.PI * t)}) scale(.8)`), t => t);
      });
    }));
    const cnt = {}; rolls.forEach(r => { cnt[r.id] = (cnt[r.id] || 0) + 1; });
    const txt = Y.SIDES.filter(sd => cnt[sd.id]).map(sd => `${sd.icon} ${sd.bu} (${sd.ru.toLowerCase()}) ×${cnt[sd.id]}`).join(' · ');
    const four = Object.keys(cnt).length === 1;
    const s = st(); s.shagai = s.shagai || { throws: 0, best: 0 }; s.shagai.throws++;
    if (four) {
      s.shagai.best++;
      res.innerHTML = `🎉 Дүрбэн ${esc(rolls[0].bu)}! Редкая удача!`; res.classList.add('win');
      confetti(); sfx('complete'); haptic('success');
    } else res.textContent = txt;
    S.save();
    speak(rolls.map(r => r.bu).join(', '));
    ui.shagai = false;
  }

  /* ───────── v1.15: Бато ест буузы ───────── */
  const buuzN = () => Math.max(0, st().buuz || 0);
  async function eatBuuz(hold) {
    if (ui.eating) return;
    ui.eating = true;
    hold.classList.remove('jump');
    const sv = () => $('svg.mascot-svg', hold);
    const s0 = sv(); if (s0) s0.classList.remove('wave');
    sfx('pop'); haptic('light');
    for (let k = 0; k < 2; k++) {
      const v = sv(); if (!v) break;
      v.classList.remove('chew'); void v.getBBox; v.classList.add('bite');
      await wait12(540);
      v.classList.remove('bite'); v.classList.add('chew'); haptic('light');
      await wait12(1800);
      v.classList.remove('chew');
      await wait12(180);
    }
    const s = st(); s.buuz = Math.max(0, (s.buuz || 0) - 1); S.save();
    const host = $('.m-turn', hold) || hold;
    host.innerHTML = M.svg(s.equip, { mood: 'happy' });
    ui.eating = false;
    speak('Бууза амтатай!');
    toast(`😋 Амтатай! Осталось бууз на тарелке: ${s.buuz}`);
    const pr = $('.item-card[data-id="buuza_plate"] .nm'); if (pr) pr.textContent = 'Тарелка бууз · 🥟' + s.buuz;
  }

  function heldCup() { const it = D.itemsById[st().equip.hand]; return it && it.cup ? it : null; }
  function mascotTap(hold, box, talk) {
    if (ui.ritual || ui.riding || ui.skating || ui.sheltered || ui.eating) return;
    const cup = heldCup();
    if (cup && !isCupEmpty(cup.id)) { ritual(hold, box); return; }
    if (cup) { toast('🥣 ' + esc(cup.name) + ' пуста — наполните её в магазине за ' + D.cupRefill + ' ' + BZI); haptic('light'); }
    if (talk) talk();
  }
  function ritual(hold, box) {
    const cup = heldCup(); if (!cup || !hold) return;
    ui.ritual = true;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let turn = $('.m-turn', hold);
    if (!turn) { turn = document.createElement('div'); turn.className = 'm-turn'; while (hold.firstChild) turn.appendChild(hold.firstChild); hold.appendChild(turn); }
    hold.classList.remove('jump');
    const svgEl = () => $('svg', turn);
    const s0 = svgEl(); if (s0) s0.classList.remove('wave');
    const color = cup.id === 'milk' ? '#FFFFFF' : '#D9B27C';
    const splash = () => {
      const c = $('.m-held', turn), host = box || hold.parentElement; if (!c || !host) return;
      const r = c.getBoundingClientRect(), hr = host.getBoundingClientRect();
      const x0 = r.left + r.width / 2 - hr.left, y0 = r.top - hr.top;
      for (let i = 0; i < 9; i++) {
        const d = document.createElement('i'); d.className = 'drop';
        d.style.left = x0 + 'px'; d.style.top = y0 + 'px'; d.style.background = color;
        d.style.setProperty('--dx', ((Math.random() - 0.5) * 90) + 'px');
        d.style.setProperty('--dy', (-70 - Math.random() * 70) + 'px');
        d.style.animationDelay = (i * 18) + 'ms';
        host.appendChild(d); setTimeout(() => d.remove(), 1100);
      }
    };
    (async () => {
      sfx('pop'); haptic('light');
      turn.classList.add('rt-a');                 /* 0° → 90° */
      await wait(420);
      if (svgEl()) svgEl().classList.add('from-back');
      turn.classList.add('rt-b');                 /* 90° → 180°: Бато спиной к нам, лицом к горам */
      await wait(460);
      for (let k = 0; k < 3; k++) {               /* три традиционных взмаха */
        const sv = svgEl(); if (!sv) break;
        sv.classList.remove('flick'); void sv.getBoundingClientRect(); sv.classList.add('flick');
        await wait(260); splash(); haptic('light');
        await wait(300);
      }
      cupsState()[cup.id] = false; S.save();       /* пиала пустеет */
      const keep = svgEl() ? svgEl().className.baseVal : '';
      turn.innerHTML = M.svg(st().equip, { mood: 'happy' });
      if (svgEl()) svgEl().setAttribute('class', keep.replace(/\bflick\b/, '').replace(/\bwave\b/, ''));
      await wait(250);
      turn.classList.remove('rt-b');              /* 180° → 90° */
      await wait(440);
      if (svgEl()) svgEl().classList.remove('from-back');
      turn.classList.remove('rt-a');              /* 90° → 0° */
      await wait(460);
      ui.ritual = false;
      sfx('complete'); haptic('success');
      toast('🙏 Подношение духам гор совершено. Пиала пуста — наполнить можно в магазине за ' + D.cupRefill + ' ' + BZI);
      if (ui.view === 'shop') refreshShop(false);
    })();
  }
  /* ───────── v1.12: собака, будка, возрождение огонька, поездка в Улан-Удэ ───────── */
  const wait12 = ms => new Promise(r => setTimeout(r, ms));
  const cleanName = v => String(v || '').replace(/[<>"'`&]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  function dogState() { return st().dog || null; }
  function cupLiquid() { const c = heldCup(); return c && c.id === 'milk' ? '#FFFFFF' : '#D9B27C'; }
  function dogHtml(where) {
    const d = dogState(); if (!d) return '';
    return `<div class="dog-wrap ${where}" data-dog-w="${where}"><div class="dog-bub"></div><div class="dog-turn">${window.BG_ART.dogSvg('dog-svg', cupLiquid(), dogWearOf())}</div><div class="dog-name">${esc(d.name)}</div></div>`;
  }
  function dogSay(w, t) {
    const b = $('.dog-bub', w); if (!b) return;
    b.textContent = t; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    clearTimeout(w._bt); w._bt = setTimeout(() => b.classList.remove('on'), 1600);
  }
  function poof(w) { const p = document.createElement('i'); p.className = 'poof'; p.textContent = '✨'; w.appendChild(p); setTimeout(() => p.remove(), 650); }
  function dogTap(w, stage) {
    if (ui.ritual || ui.riding || ui.skating || ui.sheltered || w._busy) return;
    const d = dogState(); if (!d) return;
    const turn = $('.dog-turn', w);
    if (w.dataset.home === '1') {                 /* из будки — обратно к Бато */
      w._busy = true; w.classList.add('run'); w.style.transform = '';
      sfx('pop');
      setTimeout(() => { w.classList.remove('run'); w.dataset.home = ''; w._busy = false; dogSay(w, 'Гав! 🐾'); }, 1150);
      return;
    }
    const k = stage && stage.querySelector('.scene-svg .kennel');
    if (!d.house || !k) {
      w.classList.remove('hop'); void w.offsetWidth; w.classList.add('hop'); dogSay(w, 'Гав-гав!'); haptic('light');
      if (!d.house) toast('🏠 Купите будку в разделе «Питомцы» — и ' + esc(d.name) + ' будет к ней бегать');
      return;
    }
    const kr = k.getBoundingClientRect(), wr = w.getBoundingClientRect();
    const dx = kr.right - (wr.left + wr.width / 2) + 2, dy = kr.bottom - wr.bottom - 2;
    w._busy = true; turn.classList.add('face-l'); w.classList.add('run');
    w.style.transform = `translate(${dx}px, ${dy}px) scale(.5)`;
    sfx('pop');
    setTimeout(() => { w.classList.remove('run'); turn.classList.remove('face-l'); w.dataset.home = '1'; w._busy = false; dogSay(w, '🏠'); }, 1150);
  }
  function dogCards() {
    const d = dogState();
    const kSvg = `<svg class="dog-svg" viewBox="-38 -64 76 70" xmlns="http://www.w3.org/2000/svg">${window.BG_ART.kennel()}</svg>`;
    return `<div class="pets-h">🐕 Собака${d ? ' · ' + esc(d.name) : ''}</div>
      <button class="item-card pet-card ${d ? 'equipped' : ''}" data-dog="dog">${d ? '<span class="tag" style="background:var(--blue)">С Бато</span>' : ''}<div class="pv">${window.BG_ART.dogSvg('dog-svg', null, dogWearOf())}</div><div class="nm">${d ? esc(d.name) : 'Нохой — собака'}</div><div class="price">${d ? '✏️ Имя' : BZI + ' ' + D.dogPrice}</div></button>
      <button class="item-card pet-card ${d && d.house ? 'equipped' : ''}" data-dog="house"><div class="pv">${kSvg}</div><div class="nm">Будка</div><div class="price">${d && d.house ? '✔ У юрты' : BZI + ' ' + D.kennelPrice}</div></button>`;
  }
  function dogModal() {
    const s = st(), d = dogState();
    const m = openModal(`<div class="horse-pv">${window.BG_ART.dogSvg('dog-svg big', null, dogWearOf())}</div>
      <h2>${d ? esc(d.name) : 'Нохой — собака'}</h2>
      <p>${d ? 'Верный друг Бато всегда рядом. Нажмите на собаку — она побежит к будке. Во время обряда брызганья она присоединяется к Бато со своей миской.' : 'Собака всегда будет рядом с Бато и будет брызгать молоко вместе с ним. Дайте ей уникальное имя:'}</p>
      <input id="dogName" class="dog-in" maxlength="12" autocomplete="off" placeholder="Например, Баабгай" value="${d ? esc(d.name) : ''}">
      <p class="dog-err" id="dogErr"></p>
      <div class="stack">${d ? '<button class="btn blue" data-act="rename">Сохранить имя</button>' : `<button class="btn gold" data-act="buy">Купить за ${BZI} ${D.dogPrice}</button>`}
      <button class="btn ghost dark" data-act="close">Закрыть</button></div>`);
    const inp = $('#dogName', m), err = $('#dogErr', m);
    if (!d) setTimeout(() => inp && inp.focus(), 250);
    $$('[data-act]', m).forEach(b => {
      b.onclick = () => {
        const act = b.dataset.act;
        if (act === 'close') return closeModal();
        const name = cleanName(inp.value);
        if (name.length < 2) { err.textContent = 'Введите имя собаки (2–12 символов)'; haptic('error'); return; }
        if (act === 'rename') { s.dog.name = name; S.save(); closeModal(); toast('🐕 Теперь собаку зовут ' + esc(name)); refreshShop(false); return; }
        if (s.buzzy < D.dogPrice) { haptic('error'); sfx('wrong'); toast(`Не хватает ${D.dogPrice - s.buzzy} ${BZI}. Пройдите урок!`); return; }
        s.buzzy -= D.dogPrice; s.stats.purchases++; s.dog = { name, house: false }; S.save();
        closeModal(); sfx('coin'); haptic('success'); confetti();
        toast('🐕 ' + esc(name) + ' теперь живёт с Бато!');
        refreshShop(true);
      };
    });
  }
  function kennelModal() {
    const s = st(), d = dogState();
    let btn;
    if (!d) btn = '<button class="btn" disabled>Сначала купите собаку</button>';
    else if (d.house) btn = '<button class="btn" disabled>✔ Будка уже стоит у юрты</button>';
    else btn = `<button class="btn gold" data-act="buy">Купить за ${BZI} ${D.kennelPrice}</button>`;
    const m = openModal(`<div class="horse-pv"><svg class="dog-svg big" viewBox="-38 -64 76 70" xmlns="http://www.w3.org/2000/svg">${window.BG_ART.kennel()}</svg></div>
      <h2>Будка</h2><p>Ставится на локации рядом с юртой. Нажмите на собаку — и она побежит к своей будке, ещё раз — вернётся к Бато.</p>
      <div class="stack">${btn}<button class="btn ghost dark" data-act="close">Закрыть</button></div>`);
    $$('[data-act]', m).forEach(b => {
      b.onclick = () => {
        if (b.dataset.act === 'close') return closeModal();
        if (s.buzzy < D.kennelPrice) { haptic('error'); sfx('wrong'); toast(`Не хватает ${D.kennelPrice - s.buzzy} ${BZI}. Пройдите урок!`); return; }
        s.buzzy -= D.kennelPrice; s.stats.purchases++; s.dog.house = true; S.save();
        closeModal(); sfx('coin'); haptic('success'); confetti();
        toast('🏠 Будка поставлена у юрты!');
        refreshShop(true);
      };
    });
  }
  /* Возрождение огонька: возвращает потухшую серию целиком (+ дни новой серии, если она уже началась) */
  function reviveStreak() {
    const s = st(), L = s.lostStreak; if (!L || !L.n) return false;
    const t = S.today(), y = S.addDays(t, -1);
    if (s.streak > 0 && (s.lastActive === t || s.lastActive === y)) s.streak += L.n;
    else { s.streak = L.n; s.lastActive = y; }
    s.bestStreak = Math.max(s.bestStreak || 0, s.streak);
    s.lostStreak = null;
    return true;
  }
  function weekBonusHtml() {
    const s = st(), got = s.weekBonusDay === S.today(), inW = s.streak % 7, filled = got ? 7 : inW, left = 7 - filled;
    let bar = ''; for (let i = 0; i < 7; i++) bar += `<i class="${i < filled ? 'on' : ''}"></i>`;
    return `<div class="week-bonus"><div class="wb-t">🎁 Неделя огня = +${D.weekStreakBonus} ${BZI}</div><div class="wb-bar">${bar}</div>
      <div class="wb-d">${got ? 'Бонус начислен сегодня! 🎉' : 'Держите огонёк 7 дней без пропусков · осталось ' + left + ' ' + plural(left, ['день', 'дня', 'дней'])}</div></div>
      ${s.lostStreak && s.lostStreak.n ? `<p class="wb-lost">💔 Огонёк потух (было ${s.lostStreak.n} ${plural(s.lostStreak.n, ['день', 'дня', 'дней'])}). В магазине → «Заморозки» есть «Возрождение Огонька».</p>` : ''}`;
  }
  /* ───────── v1.12: поездка верхом в Улан-Удэ и обратно ───────── */
  const CITY_BADGE = '<div class="city-badge">🏙️ Улан-Удэ · Площадь Советов</div>';
  function riderHtml(h) {
    const fest = !!(st().nyInstalled && st().nyInstalled.ny_horse);
    return `<div class="rider" id="rider" role="button" aria-label="Бато верхом"><div class="rd-in">
      <div class="rd-horse"><svg class="horse-svg" viewBox="-62 -108 124 118" xmlns="http://www.w3.org/2000/svg">${window.BG_ART.horse(0, 0, 1, h, 0, true, fest)}</svg></div>
      <div class="rd-bato">${M.svg(st().equip, { mood: 'happy', cls: 'static' })}</div>
      <div class="rd-leg"><i></i></div></div></div>`;
  }
  function rideHorseOf(id) { const hs = stageHorses() || []; return hs.find(x => x.id === id) || hs[0] || null; }
  /* ───────── v1.13: погода, коньки, одежда собаки, пасхалка разработчика ───────── */
  const DEV_PASS = '2014';
  const DEV_LOGIN_KEY = 'buryatgo_dev_login_v1';
  const devLogin = () => { try { return localStorage.getItem(DEV_LOGIN_KEY) || ''; } catch (e) { return ''; } };
  const currentLogin = () => { try { return (window.BG_CLOUD && BG_CLOUD.user && BG_CLOUD.user()) || ''; } catch (e) { return ''; } };
  const devRemembered = () => { const who = devLogin(), cur = currentLogin(); return !!(who && cur && who === cur); };
  const WX_KEY = 'buryatgo_weather_v1';
  const WX_META = { sun: ['☀️', 'Солнечно'], rain: ['🌧️', 'Дождь'], snow: ['❄️', 'Снег'] };
  const wxRnd = (a, b) => a + Math.random() * (b - a);
  function wxLoad() {
    try { const w = JSON.parse(localStorage.getItem(WX_KEY) || 'null'); if (w && WX_META[w.mode] && isFinite(w.until)) return w; } catch (e) { /* нет данных */ }
    return { mode: 'snow', until: Date.now() + 999999999, ice: 1, iceT: Date.now(), iceDir: 0 };
  }
  let WX = wxLoad();
  const wxSave = () => { try { localStorage.setItem(WX_KEY, JSON.stringify(WX)); } catch (e) { /* память недоступна */ } };
  /* Уровень льда 0..1: замерзание за 5 с, таяние за D.wxMeltSec (150 с = 2,5 мин) */
  function wxIce(now) {
    now = now || Date.now();
    const rate = WX.iceDir > 0 ? 5000 : (D.wxMeltSec || 150) * 1000;
    return Math.max(0, Math.min(1, (WX.ice || 0) + (WX.iceDir || 0) * (now - (WX.iceT || now)) / rate));
  }
  function wxSetIce(level, dir) { WX.ice = level; WX.iceT = Date.now(); WX.iceDir = dir; }
  function wxSet(mode, sec) {
    const now = Date.now(), cur = wxIce(now);
    const r = { sun: D.wxSun, rain: D.wxRain, snow: D.wxSnow }[mode] || [20, 30];
    WX.mode = mode; WX.until = now + (sec != null ? sec : wxRnd(r[0], r[1])) * 1000;
    if (mode === 'snow') wxSetIce(1, 0);                       /* ручей замерзает */
    else if (cur > 0 && WX.iceDir >= 0) wxSetIce(cur, -1);     /* после снега — плавно тает */
    wxSave(); wxApply();
  }
  function wxNext() { wxSet('snow'); }
  const wxClock = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  function wxApply() {
    const now = Date.now(), ice = wxIce(now);
    if ((WX.iceDir < 0 && ice <= 0) || (WX.iceDir > 0 && ice >= 1)) { wxSetIce(ice, 0); wxSave(); }
    const coat = !!st().horseCoat;
    $$('.mascot-stage.v4').forEach(sg => {
      if (sg.classList.contains('shop-meadow')) {
        sg.classList.remove('wx-rain', 'wx-snow', 'iced');
        return;
      }
      sg.classList.toggle('wx-rain', WX.mode === 'rain'); sg.classList.toggle('wx-snow', WX.mode === 'snow');
      sg.classList.toggle('coat', coat); sg.classList.toggle('iced', ice >= .85 || WX.mode === 'snow');
      sg.style.setProperty('--ice', ice.toFixed(3));
    });
    const m = WX_META[WX.mode] || WX_META.snow;
    const label = WX.mode === 'snow' ? 'снегопад' : WX.mode === 'rain' ? 'дождь' : 'солнечно';
    $$('.wx-badge').forEach(b => { b.innerHTML = `<span class="wx-e">${m[0]}</span><span class="wx-l">Погода · ${label}</span>`; });
    const ds = $('#wxDevSt');
    const left = Math.max(0, Math.ceil((WX.until - now) / 1000));
    if (ds) ds.textContent = `Сейчас: ${m[0]} ${label} · до смены ${wxClock(left)} · лёд ${Math.round(ice * 100)}%${WX.iceDir > 0 ? ' (замерзает)' : WX.iceDir < 0 ? ' (тает)' : ''}`;
    $$('[data-wx]').forEach(b => b.classList.toggle('on', b.dataset.wx === WX.mode));
    const stage = $('#stage');
    if (stage && $('#mHold', stage)) wxSync(stage, false);
  }
  setInterval(() => { if (document.hidden) return; if (Date.now() >= WX.until) wxNext(); }, 4000);

  let snowFx = null;
  function wxFxHtml() {
    let r = '', f = '';
    for (let i = 0; i < 22; i++) r += `<i class="rd" style="left:${((i * 37) % 100 + Math.random() * 2).toFixed(1)}%;animation-delay:${(-Math.random()).toFixed(2)}s;animation-duration:${(.55 + Math.random() * .35).toFixed(2)}s"></i>`;
    for (let i = 0; i < 28; i++) {
      const tier = i % 3;
      const sz = tier === 0 ? 2 + Math.random() : tier === 1 ? 4 + Math.random() : 6 + Math.random() * 0.5;
      const op = tier === 0 ? 0.5 : tier === 1 ? 0.78 : 0.96;
      f += `<i class="sf" style="left:${(Math.random() * 100).toFixed(1)}%;--sz:${sz.toFixed(1)}px;--op:${op};--dx:${Math.round(Math.random() * 40 - 20)}px;animation-duration:${(6 + Math.random() * 8).toFixed(2)}s;animation-delay:${(-Math.random() * 14).toFixed(2)}s"></i>`;
    }
    return `<div class="wx-fx" id="snowLayer" aria-hidden="true"><div class="wx-tint"></div><div class="wx-drops">${r}</div><div class="wx-flakes">${f}</div></div>`;
  }
  function ensureSnowFx() {
    if (snowFx && snowFx.querySelector('.sf')) return snowFx;
    const parked = document.getElementById('snowLayer');
    if (parked && parked.querySelector('.sf')) { snowFx = parked; parked.hidden = false; return snowFx; }
    const host = document.createElement('div');
    host.innerHTML = wxFxHtml();
    const fresh = host.firstElementChild;
    fresh.hidden = false;
    if (parked && parked.parentElement) parked.replaceWith(fresh);
    snowFx = fresh;
    return snowFx;
  }
  /* Вызывается после каждой отрисовки сцены магазина */
  function wxBind(scr) {
    const stage = $('#stage', scr); if (!stage || !stage.isConnected) return;
    $$('.wx-badge, .stream-hit', stage).forEach(x => x.remove());
    const fx = ensureSnowFx();
    if (fx.parentElement !== stage) stage.appendChild(fx);
    stage.insertAdjacentHTML('beforeend', '<div class="wx-badge" aria-live="polite"></div>');
    ui.sheltered = false;
    const s = stage.querySelector('.scene-svg .stream');
    if (s) requestAnimationFrame(() => {
      const sr = stage.getBoundingClientRect(), r = s.getBoundingClientRect(); if (!r.width) return;
      const b = document.createElement('button'); b.className = 'stream-hit'; b.setAttribute('aria-label', 'Ручей');
      Object.assign(b.style, { left: (r.left - sr.left) + 'px', top: (r.top - sr.top) + 'px', width: r.width + 'px', height: r.height + 'px' });
      b.onclick = e => { e.stopPropagation(); streamTap(stage); };
      stage.appendChild(b);
    });
    wxApply();
    wxSync(stage, true);
  }
  function wxSync(stage, instant) {
    const want = WX.mode === 'rain' && ui.loc === 'home' && !ui.riding;
    if (want && !ui.sheltered && !ui.ritual && !ui.skating) shelterIn(stage, instant);
    else if (!want && ui.sheltered) shelterOut(stage);
  }
  /* Смещение элемента так, чтобы его нижний центр попал в точку (x, y) */
  const moveTo = (el, x, y, sc) => { const r = el.getBoundingClientRect(); el.style.transform = `translate(${x - (r.left + r.width / 2)}px, ${y - r.bottom}px) scale(${sc})`; };
  function shelterIn(stage, instant) {
    const hold = $('#mHold', stage); if (!hold) return;
    const dw = $('.dog-wrap', stage), d = dogState(), umb = st().owned.indexOf('umbrella') >= 0;
    ui.sheltered = umb ? 'umb' : 'yurt';
    if (instant) stage.classList.add('wx-instant');
    if (dw) { dw.style.transform = ''; dw.dataset.home = ''; }
    if (umb) {                                   /* авто-зонт: Бато и собака остаются на улице */
      hold._orig = hold.innerHTML;
      hold.innerHTML = M.svg(Object.assign({}, st().equip, { hand: 'umbrella' }), { mood: 'happy' });
      if (dw) dw.classList.add('umb');
      if (!instant) { sfx('pop'); toast('☂️ Дождь! Бато раскрыл зонтик'); }
    } else {
      const y = stage.querySelector('.scene-svg .yurt');
      if (y) {
        const yr = y.getBoundingClientRect(), door = [yr.left + yr.width * .5, yr.bottom - 2];
        moveTo(hold, door[0], door[1], .3); hold.classList.add('shelter');
        const k = d && d.house && stage.querySelector('.scene-svg .kennel');
        if (dw) {
          const kr = k && k.getBoundingClientRect();
          moveTo(dw, kr ? kr.left + kr.width / 2 : door[0] + 6, kr ? kr.bottom - 3 : door[1], .42);
          dw.classList.add('run', 'hide-in'); setTimeout(() => dw.classList.remove('run'), 1150);
        }
        if (!instant) { sfx('pop'); toast(d ? (d.house ? '🌧️ Дождь! Бато в юрте, ' + esc(d.name) + ' — в будке' : '🌧️ Дождь! Бато и ' + esc(d.name) + ' прячутся в юрте') : '🌧️ Дождь! Бато прячется в юрте'); }
      }
    }
    if (instant) requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove('wx-instant')));
  }
  function shelterOut(stage) {
    const hold = $('#mHold', stage), dw = $('.dog-wrap', stage), was = ui.sheltered;
    ui.sheltered = false;
    if (hold) { hold.classList.remove('shelter'); hold.style.transform = ''; if (was === 'umb' && hold._orig) hold.innerHTML = hold._orig; }
    if (dw) { dw.classList.remove('hide-in', 'umb'); dw.style.transform = ''; dw.dataset.home = ''; if (was === 'yurt') { dw.classList.add('run'); setTimeout(() => dw.classList.remove('run'), 1150); } }
    sfx('pop');
  }

  /* Коньки: нажатие на замёрзший ручей */
  function streamTap(stage) {
    if (ui.skating || ui.sheltered || ui.ritual || ui.riding) return;
    const ice = wxIce();
    if (ice < .85) { toast(ice > 0 ? '🧊 Лёд ещё тонкий — кататься опасно' : '💧 Ручей течёт. Кататься можно, когда он замёрзнет в снегопад'); return; }
    if (st().owned.indexOf('skates') < 0) { toast('⛸️ Купите «Коньки» в разделе «Одежда»'); return; }
    const hold = $('#mHold', stage), s = stage.querySelector('.scene-svg .stream'); if (!hold || !s) return;
    ui.skating = true;
    const orig = hold.innerHTML;
    hold.innerHTML = M.svg(Object.assign({}, st().equip, { feet: 'skates' }), { mood: 'happy' });
    const sr = s.getBoundingClientRect();
    hold.classList.add('to-ice'); moveTo(hold, sr.left + sr.width * .45, sr.top + sr.height * .8, .42);
    sfx('pop'); haptic('light');
    const T = 1150, SK = 7200;
    setTimeout(() => { hold.classList.add('skating'); toast('⛸️ Бато катается по льду!'); }, T);
    setTimeout(() => { hold.classList.remove('skating'); hold.style.transform = ''; }, T + SK);
    setTimeout(() => { hold.classList.remove('to-ice'); hold.innerHTML = orig; ui.skating = false; wxApply(); }, T * 2 + SK);
  }

  /* Одежда собаки и зимняя попона коней */
  function dogWearOf() { const e = st().equip || {}; return { dhat: e.dhat, dacc: e.dacc, dcoat: e.dcoat, ny: !!(st().nyInstalled && st().nyInstalled.ny_dog) }; }
  function coatCard() {
    const on = !!st().horseCoat;
    return `<div class="pets-h">❄️ Зимняя попона для коней</div><button class="item-card pet-card ${on ? 'equipped' : ''}" data-coat="1">${on ? '<span class="tag" style="background:var(--blue)">Куплено</span>' : ''}<div class="pv">${window.BG_ART.horseSvg(D.horses[0], 'horse-svg coat-on')}</div><div class="nm">Зимняя попона</div><div class="price">${on ? '❄️ В снегопад' : BZI + ' ' + D.horseCoatPrice}</div></button>`;
  }
  function coatModal() {
    const s = st(), on = !!s.horseCoat;
    const m = openModal(`<div class="horse-pv">${window.BG_ART.horseSvg(D.horses[0], 'horse-svg big coat-on')}</div>
      <h2>Зимняя попона</h2><p>Тёплая красная попона с золотой вышивкой. Во время снегопада она сама надевается на всех ваших коней.</p>
      <div class="stack">${on ? '<button class="btn" disabled>✅ Уже куплено</button>' : `<button class="btn gold" data-act="buy">Купить за ${BZI} ${D.horseCoatPrice}</button>`}<button class="btn ghost dark" data-act="close">Закрыть</button></div>`);
    $$('[data-act]', m).forEach(b => {
      b.onclick = () => {
        if (b.dataset.act === 'close') { closeModal(); return; }
        if (s.buzzy < D.horseCoatPrice) { haptic('error'); sfx('wrong'); toast(`Не хватает ${D.horseCoatPrice - s.buzzy} ${BZI}`); return; }
        s.buzzy -= D.horseCoatPrice; s.horseCoat = true; s.stats.purchases++; S.save();
        closeModal(); sfx('coin'); haptic('success'); confetti(); toast('❄️ Попона куплена — в снег кони будут в тепле');
        refreshShop(true);
      };
    });
  }

  /* Пасхалка: 15 быстрых нажатий на «BuryatGo» или «Буряад хэлэн - манай баялиг» → пароль */
  let devTaps = 0, devTapT = 0;
  document.addEventListener('click', e => {
    const t = e.target && e.target.closest && e.target.closest('.rb-banner, .ver-tap, .brand-logo');
    if (!t) return;
    const now = Date.now();
    devTaps = now - devTapT < 700 ? devTaps + 1 : 1; devTapT = now;
    if (devTaps >= 5) { devTaps = 0; openDeveloper(); }
  }, true);
  function openDeveloper() {
    if (!isOwner()) { toast('Недоступно'); return; }
    if (devRemembered()) { ui.devAuth = true; sfx('coin'); haptic('success'); go('developer'); return; }
    const m = openModal(`<div class="dev-lock"><div class="dl-ic">🔐</div><h2>Панель разработчика</h2><p>Введите секретный пароль</p>
      <input type="password" id="devPass" class="dev-pass" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Secret-Password">
      <p class="dl-err" id="devErr"></p>
      <div class="stack"><button class="btn blue" id="devGo">🔓 Открыть</button><button class="btn ghost dark" id="devCancel">Отмена</button></div></div>`, { center: true });
    const inp = $('#devPass', m), err = $('#devErr', m);
    const ok = v => { v = String(v || '').trim().toLowerCase().replace(/\s+/g, ''); return v === DEV_PASS || v === 'secret-password:' + DEV_PASS; };
    const tryIt = () => {
      if (ok(inp.value)) {
        ui.devAuth = true;
        const who = currentLogin();
        try { if (who) localStorage.setItem(DEV_LOGIN_KEY, who); else localStorage.removeItem(DEV_LOGIN_KEY); } catch (e) {}
        st().admin = !!who; S.save();
        closeModal(); sfx('coin'); haptic('success'); toast('🔓 Доступ администратора открыт'); go('developer'); return;
      }
      err.textContent = 'Неверный пароль'; inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake');
      haptic('error'); sfx('wrong'); inp.select();
    };
    $('#devGo', m).onclick = tryIt;
    inp.onkeydown = e => { if (e.key === 'Enter') tryIt(); };
    $('#devCancel', m).onclick = closeModal;
    setTimeout(() => inp.focus(), 80);
  }
  function devClose() { ui.devAuth = false; go(ui.prevView || 'home'); }
  function wxDevHtml() {
    return `<div class="dev-wx"><h3>🌦️ Управление погодой</h3><p class="dev-wx-st" id="wxDevSt"></p>
      <div class="wx-seg"><button data-wx="sun">☀️ Солнечно</button><button data-wx="rain">🌧️ Дождь</button><button data-wx="snow">❄️ Снег</button></div>
      <div class="wx-row"><input type="number" id="wxSec" class="dev-in" min="1" max="31000" value="15" inputmode="numeric"><button class="btn blue" id="wxSetT">⏱️ Задать таймер, сек</button></div>
      <div class="wx-row"><button class="btn ghost dark" id="wxZero">⏹️ Обнулить таймер</button></div>
      <div class="wx-row"><button class="btn" id="wxFreeze">🧊 Заморозить</button><button class="btn" id="wxMelt">💧 Растопить</button></div>
      <div class="wx-row"><button class="btn ghost dark" id="wxMeltSlow">🌤️ Плавное таяние (2,5 мин)</button></div></div>`;
  }
  function wxDevBind(scr) {
    $$('[data-wx]', scr).forEach(b => { b.onclick = () => { wxSet(b.dataset.wx); sfx('pop'); toast(WX_META[b.dataset.wx].join(' ') + ' — включено'); }; });
    $('#wxSetT', scr).onclick = () => { const n = Math.max(1, Math.min(31000, parseInt($('#wxSec', scr).value, 10) || 0)); WX.until = Date.now() + n * 1000; wxSave(); wxApply(); toast('⏱️ Таймер: ' + wxClock(n)); };
    $('#wxZero', scr).onclick = () => { WX.until = Date.now(); wxSave(); wxNext(); toast('⏹️ Таймер обнулён — погода сменилась'); };
    $('#wxFreeze', scr).onclick = () => { wxSetIce(1, 0); wxSave(); wxApply(); toast('🧊 Ручей заморожен'); };
    $('#wxMelt', scr).onclick = () => { wxSetIce(0, 0); wxSave(); wxApply(); toast('💧 Ручей растоплен'); };
    $('#wxMeltSlow', scr).onclick = () => { const i = wxIce(); if (!i) { toast('Ручей и так течёт'); return; } wxSetIce(i, -1); wxSave(); wxApply(); toast('🌤️ Лёд начал таять'); };
    wxApply();
  }

  /* ───────── v1.14: место собаки, регулятор XP, живые игроки ───────── */
  /* Собака стоит на траве между сэргэ и Бато: правый край — левее его ботинок/коньков, лапы — на линии травы у будки (выше голов коней) */
  function placeDog(stage) {
    stage = stage || $('#stage');
    if (!stage) return;
    const dog = $('.dog-wrap.stage', stage), hold = $('#mHold', stage), svg = $('.scene-svg', stage);
    if (!dog || !hold || !svg || ui.riding) return;
    const sr = stage.getBoundingClientRect(), ctm = svg.getScreenCTM();
    if (!sr.width || !ctm) return;
    const feetL = hold.offsetLeft + hold.offsetWidth * .22;
    const W = Math.round(Math.max(40, Math.min(52, 44 * ctm.a)));
    const groundY = ctm.f - sr.top + 240 * ctm.d;
    dog.style.width = W + 'px';
    dog.style.right = 'auto';
    dog.style.left = Math.round(feetL - 6 - W) + 'px';
    const sv = $('svg', dog);
    const off = sv ? Math.max(0, dog.getBoundingClientRect().bottom - sv.getBoundingClientRect().bottom) : 0;
    dog.style.bottom = Math.round(sr.height - groundY - off * 0) + 'px';
  }
  window.addEventListener('resize', () => placeDog());

  /* Живые игроки: облачный список присутствия (Firestore «presence»). Онлайн — активен за последние 3 минуты */
  const LIVE_MS = 3 * 100000;
  let liveCache = { t: 0, list: null, err: '' };
  const isLive = p => Date.now() - (p.lastSeen || 0) < LIVE_MS;
  function liveFetch(force) {
    const C = window.BG_CLOUD;
    if (!C || !C.configured() || !C.livePlayers) return Promise.resolve({ list: null, err: 'off' });
    if (!force && liveCache.list && Date.now() - liveCache.t < 30000) return Promise.resolve(liveCache);
    const signed = C.user && C.user();
    const start = signed && C.ping ? C.ping(true).catch(() => {}) : Promise.resolve();
    const load = signed ? C.livePlayers() : (C.livePlayersPublic ? C.livePlayersPublic() : Promise.reject({ code: 'NO_SESSION' }));
    return start.then(() => load)
      .then(res => { liveCache = { t: Date.now(), list: res.players || [], err: '' }; return liveCache; })
      .catch(e => { const code = (e && e.code) || 'ERR'; if (!liveCache.list) liveCache = { t: Date.now(), list: null, err: code }; else liveCache.err = code; return liveCache; });
  }
  function liveNote(err) {
    if (err === 'off') return 'Облако не подключено — счётчик игроков недоступен.';
    if (err === 'NO_SESSION') return 'Войдите в аккаунт (Профиль → Аккаунт), чтобы видеть, кто сейчас играет.';
    if (err === 'RESOURCE_EXHAUSTED') return 'Квота Firebase исчерпана. Подожди несколько минут или обнови план в консоли Firebase.';
    return 'Не удалось загрузить список игроков (' + (err || 'сеть') + '). Проверьте интернет и правила Firestore.';
  }
  function drawLive(force) {
    if (!$('#liveBox')) return;
    liveFetch(force).then(c => {
      const b = $('#liveBox'); if (!b) return;
      if (c.list) { ui.liveCache = c.list; drawBoard(); }
      if (!c.list) { b.innerHTML = `<div class="live-h"><i class="dot"></i>Полный список людей в онлайне на данный момент</div><div class="live-note">${liveNote(c.err)}</div>`; return; }
      const people = c.list.filter(p => !isLeagueGuest(p));
      const q = (($('#liveFind') && $('#liveFind').value) || '').trim().toLowerCase();
      const on = people.filter(isLive).filter(p => !q || String(p.name || '').toLowerCase().indexOf(q) >= 0).sort((a, x) => (x.weekXp || 0) - (a.weekXp || 0));
      const day = people.filter(p => Date.now() - (p.lastSeen || 0) < 864e5).length;
      b.innerHTML = `<div class="live-h"><i class="dot ${on.length ? 'on' : ''}"></i>Полный список людей в онлайне на данный момент: <b id="liveN">${on.length}</b><span>за сутки ${day} · всего ${people.length}</span></div>` +
        (on.length ? `<div class="live-list">${on.slice(0, 30).map(p => { p = paintPlayer(p); return `<div class="live-p ${p.me ? 'me' : ''}" data-uid="${esc(p.uid || '')}" data-name="${esc(p.name || '')}"><span class="lp-av">${M.svg(p.equip || {}, { cls: 'mini' })}</span>
          <span class="lp-n">${esc(p.name || 'Ученик')}${p.me ? ' (вы)' : ''}${tagsFor({ admin: p.me && isAdmin(), premium: p.premium, age: p.age }, true, true)}<small>${esc((D.leagues[p.league] || D.leagues[0]).name)} лига · 🔥 ${p.streak || 0}</small></span><b>${fmt(p.weekXp || 0)} XP</b></div>`; }).join('')}</div>`
          : '<div class="live-note">' + (q ? 'Никого с таким ником нет в сети.' : 'Сейчас в сети никого нет. Удалённые аккаунты не появятся, пока не зайдут заново.') + '</div>');
      b.querySelectorAll('.live-p:not(.me)').forEach(row => row.onclick = () => lobbyMenu(row.dataset.uid, row.dataset.name));
    });
  }
  function lobbyMenu(uid, name) {
    if (!uid) return;
    const isTargetOwner = String(name || '').toLowerCase() === 'wistiks';
    if (isTargetOwner) {
      openModal(`<div class="owner-info">
        <div class="oi-star"><svg viewBox="0 0 24 24" width="48" height="48"><path d="M12 2l2.4 7.4H22l-6 4.4 2.3 7.2L12 16.8 5.7 21l2.3-7.2-6-4.4h7.6z" fill="#FFD700" stroke="#111" stroke-width="1"/></svg></div>
        <h2 class="oi-name">${esc(name)}</h2>
        <div class="oi-tag">OWNER</div>
        <p class="oi-text">Создатель приложения BuryatGo.<br>Разработчик и владелец проекта.<br>Спасибо, что играете.</p>
        <button class="btn" id="oiClose">Закрыть</button>
      </div>`);
      $('#oiClose').onclick = closeModal;
      return;
    }
    const p = (ui.liveCache || []).find(x => x.uid === uid);
    const online = p && isLive(p);
    const owner = isOwner();
    openModal(`<div class="modal-body" style="text-align:center">
      <h2>${esc(name)}</h2>
      <p style="color:#B8D4FF">${online ? 'Игрок в сети. Можно пригласить в лобби.' : 'Игрок не в сети. Пригласить нельзя.'}</p>
      <div class="stack" style="margin-top:12px">
        ${online ? '<button class="btn" id="invGo">Пригласить в лобби</button>' : ''}
        ${owner ? '<button class="btn ghost" id="ownAdmin">Снять административные права</button>' : ''}
        ${owner ? '<button class="btn ghost" id="ownSuper">Снять подписку Super</button>' : ''}
        ${owner ? '<button class="btn red" id="ownDel">Удалить аккаунт навсегда</button>' : ''}
        <button class="btn ghost" id="invNo">Закрыть</button>
      </div>
    </div>`);
    $('#invNo').onclick = closeModal;
    const go = $('#invGo');
    if (go) go.onclick = () => { closeModal(); sendInvite(uid, name); };
    const adm = $('#ownAdmin');
    if (adm) adm.onclick = () => ownerStrip(uid, name, 'admin');
    const sup = $('#ownSuper');
    if (sup) sup.onclick = () => ownerStrip(uid, name, 'premium');
    const del = $('#ownDel');
    if (del) del.onclick = () => ownerDelete(uid, name);
  }
  const purgedUids = new Set();
  const purgedNames = new Set();
  function loadPurged() {
    const C = window.BG_CLOUD;
    if (!C || !C.readPurged) return;
    C.readPurged().then(list => {
      (list || []).forEach(u => {
        if (typeof u === 'string') purgedUids.add(u);
        else if (u) {
          if (u.uid) purgedUids.add(u.uid);
          if (u.name) purgedNames.add(String(u.name).toLowerCase());
        }
      });
      if (ui.liveCache) drawBoard();
    }).catch(() => {});
  }
  setTimeout(loadPurged, 1500);
  function isPurged(p) { return purgedUids.has(p.uid) || purgedNames.has(String(p.name || '').toLowerCase()); }
  function ownerStrip(uid, name, kind) {
    const title = kind === 'admin' ? 'Снять админ-права у ' + name + '?' : 'Снять Super у ' + name + '?';
    const text = kind === 'admin' ? 'Бейдж ADMIN пропадёт. Если игрок в игре, права снимутся сразу.' : 'Подписка Super выключится. Если игрок в игре, это случится сразу.';
    confirmBox({ emoji: '🛡️', title, text, ok: 'Снять', okClass: 'red', cancel: 'Отмена',
      onOk: () => {
        const C = window.BG_CLOUD;
        if (!C || !C.writeMod) { toast('Облако недоступно'); return; }
        const patch = kind === 'admin' ? { stripAdmin: true } : { stripPremium: true };
        C.writeMod(uid, patch).then(() => {
          const off = forceOffLoad();
          off[uid] = off[uid] || {};
          if (kind === 'admin') { off[uid].admin = false; off[uid].adminSeen = false; }
          else { off[uid].premium = false; off[uid].premiumSeen = false; }
          forceOffSave();
          closeModal();
          drawBoard();
          toast(kind === 'admin' ? 'Админ-права сняты' : 'Super снята');
        }).catch(() => toast('Не удалось. Попробуй ещё раз'));
      } });
  }
  function ownerDelete(uid, name) {
    confirmBox({ emoji: '⚠️', title: 'Удалить ' + name + '?', text: 'Аккаунт исчезнет из лиг навсегда, ник станет свободен.',
      ok: 'Удалить', okClass: 'red', cancel: 'Отмена',
      onOk: () => {
        const C = window.BG_CLOUD;
        if (!C || !C.purgeAccount) { toast('Облако недоступно'); return; }
        purgedUids.add(uid);
        purgedNames.add(String(name || '').toLowerCase());
    C.purgeAccount(uid, name).then(() => {
          if (C.freeName) C.freeName(name).catch(() => {});
          ui.liveCache = (ui.liveCache || []).filter(p => !isPurged(p));
          closeModal();
          drawBoard();
          toast(name + ' удалён. Ник свободен.');
        }).catch(() => toast('Не удалось удалить'));
      } });
  }
  function sendInvite(uid, name) {
    if (String(name || '').toLowerCase() === 'wistiks') { toast('Владельца нельзя пригласить'); return; }
    const C = window.BG_CLOUD; if (!C || !C.ping) { toast('Облако недоступно'); return; }
    const s = st();
    const lobby = 'lb' + Date.now().toString(36);
    s.lobby = { id: lobby, host: true, members: [{ name: s.name, equip: s.equip }] };
    s.lobbyChat = '[]';
    s.chatOpen = true;
    s.kickUid = '';
    s.pendingInvite = { to: uid, lobby, at: Date.now() };
    S.save();
    const note = C.inviteWrite ? C.inviteWrite(uid, { from: C.uid ? C.uid() : '', fromName: s.name, lobby, at: String(Date.now()), hostEquip: JSON.stringify(s.equip || {}) }) : Promise.resolve(false);
    Promise.all([note.catch(() => false), C.ping(true).catch(() => false)]).then(res => {
      const ok = res[0] || res[1];
      toast(ok ? '📩 Приглашение отправлено ' + name : 'Не удалось отправить');
      if (ok) openLobby();
      setTimeout(() => { if (st().pendingInvite && st().pendingInvite.at === s.pendingInvite.at) { st().pendingInvite = null; S.save(); if (C.ping) C.ping(true).catch(() => {}); } }, 60000);
    }).catch(() => toast('Нет сети'));
  }
  function showInvite(inv) {
    if (modalOpen()) return;
    if (ui.inviteSeen === inv.at) return;
    ui.inviteSeen = inv.at;
    openModal(`<div class="modal-body" style="text-align:center">
      <h2>Приглашение в лобби</h2>
      <p style="color:#B8D4FF">${esc(inv.name || 'Игрок')} зовёт в лобби.</p>
      <p class="lb-dev">Лобби ещё в разработке. Если поймаете баг — напишите в <a href="https://t.me/buryatgotgk" target="_blank" rel="noopener">Telegram</a> или <a href="https://max.ru/join/tVj-pG-1Dz7elqrIQWLTCENnxMl7d6deD14s0DZ0apU" target="_blank" rel="noopener">MAX</a>.</p>
      <div class="stack" style="margin-top:12px">
        <button class="btn" id="joinYes">Присоединиться</button>
        <button class="btn ghost" id="joinNo">Отклонить</button>
      </div>
    </div>`, { locked: true });
    $('#joinNo').onclick = closeModal;
    $('#joinYes').onclick = () => { closeModal(); joinLobby(inv); };
  }
  function checkInvite() {
    const C = window.BG_CLOUD; if (!C || !C.livePlayers) return;
    C.livePlayers().then(res => {
      const list = res.players || [];
      ui.liveCache = list.filter(p => !isPurged(p));
      if (st().lobby) { refreshLobby(list); return; }
      const meUid = C.uid ? C.uid() : '';
      const inv = list.find(p => p.inviteTo && meUid && p.inviteTo === meUid && p.inviteAt && Date.now() - p.inviteAt < 90000 && p.uid !== meUid);
      if (!inv) return;
      showInvite({ at: inv.inviteAt, name: inv.name, lobby: inv.inviteLobby, hostName: inv.name, hostEquip: inv.equip });
    }).catch(() => {});
  }
  function pollInvite() {
    const C = window.BG_CLOUD;
    if (!C || !C.inviteRead || !C.user || !C.user() || st().lobby) return;
    C.inviteRead().then(inv => {
      if (!inv || !inv.lobby || !inv.at || Date.now() - inv.at > 90000) return;
      let equip = {};
      try { equip = JSON.parse(inv.hostEquip || '{}'); } catch (e) { equip = {}; }
      showInvite({ at: inv.at, name: inv.fromName, lobby: inv.lobby, hostName: inv.fromName, hostEquip: equip });
    }).catch(() => {});
  }
  function joinLobby(inv) {
    const s = st();
    s.lobby = { id: inv.lobby, host: false, members: [{ name: inv.hostName, equip: inv.hostEquip || {} }, { name: s.name, equip: s.equip }] };
    s.pendingInvite = null;
    S.save();
    const C = window.BG_CLOUD;
    if (C && C.ping) C.ping(true).catch(() => {});
    if (ui.view === 'lesson' && ui.lesson) {
      toast('Вы в лобби. Урок не прервётся — лобби откроется после него.');
      return;
    }
    openLobby();
  }
  function openLobby() {
    const s = st(); if (!s.lobby) return;
    ui.tab = 'shop'; ui.shopFull = true; go('shop');
    setTimeout(renderLobbyBar, 300);
  }
  function refreshLobby(list) {
    const s = st(); if (!s.lobby) return;
    const C = window.BG_CLOUD;
    const meUid = C && C.uid ? C.uid() : '';
    if (!s.lobby.host) {
      const kick = list.find(p => p.kickUid && p.kickUid === meUid && p.lobby === s.lobby.id);
      if (kick) { s.lobby = null; s.pendingInvite = null; S.save(); const bar = document.getElementById('lobbyBar'); if (bar) bar.remove(); const ch = document.getElementById('lobbyChat'); if (ch) ch.remove(); toast('Вас исключили из лобби'); if (C && C.ping) C.ping(true).catch(() => {}); return; }
    }
    const here = list.filter(p => p.lobby === s.lobby.id);
    if (here.length) {
      s.lobby.members = here.map(p => ({ name: p.name, equip: p.equip || {}, host: !!p.lobbyHost, uid: p.uid }));
      const hostP = here.find(p => p.lobbyHost);
      if (hostP) { s.lobbyChat = hostP.lobbyChat || '[]'; s.chatOpen = hostP.chatOpen !== false; }
      if (s.lobby.host) {
        let changed = false;
        here.forEach(p => {
          if (p.uid === meUid || !p.chatSend) return;
          const parts = p.chatSend.split('|');
          const text = cleanChat(parts[0]);
          const at = parseInt(parts[1], 10) || 0;
          if (!text || Date.now() - at > 30000) return;
          const arr = JSON.parse(s.lobbyChat || '[]');
          if (!arr.some(m => m.at === at && m.name === p.name)) {
            arr.push({ name: p.name, text, at });
            s.lobbyChat = JSON.stringify(arr.slice(-30));
            changed = true;
          }
        });
        if (changed && C && C.ping) C.ping(true).catch(() => {});
      }
      S.save();
    }
    renderLobbyBar();
  }
  function renderLobbyBar() {
    const s = st(); if (!s.lobby || !$('#screen')) return;
    let bar = document.getElementById('lobbyBar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'lobbyBar'; bar.className = 'lobby-bar'; document.body.appendChild(bar); }
    const members = s.lobby.members || [{ name: s.name, equip: s.equip, host: true }];
    const host = members.find(m => m.host) || members[0];
    const rest = members.filter(m => m !== host);
    const amHost = !!s.lobby.host;
    const focused = document.activeElement && document.activeElement.id === 'lbIn';
    if (!focused) {
      bar.innerHTML = `<div class="lobby-row">
        ${rest.slice(0, 1).map(m => `<div class="lb-slot"><div class="lb-nick">${esc(m.name)}</div>${M.svg(m.equip || {}, { cls: 'mini' })}${amHost && m.uid ? '<button class="lb-kick" data-ku="' + esc(m.uid) + '">✕</button>' : ''}</div>`).join('')}
        <div class="lb-slot host"><div class="lb-nick">${esc(host.name)} · создатель</div>${M.svg(host.equip || {}, { cls: 'mini' })}</div>
        ${rest.slice(1, 3).map(m => `<div class="lb-slot"><div class="lb-nick">${esc(m.name)}</div>${M.svg(m.equip || {}, { cls: 'mini' })}${amHost && m.uid ? '<button class="lb-kick" data-ku="' + esc(m.uid) + '">✕</button>' : ''}</div>`).join('')}
      </div>
      <div class="lb-btns">
        <button class="btn small" id="lbChatBtn">💬 Чат</button>
        ${amHost ? '<button class="btn small" id="lbChatTog">' + (s.chatOpen !== false ? '🔒' : '🔓') + '</button>' : ''}
        <button class="btn small red" id="lbLeave">Выйти</button>
      </div>
      <div class="lb-dev">Лобби ещё в разработке. Баги пишите в <a href="https://t.me/buryatgotgk" target="_blank" rel="noopener">Telegram</a> или <a href="https://max.ru/join/tVj-pG-1Dz7elqrIQWLTCENnxMl7d6deD14s0DZ0apU" target="_blank" rel="noopener">MAX</a>.</div>`;
      const leave = document.getElementById('lbLeave');
      if (leave) leave.onclick = () => { s.lobby = null; s.pendingInvite = null; s.lobbyChat = '[]'; s.chatSend = ''; S.save(); bar.remove(); const ch = document.getElementById('lobbyChat'); if (ch) ch.remove(); const C = window.BG_CLOUD; if (C && C.ping) C.ping(true).catch(() => {}); toast('Вы вышли из лобби'); };
      const tog = document.getElementById('lbChatTog');
      if (tog) tog.onclick = () => { s.chatOpen = s.chatOpen === false; S.save(); const C = window.BG_CLOUD; if (C && C.ping) C.ping(true).catch(() => {}); renderLobbyBar(); if (document.getElementById('lobbyChat')) { document.getElementById('lobbyChat').remove(); toggleChatPanel(); } toast(s.chatOpen ? 'Чат открыт' : 'Чат закрыт'); };
      const chatBtn = document.getElementById('lbChatBtn');
      if (chatBtn) chatBtn.onclick = () => toggleChatPanel();
      bar.querySelectorAll('.lb-kick').forEach(b => b.onclick = () => { s.kickUid = b.dataset.ku; S.save(); const C = window.BG_CLOUD; if (C && C.ping) C.ping(true).catch(() => {}); toast('Кик отправлен'); setTimeout(() => { s.kickUid = ''; S.save(); }, 8000); });
    }
    if (document.getElementById('lobbyChat')) paintChat();
  }
  function toggleChatPanel() {
    let ch = document.getElementById('lobbyChat');
    if (ch) { ch.remove(); return; }
    const s = st();
    const open = s.chatOpen !== false;
    ch = document.createElement('div'); ch.id = 'lobbyChat'; ch.className = 'lobby-chat-panel';
    ch.innerHTML = `<div class="lc-head">Чат лобби <button id="lcClose">✕</button></div>
      <div class="lb-msgs" id="lbMsgs"></div>
      ${open ? '<div class="lb-input"><input id="lbIn" maxlength="100" placeholder="Написать…"><button id="lbSend">➤</button></div>' : '<div class="lb-closed">Чат закрыт</div>'}`;
    document.body.appendChild(ch);
    makeDraggable(ch, ch.querySelector('.lc-head'));
    document.getElementById('lcClose').onclick = () => ch.remove();
    const inp = document.getElementById('lbIn'), snd = document.getElementById('lbSend');
    if (inp && snd) { const go = () => { sendChat(inp.value); inp.value = ''; inp.focus(); }; snd.onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; }
    paintChat();
  }
  const BAD_WORDS = ['блять', 'бля', 'сука', 'хуй', 'пизд', 'ебан', 'ебат', 'нахуй', 'пидор', 'мудак', 'дебил', 'идиот', 'fuck', 'shit', 'bitch'];
  function cleanChat(t) {
    let s = String(t || '').trim().slice(0, 100);
    BAD_WORDS.forEach(w => { s = s.replace(new RegExp(w, 'gi'), '***'); });
    return s;
  }
  function sendChat(text) {
    const s = st(); if (!s.lobby) return;
    const msg = cleanChat(text);
    if (!msg) return;
    const recent = (s.myChats || []).filter(x => Date.now() - x.at < 60000);
    if (recent.filter(x => x.text === msg).length >= 2) { toast('Не спамь одинаковыми сообщениями'); return; }
    recent.push({ text: msg, at: Date.now() });
    s.myChats = recent.slice(-6);
    if (s.lobby.host) {
      const arr = JSON.parse(s.lobbyChat || '[]');
      arr.push({ name: s.name, text: msg, at: Date.now() });
      s.lobbyChat = JSON.stringify(arr.slice(-30));
    } else {
      s.chatSend = msg + '|' + Date.now();
    }
    S.save();
    const C = window.BG_CLOUD; if (C && C.ping) C.ping(true).catch(() => {});
    paintChat();
  }
  function makeDraggable(el, handle) {
    let ox = 0, oy = 0, sx = 0, sy = 0;
    const down = e => {
      const t = e.touches ? e.touches[0] : e;
      sx = t.clientX; sy = t.clientY;
      const r = el.getBoundingClientRect();
      ox = r.left; oy = r.top;
      el.style.right = 'auto'; el.style.bottom = 'auto';
      el.style.left = ox + 'px'; el.style.top = oy + 'px';
      const move = ev => {
        const p = ev.touches ? ev.touches[0] : ev;
        el.style.left = (ox + p.clientX - sx) + 'px';
        el.style.top = (oy + p.clientY - sy) + 'px';
        if (ev.cancelable) ev.preventDefault();
      };
      const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.removeEventListener('touchmove', move); document.removeEventListener('touchend', up); };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
      document.addEventListener('touchmove', move, { passive: false }); document.addEventListener('touchend', up);
    };
    (handle || el).addEventListener('mousedown', down);
    (handle || el).addEventListener('touchstart', down, { passive: true });
  }
  function paintChat() {
    const box = document.getElementById('lbMsgs'); if (!box) return;
    const s = st();
    let arr = [];
    try { arr = JSON.parse(s.lobbyChat || '[]'); } catch (e) { arr = []; }
    box.innerHTML = arr.map(m => `<div class="lb-msg"><b>${esc(m.name)}:</b> ${esc(m.text)}</div>`).join('') || '<div class="lb-msg muted">Пока тихо…</div>';
    box.scrollTop = box.scrollHeight;
  }
  setInterval(() => { if (st().lobby) checkInvite(); }, 8000);
  setInterval(pollInvite, 4000);
  function devPlayersFetch() {
    return Promise.all([S.fetchPlayers(), liveFetch(true)]).then(([loc, c]) => (c.list ? { source: 'cloud', players: c.list } : Object.assign({ cloudErr: c.err }, loc)));
  }

  /* Регулятор опыта и сессия администратора */
  function devXpHtml() {
    const s = st(), xp = s.xp || 0, max = Math.max(50000, Math.ceil(xp / 10000) * 10000);
    return `<h2 class="sub">Опыт (XP)</h2>
      <div class="set-group dev-pad dev-xp">
        <div class="dev-xp-top"><span>⚡ Всего на аккаунте</span><b id="devXpV">${fmt(xp)} XP</b></div>
        <input type="range" id="devXpR" min="0" max="${max}" step="10" value="${xp}" aria-label="Опыт">
        <div class="dev-row"><input type="number" id="devXpN" inputmode="numeric" min="0" max="10000000" step="1" value="${xp}"><button class="btn small blue" id="devXpSet">Установить</button></div>
        <div class="dev-grid">${[-100, -10, 10, 100, 500, 1000].map(v => `<button class="btn small ${v < 0 ? 'red' : 'blue'}" data-dxp="${v}">${v > 0 ? '+' : '−'}${Math.abs(v)}</button>`).join('')}</div>
        <div class="dev-row"><span class="dev-lbl">📅 За неделю (лига)</span><input type="number" id="devWkN" inputmode="numeric" min="0" step="1" value="${(s.week && s.week.xp) || 0}"><button class="btn small" id="devWkSet">Ок</button></div>
        <div class="muted dock-note">Ползунок сохраняет значение, когда вы его отпускаете. Недельный XP определяет место в лиге.</div></div>
      <h2 class="sub">Возрастной режим уроков</h2>
      <div class="set-group dev-pad"><div class="dev-grid">${AGES.map(a => `<button class="btn small ${ageOf() === a.id ? 'blue' : 'ghost dark'}" data-dage="${a.id}">${a.emoji} ${a.tag}</button>`).join('')}</div></div>
      <h2 class="sub">Сессия администратора</h2>
      <div class="set-group dev-pad"><div class="muted dock-note">🔓 Пароль запомнен на этом устройстве: 15 нажатий открывают панель сразу.</div>
        <button class="btn small red" id="devForget">🔒 Забыть пароль</button></div>`;
  }
  function devXpBind(scr) {
    const s = st(), r = $('#devXpR', scr), n = $('#devXpN', scr), v = $('#devXpV', scr), wk = $('#devWkN', scr);
    if (!r) return;
    const show = x => { v.textContent = fmt(x) + ' XP'; };
    const sync = () => { n.value = s.xp; if (s.xp > +r.max) r.max = Math.ceil(s.xp / 10000) * 10000; r.value = s.xp; show(s.xp); wk.value = s.week ? s.week.xp : 0; };
    const setXp = x => {
      x = Math.max(0, Math.min(10000000, Math.round(+x || 0)));
      s.xp = x; if (s.week && s.week.xp > x) s.week.xp = x;
      S.save(); renderTop(); sync(); sfx('coin'); toast('⚡ Опыт: ' + fmt(x) + ' XP');
    };
    r.oninput = () => { n.value = r.value; show(+r.value); };
    r.onchange = () => setXp(r.value);
    $('#devXpSet', scr).onclick = () => setXp(n.value);
    n.onkeydown = e => { if (e.key === 'Enter') setXp(n.value); };
    $$('[data-dxp]', scr).forEach(b => { b.onclick = () => setXp((s.xp || 0) + +b.dataset.dxp); });
    $('#devWkSet', scr).onclick = () => {
      const x = Math.max(0, Math.min(10000000, Math.round(+wk.value || 0)));
      if (!s.week || s.week.key !== S.weekKey()) s.week = { key: S.weekKey(), xp: 0 };
      s.week.xp = x; if ((s.xp || 0) < x) s.xp = x;
      S.save(); renderTop(); sync(); sfx('coin'); toast('📅 Недельный опыт: ' + fmt(x) + ' XP');
    };
    $$('[data-dage]', scr).forEach(b => { b.onclick = () => { setAge(b.dataset.dage); $$('[data-dage]', scr).forEach(x => { x.classList.toggle('blue', x === b); x.classList.toggle('ghost', x !== b); x.classList.toggle('dark', x !== b); }); }; });
    $('#devForget', scr).onclick = () => {
      try { localStorage.removeItem(DEV_LOGIN_KEY); } catch (e) {}
      st().admin = false; S.save();
      toast('🔒 Пароль забыт — при следующем входе он понадобится'); devClose();
    };
  }

  function bindStageExtras(scr) {
    setTimeout(() => { wxBind(scr); placeDog($('#stage', scr) || $('#stage')); }, 0);
    const stage = $('#stage', scr), hold = $('#mHold', scr); if (!stage || !hold) return;
    $$('.horse-hit, .rider, .dog-wrap, .city-badge, .forest-hint, .yurt-hit, .yurt-in, .pl-hit, #walker, .gov-in, .pl-spark', stage).forEach(x => x.remove());
    if (ui.loc === 'datsan') ui.loc = 'city';
    if (ui.loc === 'city' || ui.loc === 'forest') {
      const h = rideHorseOf(ui.rideHorse);
      if (h) {
        const sc = $('.scene', stage); if (sc) sc.innerHTML = ui.loc === 'forest' ? forestSceneHtml() : placeScene(ui.loc);
        hold.classList.add('away');
        const badge = ui.loc === 'forest' ? FOREST_BADGE : (false && ui.loc === 'datsan' ? DATSAN_BADGE : CITY_BADGE);
        stage.insertAdjacentHTML('beforeend', riderHtml(h) + badge + (ui.loc === 'forest' ? forestHintHtml() : ''));
        const r = $('#rider', stage); r.classList.add('idle', 'empty'); r.style.transition = 'none'; r.style.transform = placeRiderTf(stage.getBoundingClientRect().width); ui.placeBusy = false;
        requestAnimationFrame(() => placeSetup(scr, h, false));
        r.onclick = () => rideHome(scr, h);
        return;
      }
      ui.loc = 'home';
    }
    hold.classList.remove('away');
    stage.insertAdjacentHTML('beforeend', dogHtml('stage'));
    const dw = $('.dog-wrap', stage); if (dw) dw.onclick = e => { e.stopPropagation(); dogTap(dw, stage); };
    if (ui.loc === 'yurt') { if (ui.view === 'profile') { hold.classList.add('away'); mountYurt(stage, true); return; } ui.loc = 'home'; }
    requestAnimationFrame(() => {
      const sr = stage.getBoundingClientRect();
      if (ui.view === 'profile') yurtHit(stage, scr);
      $$('.scene-svg .horse', stage).forEach((g, i) => {
        const r = g.getBoundingClientRect(); if (!r.width) return;
        const b = document.createElement('button'); b.className = 'horse-hit'; b.setAttribute('aria-label', 'Сесть на коня');
        b.style.left = (r.left - sr.left) + 'px'; b.style.top = (r.top - sr.top) + 'px';
        b.style.width = r.width + 'px'; b.style.height = r.height + 'px';
        b.onclick = e => { e.stopPropagation(); rideCity(scr, i, g); };
        stage.appendChild(b);
      });
    });
    if (ui.loc === 'home') mountNyGift(stage);
  }
  /* ── v1.16: Дом Правительства (вход в здание) и Иволгинский дацан ── */
  const DATSAN_BADGE = '<div class="city-badge">🛕 Иволгинский дацан</div>';
  const WEEK_MS = 7 * 24 * 31000 * 1000;
  const OFFERS = [{ k: 'sweets', n: 'Сладости', i: '🍬' }, { k: 'butter', n: 'Масло', i: '🧈' }, { k: 'milk', n: 'Молоко', i: '🥛' }, { k: 'tea', n: 'Чай', i: '🍵' }];
  /* В дацане конь стоит у ступеней (в центре, чуть дальше), не заслоняя стол и столб */
  function placeRiderTf(w) {
    if (ui.loc === 'forest') return 'translateX(' + (w * -.28) + 'px) translateY(6px)';
    return false && ui.loc === 'datsan' ? 'translateX(' + (w * -.01) + 'px) translateY(-6px) scale(.72)' : 'translateX(' + (w * .26) + 'px)';
  }
  function placeScene() { return window.BG_ART.city(); }
  function datsanState() {
    const s = st();
    if (!s.datsan || typeof s.datsan !== 'object') s.datsan = { offers: 0, recent: [], flags: [], khiiLast: 0 };
    if (!s.offerInv || typeof s.offerInv !== 'object') s.offerInv = {};
    return s.datsan;
  }
  function stagePt(stage, x, y) {
    const sr = stage.getBoundingClientRect(), svg = $('.scene .city-svg', stage);
    if (!svg || !svg.getScreenCTM || !svg.getScreenCTM()) return { x: sr.width / 2, y: sr.height - 10, k: 1 };
    const m = svg.getScreenCTM(), p = svg.createSVGPoint(); p.x = x; p.y = y;
    const q = p.matrixTransform(m);
    return { x: q.x - sr.left, y: q.y - sr.top, k: m.a };
  }
  function walkerHtml() { return `<div class="walker" id="walker"><div class="wk-in">${M.svg(st().equip, { mood: 'happy', cls: 'static' })}</div></div>`; }
  function wkSet(w, x, y, k) { w._x = x; w._y = y; w._k = k; w.style.left = x + 'px'; w.style.top = y + 'px'; w.style.transform = `translate(-50%,-100%) scale(${k})`; }
  function horseSpot(stage) {
    const sr = stage.getBoundingClientRect(), r = $('#rider', stage);
    if (!r) return { x: sr.width * .5, y: sr.height - 10 };
    const rr = r.getBoundingClientRect();
    return { x: rr.left - sr.left - 14, y: rr.bottom - sr.top - 4 };
  }
  async function wkWalk(w, x, y, k, speed) {
    const x0 = w._x, y0 = w._y, k0 = w._k, d = Math.hypot(x - x0, y - y0);
    const ms = Math.max(380, d / (speed || 110) * 1000);
    w.classList.add('walking');
    await tween(ms, e => wkSet(w, x0 + (x - x0) * e, y0 + (y - y0) * e, k0 + (k - k0) * e), t => t);
    w.classList.remove('walking');
  }
  function hitsOff(stage, off) { $$('.pl-hit', stage).forEach(b => b.classList.toggle('off', !!off)); }
  function placeHit(stage, sel, label, fn, pad) {
    const el = $('.scene ' + sel, stage); if (!el) return null;
    const sr = stage.getBoundingClientRect(), r = el.getBoundingClientRect(); if (!r.width) return null;
    pad = pad == null ? 6 : pad;
    const b = document.createElement('button'); b.className = 'pl-hit'; b.setAttribute('aria-label', label);
    b.style.left = (r.left - sr.left - pad) + 'px'; b.style.top = (r.top - sr.top - pad) + 'px';
    b.style.width = (r.width + pad * 2) + 'px'; b.style.height = (r.height + pad * 2) + 'px';
    b.innerHTML = `<span>${label}</span>`;
    b.onclick = e => { e.stopPropagation(); fn(); };
    stage.appendChild(b); return b;
  }
  function sparkleAt(stage, p) {
    const d = document.createElement('div'); d.className = 'pl-spark'; d.textContent = '✨';
    d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; stage.appendChild(d);
    setTimeout(() => d.remove(), 1300);
  }
  function placeSetup(scr, h, fresh) {
    const stage = $('#stage', scr); if (!stage) return;
    const r = $('#rider', stage); if (!r) return;
    r.classList.add('idle', 'empty');
    r.onclick = () => rideHome(scr, h);
    $$('.pl-hit, #walker', stage).forEach(x => x.remove());
    stage.insertAdjacentHTML('beforeend', walkerHtml());
    const w = $('#walker', stage), hs = horseSpot(stage);
    wkSet(w, hs.x, hs.y, 1);
    if (fresh) w.classList.add('hop-off');
    const svg = $('.scene .city-svg', stage);
    if (ui.loc !== 'forest' && window.BG_PLACES) window.BG_PLACES.pigeons(svg, () => WX.mode, false && ui.loc === 'datsan'
      ? { n: 6, area: { x0: 150, x1: 250, y0: 252, y1: 292 } }
      : { n: 10, area: { x0: 30, x1: 370, y0: 244, y1: 292 } });
    if (ui.loc === 'city') placeHit(stage, '.ct-door', '🚪 Войти', () => enterGov(scr), 4);
    else if (ui.loc === 'forest') { if (!forestGot()) placeHit(stage, '.fr-target', 'Срубить', () => chopForest(scr), 8); }
    if (ui.loc === 'city' && ui.inGov) { w.style.opacity = '0'; mountGov(stage, scr, true); }
  }
  function govK(p) { return Math.max(.28, Math.min(.6, 36 * p.k / 101)); }
  async function enterGov(scr) {
    if (ui.placeBusy || ui.riding || ui.inGov) return;
    const stage = $('#stage', scr), w = $('#walker', stage), door = $('.scene .ct-door', stage);
    if (!w || !door) return;
    ui.placeBusy = true; haptic('light'); hitsOff(stage, true);
    const p = stagePt(stage, 200, 224), k = govK(p);
    await wkWalk(w, p.x, p.y, k, 95);
    door.classList.add('open'); sfx('pop'); await wait12(560);
    await tween(420, e => { w.style.opacity = String(1 - e); wkSet(w, p.x, p.y - e * 3 * p.k, k * (1 - .14 * e)); });
    await wait12(150); door.classList.remove('open');
    ui.inGov = true; ui.placeBusy = false;
    mountGov(stage, scr, false);
  }
  function mountGov(stage, scr, instant) {
    $$('.gov-in', stage).forEach(x => x.remove());
    stage.insertAdjacentHTML('beforeend', `<div class="place-in gov-in">${window.BG_PLACES.hall(M)}<div class="yi-res">🏛️ Дом Правительства · в центре зала — портрет создателя игры</div></div>`);
    const g = $('.gov-in', stage);
    if (instant) g.classList.add('on'); else requestAnimationFrame(() => requestAnimationFrame(() => g.classList.add('on')));
    $('.hl-door', g).onclick = e => { e.stopPropagation(); exitGov(scr); };
    const pt = $('.hl-portrait', g);
    pt.onclick = e => {
      e.stopPropagation(); g.classList.remove('glint'); void g.offsetWidth; g.classList.add('glint');
      sfx('coin'); haptic('light'); toast('🎨 Портрет создателя BuryatGo — того, кто придумал Бато и эту игру');
    };
    if (!instant) { sfx('pop'); toast('🏛️ Бато вошёл в Дом Правительства!'); }
  }
  async function exitGov(scr) {
    if (ui.placeBusy) return;
    const stage = $('#stage', scr), g = $('.gov-in', stage), w = $('#walker', stage), door = $('.scene .ct-door', stage);
    ui.placeBusy = true; sfx('pop');
    if (g) { g.classList.remove('on'); await wait12(480); g.remove(); }
    ui.inGov = false;
    if (door) door.classList.add('open');
    await wait12(300);
    const p = stagePt(stage, 200, 224), k = govK(p);
    if (w) { wkSet(w, p.x, p.y, k); await tween(340, e => { w.style.opacity = String(e); }); }
    await wait12(150); if (door) door.classList.remove('open');
    if (w) { const hs = horseSpot(stage); await wkWalk(w, hs.x, hs.y, 1, 105); }
    hitsOff(stage, false); ui.placeBusy = false;
  }
  function offerModal(scr) {
    if (ui.placeBusy || ui.riding) return;
    const s = st(), d = datsanState(), inv = s.offerInv;
    const rows = OFFERS.map(o => { const c = inv[o.k] || 0; return `<button class="btn ${c > 0 ? 'gold' : 'ghost dark'}" data-off="${o.k}" ${c > 0 ? '' : 'disabled'}>${o.i} ${o.n} · у вас ${c}</button>`; }).join('')
      + `<button class="btn ${s.buzzy >= 10 ? 'blue' : 'ghost dark'}" data-off="money" ${s.buzzy >= 10 ? '' : 'disabled'}>🪙 Деньги · 10 ${BZI}</button>`;
    const m = openModal(`<div class="bonus-icon">🙏</div><h2>Подношение в дацане</h2><p>В храме оставляют сладости, чай, молоко, масло или деньги — так развивается щедрость и уходит жадность. Сделано подношений: <b>${d.offers || 0}</b></p><div class="stack">${rows}<button class="btn" data-shop="1">🛒 Купить в магазине</button><button class="btn ghost dark" data-act="close">Закрыть</button></div>`);
    $$('[data-off]', m).forEach(b => b.onclick = () => { closeModal(); makeOffer(scr, b.dataset.off); });
    $('[data-act="close"]', m).onclick = () => closeModal();
    $('[data-shop]', m).onclick = () => { closeModal(); ui.shopSlot = 'datsan'; if (ui.view === 'shop') refreshShop(true); else go('shop'); };
  }
  async function makeOffer(scr, k) {
    const s = st(), d = datsanState(), stage = $('#stage', scr), w = stage && $('#walker', stage);
    if (!w || ui.placeBusy) return;
    if (k === 'money' ? s.buzzy < 10 : !(s.offerInv[k] > 0)) return;
    ui.placeBusy = true; hitsOff(stage, true);
    const p = stagePt(stage, 272, 262);
    await wkWalk(w, p.x, p.y, Math.max(.5, Math.min(.9, p.k * .75)), 100);
    w.classList.add('bow'); sfx('pop'); await wait12(650);
    if (k === 'money') s.buzzy -= 10; else s.offerInv[k]--;
    d.recent = (d.recent || []).concat(k === 'money' ? 'coin' : k).slice(-6);
    d.offers = (d.offers || 0) + 1;
    S.save(); renderTop();
    const og = $('.scene .ds-offers', stage);
    if (og) { og.innerHTML = window.BG_DATSAN.offersHtml(d.recent); const l = og.lastElementChild; if (l) l.classList.add('new'); }
    sparkleAt(stage, stagePt(stage, 290, 238)); sfx('coin'); haptic('success');
    const o = OFFERS.find(x => x.k === k);
    toast(`🙏 Подношение принято${o ? ': ' + o.i + ' ' + o.n : ': 🪙 деньги'}. Щедрость растёт — жадность уходит ✨`);
    await wait12(550); w.classList.remove('bow');
    const hs = horseSpot(stage); await wkWalk(w, hs.x, hs.y, 1, 110);
    hitsOff(stage, false); ui.placeBusy = false;
  }
  async function hangKhii(scr) {
    if (ui.placeBusy || ui.riding) return;
    const s = st(), d = datsanState(), stage = $('#stage', scr), w = stage && $('#walker', stage);
    if (!w) return;
    const left = (d.khiiLast || 0) + WEEK_MS - Date.now();
    if (left > 0) {
      const th = Math.max(1, Math.ceil(left / 31000000)), dd = Math.floor(th / 24), hh = th % 24;
      toast(`🎏 Хии морин уже поднят на этой неделе. Следующий — через ${dd ? dd + ' дн.' : ''}${dd && hh ? ' ' : ''}${hh ? hh + ' ч.' : ''}`); haptic('error'); return;
    }
    if (!(s.offerInv.khii > 0)) { toast('🎏 Купите флажок «Хии морин» в магазине — раздел «🛕 Дацан»'); haptic('error'); return; }
    ui.placeBusy = true; hitsOff(stage, true);
    const p = stagePt(stage, 110, 268);
    await wkWalk(w, p.x, p.y, Math.max(.55, Math.min(.95, p.k * .8)), 100);
    w.classList.add('bow'); await wait12(700);
    s.offerInv.khii--;
    d.flags = (d.flags || []).concat({ t: Date.now() }).slice(-window.BG_DATSAN.MAXF);
    d.khiiLast = Date.now(); S.save(); renderTop();
    const fg = $('.scene .ds-flags', stage);
    if (fg) fg.innerHTML = window.BG_DATSAN.flagsHtml(d.flags, true);
    sparkleAt(stage, stagePt(stage, 96, 140)); sfx('coin'); haptic('success'); confetti();
    toast('🎏 Хии морин освящён и поднят! Удача и защита на всю неделю');
    await wait12(500); w.classList.remove('bow');
    const hs = horseSpot(stage); await wkWalk(w, hs.x, hs.y, 1, 110);
    hitsOff(stage, false); ui.placeBusy = false;
  }
  async function rideCity(scr, i, g) {
    if (ui.ritual || ui.riding || ui.skating || ui.sheltered) return;
    const hs = stageHorses() || [], h = hs[i] || hs[0]; if (!h) return;
    const toForest = Math.random() < 0.5;
    const stage = $('#stage', scr), hold = $('#mHold', scr);
    ui.riding = true; ui.rideHorse = h.id; sfx('pop'); haptic('light');
    const sr = stage.getBoundingClientRect(), gr = g.getBoundingClientRect();
    hold.classList.add('away');                              /* Бато идёт к коню */
    const dw = $('.dog-wrap', stage); if (dw) dw.classList.add('away');
    $$('.horse-hit', stage).forEach(x => x.remove());
    stage.insertAdjacentHTML('beforeend', riderHtml(h));
    const r = $('#rider', stage), rw = r.offsetWidth;
    const x0 = gr.left - sr.left + gr.width / 2 - sr.width / 2;
    r.style.transition = 'none'; r.style.transform = `translateX(${x0}px) scale(.7)`;
    void r.offsetWidth;
    g.style.opacity = '0';
    r.classList.add('mount');                                /* садится верхом у сэргэ */
    await wait12(520);
    r.classList.remove('mount'); r.classList.add('gallop');
    r.style.transition = 'transform 1.5s cubic-bezier(.45,0,.75,1)';
    r.style.transform = `translateX(${sr.width / 2 + rw}px) scale(1)`;
    await wait12(1550);
    stage.classList.add('fade'); await wait12(280);
    ui.loc = toForest ? 'forest' : 'city'; ui.inGov = false; ui.placeBusy = false;
    const sc = $('.scene', stage); if (sc) sc.innerHTML = ui.loc === 'forest' ? forestSceneHtml() : placeScene(ui.loc);
    if (dw) dw.remove();
    stage.classList.remove('fade');
    r.style.transition = 'none'; r.style.transform = `translateX(${-(sr.width / 2 + rw)}px)`; void r.offsetWidth;
    r.style.transition = 'transform 1.4s cubic-bezier(.2,.7,.3,1)'; r.style.transform = placeRiderTf(sr.width);
    await wait12(1450);
    r.classList.remove('gallop'); r.classList.add('idle');
    stage.insertAdjacentHTML('beforeend', ui.loc === 'forest' ? FOREST_BADGE + forestHintHtml() : (false && ui.loc === 'datsan' ? DATSAN_BADGE : CITY_BADGE));
    placeSetup(scr, h, true);
    ui.riding = false;
    toast(ui.loc === 'forest' ? forestHintText() : (false && ui.loc === 'datsan' ? '🛕 Бато прискакал в Иволгинский дацан! Сделайте подношение или поднимите Хии морин' : '🏛️ Бато в Улан-Удэ! Нажмите на дверь Дома Правительства, чтобы войти'));
  }
  async function chopForest(scr) {
    if (ui.placeBusy || ui.riding) return;
    const s = st();
    if (!(s.equip && s.equip.hand === 'axe')) { toast('Нужен топор. Купи его в магазине, раздел «В руку», за 50 бууз и возьми в руку'); haptic('error'); return; }
    if (forestGot()) { toast('Ёлка уже срублена'); return; }
    const stage = $('#stage', scr), w = $('#walker', stage), tree = $('.fr-target', stage);
    if (!w || !tree) return;
    ui.placeBusy = true; hitsOff(stage, true);
    const p = stagePt(stage, 200, 268);
    await wkWalk(w, p.x, p.y, Math.max(.62, Math.min(1, p.k || 1)), 95);
    w.classList.add('chop'); tree.classList.add('shake'); sfx('pop');
    await wait12(700);
    tree.classList.remove('shake'); tree.classList.add('fall');
    await wait12(560);
    if (s.owned.indexOf('ny_tree') < 0) s.owned.push('ny_tree');
    S.save();
    tree.classList.add('down');
    w.classList.remove('chop');
    const hint = $('.forest-hint', stage); if (hint) hint.textContent = forestHintText();
    $$('.pl-hit', stage).forEach(x => x.remove());
    toast('Ты срубил пушистую новогоднюю ёлку. Она в разделе «Новогоднее»');
    sfx('coin'); haptic('success');
    const hs = horseSpot(stage); await wkWalk(w, hs.x, hs.y, 1, 110);
    ui.placeBusy = false;
  }
  async function rideHome(scr, h) {
    if (ui.riding || ui.placeBusy || ui.inGov) return;
    const stage = $('#stage', scr), r = $('#rider', stage); if (!r) return;
    ui.riding = true; sfx('pop'); haptic('light');
    $$('.pl-hit, .pl-spark', stage).forEach(x => x.remove());
    const wk = $('#walker', stage);
    if (wk) { const hp = horseSpot(stage); await wkWalk(wk, hp.x, hp.y, 1, 120); wk.remove(); r.classList.remove('empty', 'idle'); r.classList.add('mount'); await wait12(480); r.classList.remove('mount'); }
    r.classList.remove('empty');
    const sr = stage.getBoundingClientRect(), rw = r.offsetWidth;
    const badge = $('.city-badge', stage); if (badge) badge.remove();
    $$('.forest-hint', stage).forEach(x => x.remove());
    r.classList.remove('idle'); r.classList.add('gallop', 'back-dir');      /* разворот налево */
    r.style.transition = 'transform 1.4s cubic-bezier(.45,0,.75,1)';
    r.style.transform = `translateX(${-(sr.width / 2 + rw)}px)`;
    await wait12(1450);
    stage.classList.add('fade'); await wait12(280);
    ui.loc = 'home'; ui.inGov = false;
    const sc = $('.scene', stage); if (sc) sc.outerHTML = stageScene();
    stage.classList.remove('fade');
    const hs = stageHorses() || [], idx = Math.max(0, hs.findIndex(x => x.id === h.id));
    const g = $$('.scene-svg .horse', stage)[idx];
    if (g) g.style.opacity = '0';
    const gr = g ? g.getBoundingClientRect() : null;
    const x1 = gr ? gr.left - sr.left + gr.width / 2 - sr.width / 2 : 0;
    r.style.transition = 'none'; r.style.transform = `translateX(${sr.width / 2 + rw}px)`; void r.offsetWidth;
    r.style.transition = 'transform 1.6s cubic-bezier(.2,.7,.3,1)'; r.style.transform = `translateX(${x1}px) scale(.7)`;
    await wait12(1650);
    r.classList.remove('gallop'); r.classList.add('mount');               /* спешивается у сэргэ */
    await wait12(420);
    if (g) g.style.opacity = '';
    r.remove();
    ui.riding = false;
    bindStageExtras(scr);
    toast('🏡 Бато вернулся домой — к юрте и ручью');
  }
  function refillCup(it) {
    const s = st();
    if (!isCupEmpty(it.id)) { toast('Пиала уже полная'); return false; }
    if (s.buzzy < D.cupRefill) { haptic('error'); sfx('wrong'); toast(`Не хватает ${D.cupRefill - s.buzzy} ${BZI}. Пройдите урок!`); return false; }
    s.buzzy -= D.cupRefill; cupsState()[it.id] = true; S.save();
    sfx('coin'); haptic('success');
    toast((it.id === 'milk' ? '🥛 Пиала наполнена молоком' : '🍵 Пиала наполнена чаем') + ' · −' + D.cupRefill + ' ' + BZI);
    return true;
  }

  let sayTimer = null;
  function mascotTalk() {
    const hold = $('#mHold'), say = $('#say');
    if (!hold || !say) return;
    const list = D.mascotPhrases.filter(ph => ph && ph.audio && A.hasFile && A.hasFile(String(ph.audio).replace(/^audio\//, '').replace(/\.m4a$/, '')));
    if (!list.length) return;
    const ph = list[Math.floor(Math.random() * list.length)];
    hold.classList.remove('jump'); void hold.offsetWidth; hold.classList.add('jump');
    say.innerHTML = `${esc(ph.bu)}<small>${esc(ph.ru)}</small>`;
    say.classList.add('show');
    speak(ph.bu, false, ph.audio);
    haptic('light');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => say.classList.remove('show'), 2600);
  }

  function itemModal(id) {
    const s = st(), it = D.itemsById[id];
    if (!it) return;
    const owned = s.owned.indexOf(id) >= 0, nyOn = it.slot === 'ny' && !!(s.nyInstalled && s.nyInstalled[id]), eq = it.slot === 'ny' ? nyOn : s.equip[it.slot] === id;
    const nyWear = it.wear || it.id === 'ny_horse' || it.id === 'ny_dog' || /^Костюм/.test(it.name || '');
    let preview;
    if (it.id === 'ny_horse') preview = window.BG_ART.horseSvg(null, 'horse-svg big', true);
    else if (it.id === 'ny_dog') preview = '<div class="dog-try">' + window.BG_ART.dogSvg('dog-svg', null, { ny: true }) + '</div>';
    else if (it.slot === 'bonus' || it.offer) preview = `<div class="bonus-icon" style="font-size:84px">${it.icon || '🧊'}</div>`;
    else { const tryOn = Object.assign({}, s.equip); tryOn[it.slot] = it.food ? 'buuza_plate' : id; if (it.style === 'pants' || it.style === 'vest') tryOn.degel = null; preview = it.dog ? '<div class="dog-try">' + window.BG_ART.dogSvg('dog-svg', null, Object.assign(dogWearOf(), { [it.slot]: id })) + '</div>' : M.svg(tryOn, { mood: 'happy', cls: 'wave' }); }
    let btn = '';
    if (it.revive) {
      btn = s.lostStreak && s.lostStreak.n > 0
        ? `<button class="btn gold" data-act="buy">❤️‍🔥 Возродить за ${BZI} ${it.price}</button>`
        : '<button class="btn" disabled>🔥 Огонёк горит — возрождать нечего</button>';
    } else if (it.consumable) {
      btn = s.freezes >= 2 ? '<button class="btn" disabled>Максимум 2 заморозки</button>'
        : `<button class="btn gold" data-act="buy">Купить за <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false> ${it.price}</button>`;
    } else if (!owned) {
      if (it.id === 'ny_dog' && !dogState()) btn = '<button class="btn" disabled>Сначала заведите собаку в разделе «Питомцы»</button>';
      else if (it.id === 'ny_horse' && !ownsHorse()) btn = '<button class="btn" disabled>Сначала заведите коня в разделе «Питомцы»</button>';
      else if (it.premiumOnly && !S.isPremium()) btn = '<button class="btn purple" data-act="super">👑 Доступно в Super</button>';
      else btn = `<button class="btn gold" data-act="buy">Купить за <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false> ${it.price}</button>`;
    } else if (eq) {
      btn = it.slot === 'outfit' && id === 'tshirt_green' ? '<button class="btn" disabled>Базовая одежда</button>' : '<button class="btn ghost dark" data-act="unequip">Снять</button>';
    } else if (it.id === 'ny_horse' && !ownsHorse()) {
      btn = '<button class="btn" disabled>Сначала заведите коня в разделе «Питомцы»</button>';
    } else btn = `<button class="btn blue" data-act="equip">${it.slot === 'ny' ? (nyWear ? 'Надеть' : 'Поставить') : 'Надеть'}</button>`;
    if (it.cup && owned && isCupEmpty(id)) btn = `<button class="btn gold" data-act="refill">🔄 Наполнить за ${BZI} ${D.cupRefill}</button>` + btn;
    const m = openModal(`<div class="mascot-stage v4 shop-meadow" style="height:190px;margin:0 0 14px"><div class="scene" aria-hidden="true">${window.BG_ART.meadow()}</div>${STAGE_SKY}<div class="mascot-hold">${preview}</div></div>
      <h2>${esc(it.name)}</h2><p>${esc(it.desc || (it.slot === 'outfit' ? 'Одежда для Бато' : 'Аксессуар для Бато'))}</p>
      ${it.revive ? `<p style="margin-top:-6px">${s.lostStreak && s.lostStreak.n ? '💔 Потухшая серия: ' + s.lostStreak.n + ' ' + plural(s.lostStreak.n, ['день', 'дня', 'дней']) : '🔥 Сейчас серия: ' + s.streak}</p>` : it.consumable ? `<p style="margin-top:-6px">У вас: ${s.freezes} из 2</p>` : ''}
      ${it.cup && owned ? `<p style="margin-top:-6px">${isCupEmpty(id) ? '🫗 Пиала пустая — наполните, чтобы снова совершить обряд' : '✨ Пиала полная — наденьте и нажмите на Бато'}</p>` : ''}
      ${it.offer ? `<p style="margin-top:-6px">👜 У вас: ${(s.offerInv || {})[it.offer] || 0} шт. · отнесите в Иволгинский дацан</p>` : ''}
      <div class="stack">${btn}<button class="btn ghost dark" data-act="close">Закрыть</button></div>`);
    m.classList.add('item-modal');
    $$('[data-act]', m).forEach(b => {
      b.onclick = () => {
        const act = b.dataset.act;
        if (act === 'close') closeModal();
        else if (act === 'super') { closeModal(); openPaywall(); }
        else if (act === 'buy') buyItem(it);
        else if (act === 'refill') { if (refillCup(it)) { closeModal(); refreshShop(true); } }
        else if (act === 'equip') {
          if (it.id === 'ny_horse' && !ownsHorse()) { toast('Сначала заведите коня в разделе «Питомцы»'); return; }
          if (it.id === 'ny_dog') {
            if (!dogState()) { toast('Сначала заведите собаку в разделе «Питомцы»'); return; }
            s.equip.dhat = null; s.equip.dacc = null; s.equip.dcoat = null;
          }
          if (it.dog && s.nyInstalled) delete s.nyInstalled.ny_dog;
          if (it.slot === 'ny') { if (!s.nyInstalled) s.nyInstalled = {}; s.nyInstalled[id] = true; }
          else s.equip[it.slot] = id;
          S.save(); closeModal(); sfx('pop'); refreshShop(true);
        }
        else if (act === 'unequip') { if (it.slot === 'ny') { if (s.nyInstalled) delete s.nyInstalled[id]; } else s.equip[it.slot] = it.slot === 'outfit' ? 'tshirt_green' : null; S.save(); closeModal(); refreshShop(false); }
      };
    });
  }

  function buyItem(it) {
    const s = st();
    if ((it.dog || it.id === 'ny_dog') && !dogState()) { toast('Сначала заведите собаку в разделе «Питомцы»'); return; }
    if (it.id === 'ny_horse' && !ownsHorse()) { toast('Сначала заведите коня в разделе «Питомцы»'); return; }
    if (it.revive && !(s.lostStreak && s.lostStreak.n > 0)) { toast('🔥 Огонёк и так горит'); return; }
    if (it.food && s.owned.indexOf('buuza_plate') < 0) { toast('🍽️ Сначала купите «Тарелку бууз»'); haptic('error'); return; }
    if (it.food && (s.buuz || 0) >= 99) { toast('🥟 Тарелка полна (99)'); return; }
    if (it.offer && ((s.offerInv || {})[it.offer] || 0) >= 99) { toast('👜 Сумка полна (99)'); return; }
    if (s.buzzy < it.price) {
      haptic('error'); sfx('wrong');
      toast(`Не хватает ${it.price - s.buzzy} <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false>. Пройдите урок!`);
      return;
    }
    s.buzzy -= it.price;
    s.stats.purchases++;
    if (it.revive) reviveStreak();
    else if (it.food) { s.buuz = Math.min(99, (s.buuz || 0) + it.food); s.equip.hand = 'buuza_plate'; }
    else if (it.offer) { s.offerInv = s.offerInv || {}; s.offerInv[it.offer] = Math.min(99, (s.offerInv[it.offer] || 0) + (it.qty || 1)); }
    else if (it.consumable) { s.freezes = Math.min(2, s.freezes + 1); }
    else { if (s.owned.indexOf(it.id) < 0) s.owned.push(it.id); if (it.slot === 'ny') { if (!s.nyInstalled) s.nyInstalled = {}; s.nyInstalled[it.id] = true; if (it.id === 'ny_dog') { s.equip.dhat = null; s.equip.dacc = null; s.equip.dcoat = null; } } else { if (it.dog && s.nyInstalled) delete s.nyInstalled.ny_dog; s.equip[it.slot] = it.id; if (it.style === 'pants') { s.equip.pants = it.id; s.equip.degel = null; } if (it.style === 'vest') { s.equip.vest = it.id; s.equip.degel = null; } if (it.style === 'degel') s.equip.degel = it.id; } if (it.cup) cupsState()[it.id] = true; if (it.plate) s.buuz = Math.min(99, (s.buuz || 0) + it.plate); }
    S.save();
    closeModal();
    sfx('coin'); haptic('success'); confetti();
    toast(it.revive ? '❤️‍🔥 Огонёк возрождён! Серия: ' + s.streak : it.food ? '🥟 +' + it.food + ' бууз' : it.offer ? '🛕 ' + esc(it.name) + ' — в сумке! Отнесите в Иволгинский дацан' : it.consumable ? '🧊 Заморозка серии куплена!' : '🎉 Куплено и надето: ' + esc(it.name));
    refreshShop(true);
    checkAchievements();
  }

  /* ───────── Кони (Super) ───────── */
  function horseGrid() {
    const prem = S.isPremium(), hs = horseState();
    return D.horses.map(h => {
      const own = hs.owned.indexOf(h.id) >= 0, main = hs.main === h.id;
      let tag = '';
      if (main) tag = '<span class="tag">Главный</span>';
      else if (own) tag = '<span class="tag" style="background:var(--blue)">Есть</span>';
      else if (!prem) tag = '<span class="tag super">SUPER</span>';
      const price = own ? '✔ У сэргэ' : !prem ? '👑 Super' : (!hs.owned.length && !hs.freeUsed) ? '🎁 Бесплатно' : `<img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false> ${D.horsePrice}`;
      return `<button class="item-card horse-card ${own ? 'equipped' : ''}" data-horse="${h.id}">${tag}<div class="pv">${window.BG_ART.horseSvg(h)}</div><div class="nm">${esc(h.name)}</div><div class="price">${price}</div></button>`;
    }).join('');
  }

  /* Питомцы: овцы (до 13) и кони */
  function petsGrid() { return dogCards() + petsGridBase() + coatCard(); }
  function petsGridBase() {
    const n = petsState().sheep, max = D.sheepMax, prem = S.isPremium();
    const sheepCard = `<button class="item-card pet-card ${n ? 'equipped' : ''}" data-pet="sheep">${n ? `<span class="tag" style="background:var(--blue)">${n} из ${max}</span>` : ''}<div class="pv">${window.BG_ART.sheepSvg()}</div><div class="nm">Хонин — овца</div><div class="price">${n >= max ? '✔ Полное стадо' : `${BZI} ${D.sheepPrice}`}</div></button>`;
    return `<div class="pets-h">🐑 Овцы · ${n} из ${max}</div>${sheepCard}<div class="pets-h">🐎 Кони · ${prem ? horseState().owned.length + ' из 3' : (horseState().lucky ? 'случайный конь у сэргэ' : 'случайный конь — награда за 3 модуля')}</div>${prem ? '' : luckyCard()}${horseGrid()}`;
  }

  function sheepModal() {
    const s = st(), p = petsState(), n = p.sheep, max = D.sheepMax;
    const m = openModal(`<div class="horse-pv">${window.BG_ART.sheepSvg('big')}</div>
      <h2>Хонин — овца</h2><p>Овцы пасутся у юрты в профиле. Купленная сразу встаёт в стадо, проданная — уходит.</p>
      <p class="muted" style="margin-top:-6px">В стаде: <b id="shCount">${n} из ${max}</b></p>
      <div class="stack">${n < max ? `<button class="btn gold" data-act="buy">Купить овцу за ${BZI} ${D.sheepPrice}</button>` : `<button class="btn" disabled>Стадо полное: ${max} из ${max}</button>`}
      ${n > 0 ? `<button class="btn red" data-act="sell">Продать овцу за ${BZI} ${D.sheepSell}</button>` : ''}
      <button class="btn ghost dark" data-act="close">Закрыть</button></div>`);
    $$('[data-act]', m).forEach(b => {
      b.onclick = () => {
        const act = b.dataset.act;
        if (act === 'close') return closeModal();
        if (act === 'buy') {
          if (p.sheep >= max) { toast(`В стаде уже ${max} овец — это максимум`); return; }
          if (s.buzzy < D.sheepPrice) { haptic('error'); sfx('wrong'); toast(`Не хватает ${D.sheepPrice - s.buzzy} ${BZI}. Пройдите урок!`); return; }
          s.buzzy -= D.sheepPrice; s.stats.purchases++; p.sheep++; S.save();
          sfx('coin'); haptic('success'); toast(`🐑 Новая овца в стаде! ${p.sheep} из ${max}`);
        } else if (act === 'sell') {
          if (p.sheep <= 0) return;
          p.sheep--; s.buzzy += D.sheepSell; S.save();
          sfx('coin'); haptic('light'); toast(`Овца продана: +${D.sheepSell} ${BZI}`);
        }
        refreshShop(false);
        sheepModal();
      };
    });
  }

  /* Случайный конь — награда за 3 пройденных модуля, не покупка */
  function luckyCard() {
    const hs = horseState(), ok = doneUnitCount() >= 3, got = hs.lucky && D.horses.find(h => h.id === hs.lucky);
    const tag = got ? '<span class="tag">Ваш</span>' : ok ? '<span class="tag" style="background:var(--green)">Награда</span>' : '<span class="tag" style="background:#868E96">🔒</span>';
    const pv = got ? window.BG_ART.horseSvg(got) : '<div class="lucky-q">🎲</div>';
    const price = got ? '✔ У сэргэ' : ok ? 'Забрать' : '🔒 3 модуля';
    return `<button class="item-card pet-card lucky-card ${got ? 'equipped' : ''}" data-lucky="1">${tag}<div class="pv">${pv}</div><div class="nm">${got ? esc(got.name) : 'Случайный конь'}</div><div class="price">${price}</div></button>`;
  }
  function luckyModal() {
    const s = st(), hs = horseState(), ok = doneUnitCount() >= 3, got = hs.lucky && D.horses.find(h => h.id === hs.lucky);
    let body, btn = '';
    if (got) body = `<div class="horse-pv">${window.BG_ART.horseSvg(got, 'horse-svg big')}</div><h2>${esc(got.name)} — ${esc(got.ru)}</h2><p>${esc(got.desc)}</p><p class="muted">Это ваш случайный конь за 3 модуля — он пасётся у сэргэ. Выбирать породу и держать до 3 коней можно в Super.</p>`;
    else {
      body = `<div class="horse-pv lucky-pv"><div class="lucky-q big">🎲</div></div><h2>Случайный конь</h2><p>Порода выпадет сама, когда будут пройдены первые 3 модуля. Платить за него не нужно.</p>` +
        (ok ? '' : '<p class="muted">🔒 Сейчас пройдено модулей: ' + doneUnitCount() + ' из 3.</p>');
      btn = ok ? '<button class="btn gold" data-act="roll">🎲 Забрать коня</button>' : '<button class="btn" disabled>🔒 Нужны 3 модуля</button>';
    }
    const m = openModal(`${body}<div class="stack">${btn}<button class="btn ghost dark" data-act="close">Закрыть</button></div>`);
    let rolling = false;
    $$('[data-act]', m).forEach(b => {
      b.onclick = () => {
        if (rolling) return;
        if (b.dataset.act === 'close') return closeModal();
        if (hs.lucky || doneUnitCount() < 3) return;
        const pick = grantModuleHorse();
        if (!pick) return;
        rolling = true; b.disabled = true; b.textContent = 'Крутим…';
        const pv = m.querySelector('.lucky-pv'); let i = 0;
        const t = setInterval(() => { if (pv) pv.innerHTML = window.BG_ART.horseSvg(D.horses[i++ % D.horses.length], 'horse-svg big'); }, 110);
        setTimeout(() => {
          clearInterval(t); rolling = false;
          if (pv) pv.innerHTML = window.BG_ART.horseSvg(pick, 'horse-svg big');
          const h2 = m.querySelector('h2'); if (h2) h2.textContent = pick.name + ' — ' + pick.ru; const pp = m.querySelector('h2 + p'); if (pp) pp.textContent = pick.desc;
          b.remove(); sfx('coin'); haptic('success'); confetti();
          toast(`🐎 Выпал ${esc(pick.name)}! Конь привязан к сэргэ`);
          refreshShop(true); renderTop();
        }, 1700);
      };
    });
  }

  
  /* Forest is a real location on the shop stage, same frame as Ulan-Ude. */
  const FOREST_BADGE = '<div class="city-badge">🌲 Зимний еловый лес</div>';
  function forestGot() { return st().owned.indexOf('ny_tree') >= 0; }
  function forestHintText() {
    return forestGot()
      ? 'Ёлка срублена и добавлена в раздел «Новогоднее»! Нажмите на коня, чтобы вернуться к юрте'
      : 'Бато в еловом лесу! Нажмите на ёлку, чтобы срубить её топором';
  }
  function forestHintHtml() { return `<div class="forest-hint">${forestHintText()}</div>`; }
  function forestSceneHtml() { return window.BG_ART.forest(forestGot()); }
function horseModal(id) {
    const s = st(), hs = horseState(), h = D.horses.find(x => x.id === id);
    if (!h) return;
    const prem = S.isPremium(), own = hs.owned.indexOf(id) >= 0;
    let btn;
    if (!prem) btn = '<button class="btn purple" data-act="super">👑 Конь доступен в Super</button>';
    else if (!hs.owned.length && !hs.freeUsed) btn = '<button class="btn gold" data-act="free">🎁 Выбрать бесплатно</button>';
    else if (!own) btn = `<button class="btn gold" data-act="buy">Докупить за <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false> ${D.horsePrice}</button>${hs.owned.length ? '<button class="btn blue" data-act="swap">Поменять главного коня на этого</button>' : ''}`;
    else if (hs.main !== id) btn = '<button class="btn blue" data-act="main">Сделать главным</button>';
    else btn = '<button class="btn" disabled>Это ваш главный конь</button>';
    if (prem && own) btn += `<button class="btn red" data-act="sell">Продать за ${BZI} ${D.horseSell}</button>`;
    const note = prem && hs.owned.length && !own ? `<p class="muted" style="margin-top:-6px">К сэргэ можно привязать до 3 коней. Сейчас: ${hs.owned.length} из 3</p>` : '';
    const m = openModal(`<div class="horse-pv">${window.BG_ART.horseSvg(h, 'horse-svg big')}</div>
      <h2>${esc(h.name)} — ${esc(h.ru)}</h2><p>${esc(h.desc)}</p>${note}
      <div class="stack">${btn}<button class="btn ghost dark" data-act="close">Закрыть</button></div>`);
    $$('[data-act]', m).forEach(b => {
      b.onclick = () => {
        const act = b.dataset.act;
        if (act === 'close') return closeModal();
        if (act === 'super') { closeModal(); return openPaywall(); }
        if (act === 'buy') {
          if (hs.owned.length >= 3) { haptic('error'); toast('К сэргэ можно привязать не больше 3 коней'); return; }
          if (s.buzzy < D.horsePrice) { haptic('error'); sfx('wrong'); toast(`Не хватает ${D.horsePrice - s.buzzy} <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false>. Пройдите урок!`); return; }
          s.buzzy -= D.horsePrice; s.stats.purchases++;
          hs.owned.push(id);
        } else if (act === 'free') { hs.owned = [id]; hs.main = id; hs.freeUsed = true; }
        else if (act === 'sell') { hs.owned = hs.owned.filter(x => x !== id); if (hs.main === id) hs.main = hs.owned.length ? hs.owned[hs.owned.length - 1] : null; s.buzzy += D.horseSell; }
        else if (act === 'swap') { const i = hs.owned.indexOf(hs.main); if (i >= 0) hs.owned[i] = id; else hs.owned.push(id); hs.main = id; }
        else if (act === 'main') hs.main = id;
        S.save(); closeModal();
        sfx('coin'); haptic('success'); if (act !== 'main' && act !== 'sell') confetti();
        toast(act === 'sell' ? `${esc(h.name)} продан: +${D.horseSell} ${BZI}` : `🐎 ${esc(h.name)} привязан к сэргэ!`);
        refreshShop(true);
      };
    });
  }

  /* Выбор коня сразу после покупки Super */
  function horsePicker(after) {
    const m = openModal(`<h2>Выберите своего коня 🐎</h2>
      <p>Подарок Super: конь встанет у коновязи-сэргэ возле юрты в профиле. Поменять, продать или докупить коней можно в магазине, во вкладке «Питомцы».</p>
      <div class="horse-pick">${D.horses.map(h => `<button class="horse-opt" data-h="${h.id}"><div class="pv">${window.BG_ART.horseSvg(h)}</div><b>${esc(h.name)}</b><span>${esc(h.ru)}</span></button>`).join('')}</div>`,
      { center: true, locked: true, onClose: after });
    $$('.horse-opt', m).forEach(b => {
      b.onclick = () => {
        const hs = horseState(), h = D.horses.find(x => x.id === b.dataset.h);
        hs.owned = [h.id]; hs.main = h.id; hs.freeUsed = true; S.save();
        sfx('coin'); haptic('success'); confetti();
        closeModal();
        toast(`🐎 ${esc(h.name)} ждёт вас у сэргэ в профиле!`);
      };
    });
  }

  function refreshShop(jump) {
    if (ui.view !== 'shop') return;
    const y = $('#screen').scrollTop;
    renderShop($('#screen'));
    renderTop();
    $('#screen').scrollTop = y;
    bump('tBuzzy');
    if (jump) setTimeout(mascotTalk, 120);
  }

  /* ───────────────── Профиль ───────────────── */
  const RU_CITIES = [
    ['Улан-Удэ', 51.834, 107.584], ['Иркутск', 52.287, 104.305],
    ['Москва', 55.756, 37.617], ['Санкт-Петербург', 59.939, 30.316], ['Новосибирск', 55.03, 82.92],
    ['Екатеринбург', 56.838, 60.597], ['Казань', 55.796, 49.108], ['Нижний Новгород', 56.327, 44.002],
    ['Челябинск', 55.16, 61.403], ['Самара', 53.195, 50.101], ['Омск', 54.989, 73.368],
    ['Ростов-на-Дону', 47.222, 39.72], ['Уфа', 54.735, 55.958], ['Красноярск', 56.01, 92.868],
    ['Воронеж', 51.661, 39.201], ['Пермь', 58.01, 56.229], ['Волгоград', 48.708, 44.514],
    ['Краснодар', 45.035, 38.976], ['Саратов', 51.533, 46.034], ['Тюмень', 57.153, 65.534],
    ['Ижевск', 56.852, 53.211], ['Барнаул', 53.348, 83.78], ['Ульяновск', 54.314, 48.403],
    ['Владивосток', 43.116, 131.886], ['Ярославль', 57.626, 39.894], ['Махачкала', 42.984, 47.504],
    ['Томск', 56.485, 84.948], ['Оренбург', 51.768, 55.097], ['Кемерово', 55.355, 86.087],
    ['Новокузнецк', 53.757, 87.136], ['Рязань', 54.626, 39.742], ['Астрахань', 46.349, 48.036],
    ['Пенза', 53.195, 45.019], ['Липецк', 52.609, 39.599], ['Киров', 58.603, 49.668],
    ['Чебоксары', 56.132, 47.251], ['Тула', 54.193, 37.617], ['Калининград', 54.707, 20.507],
    ['Курск', 51.73, 36.193], ['Ставрополь', 45.044, 41.969], ['Сочи', 43.585, 39.723],
    ['Чита', 52.034, 113.5], ['Якутск', 62.028, 129.733], ['Хабаровск', 48.481, 135.072],
    ['Владикавказ', 43.025, 44.682], ['Грозный', 43.318, 45.698], ['Магадан', 59.56, 150.803],
    ['Петропавловск-Камчатский', 53.037, 158.656], ['Южно-Сахалинск', 46.959, 142.738],
    ['Анадырь', 64.734, 177.514], ['Салехард', 66.53, 66.602], ['Ханты-Мансийск', 61.004, 69.002],
    ['Нарьян-Мар', 67.638, 53.007], ['Сыктывкар', 61.668, 50.836], ['Петрозаводск', 61.785, 34.347],
    ['Мурманск', 68.97, 33.075], ['Архангельск', 64.54, 40.543], ['Вологда', 59.221, 39.892],
    ['Псков', 57.819, 28.332], ['Великий Новгород', 58.522, 31.269], ['Смоленск', 54.782, 32.045],
    ['Брянск', 53.244, 34.366], ['Калуга', 54.514, 36.261], ['Тверь', 56.859, 35.912],
    ['Кострома', 57.767, 40.927], ['Иваново', 57.0, 40.974], ['Владимир', 56.137, 40.397],
    ['Тамбов', 52.721, 41.452], ['Орёл', 52.968, 36.07], ['Белгород', 50.596, 36.587],
    ['Саранск', 54.184, 45.175], ['Йошкар-Ола', 56.635, 47.894], ['Элиста', 46.308, 44.27],
    ['Майкоп', 44.608, 40.106], ['Черкесск', 44.227, 42.058], ['Нальчик', 43.485, 43.607],
    ['Магас', 43.167, 44.81], ['Кызыл', 51.719, 94.438], ['Абакан', 53.721, 91.442],
    ['Горно-Алтайск', 51.958, 85.96], ['Биробиджан', 48.795, 132.924], ['Благовещенск', 50.29, 127.527],
    ['Норильск', 69.349, 88.201], ['Братск', 56.152, 101.633], ['Ангарск', 52.544, 103.888],
    ['Сургут', 61.254, 73.396], ['Нижневартовск', 60.934, 76.553], ['Новый Уренгой', 66.084, 76.681],
    ['Курган', 55.441, 65.342], ['Магнитогорск', 53.407, 58.98], ['Новороссийск', 44.724, 37.768],
    ['Симферополь', 44.952, 34.102], ['Севастополь', 44.616, 33.525], ['Кяхта', 50.355, 106.452],
    ['Гусиноозёрск', 51.286, 106.524], ['Северобайкальск', 55.636, 109.336]
  ];
  function zoneClock(tz) {
    return new Intl.DateTimeFormat('ru-RU', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date());
  }
  function wxEmoji(code) {
    code = Number(code);
    if (code === 0) return '☀️';
    if (code <= 3) return '⛅';
    if (code === 45 || code === 48) return '🌫️';
    if (code <= 67) return '🌧️';
    if (code <= 77) return '❄️';
    if (code <= 82) return '🌦️';
    if (code <= 86) return '🌨️';
    if (code >= 95) return '⛈️';
    return '🌡️';
  }
  const wxMem = {};
  function wxFetch(lat, lon) {
    const k = lat.toFixed(2) + ',' + lon.toFixed(2);
    const hit = wxMem[k];
    if (hit && Date.now() - hit.at < 600000) return Promise.resolve(hit);
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&current=temperature_2m,weather_code,wind_speed_10m&wind_speed_unit=ms&timezone=auto';
    return fetch(url).then(r => r.json()).then(j => {
      const c = j.current || {};
      const data = { at: Date.now(), temp: Math.round(c.temperature_2m), code: c.weather_code, wind: Math.round(c.wind_speed_10m || 0) };
      wxMem[k] = data;
      return data;
    });
  }
  function renderProfile(scr) {
    const s = st(), lg = D.leagues[s.league];
    const acc = s.stats.answers ? Math.round((s.stats.correct / s.stats.answers) * 100) : 0;
    const learned = Object.keys(s.words).length;
    const prem = S.isPremium();
    const days = [];
    for (let i = 6; i >= 0; i--) { const k = S.addDays(S.today(), -i); days.push({ k, v: s.xpByDay[k] || 0, t: i === 0 }); }
    const max = Math.max(s.settings.dailyGoal, ...days.map(d => d.v));
    const stats = [
      ['🔥', s.streak, 'Дней подряд'], ['⚡', fmt(s.xp), 'Всего XP'], ['🏆', lg.name, 'Лига'],
      ['📚', learned, 'Слов изучено'], ['✅', s.stats.lessons, 'Уроков'], ['🎯', acc + '%', 'Точность'],
      ['<img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false>', fmt(s.buzzyEarned), 'Заработано'], ['🌟', s.bestStreak, 'Рекорд серии'], ['💎', s.stats.perfect, 'Идеальных'],
      ['🐑', petsState().sheep + ' / ' + D.sheepMax, 'Овец в стаде'], ['🐎', (S.isPremium() ? horseState().owned.length + ' / 3' : (horseState().lucky ? 1 : 0) + ' / 1'), 'Коней у сэргэ'], ['🛍️', s.stats.purchases || 0, 'Покупок']
    ];
    scr.innerHTML = `<div class="view pad">
      <div class="profile-head"><span class="corner-flag">${flagSvg()}</span><div class="avatar">${M.svg(s.equip, { cls: 'static', mood: 'happy' })}</div>
        <div style="flex:1;min-width:0"><div class="nm" id="pName">${esc(s.name || 'Ученик')} ✏️</div><div class="p-tags" style="justify-content:flex-start">${tagsFor({ admin: isAdmin(), premium: prem }, false, true)}<button class="utag-btn" id="pAge" data-silent>${st().age ? tagHtml(st().age) : '<span class="utag tg-std">?</span> Возраст'} ✎</button></div><div class="since">С нами с ${humanDate(s.createdAt)}${prem ? ' · 👑 Super' : ''}</div></div>
        <button class="icon-btn" id="pSet" aria-label="Настройки">⚙️</button></div>
      <div class="profile-yard"><div class="mascot-stage v4" id="stage">${stageScene()}${STAGE_SKY}
        <div class="say" id="say"></div>
        <button type="button" class="scene-fold" id="shopFold">${ui.shopFold ? 'Свернуть' : 'На весь экран'}</button>
        <div class="fold-hint">Если картинка не легла горизонтально — поверните телефон</div>
        <div class="mascot-hold" id="mHold">${M.svg(s.equip, { mood: 'happy', cls: 'wave' })}</div></div></div>
      <div class="profile-promo">
        <div class="t">Промокод</div>
        <div class="profile-promo-row">
          <input id="pPromo" maxlength="24" autocomplete="off" autocapitalize="characters" placeholder="Введите промокод" aria-label="Промокод">
          <button class="btn small" id="pPromoGo" type="button">Применить</button>
        </div>
        <div class="d">${prem ? 'Super уже есть. Сюда можно ввести код на буузы или подарок.' : 'Код друга, скидка или буузы. Купить Super можно в магазине.'}</div>
      </div>

      <h2 class="sub fold-h" id="foldStats">Статистика <button type="button" class="fold-caret" data-silent aria-label="Свернуть">▾</button></h2>
      <div class="fold-body" id="statsBody"><div class="stats-grid fold-in">${stats.map(x => `<div class="stat-box"><div class="i">${x[0]}</div><div class="v">${x[1]}</div><div class="l">${x[2]}</div></div>`).join('')}</div></div>
      <h2 class="sub fold-h" id="foldWeek">Опыт за неделю <button type="button" class="fold-caret" data-silent aria-label="Свернуть">▾</button></h2>
      <div class="fold-body" id="weekBody"><div class="chart fold-in">${days.map(d => `<div class="bar ${d.t ? 'today' : ''}"><b>${d.v || ''}</b><i style="height:${Math.max(4, (d.v / max) * 100)}%"></i><span>${WD[S.parseDay(d.k).getDay()]}</span></div>`).join('')}</div></div>
      <h2 class="sub fold-h" id="foldAch">Достижения <button type="button" class="fold-caret" data-silent aria-label="Свернуть">▾</button></h2>
      <div class="fold-body" id="achBody"><div class="fold-in">${D.achievements.map(a => {
        const got = s.unlockedAchievements.indexOf(a.id) >= 0, v = Math.min(a.goal, a.metric(s));
        return `<div class="ach ${got ? 'got' : 'lock'}"><div class="ai">${a.icon}</div><div style="flex:1"><div class="at">${esc(a.title)}</div><div class="ad">${esc(a.desc)}</div>
          <div class="minibar"><i style="width:${(v / a.goal) * 100}%"></i></div></div><div style="font-weight:900;color:#B8D4FF;font-size:13px">${v}/${a.goal}</div></div>`;
      }).join('')}</div></div>
      <h2 class="sub">Обучение</h2>
      <button class="btn ghost" id="pTut" style="width:100%;margin-bottom:14px">🎓 ${st().tutorial && st().tutorial.done ? 'Пройти обучение ещё раз' : 'Пройти обучение'}</button>
      <h2 class="sub">Наши соцсети</h2>
      <div class="soc-box">
        <a class="soc-link" href="https://t.me/buryatgotgk" target="_blank" rel="noopener">Telegram <small>Клик</small></a>
        <a class="soc-link" href="https://max.ru/join/tVj-pG-1Dz7elqrIQWLTCENnxMl7d6deD14s0DZ0apU" target="_blank" rel="noopener">MAX <small>Клик</small></a>
      </div>
    </div>`;
    $('#pSet').onclick = () => go('settings');
    $('#pTut').onclick = () => startTutorial();
    $('#pName').onclick = editName;
    const pPromo = $('#pPromo');
    const applyP = () => applyPromo(pPromo.value);
    $('#pPromoGo').onclick = applyP;
    pPromo.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); applyP(); } };
    const bindFold = (id, body, key) => {
      const h = document.getElementById(id), b = document.getElementById(body);
      if (!h || !b) return;
      const apply = () => {
        const open = ui[key] !== false;
        b.classList.toggle('shut', !open);
        const c = h.querySelector('.fold-caret'); if (c) c.textContent = open ? '▾' : '▸';
      };
      apply();
      h.onclick = () => { ui[key] = !(ui[key] !== false); apply(); };
    };
    bindFold('foldStats', 'statsBody', 'profStats');
    bindFold('foldWeek', 'weekBody', 'profWeek');
    bindFold('foldAch', 'achBody', 'profAch');
    const fold = $('#shopFold', scr);
    if (fold) fold.onclick = () => { ui.shopFold = !ui.shopFold; render(true); };
    const hold = $('#mHold', scr);
    if (hold) hold.onclick = () => { if (ui.skating || ui.sheltered === 'yurt') return; mascotTap(hold, $('#stage', scr), mascotTalk); };
    bindStageExtras(scr);
  }

  function editName() {
    if (isGuest()) { toast('Смена ника доступна после регистрации'); return; }
    const m = openModal(`<h2>Сменить ник</h2><p>Ник виден в профиле и в лигах. «Гость» нельзя — такое имя скрыто.</p>
      <input type="text" id="nmIn" maxlength="10" value="${esc(isHiddenName(st().name) ? '' : st().name)}" style="width:100%;margin-bottom:14px">
      <div class="stack"><button class="btn" id="nmOk">Сохранить</button><button class="btn ghost" data-close>Отмена</button></div>`);
    const inp = $('#nmIn', m);
    const save = async () => {
      const msg = await applyVisibleName(inp.value);
      if (msg === 'SAME') { closeModal(); return; }
      if (msg) { toast(msg); return; }
      closeModal(); render(); toast('Ник изменён на ' + st().name);
    };
    $('#nmOk', m).onclick = save;
    $('[data-close]', m).onclick = closeModal;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
  }
  async function applyVisibleName(raw) {
    const v = clipName(raw);
    if (!v) return 'Введите имя';
    if (isHiddenName(v)) return 'Имя «Гость» в лигах не показывается';
    if (v.toLowerCase() === String(st().name || '').trim().toLowerCase()) return 'SAME';
    const C = window.BG_CLOUD;
    if (C && C.nameTaken) {
      const taken = await C.nameTaken(v).catch(() => false);
      if (taken) return 'Это имя уже занято';
    }
    st().name = v;
    S.save();
    if (C && C.claimName) C.claimName(v).catch(() => {});
    if (C && C.ping) C.ping(true).catch(() => {});
    return '';
  }
  async function healHiddenName() {
    const s = st();
    if (!s || s.guest || isGuest() || !isHiddenName(s.name)) return;
    const C = window.BG_CLOUD;
    const name = clipName(C && C.user ? C.user() : '');
    if (!name || isHiddenName(name)) return;
    if (C && C.nameTaken) {
      const taken = await C.nameTaken(name).catch(() => false);
      if (taken) return;
    }
    s.name = name;
    S.save();
    if (C && C.claimName) C.claimName(name).catch(() => {});
    if (C && C.ping) C.ping(true).catch(() => {});
  }

  /* ───────────────── Лиги и лидерборд ───────────────── */
  const AV_COLORS = ['#FF9600', '#1CB0F6', '#CE82FF', '#FF4B4B', '#58CC02', '#2B70C9', '#FFC800', '#00CD9C'];
  function weekFraction() {
    const f = (Date.now() - S.weekStart().getTime()) / (7 * 86400000);
    return Math.max(0, Math.min(1, f));
  }
  const LEAGUE_ALLOW = ['эрдэни', 'burmolsa', 'naraanasan'];
  function leagueOk(name) { return LEAGUE_ALLOW.indexOf(String(name || '').toLowerCase()) >= 0; }
  function board(weekKey, league, f, playerXp) {
    const rows = [];
    LEAGUE_ALLOW.forEach((n, i) => {
      if (n.toLowerCase() === String(st().name || '').toLowerCase()) return;
      rows.push({ name: n, xp: 20 + i * 8, color: AV_COLORS[i % AV_COLORS.length], me: false, real: true });
    });
    rows.push({ name: st().name || 'Вы', xp: playerXp, me: true });
    rows.sort((a, b) => b.xp - a.xp || (a.me ? -1 : b.me ? 1 : 0));
    return rows;
  }
  function timeLeft() {
    const end = S.weekStart(); end.setDate(end.getDate() + 7);
    const ms = Math.max(0, end.getTime() - Date.now());
    const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000), m = Math.floor((ms % 3600000) / 60000);
    return d > 0 ? `${d} ${plural(d, ['день', 'дня', 'дней'])} ${h} ч` : `${h} ч ${m} мин`;
  }
  function processWeek() {
    const s = st(), wk = S.weekKey();
    if (!s.week || !s.week.key) { s.week = { key: wk, xp: (s.week && s.week.xp) || 0 }; S.save(); return; }
    if (s.week.key === wk) return;
    const oldXp = s.week.xp || 0;
    const oldLeague = s.league || 0;
    if (oldXp > 0 && !isOwner() && !isGuest()) {
      const peers = (ui.liveCache || []).filter(p => !isPurged(p) && !isOwnerPlayer(p) && (p.league || 0) === oldLeague);
      const better = peers.filter(p => (p.weekXp || 0) > oldXp).length;
      const rank = better + 1;
      if (rank <= 3 && oldLeague < D.leagues.length - 1) {
        s.league = oldLeague + 1;
        s.pendingLeagueResult = { from: oldLeague, to: s.league, rank };
      }
    }
    s.week = { key: wk, xp: 0 };
    S.save();
  }
  function leagueResultModal(onClose) {
    const r = st().pendingLeagueResult;
    if (!r) { if (onClose) onClose(); return; }
    st().pendingLeagueResult = null; S.save();
    const up = r.to > r.from, down = r.to < r.from, name = D.leagues[r.to].name;
    const m = openModal(`<div class="big-emo">${up ? '🚀' : down ? '😔' : '🏅'}</div><h2>${up ? 'Повышение!' : down ? 'Понижение' : 'Неделя завершена'}</h2>
      <p>Вы заняли ${r.rank}-е место. ${up ? `Добро пожаловать в ${leagueAcc(name)} лигу!` : down ? `Вы переходите в ${leagueAcc(name)} лигу. Всё получится!` : `Вы остаётесь в ${leaguePrep(name)} лиге.`}</p>
      <button class="btn" data-ok>Отлично</button>`, { center: true, onClose });
    if (up) { sfx('complete'); confetti(); }
    $('[data-ok]', m).onclick = () => closeModal();
  }

  function renderLeagues(scr) {
    processWeek();
    const s = st(), lg = D.leagues[s.league];
    const guest = isGuest();
    const banner = guest ? `<div class="guest-banner">👀 Лига видна, но участие доступно после регистрации. <button class="btn small" id="lgReg">Зарегистрироваться</button></div>` : '';
    scr.innerHTML = `<div class="view">
      ${banner}
      <div class="league-hero"><div class="hero-gerb">${gerbSvg()}</div><div class="league-badges">${D.leagues.map((l, i) => `<div class="lbadge ${i === s.league ? 'cur' : ''}" style="background:${i <= s.league ? l.color : '#E5E5E5'}">${i < s.league ? '✔' : i === s.league ? '🏆' : '🔒'}</div>`).join('')}</div>
        <h1 class="title" style="margin:6px 0 4px">${esc(lg.name)} лига</h1>
        <div class="tm">${guest ? 'Можно смотреть. Участвовать — после регистрации.' : (s.league < D.leagues.length - 1 ? `Топ-3 перейдут в ${leagueAcc(D.leagues[s.league + 1].name)} лигу` : 'Вы в высшей лиге!')}</div>
        <div class="tm" style="margin-top:4px">⏳ До конца недели: <b id="lgTime">${timeLeft()}</b></div></div>
      <div id="lbList"></div>
      ${guest ? '' : `<div class="live-search"><input id="liveFind" type="search" placeholder="Найти игрока по нику" autocomplete="off"></div>
      <div id="liveBox" class="live-box"><div class="live-h"><i class="dot"></i>Полный список людей в онлайне на данный момент<span>загрузка…</span></div></div>`}
    </div>`;
    drawBoard();
    if (guest) liveFetch(true).then(() => { if ($('#lbList')) drawBoard(); });
    else drawLive(true);
    const find = $('#liveFind');
    if (find) find.oninput = () => drawLive();
    const regBtn = $('#lgReg');
    if (regBtn) regBtn.onclick = () => cloudModal('up');
    ui.lbTimer = setInterval(() => {
      if (ui.view !== 'leagues') return;
      if (isGuest()) liveFetch().then(() => { if ($('#lbList')) drawBoard(); });
      else { drawBoard(); drawLive(); }
      const t = $('#lgTime'); if (t) t.textContent = timeLeft();
    }, 60000);
  }
  function isOwnerPlayer(p) {
    if (!p) return false;
    if (p.owner) return true;
    return String(p.name || '').toLowerCase() === 'wistiks';
  }
  function isLeagueGuest(p) {
    if (!p) return true;
    if (p.guest) return true;
    const n = String(p.name || '').trim().toLowerCase();
    return n === 'гость' || n === 'guest';
  }
  function forceOffLoad() {
    if (ui.forceOff) return ui.forceOff;
    try { ui.forceOff = JSON.parse(localStorage.getItem('buryatgo_forceoff') || '{}') || {}; } catch (e) { ui.forceOff = {}; }
    return ui.forceOff;
  }
  function forceOffSave() { try { localStorage.setItem('buryatgo_forceoff', JSON.stringify(ui.forceOff || {})); } catch (e) {} }
  function paintPlayer(p) {
    const off = forceOffLoad()[p.uid];
    if (!off) return p;
    const next = Object.assign({}, p);
    if (off.admin === false) {
      if (!p.admin) off.adminSeen = true;
      else if (!off.adminSeen) next.admin = false;
    }
    if (off.premium === false) {
      if (!p.premium) off.premiumSeen = true;
      else if (!off.premiumSeen) next.premium = false;
    }
    forceOffSave();
    return next;
  }
  function drawBoard() {
    const s = st(), box = $('#lbList');
    if (!box) return;
    const guest = isGuest();
    const myLeague = guest ? 0 : (s.league || 0);
    const cache = (ui.liveCache || []).filter(p => !isPurged(p));
    const ownerP = cache.find(isOwnerPlayer);
    const rows = [];
    const seen = new Set();
    cache.forEach(p => {
      if (!p.name || p.me || isOwnerPlayer(p) || isLeagueGuest(p)) return;
      p = paintPlayer(p);
      if ((p.league || 0) !== myLeague) return;
      if (Date.now() - (p.lastSeen || 0) > 864e5 * 7) return;
      const key = String(p.name).toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      rows.push({ name: p.name, xp: p.weekXp || 0, color: '#1CB0F6', uid: p.uid, equip: p.equip, premium: p.premium, age: p.age, admin: p.admin, online: isLive(p) });
    });
    rows.sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
    const meOwner = isOwner();
    let h = '';
    if (ownerP || meOwner) {
      const eq = meOwner ? (s.equip || { outfit: 'tshirt_green' }) : ((ownerP && ownerP.equip) || { outfit: 'tshirt_green' });
      const av = M.svg(eq, { cls: 'mini' });
      const nm = meOwner ? (s.name || 'wistiks') : ((ownerP && ownerP.name) || 'wistiks');
      h += `<div class="lb-row ${meOwner ? 'me' : ''} owner-row"><div class="rk"><svg class="gta-star" viewBox="0 0 24 24" width="22" height="22"><path d="M12 2l2.4 7.4H22l-6 4.4 2.3 7.2L12 16.8 5.7 21l2.3-7.2-6-4.4h7.6z" fill="#FFD700" stroke="#111" stroke-width="1.2"/></svg></div><div class="av" style="background:#DDF4FF">${av}</div>
        <div class="nm"><span class="nmt">${esc(nm)}${verifyMark(true)}</span>${tagsFor({ owner: true }, false)}</div><div class="xp">∞ XP</div></div>`;
      h += '<div class="lb-split"><span>Дальше места лиги. Владелец вне рейтинга</span></div>';
    }
    if (!rows.length) h += '<div class="live-note">В этой лиге пока никого нет.</div>';
    rows.forEach((r, i) => {
      const rank = i + 1;
      const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank;
      const av = M.svg(r.equip || { outfit: 'tshirt_green' }, { cls: 'mini' });
      const dot = `<i class="lg-dot ${r.online ? 'on' : ''}" title="${r.online ? 'в сети' : 'не в сети'}"></i>`;
      const tags = tagsFor({ premium: !!r.premium, age: r.age || 'big', admin: !!r.admin }, true, true);
      h += `<div class="lb-row real" data-uid="${esc(r.uid || '')}" data-name="${esc(r.name)}"><div class="rk ${rank <= 3 ? 'top' : ''}">${medal}</div>
        <div class="av" style="background:${r.color}">${av}</div>
        <div class="nm"><span class="nmt">${esc(r.name)}${dot}</span>${tags}</div><div class="xp">${fmt(r.xp)} XP</div></div>`;
    });
    if (!meOwner && !guest) {
      const mine = rows.findIndex(r => String(r.name).toLowerCase() === String(s.name || '').toLowerCase());
      if (mine < 0) {
        const av = M.svg(s.equip || { outfit: 'tshirt_green' }, { cls: 'mini' });
        h += `<div class="lb-row me"><div class="rk">—</div><div class="av" style="background:#DDF4FF">${av}</div>
          <div class="nm"><span class="nmt">${esc(s.name || 'Вы')} (вы)</span>${myTags(true, true)}</div><div class="xp">${fmt(s.week ? s.week.xp : 0)} XP</div></div>`;
      }
    }
    box.innerHTML = h;
    if (!guest) box.querySelectorAll('.lb-row.real').forEach(row => { if (row.dataset.uid) row.onclick = () => lobbyMenu(row.dataset.uid, row.dataset.name); });
  }

  /* ───────────────── Настройки ───────────────── */
  function applyReminder() {
    const s = st().settings;
    const parts = String(s.notifTime || '19:00').split(':');
    const h = parseInt(parts[0], 10) || 0, m = parseInt(parts[1], 10) || 0;
    if (native) { bridge('setReminder', !!s.notif, h, m); return; }
    const ln = capPlugin('LocalNotifications');
    if (ln) {
      ln.cancel({ notifications: [{ id: 1 }] }).catch(() => {}).then(() => {
        if (!s.notif) return;
        return ln.schedule({ notifications: [{ id: 1, title: 'BuryatGo', body: 'Амар мэндэ! Пора позаниматься, чтобы не потерять серию 🔥', schedule: { on: { hour: h, minute: m }, repeats: true, allowWhileIdle: true } }] });
      }).catch(() => {});
    }
  }
  function toggleNotif(on) {
    const s = st().settings;
    s.notif = on; S.save();
    if (!on) { applyReminder(); toast('Напоминания выключены'); return; }
    if (native) { applyReminder(); toast('🔔 Напомню каждый день в ' + s.notifTime); return; }
    const ln = capPlugin('LocalNotifications');
    if (ln) {
      ln.requestPermissions().then(r => {
        if (r && r.display === 'granted') { applyReminder(); toast('🔔 Напомню каждый день в ' + s.notifTime); }
        else { s.notif = false; S.save(); toast('Разрешите уведомления в настройках iPhone'); if (ui.view === 'settings') render(); }
      }).catch(() => {});
      return;
    }
    if ('Notification' in window) {
      Notification.requestPermission().then(p => {
        toast(p === 'granted' ? '🔔 Расписание напоминаний работает в Android-приложении' : 'Разрешите уведомления в настройках');
      }).catch(() => {});
    } else toast('🔔 Напоминания работают в Android-приложении');
  }
  function testNotification() {
    if (native) { bridge('testNotification'); toast('Отправлено тестовое уведомление'); return; }
    const ln = capPlugin('LocalNotifications');
    if (ln) {
      ln.schedule({ notifications: [{ id: 2, title: 'BuryatGo', body: 'Так будет выглядеть напоминание. Баярлаа! 👍', schedule: { at: new Date(Date.now() + 3000) } }] })
        .then(() => toast('Уведомление придёт через 3 секунды')).catch(() => toast('Разрешите уведомления'));
      return;
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification('BuryatGo', { body: 'Амар мэндэ! Пора позаниматься 🔥' }); } catch (e) { toast('Уведомления недоступны в этом браузере'); }
    } else toast('Тест доступен в Android-приложении');
  }

  /* ---------- Аккаунт (логин + пароль) и облачное сохранение ---------- */
  function cloudSubText() {
    const C = window.BG_CLOUD;
    if (!C || !C.user()) return '';
    if (C.pending()) return navigator.onLine === false ? 'Нет интернета — сохраним позже' : 'Сохраняем…';
    const t = C.syncedAt();
    if (!t) return 'Синхронизация…';
    const d = new Date(t), p = n => String(n).padStart(2, '0');
    const same = new Date().toDateString() === d.toDateString();
    return '☁️ Сохранено ' + (same ? 'сегодня' : p(d.getDate()) + '.' + p(d.getMonth() + 1)) + ' в ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function cloudRow(row) {
    const C = window.BG_CLOUD;
    if (!C || !C.configured()) return '';
    if (C.user()) return `<div class="set-row"><div class="lb">🔐 ${esc(C.user())}<small id="cloudSub">${cloudSubText()}</small></div><button class="btn small ghost dark" id="cloudOut">Выйти</button></div>`;
    return row('🔐 Логин и пароль', 'Прогресс не пропадёт и перенесётся на любой телефон', '<button class="btn small blue" id="cloudIn">Войти</button>');
  }
  function cloudModal(mode) {
    const C = window.BG_CLOUD;
    if (!C || !C.configured()) { toast('Облако ещё не подключено'); return; }
    const isIn = mode !== 'up';
    const label = isIn ? 'Войти' : 'Создать аккаунт';
    const m = openModal(`<div class="big-emo">${isIn ? '🔐' : '✨'}</div>
      <h2>${isIn ? 'Вход в аккаунт' : 'Новый аккаунт'}</h2>
      <p>${isIn ? 'Ваш прогресс загрузится на этом устройстве.' : 'Логин и пароль — для входа. Имя увидят в лигах. «Гость» нельзя.'}</p>
      <form class="cloud-form" id="cForm" autocomplete="on">
        <input class="cloud-in" id="cLogin" name="username" placeholder="Логин (латиница, 3–20)" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20">
        <input class="cloud-in" id="cPass" name="password" type="password" placeholder="Пароль (от 6 символов)" autocomplete="${isIn ? 'current-password' : 'new-password'}" maxlength="64">
        ${isIn ? '' : '<input class="cloud-in" id="cName" name="nickname" placeholder="Имя в лиге (до 10 букв)" autocomplete="nickname" maxlength="10">'}
        <p class="cloud-err" id="cErr"></p>
        <div class="stack"><button class="btn" id="cGo" type="submit">${label}</button>
        <button class="btn ghost dark" id="cSwitch" type="button">${isIn ? 'Нет аккаунта? Регистрация' : 'Уже есть аккаунт? Войти'}</button>
        <button class="btn ghost dark" id="cGuest" type="button">Войти как гость</button>
        <button class="btn ghost dark" id="cClose" type="button">Закрыть</button></div>
      </form>`, { center: true });
    const err = t => { $('#cErr', m).textContent = t || ''; };
    $('#cClose', m).onclick = closeModal;
    $('#cSwitch', m).onclick = () => cloudModal(isIn ? 'up' : 'in');
    $('#cGuest', m).onclick = () => {
      closeModal();
      const s = st();
      s.guest = true;
      if (!s.onboarded) {
        s.name = 'Гость';
        s.age = 'big';
        s.settings = s.settings || {};
        s.settings.dailyGoal = 20;
        s.onboarded = true;
      }
      S.save();
      toast('Вы вошли как гость');
      go('home');
    };
    const btn = $('#cGo', m);
    $('#cForm', m).onsubmit = async ev => {
      ev.preventDefault();
      if (btn.disabled) return;
      const login = $('#cLogin', m).value, pass = $('#cPass', m).value;
      let leagueName = '';
      if (!isIn) {
        leagueName = clipName($('#cName', m).value);
        if (!leagueName) { err('Введите имя — его увидят в лигах'); haptic('error'); return; }
        if (isHiddenName(leagueName)) { err('Имя «Гость» скрыто в лигах. Придумайте другое'); haptic('error'); return; }
      }
      err(''); btn.disabled = true; btn.textContent = '⏳ Подождите…';
      try {
        if (!isIn) {
          if (C.nameTaken) {
            const taken = await C.nameTaken(leagueName).catch(() => false);
            if (taken) { err('Это имя уже занято'); btn.disabled = false; btn.textContent = label; return; }
          }
          const s = st();
          const prevName = s.name;
          const prevGuest = !!s.guest;
          s.name = leagueName;
          s.guest = false;
          S.save();
          try {
            await C.signUp(login, pass);
          } catch (e2) {
            if (!C.user()) { s.name = prevName; s.guest = prevGuest; S.save(); }
            throw e2;
          }
          if (C.claimName) C.claimName(leagueName).catch(() => {});
          if (C.ping) C.ping(true).catch(() => {});
          closeModal(); haptic('success');
          toast('☁️ Аккаунт создан. В лиге вы — ' + leagueName, 2800);
          render();
        } else {
          const r = await C.signIn(login, pass);
          st().guest = false; S.save();
          closeModal();
          if (r.banned) { showBan(r.banned); render(); return; }
          haptic('success');
          if (r.restored) { toast('☁️ Прогресс загружен!', 1500); setTimeout(() => location.reload(), 900); }
          else if (!st().onboarded) { ui.onbStep = Math.max(ui.onbStep, 1); toast('☁️ Вы вошли'); enforceBan(); go('onboarding'); }
          else { toast('☁️ Вы вошли. Прогресс сохранён в аккаунт', 2600); enforceBan(); render(); }
        }
      } catch (e) {
        haptic('error');
        if (e.code === 'BANNED' && e.ban) { closeModal(); showBan(e.ban); return; }
        err(e.message);
        btn.disabled = false; btn.textContent = label;
      }
    };
    setTimeout(() => { const l = $('#cLogin', m); if (l) l.focus(); }, 60);
  }
  function cloudLogout() {
    const C = window.BG_CLOUD;
    confirmBox({ emoji: '👋', title: 'Выйти из аккаунта?',
      text: 'Прогресс сохранён в аккаунте. На этом устройстве он будет удалён — войдите снова, чтобы вернуть его.',
      ok: 'Остаться', cancel: 'Выйти',
      onCancel: () => {
        toast('☁️ Сохраняем…');
        C.signOut().then(() => { A.setMusic(false); S.reset(); location.reload(); });
      } });
  }
  function installHelp() {
    const m = openModal(`<div class="big-emo">📲</div><h2>Установите BuryatGo</h2>
      <ol class="install-steps">
        <li>Нажмите кнопку <b>«Поделиться»</b> ⬆️ внизу Safari</li>
        <li>Выберите <b>«На экран Домой»</b> ➕</li>
        <li>Нажмите <b>«Добавить»</b> — игра появится среди приложений</li>
      </ol>
      <p>Открывайте BuryatGo с иконки: во весь экран, без интернета и с надёжным сохранением.</p>
      <div class="stack"><button class="btn" id="pwaOk">Понятно</button></div>`, { center: true });
    $('#pwaOk', m).onclick = closeModal;
  }
  if (window.BG_CLOUD) BG_CLOUD.onChange(() => { const e = document.getElementById('cloudSub'); if (e) e.textContent = cloudSubText(); });

  function renderSettings(scr) {
    const s = st(), cfg = s.settings, prem = S.isPremium();
    const sw = (key, on) => `<button class="switch ${on ? 'on' : ''}" data-sw="${key}" role="switch" aria-checked="${on}"></button>`;
    const row = (lb, small, ctl) => `<div class="set-row"><div class="lb">${lb}${small ? `<small>${small}</small>` : ''}</div>${ctl}</div>`;
    const pills = (name, vals, cur) => `<div class="pills">${vals.map(v => `<button data-${name}="${v[0]}" class="${String(v[0]) === String(cur) ? 'on' : ''}">${v[1]}</button>`).join('')}</div>`;
    let subRow;
    if (prem && isLifetime(s.premium)) subRow = row('👑 BuryatGo Super', 'Бессрочный тариф · навсегда', '<span class="tag-ok">✔ Навсегда</span>');
    else if (prem) {
      const left = Math.max(0, S.diffDays(S.today(), s.premium.until));
      const via = s.premium.plan === 'promo' ? 'Промокод' : (s.premium.plan === 'year' ? 'Годовой' : 'Месячный');
      const ctl = s.premium.plan === 'promo' ? '<span class="tag-ok">✔</span>' : (s.premium.autoRenew === false ? '<button class="btn small blue" id="subRenew">Возобновить</button>' : '<button class="btn small ghost dark" id="subCancel">Отменить</button>');
      subRow = row('👑 BuryatGo Super', `${via} · осталось ${left} дн. · до ${humanDate(s.premium.until)}${s.premium.plan === 'promo' || s.premium.autoRenew === false ? '' : ''}`, ctl);
    }
    else subRow = row('👑 BuryatGo Super', 'Не оформлена', '<button class="btn small purple" id="subBuy">Оформить</button>');
    scr.innerHTML = `<div class="view pad">
      <div class="back-head"><button class="icon-btn" id="setBack" aria-label="Назад">←</button><h1 class="title" style="margin:0">Настройки</h1></div>
      <h2 class="sub">Звуковые эффекты</h2>
      <div class="set-group">
        ${row('🔘 Нажатия', 'Звук кнопок', sw('sfxClick', cfg.sfxClick))}
        ${row('✅ Правильный ответ', 'И награды', sw('sfxCorrect', cfg.sfxCorrect))}
        ${row('❌ Ошибка', '', sw('sfxWrong', cfg.sfxWrong))}
      </div>
      <h2 class="sub">Музыка и озвучка</h2>
      <div class="set-group">
        ${row('🎵 Фоновая музыка', 'Спокойная мелодия степи', sw('music', cfg.music))}
        ${row('🔉 Громкость музыки', '', `<input type="range" id="musVol" min="0" max="1" step="0.05" value="${cfg.musicVol}" style="width:130px">`)}
        ${row('🗣️ Озвучка слов', 'Синтез речи устройства', sw('tts', cfg.tts))}
        <div class="set-row" style="flex-wrap:wrap"><div class="lb">🐢 Скорость речи</div>${pills('rate', [[0.6, 'Медленно'], [0.85, 'Нормально'], [1.05, 'Быстро']], cfg.ttsRate)}</div>
        ${row('🎙️ Голос', 'Только мужской голос', '<span class="tag-ok">Мужской</span>')}
        ${row('🔊 Проверить озвучку', '«Амар мэндэ!»', '<button class="btn small blue" id="ttsTest">Слушать</button>')}
        ${row('👋 Проверить прощание', '«Баяртай!» звучит как «Баяртэ»', '<button class="btn small blue" id="ttsBye">Слушать</button>')}
        ${row('📳 Вибрация', 'Тактильный отклик', sw('haptics', cfg.haptics))}
      </div>
      <p class="disclaimer" style="margin-top:-4px">Учебные материалы составлены для начинающих. Рекомендуем сверять произношение с носителем языка.</p>
      <h2 class="sub">Уведомления</h2>
      <div class="set-group">
        ${row('🔔 Ежедневное напоминание', 'Чтобы не потерять серию', sw('notif', cfg.notif))}
        ${row('⏰ Время', '', `<input type="time" id="notifTime" value="${esc(cfg.notifTime)}">`)}
        ${row('🧪 Тестовое уведомление', '', '<button class="btn small blue" id="notifTest">Отправить</button>')}
      </div>
      <h2 class="sub">Обучение</h2>
      <div class="set-group">
        <div class="set-row" style="flex-wrap:wrap"><div class="lb">🎯 Дневная цель<small>XP в день</small></div>${pills('goal', [[10, '10'], [20, '20'], [30, '30'], [50, '50']], cfg.dailyGoal)}</div>
      </div>
      <h2 class="sub">Аккаунт</h2>
      <div class="set-group">
        ${cloudRow(row)}
        ${window.BG_PWA && BG_PWA.needsInstall() ? row('📲 На экран «Домой»', 'Игра откроется как приложение', '<button class="btn small blue" id="pwaHow">Как?</button>') : ''}
        ${row('👤 Имя', esc(s.name), '<button class="btn small ghost dark" id="setName">Изменить</button>')}
        ${subRow}
        ${row('🗑️ Сбросить прогресс', 'Удалить все данные на устройстве', '<button class="btn small red" id="reset">Сброс</button>')}
      </div>
      <p class="disclaimer"><span id="verTap" class="ver-tap">BuryatGo 1.16.2</span> · ${window.BG_CLOUD && BG_CLOUD.user() ? 'Прогресс сохраняется в аккаунте.' : 'Данные хранятся на устройстве.'}<br>Баярлаа! — Спасибо, что учите бурятский язык ❤️</p>
    </div>`;

    $('#setBack').onclick = () => go('profile');
    $$('[data-sw]', scr).forEach(b => {
      b.onclick = () => {
        const key = b.dataset.sw, on = !cfg[key];
        b.classList.toggle('on', on); b.setAttribute('aria-checked', on);
        if (key === 'notif') { toggleNotif(on); return; }
        cfg[key] = on; S.save();
        if (key === 'music') A.setMusic(on);
        if (key === 'haptics' && on) haptic('success');
      };
    });
    const vol = $('#musVol');
    vol.oninput = () => A.setMusicVolume(parseFloat(vol.value));
    vol.onchange = () => { cfg.musicVol = parseFloat(vol.value); S.save(); };
    $$('[data-rate]', scr).forEach(b => { b.onclick = () => { cfg.ttsRate = parseFloat(b.dataset.rate); S.save(); $$('[data-rate]', scr).forEach(x => x.classList.toggle('on', x === b)); speak('Амар мэндэ!'); }; });
    $$('[data-goal]', scr).forEach(b => { b.onclick = () => { cfg.dailyGoal = parseInt(b.dataset.goal, 10); S.save(); $$('[data-goal]', scr).forEach(x => x.classList.toggle('on', x === b)); toast('🎯 Цель: ' + cfg.dailyGoal + ' XP в день'); }; });
    $('#ttsTest').onclick = () => { if (!cfg.tts) { toast('Включите озвучку слов'); return; } speak('Амар мэндэ!'); };
    $('#ttsBye').onclick = () => { if (!cfg.tts) { toast('Включите озвучку слов'); return; } speak('Баяртай!'); };
    const nt = $('#notifTime');
    nt.onchange = () => { if (!nt.value) return; cfg.notifTime = nt.value; S.save(); if (cfg.notif) { applyReminder(); toast('⏰ Напоминание в ' + nt.value); } };
    $('#notifTest').onclick = testNotification;
    $('#setName').onclick = editName;
    const cIn = $('#cloudIn'); if (cIn) cIn.onclick = () => cloudModal('in');
    const cOut = $('#cloudOut'); if (cOut) cOut.onclick = cloudLogout;
    const pwh = $('#pwaHow'); if (pwh) pwh.onclick = installHelp;
    const sb = $('#subBuy'); if (sb) sb.onclick = () => openPaywall();
    const sc = $('#subCancel');
    if (sc) sc.onclick = () => confirmBox({ emoji: '😿', title: 'Отменить подписку?', text: `Автопродление будет отключено. Super продолжит работать до ${humanDate(s.premium.until)}.`,
      ok: 'Оставить Super', cancel: 'Отменить подписку',
      onCancel: () => { s.premium.autoRenew = false; saveReceipt(); S.save(); toast('Автопродление отключено'); render(); } });
    const sr = $('#subRenew');
    if (sr) sr.onclick = () => { s.premium.autoRenew = true; saveReceipt(); S.save(); toast('Автопродление включено 👑'); render(); };
    $('#reset').onclick = () => confirmBox({ emoji: '⚠️', title: 'Сбросить весь прогресс?', text: 'Уроки, XP, Буузы, серия и покупки в магазине будут удалены. Это нельзя отменить.',
      ok: 'Сбросить', okClass: 'red', cancel: 'Отмена',
      onOk: () => { A.setMusic(false); if (native) bridge('setReminder', false, 0, 0); const C = window.BG_CLOUD; if (C && C.deleteSelf) C.deleteSelf().catch(() => {}); S.reset(); ui.onbStep = 0; ui.onbName = ''; ui.tab = 'home'; go('onboarding'); toast('Прогресс сброшен'); } });
  }

  /* ───────────────── Панель разработчика ─────────────────
     Вход: Настройки → 7 нажатий на «BuryatGo 1.0» внизу экрана.
     Логин и пароль хранятся не текстом, а в виде SHA-256 хэша с солью. */
  /* Панель разработчика открывается сразу, без логина и пароля */

  /* v1.11: все слова по модулям (для инструмента озвучки) */
  function devWordGroups() {
    const seen = {}, out = [];
    D.units.forEach((u, i) => {
      const ids = [];
      u.lessons.forEach(l => (l.words || []).forEach(id => { if (!seen[id] && D.words[id]) { seen[id] = 1; ids.push(id); } }));
      if (ids.length) out.push({ t: (i + 1) + '. ' + u.title, ids });
    });
    const rest = Object.keys(D.words).filter(id => !seen[id]);
    if (rest.length) out.push({ t: 'Другие', ids: rest });
    return out;
  }
  /* v1.11: установить активный модуль: все уроки до него пройдены, начиная с него — сброшены */
  function devSetModule(n) {
    const s = st();
    n = Math.max(1, Math.min(D.units.length, n | 0));
    D.units.forEach((u, i) => u.lessons.forEach(l => {
      if (i < n - 1) { const r = s.lessons[l.id] || { done: false, times: 0, best: 0 }; r.done = true; r.times = Math.max(1, r.times || 0); s.lessons[l.id] = r; }
      else delete s.lessons[l.id];
    }));
    S.save();
    const u = D.units[n - 1];
    toast('📘 Активный модуль: ' + n + '. ' + esc(u.title) + ((u.superOnly || u.premium) && !S.isPremium() ? ' (нужен Super)' : ''));
  }
  function devToolsHtml() {
    const s = st();
    const cur = currentGi(), curUnit = cur >= 0 ? D.units.indexOf(D.lessonIndex[cur].unit) + 1 : D.units.length;
    return `<h2 class="sub">Уроки</h2>
      <div class="set-group dev-pad">
        <div class="dev-row"><select id="devModule" class="dev-sel">${D.units.map((u, i) => `<option value="${i + 1}" ${i + 1 === curUnit ? 'selected' : ''}>${i + 1}. ${esc(u.title)}</option>`).join('')}</select><button class="btn small blue" id="devModBtn">Открыть досюда</button></div>
        <div class="muted dock-note">Все уроки до выбранного модуля станут пройденными. Сам модуль и всё после него начнутся заново.</div>
        <button class="btn small red" id="devClearLessons" style="margin-top:8px">Сбросить все уроки</button>
      </div>
      <h2 class="sub">Лига</h2>
      <div class="set-group dev-pad"><div class="dev-row"><select id="devLeague" class="dev-sel">${D.leagues.map((l, i) => `<option value="${i}" ${i === s.league ? 'selected' : ''}>${esc(l.name)} лига</option>`).join('')}</select></div>
        <div class="muted dock-note">Лига меняется сразу после выбора.</div></div>`;
  }
  function bindDevTools(scr) {
    const s = st();
    const lg = $('#devLeague', scr);
    if (lg) lg.onchange = () => { s.league = Math.max(0, Math.min(D.leagues.length - 1, +lg.value)); s.pendingLeagueResult = null; S.save(); sfx('coin'); toast('🏆 ' + esc(D.leagues[s.league].name) + ' лига'); };
    const mb = $('#devModBtn', scr);
    if (mb) mb.onclick = () => devSetModule(+$('#devModule', scr).value);
    const clr = $('#devClearLessons', scr);
    if (clr) clr.onclick = () => { s.lessons = {}; S.save(); toast('📘 Все уроки сброшены'); };
  }

  async function bindPayAdmin(scr) {
    const C = window.BG_CLOUD;
    const listEl = $('#promoList', scr);
    const walletIn = $('#payWallet', scr);
    const say = t => { if (listEl) listEl.textContent = t; };
    if (!C || !C.user || !C.user() || !C.readEvent) { say('Войдите в аккаунт, чтобы сохранять кошелёк и промокоды для всех.'); return; }
    let promos = {};
    try {
      const cfg = await C.readEvent('pay');
      if (walletIn && cfg && cfg.wallet) walletIn.value = cfg.wallet;
      promos = (await C.readEvent('promos')) || {};
      if (promos && Object.keys(promos).length) {
        promos = {};
        try { await C.writeEvent('promos', promos); } catch (e) {}
      }
    } catch (e) { say('Не удалось прочитать оплату: ' + (e.message || '')); return; }
    const draw = () => {
      const keys = Object.keys(promos);
      const builtin = Object.keys(D.promos || {});
      const rows = builtin.map(k => `<div>${esc(k)} · в игре${promos[k] && promos[k].off ? ' · выключен' : ''}</div>`).concat(keys.filter(k => !(D.promos || {})[k]).map(k => {
        const p = promos[k];
        return `<div>${esc(k)} · ${p.off ? 'выключен' : (p.type === 'super' ? 'Super' : (p.type === 'discount' ? 'скидка ' + (p.amount | 0) + ' ₽' : '+' + (p.amount | 0) + ' бууз'))} <button type="button" data-promo-off="${esc(k)}">убрать</button></div>`;
      }));
      if (listEl) listEl.innerHTML = rows.join('') || 'Промокодов пока нет';
      $$('[data-promo-off]', scr).forEach(b => { b.onclick = async () => {
        const k = b.getAttribute('data-promo-off');
        promos[k] = { off: true };
        try { await C.writeEvent('promos', promos); draw(); toast('Промокод выключен'); }
        catch (e) { toast(e.message || 'Не сохранилось'); }
      }; });
    };
    draw();
    const saveBtn = $('#paySave', scr);
    if (saveBtn) saveBtn.onclick = async () => {
      const wallet = String(walletIn.value || '').replace(/\D/g, '');
      if (!/^41001\d{6,12}$/.test(wallet)) { toast('Номер кошелька ЮMoney начинается с 41001'); return; }
      try {
        await C.writeEvent('pay', { wallet, sum: D.prices.lifetime });
        payCfgCache({ wallet, sum: D.prices.lifetime });
        toast('Кошелёк сохранён. Оплата Super включена');
      } catch (e) { toast(e.message || 'Не сохранилось'); }
    };
    const addBtn = $('#promoAdd', scr);
    if (addBtn) addBtn.onclick = async () => {
      const code = String($('#promoNew', scr).value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const type = $('#promoType', scr).value;
      const amount = Math.max(0, parseInt($('#promoAmt', scr).value, 10) || 0);
      if (code.length < 4) { toast('Код от 4 символов, латиница и цифры'); return; }
      if (type === 'buuza' && !amount) { toast('Укажите, сколько бууз'); return; }
      promos[code] = type === 'super' ? { type: 'super' } : { type: 'buuza', amount };
      try { await C.writeEvent('promos', promos); $('#promoNew', scr).value = ''; draw(); toast('Промокод ' + code + ' работает'); }
      catch (e) { toast(e.message || 'Не сохранилось'); }
    };
  }

  function renderDeveloper(scr) {
    if (!isOwner()) { setTimeout(() => go('settings'), 0); return; }
    if (devRemembered()) ui.devAuth = true;
    if (!ui.devAuth) { setTimeout(() => go('settings'), 0); return; }
    const s = st();
    const head = `<div class="back-head"><button class="icon-btn" id="devBack" aria-label="Назад">←</button><h1 class="title" style="margin:0">Для разработчика</h1></div>`;
    const prem = S.isPremium();
    scr.innerHTML = `<div class="view pad dev-page">${head}
      <div class="dev-hero">
        <div><div class="k">Буузы</div><div class="big" id="devBz">${fmt(s.buzzy)}</div></div>
        <div><div class="k">Опыт</div><div class="big">${fmt(s.xp || 0)}</div></div>
        <div><div class="k">Серия</div><div class="big">${s.streak || 0}</div></div>
      </div>
      <h2 class="sub">Буузы</h2>
      <div class="set-group dev-pad">
        <div class="dev-grid">${[-1000, -100, 100, 1000, 5000, 25000].map(v => `<button class="btn small ${v < 0 ? 'red' : 'blue'}" data-dz="${v}">${v > 0 ? '+' : '−'}${Math.abs(v)}</button>`).join('')}</div>
        <div class="dev-row"><input type="number" id="devAmt" inputmode="numeric" min="1" step="1" placeholder="Сумма"><button class="btn small" id="devAdd">Начислить</button><button class="btn small red" id="devSub">Списать</button></div>
        <div class="dev-row"><input type="number" id="devSet" inputmode="numeric" min="0" step="1" value="${s.buzzy}"><button class="btn small blue" id="devSetBtn">Точный баланс</button></div>
      </div>
      <h2 class="sub">Двор</h2>
      <div class="set-group dev-pad">
        <div class="dev-row"><span class="dev-lbl">🐑 Овцы</span><input type="number" id="devSheep" min="0" max="${D.sheepMax}" step="1" value="${petsState().sheep}"><button class="btn small blue" id="devSheepSet">Ок</button></div>
        <div class="dev-grid" style="margin-top:8px">
          <button class="btn small blue" id="devDog">${s.dog ? 'Убрать собаку' : 'Завести собаку'}</button>
          <button class="btn small blue" id="devHorse">Выдать коня</button>
          <button class="btn small" id="devNyReset">Подарок заново</button>
          <button class="btn small" id="devItems">Выдать вещи</button>
        </div>
        <div class="muted dock-note">Овцы, собака и конь появляются у юрты в профиле. «Подарок заново» даёт снова поймать подарок этого ивента. «Выдать вещи» кладёт одежду и предметы магазина в инвентарь.</div>
      </div>
      <h2 class="sub">Серия и заморозки</h2>
      <div class="set-group dev-pad">
        <div class="dev-row"><span class="dev-lbl">🔥 Серия</span><input type="number" id="devStreak" min="0" step="1" value="${s.streak || 0}"><button class="btn small blue" id="devStreakSet">Ок</button></div>
        <div class="dev-row"><span class="dev-lbl">🧊 Заморозки</span><input type="number" id="devFreeze" min="0" max="2" step="1" value="${s.freezes || 0}"><button class="btn small blue" id="devFreezeSet">Ок</button></div>
      </div>
      <h2 class="sub">Подписка</h2>
      <div class="set-group">
        <div class="set-row"><div class="lb">👑 BuryatGo Super<small>${prem ? 'Активна ' + premUntil(s.premium) : 'Выключена'}</small></div><button class="switch ${prem ? 'on' : ''}" id="devPrem" role="switch" aria-checked="${prem}"></button></div>
      </div>
      <h2 class="sub">Оплата и промокоды</h2>
      <div class="set-group dev-pad">
        <div class="dev-row"><input id="payWallet" inputmode="numeric" maxlength="20" placeholder="Кошелёк ЮMoney, 41001…"><button class="btn small blue" id="paySave" type="button">Сохранить</button></div>
        <div class="muted dock-note">Сюда приходят 500 ₽ за Super или 99 ₽ за один модуль. Пока кошелёк пустой, кнопка покупки не выдаёт.</div>
        <div class="dev-row" style="margin-top:8px"><input id="promoNew" maxlength="24" autocapitalize="characters" placeholder="ПРОМОКОД"><select id="promoType" class="dev-sel"><option value="super">Super</option><option value="buuza">Буузы</option></select><input id="promoAmt" type="number" min="1" placeholder="Сумма" style="max-width:88px"><button class="btn small" id="promoAdd" type="button">Добавить</button></div>
        <div id="promoList" class="muted dock-note">Загрузка промокодов…</div>
      </div>
      <h2 class="sub">Новогодняя ночь</h2>
      <div class="set-group dev-pad">
        <div class="muted dock-note" id="nyStatus">Проверяем статус ивента…</div>
        <button class="btn gold" id="nyStart">🎄 Запустить сейчас</button>
        <div class="dev-row" style="margin-top:8px"><input type="datetime-local" id="nyWhen"><button class="btn small blue" id="nyPlan">Поставить таймер</button></div>
        <button class="btn ghost dark" id="nyStop" style="margin-top:8px">Остановить и сбросить</button>
        <div class="muted dock-note">Запускать и ставить время может только администратор. Игроки увидят ивент в назначенный момент, каждый аккаунт — один раз.</div>
      </div>
      ${devXpHtml()}
      ${wxDevHtml()}
      ${devToolsHtml()}
      <p class="disclaimer">Панель только для администратора. Игроки её не видят и не могут запустить ивент.</p>
      <button class="btn ghost dark" id="devOut">Закрыть панель</button>
      <h2 class="sub">Баны</h2>
      <div class="set-group dev-pad" id="banBox"><div class="muted dock-note">Загрузка списка…</div></div>
      <div id="devDock" class="dev-dock is-loading" aria-busy="true"><div class="dock-title">Игроки</div><div class="dev-skel"></div></div></div>`;
    const change = (d) => {
      d = Math.trunc(d); if (!d) return;
      const before = s.buzzy;
      s.buzzy = Math.max(0, s.buzzy + d); S.save();
      const real = s.buzzy - before;
      $('#devBz').textContent = fmt(s.buzzy); renderTop();
      sfx(real > 0 ? 'coin' : 'click');
      toast((real >= 0 ? '+' : '−') + Math.abs(real) + ' <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false> · баланс ' + fmt(s.buzzy));
    };
    $$('[data-dz]', scr).forEach(b => { b.onclick = () => change(+b.dataset.dz); });
    const amt = () => { const v = Math.abs(parseInt($('#devAmt').value, 10)); if (!v) { toast('Введите сумму'); return 0; } return Math.min(v, 1000000); };
    $('#devAdd').onclick = () => { const v = amt(); if (v) change(v); };
    $('#devSub').onclick = () => { const v = amt(); if (v) change(-v); };
    $('#devPrem').onclick = () => {
      if (S.isPremium()) s.premium = null;
      else s.premium = { plan: 'lifetime', since: S.today(), until: LIFETIME_UNTIL, autoRenew: false, dev: true };
      saveReceipt(); S.save();
      toast(S.isPremium() ? '👑 Super включён' : 'Super выключен');
      render();
    };
    bindPayAdmin(scr);
    $('#devBack').onclick = devClose;
    $('#devStreakSet').onclick = () => { s.streak = Math.max(0, parseInt($('#devStreak').value, 10) || 0); s.bestStreak = Math.max(s.bestStreak || 0, s.streak); S.save(); renderTop(); toast('🔥 Серия: ' + s.streak); };
    $('#devFreezeSet').onclick = () => { s.freezes = Math.max(0, Math.min(2, parseInt($('#devFreeze').value, 10) || 0)); S.save(); toast('🧊 Заморозки: ' + s.freezes); };
    $('#devSheepSet').onclick = () => { const p = petsState(); p.sheep = Math.max(0, Math.min(D.sheepMax, parseInt($('#devSheep').value, 10) || 0)); S.save(); toast('🐑 Овец: ' + p.sheep); };
    $('#devDog').onclick = () => { s.dog = s.dog ? null : { name: 'Банхар', house: true }; S.save(); toast(s.dog ? '🐕 Собака заведена' : 'Собака убрана'); render(); };
    $('#devHorse').onclick = () => {
      const hs = horseState();
      if (hs.lucky || hs.owned.length) { toast('Конь уже есть'); return; }
      const pick = D.horses[Math.floor(Math.random() * D.horses.length)];
      hs.lucky = pick.id; S.save(); toast('🐎 Выдан конь: ' + pick.name);
    };
    $('#devNyReset').onclick = () => { s.nyGift = null; s.nySeen = ''; nyMark(''); toast('🎁 Этот ивент можно поймать снова'); };
    $('#devItems').onclick = () => {
      let n = 0;
      (D.items || []).forEach(it => { if (!it || !it.id || it.consumable || it.revive || it.food) return; if (s.owned.indexOf(it.id) < 0) { s.owned.push(it.id); n++; } });
      S.save(); toast(n ? '🧥 Выдано предметов: ' + n : 'Все вещи уже есть');
    };
    $('#devSetBtn').onclick = () => { if (setExactBuzzy($('#devSet').value)) $('#devSet').value = st().buzzy; };
    $('#nyStart').onclick = () => nyAdmin(true, Date.now());
    $('#nyPlan').onclick = () => {
      const raw = $('#nyWhen').value;
      const when = raw ? new Date(raw).getTime() : 0;
      if (!when || when < Date.now() - 60000) { toast('Выберите время в будущем'); return; }
      nyAdmin(true, when);
    };
    $('#nyStop').onclick = () => nyAdmin(false);
    refreshNyStatus();
    bindDevTools(scr);
    wxDevBind(scr);
    devXpBind(scr);
    $('#devOut').onclick = devClose;
    loadBanBox();
    loadDevDock();
  }

  /* Дополнительная панель (подгружается после входа): точный баланс + живые игроки */
  function setExactBuzzy(v) {
    const s = st();
    v = Math.trunc(Number(v));
    if (!isFinite(v) || v < 0) { toast('Введите число от 0'); return false; }
    s.buzzy = Math.min(v, 10000000); S.save();
    const b = $('#devBz'); if (b) b.textContent = fmt(s.buzzy);
    renderTop(); sfx('coin'); haptic('success');
    toast('Баланс установлен: ' + fmt(s.buzzy) + ' <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false>');
    return true;
  }
  function agoText(ms) {
    const m = Math.max(0, Math.round((Date.now() - (ms || 0)) / 100000));
    if (m < 3) return 'онлайн';
    if (m < 60) return m + ' мин назад';
    if (m < 1440) return Math.round(m / 60) + ' ч назад';
    return Math.round(m / 1440) + ' дн назад';
  }
  function loadDevDock() {
    const dock = $('#devDock'); if (!dock) return;
    const s = st();
    const hide = window.BG_CLOUD && BG_CLOUD.readPurged ? BG_CLOUD.readPurged().catch(() => []) : Promise.resolve([]);
    Promise.all([devPlayersFetch(), hide]).then(([res, purged]) => {
      if (!$('#devDock')) return;
      const gone = new Set(purged || []);
      const list = (res.players || []).filter(p => !gone.has(p.uid) && !gone.has(p.id)).slice().sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
      ui.devPlayers = list;
      dock.classList.remove('is-loading'); dock.removeAttribute('aria-busy');
      dock.innerHTML = `<div class="dock-title">Игроки онлайн</div>
        <div class="dev-live"><div><b id="devLiveN">${list.filter(isLive).length}</b><small><i class="dot on"></i> онлайн</small></div><div><b>${list.filter(p => Date.now() - (p.lastSeen || 0) < 864e5).length}</b><small>за сутки</small></div><div><b id="devLiveAll">${list.length}</b><small>всего</small></div></div>
        ${res.source === 'cloud' ? '<div class="muted dock-note">Все игроки с аккаунтом. Онлайн — активность за 3 минуты.</div>' : `<div class="muted dock-note">${esc(liveNote(res.cloudErr))}</div>`}
        <div class="set-group dev-players">${list.map(p => `<button class="dev-player" data-pid="${esc(p.id)}">
            <span class="dp-av">${M.svg(p.equip || {}, { full: true, cls: 'static' })}</span>
            <span class="dp-main"><b>${esc(p.name || 'Игрок')}${p.id === s.playerId ? ' <em>(вы)</em>' : ''}${p.premium ? ' 👑' : ''}</b>
              <small><i class="dot ${agoText(p.lastSeen) === 'онлайн' ? 'on' : ''}"></i>${agoText(p.lastSeen)} · ${esc(p.app || 'версия не указана')} · ${fmt(p.xp || 0)} XP</small></span>
            <span class="dp-bz">${fmt(p.buzzy || 0)} <img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false></span></button>`).join('') || '<div class="set-row">Активных игроков нет</div>'}</div>
        <button class="btn ghost dark" id="devReload">↻ Обновить список</button>`;
      $('#devReload').onclick = () => { dock.classList.add('is-loading'); loadDevDock(); };
      $$('.dev-player', dock).forEach(b => { b.onclick = () => { const p = ui.devPlayers.find(x => x.id === b.dataset.pid); if (p) devPlayerModal(p); }; });
    });
  }
  function devPlayerModal(p) {
    const me = p.id === st().playerId;
    const acc = p.answers ? Math.round((p.correct || 0) / p.answers * 100) + '%' : '—';
    const lg = D.leagues[p.league || 0] || D.leagues[0];
    const cells = [
      ['⚡ Опыт', fmt(p.xp || 0) + ' XP'], ['📅 За неделю', fmt(p.weekXp || 0) + ' XP'],
      ['🥟 Буузы', fmt(p.buzzy || 0)], ['💰 Заработано', fmt(p.buzzyEarned || 0)],
      ['🔥 Серия', (p.streak || 0) + ' · рекорд ' + (p.bestStreak || 0)], ['🧊 Заморозки', p.freezes || 0],
      ['🏆 Лига', esc(lg.name)], ['📘 Уроков', (p.lessonsDone || 0) + ' из ' + D.lessonIndex.length],
      ['📖 Слов', p.words || 0], ['🎯 Точность', acc],
      ['✨ Идеальных', p.perfect || 0], ['🛍️ Покупок', (p.purchases || 0) + ' · предметов ' + (p.owned || 0)],
      ['👑 Super', p.premium ? (p.premiumUntil === LIFETIME_UNTIL ? 'навсегда' : 'до ' + humanDate(p.premiumUntil)) : 'нет'], ['🎯 Цель', (p.dailyGoal || 0) + ' XP/день'],
      ['📦 Версия', esc(p.app || 'ещё не сообщил')], ['🗓️ С нами с', p.createdAt ? humanDate(p.createdAt) : '—'], ['🟢 Активность', agoText(p.lastSeen)]
    ];
    const m = openModal(`<div class="dp-modal"><div class="dp-head"><span class="dp-av big">${M.svg(p.equip || {}, { full: true, cls: 'static', mood: 'happy' })}</span>
        <div><div class="title" style="margin:0">${esc(p.name || 'Игрок')}</div><div class="muted" style="font-size:12px;font-weight:700">ID ${esc(String(p.id).slice(0, 12))} · ${esc(p.device || '')}</div></div></div>
      <div class="dp-grid">${cells.map(c => `<div class="dp-cell"><small>${c[0]}</small><b>${c[1]}</b></div>`).join('')}</div>
      ${me ? `<div class="dev-row" style="margin-top:12px"><input type="number" id="dpSet" min="0" step="1" value="${st().buzzy}"><button class="btn small blue" id="dpSetBtn">Установить Буузы</button></div>` : '<p class="disclaimer">Баланс можно точно изменить только на устройстве игрока.</p>'}
      <div class="dev-row" style="margin-top:10px"><input id="banReason" placeholder="Причина бана" value="Нарушение правил"></div>
      <p class="disclaimer">Два разных бана. Аккаунт — только этот профиль. IP — любой, кто зайдёт с этого адреса.</p>
      <button class="btn red" id="banAcc" type="button">Заблокировать аккаунт</button>
      <button class="btn red" id="banIp" type="button" style="margin-top:8px">Забанить по IP${p.ip ? '' : ' (нет IP)'}</button>
      <button class="btn blue" id="unbanGo" type="button" style="margin-top:8px">Разбанить</button>
      <p class="disclaimer">Удаление — не бан. Профиль пропадает из базы и из списка игроков.</p>
      <button class="btn red" id="wipeGo" type="button">Удалить профиль из базы</button>
      <button class="btn" data-ok style="margin-top:12px">Закрыть</button></div>`);
    $('[data-ok]', m).onclick = closeModal;
    if (me) $('#dpSetBtn', m).onclick = () => { if (setExactBuzzy($('#dpSet', m).value)) { closeModal(); loadDevDock(); } };
    $('#banAcc', m).onclick = () => punishPlayer(p, 'account');
    $('#banIp', m).onclick = () => punishPlayer(p, 'ip');
    $('#unbanGo', m).onclick = () => liftBan(p);
    $('#wipeGo', m).onclick = () => purgePlayer(p);
  }

  function showBan(b) {
    if (!b || document.getElementById('banWall')) return;
    const wall = document.createElement('div');
    wall.id = 'banWall';
    wall.innerHTML = `<div class="ban-card"><div class="big-emo">🚫</div><h2>Ваш аккаунт заблокирован в данной игре.</h2><p>Причина: ${esc(b.reason || 'Нарушение правил')}</p></div>`;
    document.body.appendChild(wall);
  }
  function enforceBan() {
    const C = window.BG_CLOUD;
    if (!C || !C.checkBan || !C.user()) return;
    C.checkBan().then(b => {
      const wall = document.getElementById('banWall');
      if (b) showBan(b);
      else if (wall) { wall.remove(); toast('Блокировка снята'); render(); }
    }).catch(() => {});
    if (C.checkPurge) C.checkPurge().then(gone => {
      if (!gone) return;
      try { window.BG_STORE.reset(); } catch (e) {}
      location.reload();
    }).catch(() => {});
    if (C.readGuard && !isOwner() && Date.now() - (ui.acAt || 0) > 60000) {
      ui.acAt = Date.now();
      C.readGuard().then(g => { if (g && g.ban) showBan({ reason: g.ban }); }).catch(() => {});
    }
  }
  function loadBanBox() {
    const box = $('#banBox'); if (!box || !window.BG_CLOUD || !BG_CLOUD.readBans) return;
    BG_CLOUD.readBans().then(list => {
      if (!$('#banBox')) return;
      if (!list.length) { $('#banBox').innerHTML = '<div class="muted dock-note">Банов нет.</div>'; return; }
      $('#banBox').innerHTML = list.map(b => `<div class="dev-row ban-row"><div><b>${esc(b.name || 'Игрок')}</b><small>${b.kind === 'ip' || (!b.uid && b.ip) ? 'IP ' + esc(b.ip) : 'Аккаунт'} · ${esc(b.reason || '')}</small></div><button class="btn small blue" data-unban="${esc(b.id)}" data-uid="${esc(b.uid || '')}" data-ip="${esc(b.ip || '')}">Разбанить</button></div>`).join('');
      $$('[data-unban]', $('#banBox')).forEach(btn => { btn.onclick = () => liftBan({ id: btn.dataset.unban, uid: btn.dataset.uid, ip: btn.dataset.ip }); });
    }).catch(() => { if ($('#banBox')) $('#banBox').innerHTML = '<div class="muted dock-note">Список банов недоступен. Войдите в аккаунт.</div>'; });
  }
  async function liftBan(p) {
    const C = window.BG_CLOUD;
    if (!C || !C.user()) { toast('Сначала войдите в аккаунт'); return; }
    try {
      await C.unban([p.id, p.uid, p.ip].filter(Boolean));
      if (p.uid && C.pardon) await C.pardon(p.uid).catch(() => {});
      const wall = document.getElementById('banWall'); if (wall) wall.remove();
      toast('Бан снят');
      if (modalOpen()) closeModal();
      loadBanBox();
    } catch (e) { toast(e.message || 'Не удалось снять бан'); }
  }
  async function purgePlayer(p) {
    const C = window.BG_CLOUD;
    if (!C || !C.user()) { toast('Сначала войдите в аккаунт'); return; }
    const uid = p.uid || p.id;
    if (!uid) { toast('Нет id профиля'); return; }
    try {
      const res = await C.purgeAccount(uid);
      ui.devPlayers = (ui.devPlayers || []).filter(x => x.uid !== uid && x.id !== uid);
      closeModal();
      toast(res.user && res.presence ? 'Профиль удалён из базы' : 'Профиль убран из списка. Запись в базе сотрётся, как только игра этого игрока выйдет в сеть');
      loadDevDock();
    } catch (e) { toast(e.message || 'Не удалось удалить профиль'); }
  }
  async function punishPlayer(p, mode) {
    const C = window.BG_CLOUD;
    if (!C || !C.user()) { toast('Сначала войдите в аккаунт'); return; }
    const reason = ($('#banReason') && $('#banReason').value || '').trim() || 'Нарушение правил';
    const byIp = mode === 'ip';
    if (byIp && !p.ip) { toast('IP ещё нет. Игрок должен быть онлайн'); return; }
    if (!byIp && !p.uid && !p.id) { toast('У игрока нет аккаунта'); return; }
    try {
      await C.banPlayer({ mode: byIp ? 'ip' : 'account', uid: p.uid || p.id || '', ip: p.ip || '', name: p.name || '', reason });
      closeModal();
      toast(byIp ? 'IP забанен' : 'Аккаунт заблокирован');
      loadBanBox();
    } catch (e) { toast(e.message || 'Не удалось записать бан'); }
  }
  const RECEIPT_KEY = 'buryatgo_receipt_v1';
  function saveReceipt() { try { localStorage.setItem(RECEIPT_KEY, JSON.stringify(st().premium)); } catch (e) {} }
  function restorePurchases() {
    let r = null;
    try { r = JSON.parse(localStorage.getItem(RECEIPT_KEY) || 'null'); } catch (e) { r = null; }
    if (r && r.until && S.diffDays(S.today(), r.until) >= 0) {
      st().premium = r; S.save();
      toast('♻️ Super восстановлена ' + premUntil(r));
      if (modalOpen()) closeModal();
      render();
    } else toast('Активных покупок не найдено');
  }

  let payPromo = null;
  function clearPayPromo() {
    payPromo = null;
    const s = st();
    if (s.promoOff) { s.promoOff = null; S.save(); }
  }
  function superPrice() {
    const s = st();
    if (!payPromo && s.promoOff && s.promoOff.price) payPromo = s.promoOff;
    const list = D.prices.lifetime;
    const sale = D.prices.sale || list;
    if (payPromo && payPromo.price) return { base: list, sale, off: Math.max(0, sale - payPromo.price), price: payPromo.price };
    return { base: list, sale, off: 0, price: sale };
  }
  function dayLimitModal() {
    const d = dayMods();
    openModal(`<div class="big-emo">🌙</div><h2>На сегодня хватит</h2>
      <p>Без Super за день можно начать только 3 новых модуля. Сегодня уже ${d.ids.length} из 3. Старые модули можно повторять. Super снимает лимит.</p>
      <button class="btn" data-ok>Понятно</button>`, { center: true });
    $('[data-ok]').onclick = () => closeModal();
  }
  function openModuleOffer(unitId) {
    const unit = D.units.find(u => u.id === unitId);
    if (!unit) { openPaywall(); return; }
    const sp = superPrice();
    const m = openModal(`<div class="big-emo">${unit.icon}</div><h2>${esc(unit.title)}</h2>
      <p>Этот модуль можно купить отдельно или открыть все сразу в Super.</p>
      <div class="stack">
        <button class="btn" id="buyOne">Купить этот модуль · ${fmt(D.prices.module)} ₽</button>
        <button class="btn gold" id="buyAll">Super навсегда · ${fmt(sp.price)} ₽ <s style="opacity:.7">${fmt(sp.base)}</s></button>
      </div>`);
    $('#buyOne', m).onclick = () => startPayment({ type: 'module', unitId: unit.id, title: unit.title });
    $('#buyAll', m).onclick = () => startPayment({ type: 'super' });
  }
  function openPaywall(keepPromo) {
    if (S.isPremium()) { toast('👑 BuryatGo Super уже активна'); return; }
    if (!keepPromo) clearPayPromo();
    const sp = superPrice();
    const priceHtml = `<span class="pp"><s style="opacity:.55;font-weight:700">${fmt(sp.base)} ₽</s><br>${fmt(sp.price)} ₽<small>${sp.off ? 'со скидкой' : 'в игре'}</small></span>`;
    const m = openModal(`<div class="paywall">
      <button class="x-btn" id="pwClose" style="position:absolute;top:14px;left:14px;color:#fff" aria-label="Закрыть">✕</button>
      <div class="pw-hero"><div class="pm">${M.svg({ hat: 'malgai_gold', outfit: 'degel_gold', hand: null, acc: null }, { mood: 'happy', cls: 'wave' })}</div>
        <h1>BuryatGo <span>Super</span></h1><p>Учите бурятский без ограничений — навсегда</p></div>
      <div class="pw-feats">
        <div class="pw-feat"><div class="fi">🔓</div><div><b>Все модули после третьего</b><br><small>Бесплатно — модули 1–3, и не больше 3 новых в день. Super снимает лимит и открывает остальные. Один модуль можно купить за ${fmt(D.prices.module)} ₽</small></div></div>
        <div class="pw-feat"><div class="fi"><img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false></div><div><b>Двойные Буузы + 1000 сразу</b><br><small>Бонус 1000 Бууз при покупке, далее ×2 за уроки и серии</small></div></div>
        <div class="pw-feat"><div class="fi">🧥</div><div><b>Праздничный дэгэл</b><br><small>Эксклюзивная одежда для Бато</small></div></div>
        <div class="pw-feat"><div class="fi">❤️</div><div><b>Поддержка языка</b><br><small>Помогаете создавать новые уроки</small></div></div>
      </div>
      <div class="plans">
        <div class="plan on"><span class="best">Скидка</span><span class="radio"></span>
          <span class="pn"><b>Навсегда</b><small>Было ${fmt(sp.base)} ₽</small></span>${priceHtml}</div>
      </div>
      <div class="pw-warn" role="alert">⚠️ <b>Внимание! Покупка является безвозвратной, денежные средства за подписку не возвращаются.</b></div>
      <button class="btn gold" id="pwBuy" data-silent>Оплатить картой ${fmt(sp.price)} ₽</button>
      <div class="pw-promo"><div class="dev-row"><input type="text" id="pwCode" maxlength="24" autocomplete="off" autocapitalize="characters" placeholder="Промокод" aria-label="Промокод"><button class="btn small blue" id="pwApply" type="button">Применить</button></div>
        <p class="pw-promo-hint">${sp.off ? 'Скидка ' + fmt(sp.off) + ' ₽ уже применена. К оплате ' + fmt(sp.price) + ' ₽.' : 'Цена в посте 999 ₽. В игре сейчас ' + fmt(sp.sale) + ' ₽. За день можно пройти 3 модуля.'}</p></div>
      <div class="pw-links"><button class="link" id="pwRestore">Восстановить покупки</button></div>
      <p class="pw-legal">Оплачивая, вы соглашаетесь с <a href="offer.html" target="_blank">публичной офертой</a>. Доступ предоставляется после подтверждения оплаты. Возврат не производится после предоставления доступа.</p>
    </div>`, { full: true });
    $('#pwClose', m).onclick = () => { clearPayPromo(); closeModal(); };
    $('#pwRestore', m).onclick = restorePurchases;
    $('#pwBuy', m).onclick = () => startPayment({ type: 'super' });
    const inp = $('#pwCode', m);
    $('#pwApply', m).onclick = () => applyPromo(inp.value);
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); applyPromo(inp.value); } };
  }

  const PAY_KEY = 'bg_pay_pending';
  function payCfgCache(v) {
    if (v) { try { localStorage.setItem('bg_pay_cfg', JSON.stringify(v)); } catch (e) {} return v; }
    try { return JSON.parse(localStorage.getItem('bg_pay_cfg') || 'null'); } catch (e) { return null; }
  }
  async function loadPayCfg() {
    const C = window.BG_CLOUD;
    if (C && C.user && C.user() && C.readEvent) {
      try {
        const v = await C.readEvent('pay');
        if (v && typeof v === 'object') return payCfgCache(v);
      } catch (e) {}
    }
    return payCfgCache();
  }
  async function loadCloudPromos() {
    const C = window.BG_CLOUD;
    if (!C || !C.user || !C.user() || !C.readEvent) return {};
    try {
      const v = await C.readEvent('promos');
      return v && typeof v === 'object' ? v : {};
    } catch (e) { return {}; }
  }
  function grantSuperDays(days) {
    const s = st();
    if (isLifetime(s.premium)) { toast('Super уже навсегда'); return; }
    days = Math.max(1, days | 0);
    const base = (s.premium && s.premium.until && s.premium.until >= S.today()) ? s.premium.until : S.today();
    const until = S.addDays(base, days);
    s.premium = { plan: 'promo', since: (s.premium && s.premium.since) || S.today(), until, autoRenew: false, via: 'promo' };
    s.promoOff = null;
    S.save(); renderTop();
    sfx('complete'); haptic('success'); confetti();
    toast('К сроку добавлено ' + days + ' дн. Super до ' + humanDate(until));
  }
  function grantSuper(via) {
    const s = st();
    if (window.BG_GUARD && via !== 'yookassa') window.BG_GUARD.trustPremium();
    const bonus = via === 'promo' ? 0 : 1000;
    s.premium = { plan: 'lifetime', since: S.today(), until: LIFETIME_UNTIL, autoRenew: false, via: via || 'pay' };
    s.promoOff = null;
    if (bonus) { s.buzzy += bonus; s.buzzyEarned += bonus; }
    saveReceipt(); S.save(); renderTop();
    const ok = openModal(`<div class="r-m jump" style="width:140px;margin:0 auto">${M.svg({ hat: 'malgai_gold', outfit: 'degel_gold', hand: null, acc: null }, { mood: 'happy', cls: 'wave' })}</div>
      <h2>Добро пожаловать в Super! 👑</h2>
      <p>Все модули открыты навсегда. Баярлаа!</p>
      ${bonus ? `<div class="bonus-pill"><img class=bz-ic src=assets/images/buuza-icon.png alt=Буузы draggable=false> +${bonus} ${plural(bonus, ['Бууза', 'Буузы', 'Бууз'])} на счёт</div>` : ''}
      <button class="btn gold" data-ok>${(horseState().owned.length || horseState().freeUsed) ? 'Начать учиться' : '🐎 Выбрать коня'}</button>`, { center: true, onClose: () => { if (ui.view !== 'lesson') render(); } });
    sfx('complete'); if (bonus) setTimeout(() => sfx('coin'), 450); haptic('success'); confetti();
    $('[data-ok]', ok).onclick = () => { if (horseState().owned.length || horseState().freeUsed) closeModal(); else horsePicker(() => { if (ui.view !== 'lesson') render(); }); };
  }
  async function startPayment(kind) {
    kind = kind || { type: 'super' };
    const C = window.BG_CLOUD;
    if (!C || !C.user || !C.user() || !C.yooPay) { toast('Войдите в аккаунт'); return; }
    const promo = (typeof payPromo !== 'undefined' && payPromo && payPromo.code) || '';
    try {
      const res = await C.yooPay({ kind: kind.type, unitId: kind.unitId || '', promo });
      if (!res || !res.url || !res.id) { toast('Оплата не открылась'); return; }
      try { localStorage.setItem('bg_yk_id', res.id); } catch (e) {}
      location.href = res.url;
    } catch (e) {
      haptic('error');
      toast(e.message || 'Оплата ещё не подключена');
    }
  }
  function grantModule(unitId) {
    const unit = D.units.find(u => u.id === unitId);
    const s = st();
    if (window.BG_GUARD) window.BG_GUARD.trustModules();
    if (!Array.isArray(s.boughtModules)) s.boughtModules = [];
    if (s.boughtModules.indexOf(unitId) < 0) s.boughtModules.push(unitId);
    S.save();
    closeModal();
    sfx('complete'); haptic('success'); confetti();
    toast('🔓 Модуль открыт: ' + (unit ? unit.title : ''));
    render();
  }
  async function consumePayReturn() {
    let label = '';
    try { label = new URLSearchParams(location.search).get('paysuper') || ''; } catch (e) {}
    if (label === 'yk') {
      try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
      let id = '';
      try { id = localStorage.getItem('bg_yk_id') || ''; } catch (e) {}
      const C = window.BG_CLOUD;
      if (!id || !C || !C.yooConfirm) { toast('Оплата не подтвердилась. Если деньги списались, напишите в Telegram'); return; }
      try {
        const res = await C.yooConfirm(id);
        if (!res || !res.ok) {
          if (!res || !res.pending) { try { localStorage.removeItem('bg_yk_id'); } catch (e) {} }
          toast('Оплата не подтвердилась. Если деньги списались, напишите в Telegram');
          return;
        }
        if (C.sealPay) {
          let sealed = null, sealDown = false;
          try { sealed = await C.sealPay(id); } catch (e) { sealDown = true; }
          if (sealed && sealed.ok) {
            try { localStorage.removeItem('bg_yk_id'); } catch (e) {}
            try {
              const remote = await C.pull();
              if (remote && remote.state) {
                if (window.BG_GUARD) BG_GUARD.accept(remote.state);
                S.state = remote.state;
                if (S.state.admin && !isOwner()) S.state.admin = false;
                S.save();
              }
            } catch (e2) {}
            toast(sealed.kind === 'module' ? 'Модуль открыт' : 'Super включена');
            render();
            return;
          }
          if (!sealDown) {
            try { localStorage.setItem('bg_yk_id', id); } catch (e) {}
            toast(sealed && sealed.pending ? 'Платёж ещё обрабатывается. Откройте игру через минуту' : 'Оплата не подтвердилась. Если деньги списались, напишите в Telegram');
            return;
          }
        }
        try { localStorage.removeItem('bg_yk_id'); } catch (e) {}
        if (res.kind === 'module' && res.unitId) grantModule(res.unitId);
        else if (!S.isPremium()) grantSuper('pay');
        else toast('Super уже активна');
      } catch (e) {
        toast('Оплата не подтвердилась. Если деньги списались, напишите в Telegram');
      }
      return;
    }
    if (!label) return;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
    let pending = null;
    try { pending = JSON.parse(localStorage.getItem(PAY_KEY) || 'null'); } catch (e) {}
    try { localStorage.removeItem(PAY_KEY); } catch (e) {}
    if (!pending || pending.label !== label || Date.now() - pending.at > 45 * 60 * 1000) {
      toast('Оплата не подтвердилась. Если деньги списались, напишите в Telegram');
      return;
    }
    if (pending.kind === 'module' && pending.unitId) {
      if (hasModule(D.units.find(u => u.id === pending.unitId) || { id: pending.unitId, superOnly: true })) {
        toast('Этот модуль уже открыт'); return;
      }
      grantModule(pending.unitId);
      return;
    }
    if (S.isPremium()) { toast('👑 Super уже активна'); return; }
    grantSuper('pay');
  }

  async function applyPromo(raw) {
    const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) { toast('Введите промокод'); return; }
    const p = (D.promos || {})[code];
    const s = st();
    if (!Array.isArray(s.usedPromos)) s.usedPromos = [];
    if (!p) {
      const C = window.BG_CLOUD;
      if (!C || !C.user || !C.user()) { toast('Войдите в аккаунт, чтобы активировать промокод'); return; }
      const gift = C.readGift ? await C.readGift(code) : null;
      if (!gift) { haptic('error'); sfx('wrong'); toast('Промокод не найден'); return; }
      if (gift.used) { haptic('error'); toast('Этот промокод уже использован'); return; }
      const got = C.giftInvites ? await C.giftInvites(gift.ref) : 0;
      if (got < (gift.tier || 99)) { haptic('error'); toast('Этот код ещё не заработан'); return; }
      const claimed = await C.claimGift(code);
      if (!claimed) { toast('Не удалось активировать. Попробуйте ещё раз'); return; }
      if (gift.tier === 3) {
        const sale = (D.prices && (D.prices.sale || D.prices.lifetime)) || 0;
        const price = Math.max(1, sale - 100);
        payPromo = { code, price };
        s.promoOff = { code, price };
        if (!Array.isArray(s.giftLog)) s.giftLog = [];
        if (s.giftLog.indexOf(code) < 0) s.giftLog.push(code);
        S.save();
        closeModal();
        openPaywall(true);
        toast('Скидка 100 ₽ на Super');
      } else if (gift.tier === 20 || (gift.kind === 'super' && !(gift.days | 0))) {
        closeModal();
        if (!Array.isArray(s.giftLog)) s.giftLog = [];
        if (s.giftLog.indexOf(code) < 0) s.giftLog.push(code);
        if (window.BG_GUARD) window.BG_GUARD.trustPremium();
        grantSuper('promo');
      } else if (gift.kind === 'super' || gift.tier === 10) {
        closeModal();
        if (!Array.isArray(s.giftLog)) s.giftLog = [];
        if (s.giftLog.indexOf(code) < 0) s.giftLog.push(code);
        if (window.BG_GUARD) window.BG_GUARD.trustPremium();
        grantSuperDays(gift.tier === 10 ? 21 : (gift.days || 7));
      } else if (gift.kind === 'discount') {
        const sale = (D.prices && (D.prices.sale || D.prices.lifetime)) || 0;
        const price = Math.max(1, sale - (gift.amount || 100));
        payPromo = { code, price };
        s.promoOff = { code, price };
        if (!Array.isArray(s.giftLog)) s.giftLog = [];
        if (s.giftLog.indexOf(code) < 0) s.giftLog.push(code);
        S.save();
        closeModal();
        openPaywall(true);
        toast('Скидка ' + (gift.amount || 100) + ' ₽ на Super');
      } else {
        const a = gift.amount || 0;
        if (!Array.isArray(s.giftLog)) s.giftLog = [];
        if (s.giftLog.indexOf(code) < 0) s.giftLog.push(code);
        if (window.BG_GUARD) window.BG_GUARD.trustGrant(a);
        s.buzzy += a; s.buzzyEarned += a; S.save(); renderTop();
        sfx('coin'); haptic('success'); confetti();
        toast('Промокод активирован: +' + a + ' бууз');
      }
      return;
    }
    if (s.usedPromos.indexOf(code) >= 0 && p.type !== 'discount') { haptic('error'); toast('Этот промокод уже использован'); return; }
    if (s.usedPromos.indexOf(code) < 0) s.usedPromos.push(code);
    if (p.type === 'discount') {
      if (S.isPremium()) { toast('Super уже есть. Этот код только снижает цену'); return; }
      const fixed = Math.max(1, p.price | 0);
      if (!fixed) { toast('❌ Промокод не найден'); return; }
      payPromo = { code, price: fixed };
      sfx('coin'); haptic('success');
      toast('Скидка только в этом окне. К оплате ' + fmt(fixed) + ' ₽');
      closeModal();
      openPaywall(true);
      return;
    }
    if (p.type === 'super') {
      if (isLifetime(s.premium)) { s.usedPromos.pop(); toast('Super уже навсегда'); return; }
      const days = p.days | 0;
      S.save();
      closeModal();
      if (days > 0) {
      if (window.BG_GUARD) window.BG_GUARD.trustPremium();
      grantSuperDays(days);
    } else {
      if (window.BG_GUARD) window.BG_GUARD.trustPremium();
      grantSuper('promo');
    }
      return;
    }
      const a = Math.max(0, p.amount | 0);
      if (!a) { s.usedPromos.pop(); toast('❌ Промокод не найден'); return; }
      if (window.BG_GUARD) window.BG_GUARD.trustGrant(a);
      s.buzzy += a; s.buzzyEarned += a; S.save(); renderTop();
      sfx('coin'); haptic('success'); confetti();
      toast('🎁 Промокод активирован: +' + a + ' ' + BZI);
  }

  function purchase() { startPayment(); }

  /* ───────────────── Онбординг ───────────────── */
  function renderOnboarding(scr) {
    const step = ui.onbStep;
    let body = '';
    if (step === 0) {
      st().hero = 'bato';
      body = `<div class="om jump">${M.svg({ hat: 'malgai_blue', outfit: 'degel_blue', hand: null, acc: null }, { mood: 'happy', cls: 'wave' })}</div>
        <h1>Амар мэндэ!</h1><p>Я Бато. Можно зарегистрироваться или сразу войти как гость — без логина и имени.</p>
        <form class="cloud-form" id="onbForm" autocomplete="on">
          <input class="cloud-in" id="onbLogin" name="username" placeholder="Логин (латиница, 3–20)" maxlength="20" autocapitalize="none" autocomplete="username" value="${esc(ui.onbLogin || '')}">
          <input class="cloud-in" id="onbMail" name="email" type="email" placeholder="Почта" maxlength="80" autocomplete="email" value="${esc(ui.onbMail || '')}">
          <input class="cloud-in" id="onbPass" name="password" type="password" placeholder="Пароль (от 6 символов)" maxlength="64" autocomplete="new-password">
          <p class="cloud-err" id="onbErr"></p>
        </form>
        <div class="grow"></div>
        <div class="stack"><button class="btn" id="onbNext">Зарегистрироваться</button><button class="btn ghost" id="onbGuest">Войти как гость</button>${window.BG_CLOUD && BG_CLOUD.configured() ? '<button class="btn ghost" id="onbLoginBtn" type="button">У меня уже есть аккаунт</button>' : ''}</div>`;
    } else if (step === 1) {
      body = `<div class="om">${M.svg(st().equip, { mood: 'happy', cls: 'static' })}</div>
        <h1>Как вас зовут?</h1><p>Имя будет в профиле и в таблице лиги.</p>
        <input type="text" id="onbName" maxlength="10" placeholder="Ваше имя" value="${esc(ui.onbName)}" style="width:100%">
        <div class="grow"></div>
        <div class="stack"><button class="btn" id="onbNext">Дальше</button></div>`;
    } else if (step === 2) {
      body = `<h1>Сколько лет ученику?</h1><p>Уроки подстроятся под возраст: малышам — только голос и картинки.</p>
        <div class="stack age-list">${ageButtons(ui.onbAge)}</div>
        <div class="grow"></div>
        <div class="stack"><button class="btn" id="onbNext">Дальше</button></div>`;
    } else {
      const goals = [[10, 'Легко', '5 мин/день'], [20, 'Нормально', '10 мин/день'], [30, 'Серьёзно', '15 мин/день'], [50, 'Интенсивно', '20+ мин/день']];
      body = `<h1>Ваша дневная цель</h1><p>Её можно изменить позже в настройках.</p>
        <div class="stack">${goals.map(g => `<button class="btn ghost dark goal-opt ${ui.onbGoal === g[0] ? 'on' : ''}" data-g="${g[0]}" style="${ui.onbGoal === g[0] ? 'border-color:var(--blue);color:var(--blue);background:#DDF4FF' : ''}"><span>${g[1]} · ${g[2]}</span><span>${g[0]} XP</span></button>`).join('')}</div>
        <div class="grow"></div>
        <div class="stack"><button class="btn" id="onbNext">Поехали! 🚀</button></div>`;
    }
    scr.innerHTML = `<div class="onb">${body}</div>`;
    const inp = $('#onbName', scr);
    if (inp) {
      inp.oninput = () => { ui.onbName = inp.value; };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') onbNext(); });
      setTimeout(() => inp.focus(), 200);
    }
    $$('[data-g]', scr).forEach(b => { b.onclick = () => { ui.onbGoal = parseInt(b.dataset.g, 10); renderOnboarding(scr); }; });
    $$('[data-age]', scr).forEach(b => { b.onclick = () => { ui.onbAge = b.dataset.age; if (b.dataset.age === 'kids') kidsVoice('Привет! Будем учиться вместе!'); renderOnboarding(scr); }; });
    const loginBtn = $('#onbLoginBtn', scr);
    if (loginBtn) loginBtn.onclick = () => cloudModal('in');
    $('#onbNext', scr).onclick = onbNext;
    const guestBtn = $('#onbGuest', scr);
    if (guestBtn) guestBtn.onclick = () => {
      const s = st();
      s.guest = true;
      s.name = 'Гость';
      s.age = 'big';
      s.settings = s.settings || {};
      s.settings.dailyGoal = 20;
      s.onboarded = true;
      S.save();
      toast('Вы вошли как гость');
      go('home');
    };
  }
  async function onbRegister() {
    const login = ($('#onbLogin') && $('#onbLogin').value || '').trim();
    const mail = ($('#onbMail') && $('#onbMail').value || '').trim();
    const pass = ($('#onbPass') && $('#onbPass').value || '');
    const err = t => { const e = $('#onbErr'); if (e) e.textContent = t || ''; };
    ui.onbLogin = login; ui.onbMail = mail;
    if (!/^[a-z0-9_.-]{3,20}$/i.test(login)) { err('Логин: латиница, цифры, от 3 до 20 символов'); haptic('error'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { err('Введите почту'); haptic('error'); return; }
    if (pass.length < 6) { err('Пароль — минимум 6 символов'); haptic('error'); return; }
    const C = window.BG_CLOUD, s = st();
    if (C && C.nameTaken) {
      const taken = await C.nameTaken(login);
      if (taken) { err('Этот ник уже занят'); haptic('error'); return; }
    }
    s.email = mail; s.hero = 'bato'; s.name = login.slice(0, 10);
    ui.onbName = s.name;
    const btn = $('#onbNext');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Создаём аккаунт…'; }
    try {
      if (!C || !C.configured()) throw new Error('Облако не подключено');
      await C.signUp(login, pass);
      if (C.claimName) C.claimName(login).catch(() => {});
      err('');
      ui.onbStep = 1;
      haptic('success');
      render();
    } catch (e) {
      haptic('error'); err(e.message || 'Не удалось зарегистрироваться');
      if (btn) { btn.disabled = false; btn.textContent = 'Зарегистрироваться'; }
    }
  }
  function onbNext() {
    if (ui.onbStep === 0) { onbRegister(); return; }
    if (ui.onbStep === 1) {
      const v = clipName(ui.onbName || '');
      if (!v) { toast('Введите имя'); haptic('error'); return; }
      if (isHiddenName(v)) { toast('Имя «Гость» в лигах не показывается'); haptic('error'); return; }
      ui.onbName = v;
      ui.onbStep = 2; render(); return;
    }
    if (ui.onbStep === 2) {
      if (!ui.onbAge) { toast('Выберите возраст'); haptic('error'); return; }
      ui.onbStep = 3; render(); return;
    }
    const s = st();
    s.name = clipName(ui.onbName) || 'Ученик';
    if (isHiddenName(s.name)) s.name = 'Ученик';
    s.settings.dailyGoal = ui.onbGoal;
    s.age = ui.onbAge || 'big';
    s.onboarded = true;
    S.save();
    sfx('complete'); confetti();
    tutorialAsk();
  }

  function tutorialAsk() {
    openModal(`<div class="modal-body" style="text-align:center">
      <div style="font-size:42px">🎓</div>
      <h2 style="margin:8px 0">Пройти обучение?</h2>
      <p style="color:#B8D4FF">Покажу уроки, магазин, модули, как добыть ёлку, где донат и промокоды. Можно пропустить.</p>
      <div class="stack" style="margin-top:14px">
        <button class="btn" id="tutYes">Да, показать всё</button>
        <button class="btn ghost" id="tutNo">Нет, я сам разберусь</button>
      </div>
    </div>`, { locked: true });
    $('#tutYes').onclick = () => { closeModal(); startTutorial(); };
    $('#tutNo').onclick = () => { closeModal(); finishTutorial(true); };
  }
  function startTutorial() {
    const s = st();
    s.tutorial = { on: true, step: 0, lesson: false };
    S.save();
    ui.tab = 'home';
    go('home');
    setTimeout(tutorialModal, 300);
  }
  function finishTutorial(skipped) {
    const s = st();
    s.tutorial = { on: false, done: true, skipped: !!skipped };
    S.save();
    ui.tab = 'home';
    go('home');
    toast(skipped ? 'Обучение пропущено' : '🎓 Обучение пройдено!');
  }
  const TUT_STEPS = [
    { t: 'Шаг 1 · Урок', d: 'Пройди первый урок до конца. Так устроены все задания.', btn: 'Начать урок', act: 'lesson' },
    { t: 'Шаг 2 · Магазин', d: 'Открой магазин и зайди в «Одежду». Купленное надевается само.', btn: 'Открыть магазин', act: 'shop' },
    { t: 'Шаг 3 · Модули', d: 'На главной 15 модулей. Первые 3 бесплатно, дальше Super. Следующий открывается после предыдущего.', btn: 'К модулям', act: 'modules' },
    { t: 'Шаг 4 · Ёлка', d: 'Ёлка не продаётся. Топор в «В руку» за 50 бууз → в руку → сядь на коня. Шанс 50% попасть в лес и срубить.', btn: 'К топору', act: 'tree' },
    { t: 'Шаг 5 · Super', d: 'Super открывает все модули и даёт ×2 бууз. Кнопка в шапке.', btn: 'Открыть Super', act: 'super' },
    { t: 'Шаг 6 · Промокод', d: 'В окне Super есть поле промокода. Введи HAGAS — цена упадёт. При выходе сбросится.', btn: 'К промокоду', act: 'promo' }
  ];
  function tutorialModal() {
    const s = st();
    if (!s.tutorial || !s.tutorial.on) return;
    const i = s.tutorial.step || 0;
    if (i >= TUT_STEPS.length) { finishTutorial(false); return; }
    const step = TUT_STEPS[i];
    openModal(`<div class="modal-body" style="text-align:center">
      <div style="font-size:13px;color:#B8D4FF;font-weight:800">${i + 1} / ${TUT_STEPS.length}</div>
      <h2 style="margin:6px 0">${step.t}</h2>
      <p style="color:#B8D4FF">${step.d}</p>
      <div class="stack" style="margin-top:14px">
        <button class="btn" id="tutGo">${step.btn}</button>
        <button class="btn ghost" id="tutDone">Я сделал, дальше</button>
        <button class="btn ghost" id="tutSkip">Пропустить</button>
      </div>
    </div>`, { locked: true });
    $('#tutGo').onclick = () => {
      closeModal();
      if (step.act === 'lesson') startLesson(0);
      else if (step.act === 'shop') { ui.tab = 'shop'; ui.shopSlot = 'outfit'; go('shop'); setTimeout(tutorialHint, 500); }
      else if (step.act === 'modules') { ui.tab = 'home'; go('home'); setTimeout(tutorialHint, 500); }
      else if (step.act === 'tree') { ui.tab = 'shop'; ui.shopSlot = 'hand'; go('shop'); setTimeout(tutorialHint, 500); }
      else if (step.act === 'super' || step.act === 'promo') openPaywall();
    };
    $('#tutDone').onclick = () => { s.tutorial.step = i + 1; S.save(); closeModal(); tutorialModal(); };
    $('#tutSkip').onclick = () => { closeModal(); finishTutorial(true); };
  }
  function tutorialHint() {
    const s = st(); if (!s.tutorial || !s.tutorial.on) return;
    const i = s.tutorial.step || 0, step = TUT_STEPS[i]; if (!step) return;
    toast('🎓 ' + step.t + ' — сделай и нажми «Я сделал»');
  }

  /* ───────────────── Кнопка «Назад» и жизненный цикл ───────────────── */
  window.__onBack = function () {
    if (modalOpen()) {
      if (modalOpts && modalOpts.locked) return true;
      closeModal();
      return true;
    }
    if (ui.view === 'lesson' && ui.lesson) {
      if (ui.lesson.finished && ui.lesson.onContinue) ui.lesson.onContinue();
      else quitLesson();
      return true;
    }
    if (ui.view === 'settings') { go('profile'); return true; }
    if (ui.view === 'developer') { devClose(); return true; }
    if (ui.view === 'onboarding') {
      if (ui.onbStep > 0) { ui.onbStep--; render(); return true; }
      return false;
    }
    if (ui.view !== 'home') { go('home'); return true; }
    return false;
  };

  window.BG_GIFT = function () {
    const s = st();
    if (s.wardrobeGift) return;
    s.wardrobeGift = true;
    const n = 100 + Math.floor(Math.random() * 251);
    s.buzzy += n; s.buzzyEarned += n; S.save();
    sfx('coin'); confetti();
    toast('🎁 В шкафу подарок! +' + n + ' бууз');
  };
  window.BG = {
    onPause() { try { A.pauseAll(); } catch (e) {} S.save(); },
    onResume() {
      try { A.resumeAll(); } catch (e) {}
      processWeek();
      const r = S.checkStreak();
      if (r === 'lost') toast('💔 Огонёк потух. Верните серию предметом «Возрождение Огонька» в магазине → Заморозки');
      if (st().pendingLeagueResult && !modalOpen()) leagueResultModal();
      if (ui.view === 'profile' && ui.loc && ui.loc !== 'home') return;
      nyPoll();
      if (ui.view !== 'lesson' && !modalOpen()) render();
    },
    onNotifPermission(granted) {
      if (!granted) {
        st().settings.notif = false; S.save();
        toast('Уведомления запрещены. Разрешите их в настройках телефона');
        if (ui.view === 'settings') render();
      }
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (native) return; // нативное приложение вызывает BG.onPause/onResume само
    if (document.hidden) window.BG.onPause(); else window.BG.onResume();
  });

  /* ───────────────── Новогодняя ночь ───────────────── */
  const NY_SEEN = 'buryatgo_ny_seen';
  function nySeen() { try { return localStorage.getItem(NY_SEEN) || ''; } catch (e) { return ''; } }
  function nyMark(id) { try { localStorage.setItem(NY_SEEN, id || ''); } catch (e) {} st().nySeen = id || ''; S.save(); }
  function giftSvg() {
    return `<svg viewBox="0 0 80 90" width="74" height="82" aria-hidden="true">
      <ellipse cx="40" cy="84" rx="22" ry="4.5" fill="rgba(16,42,92,.28)"/>
      <ellipse class="ny-glow" cx="40" cy="46" rx="16" ry="26" fill="#FFE066"/>
      <g class="ny-box">
        <rect x="14" y="36" width="52" height="40" rx="6" fill="#E03131"/>
        <path d="M14 50 H66" stroke="#C92A2A" stroke-width="2"/>
        <rect x="34" y="36" width="12" height="40" fill="#FFD43B"/>
        <path d="M16 38 H30 L26 48 H14Z" fill="#fff" opacity=".28"/>
      </g>
      <g class="ny-lid">
        <rect x="12" y="28" width="56" height="12" rx="3" fill="#C92A2A"/>
        <rect x="34" y="28" width="12" height="12" fill="#FFD43B"/>
      </g>
      <g class="ny-bow">
        <path d="M40 30 C30 8 10 16 22 28Z" fill="#FFD43B"/>
        <path d="M40 30 C50 8 70 16 58 28Z" fill="#F2B705"/>
        <circle cx="40" cy="29" r="4.5" fill="#FFE066"/>
      </g>
    </svg>`;
  }
  function nyDeer(x, y, s, lead, cls) {
    const coat = { coat: '#8B5A2B', dark: '#6B3E1E', mane: '#F6E7D4', blaze: true };
    const body = window.BG_ART.horse(0, 0, 1, coat, lead ? 0 : -0.2, true, false);
    return `<g transform="translate(${x} ${y}) scale(${s})"><g class="ny-deer ${cls}">
      ${body}
      <g transform="scale(-1 1)">
        <path d="M-34 -86 C-44 -104 -36 -118 -28 -120 M-40 -102 L-50 -110 M-40 -102 L-32 -112" stroke="#5C3A21" stroke-width="3.4" fill="none" stroke-linecap="round"/>
        <path d="M-24 -84 C-14 -104 -6 -118 0 -120 M-12 -102 L-2 -110 M-12 -102 L-18 -114" stroke="#5C3A21" stroke-width="3.4" fill="none" stroke-linecap="round"/>
        <ellipse cx="0" cy="-32" rx="16" ry="6" fill="#F3E0C8" opacity=".75"/>
        ${lead ? '<circle cx="-50" cy="-56" r="3.8" fill="#FF2A2A"/>' : ''}
        <circle cx="-12" cy="-46" r="3" fill="#FFD43B"/>
      </g>
    </g></g>`;
  }
  function santaSvg() {
    return `<svg viewBox="0 0 460 150" width="460" height="150" aria-hidden="true">
      <g transform="translate(0 8)">
        <ellipse cx="96" cy="128" rx="70" ry="6" fill="rgba(90,62,54,.16)"/>
        <path d="M18 132 Q6 132 6 120 Q6 112 20 112 H168 Q186 112 186 122 Q186 132 172 132" stroke="#F5C451" stroke-width="7" fill="none" stroke-linecap="round"/>
        <path d="M46 112 L56 92 M150 112 L138 92" stroke="#F5C451" stroke-width="5" stroke-linecap="round"/>
        <path d="M18 96 C12 70 14 46 36 36 H70 C86 52 120 58 168 46 C192 38 214 52 210 74 C206 98 184 108 154 108 H52 C30 108 20 102 18 96Z" fill="#F25C5C"/>
        <path d="M24 58 C16 28 28 8 54 6 C78 4 90 22 84 48 C80 62 40 66 24 58Z" fill="#E45454" stroke="#5A3E36" stroke-width="1.6"/>
        <ellipse cx="54" cy="16" rx="16" ry="5" fill="#F5C451" stroke="#5A3E36" stroke-width="1.3"/>
        <path d="M48 12 Q54 2 60 12" fill="#F25C5C" stroke="#5A3E36" stroke-width="1.2"/>
        <rect x="78" y="40" width="18" height="16" rx="2" fill="#3B8E52" stroke="#5A3E36" stroke-width="1.2"/>
        <path d="M87 40 V56 M78 48 H96" stroke="#F5C451" stroke-width="2"/>
        <path d="M82 40 Q87 32 92 40" fill="#F5C451" stroke="#5A3E36" stroke-width=".8"/>
        <rect x="96" y="32" width="22" height="22" rx="2.4" fill="#3B8E52" stroke="#5A3E36" stroke-width="1.2"/>
        <path d="M107 32 V54 M96 43 H118" stroke="#F5C451" stroke-width="2.2"/>
        <path d="M101 32 Q107 22 113 32" fill="#F5C451" stroke="#5A3E36" stroke-width=".9"/>
        <path d="M28 46 C70 64 108 70 150 60 C176 52 196 46 208 58" stroke="#F5C451" stroke-width="6" fill="none" stroke-linecap="round"/>
        <g stroke="#5A3E36" stroke-linejoin="round" stroke-linecap="round">
          <path d="M124 78 Q120 52 148 48 Q176 52 172 78 Z" fill="#F25C5C" stroke-width="2"/>
          <path d="M128 70 H168" stroke="#fff" stroke-width="6"/>
          <path d="M132 62 H164" stroke="#8B5A3C" stroke-width="4.5"/>
          <rect x="142" y="57.5" width="12" height="10" rx="2" fill="#F5C451" stroke-width="1.3"/>
          <circle cx="148" cy="34" r="20" fill="#F8D7C0" stroke-width="2"/>
          <path d="M136 32 Q142 26 148 32" fill="none" stroke-width="2.2"/>
          <path d="M152 32 Q158 26 164 32" fill="none" stroke-width="2.2"/>
          <circle cx="150" cy="38" r="3.2" fill="#F4A4B8" stroke="none"/>
          <ellipse cx="134" cy="40" rx="4" ry="2.4" fill="#F7B2C0" stroke="none"/>
          <ellipse cx="164" cy="40" rx="4" ry="2.4" fill="#F7B2C0" stroke="none"/>
          <path d="M126 36 Q122 50 130 66 Q148 80 166 66 Q176 50 170 36 Q160 52 148 54 Q136 52 126 36Z" fill="#fff" stroke-width="2"/>
          <ellipse cx="140" cy="48" rx="8" ry="5" fill="#fff" stroke="none"/>
          <ellipse cx="156" cy="48" rx="8" ry="5" fill="#fff" stroke="none"/>
          <path d="M126 24 Q136 2 168 16 Q178 22 172 30 Q154 16 130 30Z" fill="#F25C5C" stroke-width="2"/>
          <path d="M124 28 Q148 16 176 30" stroke="#fff" stroke-width="6" fill="none"/>
          <circle cx="170" cy="12" r="6" fill="#fff" stroke-width="1.8"/>
          <path d="M128 64 Q112 70 102 76" stroke="#F25C5C" stroke-width="6" fill="none"/>
          <path d="M168 64 Q186 70 196 76" stroke="#F25C5C" stroke-width="6" fill="none"/>
          <circle cx="100" cy="78" r="5.5" fill="#8B5A3C" stroke-width="1.6"/>
          <circle cx="198" cy="76" r="5.5" fill="#8B5A3C" stroke-width="1.6"/>
        </g>
        <path d="M118 86 H190 C198 98 196 112 176 116 H112 C104 108 108 94 118 86Z" fill="#F25C5C"/>
      </g>
      <path d="M102 96 L156 92 L214 108" stroke="#F5C451" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M198 94 L270 108" stroke="#F5C451" stroke-width="2.1" fill="none"/>
      <path d="M198 94 L320 112" stroke="#E0B03A" stroke-width="1.8" fill="none"/>
      ${nyDeer(236, 136, 0.42, false, 'd3')}
      ${nyDeer(286, 134, 0.44, false, 'd2')}
      ${nyDeer(336, 136, 0.46, true, 'd1')}
    </svg>`;
  }
  function mountNyGift(stage) {
    if (!stage || ui.loc !== 'home') return;
    const g = st().nyGift; if (!g || g.open) return;
    let el = $('.ny-gift', stage);
    if (!el) {
      const edge = parseFloat(g.x) < 28 ? ' tip-left' : (parseFloat(g.x) > 66 ? ' tip-right' : '');
      stage.insertAdjacentHTML('beforeend', `<button class="ny-gift${edge}" data-silent style="left:${g.x};top:${g.y}" aria-label="Подарок"><span class="ny-ring"></span><span class="ny-bob">${giftSvg()}</span><span class="ny-tip">Удерживайте подарок, чтобы открыть!</span></button>`);
      el = $('.ny-gift', stage);
    }
    if (!el || el.dataset.bound) return;
    el.dataset.bound = '1';
    el.style.setProperty('--p', '0');
    let pressing = false, raf = 0, t0 = 0;
    const HOLD = 1500;
    const paint = p => { el.style.setProperty('--p', String(p)); el.classList.toggle('charging', p > 0 && p < 1); };
    const stop = () => {
      if (!pressing) return;
      pressing = false;
      cancelAnimationFrame(raf);
      paint(0);
    };
    const down = e => {
      if (e.button != null && e.button !== 0) return;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      pressing = true;
      t0 = performance.now();
      const tick = now => {
        if (!pressing) return;
        const p = Math.min(1, (now - t0) / HOLD);
        paint(p);
        if (p >= 1) { pressing = false; openNyGift(); return; }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointerleave', stop);
    el.addEventListener('pointercancel', stop);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  function openNyGift() {
    const s = st(), g = s.nyGift; if (!g || g.open || ui.nyOpening) return;
    ui.nyOpening = true; g.open = true;
    const n = Math.floor(Math.random() * (1000 - 250 + 1)) + 250;
    s.buzzy += n; s.buzzyEarned = (s.buzzyEarned || 0) + n;
    s.nyGift = null; S.save();
    sfx('popper'); sfx('coin'); confetti(); haptic('success');
    if (A.stopJingle) A.stopJingle();
    const box = $('.ny-gift');
    if (box) { box.classList.remove('charging'); box.classList.add('open'); }
    setTimeout(() => { if (box) box.remove(); }, 720);
    const m = openModal(`<div class="ny-reward"><div class="big-emo">🎁</div><div class="ny-buuz">${BZI}${BZI}${BZI}</div><h2>С Новым годом!</h2><p>Вы нашли в подарке <b>+${n}</b> бууз!</p><div class="stack"><button class="btn gold" id="nyOk">Забрать</button></div></div>`, { center: true });
    $('#nyOk', m).onclick = () => { closeModal(); renderTop(); if (ui.view === 'profile') render(); };
    ui.nyOpening = false;
  }
  function nyGiftSpot() {
    const fold = document.body.classList.contains('shop-fold');
    const spots = fold ? ['42%', '50%', '58%'] : ['22%', '36%', '50%', '64%', '74%'];
    return { x: spots[Math.floor(Math.random() * spots.length)], y: fold ? '44%' : (58 + Math.floor(Math.random() * 12)) + '%' };
  }
  function dropNyGift(id) {
    const spot = nyGiftSpot();
    const s = st();
    s.nyGift = { id, x: spot.x, y: spot.y, open: false };
    nyMark(id); S.save();
    if (ui.view === 'profile' && ui.loc === 'home') mountNyGift($('#stage'));
    else toast('🎁 Подарок ждёт у юрты в профиле');
  }
  function throwNyGift(id) {
    const fold = document.body.classList.contains('fs-on') || document.body.classList.contains('shop-fold');
    const spots = fold ? ['44%', '50%', '56%'] : ['22%', '36%', '58%', '70%'];
    const x = spots[Math.floor(Math.random() * spots.length)];
    const y = fold ? '46%' : (60 + Math.floor(Math.random() * 12)) + '%';
    const s = st();
    s.nyGift = { id, x, y, open: false };
    nyMark(id); S.save();
    const stage = $('#stage');
    const santa = document.querySelector('.ny-santa');
    if (!stage || !santa || ui.view !== 'profile' || ui.loc !== 'home') {
      if (!(ui.view === 'profile' && ui.loc === 'home')) toast('🎁 Подарок ждёт у юрты в профиле');
      else mountNyGift(stage);
      return;
    }
    const sr = santa.getBoundingClientRect(), tr = stage.getBoundingClientRect();
    const startX = sr.left + sr.width * 0.78;
    const startY = sr.top + sr.height * 0.62;
    const endX = tr.left + tr.width * parseFloat(x) / 100 + 28;
    const endY = tr.top + tr.height * parseFloat(y) / 100 + 16;
    const fly = document.createElement('div');
    fly.className = 'ny-flygift';
    fly.innerHTML = giftSvg();
    document.body.appendChild(fly);
    const dur = 1200, t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / dur);
      const flight = Math.min(1, t / 0.8);
      const ease = 1 - Math.pow(1 - flight, 2);
      const px = startX + (endX - startX) * ease;
      const py = startY + (endY - startY) * ease - Math.sin(flight * Math.PI) * 120;
      const rot = ease * 210;
      if (t > 0.8) {
        const b = (t - 0.8) / 0.2;
        const hop = Math.sin(b * Math.PI) * 14;
        fly.style.transform = `translate(${endX}px, ${endY - hop}px) rotate(${rot * (1 - b)}deg)`;
      } else fly.style.transform = `translate(${px}px, ${py}px) rotate(${rot}deg)`;
      if (t < 1) requestAnimationFrame(step);
      else {
        for (let i = 0; i < 8; i++) {
          const bit = document.createElement('i');
          bit.className = 'ny-snowbit';
          const ang = (Math.PI * 2 * i) / 8;
          bit.style.left = endX + 'px';
          bit.style.top = endY + 'px';
          bit.style.setProperty('--dx', (Math.cos(ang) * 22) + 'px');
          bit.style.setProperty('--dy', (Math.sin(ang) * 14 - 6) + 'px');
          document.body.appendChild(bit);
          setTimeout(() => bit.remove(), 560);
        }
        fly.remove();
        mountNyGift(stage);
        const el = $('.ny-gift', stage);
        if (el) el.classList.add('landed');
      }
    };
    requestAnimationFrame(step);
  }
  let nyConfettiRun = 0;
  function nyConfetti() {
    const prev = document.getElementById('nyConfetti'); if (prev) prev.remove();
    const c = document.createElement('canvas');
    c.id = 'nyConfetti'; c.className = 'ny-confetti';
    document.body.appendChild(c);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth, H = window.innerHeight;
    c.width = W * dpr; c.height = H * dpr;
    c.style.width = W + 'px'; c.style.height = H + 'px';
    const x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = ['#FF4B4B', '#FFD43B', '#58CC02', '#1CB0F6', '#CE82FF', '#fff', '#FF9600', '#FFE066'];
    const P = [];
    [0.08, 0.92].forEach((ox, side) => {
      const dir = side === 0 ? 1 : -1;
      for (let i = 0; i < 48; i++) {
        P.push({
          x: W * ox, y: H * 0.38,
          vx: dir * (1.5 + Math.random() * 6) + (Math.random() - 0.5) * 3,
          vy: -7 - Math.random() * 7,
          w: 5 + Math.random() * 6, h: 8 + Math.random() * 7,
          r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.28,
          c: colors[(i + side) % colors.length], star: i % 6 === 0
        });
      }
    });
    const id = ++nyConfettiRun, t0 = performance.now();
    function star(ctx) {
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + k * Math.PI / 5;
        const R = k % 2 ? 2.4 : 6.5;
        ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      }
      ctx.closePath(); ctx.fill();
    }
    function frame(t) {
      if (id !== nyConfettiRun) return;
      const el = t - t0;
      x.clearRect(0, 0, W, H);
      P.forEach(p => {
        p.vy += 0.14; p.vx *= 0.995; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r);
        x.globalAlpha = Math.max(0, 1 - el / 4600);
        x.fillStyle = p.c;
        if (p.star) star(x); else x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        x.restore();
      });
      if (el < 4600) requestAnimationFrame(frame);
      else { x.clearRect(0, 0, W, H); c.remove(); }
    }
    requestAnimationFrame(frame);
  }
  function playNyNight(ev) {
    if (!ev || !ev.id || ui.nyPlaying) return;
    if (ev.startAt && ev.startAt > Date.now() + 800) { scheduleNy(ev); return; }
    if (nySeen() === ev.id || st().nySeen === ev.id) {
      if (st().nyGift && ui.view === 'profile') mountNyGift($('#stage'));
      return;
    }
    ui.nyPlaying = true;
    sfx('popper');
    setTimeout(() => sfx('popper'), 180);
    nyConfetti();
    if (st().settings.sfxCorrect !== false && A.playJingle) A.playJingle();
    if (modalOpen()) closeModal();
    if (ui.view !== 'profile' || ui.loc !== 'home') { ui.loc = 'home'; ui.riding = false; go('profile'); }
    const stage = $('#stage');
    const layer = document.createElement('div');
    layer.className = 'ny-night in-stage';
    layer.innerHTML = `<div class="ny-banner">✨ Новогодняя ночь! Лови подарок! ✨</div><div class="ny-santa">${santaSvg()}</div>`;
    if (stage) stage.appendChild(layer);
    let thrown = false;
    setTimeout(() => {
      if (thrown || nySeen() === ev.id && st().nyGift) return;
      thrown = true;
      throwNyGift(ev.id);
    }, 3200);
    setTimeout(() => { if (layer.parentNode) layer.classList.add('out'); }, 6200);
    setTimeout(() => {
      layer.remove();
      if (!thrown && !st().nyGift) dropNyGift(ev.id);
      ui.nyPlaying = false;
    }, 6900);
  }
  function scheduleNy(ev) {
    if (!ev || !ev.startAt) return;
    if (ui.nyTimer) clearTimeout(ui.nyTimer);
    const wait = Math.max(0, ev.startAt - Date.now());
    ui.nyTimer = setTimeout(() => { ui.nyTimer = 0; playNyNight(ev); }, Math.min(wait, 2147483000));
  }
  function refreshNyStatus() {
    const el = $('#nyStatus'); if (!el || !window.BG_CLOUD || !BG_CLOUD.readNy) return;
    BG_CLOUD.readNy().then(ev => {
      if (!$('#nyStatus')) return;
      if (!ev || !ev.on) $('#nyStatus').textContent = 'Ивент выключен';
      else if ((ev.startAt || 0) > Date.now()) $('#nyStatus').textContent = 'Запланирован на ' + new Date(ev.startAt).toLocaleString('ru-RU');
      else $('#nyStatus').textContent = 'Идёт сейчас';
    }).catch(() => { if ($('#nyStatus')) $('#nyStatus').textContent = 'Статус недоступен — войдите в аккаунт'; });
  }
  async function nyAdmin(on, startAt) {
    if (!ui.devAuth && !isAdmin()) { toast('Ивент может запустить только администратор'); return; }
    const C = window.BG_CLOUD;
    if (!C || !C.user()) { toast('Сначала войдите в аккаунт — ивент пишется в общую базу'); return; }
    try {
      const ev = await C.publishNy(on, startAt);
      if (!on) {
        if (ui.nyTimer) { clearTimeout(ui.nyTimer); ui.nyTimer = 0; }
        st().nyGift = null; st().nySeen = ''; nyMark('');
        $$('.ny-night').forEach(n => n.remove());
        $$('.ny-gift').forEach(n => n.remove());
        ui.nyPlaying = false; S.save();
        toast('Ивент остановлен');
        refreshNyStatus();
        return;
      }
      if (ev.startAt > Date.now() + 1500) {
        toast('🎄 Ивент поставлен на ' + new Date(ev.startAt).toLocaleString('ru-RU'));
        scheduleNy(ev);
        refreshNyStatus();
        return;
      }
      toast(ev.shared ? '🎄 Новогодняя ночь запущена для всех' : '🎄 Запущено через список игроков');
      nyMark(''); st().nySeen = '';
      playNyNight(ev);
      refreshNyStatus();
    } catch (e) { toast(e.message || 'Не удалось запустить ивент'); }
  }
  let nyPollBusy = false;
  function nyLive(ev) {
    if (!ev || !ev.on || !ev.id) return false;
    const start = ev.startAt || ev.at || 0;
    if (!start) return false;
    if (start > Date.now()) return true;
    return Date.now() - start < 180000;
  }
  async function nyPoll() {
    const C = window.BG_CLOUD;
    if (document.hidden || nyPollBusy || !C || !C.user || !C.user() || !st().onboarded || ui.nyPlaying) return;
    nyPollBusy = true;
    try {
      const ev = await C.readNy();
      if (ev && ev.on && nyLive(ev)) {
        if ((ev.startAt || 0) > Date.now() + 150) scheduleNy(ev);
        else playNyNight(ev);
      }
    } catch (e) {}
    nyPollBusy = false;
  }

  /* ───────────────── Инициализация ───────────────── */
  function init() {
    document.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled || b.hasAttribute('data-silent')) return;
      sfx('click'); haptic('light');
    }, true);

    const unlock = () => {
      try { A.unlock(); if (st().settings.music) A.setMusic(true); } catch (e) {}
      document.removeEventListener('pointerdown', unlock, true);
    };
    document.addEventListener('pointerdown', unlock, true);

    $$('#tabbar .tab').forEach(t => {
      t.addEventListener('click', () => {
        if (ui.view === 'lesson' || ui.view === 'onboarding') return;
        const tab = t.dataset.tab;
        if (ui.view === tab) { $('#screen').scrollTo({ top: 0, behavior: 'smooth' }); return; }
        go(tab);
      });
    });

    processWeek();
    if (st().hero === 'narana') { st().hero = 'bato'; S.save(); }
    if (st().admin && !isOwner()) { st().admin = false; S.save(); }
    if (st().pendingInvite || st().lobby) { st().pendingInvite = null; st().lobby = null; S.save(); }
    const leaveLobby = () => { if (!st().lobby && !st().pendingInvite) return; st().lobby = null; st().pendingInvite = null; S.save(); const C = window.BG_CLOUD; if (C && C.ping) C.ping(true).catch(() => {}); };
    window.addEventListener('pagehide', leaveLobby);
    window.addEventListener('beforeunload', leaveLobby);
    const horseGift = grantModuleHorse();
    const sr = S.checkStreak();
    applyReminder();

    ui.view = st().onboarded ? 'home' : 'onboarding';
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#pAge'); if (b) ageModal(() => render()); });
    setTimeout(() => { if (st().onboarded && !st().age && !modalOpen()) ageModal(() => render(), true); }, 1900);
    ui.tab = 'home';
    render();
    healHiddenName();
    setTimeout(consumePayReturn, 900);
    setTimeout(resumeLesson, 1200);
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('visibilitychange', () => {
      document.body.classList.toggle('is-hidden', document.hidden);
      if (!document.hidden) nyPoll();
    });
    setTimeout(nyPoll, 150);
    setInterval(() => { if (!document.hidden) nyPoll(); }, 15000);
    setTimeout(enforceBan, 1600);
    setInterval(() => { if (!document.hidden) enforceBan(); }, 3000);
    setTimeout(() => {
      if (!window.BG_GUARD || isOwner()) return;
      const hit = BG_GUARD.screen(st());
      if (!hit) return;
      S.save();
      if (hit.ban) showBan({ reason: hit.ban });
      else toast('Античит откатил невозможные значения');
    }, 500);

    setTimeout(() => {
      const sp = $('#splash');
      if (sp) { sp.classList.add('hide'); setTimeout(() => sp.remove(), 1000); }
      if (horseGift) toast('🐎 За 3 пройденных модуля вам достался конь: ' + horseGift.name + '!');
      if (!st().onboarded) return;
      if (sr === 'frozen') {
        const m = openModal(`<div class="big-emo">🧊</div><h2>Серия спасена!</h2><p>Вы пропустили день, но заморозка сохранила вашу серию: ${st().streak} ${plural(st().streak, ['день', 'дня', 'дней'])} 🔥</p><button class="btn blue" data-ok>Ура!</button>`,
          { center: true, onClose: () => leagueResultModal() });
        $('[data-ok]', m).onclick = () => closeModal();
      } else {
        if (sr === 'lost') toast('💔 Огонёк потух. Верните серию предметом «Возрождение Огонька» в магазине → Заморозки');
        leagueResultModal();
      }
    }, 800);
  }

  function safeInit() {
    try { init(); }
    catch (e) {
      console.error('BuryatGo init error:', e);
      const sp = document.getElementById('splash');
      if (sp) { sp.classList.add('hide'); setTimeout(() => sp.remove(), 400); }
      const sc = document.getElementById('screen');
      if (sc) sc.innerHTML = '<div style="padding:24px;text-align:center"><h2>Ошибка загрузки</h2><p>' + (e && e.message || e) + '</p><button onclick="location.reload(true)">Обновить</button></div>';
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', safeInit);
  else safeInit();
})();
