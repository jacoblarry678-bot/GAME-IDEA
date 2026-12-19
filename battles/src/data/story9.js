/**
 * Chapter 9 — "War of Realities". Original dialogue for this non-canon
 * continuity. The worlds Colton has visited are dragged into one place and go
 * to war; an army of alternate Coltons fights for control of the result.
 * Who PLAYER_UNKNOWN is stays unrevealed here. Nothing here retells or
 * changes the films.
 */
export const SPEAKERS9 = {
  prime: { name: 'Variant Prime', color: '#ffd98a' },
  variant: { name: 'War Variant', color: '#ff9a6a' },
};

export const BARKS9 = {
  prime: {
    taunt: ['I won every war I fought. This is just another one.', 'You were never the original. Nobody is.', 'Six worlds. One winner.'],
    hurt: ['Hm. Good hit.', 'You fight like you have something to lose.'],
  },
  isaiah: {
    banner: ['Banners first — he\'s hiding behind them!', 'Knock those flags down!'],
    engine: ['His back! The engine\'s overheating!', 'Get behind him — hit the engine!'],
    node: ['The nodes — break the nodes!'],
  },
};

export const LINES9 = {
  open: [
    ['game', 'Battle City. Three nights after the Gaming Afterlife.'],
    ['isaiah', 'Colton. Look at the sky.'],
    ['colton', 'That\'s… six skies.'],
    ['bryarRadio', 'Every gauge in the workshop just pinned to the right. Every reading says the same thing: all of them, at once.'],
    ['colton', 'All of what?'],
    ['bryarRadio', 'Every world you\'ve been to. Something pulled them together, south-east of here. They\'re touching.'],
  ],
  openRest: [
    ['game', 'A gate opens on the east road. Through it: noise. A lot of noise.'],
    ['isaiah', 'That sounds like a war.'],
    ['colton', 'Then let\'s go stop one.'],
  ],
  gateTip: 'The convergence gate is on the east road, near the signal tower block (south-east). Walk up to it and press G.',
  arrive: [
    ['game', 'THE CONVERGENCE — where the worlds collided.'],
    ['isaiah', 'That\'s the desert. Next to the temple. Next to… the mushrooms. Next to the cartoon set.'],
    ['colton', 'And everyone in every one of them is fighting everyone else.'],
    ['variant', 'Sector clear! Push to the next anchor — for Prime!'],
    ['isaiah', 'Colton. That soldier has your face.'],
    ['colton', 'They all do.'],
  ],
  arriveRest: [
    ['bryarRadio', 'Each slice has a pylon. Reality anchors — that\'s what\'s holding the pieces in place. Whoever holds the anchors holds the ground.'],
    ['bryarRadio', 'And there\'s a wall of light around the middle. You won\'t get through it until enough anchors are yours.'],
    ['colton', 'Three, then. Let\'s take three.'],
  ],
  frontsTip: 'CAPTURE THREE FRONTS. Each wedge of the Convergence is a front with a REALITY ANCHOR. Stand in its ring with nobody hostile inside to capture it. The natives of each world and the War Variants fight each other too — let them, if it helps.',
  frontWar: {
    fractured: [['isaiah', 'Rewind Wraiths against Variants. Nobody here is winning.']],
    forgotten: [['isaiah', 'The Sand King\'s soldiers. They\'re holding the line against the Variants.']],
    temple: [['isaiah', 'Temple guardians. Still guarding, even here.']],
    spored: [['isaiah', 'Spores everywhere. Mind the clouds.']],
    shorts: [['isaiah', 'Wind-up bots. Against an army. Somehow they\'re winning.']],
    afterlife: [['isaiah', 'Respawners. Break the triangles or they keep coming back.']],
  },
  contested: [['isaiah', 'The ring\'s contested — clear it!']],
  counter: [['variant', 'Anchor under attack! Retake it!']],
  captured: [['game', 'The front is yours. Its world stops fighting.']],
  champion: {
    raylee: [['rayleeLight', 'You helped me once. I don\'t forget that. Where do you need me?'], ['colton', 'Next to us. That\'s all.']],
    king: [['king', 'Ha! The little god again. My storm is yours, ally. Point me at your enemy.']],
    brady: [['brady', 'Colton! I had a feeling it was you making all this noise. I\'m in.']],
    queen: [['queen', 'You cured me when you could have burned me. My garden fights with you.']],
    gavin: [['gavin', 'I\'d like to say I was just passing by. I was not. I followed the explosions.'], ['isaiah', 'Welcome back.']],
    omni: [['altcolton', 'You took the memories back. Then you know what I know. I\'ll fight for that.']],
  },
  noChampion: {
    raylee: [['isaiah', 'No sign of Raylee here. Whatever you took from her in the Fracture… she\'s not coming.']],
    king: [['isaiah', 'The Sand King\'s soldiers stand down — but the King stays sealed.']],
    brady: [['isaiah', 'Brady\'s not here. The Hand keeps him close.']],
    queen: [['isaiah', 'The garden\'s just… quiet. No Queen.']],
    gavin: [['isaiah', 'Gavin would have loved this. Shame he went home.']],
    omni: [['isaiah', 'The Afterlife front\'s yours. Nobody from there owes us anything, though.']],
  },
  ascend: [
    ['game', 'The anchor\'s light finds the triangles the Gaming Afterlife left in Colton.'],
    ['colton', 'Isaiah. I can feel… levels. All twelve of them. Stacked.'],
    ['isaiah', 'The Omnipotent Colton had twelve.'],
    ['colton', 'He started at one, too.'],
  ],
  ascendTip: 'OMNIPOTENT GOD unlocked. In the Gaming Afterlife form, hold T to ascend (40 energy). You start at LEVEL 1; landing hits raises your level (up to 12) and your damage — but every level burns energy faster, and heavy hits knock a triangle out of your crown.',
  barrierOpen: [
    ['game', 'Three anchors. The wall of light around the Collision Point flickers — and falls.'],
    ['bryarRadio', 'That\'s it. Whatever is pulling the worlds together is in the middle. Go.'],
  ],
  coreTip: 'The barrier is down. Go to the COLLISION POINT at the centre. (Every front you capture first brings its champion — and makes the final phase easier.)',
  primeIntro: [
    ['prime', 'There he is. The one who kept losing friends and getting them back.'],
    ['colton', 'Who are you?'],
    ['prime', 'You. From the timeline where you won every fight. Every war. Every time.'],
    ['prime', 'I wore out my world. So I built this —'],
    ['game', 'He turns. On his back, a humming frame with six lights: one for each world.'],
    ['prime', '— the Reality Engine. Six worlds in. One reality out. Mine. And everyone in it fights for me.'],
    ['isaiah', 'Not everyone.'],
    ['prime', 'We\'ll see. Banners up!'],
  ],
  bossTip: 'VARIANT PRIME. Phase I — COMMAND: his three WAR BANNERS each cut the damage he takes. Break the banners first (they are tall flags around the arena), then go for him.',
  phase2: [
    ['prime', 'Fine. No more banners. Let\'s use the worlds themselves.'],
    ['game', 'The Reality Engine spins up. The ground starts to change.'],
  ],
  phase2Tip: 'Phase II — SPLICE: every few seconds the engine stitches one world onto the arena (spore clouds, anvils, void tiles, a temple sun beam). Dodge the markers, then hit him FROM BEHIND while the engine overheats: double damage.',
  phase3: [
    ['prime', 'Every Variant. Every timeline. TO ME.'],
    ['game', 'The army pours in from every front.'],
  ],
  phase3Allies: [['colton', 'Then we bring ours.']],
  phase3Alone: [['isaiah', 'It\'s just us, Colton.'], ['colton', 'It\'s always been just us.']],
  phase3Tip: 'Phase III — WAR: his army floods in. When he channels TOTAL CONVERGENCE, break the glowing engine nodes around the arena before it lands. Each champion you brought means one node fewer.',
  defeat: [
    ['prime', 'I… lost.'],
    ['prime', 'I don\'t know how to do this part. I never had to.'],
    ['colton', 'You get up. That\'s the part.'],
    ['game', 'The Reality Engine stutters on his back. Six lights, flickering.'],
    ['isaiah', 'Colton. That engine is the only thing holding the worlds together right now.'],
    ['prime', 'Break it and they snap back where they came from. Messily. Or leave it with me, and I\'ll hold them steady. My Variants will listen to me — and I\'ll listen to you.'],
  ],
  recruitAfter: [
    ['colton', 'Keep it running. Hold them steady. And call off your army.'],
    ['prime', 'Variants! Stand down. We\'re… on his side now.'],
    ['variant', '…Sir?'],
    ['prime', 'You heard me.'],
    ['game', 'Across every front, the soldiers with Colton\'s face lower their fists.'],
  ],
  breakAfter: [
    ['colton', 'No more engines. No more one reality.'],
    ['game', 'Colton\'s fist goes through the frame. Six lights go out, one by one.'],
    ['prime', '…Then I suppose I\'m just a Colton now. Like the rest of you.'],
    ['game', 'The fronts shudder and settle — still touching, but no longer pulled. The Variant army scatters.'],
  ],
  unknown: [
    ['game', 'At the Collision Point, the spire hums. Someone is standing beside it who was not there a moment ago.'],
    ['unknown', 'Good. You did the hard part.'],
    ['isaiah', 'Who —'],
    ['game', 'The spire\'s light — every fused fragment of the Zero Point — lifts out of the crystal and into an open hand.'],
    ['unknown', 'These were never yours. I\'ll be taking them back.'],
    ['colton', 'Wait!'],
    ['game', 'And then there is nobody there.'],
  ],
  ending: [
    ['isaiah', 'PLAYER_UNKNOWN. Again.'],
    ['colton', 'Every time we fix something, they\'re standing right behind it.'],
    ['isaiah', 'Then next time we turn around faster.'],
    ['colton', 'Next time we turn around first.'],
    ['game', 'The worlds stay touching. For now, nobody is fighting over them.'],
  ],
  shardTip: 'REALITY SHARDS: one is hidden on every front (six in all). They are worth Glitch Shards.',
};
