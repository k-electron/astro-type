// PROTOTYPE (#193): what the three walkthrough videos show and say.
// Each step: moment, surface, the line spoken, and what to spotlight (data-vo ids, in turn).
export const VIDEOS = [
  {
    id: 'A',
    name: 'The next button',
    intro:
      'Variant A: the next button. The Navigator never talks and never shows a plan. Its suggestion simply becomes the main button, with one line that says why.',
    steps: [
      [
        'stay',
        'home',
        "Day seven. Home's main button says Continue: R and U. Under it, the why: one more Star first, until 2 Stars or 5 flights.",
        ['go', 'why'],
      ],
      [
        'stay',
        'map',
        'On the Galaxy Map, the suggested Waypoint glows and says Next.',
        ['map-mark'],
      ],
      [
        'detour-offer',
        'debrief',
        'After a Run where E stood out, the main button becomes Detour: E, and says how long it takes. The why line gives the numbers: E missed 12 in 100, your other keys about 4. Not now sits right beside it.',
        ['go', 'why'],
      ],
      [
        'detour-offer',
        'map',
        'The map shows the Detour as a small loop hanging off R and U.',
        ['map-detour'],
      ],
      [
        'detour-run',
        'debrief',
        'A Detour earns no Stars, so the Stars make way for its progress: one box a Run, up to five. The button goes straight on to Run 2.',
        ['detour-meter', 'go'],
      ],
      [
        'detour-passed',
        'debrief',
        'When it passes, a green line says so: E, 88 to 96 percent, and 150 bonus Credits. The button takes you back to R and U.',
        ['moment', 'go'],
      ],
      [
        'next-waypoint',
        'debrief',
        'Two Stars on R and U, so the button moves on: Next, T and Y.',
        ['go'],
      ],
      [
        'ease-off',
        'debrief',
        'Three T and Y Runs without a Star, and no one key to blame. The button turns calm: one Run of R and U, then back. Accuracy first: slow down a little.',
        ['go', 'why'],
      ],
      [
        'stop-today',
        'debrief',
        'The second time in a day, the button becomes Done for today.',
        ['go'],
      ],
      [
        'stop-today',
        'home',
        'Home says the same, with Keep flying right next to it.',
        ['go'],
      ],
      [
        'fixed',
        'debrief',
        'Next day. E is holding up in ordinary Runs: a green line and 50 Credits. The button carries on with T and Y.',
        ['moment', 'go'],
      ],
      [
        'detour-capped',
        'debrief',
        'A Detour that runs out after five Runs is shown calmly: 7 to 3, better, not there yet, no penalty. Back to W and O.',
        ['moment', 'go'],
      ],
      [
        'fewest-stars',
        'map',
        'One Star short of the next Sector. On the map, Q and P is marked Next, because it has the fewest Stars.',
        ['map-mark', 'why'],
      ],
    ],
    outro:
      "That's variant A. It's quiet, and ignoring it is just pressing another button.",
  },
  {
    id: 'B',
    name: 'Flight plan',
    intro:
      'Variant B: the flight plan. The Navigator shows the next two or three flights, each with its reason. Only the first is a real suggestion. The rest are a forecast, and can change after any Run.',
    steps: [
      [
        'stay',
        'home',
        "Home shows today's flight plan as a route: R and U for a second Star, then T and Y, then W and O. Only step one has a button.",
        ['plan', 'go'],
      ],
      [
        'stay',
        'map',
        "On the map, the plan's steps are numbered on the Waypoints.",
        ['map-mark'],
      ],
      [
        'detour-offer',
        'debrief',
        'After a Run, the plan sits beside the results. A Detour for E has just been added, marked new in plan, with its numbers. After it: back to R and U, then T and Y, if it goes well.',
        ['plan', 'go'],
      ],
      [
        'detour-offer',
        'map',
        'The map numbers the same plan, with the Detour hanging off R and U as step one.',
        ['map-detour'],
      ],
      [
        'detour-run',
        'debrief',
        'Inside the Detour, the plan shows the next Detour Run, and what happens if it passes.',
        ['detour-meter', 'plan'],
      ],
      [
        'detour-passed',
        'debrief',
        'Passed: the banner says 88 to 96 percent and 150 Credits, and the plan swings back to R and U.',
        ['moment', 'plan'],
      ],
      [
        'next-waypoint',
        'debrief',
        'Two Stars, and the plan moves along: T and Y, W and O, Q and P.',
        ['plan'],
      ],
      [
        'ease-off',
        'debrief',
        'Easing off puts one easy Run of R and U at the front of the plan, marked new.',
        ['plan'],
      ],
      [
        'stop-today',
        'debrief',
        'Done for today becomes step one, and tomorrow is step two.',
        ['plan'],
      ],
      ['stop-today', 'home', 'Home shows the same plan.', ['plan']],
      [
        'fixed',
        'debrief',
        'E is holding up shows as a banner. The plan carries on with T and Y.',
        ['moment', 'plan'],
      ],
      [
        'detour-capped',
        'debrief',
        'The capped Detour ends, and the plan sends you back to W and O.',
        ['moment', 'plan'],
      ],
      [
        'fewest-stars',
        'map',
        'One Star short: the plan puts Q and P first, then the new Sector.',
        ['map-mark', 'go'],
      ],
    ],
    outro:
      "Variant B shows where you're heading. The catch: the Navigator only really knows the next step, so the rest of the plan will often change.",
  },
  {
    id: 'C',
    name: 'Navigator on comms',
    intro:
      'Variant C: the Navigator on comms. The Navigator is one of the crew. After a Run it talks to you, says why in plain words, shows the numbers as proof, and gives you two replies.',
    steps: [
      [
        'stay',
        'home',
        'Home opens with the Navigator greeting you: R and U again today, one more Star there. Two replies: fly it, or see the map.',
        ['comms', 'go'],
      ],
      [
        'stay',
        'map',
        'On the map, the Navigator pins its suggestion to the Waypoint.',
        ['map-mark'],
      ],
      [
        'detour-offer',
        'debrief',
        'After the Run, the Navigator comes on comms: your E is slipping, 12 misses in 100, against about 4 on your other keys. The numbers sit underneath as proof. Take the Detour, or not now.',
        ['comms', 'receipts', 'go'],
      ],
      [
        'detour-run',
        'debrief',
        "Inside the Detour, it explains why the drill doesn't count: drills make every key look easy, so the test is in real words.",
        ['comms', 'detour-meter'],
      ],
      [
        'detour-passed',
        'debrief',
        'When E is back, it says so, hands over 150 Credits, and says it picked a Stage with plenty of E.',
        ['comms', 'receipts'],
      ],
      [
        'next-waypoint',
        'debrief',
        'Two Stars: nice flying. T and Y next, with a tip for the longer reach.',
        ['comms'],
      ],
      [
        'ease-off',
        'debrief',
        "Easing off sounds like a friend: tough stretch, it's not any one key, one easy lap, a little slower.",
        ['comms', 'go'],
      ],
      [
        'stop-today',
        'debrief',
        "Then: let's call it a day. Keep flying is still there.",
        ['comms'],
      ],
      [
        'fixed',
        'debrief',
        "Next day: remember E? 97 in 100, in ordinary Runs. Yesterday's Detour stuck.",
        ['comms', 'receipts'],
      ],
      [
        'detour-capped',
        'debrief',
        'A Detour that runs out: better, not there yet, no harm done.',
        ['comms'],
      ],
      [
        'fewest-stars',
        'map',
        'One Star short: on the map, the Navigator points at Q and P.',
        ['map-mark'],
      ],
    ],
    outro:
      'Variant C feels the most like a game, and has the most room to explain. The risk is that it talks too much, so its lines would have to stay this short.',
  },
  {
    id: 'D', name: 'Button, voice for big moments',
    intro: 'Variant D mixes A and C. The suggestion is always the main button, as in A. Most of the time a single why line explains it. But when something big happens, the Navigator comes on comms in place of that line.',
    steps: [
      ['stay', 'home', 'An ordinary suggestion stays quiet: Continue, R and U, with one line of why.', ['go', 'why']],
      ['detour-offer', 'debrief', 'A Detour offer is a big moment, so the Navigator says it: your E is slipping, with the numbers underneath. The button below is still the way to take it, and Not now sits beside it.', ['comms', 'go']],
      ['detour-run', 'debrief', 'Inside the Detour, things are routine again: the progress boxes, a why line, and the button for Run 2.', ['detour-meter', 'why']],
      ['detour-passed', 'debrief', 'Passing is a big moment: E is back, 88 to 96 percent, and 150 Credits.', ['comms', 'go']],
      ['next-waypoint', 'debrief', 'Moving on to T and Y is routine: just the button.', ['go']],
      ['ease-off', 'debrief', 'Easing off gets the voice, because it should sound kind, not like a verdict.', ['comms', 'go']],
      ['stop-today', 'home', 'So does calling it a day, on Home as well.', ['comms']],
      ['fixed', 'debrief', 'And so does E holding up the next day.', ['comms']],
      ['fewest-stars', 'map', 'On the map, the suggested Waypoint is marked Next, as in A.', ['map-mark']],
    ],
    outro: 'Variant D is quiet when nothing much is happening, and speaks up when something is. Following it is always one press, and ignoring it is pressing another button.',
  },
];
