// DOM overlay: coins, season card, side buttons, build/upgrade panel, hint, toasts, floating numbers,
// solar-flare button, modals (comet chest, welcome back) and the demo ad screen.
import { BUILDINGS, BUILDING_ORDER } from '../balance/config.js';
import { fmt, fmtRate } from './format.js';
import { resIcon, t } from '../i18n.js';

const h = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function createHud(root, actions) {
  root.innerHTML = '';

  const money = h('div', 'card money');
  const coinsEl = h('div', 'coins', '0');
  const rateEl = h('div', 'rate', '+0' + t('perSec'));
  const coinIco = h('span', 'coin-ico', resIcon());
  money.append(coinIco, h('div', 'money-text'));
  const extraEl = h('div', 'res-line');
  money.lastChild.append(coinsEl, rateEl, extraEl);
  const betaTag = h('div', 'beta-tag', 'BETA');
  betaTag.hidden = true;
  money.append(betaTag);

  // Solar flare (rewarded): under the coins.
  const flare = h('button', 'flare hidden');
  const flareIco = h('span', 'flare-ico', '☀️');
  const flareText = h('span', 'flare-text');
  flare.append(flareIco, flareText);
  flare.addEventListener('click', () => actions.onFlare());

  const season = h('div', 'card season');
  const seasonName = h('div', 'season-name');
  const seasonBonus = h('div', 'season-bonus');
  const seasonClock = h('div', 'season-clock');
  const seasonBar = h('div', 'bar');
  const seasonFill = h('div', 'fill');
  seasonBar.append(seasonFill);
  season.append(seasonName, seasonBonus, seasonClock, seasonBar);

  const side = h('div', 'side');
  const btn = (txt, label, fn) => {
    const b = h('button', 'round', txt);
    b.setAttribute('aria-label', label);
    b.title = label;   // tooltip on PC
    b.addEventListener('click', fn);
    side.append(b);
    return b;
  };
  btn('+', t('hud.zoomIn'), () => actions.onZoom(0.85)).classList.add('zoom-btn');
  btn('−', t('hud.zoomOut'), () => actions.onZoom(1 / 0.85)).classList.add('zoom-btn', 'gap-after');
  // One menu for everything else: quests, achievements, empire, planets, settings, beta.
  const menuBtn = btn('☰', t('menu.title'), () => openMenu());
  menuBtn.classList.add('menu-btn');
  const questDot = h('span', 'dot');
  questDot.hidden = true;
  menuBtn.append(questDot);
  let questCount = 0;
  // Flight to the next planet: shown once the current planet is complete.
  const flyBtn = btn('🚀', t('hud.fly'), () => actions.onFly());
  flyBtn.classList.add('fly');
  flyBtn.hidden = true;
  btn('🌌', t('hud.map'), () => actions.onPlanets()).classList.add('map');
  const setBtn = menuBtn; // glows while the beta test is on
  const fpsEl = h('div', 'fps-badge');
  fpsEl.hidden = true;
  let soundOn = true, hasSound = true, hasFull = true, betaOn = false;

  // Visiting a completed planet: its name and the way home, where the build panel usually is.
  const visit = h('div', 'card visit hidden');
  const visitTitle = h('div', 'visit-title');
  const visitHome = h('button', 'visit-home');
  visitHome.addEventListener('click', () => actions.onVisit(-1));
  visit.append(visitTitle, visitHome);

  // Flight screen: covers the planet while the next one is built.
  const flightLayer = h('div', 'flight');
  const flightIco = h('div', 'flight-ico', '🚀');
  const flightTitle = h('div', 'flight-title');
  flightLayer.append(flightIco, flightTitle);

  const hint = h('div', 'hint');
  const toasts = h('div', 'toasts');
  const floats = h('div', 'floats');
  const panel = h('div', 'panel hidden');
  const modalLayer = h('div', 'modal-layer hidden');

  // Galaxy view: back button and title on top, a floating label per planet, a card for the chosen planet.
  const gx = h('div', 'gx');
  const gxTop = h('div', 'gx-top');
  const gxBack = h('button', 'gx-back', t('gx.back'));
  gxBack.addEventListener('click', () => actions.onGalaxyBack());
  const gxHead = h('div', 'gx-head');
  gxHead.append(h('div', 'gx-title', t('gx.title')), h('div', 'gx-hint', t('gx.drag')));
  gxTop.append(gxBack, gxHead);
  const gxLabels = h('div', 'gx-labels');
  const gxCard = h('div', 'gx-card hidden');
  gx.append(gxTop, gxLabels, gxCard);
  let gxRows = [];

  // Stage 6: a resident's speech bubble over a building, tappable flyers (UFO, meteors), the disaster card.
  const resident = h('button', 'resident');
  resident.hidden = true;
  resident.addEventListener('click', () => actions.onResident());
  const flyers = h('div', 'flyers');
  const disCard = h('div', 'card dis-card hidden');
  const disText = h('div', 'dis-text');
  const disStop = h('button', 'dis-stop');
  disStop.addEventListener('click', () => actions.onDisasterStop());
  disCard.append(disText, disStop);

  root.append(money, flare, season, side, fpsEl, visit, disCard, hint, toasts, floats, flyers, resident, panel, gx, modalLayer, flightLayer);

  // Panel content is built once per open and updated in place, so taps never hit a replaced node.
  let panelKey = '';
  let refs = null;

  function adButton(text, fn) {
    const b = h('button', 'ad-btn', text);
    b.addEventListener('click', fn);
    return b;
  }

  function openBuild(slotId) {
    panelKey = 'b' + slotId;
    panel.innerHTML = '';
    panel.className = 'panel build';
    const head = h('div', 'panel-head');
    const instant = adButton(t('panel.instantBuild'), () => actions.onInstant());
    const ticket = h('div', 'ticket');
    head.append(h('div', 'panel-title', t('panel.build')), ticket, instant, closeButton());
    const row = h('div', 'cards');
    const cards = {};
    for (const type of BUILDING_ORDER) {
      const def = BUILDINGS[type];
      const c = h('button', 'bcard');
      const price = h('div', 'price');
      const sub = h('div', 'sub');
      c.append(h('div', 'ico', def.icon), h('div', 'name', def.name), sub, price);
      c.addEventListener('click', () => actions.onBuild(type));
      row.append(c);
      cards[type] = { c, price, sub };
    }
    panel.append(head, row);
    refs = { cards, instant, ticket };
  }

  function openUpgrade(slotId) {
    panelKey = 'u' + slotId;
    panel.innerHTML = '';
    panel.className = 'panel upgrade';
    const head = h('div', 'panel-head');
    const title = h('div', 'panel-title');
    const instant = adButton(t('panel.instantUp'), () => actions.onInstant());
    head.append(title, instant, closeButton());
    const pips = h('div', 'pips');
    const info = h('div', 'info');
    const note = h('div', 'note');
    const up = h('button', 'big-btn');
    up.addEventListener('click', () => actions.onUpgrade());
    panel.append(head, pips, info, note, up);
    refs = { title, pips, info, note, up, instant };
  }

  function closeButton() {
    const b = h('button', 'close', '✕');
    b.setAttribute('aria-label', t('hud.close'));
    b.addEventListener('click', () => actions.onClose());
    return b;
  }

  let modalOpen = false;
  let escAction = null;   // what Esc does in the open modal
  const sheet = { key: '', rows: null };
  function closeModal() {
    modalOpen = false;
    escAction = null;
    sheet.key = '';
    sheet.rows = null;
    modalLayer.className = 'modal-layer hidden';
    modalLayer.innerHTML = '';
    viaMenu = false;
  }
  let viaMenu = false; // the open window was reached from the menu: it gets a back arrow

  // A scrollable list window (quests, achievements) with a close button; a tap on the backdrop closes it too.
  function openSheet(key, title, subtitle) {
    const same = modalOpen && sheet.key === key; // redrawn in place (a setting changed): no pop-in again
    modalOpen = true;
    escAction = closeModal;
    sheet.key = key;
    modalLayer.innerHTML = '';
    modalLayer.className = 'modal-layer';
    const box = h('div', 'modal sheet');
    if (same) box.style.animation = 'none';
    const head = h('div', 'sheet-head');
    const close = h('button', 'close', '✕');
    close.setAttribute('aria-label', t('hud.close'));
    close.addEventListener('click', closeModal);
    const titleEl = h('div', 'modal-title', title);
    if (viaMenu && key !== 'menu') {
      const back = h('button', 'close back', '‹');
      back.setAttribute('aria-label', t('menu.back'));
      back.addEventListener('click', () => openMenu());
      const left = h('div', 'sheet-left');
      left.append(back, titleEl);
      head.append(left, close);
    } else head.append(titleEl, close);
    const list = h('div', 'sheet-list');
    box.append(head, h('div', 'modal-text', subtitle), list);
    modalLayer.append(box);
    modalLayer.onclick = (e) => { if (e.target === modalLayer && sheet.key) closeModal(); };
    return { box, list };
  }

  // ---------- Main menu: one hub for quests, achievements, empire, planets, settings and the beta test ----------
  function openMenu() {
    closeModal();
    actions.onOpenMenu?.();
    const { box, list } = openSheet('menu', t('menu.title'), t('menu.sub'));
    box.classList.add('menu-sheet');
    list.classList.add('menu-grid');
    const tile = (icon, name, sub, cls, onClick, badge = 0) => {
      const b = h('button', 'mtile ' + cls);
      b.append(h('div', 'mtile-ico', icon), h('div', 'mtile-name', name), h('div', 'mtile-sub', sub));
      if (badge > 0) b.append(h('span', 'dot', String(badge)));
      b.addEventListener('click', () => { viaMenu = true; onClick(); });
      list.append(b);
    };
    tile('📜', t('hud.quests'), t('menu.questsSub'), 'c-blue', () => actions.onQuests(), questCount);
    tile('🏆', t('hud.achievements'), t('menu.achSub'), 'c-gold', () => actions.onAchievements());
    tile('🏛️', t('menu.emp'), t('menu.empSub'), 'c-teal', () => actions.onEmpire());
    tile('🌌', t('hud.map'), t('menu.mapSub'), 'c-purple', () => { closeModal(); actions.onPlanets(); });
    tile('⚙️', t('set.title'), t('set.sub'), 'c-gray', () => openSettings());
    tile('🧪', t('hud.beta'), betaOn ? t('set.betaOn') : t('set.betaSub'), 'c-pink', () => { closeModal(); actions.onBeta(); });
  }

  // ---------- Settings: sound, graphics, language, progress ----------
  // Values come from actions.getSettings(); every change goes to actions.onSetting(key, value) and the
  // screen redraws in place (scroll kept). Sliders report live and do not redraw, so a drag is never cut.
  function openSettings() {
    viaMenu = true;
    const keepScroll = sheet.key === 'settings' ? modalLayer.querySelector('.sheet-list')?.scrollTop || 0 : 0;
    const s = actions.getSettings();
    const { list } = openSheet('settings', t('set.title'), t('set.sub'));
    const set = (k, v) => { actions.onSetting(k, v); openSettings(); };
    const section = (icon, title) => { const sec = h('div', 'set-sec'); sec.append(h('div', 'set-sec-title', icon + ' ' + title)); list.append(sec); return sec; };
    const line = (sec, label, control, sub) => {
      const r = h('div', 'set-row');
      const l = h('div', 'set-label', label);
      if (sub) l.append(h('div', 'set-sub', sub));
      r.append(l, control);
      sec.append(r);
    };
    const toggle = (on, onChange) => {
      const b = h('button', 'switch' + (on ? ' on' : ''));
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-checked', String(on));
      b.append(h('span', 'knob'));
      b.addEventListener('click', () => onChange(!on));
      return b;
    };
    const seg = (opts, cur, onPick) => {
      const g = h('div', 'seg');
      for (const [v, label] of opts) {
        const b = h('button', v === cur ? 'on' : '', label);
        b.addEventListener('click', () => { if (v !== cur) onPick(v); });
        g.append(b);
      }
      return g;
    };
    const slider = (val, disabled, onInput) => {
      const wrap = h('div', 'slider');
      const r = document.createElement('input');
      r.type = 'range'; r.min = '0'; r.max = '100'; r.step = '1';
      r.value = String(Math.round(val * 100));
      r.disabled = disabled;
      const out = h('span', 'slider-val', r.value + '%');
      const paint = () => r.style.setProperty('--p', r.value + '%');
      paint();
      r.addEventListener('input', () => { out.textContent = r.value + '%'; paint(); onInput(r.value / 100); });
      wrap.append(r, out);
      return wrap;
    };

    const snd = section('🔊', t('set.secSound'));
    if (hasSound) line(snd, t('hud.sound'), toggle(soundOn, (v) => set('sound', v)));
    line(snd, t('set.fx'), slider(s.fx, !soundOn, (v) => actions.onSetting('fx', v)));
    line(snd, t('set.music'), slider(s.mus, !soundOn, (v) => actions.onSetting('mus', v)));
    line(snd, t('set.vibro'), toggle(s.vibro, (v) => set('vibro', v)), s.canVibrate ? null : t('set.vibroNo'));

    const gfx = section('🎨', t('set.secGfx'));
    line(gfx, t('hud.quality'), seg([['low', t('quality.low')], ['medium', t('quality.medium')], ['high', t('quality.high')]], s.quality, (v) => set('quality', v)));
    line(gfx, t('set.autoQ'), toggle(s.autoQ, (v) => set('autoQ', v)), t('set.autoQSub'));
    line(gfx, t('set.shadows'), toggle(s.shadows, (v) => set('shadows', v)));
    line(gfx, t('set.fps'), toggle(s.fps, (v) => set('fps', v)));
    if (hasFull) {
      const fb = h('button', 'set-btn', document.fullscreenElement ? t('set.fullOff') : t('set.fullOn'));
      fb.addEventListener('click', () => { closeModal(); actions.onFullscreen(); });
      const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
      line(gfx, touch ? t('hud.fullscreen').replace(/\s*\(F\)$/, '') : t('hud.fullscreen'), fb); // no F key on a phone
    }

    const lng = section('🌐', t('set.secLang'));
    line(lng, t('set.lang'), seg([['ru', 'Русский'], ['en', 'English']], s.lang, (v) => actions.onSetting('lang', v)));

    const prog = section('💾', t('set.secProgress'));
    const reset = h('button', 'set-btn danger', t('set.reset'));
    reset.addEventListener('click', () => actions.onSetting('reset'));
    line(prog, t('set.resetLabel'), reset, t('set.resetSub'));

    if (keepScroll) list.scrollTop = keepScroll;
  }


  return {
    setMoney(coins, rate, boosted) {
      coinsEl.textContent = fmt(coins);
      rateEl.textContent = '+' + fmtRate(rate) + t('perSec') + (boosted ? '  ☀️×2' : '');
      rateEl.classList.toggle('boosted', !!boosted);
    },
    // mode: 'hidden' | 'ready' | 'active'
    setFlare(mode, left = 0) {
      flare.className = 'flare ' + mode;
      flareText.textContent = mode === 'active' ? `×2 · ${mmss(left)}` : t('flare.btn');
      flare.disabled = mode !== 'ready';
    },
    setFly(on) {
      if (flyBtn.hidden === !on) return;
      flyBtn.hidden = !on;
    },
    // Flight animation: the screen fades to a starfield, onCovered() runs once it is fully covered
    // (the next planet is built then), and the starfield fades out after `sec` seconds in all.
    flight(title, sec, onCovered) {
      flightTitle.textContent = title;
      flightLayer.classList.add('show');
      const FADE = 600;
      setTimeout(() => {
        onCovered();
        setTimeout(() => flightLayer.classList.remove('show'), Math.max(0, sec * 1000 - 2 * FADE));
      }, FADE);
    },
    setSeason({ name, bonus, clock, progress }) {
      seasonName.textContent = name;
      seasonBonus.textContent = bonus;
      seasonClock.textContent = clock;
      seasonFill.style.width = (progress * 100).toFixed(1) + '%';
    },
    // FPS readout (settings → show FPS); null hides it.
    setFps(text) { fpsEl.hidden = text == null; if (text != null && fpsEl.textContent !== text) fpsEl.textContent = text; },
    openMenu() { openMenu(); },
    hideSound() { hasSound = false; },
    hideFullscreen() { hasFull = false; },
    onFullscreenKey() { if (hasFull) actions.onFullscreen(); },
    setSound(on) {
      soundOn = on;
      if (sheet.key === 'settings') openSettings();
    },
    // info: [{ type, cost, income, state: 'ok' | 'coins' | 'locked', unlock }]; extra: { instant, tickets }
    showBuild(slotId, info, extra = {}) {
      if (panelKey !== 'b' + slotId) openBuild(slotId);
      const free = extra.tickets > 0;
      refs.instant.hidden = !extra.instant || free;
      refs.ticket.textContent = free ? `🎫 ×${extra.tickets}` : '';
      for (const it of info) {
        const r = refs.cards[it.type];
        r.c.className = 'bcard ' + it.state;
        if (it.state === 'locked') {
          r.sub.textContent = t('card.locked');
          r.price.textContent = fmt(it.unlock);
        } else {
          r.sub.textContent = it.sub || (it.type === 'park' ? t('card.park') : '+' + fmtRate(it.income) + t('perSec'));
          r.price.textContent = free ? t('card.free') : resIcon() + ' ' + fmt(it.cost);
        }
      }
    },
    // u: { icon, name, level, max, income, next, cost, can, note, instant, pickSpec }
    showUpgrade(slotId, u) {
      if (panelKey !== 'u' + slotId) openUpgrade(slotId);
      refs.title.textContent = `${u.icon} ${u.name}`;
      refs.instant.hidden = !u.instant || u.level >= u.max || !!u.pickSpec;
      if (u.pickSpec) {
        refs.pips.textContent = '●'.repeat(u.level) + '○'.repeat(u.max - u.level) + '  ' + t('up.level', { l: u.level, m: u.max });
        refs.info.textContent = u.infoText || t('up.income', { a: fmtRate(u.income) });
        refs.note.textContent = t('up.specNote');
        refs.up.textContent = t('up.specBtn');
        refs.up.className = 'big-btn spec';
        return;
      }
      refs.pips.textContent = '●'.repeat(u.level) + '○'.repeat(u.max - u.level) + '  ' + t('up.level', { l: u.level, m: u.max });
      refs.info.textContent = u.infoText || (u.level >= u.max
        ? t('up.income', { a: fmtRate(u.income) })
        : t('up.incomeNext', { a: fmtRate(u.income), b: fmtRate(u.next) }));
      refs.note.textContent = u.note || '';
      if (u.level >= u.max) {
        refs.up.textContent = t('up.max');
        refs.up.className = 'big-btn max';
      } else {
        refs.up.textContent = t('up.btn', { c: fmt(u.cost) });
        refs.up.className = 'big-btn ' + (u.can ? 'ok' : 'coins');
      }
    },
    hidePanel() {
      panelKey = '';
      refs = null;
      panel.className = 'panel hidden';
    },
    hint(text) {
      hint.textContent = text || '';
      hint.classList.toggle('show', !!text);
    },
    banner(title, sub) {
      const b = h('div', 'banner');
      b.append(h('div', 'banner-title', title), h('div', 'banner-sub', sub));
      root.append(b);
      setTimeout(() => b.remove(), 3000);
    },
    toast(text) {
      const el = h('div', 'toast', text);
      toasts.append(el);
      setTimeout(() => el.remove(), 2400);
    },
    float(x, y, text, cls = '') {
      const f = h('div', 'float ' + cls, text);
      f.style.left = x + 'px';
      f.style.top = y + 'px';
      floats.append(f);
      setTimeout(() => f.remove(), 1000);
    },
    shake() {
      if (!refs) return;
      const el = refs.up || panel;
      el.classList.remove('shake');
      void el.offsetWidth;
      el.classList.add('shake');
    },
    // opts: { icon, title, text, amount, buttons: [{ label, kind: 'primary' | 'ad', onClick }] }
    modal(opts) {
      modalOpen = true;
      escAction = null;
      sheet.key = '';
      sheet.rows = null;
      modalLayer.innerHTML = '';
      modalLayer.className = 'modal-layer';
      const box = h('div', 'modal');
      box.append(h('div', 'modal-ico', opts.icon), h('div', 'modal-title', opts.title));
      if (opts.text) box.append(h('div', 'modal-text', opts.text));
      if (opts.streak) {
        // Daily gift: a row of 7 day bubbles, the current one highlighted.
        const days = h('div', 'days');
        const cap = opts.streakCap || 7;
        const cur = ((opts.streak - 1) % cap) + 1;
        for (let d = 1; d <= cap; d++) {
          days.append(h('div', 'day' + (d < cur ? ' past' : d === cur ? ' now' : ''), d === cap ? '🎫' : String(d)));
        }
        box.append(days);
      }
      if (opts.amount != null) box.append(h('div', 'modal-amount', resIcon() + ' ' + fmt(opts.amount) + (opts.ticket ? '  + 🎫' : '')));
      const row = h('div', 'modal-buttons');
      for (const b of opts.buttons) {
        const e = h('button', 'mbtn ' + (b.kind || 'primary'));
        if (b.sub) e.append(h('div', 'mbtn-main', b.label), h('div', 'mbtn-sub', b.sub));
        else e.textContent = b.label;
        e.addEventListener('click', () => { closeModal(); b.onClick(); });
        row.append(e);
        if (b.kind !== 'ad') escAction = () => e.click(); // Esc = the last non-ad choice (take / later / ok)
      }
      box.append(row);
      modalLayer.append(box);
    },
    // Quests sheet. items: [{ id, icon, text, have, need, done, reward }]. Rebuilt only when the set of
    // quests changes; progress is updated in place so a tap never lands on a replaced node.
    showQuests(items) {
      const key = 'q' + items.map((q) => q.id).join(',');
      if (sheet.key !== key) {
        const { list } = openSheet(key, t('quests.title'), t('quests.sub'));
        sheet.rows = {};
        for (const q of items) {
          const row = h('div', 'qrow');
          const text = h('div', 'qtext');
          const bar = h('div', 'bar qbar');
          const fill = h('div', 'fill');
          bar.append(fill);
          const count = h('div', 'qcount');
          const body = h('div', 'qbody');
          body.append(text, bar, count);
          const claim = h('button', 'qclaim');
          claim.addEventListener('click', () => actions.onClaimQuest(q.id));
          row.append(h('div', 'qico', q.icon), body, claim);
          list.append(row);
          sheet.rows[q.id] = { row, text, fill, count, claim };
        }
      }
      for (const q of items) {
        const r = sheet.rows[q.id];
        r.text.textContent = q.text;
        r.fill.style.width = (100 * Math.min(1, q.have / q.need)).toFixed(1) + '%';
        r.count.textContent = `${fmt(q.have)} / ${fmt(q.need)}`;
        r.row.classList.toggle('done', q.done);
        r.claim.textContent = q.done ? t('quests.claim', { r: q.reward }) : q.reward;
        r.claim.disabled = !q.done;
      }
    },
    // Achievements sheet. items: [{ icon, name, desc, got }]
    showAchievements(items) {
      const got = items.filter((a) => a.got).length;
      const { list } = openSheet('a', t('ach.title'), t('ach.sub', { got, n: items.length }));
      const grid = h('div', 'agrid');
      for (const a of items) {
        const c = h('div', 'acard' + (a.got ? ' got' : ''));
        c.append(h('div', 'aico', a.got ? a.icon : '🔒'), h('div', 'aname', a.name), h('div', 'adesc', a.desc));
        grid.append(c);
      }
      list.append(grid);
    },
    // Planet map sheet. items: [{ p, icon, name, note, kind: 'home' | 'done' | 'locked', go, here }]
    showPlanets(items, doneCount) {
      const { list } = openSheet('p', t('map.title'), t('map.sub', { got: doneCount, n: items.length }));
      for (const it of items) {
        const row = h('div', `qrow prow ${it.kind}${it.here ? ' here' : ''}`);
        const body = h('div', 'qbody');
        body.append(h('div', 'qtext', it.name), h('div', 'qcount', it.here ? t('map.here') : it.note));
        row.append(h('div', 'qico', it.icon), body);
        if (it.go) {
          const go = h('button', 'qclaim', it.go);
          go.addEventListener('click', () => { closeModal(); actions.onVisit(it.p); });
          row.append(go);
        }
        list.append(row);
      }
    },
    // Beta-test tools sheet. items: [{ icon, text, sub, onClick }]
    showBeta(items) {
      const { list } = openSheet('beta', t('beta.title'), t('beta.sub'));
      for (const it of items) {
        const row = h('button', 'qrow brow');
        const body = h('div', 'qbody');
        body.append(h('div', 'qtext', it.text), h('div', 'qcount', it.sub));
        row.append(h('div', 'qico', it.icon), body);
        row.addEventListener('click', it.onClick);
        list.append(row);
      }
    },
    setBeta(on) {
      betaTag.hidden = !on;
      betaOn = on;
      setBtn.classList.toggle('on', on);
    },
    // Resource icon of the home planet (after a flight).
    setResource() {
      coinIco.textContent = resIcon();
    },
    // ---------- galaxy view ----------
    // items: [{ p, icon, name, status, kind: 'home' | 'done' | 'next' | 'locked', here }]
    showGalaxy(items) {
      document.body.classList.add('galaxy');
      gxLabels.innerHTML = '';
      gxCard.className = 'gx-card hidden';
      gxRows = items.map((it) => {
        const b = h('button', `gx-label ${it.kind}${it.here ? ' here' : ''}`);
        b.append(h('div', 'gx-name', `${it.icon} ${it.name}`), h('div', 'gx-status', it.status));
        b.addEventListener('click', () => actions.onGalaxySelect(it.p));
        gxLabels.append(b);
        return b;
      });
    },
    // pos: [{ x, y, r, behind }] per planet; alpha: label opacity (fade in with the system).
    placeGalaxy(pos, alpha, selected) {
      gxLabels.style.opacity = alpha.toFixed(2);
      const placed = []; // labels already put this frame: a later one moves below any it would cover
      const order = gxRows.map((_, p) => p).sort((a, b) => pos[a].y - pos[b].y);
      order.forEach((p) => {
        const b = gxRows[p];
        const s = pos[p];
        b.hidden = s.behind;
        const w = b.offsetWidth, ht = b.offsetHeight;
        const half = w / 2 + 6; // keep the label on screen
        const x = Math.min(Math.max(s.x, half), window.innerWidth - half);
        let y = s.y + Math.max(12, s.r) + 8;
        for (let k = 0; k < 8 && !s.behind; k++) {
          const hit = placed.find((r) => Math.abs(x - r.x) < (w + r.w) / 2 + 4 && y < r.y + r.h + 4 && y + ht > r.y - 4);
          if (!hit) break;
          y = hit.y + hit.h + 4;
        }
        y = Math.min(y, window.innerHeight - ht - 8);
        if (!s.behind) placed.push({ x, y, w, h: ht });
        // left/top, not transform: a CSS pulse (scale) on the label must not wipe out its position.
        b.style.left = (x - b.offsetWidth / 2).toFixed(1) + "px";
        b.style.top = y.toFixed(1) + "px";
        b.style.transform = "";
        b.classList.toggle('sel', p === selected);
      });
    },
    // info: { icon, name, desc, res, status, action: { label, kind, disabled } | null }
    galaxyCard(info) {
      gxCard.innerHTML = '';
      if (!info) { gxCard.className = 'gx-card hidden'; return; }
      gxCard.className = 'gx-card';
      const head = h('div', 'gx-card-head');
      head.append(h('div', 'gx-card-ico', info.icon), h('div', 'gx-card-name', info.name));
      gxCard.append(head, h('div', 'gx-card-desc', info.desc), h('div', 'gx-card-res', info.res), h('div', 'gx-card-status', info.status));
      if (info.action) {
        const b = h('button', 'big-btn ' + (info.action.disabled ? 'coins' : 'ok'), info.action.label);
        b.disabled = !!info.action.disabled;
        b.addEventListener('click', () => actions.onGalaxyAction());
        gxCard.append(b);
      }
    },
    hideGalaxy() {
      document.body.classList.remove('galaxy');
      gxLabels.innerHTML = '';
      gxRows = [];
      gxCard.className = 'gx-card hidden';
    },
    // info: { title, home } while visiting a completed planet; null at home.
    setVisit(info) {
      visit.classList.toggle('hidden', !info);
      if (!info) return;
      visitTitle.textContent = info.title;
      visitHome.textContent = info.home;
    },
    // ---------- stage 6 ----------
    // Second line in the money card: science and space resources.
    setExtra(text) {
      if (extraEl.textContent !== text) extraEl.textContent = text;
    },
    // Resident bubble: screen position, icon; null hides it.
    placeResident(info) {
      resident.hidden = !info;
      if (!info) return;
      if (resident.textContent !== info.icon) resident.textContent = info.icon;
      resident.style.transform = `translate(${info.x.toFixed(1)}px, ${info.y.toFixed(1)}px) translate(-50%, -100%)`;
      resident.classList.toggle('ready', !!info.ready);
    },
    // A tappable emoji crossing the screen from (x0, y0) to (x1, y1) in sec seconds; onTap(x, y) once.
    flyer({ icon, x0, y0, x1, y1, sec, onTap, cls = '' }) {
      const f = h('button', 'flyer ' + cls, icon);
      f.style.left = x0 + 'px';
      f.style.top = y0 + 'px';
      flyers.append(f);
      const anim = f.animate([{ transform: 'translate(-50%, -50%)' }, { transform: `translate(calc(${x1 - x0}px - 50%), calc(${y1 - y0}px - 50%))` }], { duration: sec * 1000, easing: 'linear' });
      anim.onfinish = () => f.remove();
      f.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const r = f.getBoundingClientRect();
        f.remove();
        onTap(r.left + r.width / 2, r.top + r.height / 2);
      }, { once: true });
    },
    clearFlyers() { flyers.innerHTML = ''; },
    // info: { text, stop, can } while a disaster lasts; null hides the card.
    setDisaster(info) {
      disCard.classList.toggle('hidden', !info);
      if (!info) return;
      disText.textContent = info.text;
      disStop.textContent = info.stop;
      disStop.hidden = !info.stop;
      disStop.disabled = !info.can;
    },
    // Empire sheet. d: { tab, tabs: [{ id, label }], key, header, rows: [{ icon, text, sub, cls, btn: { label, disabled, onClick }, btn2 }] }.
    // Rebuilt only when the tab or the key (button states) changes; the header and row subs update in place.
    showEmpire(d) {
      const key = `emp:${d.tab}:${d.key}`;
      if (sheet.key !== key) {
        const sameTab = sheet.key.startsWith(`emp:${d.tab}:`);
        const oldList = modalLayer.querySelector('.sheet-list');
        const scroll = sameTab && oldList ? oldList.scrollTop : 0;
        const { box, list } = openSheet(key, t('emp.title'), '');
        const tabs = h('div', 'tabs');
        for (const tb of d.tabs) {
          const b = h('button', 'tab' + (tb.id === d.tab ? ' on' : ''), tb.label);
          b.addEventListener('click', () => actions.onEmpireTab(tb.id));
          tabs.append(b);
        }
        box.insertBefore(tabs, box.querySelector('.modal-text'));
        const subs = [];
        for (const r of d.rows) {
          const row = h('div', 'qrow erow ' + (r.cls || ''));
          const body = h('div', 'qbody');
          const sub = h('div', 'qcount', r.sub || '');
          body.append(h('div', 'qtext', r.text), sub);
          row.append(h('div', 'qico', r.icon), body);
          for (const bt of [r.btn, r.btn2]) {
            if (!bt) continue;
            const b = h('button', 'qclaim', bt.label);
            b.disabled = !!bt.disabled;
            b.addEventListener('click', bt.onClick);
            row.append(b);
          }
          list.append(row);
          subs.push(sub);
        }
        list.scrollTop = scroll;
        sheet.rows = { head: box.querySelector('.modal-text'), subs };
      }
      sheet.rows.head.textContent = d.header;
      d.rows.forEach((r, i) => { const s = sheet.rows.subs[i]; if (s && s.textContent !== (r.sub || '')) s.textContent = r.sub || ''; });
    },
    get sheetKey() { return sheet.key; },
    setQuestBadge(n) {
      questCount = n;
      questDot.textContent = n > 0 ? String(n) : '';
      questDot.hidden = !(n > 0);
    },
    closeModal,
    // Esc closes the open window the way its non-ad button would. Returns false when nothing was open.
    escape() {
      if (!modalOpen || !escAction) return false;
      escAction();
      return true;
    },
    get modalOpen() { return modalOpen; },
    // Development stand-in for a rewarded ad: a 3-second countdown screen.
    demoAd() {
      return new Promise((resolve) => {
        const layer = h('div', 'demo-ad');
        const count = h('div', 'demo-count', '3');
        layer.append(h('div', 'demo-label', t('ad.demo')), count, h('div', 'demo-note', t('ad.demoNote')));
        root.append(layer);
        let n = 3;
        const timer = setInterval(() => {
          n--;
          count.textContent = String(n);
          if (n <= 0) {
            clearInterval(timer);
            layer.remove();
            resolve(true);
          }
        }, 1000);
      });
    },
  };
}
