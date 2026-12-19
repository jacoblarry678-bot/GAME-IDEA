/**
 * Chapter 10 — "The Forgotten Player". Original dialogue for this non-canon
 * continuity. The faceless figure behind the collapse is revealed: WREN,
 * Colton's first friend and "player two" from the memories the Gaming
 * Afterlife returned — an original character who exists only in this game.
 * Nothing here retells or changes the films.
 */
export const SPEAKERS10 = {
  wren: { name: 'Wren', color: '#5affd8' },
};

export const BARKS10 = {
  unknown: {
    taunt: ['Press start, player one.', 'You remember the moves. Not the person who taught you.', 'Again. We always played again.'],
    hurt: ['You never used to hit that hard.', 'Still player one, then.'],
    forget: ['Forget that one too.', 'How did that one go again?', 'Easier, isn\'t it? Not remembering.'],
  },
  isaiah: {
    memory: ['Grab the memory — it\'s yours!', 'Colton, the light on the floor — that\'s what it took!'],
    save: ['The crystal! Break it before it loads!', 'It\'s saving — smash that thing!'],
    channel: ['Keep moving in! Hit it!', 'Don\'t let it pull you to the edge!'],
  },
};

export const LINES10 = {
  open: [
    ['game', 'Battle City. The morning after the Convergence.'],
    ['bryarRadio', 'Those fragments PLAYER_UNKNOWN took — I followed where the light went. It didn\'t go to any world I\'ve got on file.'],
    ['colton', 'Then where did it go?'],
    ['bryarRadio', 'Somewhere that isn\'t finished loading. There\'s a door on the south-west road. It looks… pixelated.'],
    ['isaiah', 'They took the fragments home.'],
    ['colton', 'Then we go knock.'],
  ],
  openRest: [
    ['game', 'On the south-west road, a door made of square pixels hangs in the air. Above it: PRESS START.'],
    ['isaiah', 'That\'s an arcade font.'],
    ['colton', 'I know. I don\'t know how I know.'],
  ],
  gateTip: 'The pixel door is on the south-west road (bottom-left of the map). Walk up to it and press G.',
  arrive: [
    ['game', 'SAVE 00 — LOADING… 25%'],
    ['isaiah', 'It\'s a town. Half a town.'],
    ['colton', 'I know this street. There\'s an arcade down there. Highscore.'],
    ['colton', 'I used to come here with someone.'],
    ['unknown', 'You remember the street. That\'s further than you got last time.'],
    ['isaiah', 'That voice —'],
    ['unknown', 'Look around if you want. It\'s my save. You\'ll only find what I left in it.'],
  ],
  arriveRest: [
    ['bryarRadio', 'Most of that place isn\'t loaded. Those columns of light — they read like save beacons. Light them and more of the town should load in.'],
    ['colton', 'Three of them. The arcade, a rooftop… and a street where it\'s raining.'],
  ],
  townTip: 'LOAD THE TOWN: light the three SAVE BEACONS — the Highscore arcade (west), the rooftop (east) and Rain Street (north-west, by the loading wall). Walk up to a beacon and press G. Any order.',
  // the three beacons
  arcade: [
    ['game', 'The cabinets flicker on by themselves. ATTRACT MODE.'],
    ['isaiah', 'Colton — the demo players. They\'re climbing out of the screens.'],
  ],
  ghostTip: 'ATTRACT GHOSTS LEARN: four hits of the same kind in a row and they READ that kind for six seconds (it barely hurts them). Mix light, heavy (hold) and energy (E) attacks.',
  arcadeDone: [
    ['colton', 'The high score machine. Row one\'s me. Row two is still… blank.'],
    ['isaiah', 'Somebody erased it on purpose.'],
  ],
  roof: [
    ['game', 'The stairs to the roof are unloaded. On the street below: two pads. 1P. 2P.'],
    ['isaiah', '"Two players." It wants both of us standing on them at once.'],
    ['colton', 'We used to do this. Somebody used to do this with me.'],
  ],
  padTip: 'TWO-PLAYER PADS: walk onto one pad and press C to switch heroes — the one you leave behind HOLDS that pad. Then walk the other hero onto the other pad.',
  padNoSwitch: 'Both pads must be held at once. Isaiah needs to be with you (and hero switching unlocked) for this one.',
  roofDone: [['game', 'STAIRS LOADED.'], ['isaiah', 'Up we go. Together, apparently.']],
  rain: [
    ['game', 'Rain Street. It only rains here.'],
    ['colton', 'This is where we lost. The GAME OVER memory. We sat on that kerb and —'],
    ['unknown', 'Don\'t. That part isn\'t yours any more.'],
    ['isaiah', 'Something\'s rubbing out the street — Erasers!'],
  ],
  eraserTip: 'ERASERS make you FORGET an ability when they hit you (its HUD tile reads FORGOTTEN). It comes back after a few seconds — or the moment you destroy the Eraser holding it (HOLDS … over its head).',
  rainDone: [['colton', 'We always pressed continue.'], ['isaiah', 'Then let\'s press it.']],
  beaconLit: 'SAVE BEACON {n}/3 — {name} loaded.',
  // all three
  loaded: [
    ['game', 'SAVE 00 — LOADING… 100%.'],
    ['game', 'The wall at the north end of town finishes loading. It was never a wall. It was a bridge.'],
    ['unknown', 'Fine. Come and see what nobody came for.'],
  ],
  bridgeTip: 'The BRIDGE is open. Cross it (north) to the plaza at the end of the Lost Save.',
  // the boss
  bossIntro: [
    ['game', 'A plaza at the end of the save. A bench. A lamp. Someone sitting under it.'],
    ['unknown', 'I used to sit here and wait for you. Every day. After.'],
    ['colton', 'After what?'],
    ['unknown', 'The Last Day. We promised — if one of us got lost, the other one comes and finds them.'],
    ['unknown', 'Nobody came.'],
    ['isaiah', 'He didn\'t leave you. Someone pulled that memory out of his head. We saw it happen.'],
    ['unknown', 'I know. I watched. So I took my face out of everyone else\'s, too. If nobody remembers you, nobody has to feel bad about forgetting.'],
    ['unknown', 'The Zero Point was the heart of this save. When it broke, the pieces landed in your worlds — everything you fixed is built on them.'],
    ['unknown', 'I\'m putting them back. I\'m loading my save. Your worlds will just have to… unload.'],
    ['colton', 'There are people in those worlds.'],
    ['unknown', 'There were people in this one. Player one. Press start.'],
  ],
  bossTip: 'THE FORGOTTEN PLAYER. Phase I — PLAYER TWO: it fights like you. Its pink FORGET pulse (dodge through it or get out of range) wipes an ability and drops it on the plaza as a glowing MEMORY: pick it up to remember — and your next hit staggers it.',
  phase2: [
    ['unknown', 'Remember all the worlds you saved? I do. Every single one.'],
    ['game', 'Pieces of every deleted world flicker across the plaza.'],
  ],
  phase2Tip: 'Phase II — EVERY DELETED WORLD: it remixes the worlds (anvils, white triangles, void tiles — dodge the markers). When it makes a SAVE STATE, break the crystal fast: if it survives, the boss LOADS and gets back the health you took.',
  phase3: [
    ['unknown', 'This is what the Last Day looked like. From where I stood.'],
    ['game', 'The outer rings of the plaza fall away into nothing.'],
  ],
  phase3Tip: 'Phase III — THE LAST DAY: the plaza shrinks. When it channels NOBODY CAME it pulls you toward the unloaded edge (which hurts): keep moving inward and land hits to break the channel.',
  // the reveal
  defeat: [
    ['game', 'The Forgotten Player drops to one knee. The plaza holds its breath.'],
    ['unknown', 'Go on, then. You win. You always win. You\'re player one.'],
    ['colton', 'The high score.'],
    ['colton', 'Row two. You said you\'d put my name up there. Next to yours. Forever.'],
    ['colton', 'W. R. N.'],
    ['game', 'Far behind them, in the arcade, the high score table finishes loading. ROW 2 — WRN — 999,980.'],
    ['colton', 'Wren.'],
    ['game', 'And the face loads.'],
  ],
  reveal: [
    ['wren', '…You remembered.'],
    ['colton', 'I\'m sorry. I didn\'t come. I didn\'t know I was supposed to.'],
    ['wren', 'I know. I knew the whole time. That\'s what made it worse.'],
    ['isaiah', 'And the fragments?'],
    ['wren', 'Either I put them back, and this town gets to exist again — or you take them, and everything you saved stays saved.'],
    ['wren', 'Your call, player one. It was always going to be.'],
  ],
  promiseAfter: [
    ['colton', 'No. You keep them. I\'ll find a way where your town and our worlds both get to exist.'],
    ['wren', 'You don\'t know how.'],
    ['colton', 'Not yet. But this time somebody\'s coming back for you. I promise. Again.'],
    ['wren', '…Player two can wait one more round.'],
    ['game', 'Wren sits back down on the bench under the lamp. This time it looks like waiting for something.'],
  ],
  stopAfter: [
    ['colton', 'I\'m sorry. Everyone out there lives on these now. I can\'t let them unload.'],
    ['wren', 'I know. You were always going to pick them. That\'s why I made you pick.'],
    ['game', 'Wren opens a hand. The fragments\' light drifts across to Colton.'],
    ['wren', 'At least now you\'ll remember what it cost.'],
    ['game', 'At the edges of the plaza, very slowly, the Lost Save starts to unload.'],
  ],
  ending: [
    ['isaiah', 'Wren. That\'s a good name.'],
    ['colton', 'It was on the high score table the whole time. I just couldn\'t read it.'],
    ['wren', 'Then don\'t forget it again.'],
    ['game', 'SAVE 00. The Forgotten Player is remembered.'],
  ],
  tokenTip: 'LOST TOKENS: six arcade tokens are hidden around the Lost Save. They are worth Glitch Shards.',
  // free roam: Wren on the bench
  wrenBench: {
    promise: [['wren', 'Still waiting. It\'s different when you know someone\'s coming.'], ['wren', 'Beat my score yet? No? Thought not.']],
    stop: [['wren', 'It\'s unloading slowly. I don\'t mind. I got remembered first.'], ['wren', 'Go on. Your worlds are waiting for you.']],
  },
};
