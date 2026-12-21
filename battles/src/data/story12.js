/**
 * Chapter 12 — "The Final Decision". Original dialogue for this non-canon
 * continuity. Every triangle over Battle City goes dark at once, and the worlds
 * Colton saved start falling toward one point: the Zero Point, where every
 * fragment came from. In the middle of it is ZERO — and ZERO has grown a shape
 * (the Collapse, an original entity). Colton closes the rifts, fights the
 * Collapse through four universes, and then decides what happens to the
 * multiverse: restore it, recreate it, or — if enough friends came — hold it
 * up together. Nothing here retells or changes the films.
 */
export const SPEAKERS12 = {
  collapse: { name: 'The Collapse', color: '#f4f6ff' },
  zero12: { name: 'ZERO', color: '#c8d0ea' },
};

export const BARKS12 = {
  collapse: {
    taunt: ['Everything falls eventually. I am only early.', 'Let go. It is easier at the bottom.', 'Every world you saved is already falling.', 'I was here before the first save.'],
    hurt: ['That was a world. You broke a world.', 'Still falling.'],
    adapt: ['I know that one now.', 'You keep doing the same thing.', 'Learned.'],
  },
  isaiah: {
    pull: ['It\'s pulling us in — hit it!', 'Run outward, Colton, run!'],
    over: ['Triangle! Get on a triangle!', 'White triangles — move!'],
    orbs: ['The orbs! Break the orbs before zero!', 'Three orbs — I\'ll take the left one!'],
    adapt: ['It\'s learned that form — switch it up!', 'Try something else, it\'s reading you!'],
  },
  wren: {
    hold: ['I\'ve got the save — go!', 'Holding it. Hit it now!'],
  },
};

/** The nine bonds the ending reads (shown on the decision and in the epilogue). */
export const BONDS12 = [
  { id: 'raylee', name: 'Raylee', yes: 'Raylee was restored, not absorbed (Chapter 2).', test: (c) => c.raylee !== 'absorb' },
  { id: 'king', name: 'The Storm Sand King', yes: 'The King was made an ally (Chapter 4).', test: (c) => c.king === 'ally' },
  { id: 'brady', name: 'Brady', yes: 'The Hand was not bound to Colton (Chapter 5).', test: (c) => c.hand !== 'bind' },
  { id: 'queen', name: 'The Fungus Queen', yes: 'The Queen was cured (Chapter 6).', test: (c) => c.queen === 'cure' },
  { id: 'gavin', name: 'Gavin', yes: 'Gavin was not exiled (Chapter 7).', test: (c) => c.ch7 !== 'exile' },
  { id: 'omni', name: 'Omnipotent Colton', yes: 'The memories were remembered (Chapter 8).', test: (c) => c.ch8 === 'remember' },
  { id: 'variants', name: 'The Variants', yes: 'The Variants were recruited (Chapter 9).', test: (c) => c.ch9 === 'recruit' },
  { id: 'wren', name: 'Wren', yes: 'The promise to Wren was kept (Chapter 10).', test: (c) => c.ch10 === 'promise' },
  { id: 'rifts', name: 'Every world', yes: 'All six rifts at the Zero Point were closed (Chapter 12).', test: (c, g) => (g?.zeropoint?.riftsClosed ?? 0) >= 6 },
];
export const BONDS_NEEDED = 7;

export const LINES12 = {
  open: [
    ['game', 'Battle City. The morning after the Ascent.'],
    ['game', 'Twelve white triangles hang over the plaza. One by one — then all at once — they go dark.'],
    ['isaiah', 'Colton. The sky.'],
    ['colton', 'It\'s not the sky. It\'s everything behind it. Look — it\'s moving.'],
    ['game', 'Far to the north-west, a black sphere opens in the clouds. Everything nearby leans toward it, very slightly, like a room that has started to tilt.'],
  ],
  openWren: {
    promise: [
      ['wren', 'That\'s the Zero Point. Or what\'s left of it.'],
      ['colton', 'Wren. You know what it is?'],
      ['wren', 'It\'s where SAVE 00 started. Where everything started. Before the first world, there was a point where nothing was yet. When it broke, the pieces flew into your worlds. You\'ve been picking them up for twelve chapters of your life.'],
    ],
    stop: [
      ['wren', 'That\'s the Zero Point. Or what\'s left of it.'],
      ['colton', 'Wren? You\'re — you\'re flickering.'],
      ['wren', 'Still unloading. Slowly. I came anyway. It\'s where SAVE 00 started — where everything started. When it broke, the pieces flew into your worlds.'],
    ],
  },
  openRest: [
    ['wren', 'It wants them back. Every fragment. And every world that was built on one.'],
    ['bryarRadio', 'Colton! Every reading I own just pointed the same way. North-west. There\'s a door standing on the far north-west road — a plain white door, no wall around it.'],
    ['isaiah', 'Of course there is.'],
    ['colton', 'Everything we saved is falling into that thing. We go now.'],
  ],
  gateTip: 'The WHITE DOOR stands on the far north-west road (left of the plaza, past the temple gate). Walk up to it and press G.',
  arrive: [
    ['game', 'The Zero Point. White floors on an ink-black nothing, falling very slowly toward a sphere that is darker than dark.'],
    ['isaiah', 'Those are our worlds. Look — the desert, the temple, the cartoon one. Pouring into it.'],
    ['wren', 'Six rifts. Six worlds that already collided with each other, falling first. Each one is held open by a heart.'],
    ['wren', 'Break a heart, the rift closes, that world stops falling. And if somebody over there still trusts you — they can come through.'],
    ['colton', 'And the middle?'],
    ['wren', 'The Core. When enough of the rifts are shut, it\'ll wake up. Then whatever\'s in ZERO comes out to meet you.'],
  ],
  arriveTip: 'Cross a bridge to a RIFT island and stand by its rift. Beat what comes through, then break the Rift Heart. THREE closed rifts wake the Core — closing all six brings more friends to the last fight.',
  riftOpen: ['Something is coming through the rift!', 'The rift is spilling over!', 'Here it comes!'],
  // a friend comes through a closed rift (only if the earlier choice allows it)
  friend: {
    raylee: [['rayleeLight', 'Colton. The Fractured Multiverse is holding. You held it first — so I\'m holding back. I\'ll be there at the end.']],
    king: [['king', 'THE SAND REMEMBERS WHO STOOD BESIDE IT. CALL, AND I WILL ANSWER, SMALL KING.']],
    brady: [['brady', 'Brought a bigger flashlight. Like the journal said. I\'ll see you in the middle, Colton.']],
    queen: [['queen', 'The garden is quiet. You did that. When you need roots, I will grow them.']],
    gavin: [['gavin', 'I\'m not saying I\'m loyal. I\'m saying I\'m HERE. Which is better, honestly.']],
    omni: [['altcolton', 'I remember all of it now. Even the parts that hurt. Let me help you carry the rest.']],
  },
  noFriend: [['game', 'The rift closes. Nobody comes through — nobody over there was asked to.']],
  coreAwake: [
    ['game', 'Three rifts closed. The Core wakes: a beam of white light stands in its middle.'],
    ['wren', 'That\'s the step in. Close more rifts first if you want — every world you shut is one more friend at the end.'],
  ],
  allRifts: [['game', 'All six rifts are closed. Every world Colton saved has stopped falling.'], ['isaiah', 'That\'s everyone. Let\'s finish it.']],
  bossIntro: [
    ['game', 'The beam folds inward. ZERO opens like an eye.'],
    ['game', 'Something steps out of it: a figure made of the nothing between worlds, with a small black sphere where its heart should be.'],
    ['collapse', 'Colton. You have been collecting me.'],
    ['colton', 'Collecting — the fragments. They were you.'],
    ['collapse', 'Every one. Every world you saved is standing on a piece of me. I would like them back.'],
    ['isaiah', 'And then what? The worlds just — fall?'],
    ['collapse', 'Then nothing falls again. Nothing breaks. Nothing is forgotten, because nothing is there to forget. I am not cruel. I am what happens when nobody decides.'],
    ['wren', 'It was there under SAVE 00 the whole time. Every time a game ended and nobody pressed continue, it got a little bigger.'],
    ['colton', 'Then I\'m deciding. Right now.'],
    ['collapse', 'Good. Decide while you fall.'],
  ],
  bossTip: 'THE COLLAPSE takes the fight through four universes. It ADAPTS: if one form deals most of the damage it stops feeling it — switch transformations (or let Isaiah take over). THE PULL drags you in: land hits to break it.',
  phase2: [
    ['collapse', 'You fight well on nothing. Let us see you fight at home.'],
    ['game', 'The Core falls away. Battle City falls up to meet them — the plaza, with every other world raining down around it.'],
    ['isaiah', 'That\'s our street! That\'s — that\'s the bakery!'],
    ['colton', 'Then we don\'t let it hit the ground.'],
  ],
  phase2Tip: 'BATTLE CITY: FALLING WORLDS crash down across the plaza — keep moving out of the coloured circles. It calls the Collapsed: when one falls, it splits into the two enemies it was made of.',
  phase3: [
    ['collapse', 'Every game ends. You know where they go.'],
    ['game', 'The plaza tips over into blue light. The Throne of Triangles. The Gaming Afterlife — where every game goes when it is over.'],
    ['collapse', 'GAME OVER, Colton. Say it with me.'],
    ['colton', 'Never liked that screen.'],
  ],
  phase3Tip: 'THE GAMING AFTERLIFE: GAME OVER wipes the whole floor except three white triangles. When it starts counting, get onto one.',
  phase4: [
    ['collapse', 'Enough. Every world at once.'],
    ['game', 'Every universe lands on the same spot: the Collision Point of the Convergence, six skies pressed together.'],
    ['collapse', 'Count with me. From twelve. When I reach zero, nothing is left to count.'],
  ],
  phase4Friends: [
    ['game', 'Behind Colton, the rifts he closed open one last time — the right way round.'],
  ],
  phase4Alone: [
    ['isaiah', 'It\'s just us.'],
    ['colton', 'It\'s been just us before.'],
  ],
  phase4Wren: [['wren', 'Not alone, actually. I\'ve got the save, Colton. If it hits zero, I\'ll hold it. Go!']],
  phase4Tip: 'THE CONVERGENCE: the ZERO COUNTDOWN — three world orbs circle the Collapse. Break all three before zero and it is EXPOSED (+50% damage). It also splices two worlds into one body. Friends you earned fight beside you.',
  defeat: [
    ['game', 'The Collapse kneels on the Collision Point. Around it, every sky stops moving.'],
    ['collapse', 'You decided. While falling. I did not think anyone could.'],
    ['colton', 'I had help.'],
    ['game', 'The small black sphere drifts out of its chest and into Colton\'s hands: every fragment of the Zero Point, finally in one place.'],
    ['wren', 'That\'s it. The whole thing. Everything started there, and now it\'s yours.'],
    ['isaiah', 'So what do we do with it?'],
    ['collapse', 'Put me back together, and every world goes back to the way it was before I broke. Or start again — write every world fresh, with nothing underneath to fall into.'],
  ],
  defeatTogether: [
    ['wren', 'Or — look behind you.'],
    ['game', 'Everyone who came through the rifts is standing on the Collision Point. Nobody says anything. Nobody needs to.'],
  ],
  // the decision's aftermath, before the epilogue
  restore: [
    ['colton', 'Everything as it was. Every world in its own place. Nobody falling.'],
    ['game', 'Colton closes his hands. The fragments come home one by one, and the Zero Point is whole for the first time since before the first save.'],
    ['collapse', 'Whole. I had forgotten what that was like.'],
    ['game', 'The worlds drift apart like ships leaving a harbour — slowly, waving.'],
    ['isaiah', 'Does that mean the powers go too?'],
    ['wren', 'Not the ones you earned. Only the ones that were borrowed.'],
  ],
  recreate: [
    ['colton', 'Nothing should be built on top of something that wants to fall. We start again.'],
    ['game', 'Colton opens his hands. The fragments lift, spin — and become a blank white page the size of the sky.'],
    ['collapse', 'A page. With nothing under it.'],
    ['game', 'Every world is drawn again, line by line, the way Colton remembers it. Some of the lines come out a little different.'],
    ['isaiah', 'Hey. My street\'s got a bakery AND a comic shop now.'],
    ['wren', 'He remembered it better than it was. That\'s allowed.'],
  ],
  together: [
    ['colton', 'Nobody holds this alone. Not me. Not it. Everyone.'],
    ['game', 'Colton holds the sphere out. One by one, every friend who came puts a hand on it.'],
    ['game', 'The fragments split — one for every world — and every world takes its own piece home. Nothing is underneath anything any more. They hold each other up.'],
    ['collapse', 'Nobody is at the bottom.'],
    ['wren', 'Nobody is at the top, either. That\'s the trick.'],
    ['collapse', 'Then I am — not needed.'],
    ['colton', 'You\'re welcome to stay. Somebody has to remember where everything started.'],
  ],
  // epilogue cards (one per bond, then one for the Chapter 11 choice, then the ending's last word)
  epilogue: {
    raylee: { yes: 'Raylee went home to the Fractured Multiverse and kept every island that wanted to stay. She visits Battle City on Sundays and pretends it is for the food.', no: 'The dark half Colton absorbed is quiet now. Sometimes, at night, it hums a song Raylee used to like.' },
    king: { yes: 'The Storm Sand King rebuilt the Forgotten Dimension one dune at a time. Every abandoned draft has a place in it, and a name.', no: 'The sealed King sleeps under the Deleted Desert. The sand still moves when Colton visits, the way a dog\'s tail moves in its sleep.' },
    brady: { yes: 'Brady went back to the Ancient Temple with a bigger flashlight and wrote the last page of his journal: "Day 1,000: it doesn\'t point at anyone any more."', no: 'The Hand stayed bound to Colton. It has not reached for anything since the Zero Point. It just holds on.' },
    queen: { yes: 'The cured Fungus Queen let the Spored Universe grow in every colour it wanted. The Lumen Seeds glow all night now.', no: 'The garden burned and grew back. The new mushrooms are small and shy, and they turn to face the sun.' },
    gavin: { yes: 'Gavin opened the BOX OFFICE again. Every box has something good in it now. He insists this was always the plan.', no: 'Nobody has seen Gavin since the exile. Once a year, a box turns up on Colton\'s step. It is always empty, and it always has a bow on it.' },
    omni: { yes: 'Omnipotent Colton kept every memory, even the ones that hurt, and keeps the Gaming Afterlife open: anyone who wants to continue, can.', no: 'Some memories stayed released. Colton does not miss them, exactly. He just sometimes laughs at a joke and can\'t remember why it\'s his.' },
    variants: { yes: 'The recruited Variants patrol the seams between the worlds. They still argue about which of them is the real one. All of them are right.', no: 'The Convergence went quiet without its armies. A ceasefire table still stands in the quiet seam. Somebody finally signed it.' },
    wren: { yes: 'Wren kept the promise too: SAVE 00 finished loading, and the arcade in it is open every evening. The high score table still says CLT, then WRN, ten points apart.', no: 'Wren unloaded slowly, as she said she would — but the Zero Point remembered her. On the Landing there is a bench with two names carved into it.' },
    rifts: { yes: 'All six worlds that fell were caught in time. Not one of them remembers falling.', no: 'Not every rift was closed in time. The worlds that fell further came back changed — but they came back.' },
  },
  epilogue11: {
    raise: 'Above all of it, the Limit still measures — upward. Every power can go one level higher than it could yesterday. Every day.',
    shatter: 'Above all of it, there is no ceiling. Nobody decides where anybody stops. It is windy, and everyone takes turns holding up the sky.',
  },
  last: {
    restore: [['wren', 'Everything as it was. Except you. You\'re different now.'], ['colton', 'Better or worse?'], ['wren', 'Remembered.']],
    recreate: [['isaiah', 'So we live on a page now.'], ['colton', 'We always did. Now we know who\'s holding the pen.']],
    together: [['wren', 'Player one. Player two. And — everyone else.'], ['colton', 'Press continue?'], ['wren', 'Always.']],
  },
  endingTitle: { restore: 'ENDING — RESTORE: Everything As It Was', recreate: 'ENDING — RECREATE: A Blank Page', together: 'ENDING — TOGETHER: Everyone Came' },
  credits: [
    'THE BATTLES: MULTIVERSAL COLLAPSE',
    'An unofficial, non-canon fan game',
    'Based on The Battles Cinematic Universe by Benton Studios',
    'This alternate continuity does not change any official Benton Studios story',
    'Story, worlds, music and code — original for this game',
    'The Zero Point · the Collapse · Wren · the Limit · and every new world — original creations',
    'Fluffy — never forgotten',
    'Thank you for playing',
  ],
  postCamp: [
    ['game', 'Later. The Zero Point is still — and white, all the way down.'],
    ['game', 'Somebody lit a fire on the Landing.'],
  ],
  // free roam at the camp on the Landing
  wrenCamp: {
    restore: [['wren', 'It\'s whole now. Quiet. You can hear every world if you sit still long enough.'], ['wren', 'The rifts still open if you need a fight — something always climbs out. Old habits.']],
    recreate: [['wren', 'Everything\'s new, so everything\'s a little bit unfinished. I love it.'], ['wren', 'There\'s a save under the Landing. The first one. Go and look.']],
    together: [['wren', 'Everyone keeps dropping by. The King brought sand. The Queen brought a mushroom. Gavin brought a box. It was empty.'], ['wren', 'Sit for a bit. We\'ve got time now.']],
    none: [['wren', 'The fire\'s still going. Sit for a bit.']],
  },
  firstSaveTip: 'Something is saved on a ledge below the Landing. The light at the edge takes you back up.',
};
