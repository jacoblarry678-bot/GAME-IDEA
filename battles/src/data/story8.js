/**
 * Chapter 8 — "The Gaming Afterlife". Original dialogue for this non-canon
 * continuity. Colton finds fragments of memories someone erased; the one who
 * erased them is an alternate Colton who climbed every Omnipotent God Level.
 * The friend in the memories has no face and no name on purpose: who they are
 * is not revealed here. Nothing here retells or changes the films.
 */
export const SPEAKERS8 = {
  altcolton: { name: 'Omnipotent Colton', color: '#f4f8ff' },
  memcolton: { name: 'Colton (memory)', color: '#8fd0ff' },
  memfriend: { name: '???', color: '#c8ccd8' },
};

export const BARKS8 = {
  altcolton: {
    taunt: ['I remember this fight. You lose it.', 'Every level costs something.', 'Stop. You\'ll only remember more.'],
    hurt: ['That one I didn\'t see coming.', 'Good. Again.'],
  },
  isaiah: {
    tri: ['Go for the triangles!', 'His crown — break it!'],
    mortal: ['He\'s open — hit him!'],
  },
};

export const LINES8 = {
  // Battle City; whether Gavin is there depends on how Chapter 7 ended
  openGavin: [
    ['game', 'Battle City. A week after the soundstage.'],
    ['colton', 'Isaiah. The night after the garden. What did we do?'],
    ['isaiah', 'Sat by the fire. You told the arcade story. Twice.'],
    ['colton', 'I don\'t know an arcade story.'],
    ['gavin', 'You told it with HAND GESTURES. There was a high score. It was very emotional.'],
  ],
  openAlone: [
    ['game', 'Battle City. A week after the soundstage.'],
    ['colton', 'Isaiah. The night after the garden. What did we do?'],
    ['isaiah', 'Sat by the fire. You told the arcade story. Twice.'],
    ['colton', 'I don\'t know an arcade story.'],
    ['isaiah', '…You told it with hand gestures, Colton.'],
  ],
  openRest: [
    ['game', 'Signal detected: THE GAMING AFTERLIFE. Memory index: CORRUPTED. Owner: COLTON.'],
    ['isaiah', 'The triangle on the construction site roof. It\'s been humming all week.'],
    ['colton', 'And now there\'s a door on the west road. A triangle one.'],
    ['isaiah', 'Something took a piece of you. We go and get it back.'],
  ],
  gateTip: 'The triangle gate is on the far west road, beside the construction site. Walk up to it and press G.',
  arrive: [
    ['game', 'THE GAMING AFTERLIFE. Where games go when nobody plays them any more.'],
    ['isaiah', 'Floating platforms. Over… nothing. Great.'],
    ['colton', 'I\'ve been here before.'],
    ['isaiah', 'When?'],
    ['colton', 'I don\'t know. That\'s the part that scares me.'],
    ['game', 'Three memory fragments detected: the Hall of Saves, the Continue Screen, the Lost Level. Status: erased.'],
  ],
  bridgeTip: 'Walk north to THE MENU. To the west is the PHASE BRIDGE: its blue and pink tiles swap every four seconds (they flicker first) — jump from tile to tile of the colour that is solid. Fall and you respawn on the last solid platform you stood on.',
  hub: [
    ['game', 'MAIN MENU. Select a memory.'],
    ['isaiah', 'West, east, or up. Pick one.'],
  ],
  hubTip: 'The three memory fragments are in the Hall of Saves (west, over the Phase Bridge), on the Continue Screen (east) and on the Lost Level (north, up the floating steps). Any order.',
  ambush: [['isaiah', 'Company — and they look like save files.']],
  wispTip: 'PIXEL WISPS blink out of existence every few seconds and cannot be hit while they are gone. Wait for them to flicker back, then hit them — energy blasts reach them in the air.',
  guardians: [['isaiah', 'It\'s guarded. Clear them out first.']],
  memTip: 'Clear the area, then walk into the memory fragment to pick it up.',
  // the memory replays (the first three are the story's)
  mem: [
    [
      ['game', 'SAVE 01 — The Arcade.'],
      ['memcolton', 'One more round. I\'m SO close.'],
      ['memfriend', 'You said that four rounds ago.'],
      ['memcolton', 'High score\'s mine. Watch.'],
      ['memfriend', 'If you get it, I\'ll put your name up there. Next to mine. Forever.'],
      ['game', 'High score table, row two: [ERASED].'],
      ['colton', 'I knew them. I KNEW them. I can\'t see the face.'],
      ['isaiah', 'Maybe it comes back with the others.'],
    ],
    [
      ['game', 'CONTINUE? — The Promise.'],
      ['memfriend', 'If one of us ever gets lost — like, really lost —'],
      ['memcolton', 'The other one comes and finds them. Obviously.'],
      ['memfriend', 'Promise?'],
      ['memcolton', 'Promise.'],
      ['colton', 'I made a promise to somebody. And I forgot who.'],
      ['isaiah', 'Then it still counts. You just don\'t know who you owe yet.'],
    ],
    [
      ['game', 'LEVEL ?? — The Last Day.'],
      ['memfriend', 'Colton? Colton, it\'s breaking up — I can\'t —'],
      ['memcolton', 'I\'ve got you. Hold on. HOLD ON —'],
      ['altcolton', 'Let go. You won\'t remember this. It\'s kinder.'],
      ['game', 'Memory removed by: OMNIPOTENT_COLTON.'],
      ['colton', 'That was me. That was ME, taking it.'],
      ['isaiah', 'That wasn\'t you. He was white all over. Twelve triangles around his head.'],
      ['colton', 'Then who is he?'],
    ],
    [
      ['game', 'GAME OVER — The Rain.'],
      ['memcolton', 'We lost. We actually lost.'],
      ['memfriend', 'So? Press continue. We ALWAYS press continue.'],
    ],
    [
      ['game', 'NEW GAME — The First Time.'],
      ['memfriend', 'Player two? You can be player two.'],
      ['memcolton', 'I want to be player one.'],
      ['memfriend', 'Fine. I\'ll be the one nobody remembers. See if I care.'],
    ],
  ],
  // free roam: a memory picked up again plays its first and most important lines
  memShort: [
    [['memfriend', 'If you get it, I\'ll put your name up there. Next to mine.']],
    [['memcolton', 'The other one comes and finds them. Promise.']],
    [['altcolton', 'Let go. You won\'t remember this. It\'s kinder.']],
    [['memfriend', 'Press continue. We ALWAYS press continue.']],
    [['memfriend', 'I\'ll be the one nobody remembers.']],
  ],
  allThree: [['colton', 'That\'s all three. The Core is north — past the Lost Level.']],
  coreTip: 'The MEMORY CORE is north of the Lost Level. Walk up to it and press G to place the fragments.',
  core: [
    ['game', 'MEMORY CORE. Fragments: 3 of 3. Owner verified.'],
    ['game', 'Restoring… FAILED. Partial restore: TRANSFORMATION DATA.'],
    ['colton', 'It\'s giving me something back. Not the memories — something else.'],
    ['isaiah', 'Power. Of course it\'s power.'],
    ['game', 'Transformation unlocked: GAMING AFTERLIFE.'],
    ['game', 'Door to THE THRONE OF TRIANGLES: open.'],
  ],
  formTip: 'GAMING AFTERLIFE: keep holding T past Atomic Zero (about a second) from Base Form or Maximum Power. Once per transformation, a hit that would knock you out spends an EXTRA LIFE instead. Triangle Blasts (E) mark enemies for extra damage, and Respawners you beat in this form stay down. It drains energy fast.',
  trial: [['isaiah', 'Company. Try it out on them.']],
  trialTip: 'Try the Gaming Afterlife form on them (hold T for about a second).',
  toThrone: [['game', 'THE THRONE OF TRIANGLES. Occupied.']],
  throneTip: 'The Throne of Triangles is south, through the open door behind the Core.',
  throne: [
    ['altcolton', 'You opened the Core. I hoped you wouldn\'t.'],
    ['colton', 'You took my memories.'],
    ['altcolton', 'I took them so you would keep going. In my timeline I kept everything. The day the world went white. Who I couldn\'t hold on to.'],
    ['altcolton', 'I climbed every level. One through twelve. Do you know what is at the top? Nothing you can bring back.'],
    ['isaiah', 'So you decided for him.'],
    ['altcolton', 'I decided for both of us. I AM him. The version who learned.'],
    ['colton', 'Then you know I\'m not leaving without them.'],
    ['altcolton', 'I know. Level three, then. Gently.'],
  ],
  bossTip: 'His LEVEL is the crown of white triangles circling him — each one cuts the damage he takes. Break them (anything that reaches them; energy blasts, parries and staggers work best). At LEVEL 0 he is MORTAL: staggered and +50% damage. He grows them back.',
  phase2: [
    ['altcolton', 'Level six. Everything here respawns. Let me show you.'],
    ['game', 'Respawners inbound.'],
  ],
  phase2Tip: 'Level six: a line beam, and he calls Respawners and Pixel Wisps. Keep breaking the crown.',
  phase3: [
    ['altcolton', 'You want to see the top? Fine.'],
    ['altcolton', 'LEVEL. TWELVE.'],
    ['game', 'Dimensional distortion detected. Reality manipulation: ACTIVE.'],
  ],
  phase3Tip: 'LEVEL TWELVE: he will channel a REALITY REWRITE. Break four of his triangles while he channels to interrupt it — or stand on one of the three blue triangles on the floor when it lands.',
  defeat: [
    ['altcolton', 'You hit like someone who still has something to lose.'],
    ['colton', 'I do. Give them back.'],
    ['game', 'Memory index: UNLOCKED. Owner decision required.'],
    ['altcolton', 'They\'re yours. But think first. Some of what is in there hurts. I took it so you wouldn\'t have to carry it.'],
  ],
  rememberAfter: [
    ['game', 'Restoring memory index…'],
    ['colton', 'The arcade. The promise. The last day. All of it.'],
    ['colton', 'I still can\'t see the face.'],
    ['altcolton', 'Nobody can. Someone made sure of that, long before I got here. Not me.'],
    ['isaiah', 'PLAYER_UNKNOWN.'],
    ['altcolton', 'Ask it what it took from you first. Keep your promise, Colton. I couldn\'t keep mine.'],
    ['game', 'Gaming Afterlife: EXTRA LIFE ×2.'],
  ],
  releaseAfter: [
    ['colton', 'Keep them. Here, where they\'re safe.'],
    ['altcolton', 'You\'d leave them behind?'],
    ['colton', 'I know there was a promise. That\'s enough to keep it.'],
    ['altcolton', 'Then you\'re stronger than I was.'],
    ['game', 'Memories archived. Gaming Afterlife: energy drain −25%.'],
  ],
  ending: [
    ['isaiah', 'Two of you. One climbed all the way to the top and came back with nothing.'],
    ['colton', 'I\'m not climbing for the top. I\'m climbing for whoever I promised.'],
    ['isaiah', 'And the friend with no face?'],
    ['colton', 'Somebody erased them harder than anyone erased me.'],
    ['game', 'Chapter eight complete.'],
  ],
};
