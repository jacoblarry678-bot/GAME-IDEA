/**
 * Chapter 4 — "Forgotten Friends". Original dialogue for this non-canon
 * continuity. Everyone met in the Forgotten Dimension is a version of
 * themselves from a timeline that was deleted in this alternate story; nothing
 * here retells or changes the films.
 */
export const SPEAKERS4 = {
  spencer: { name: 'Spencer', color: '#5affe0' },
  paisley: { name: 'Paisley', color: '#ff9ae8' },
  boadie: { name: 'Boadie', color: '#8affb0' },
  jluws: { name: 'Jluws', color: '#9ab4ff' },
  chaos: { name: 'Chaos', color: '#ff7a8a' },
  king: { name: 'The Storm Sand King', color: '#ffc860' },
  kingQ: { name: '???', color: '#ffc860' },
  unknown: { name: 'PLAYER_UNKNOWN', color: '#e8e8f0' },
};

export const BARKS4 = {
  isaiah: {
    render: ['Shoot the outline — it fills in!', 'Energy makes it real. Hit it!'],
    sandfall: ['Get under cover — NOW!', 'Shelter or ward, Colton, pick one!'],
  },
};

/** Abandoned memories: replayed from the screens in the Forgotten Dimension. */
export const FD_MEMORIES = [
  {
    id: 'shop', title: 'MEMORY_01 — Opening Day',
    lines: [
      ['game', 'Memory replay. Source timeline: deleted.'],
      ['colton', 'That\'s Bryar. Behind a counter. With actual customers.'],
      ['isaiah', 'In this one his workshop opened on Main Street. There\'s a sign on the wall — PAID IN FULL.'],
      ['colton', 'Okay. Now I know it\'s a different universe.'],
    ],
  },
  {
    id: 'party', title: 'MEMORY_02 — The Party',
    lines: [
      ['game', 'Memory replay. Source timeline: deleted.'],
      ['isaiah', 'A party. That\'s us. And that\'s Spencer. And Boadie.'],
      ['colton', 'I don\'t remember this.'],
      ['isaiah', 'Neither do I. But we look like we\'ve known each other for years.'],
    ],
  },
  {
    id: 'training', title: 'MEMORY_03 — Practice',
    lines: [
      ['game', 'Memory replay. Source timeline: deleted.'],
      ['colton', 'Paisley, Spencer, Boadie. Sparring.'],
      ['isaiah', 'Boadie blocks everything. Paisley is never where she looks like she is. Spencer is cheating with a drone.'],
      ['colton', 'They were a team. Somewhere, they were a whole team.'],
    ],
  },
  {
    id: 'deletion', title: 'MEMORY_04 — The Day It Stopped',
    lines: [
      ['game', 'Memory replay. Source timeline: deleted. Final recorded second.'],
      ['isaiah', 'Everyone just… stops.'],
      ['colton', 'That white line isn\'t breaking anything. It\'s un-writing it.'],
      ['isaiah', 'Who does that to a whole world?'],
    ],
  },
  {
    id: 'faceless', title: 'MEMORY_05 — PLAYER_UNKNOWN',
    lines: [
      ['game', 'Memory replay. Source: unknown. Author: PLAYER_UNKNOWN.'],
      ['colton', 'Who is that?'],
      ['isaiah', 'It\'s not in the memory. It\'s watching the memory.'],
      ['game', 'Error. This file should not exist.'],
    ],
  },
];

export const LINES4 = {
  // the opening depends on what happened to the corrupted fragment in Chapter 3
  openKeep: [
    ['game', 'Chapter four loaded. Missing files: 2,114.'],
    ['isaiah', 'You haven\'t slept.'],
    ['colton', 'The fragment hums when it\'s quiet. Tonight it started humming names.'],
    ['isaiah', 'Names?'],
    ['colton', 'Spencer. Paisley. Boadie. I don\'t know why I know them.'],
  ],
  openGive: [
    ['game', 'Chapter four loaded. Missing files: 2,114.'],
    ['bryarRadio', 'The fragment I locked up started talking at three in the morning. Names. Three of them, over and over.'],
    ['colton', 'Spencer. Paisley. Boadie.'],
    ['bryarRadio', '…How did you know that?'],
    ['colton', 'I don\'t. That\'s what scares me.'],
  ],
  openRest: [
    ['isaiah', 'Colton. The intersection. Something just… loaded.'],
    ['game', 'Draft gate detected. Destination: the Forgotten Dimension. Status: unfinished.'],
    ['bryarRadio', 'I\'m reading a world in there that was never finished. Or was finished, then deleted. Be careful — things in there might only half exist.'],
  ],
  gateTip: 'Go to the draft gate at the west intersection and press G to step through.',
  arrive: [
    ['game', 'Warning: this reality is incomplete. Some objects have not been rendered.'],
    ['isaiah', 'Everything\'s grey. And the bridge is just… lines.'],
    ['colton', 'A wireframe. Like someone drew it and never finished.'],
    ['bryarRadio', 'Your energy\'s the most "real" thing in there. Try hitting the outline with a blast.'],
  ],
  renderTip: 'Shoot the wireframe bridge with an energy blast (E) to render it. Rendered objects fade back after a while.',
  rendered: [
    ['isaiah', 'It filled in! It\'s solid!'],
    ['colton', 'Not for long, by the look of it. Move.'],
  ],
  nulls: [
    ['game', 'Unrendered entities detected. Designation: Null.'],
    ['isaiah', 'My fist went straight through that one!'],
    ['colton', 'Same trick — energy first. Make them real, then hit them.'],
  ],
  cage: [
    ['spencer', 'Hey! Hey! Over here! Inside the — yeah, the glitchy box. Hi.'],
    ['colton', 'Spencer?'],
    ['spencer', 'You know me? Nobody knows me. My whole timeline got deleted and I got saved into this. A corrupted save file. Very cosy.'],
    ['spencer', 'There are three save nodes around the district. Render them and the file reloads properly. Then I\'m out.'],
  ],
  nodeTip: 'Render the three save nodes in the Draft District to restore Spencer\'s save.',
  node: ['Save node restored', 'Save node restored — one more', 'All three save nodes restored'],
  spencerFree: [
    ['spencer', 'Loading… loading… and I\'m out! Everything works. Mostly. My left hand is a bit low-poly.'],
    ['spencer', 'My drone came through too. Anything gets rough, give me a shout and it\'s yours for ten seconds.'],
    ['game', 'Friend assist unlocked: Spencer — Gadget Drone. Press 1 (or X / pad View) to call.'],
    ['spencer', 'There\'s a camp west of here. Everyone who gets deleted ends up there eventually. Paisley\'s in the archive past the bridge — she\'s… a lot of her at the moment.'],
  ],
  paisleyIntro: [
    ['paisley', 'Took you long enough.'],
    ['paisley', 'Took you long enough.'],
    ['isaiah', 'Four of her. Four Paisleys.'],
    ['paisley', 'Three copies and me. The archive keeps making backups of anything it\'s scared of losing. Only one of us is real. Pick right.'],
  ],
  paisleyTip: 'Only one Paisley is real. Read the names over their heads, then talk to (G) or shoot the real one.',
  mirageWrong: [
    ['spencer', 'Copies always get a number or a "_copy" on the end. Trust me, I\'m a save file.'],
  ],
  paisleyFound: [
    ['paisley', 'There I am. Thank you. It\'s very hard to think when three of you are thinking it.'],
    ['paisley', 'I can still make copies, by the way. Mine are better. They don\'t argue.'],
    ['game', 'Friend assist unlocked: Paisley — Mirage. Press 2 to call.'],
    ['paisley', 'Camp\'s south over the next gap. Jluws and Chaos built it. Don\'t touch their names.'],
  ],
  camp: [
    ['chaos', 'Visitors. Real ones. Jluws, look, they cast shadows.'],
    ['jluws', 'I see them. Hi. Sit, if you want. Nobody stays long, but you\'re allowed.'],
    ['colton', 'How long have you been here?'],
    ['jluws', 'Since our names started getting erased. We scratch them back in every morning. Look.'],
    ['chaos', 'Something out there keeps deleting. We think it starts in the desert.'],
    ['jluws', 'The Storm Sand King rules the Deleted Desert. Every world that gets erased ends up as sand, and the sand belongs to him.'],
    ['chaos', 'Your friend Boadie went to stop him on his own. Built a ward right on the border. It won\'t hold forever.'],
  ],
  campTip: 'Cross into the Deleted Desert and find Boadie.',
  boadie: [
    ['boadie', 'Good. Backup. Stand inside the ward line and keep them off it.'],
    ['boadie', 'Sand Soldiers burrow. Watch the ground — when it bulges, something\'s coming up.'],
  ],
  boadieTip: 'Defend Boadie\'s ward: keep the Sand Soldiers away from it.',
  boadieDone: [
    ['boadie', 'That\'s the last wave. Thanks. I\'ve been holding that line for… I don\'t know how long. There\'s no time in here.'],
    ['boadie', 'If you get in trouble, I\'ll drop a ward on you. Nothing gets through it. Not even his sandfall.'],
    ['game', 'Friend assist unlocked: Boadie — Ward. Press 3 to call.'],
    ['kingQ', 'Three little files. Saved. Restored. How… sentimental.'],
  ],
  wardFail: [
    ['boadie', 'Ward\'s down! Again — I\'ll rebuild it, cover me!'],
  ],
  toKing: [
    ['game', 'Warning: storm front approaching from the Deleted Desert.'],
    ['isaiah', 'He\'s at the centre. That big hourglass.'],
  ],
  toKingTip: 'Face the Storm Sand King in the centre of the Deleted Desert.',
  kingIntro: [
    ['king', 'Do you know what sand is, little hero? Everything that used to be something.'],
    ['king', 'Every deleted world crumbles, and it all drifts here, to me. I am king of what is left.'],
    ['colton', 'Those are people\'s worlds.'],
    ['king', 'Were. And your friends were sand, until you started gluing them back together.'],
    ['king', 'Kneel to the storm.'],
  ],
  kingPhase2: [
    ['king', 'You fight well on solid ground. Let us see how you fight blind.'],
    ['game', 'Sandstorm detected. Visibility: low. Find the eye of the storm.'],
    ['boadie', 'Stay in the clear patch! The storm itself will grind you down!'],
  ],
  kingPhase3: [
    ['king', 'ENOUGH. Then let the hourglass turn.'],
    ['game', 'Warning: SANDFALL imminent. Seek shelter.'],
    ['spencer', 'Those canopies around the arena are drafts — render one and get under it!'],
    ['boadie', 'Or call me. My ward holds against anything.'],
  ],
  sandfallTip: 'SANDFALL — get under a rendered shelter or inside Boadie\'s Ward before the hourglass empties!',
  kingDefeat: [
    ['king', 'No… the sand is… settling…'],
    ['king', 'I only kept what everyone else threw away. Somebody had to.'],
    ['isaiah', 'He\'s not fading. He\'s just… tired.'],
    ['king', 'The one who deletes the worlds. I have heard it walking in the storm. It does not have a face.'],
    ['colton', 'PLAYER_UNKNOWN.'],
    ['king', 'Decide, then, little hero. Do you want my storm on your side — or under a lid forever?'],
  ],
  allyAfter: [
    ['king', 'An alliance. How strange. Nobody has ever wanted the sand before.'],
    ['king', 'Call, and my storm will answer. Once in a while.'],
    ['game', 'Friend assist unlocked: The Storm Sand King — Sandstorm. Press 4 to call.'],
    ['chaos', 'Did… did you just make friends with the desert?'],
  ],
  sealAfter: [
    ['king', 'A lid, then. Sensible. Perhaps the only sensible thing anyone has done in here.'],
    ['spencer', 'Sealing complete. And the leftover energy is… very spendable. I\'ve wired it into your friends\' gear.'],
    ['game', 'Sand King sealed. +200 Glitch Shards. Workshop upgrade unlocked: Friendship Weave (faster friend assists).'],
  ],
  ending: [
    ['jluws', 'Our names held this morning. First time in a long time. Nobody had to scratch them back in.'],
    ['paisley', 'We\'re still deleted, you know. Just… less alone about it.'],
    ['spencer', 'If PLAYER_UNKNOWN is out there, it\'s going to notice what you did here.'],
    ['boadie', 'Then let it. We\'ve got a team again.'],
    ['colton', 'Somewhere, we were a whole team. Maybe we can be one here, too.'],
    ['game', 'Chapter four complete.'],
  ],
};
