// PROTOTYPE (#199): what the five walkthrough videos show and say.
// Each video is a function over the recorder's tools (record.mjs). The voice
// says what is about to happen, then it happens; a transition plays with
// nobody talking over it.
// The black hole at the galaxy's centre, at galaxy zoom (1280x800), label included.
const HOLE = [340, 190, 250, 210];
const eyebrow = 'Galaxy Map journey · prototype #199';
const card = (name, p) => `<div class="eyebrow">${eyebrow}</div><h1>${name}</h1><p>${p}</p>`;

const RUN_TEXT_Q_P =
  'resort usually aqa ;p; aqa ;p; qp pq pe pa po qu eq sq splits quits stopped trap pairs depth parallel week please has issue hour';

/** The five videos. */
export const VIDEOS = [
  // ------------------------------------------------------------------ 1
  {
    id: 'map',
    name: 'The map',
    start: 'first-open',
    card: card('1 · The map', 'How the game opens, and how you move around it.'),
    async run(c) {
      await c.say(
        'This is the Galaxy Map, the front door of the game. There is no home screen and no welcome screen. Watch a brand-new player open the game. The camera comes in from outside the galaxy.',
        { tail: 100 },
      );
      await c.tag('first open ever');
      await c.reveal('first-open');
      await c.settle(300);
      await c.harvest('opening');
      await c.wait(700);
      await c.say(
        'That took about two seconds. The ship came in from outside the galaxy and landed on the rim, at the first system. The Co-pilot is already here: we start out here on the rim, let us find the home keys. It has one chip, Fly F and J.',
        { spot: '.gx-bubble' },
      );
      await c.say(
        'Each Waypoint has a card: its name, its new keys, Stars, the bars to reach for, and Fly. No ship is drawn. The ring on the Waypoint is where you are.',
        { spot: ['.gx-card', [468, 425, 100, 120]] },
      );
      await c.keysHud(true);
      await c.say('The arrow keys move between Waypoints. Watch the glide.', { tail: 100 });
      await c.key('ArrowRight');
      await c.settle();
      await c.harvest('glide');
      await c.wait(400);
      await c.say(
        'The next Waypoint is locked, so it is dim, and its card says what opens it.',
        { spot: '.gx-card' },
      );
      await c.key('ArrowLeft');
      await c.settle();
      await c.wait(300);
      await c.say('Escape pulls the ship back to the whole galaxy. Watch.', { tail: 100 });
      await c.key('Escape');
      await c.settle();
      await c.harvest('zoom out');
      await c.wait(500);
      await c.say(
        'Nine Sectors are star systems along one route, and every one is on the map from day one.',
        { spot: [[30, 60, 1220, 640]] },
      );
      await c.say(
        'The route winds inwards. Sector 1, Home row, is out on the rim, where we landed. Each Sector after it is a little nearer the middle, and Open space, the last, is the innermost.',
        { spot: [[730, 590, 200, 100], [880, 480, 140, 80], [150, 295, 120, 60]] },
      );
      await c.say(
        'The ones ahead are dim, but named, with what opens them. Top row: zero of sixteen Stars.',
        { spot: [[900, 500, 100, 60]] },
      );
      await c.say(
        'And at the very centre, a black hole. That is Free Flight, your own text. It is always open, and it shows only at this zoom. In a star system there is no black hole.',
        { spot: [HOLE], cap: 'top' },
      );
      await c.say(
        'The arrow keys move between systems, from the outside in. Watch them walk the route, one step at a time, until the black hole is selected.',
        { tail: 100, during: async () => {
          await c.wait(500);
          await c.keysHud(true);
          for (let i = 0; i < 9; i++) {
            await c.key('ArrowRight');
            await c.settle(200);
            await c.wait(120);
          }
          await c.wait(700);
          await c.key('ArrowLeft');
          await c.settle(200);
          await c.wait(500);
        } },
      );
      await c.say(
        'Scrolling the mouse wheel flies in to the selected system. Scroll out, and Space brings us in again.',
        { tail: 100, during: async () => {
          await c.wait(500);
          await c.page.mouse.move(640, 400, { steps: 20 });
          await c.page.mouse.wheel(0, -240);
          await c.settle();
          await c.wait(700);
          await c.page.mouse.wheel(0, 240);
          await c.settle();
          await c.wait(700);
          await c.key('Space');
          await c.settle();
        } },
      );
      await c.harvest('zoom');
      await c.keysHud(false);
      await c.hideCursor();
      c.chapter('A week in');
      await c.say('Now a player a week in. The same opening, ending on the Waypoint the Co-pilot suggests.', { tail: 100 });
      await c.switchTo('mid-sector');
      await c.tag('a week in');
      await c.settle(300);
      await c.harvest('mid-sector');
      await c.wait(500);
      await c.say(
        'The strip along the top is slim, not a cockpit. In the middle, the Jump drive gauge: six of ten Stars, with the next gate marked. Stars only ever fill it.',
        { spot: ['.gx-gauge'], during: async () => {
          await c.wait(5000);
          await c.sampleFrames('idle:map');
        } },
      );
      await c.say(
        'On the right, cargo is your Credits. Then Analytics, the Hangar, and sound. They stay at both zoom levels.',
        { spot: [{ sel: '.gx-cargo' }, { sel: '.gx-hud-btn', text: 'Analytics' }, { sel: '.gx-hud-btn', text: 'Hangar' }, '.gx-icon-only'] },
      );
      await c.say(
        'The corner at the bottom right, where the black hole used to be, is empty now. Free Flight moved to the centre of the galaxy.',
        { spot: [[1160, 670, 110, 120]], cap: 'top' },
      );
      await c.card(
        `<div class="eyebrow">${eyebrow}</div><h1>In short</h1><ul><li>One map, no home screen. The game opens by flying in.</li><li>Arrow keys step between Waypoints, Esc pulls out, scroll or Space flies in.</li><li>The route winds inwards, from the rim to the middle, and the black hole at the centre is Free Flight.</li></ul>`,
        400,
      );
      await c.say('One map. The game opens by flying in, and everything else is reached from here.', { tail: 400 });
    },
  },

  // ------------------------------------------------------------------ 2
  {
    id: 'run',
    name: 'A Run and its Debrief',
    start: 'mid-sector',
    card: card('2 · A Run and its Debrief', 'Enter on the Co-pilot chip, a beginner types a Run, and the Debrief slides over the map.'),
    async run(c) {
      await c.say(
        'A Run, from the Co-pilot chip to the Debrief. A made-up beginner types it, at about thirteen words a minute.',
        { tail: 100 },
      );
      await c.reveal('mid-sector');
      await c.settle(300);
      await c.wait(800);
      await c.tag('a week in · Q and P');
      await c.say(
        'Enter presses the Co-pilot first chip. Watch the ship fly into the Waypoint while the Action Deck forms around the text.',
        { spot: '.gx-chip-first', tail: 100 },
      );
      await c.keysHud(true);
      await c.key('Enter');
      await c.settle();
      await c.harvest('run in');
      await c.keysHud(false);
      await c.wait(500);
      await c.say(
        'That is the real Run screen. The Co-pilot stays out of it during a Run. The strip stays.',
        { spot: [[24, 126, 1232, 174]] },
      );
      c.chapter('Typing');
      const typing = c.typeRun(RUN_TEXT_Q_P, { seed: 5, wpm: 13.5, realSec: 16, k: 8, tailKeys: 18 });
      await c.say(
        'The beginner types slowly, with a few wrong keys, slower on the little fingers and at the start of each word. The first sixteen seconds play as they are, then it fast-forwards. The speed and accuracy on screen stay true.',
        { during: async () => {
          await c.wait(7000);
          await c.sampleFrames('run-typing');
        } },
      );
      await typing.tail;
      await c.harvest('run');
      await c.say(
        'Nearly done. When the last key lands, the Run fades back to the map, and the Debrief slides over it. Watch the Stars fly into the Jump drive.',
        { tail: 100 },
      );
      await typing.done;
      await c.settle(100);
      await c.harvest('run to Debrief');
      await c.wait(2600);
      c.chapter('The Debrief');
      await c.say(
        'This is the Debrief, a large panel over the dimmed map. This Run earned one Star, and next to it is the best for this Waypoint. A new best is why the Jump drive moved.',
        { spot: ['.gx-db-stars'] },
      );
      await c.say(
        'Below, speed, accuracy, rhythm and Credits. Then the Run letter by letter, with the slow and missed keys. There is no Work on line. The Co-pilot is the one voice on what to practise.',
        { spot: [[527, 240, 710, 84], [527, 372, 710, 160]] },
      );
      await c.say(
        'The Co-pilot is at the side again, with a new line and chips. Enter presses the first, so the next Run starts straight from here. Watch the flight.',
        { spot: ['.gx-bubble'], cap: 'top', tail: 100 },
      );
      await c.keysHud(true);
      await c.key('Enter');
      await c.settle();
      await c.harvest('Debrief to Run');
      await c.keysHud(false);
      await c.wait(900);
      c.chapter('Speed you can see');
      // The second Run: a fast, clean typist for this part (real keys), so the Multiplier climbs.
      const g2 = await c.page.evaluate(() => window.__galaxy.game());
      let ti = g2.typed;
      const typeFast = async (n, gap = 105) => {
        for (let k = 0; k < n; k++, ti++) {
          const ch = g2.text[ti];
          await c.page.keyboard.press(ch === ' ' ? 'Space' : ch);
          await c.wait(gap);
        }
      };
      await c.tag('a fast, clean typist · real keys');
      await c.say(
        'The Run\'s space speeds up with you. For this part a fast, clean typist takes over, with real keys, so the Multiplier can climb.',
        { tail: 100 },
      );
      await c.say(
        'Watch the stars. At multiplier one they drift. At two, they flow quicker.',
        { tail: 0, during: async () => {
          await typeFast(15, 300);
        } },
      );
      await c.sampleFrames('run-x2');
      await c.say(
        'At three the stars begin to streak. And at Overdrive they break into full warp streaks, and you can see them through the Action Deck.',
        { tail: 0, during: async () => {
          await typeFast(34, 250);
        } },
      );
      await c.say(
        'Still in Overdrive. The streaks fly past at the edges and behind the deck.',
        { tail: 0, during: async () => {
          await typeFast(12, 280);
          await c.sampleFrames('run-overdrive');
        } },
      );
      await c.say(
        'One wrong key ends Overdrive, and the stars ease back down.',
        { tail: 100, during: async () => {
          await c.page.keyboard.press('Backquote');
          await c.wait(2600);
        } },
      );
      await c.tag('Backdrop · set by the debug switch');
      await c.say(
        'The Hangar sells Backdrops, and the Run\'s space wears the one you equip. To show all of them, I switch it with a debug switch. First, Nebula.',
        { during: async () => {
          await c.page.evaluate(() => window.__galaxy.backdrop('NEBULA'));
          await c.wait(500);
        } },
      );
      await c.say('Aurora, with its ribbons across the top.', { tail: 400, during: async () => {
        await c.page.evaluate(() => window.__galaxy.backdrop('AURORA'));
      } });
      await c.say('And Deep Void, dim, with a violet glow below.', { tail: 400, during: async () => {
        await c.page.evaluate(() => window.__galaxy.backdrop('DEEP_VOID'));
      } });
      await c.page.evaluate(() => window.__galaxy.backdrop(null));
      c.chapter('Pause and leave');
      await c.say(
        'Escape pauses. The view dims and the Pause Menu opens: Resume, Restart, or Back to the map, which leaves this Run.',
        { tail: 100 },
      );
      await c.key('Escape');
      await c.settle();
      await c.harvest('pause');
      await c.wait(600);
      await c.say(
        'Back to the map. The Run fades away and the ship is back at the star system.',
        { spot: ['.gx-pause .gx-btn-quiet'], tail: 100 },
      );
      await c.clickSel('.gx-pause .gx-btn-quiet');
      await c.settle();
      await c.harvest('back to the map');
      await c.hideCursor();
      await c.wait(900);
      await c.card(
        `<div class="eyebrow">${eyebrow}</div><h1>In short</h1><ul><li>Enter on the chip flies into the Waypoint, and the Action Deck forms as the ship lands.</li><li>The Run fades back to the map and the Debrief slides over it.</li><li>The chip starts the next Run from the Debrief. In a Run the stars speed up with the Multiplier and warp in Overdrive.</li><li>Esc pauses. Back to the map leaves.</li></ul>`,
        400,
      );
      await c.say('From the map into a Run, from the Run into the Debrief, and on to the next Run. The camera never cuts.', { tail: 400 });
    },
  },

  // ------------------------------------------------------------------ 3
  {
    id: 'detours',
    name: 'Detours',
    start: 'detour-moon',
    card: card('3 · Detours', 'A moon on the map, the Co-pilot offer, and the Debriefs of a Detour.'),
    async run(c) {
      await c.say(
        'A Detour is extra practice on one key that keeps slipping. Here is how it looks on the map, and how it ends.',
      );
      await c.reveal('detour-moon');
      await c.settle(300);
      await c.harvest('opening');
      await c.wait(1000);
      await c.tag('a live Detour');
      await c.say(
        'A live Detour is a moon, circling its Waypoint. This one is on W and O. Above it, five dots are its Runs: two are done, three to go.',
        { spot: [[440, 244, 150, 112]], cap: 'bottom' },
      );
      await c.say(
        'This is a big moment, so the Co-pilot says more. E keeps slipping, and the two bars give the numbers: E at eighty-one percent, against your usual ninety-five. There are two chips: Fly the Detour, and Not now.',
        { spot: ['.gx-bubble'], cap: 'top' },
      );
      await c.say(
        'Not now is a real answer. Watch what the Co-pilot does.',
        { tail: 100 },
      );
      await c.clickText('.gx-chip', 'Not now');
      await c.settle(500);
      await c.hideCursor();
      await c.wait(500);
      await c.say(
        'It lets it go. The chip goes back to the Waypoint. It does not nag.',
        { spot: ['.gx-bubble'], cap: 'top' },
      );
      c.chapter('A Detour Run');
      await c.say(
        'Now the Debrief of a Detour Run, the third of five.',
        { tail: 100 },
      );
      await c.switchTo('debrief-detour');
      await c.harvest('debrief detour');
      await c.tag('Detour Run 3 of 5');
      await c.say(
        'There is one box for each Run, and this one is filling in. No Stars here: Detours earn no Stars. It passes at ninety-five percent, and the third Run reached eighty-nine.',
        { spot: [[527, 160, 280, 80], [527, 236, 280, 22]], cap: 'bottom' },
      );
      await c.say(
        'The letters and strips are the same as any Run. Escape closes the Debrief. Watch the moon: it gets its third mark.',
        { tail: 100 },
      );
      await c.key('Escape');
      await c.settle(200);
      await c.harvest('close Debrief');
      await c.wait(800);
      await c.say(
        'Three dots are filled now.',
        { spot: [[440, 244, 150, 112]], cap: 'bottom' },
      );
      c.chapter('A passed Detour');
      await c.say(
        'Now the fourth Run passes. When the Debrief slides in, watch the bonus Credits fly down into cargo.',
        { tail: 100 },
      );
      await c.switchTo('debrief-detour-passed');
      await c.tag('Detour passed');
      await c.wait(600);
      await c.say(
        'E went from eighty-one to ninety-six: before, and after. The Detour is passed. It pays one hundred fifty bonus Credits, and they flew into cargo.',
        { spot: ['.gx-db-pass'], cap: 'bottom' },
      );
      await c.say(
        'When I close the Debrief, the moon leaves. Watch it spiral out and away.',
        { tail: 100 },
      );
      await c.key('Escape');
      await c.settle(200);
      await c.harvest('passed Detour closes');
      await c.wait(600);
      await c.say(
        'The moon is gone. The Waypoint keeps a small badge, E fixed, and its card says it too.',
        { spot: [[486, 266, 84, 34], '.gx-note-fixed'], cap: 'bottom' },
      );
      await c.card(
        `<div class="eyebrow">${eyebrow}</div><h1>In short</h1><ul><li>A Detour is a moon with Run marks; the Co-pilot offers it, and Not now is fine.</li><li>A Detour Run has one box a Run and no Stars.</li><li>Passing it pays bonus Credits into cargo, the moon leaves, and a small badge says fixed.</li></ul>`,
        400,
      );
      await c.say('A moon while it is open, a box for each Run, and a badge when it is done.', { tail: 400 });
    },
  },

  // ------------------------------------------------------------------ 4
  {
    id: 'gates',
    name: 'Gates and new Sectors',
    start: 'one-star-short',
    card: card('4 · Gates and new Sectors', 'One Star short of a gate, the jump drive, and the speed Sector chain.'),
    async run(c) {
      await c.say(
        'A new Sector opens when the Jump drive is full. Here is a player one Star short, then the moment the gate opens.',
      );
      await c.reveal('one-star-short');
      await c.settle(300);
      await c.harvest('opening');
      await c.wait(900);
      await c.tag('one Star short');
      await c.say(
        'The Jump drive says fifteen of sixteen Stars. The mark on the gauge is the gate, and the fill is just short of it. Stars only fill this gauge. They are never spent.',
        { spot: ['.gx-gauge'], cap: 'bottom' },
      );
      await c.say(
        'The Co-pilot says it in words: one more Star opens the top row, and two Stars on this Waypoint would do it.',
        { spot: ['.gx-bubble'], cap: 'top' },
      );
      await c.keysHud(true);
      await c.say('Escape, to see the next system from far away.', { tail: 100 });
      await c.key('Escape');
      await c.settle();
      await c.wait(500);
      await c.say(
        'Top row is still locked. It is dim, and it says what it needs: the Stars still to come.',
        { spot: [[890, 520, 150, 50]], cap: 'bottom' },
      );
      await c.keysHud(false);
      c.chapter('A Sector opens');
      await c.say(
        'Now the gate is reached, and the jump drive fires. It charges, blazes through a super zoom into hyperspace, flashes white, and pulls back to show the new system. Nothing skips it. I press four keys in the middle. Watch.',
        { tail: 100 },
      );
      await c.reveal('sector-opens');
      await c.tag('a Sector opens');
      const d0 = (await c.state()).droppedKeys;
      await c.page.waitForFunction(() => window.__galaxy.state().transitions.includes('sector-flight'));
      await c.wait(900);
      await c.keysHud(true, true);
      for (const k of ['Enter', 'Escape', 'ArrowRight', 'Space']) {
        await c.key(k);
        await c.wait(160);
      }
      await c.settle(500);
      await c.harvest('sector opens');
      await c.keysHud(false);
      c.note(`jump drive: dropped ${(await c.state()).droppedKeys - d0} keys of the four mashed`);
      await c.wait(800);
      await c.say(
        'That was the jump drive: the charge, the hyperspace zoom, the flash, and the reveal. I pressed four keys in the middle, and the game dropped all four.',
        { tail: 200 },
      );
      await c.say(
        'We arrived in Top row, which lit up as the ship came in. The Co-pilot speaks again, and its chip points at the first Waypoint.',
        { spot: ['.gx-bubble', '.gx-card'], cap: 'top' },
      );
      c.chapter('The speed Sector');
      await c.say(
        'The last Sector, Open space, is about speed, and it opens its Waypoints differently.',
        { tail: 100 },
      );
      await c.switchTo('speed-chain');
      await c.harvest('speed-chain');
      await c.tag('the speed Sector');
      await c.say(
        'In the other Sectors one Star opens the next Waypoint. Here it takes two. Each small two-star mark on the route says it.',
        { spot: [[648, 164, 50, 34], [744, 398, 50, 34]], cap: 'bottom' },
      );
      await c.say(
        'The Co-pilot spells it out: Cruise 35 needs two Stars to open Cruise 40, and thirty-five words a minute at ninety-five percent does it.',
        { spot: ['.gx-bubble'], cap: 'top' },
      );
      await c.keysHud(true);
      await c.key('ArrowRight');
      await c.settle();
      await c.wait(600);
      await c.say(
        'The next one, Cruise 40, is locked, and its card says what opens it.',
        { spot: ['.gx-card'], cap: 'bottom' },
      );
      await c.keysHud(false);
      await c.card(
        `<div class="eyebrow">${eyebrow}</div><h1>In short</h1><ul><li>The Jump drive gauge shows how far a gate is. Stars only fill it.</li><li>When a Sector opens, the jump drive charges, blazes through hyperspace and flashes out at the new system. Nothing skips it.</li><li>The speed Sector chains on two Stars a Waypoint.</li></ul>`,
        400,
      );
      await c.say('The gauge tells you how far the gate is, and the jump drive tells you it opened.', { tail: 400 });
    },
  },

  // ------------------------------------------------------------------ 5
  {
    id: 'places',
    name: 'The other places',
    start: 'mid-sector',
    card: card('5 · The other places', 'Hangar, Analytics, Free Flight, and what keys do during a transition.'),
    async run(c) {
      await c.say(
        'Every other place is reached from the map, and returns to it. Each has its own way in, and the camera never cuts.',
        { tail: 100 },
      );
      await c.reveal('mid-sector');
      await c.settle(300);
      await c.wait(700);
      await c.tag('the Hangar');
      await c.say(
        'First the Hangar. I click it in the strip, and the ship turns into its bay.',
        { spot: [{ sel: '.gx-hud-btn', text: 'Hangar' }], tail: 100 },
      );
      await c.clickText('.gx-hud-btn', 'Hangar');
      await c.settle();
      await c.harvest('hangar in');
      await c.hideCursor();
      await c.wait(500);
      await c.say(
        'That is the Hangar, today screen inside. Only the way in is new: the bay is the room around it.',
        { spot: [[190, 62, 896, 722]] },
      );
      await c.say('Escape turns the ship back to the map.', { tail: 100 });
      await c.keysHud(true);
      await c.key('Escape');
      await c.settle();
      await c.harvest('hangar out');
      await c.keysHud(false);
      await c.wait(400);
      c.chapter('Analytics');
      await c.tag('Analytics');
      await c.say(
        'Analytics rises out of the console at the bottom of the window. Watch.',
        { spot: [{ sel: '.gx-hud-btn', text: 'Analytics' }], cap: 'top', tail: 100 },
      );
      await c.clickText('.gx-hud-btn', 'Analytics');
      await c.settle();
      await c.harvest('analytics in');
      await c.hideCursor();
      await c.wait(500);
      await c.say(
        'That is today Analytics, with eight weeks of the made-up player. Its Back button takes us home.',
        { spot: [[192, 68, 898, 640]], cap: 'bottom' },
      );
      await c.clickText('button', 'Back to Galaxy Map');
      await c.settle();
      await c.harvest('analytics out');
      await c.hideCursor();
      await c.wait(400);
      c.chapter('Free Flight');
      await c.tag('Free Flight');
      await c.say(
        'Free Flight is the black hole at the centre of the galaxy. It shows only at galaxy zoom, so from a star system I press Escape first.',
        { tail: 100 },
      );
      await c.key('Escape');
      await c.settle();
      await c.wait(500);
      const hole = (await c.state()).holeScreen;
      await c.say(
        'Clicking the black hole drops the camera into it. Watch the fall.',
        { spot: [HOLE], cap: 'top', tail: 100 },
      );
      await c.click(hole.x, hole.y);
      await c.settle();
      await c.harvest('free flight in');
      await c.hideCursor();
      await c.wait(400);
      await c.say('Escape, or its Back button, climbs us back out of the black hole. Watch.', { tail: 100 });
      await c.key('Escape');
      await c.settle();
      await c.harvest('free flight out');
      await c.wait(500);
      await c.say(
        'The black hole is still selected, so the keyboard works too: Space falls in again.',
        { tail: 100 },
      );
      await c.keysHud(true);
      await c.key('Space');
      await c.keysHud(false);
      await c.settle();
      await c.hideCursor();
      await c.wait(300);
      const own = 'read the old map';
      await c.say(
        'This is Free Flight, your own text. I replace the sample with a few words of my own.',
        { spot: ['textarea'], cap: 'top', during: async () => {
          await c.wait(2500);
          await c.clickSel('textarea', { linger: 150 });
          await c.page.keyboard.press('ControlOrMeta+a');
          await c.page.keyboard.press('Backspace');
          for (const ch of own) {
            await c.page.keyboard.press(ch === ' ' ? 'Space' : ch);
            await c.wait(100 + Math.random() * 110);
          }
        } },
      );
      await c.say('Start Free Flight forms the Action Deck around my text.', { spot: [{ sel: 'button', text: 'Start Free Flight' }], cap: 'top', tail: 100 });
      await c.clickText('button', 'Start Free Flight');
      await c.settle();
      await c.harvest('free flight start');
      await c.hideCursor();
      await c.wait(300);
      const typing = c.typeRun(own, { seed: 9, wpm: 13.5, realSec: 60, k: 1, tailKeys: 8 });
      await c.say('The beginner types it. It is short, so it plays at the real pace.', { cap: 'bottom' });
      await typing.done;
      await c.settle(100);
      await c.harvest('free flight to Debrief');
      await c.wait(1800);
      await c.say(
        'Free Flight has a practice Debrief of its own. It shows the Run, but no Stars, because a text of your own does not earn them.',
        { spot: ['.gx-debrief'], cap: 'bottom' },
      );
      await c.say('Escape closes it, and we are back at the map.', { tail: 100 });
      await c.key('Escape');
      await c.settle();
      await c.harvest('free flight debrief closes');
      await c.wait(500);
      { const zs = await c.state(); c.note(`after the Free Flight Debrief closes: zoom=${zs.zoom} hole=${zs.hole} place=${await c.page.evaluate(() => window.__galaxy.place())}`); }
      c.chapter('Keys during a transition');
      await c.tag('keys during a flight');
      await c.say(
        'Last thing. While any transition plays, keys are dropped, never saved up for later. The yellow keys are what I press, and the count is what the game threw away.',
        { cap: 'bottom' },
      );
      await c.say(
        'I press Escape, to pull back, and then mash keys all through the flight, Enter and the arrows too.',
        { tail: 100 },
      );
      await c.keysHud(true, true);
      await c.key('Escape');
      for (const k of ['a', 'Enter', 'ArrowRight', 'Space', 'r', 'Enter', 'ArrowLeft', 'Escape']) {
        await c.wait(90);
        await c.key(k);
      }
      await c.settle();
      const s1 = await c.state();
      c.note(`after the mash: zoom=${s1.zoom}, place=${await c.page.evaluate(() => window.__galaxy.place())}, dropped=${s1.droppedKeys}`);
      await c.wait(700);
      await c.say(
        'Nine keys pressed. The first one started the flight, and the game dropped the other eight. Nothing launched, and nothing moved.',
        { cap: 'bottom' },
      );
      await c.keysHud(false);
      await c.key('Space');
      await c.settle();
      await c.wait(300);
      await c.say(
        'The same in a Run. Enter flies in, and I press the first letters of the text during the flight.',
        { tail: 100 },
      );
      await c.keysHud(true, true);
      await c.key('Enter');
      for (const k of ['r', 'e', 's', 'o', 'r', 't']) {
        await c.wait(110);
        await c.key(k);
      }
      await c.settle();
      const g = await c.page.evaluate(() => window.__galaxy.game());
      c.note(`after the Run-in mash: typed=${g.typed}, phase=${g.phase}`);
      await c.wait(300);
      await c.say(
        'Six letters dropped. The Run still starts at its first letter, and a key typed at the wrong moment can never hit a chip.',
        { spot: [[40, 218, 140, 48]], cap: 'bottom' },
      );
      await c.keysHud(false);
      await c.key('Escape');
      await c.settle();
      await c.clickSel('.gx-pause .gx-btn-quiet');
      await c.settle();
      await c.hideCursor();
      await c.card(
        `<div class="eyebrow">${eyebrow}</div><h1>In short</h1><ul><li>Hangar: a turn into the bay. Analytics: rising out of the console. Free Flight: a fall into the black hole.</li><li>Each one comes back to the map the same way, and the camera never cuts.</li><li>Keys during any transition are dropped, never queued.</li></ul>`,
        400,
      );
      await c.say('Every place is one move away, and every move is one flight.', { tail: 400 });
    },
  },
];
