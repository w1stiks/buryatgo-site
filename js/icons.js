/* Свои иконки меню, модулей и кнопок. Не эмодзи. */
window.BG_ICON = (function () {
  const wrap = b => `<svg class="bg-ic" viewBox="0 0 32 32" aria-hidden="true">${b}</svg>`;
  const I = {
    path: wrap('<circle cx="8" cy="24" r="4" fill="#58CC02" stroke="#143" stroke-width="1.6"/><circle cx="16" cy="14" r="4" fill="#FFD43B" stroke="#143" stroke-width="1.6"/><circle cx="24" cy="8" r="4" fill="#1CB0F6" stroke="#143" stroke-width="1.6"/><path d="M11 21c2-3 3-4 5-7M19 12c2-2 3-3 5-4" fill="none" stroke="#143" stroke-width="1.6" stroke-linecap="round"/>'),
    degel: wrap('<path d="M10 8l6-3 6 3-2 16H12L10 8z" fill="#C2410C" stroke="#143" stroke-width="1.6" stroke-linejoin="round"/><path d="M16 6v18" stroke="#FFD43B" stroke-width="1.6"/><path d="M8 12h16" stroke="#143" stroke-width="1.4" stroke-linecap="round"/>'),
    cup: wrap('<path d="M9 7h14v8a7 7 0 0 1-14 0V7z" fill="#FFD43B" stroke="#143" stroke-width="1.6"/><path d="M23 9h3a3 3 0 0 1 0 6h-3" fill="none" stroke="#143" stroke-width="1.6"/><path d="M12 25h8M16 21v4" stroke="#143" stroke-width="1.6" stroke-linecap="round"/>'),
    face: wrap('<circle cx="16" cy="12" r="6" fill="#F6C7A1" stroke="#143" stroke-width="1.6"/><path d="M8 27c1-5 4-7 8-7s7 2 8 7" fill="#1E4E9E" stroke="#143" stroke-width="1.6" stroke-linejoin="round"/><circle cx="14" cy="12" r="1" fill="#143"/><circle cx="18" cy="12" r="1" fill="#143"/>'),
    wave: wrap('<path d="M8 18c0-6 3-10 8-10s8 4 8 10v6H8v-6z" fill="#F6C7A1" stroke="#143" stroke-width="1.6"/><path d="M12 12v4M16 10v6M20 12v4" stroke="#143" stroke-width="1.4" stroke-linecap="round"/>'),
    palette: wrap('<path d="M16 6a10 10 0 1 0 0 20c1.5 0 2-1 2-2s-.6-2 1-2h3a4 4 0 0 0 0-8 10 10 0 0 0-6-8z" fill="#fff" stroke="#143" stroke-width="1.6"/><circle cx="12" cy="14" r="2" fill="#FF4B4B"/><circle cx="16" cy="11" r="2" fill="#FFD43B"/><circle cx="20" cy="14" r="2" fill="#1CB0F6"/>'),
    party: wrap('<path d="M8 24l6-16 10 10L8 24z" fill="#7B3FD1" stroke="#143" stroke-width="1.6" stroke-linejoin="round"/><circle cx="22" cy="8" r="2" fill="#FFD43B" stroke="#143" stroke-width="1.2"/>'),
    numbers: wrap('<rect x="6" y="6" width="20" height="20" rx="4" fill="#0E8A7E" stroke="#143" stroke-width="1.6"/><path d="M12 12h3v8M18 12h3l-3 4h3" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'),
    water: wrap('<path d="M16 5c4 6 8 9 8 14a8 8 0 0 1-16 0c0-5 4-8 8-14z" fill="#1CB0F6" stroke="#143" stroke-width="1.6"/>'),
    heart: wrap('<path d="M16 26s-9-6-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12z" fill="#C2255C" stroke="#143" stroke-width="1.6"/>'),
    compass: wrap('<circle cx="16" cy="16" r="10" fill="#5F3DC4" stroke="#143" stroke-width="1.6"/><path d="M16 8l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#FFD43B" stroke="#143" stroke-width="1.2"/>'),
    family: wrap('<circle cx="11" cy="11" r="3.2" fill="#F6C7A1" stroke="#143" stroke-width="1.4"/><circle cx="21" cy="11" r="3.2" fill="#F6C7A1" stroke="#143" stroke-width="1.4"/><path d="M5 24c1-4 3-6 6-6s5 2 6 6M15 24c1-4 3-6 6-6s5 2 6 6" fill="#CE82FF" stroke="#143" stroke-width="1.4"/>'),
    buuza: wrap('<path d="M8 18c0-6 3.5-10 8-10s8 4 8 10v2H8v-2z" fill="#F4E2C4" stroke="#143" stroke-width="1.6"/><path d="M16 8v8M12 12l4 4 4-4" fill="none" stroke="#143" stroke-width="1.3" stroke-linecap="round"/>'),
    wolf: wrap('<path d="M7 14l3-6 6 4 6-4 3 6-4 10H11L7 14z" fill="#8D8D8D" stroke="#143" stroke-width="1.6" stroke-linejoin="round"/><circle cx="13" cy="15" r="1" fill="#143"/><circle cx="19" cy="15" r="1" fill="#143"/>'),
    shirt: wrap('<path d="M10 8l6-3 6 3 3 4-3 2v12H10V14l-3-2 3-4z" fill="#2BB673" stroke="#143" stroke-width="1.6" stroke-linejoin="round"/>'),
    body: wrap('<circle cx="16" cy="8" r="4" fill="#F6C7A1" stroke="#143" stroke-width="1.4"/><path d="M10 28V16h12v12" fill="#4DA8FF" stroke="#143" stroke-width="1.4"/>'),
    weather: wrap('<circle cx="12" cy="12" r="5" fill="#FFD43B" stroke="#143" stroke-width="1.4"/><path d="M10 20h12a4 4 0 0 0 0-8 6 6 0 0 0-11 2" fill="#fff" stroke="#143" stroke-width="1.4"/>'),
    run: wrap('<circle cx="20" cy="8" r="3" fill="#F6C7A1" stroke="#143" stroke-width="1.3"/><path d="M8 22l6-6 3 2 5-4M14 16l-2 10M18 18l4 8" fill="none" stroke="#143" stroke-width="1.7" stroke-linecap="round"/>'),
    school: wrap('<path d="M6 14l10-6 10 6-10 6L6 14z" fill="#8D6BFF" stroke="#143" stroke-width="1.5"/><path d="M12 17v6h8v-6" fill="none" stroke="#143" stroke-width="1.4"/>'),
    yurt: wrap('<path d="M6 20c0-8 4-12 10-12s10 4 10 12H6z" fill="#F4E2C4" stroke="#143" stroke-width="1.6"/><path d="M14 20v-6h4v6" fill="#C2410C" stroke="#143" stroke-width="1.2"/>'),
    sky: wrap('<path d="M8 22c0-6 4-10 8-10s8 4 8 10" fill="#1D4ED8" stroke="#143" stroke-width="1.5"/><circle cx="22" cy="10" r="3" fill="#FFD43B" stroke="#143" stroke-width="1.2"/>'),
    sun: wrap('<circle cx="16" cy="16" r="5" fill="#FFB020" stroke="#143" stroke-width="1.5"/><path d="M16 5v3M16 24v3M5 16h3M24 16h3M8 8l2 2M22 22l2 2M22 8l-2 2M10 22l-2 2" stroke="#143" stroke-width="1.4" stroke-linecap="round"/>'),
    market: wrap('<path d="M6 14l2-6h16l2 6" fill="#0F766E" stroke="#143" stroke-width="1.4"/><path d="M8 14v10h16V14" fill="#E8FFF8" stroke="#143" stroke-width="1.4"/>'),
    friends: wrap('<circle cx="12" cy="12" r="4" fill="#F6C7A1" stroke="#143" stroke-width="1.4"/><circle cx="21" cy="13" r="3" fill="#F6C7A1" stroke="#143" stroke-width="1.3"/><path d="M5 25c1-5 4-7 7-7s6 2 7 7" fill="#BE185D" stroke="#143" stroke-width="1.3"/>'),
    hat: wrap('<path d="M8 16c2-6 14-6 16 0H8z" fill="#6B4F3A" stroke="#143" stroke-width="1.5"/><path d="M6 16h20" stroke="#143" stroke-width="1.6" stroke-linecap="round"/>'),
    hand: wrap('<path d="M12 18V8h3v8M15 16V7h3v9M18 16V9h3v9c0 5-3 8-8 8h-1c-3 0-5-2-5-5v-4h3v3" fill="#F6C7A1" stroke="#143" stroke-width="1.3" stroke-linejoin="round"/>'),
    glasses: wrap('<circle cx="11" cy="16" r="5" fill="none" stroke="#143" stroke-width="1.8"/><circle cx="21" cy="16" r="5" fill="none" stroke="#143" stroke-width="1.8"/><path d="M16 16h0.1" stroke="#143" stroke-width="1.8"/>'),
    dog: wrap('<circle cx="16" cy="16" r="7" fill="#E8A15A" stroke="#143" stroke-width="1.5"/><path d="M10 12l-3-4 5 2M22 12l3-4-5 2" fill="#E8A15A" stroke="#143" stroke-width="1.3"/><circle cx="13" cy="16" r="1" fill="#143"/><circle cx="19" cy="16" r="1" fill="#143"/>'),
    ice: wrap('<path d="M16 4v24M8 10l16 12M24 10L8 22" stroke="#7EC8FF" stroke-width="2" stroke-linecap="round"/>'),
    tree: wrap('<path d="M16 5l6 8h-3l5 7H8l5-7H10l6-8z" fill="#1F8A4C" stroke="#143" stroke-width="1.4" stroke-linejoin="round"/><path d="M14 20h4v6h-4z" fill="#6B4F3A" stroke="#143" stroke-width="1.2"/>'),
    paw: wrap('<circle cx="11" cy="12" r="2.2" fill="#E8A15A" stroke="#143" stroke-width="1.2"/><circle cx="16" cy="9" r="2.2" fill="#E8A15A" stroke="#143" stroke-width="1.2"/><circle cx="21" cy="12" r="2.2" fill="#E8A15A" stroke="#143" stroke-width="1.2"/><path d="M12 18c0-2 8-2 8 1 0 4-2 6-4 6s-4-2-4-7z" fill="#E8A15A" stroke="#143" stroke-width="1.3"/>')
  };
  const UNIT = {
    u1: 'wave', u7: 'palette', u8: 'party', u9: 'numbers', u14: 'water', u15: 'heart', u16: 'compass',
    u3: 'family', u4: 'buuza', u5: 'wolf', u6: 'shirt', u10: 'body', u11: 'weather', u12: 'run',
    u13: 'school', u17: 'yurt', u18: 'sky', u19: 'sun', u20: 'market', u21: 'friends'
  };
  const SLOT = { hat: 'hat', outfit: 'degel', hand: 'hand', acc: 'glasses', dogwear: 'dog', bonus: 'ice', ny: 'tree', pets: 'paw' };
  function icon(name) { return I[name] || I.path; }
  icon.unit = id => icon(UNIT[id] || 'path');
  icon.slot = id => icon(SLOT[id] || 'degel');
  return icon;
})();
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.tab-ic[data-ic]').forEach(el => { el.innerHTML = window.BG_ICON(el.getAttribute('data-ic')); });
});
