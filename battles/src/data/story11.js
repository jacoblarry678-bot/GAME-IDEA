/**
 * Chapter 11 — "Beyond Omnipotence". Original dialogue for this non-canon
 * continuity. A thirteenth triangle — only an outline — appears over Battle
 * City with the words LEVEL 13 DOES NOT EXIST, and the Limit (an original
 * entity: the rule that every power stops at Twelve) comes down to make sure
 * of it. Colton climbs the Ascent, reaches Twelve, finds the ceiling — and
 * becomes the Forgotten God by letting go of the count altogether.
 * Nothing here retells or changes the films.
 */
export const SPEAKERS11 = {
  limit: { name: 'The Limit', color: '#ffd98a' },
};

export const BARKS11 = {
  limit: {
    taunt: ['Twelve. Always twelve.', 'You are measured.', 'Everything has a top.', 'There is no thirteen.'],
    hurt: ['Within tolerance.', 'Recalculating.'],
    erased: ['What — what is this? What are you?', 'I cannot read you.'],
  },
  isaiah: {
    pylon: ['The pylons! Break them and we can transform again!', 'Gold obelisk — that\'s the cap, hit it!'],
    remeasure: ['It\'s locking onto you — vanish!', 'Colton, that beam — step out of sight!'],
    crown: ['That crown took a level off you — get it back!'],
  },
  wren: {
    fade: ['Erase something and you\'ll remember. Trust me.', 'Don\'t hold on. Just keep moving.'],
  },
};

export const LINES11 = {
  open: [
    ['game', 'Battle City. A week after the Lost Save.'],
    ['game', 'Above the plaza, twelve white triangles hang in the sky — and a thirteenth, only an outline.'],
    ['game', 'LEVEL 13 DOES NOT EXIST.'],
    ['isaiah', 'That\'s new.'],
    ['colton', 'That\'s my crown. Those are my levels. Someone drew them on the sky.'],
  ],
  openWren: {
    promise: [
      ['wren', 'And someone else drew the empty one. Hi.'],
      ['colton', 'Wren! You came through the door.'],
      ['wren', 'You promised to come back for me. Didn\'t say I couldn\'t meet you halfway.'],
    ],
    stop: [
      ['wren', 'And someone else drew the empty one. Hi.'],
      ['colton', 'Wren? I thought the Lost Save was —'],
      ['wren', 'Unloading. Slowly. I\'ve got a while yet. I wanted to spend some of it here.'],
    ],
  },
  openRest: [
    ['wren', 'In SAVE 00 there was a ceiling too. Every game we played stopped at the same level. We thought it was a bug.'],
    ['wren', 'It wasn\'t. There\'s a rule that everything stops at Twelve. And the rule has a body.'],
    ['bryarRadio', 'Colton, there\'s a beam of light standing on the east road. Straight up. It goes past where the sky should be.'],
    ['isaiah', 'A staircase.'],
    ['colton', 'Then we climb it.'],
  ],
  gateTip: 'The BEAM OF LIGHT stands on the east road (right of the plaza). Walk into it and press G.',
  arrive: [
    ['game', 'The Ascent. White-gold steps, floating high above Battle City.'],
    ['isaiah', 'Gates. With numbers on them.'],
    ['wren', 'Three. Six. Nine. Twelve. They read your level. Show them Omnipotent God at that level or higher and they open.'],
    ['colton', 'And if I can\'t hold it that long?'],
    ['wren', 'Up here it\'s easier. The air\'s thinner — it costs less to be big, and you climb faster. And there are wells.'],
    ['limit', 'CLIMB, THEN. EVERY STEP IS MEASURED.'],
  ],
  arriveTip: 'THE ASCENT: climb the tiers and open the LEVEL GATES (III, VI, IX, XII). A gate opens when you stand on its tier as OMNIPOTENT GOD at that level or higher. Up here Omnipotent God drains half as much energy and levels up twice as fast. LEVEL WELLS (G) refill your energy and charge. Trials on each tier give you something to level up on.',
  ogTip: 'To reach Omnipotent God: Base → hold T (Gaming Afterlife) → hold T again (40 energy). Landing hits raises your level.',
  gate: ['The Third Gate opens.', 'The Sixth Gate opens.', 'The Ninth Gate opens.', 'The Twelfth Gate opens.'],
  limiter: [
    ['isaiah', 'Gold rings with eyes. They\'re — measuring us?'],
    ['wren', 'Limiters. Nothing hits them harder than thirty-five. And next to one, you can\'t level up at all.'],
  ],
  limiterTip: 'LIMITERS cap every hit at 35 damage — many quick hits beat them. Inside their gold ring Omnipotent God cannot gain levels (LEVEL LOCKED): fight outside it, or take the Limiter out first.',
  crown: [
    ['colton', 'That one\'s wearing a crown with nobody under it.'],
    ['wren', 'Hollow Crowns. They steal levels. Break them and you get them back.'],
  ],
  crownTip: 'HOLLOW CROWNS steal an Omnipotent God level with every hit (and drain energy from other forms). Destroy one to get all its stolen levels back.',
  field: [
    ['wren', 'Careful — the Ninth Level has a Cap Field. A pylon that holds everyone at Six.'],
    ['colton', 'Then the pylon goes first.'],
  ],
  fieldTip: 'THE CAP FIELD: while the CAP PYLON stands, Omnipotent God cannot climb past Level 6 inside its gold circle. Break the pylon, then level up to Nine.',
  twelve: [
    ['colton', 'Twelve. That\'s all of them.'],
    ['limit', 'THAT IS ALL THERE IS. COME UP AND SEE.'],
  ],
  summitTip: 'The Twelfth Gate is open. Climb the last stair to the SUMMIT.',
  bossIntro: [
    ['game', 'The Summit. Twelve pillars, twelve triangles — and the outline of a thirteenth, hanging over the middle.'],
    ['game', 'Something tall comes down through the ceiling of the sky. It is carrying the ceiling with it.'],
    ['limit', 'I AM THE LIMIT. I AM NOT YOUR ENEMY. I AM YOUR MEASURE.'],
    ['limit', 'EVERY POWER IN EVERY WORLD STOPS AT TWELVE. THAT IS WHY THE WORLDS STILL STAND.'],
    ['colton', 'Then why draw the thirteenth?'],
    ['limit', 'SO THAT EVERYONE CAN SEE THAT IT IS EMPTY.'],
    ['wren', 'It did this to SAVE 00. Every time we got close to the end, the level just… stopped.'],
    ['limit', 'AND YOU ARE STILL HERE, PLAYER TWO. YOU ARE WELCOME.'],
    ['isaiah', 'Colton. I don\'t think we can out-level this one.'],
    ['colton', 'Then we find out what\'s above the top.'],
  ],
  bossTip: 'THE LIMIT. Phase I — THE CEILING: no hit deals more than 60 to it, so land many hits. Dodge the CEILING FALL slabs (white circles) and step out of the gold LEVEL LOCK line (it knocks three levels off Omnipotent God).',
  phase2: [
    ['limit', 'YOU ARE GROWING PAST TOLERANCE. LEVEL CAP.'],
    ['game', 'Three gold pylons rise from the Summit.'],
  ],
  phase2Tip: 'Phase II — LEVEL CAP: while any CAP PYLON stands, nothing above Maximum Power works and the Limit takes half damage. Break the pylons (each one staggers it). They come back after a while.',
  phase3: [
    ['limit', 'ENOUGH. YOU ARE MEASURED. YOU ARE NOTHING ABOVE WHAT YOU ARE.'],
    ['game', 'Gold light pours down from the Limit\'s ceiling. Every triangle in Colton\'s crown goes out at once.'],
    ['colton', 'I can\'t — it took all of them. I\'m back at the start.'],
    ['limit', 'THERE IS NO LEVEL THIRTEEN.'],
    ['wren', 'Colton! In SAVE 00, when we couldn\'t beat a level — we didn\'t try harder.'],
    ['wren', 'We played like nobody was keeping score.'],
    ['colton', '…Then I\'ll stop counting.'],
    ['game', 'Colton lets go.'],
    ['game', 'Not of his power. Of the number.'],
  ],
  letGo: [
    ['limit', 'WHAT — WHAT ARE YOU? I CANNOT READ YOU.'],
    ['colton', 'Neither can I. Let\'s find out.'],
  ],
  phase3Tip: 'Phase III — LEVEL THIRTEEN. You are the FORGOTTEN GOD. The Limit barely feels anything it can measure — only the Forgotten God hurts it. ERASE (E) strips its ceiling for 5 s (+50% damage). Unseen Step (dodge) makes you vanish and breaks its REMEASURE lock-on. The form FADES — it forgets an ability every few seconds; defeat ERASED enemies to remember. If it fades out, hold T to let go again.',
  fgTip: 'FORGOTTEN GOD: E = ERASE (a cone; erased enemies cannot attack and take +25%) · dodge = UNSEEN STEP (vanish; your next hit is a FORGOTTEN STRIKE, +50%) · R = UNWRITE · T = revert. Energy regenerates. FADING: every 8 s it forgets Block, Blink, Assist or Team — defeat erased enemies to remember.',
  defeat: [
    ['game', 'The Limit kneels. Its ceiling cracks down the middle.'],
    ['limit', 'YOU ARE NOT LEVEL THIRTEEN.'],
    ['colton', 'No. I\'m not a level at all.'],
    ['limit', 'THEN I CANNOT HOLD YOU. AND IF I CANNOT HOLD YOU — I CANNOT HOLD ANYTHING.'],
    ['limit', 'EVERY WORLD STOPS AT TWELVE BECAUSE I STOP IT. WITHOUT A CEILING, WHAT KEEPS THE SKY UP?'],
    ['wren', 'It\'s not lying. It\'s holding something up. It always was.'],
    ['isaiah', 'So we either leave it — or we break it.'],
  ],
  raiseAfter: [
    ['colton', 'You can stay. Just — one level higher. High enough that people can stand on you instead of under you.'],
    ['limit', 'A CEILING… TO STAND ON.'],
    ['game', 'The Limit rises. The outline of the thirteenth triangle fills in, very faintly — and stays empty in the middle.'],
    ['limit', 'I WILL MEASURE, THEN. BUT I WILL MEASURE UPWARD.'],
  ],
  shatterAfter: [
    ['colton', 'Nobody gets to decide where everyone stops. Not even to keep them safe.'],
    ['limit', 'THEN YOU WILL HAVE TO HOLD UP THE SKY YOURSELVES.'],
    ['colton', 'We\'ll take turns.'],
    ['game', 'The ceiling shatters into a thousand gold triangles. They fall, slowly, all over the multiverse.'],
  ],
  ending: [
    ['isaiah', 'So. Forgotten God.'],
    ['colton', 'I\'ll try to remember to turn it off.'],
    ['wren', 'You\'ve got nothing above you now. You know what that means?'],
    ['wren', 'The last choice is yours. All of it. Every world.'],
    ['game', 'Far below the Ascent, every world Colton has saved is waiting to find out what he decides.'],
  ],
  haloTip: 'HALO FRAGMENTS: six gold halos are hidden around the Ascent. They are worth Glitch Shards.',
  // free roam: Wren at the Threshold camp
  wrenCamp: {
    raise: [['wren', 'It\'s still up there. Measuring upward. It even says hello, sort of.'], ['wren', 'Go climb something. You level faster now. It\'s cheating a bit — I like it.']],
    shatter: [['wren', 'No ceiling. It\'s windy up here now.'], ['wren', 'The form fades slower without anything to measure it. Use that.']],
    none: [['wren', 'Up here you can see every world at once.'], ['wren', 'Go on. I\'ll keep the fire going.']],
  },
};
