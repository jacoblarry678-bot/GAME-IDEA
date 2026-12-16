/**
 * Chapter 5 — "The Devil's Hand". Original dialogue for this non-canon
 * continuity: Brady (an original stylised take for this alternate timeline)
 * finds that an ancient artifact is reacting to the Zero Point fragments.
 * Nothing here retells or changes the films.
 */
export const SPEAKERS5 = {
  brady: { name: 'Brady', color: '#ffd070' },
  bradyC: { name: 'Corrupted Brady', color: '#ff5a3a' },
  hand: { name: 'The Devil\'s Hand', color: '#ff3a2a' },
};

export const BARKS5 = {
  isaiah: {
    grasp: ['Red ring under you — move!', 'Hands in the floor! Dodge!'],
    hand: ['The Hand is stuck — hit it!', 'It\'s in the floor, NOW!'],
  },
  brady: {
    glyph: ['There! Hold the light on it!', 'Keep the beam steady…'],
  },
};

export const LINES5 = {
  // Battle City, sunset; the opening depends on what happened to the Sand King
  openAlly: [
    ['game', 'Battle City. Three days after the Deleted Desert.'],
    ['isaiah', 'The sand in my shoes is talking again.'],
    ['colton', 'That\'s the King. He says something is waking up under a desert he doesn\'t own.'],
  ],
  openSeal: [
    ['game', 'Battle City. Three days after the Deleted Desert.'],
    ['isaiah', 'Spencer checked the save file the King is sealed in. Quiet. Too quiet, he says.'],
    ['colton', 'Then why are the fragments warm?'],
  ],
  openRest: [
    ['brady', 'Hey! You two! Don\'t walk away — I\'ve been following you for three days.'],
    ['colton', 'Brady? Where have you been?'],
    ['brady', 'Digging. Look at this rubbing. It\'s an artifact. Old. The carvings call it the Devil\'s Hand.'],
    ['brady', 'Every time you power up, the drawing moves. It\'s reacting to the Zero Point fragments. To you, Colton. It points at you like a compass.'],
    ['isaiah', 'Points at him from where?'],
    ['game', 'Warning: an unknown structure is loading at the north-west intersection.'],
    ['brady', 'From there. The temple it was buried in. It just came up out of the road.'],
    ['colton', 'Then let\'s go see who\'s calling.'],
  ],
  gateTip: 'Go to the temple gate at the north-west intersection and press G to step through.',
  arrive: [
    ['game', 'Location: unknown. Era: unknown. The sky here is stuck at sunset.'],
    ['isaiah', 'It\'s warm. A whole world that\'s just… warm.'],
    ['brady', 'Welcome to the Ancient Temple. I\'ve been camping here. Don\'t trust the walls — half of them are doors.'],
    ['colton', 'And the other half?'],
    ['brady', 'Also doors. Angrier ones.'],
  ],
  campTip: 'Talk to Brady at his camp in the Sun Court.',
  camp: [
    ['brady', 'Here. My flashlight. You\'re going to need it more than I do.'],
    ['brady', 'The Hall of Glyphs is carved with light-writing. You can\'t see it until a beam rests on it.'],
    ['brady', 'Three sun glyphs open the door at the far end. And if you see a hand carved in a wall… that\'s a hidden room. Shine on it.'],
    ['isaiah', 'You\'re not coming?'],
    ['brady', 'Right behind you. I just don\'t want to stand too close to the fragments. The Hand likes them a little too much.'],
  ],
  lanternTip: 'Brady\'s flashlight shines where you aim the camera. Rest the beam on the walls of the Hall of Glyphs to reveal the three Sun Glyphs (one is behind you as you walk in).',
  glyphDoor: [
    ['brady', 'That\'s the Glyph Door! Nobody\'s opened that in — well, ever, probably.'],
  ],
  hiddenRoom: [
    ['isaiah', 'A whole room behind the wall. He wasn\'t kidding.'],
  ],
  gallery: [
    ['brady', 'The Mirror Gallery. Sunlight comes in through that slit, and the mirrors carry it.'],
    ['brady', 'Get the light onto the seal on the north wall and the Sun Door opens. Turn a mirror with G — or just shoot it.'],
    ['colton', 'A laser puzzle. In a temple.'],
    ['brady', 'A SUNLIGHT puzzle. Ancient. Very respectable.'],
  ],
  mirrorTip: 'Turn the mirrors (G, or hit one with an energy blast) so the sunlight reaches the Sun Seal on the north wall. Each mirror\'s glowing arrow shows where it sends the light.',
  sunDoor: [
    ['game', 'Sun Seal charged. The Sun Door is opening.'],
    ['brady', 'Beautiful. Okay. Okay. The next part is the bit I didn\'t like.'],
  ],
  guardians: [
    ['brady', 'The guardians. I walked past them every day and they never moved.'],
    ['hand', '…frag…ment…'],
    ['isaiah', 'Did that statue just say "fragment"?'],
    ['brady', 'That\'s not the statues. That\'s the Hand. It\'s waking them — move!'],
  ],
  guardianTip: 'Ancient Guardians have stone skin. CRACK it: parry a swipe, or land a heavy attack while their fists are stuck after a slam. Grasping Hands rise under red rings — dodge out of them.',
  guardiansDone: [
    ['isaiah', 'Okay. Stone people: handled.'],
    ['brady', 'The sanctum gate is open. The Hand is in there. I… I\'ll go first. It knows me.'],
    ['colton', 'Brady, wait for us.'],
  ],
  toSanctumTip: 'Follow Brady into the Sanctum of the Hand.',
  sanctum: [
    ['brady', 'There it is. The Devil\'s Hand.'],
    ['hand', 'Zero… Point… GIVE.'],
    ['brady', 'It wants the fragments. If it gets them, it gets every timeline you\'ve been stitching back together.'],
    ['colton', 'Then we leave it here.'],
    ['brady', 'It won\'t stay here. Not with you this close. Somebody has to hold it down.'],
    ['isaiah', 'Brady, don\'t touch it —'],
    ['brady', 'I\'ve got it. I\'ve got it. I\'ve —'],
    ['bradyC', 'I have HIM.'],
  ],
  bossTip: 'Corrupted Brady: dodge out of the red rings (Grasping Hands), sidestep the long red line (his reach yanks you in) and get clear of the leap. Your friends can help (number keys).',
  bradyPhase2: [
    ['bradyC', 'Two hands are better than one.'],
    ['game', 'Warning: the Devil\'s Hand has detached.'],
    ['isaiah', 'The Hand is shielding him! Break the Hand first!'],
  ],
  phase2Tip: 'Phase II: the Hand fights on its own and shields Brady (a quarter damage). Its slam gets it stuck in the floor — hit it hard then. Break the Hand to EXPOSE Brady before it pulls itself back together.',
  bradyPhase3: [
    ['brady', 'Colton… I can feel my arm again…'],
    ['bradyC', 'QUIET.'],
    ['brady', 'When I hold it still — hit it. Don\'t wait for me to say please.'],
  ],
  phase3Tip: 'Phase III: the ceiling is coming down — step out of the orange rings. When Brady RESISTS (he freezes and the Hand flashes white), hit him for double damage.',
  bradyDefeat: [
    ['bradyC', 'No… he TOUCHED me… he is MINE…'],
    ['colton', 'Let. Him. Go.'],
    ['game', 'Zero Point resonance detected.'],
    ['brady', 'Colton — your fragments — they\'re pulling it off me —'],
    ['hand', 'Fragment… mine… MINE…'],
    ['colton', 'Not yours.'],
    ['brady', 'It\'s off. It\'s right there. And it\'s still alive, Colton. You have to decide what we do with it.'],
  ],
  destroyAfter: [
    ['colton', 'Nobody should have to carry this.'],
    ['game', 'The Devil\'s Hand: destroyed. +100 Glitch Shards.'],
    ['brady', 'You broke it. It\'s just… dust.'],
    ['brady', 'I owe you. Next time something grabs you, I\'ll be there with the brightest flashlight in the multiverse.'],
    ['game', 'Friend assist unlocked: Brady — Sunflare. Press 5 to call.'],
  ],
  bindAfter: [
    ['colton', 'If it wants the fragments so badly, it can work for them.'],
    ['brady', 'Colton, that thing just wore me like a coat —'],
    ['colton', 'The fragments are holding it. I can feel it. It\'s scared of them.'],
    ['game', 'The Devil\'s Hand is bound to the Zero Point fragments. Colton\'s base-form ultimate (R) becomes Devil\'s Grasp.'],
    ['isaiah', 'If your hand starts talking, I\'m leaving.'],
  ],
  ending: [
    ['brady', 'The temple\'s quiet. First time since I found it.'],
    ['isaiah', 'How did you even find this place?'],
    ['brady', 'I didn\'t. It found me. It was looking for the fragments… and I was the one holding a flashlight in the dark.'],
    ['colton', 'Something else is looking, too. PLAYER_UNKNOWN. The King said it doesn\'t have a face.'],
    ['brady', 'Then we\'re going to need more flashlights.'],
    ['game', 'Chapter five complete.'],
  ],
  // the carved inscriptions in the four hidden chambers
  inscriptions: [
    [['game', 'Inscription, half worn away:'], ['game', '"The hand that holds the sun was made to hold the world. We buried it beneath the sun so it would always be held."']],
    [['game', 'Inscription:'], ['game', '"It does not want. It answers. Bring it something that burns brighter than itself and it will reach."']],
    [['game', 'Inscription, the letters filled with sand:'], ['game', '"The mirrors are not a lock. They are a promise: only those who carry light come near the Hand."']],
    [['game', 'Inscription, scratched in a hurry:'], ['game', '"Twelve came to bury it. Eleven left. The twelfth keeps watch in stone, and so do we."']],
  ],
};
