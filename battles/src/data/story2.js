/**
 * Chapter 2 — "Return to Battle City". Original dialogue for this non-canon
 * continuity: the alternate-timeline Echoes and Darth Raylee are versions of
 * characters from another timeline, and nothing here retells or changes the
 * events of the films.
 */
export const SPEAKERS2 = {
  bryar: { name: 'Bryar', color: '#7affd6' },
  raylee: { name: 'Darth Raylee', color: '#f4e4a8' },
  rayleeQ: { name: '???', color: '#f4e4a8' },
  zander: { name: 'Echo Zander', color: '#ff8a5a' },
  gabe: { name: 'Echo Gabe', color: '#6affa8' },
  mason: { name: 'Echo Mason', color: '#ffc84a' },
};

export const BARKS2 = {
  colton: {
    barrier: ['I see you — covering!', 'Get off him!', 'Isaiah, duck!'],
    downed: ['Ugh — I\'m down! Hold them off!', 'Give me a sec…'],
    revive: ['Okay. I\'m good. I\'m good.', 'Back up. Let\'s go.'],
    switchIn: ['My turn.', 'Tag me in.'],
  },
  isaiah: {
    switchIn: ['I got this.', 'Stand back. Watch this.'],
  },
  bryar: {
    buy: ['Bolted on. Don\'t lick it.', 'There. Now you\'re slightly less fragile.', 'Installed. Warranty void the second you punch something.', 'Done. If it sparks, that\'s a feature.'],
    broke: ['You\'re short on shards. I don\'t do loans. Or feelings.', 'Not enough shards. Go break more Echoes.'],
    hello: ['Back again? Shards first, compliments later.', 'Workshop\'s open. Touch nothing.'],
  },
  raylee: {
    rise: ['Again.', 'Light or dark — pick one and hit me with it.', 'You fight like you\'ve never lost anything.'],
  },
};

export const LINES2 = {
  open: [
    ['game', 'Chapter two loaded. Timeline stability: forty-one percent.'],
    ['colton', 'Forty-one? It was way higher than that when we left.'],
    ['isaiah', 'People came back. The lights are on. I really thought we fixed it.'],
    ['game', 'Echo signatures detected. Alternate versions of known individuals are present in this world.'],
    ['colton', 'Alternate versions… of who?'],
    ['isaiah', 'That sounded like Zander. That did not look like Zander.'],
    ['isaiah', 'Hey. Let me take point this time. You\'ve been carrying the whole multiverse.'],
  ],
  switchTip: 'Press C to switch between Colton and Isaiah. The other hero keeps fighting on AI.',
  isaiahKit: 'Isaiah: E Energy Volley · F Barrier Dome (blocks projectiles) · Q wide guard · T Overcharge · R Bastion Nova.',
  switched: [['isaiah', 'Okay. My turn.']],
  streetClear: [
    ['colton', 'Those weren\'t glitchlings. They were wearing our neighbours\' jackets.'],
    ['isaiah', 'Shades. Copies of copies. Something is pulling whole people through now.'],
    ['game', 'Large Echo signature at the construction site.'],
  ],
  zanderIntro: [
    ['zander', 'THIS city again? In my timeline I tore it down myself.'],
    ['isaiah', 'Zander, it\'s us! Colton and Isaiah!'],
    ['zander', 'Never heard of you. Hold still.'],
  ],
  zanderDown: [
    ['zander', 'Strong… for a timeline… that lost…'],
    ['colton', 'He\'s just — fading. Like a save file being deleted.'],
    ['game', 'Echo destabilised. Underground structure detected beneath the construction site. Freight elevator: active.'],
    ['isaiah', 'There\'s a basement under a construction site? Who builds a basement first?'],
  ],
  bryarMeet: [
    ['bryar', 'Don\'t touch anything. Especially that. And that. And — you\'re touching it.'],
    ['colton', 'Bryar? You\'ve been down here this whole time?'],
    ['bryar', 'Somebody had to build the stuff that keeps you two alive. You\'re welcome, retroactively.'],
    ['bryar', 'Those Echoes leave Glitch Shards when they break. Bring me shards and I bolt upgrades onto you. Here\'s a starter pile.'],
    ['isaiah', 'So this is a shop. Do we owe you money?'],
    ['bryar', 'No money. Shards only. I\'m a scientist, not a villain.'],
    ['bryar', 'My Zero Point scanner can find the next fragment, but the breakers tripped. Three switches. Flip them. I\'d do it myself but I\'m busy being brilliant.'],
  ],
  workshopTip: 'Bryar\'s workbench (G) sells upgrades for Glitch Shards. Shards drop from enemies and Echoes — there is nothing to buy with money.',
  switchLeak: ['bryar', 'Power surge — something\'s leaking in through the conduits. Handle it!'],
  scanner: [
    ['game', 'Zero Point resonance located. Signal source: Battle City Tower, rooftop.'],
    ['bryar', 'Second fragment. On top of the tallest building in the city. Of course it is.'],
    ['game', 'Additional Echo signatures: two. One moving fast. One not moving at all.'],
    ['isaiah', 'Fast one first?'],
    ['bryar', 'The fast one will find you. They always do. Go.'],
  ],
  gabeIntro: [
    ['gabe', 'Too slow! In my timeline, I won every race. Every fight. Every everything.'],
    ['colton', 'Gabe?! Since when do you move like that?'],
    ['gabe', 'Since my world ran out of people who could keep up.'],
  ],
  gabeDown: [
    ['gabe', 'Not… fast enough… to outrun this…'],
    ['isaiah', 'Every one of them is saying the same thing. Their worlds are gone.'],
    ['colton', 'The tower. Let\'s finish this before another one shows up.'],
  ],
  climbTip: 'The fragment is on the roof of Battle City Tower. Colton\'s portals (hold F, aim high) and Blink get you up there — switch to him if you\'re playing as Isaiah.',
  fragment: [
    ['game', 'Zero Point fragment recovered. Resonance with host: critical.'],
    ['colton', 'It\'s… splitting me. Like my power\'s being taken apart and put back together tighter.'],
    ['game', 'New form available: Atomic Zero.'],
    ['isaiah', 'Colton. Your hair is glowing a colour I don\'t have a name for.'],
    ['game', 'Warning. Echo signature: Raylee. Alignment: split.'],
    ['isaiah', 'Raylee? Our Raylee?'],
    ['colton', 'No. Not ours.'],
  ],
  atomicTip: 'Atomic Zero: hold T (from Base Form with a full charge, or from Maximum Power). It drains energy fast — running dry causes a meltdown.',
  masonIntro: [
    ['mason', 'Nobody gets into the park. She said so.'],
    ['isaiah', 'Mason, move. We don\'t want to hurt you.'],
    ['mason', 'In my world, nobody ever could.'],
  ],
  masonDown: [
    ['mason', 'Guard… broken… for the first time…'],
    ['colton', 'She. He said "she". Come on.'],
  ],
  rayleeIntro: [
    ['raylee', 'You\'re the ones who stopped Ezra. He said you\'d come.'],
    ['colton', 'Ezra\'s gone. Whatever he promised you —'],
    ['raylee', 'He promised me nothing. In my world, the light and the dark tore me in half. The fragments can stitch me back together.'],
    ['isaiah', 'By tearing our world apart.'],
    ['raylee', 'Your world is already coming apart. I\'m just first in line.'],
  ],
  phase2: [
    ['raylee', 'You like the light? Then find it.'],
    ['game', 'Light Beacons detected. Ignite all three to break the shroud.'],
  ],
  beaconsLit: ['isaiah', 'That\'s all three — she\'s exposed!'],
  phase3: [
    ['raylee', 'Fine. Both halves, then. Let\'s see which one you can survive.'],
    ['colton', 'Isaiah — watch her stance. Light, use energy. Dark, get in close.'],
  ],
  defeat: [
    ['raylee', '…Finish it. Take what\'s left of me. Either way it stops hurting.'],
    ['isaiah', 'Colton. We don\'t have to do this the way she thinks.'],
    ['game', 'Decision required. The fragment can seal her split — or absorb her dark half into its host.'],
  ],
  restore: [
    ['colton', 'Hold still. This might sting. It definitely stung me.'],
    ['raylee', 'It\'s… quiet. Both halves. Quiet.'],
    ['raylee', 'I don\'t owe you anything. But I won\'t forget this.'],
    ['isaiah', 'Go home, Raylee. Whatever home is now.'],
  ],
  absorb: [
    ['colton', 'Give it to me. All of it.'],
    ['raylee', 'You don\'t know what you\'re carrying… you will.'],
    ['isaiah', 'Colton? Your eyes just — never mind. You\'re fine. You\'re fine, right?'],
    ['colton', 'I\'ve never felt stronger.'],
  ],
  outro: [
    ['bryar', 'Scanner\'s screaming. Every timeline we\'ve touched is cracking at the edges.'],
    ['game', 'Timeline stability: thirty-three percent. Corrupted host signatures detected.'],
    ['isaiah', 'Corrupted host? Which host?'],
    ['colton', '…Let\'s find out tomorrow.'],
  ],
  complete: 'Chapter two complete.',
};
