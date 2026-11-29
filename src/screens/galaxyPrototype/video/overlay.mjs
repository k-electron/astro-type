// PROTOTYPE (#199): what the recorder draws over the page for the owner: a
// yellow spotlight, a caption, a chapter tag, title cards, a fast-forward badge,
// the keys pressed (with how many the game dropped) and a mouse cursor.
// None of it takes input, and none of it is part of the prototype.

export const OVERLAY_CSS = `
#vo-card { position: fixed; inset: 0; z-index: 99990; display: flex; align-items: center; justify-content: center; opacity: 0; pointer-events: none;
  background: radial-gradient(ellipse at 30% 20%, rgba(34,211,238,.16), transparent 55%), radial-gradient(ellipse at 80% 90%, rgba(139,92,246,.2), transparent 55%), #050914; }
#vo-card .box { width: 860px; font-family: Inter, system-ui, sans-serif; color: #e2e8f0; }
#vo-card .eyebrow { font: 600 13px/1 'JetBrains Mono', ui-monospace, monospace; letter-spacing: .14em; text-transform: uppercase; color: #22d3ee; }
#vo-card h1 { font: 700 42px/1.15 Inter, sans-serif; margin: 14px 0 18px; color: #f8fafc; text-shadow: 0 0 28px rgba(34,211,238,.35); }
#vo-card p { font: 500 21px/1.55 Inter, sans-serif; color: #cbd5e1; margin: 0 0 10px; }
#vo-card ul { margin: 6px 0 0; padding-left: 22px; font: 500 19px/1.6 Inter, sans-serif; color: #cbd5e1; }
#vo-card b { color: #facc15; font-weight: 600; }
#vo-hl { position: fixed; z-index: 99980; border: 3px solid #facc15; border-radius: 14px; box-shadow: 0 0 0 9999px rgba(2,6,23,.38), 0 0 24px rgba(250,204,21,.6); pointer-events: none; opacity: 0; transition: all .35s ease; }
#vo-cap { position: fixed; z-index: 99995; left: 835px; transform: translateX(-50%); width: 650px; background: rgba(2,6,23,.9); color: #f1f5f9; border: 1px solid #facc15; border-radius: 10px; padding: 8px 14px; font: 500 15px/1.42 Inter, system-ui, sans-serif; text-align: center; opacity: 0; transition: opacity .25s; pointer-events: none; }
#vo-cap[data-pos="bottom"] { bottom: 14px; }
#vo-cap[data-pos="top"] { top: 56px; }
#vo-cap[data-pos="mid"] { top: 50%; margin-top: -40px; }
#vo-tag { position: fixed; z-index: 99995; left: 16px; top: 56px; background: #facc15; color: #111827; font: 700 12px/1.35 'JetBrains Mono', ui-monospace, monospace; padding: 7px 10px; border-radius: 8px; opacity: 0; transition: opacity .3s; white-space: pre-line; pointer-events: none; }
#vo-badge { position: fixed; z-index: 99996; left: 50%; top: 58px; transform: translateX(-50%); background: #facc15; color: #111827; font: 800 17px/1 'JetBrains Mono', ui-monospace, monospace; letter-spacing: .06em; text-transform: uppercase; padding: 9px 16px; border-radius: 999px; box-shadow: 0 0 26px rgba(250,204,21,.65); opacity: 0; transition: opacity .2s; pointer-events: none; }
#vo-keys { position: fixed; z-index: 99996; right: 16px; top: 56px; display: none; flex-direction: column; align-items: flex-end; gap: 6px; pointer-events: none; font-family: 'JetBrains Mono', ui-monospace, monospace; }
#vo-keys .row { display: flex; gap: 5px; flex-wrap: wrap; justify-content: flex-end; max-width: 330px; }
#vo-keys kbd { background: #111827; color: #f8fafc; border: 1px solid #facc15; border-bottom-width: 3px; border-radius: 6px; padding: 3px 8px; font: 600 14px/1.3 'JetBrains Mono', ui-monospace, monospace; }
#vo-keys .count { background: rgba(2,6,23,.92); color: #facc15; border: 1px solid #facc15; border-radius: 8px; padding: 5px 10px; font: 700 13px/1.3 'JetBrains Mono', ui-monospace, monospace; }
#vo-cursor { position: fixed; z-index: 99997; left: 0; top: 0; width: 22px; height: 22px; margin: -11px 0 0 -11px; border: 2.5px solid #fff; border-radius: 50%; background: rgba(250,204,21,.35); box-shadow: 0 0 0 1.5px #111827, 0 0 12px rgba(250,204,21,.7); pointer-events: none; opacity: 0; transition: transform .08s; }
#vo-cursor.down { transform: scale(.7); background: rgba(250,204,21,.9); }
`;

/** Runs in the page: builds the overlay elements and window.__vo. */
export function overlayInstall() {
  const mk = (id) => {
    const d = document.createElement('div');
    d.id = id;
    document.body.appendChild(d);
    return d;
  };
  const cardEl = mk('vo-card');
  const hl = mk('vo-hl');
  const cap = mk('vo-cap');
  const tag = mk('vo-tag');
  const badge = mk('vo-badge');
  const keysEl = mk('vo-keys');
  const cursor = mk('vo-cursor');

  const find = (spec) => {
    if (!spec) return null;
    if (Array.isArray(spec)) return { left: spec[0], top: spec[1], width: spec[2], height: spec[3] };
    if (typeof spec === 'string') return document.querySelector(spec)?.getBoundingClientRect() ?? null;
    const els = [...document.querySelectorAll(spec.sel)].filter((e) => !spec.text || e.textContent.includes(spec.text));
    const el = els.find((e) => e.getBoundingClientRect().width > 0) ?? els[0];
    return el?.getBoundingClientRect() ?? null;
  };

  let capTimer = 0;
  // Keys pressed, and how many of them the game dropped.
  let keysOn = false;
  let base = 0;
  let pressed = 0;
  let list = [];
  let fadeTimer = 0;
  const label = (k) =>
    ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc', Enter: '↵', ' ': 'Space' })[k] ?? k;
  const droppedNow = () => {
    try {
      return window.__galaxy.state().droppedKeys - base;
    } catch {
      return 0;
    }
  };
  const draw = () => {
    keysEl.innerHTML = `<div class="row">${list.map((k) => `<kbd>${k}</kbd>`).join('')}</div><div class="count">${pressed} pressed · ${droppedNow()} dropped by the game</div>`;
  };
  window.addEventListener(
    'mousemove',
    (e) => {
      cursor.style.opacity = '1';
      cursor.style.left = `${e.clientX}px`;
      cursor.style.top = `${e.clientY}px`;
    },
    true,
  );
  window.addEventListener('mousedown', () => cursor.classList.add('down'), true);
  window.addEventListener('mouseup', () => cursor.classList.remove('down'), true);

  window.__vo = {
    card(html, ms) {
      cardEl.style.transition = `opacity ${ms ?? 350}ms`;
      if (html) cardEl.innerHTML = `<div class="box">${html}</div>`;
      cardEl.style.opacity = html ? '1' : '0';
    },
    cap(t, pos) {
      // Fade out with the words still in it, then empty it.
      clearTimeout(capTimer);
      if (t) {
        cap.dataset.pos = pos;
        cap.textContent = t;
        cap.style.opacity = '1';
      } else {
        cap.style.opacity = '0';
        capTimer = setTimeout(() => {
          cap.textContent = '';
        }, 300);
      }
    },
    tag(t) {
      tag.textContent = t ?? '';
      tag.style.opacity = t ? '1' : '0';
    },
    badge(t) {
      badge.textContent = t ?? '';
      badge.style.opacity = t ? '1' : '0';
    },
    spot(spec) {
      const r = find(spec);
      if (!r) {
        hl.style.opacity = '0';
        return !spec;
      }
      Object.assign(hl.style, {
        left: `${r.left - 7}px`,
        top: `${r.top - 7}px`,
        width: `${r.width + 14}px`,
        height: `${r.height + 14}px`,
        opacity: '1',
      });
      return true;
    },
    cursor(on) {
      cursor.style.opacity = on ? '1' : '0';
    },
    /** One key was pressed by the recorder (the game stops a dropped key before the page sees it, so the recorder says so). */
    keyShown(k) {
      if (!keysOn) return;
      pressed++;
      list = [...list, label(k)].slice(-14);
      keysEl.style.display = 'flex';
      draw();
      // The game counts a dropped key a moment after the press.
      setTimeout(draw, 60);
      clearTimeout(fadeTimer);
      fadeTimer = setTimeout(() => {
        if (!window.__voKeepKeys) {
          keysEl.style.display = 'none';
          list = [];
          pressed = 0;
          base = window.__galaxy.state().droppedKeys;
        }
      }, 1700);
    },
    /** Show the keys pressed, and how many the game dropped (counted from now). */
    keysOn(on, keep) {
      keysOn = on;
      window.__voKeepKeys = Boolean(keep);
      base = window.__galaxy.state().droppedKeys;
      pressed = 0;
      list = [];
      if (!on) keysEl.style.display = 'none';
    },
  };
}
