/**
 * Chapter 6 — "The Spored World". Original dialogue for this non-canon
 * continuity: Gavin (an original stylised take for this alternate timeline)
 * went looking for the thing that hunts the fragments and ended up in a
 * cocoon. The Fungus Queen is an original character. Nothing here retells or
 * changes the films.
 */
export const SPEAKERS6 = {
  gavin: { name: 'Gavin', color: '#b88aff' },
  queen: { name: 'The Fungus Queen', color: '#ff7ad8' },
};

export const BARKS6 = {
  isaiah: {
    spores: ['Out of the cloud — your lungs are turning green!', 'Spores! Burn them or get out!'],
    spring: ['Get into the spring — it washes them off!', 'Spring, now!'],
    cap: ['Get behind the cap!', 'Burn the cap, it opens right up!'],
  },
  gavin: {
    box: ['Box incoming!', 'Ooh, ooh, pick me!'],
    root: ['That one! The fat one! Cut it!', 'Hey — I can feel that! Keep going!'],
  },
};

export const LINES6 = {
  // Battle City, morning; the opening depends on what happened to the Devil's Hand
  openDestroy: [
    ['game', 'Battle City. A week after the temple.'],
    ['brady', 'My flashlight caught something on the north-east corner last night. Little green lights. Floating.'],
    ['colton', 'Fireflies?'],
    ['brady', 'Fireflies don\'t grow out of the road.'],
  ],
  openBind: [
    ['game', 'Battle City. A week after the temple.'],
    ['colton', 'My hand keeps pointing north-east. Like it smells something.'],
    ['isaiah', 'I told you. If it starts talking, I\'m leaving.'],
    ['colton', 'It isn\'t talking. It\'s… hungry.'],
  ],
  openRest: [
    ['isaiah', 'Colton. Look at the intersection.'],
    ['game', 'A mushroom the size of a bus has pushed up through the asphalt.'],
    ['colton', 'There\'s a box on the road. Purple. With a question mark.'],
    ['isaiah', 'That\'s Gavin\'s. Nobody else wraps things like that.'],
    ['game', 'A note inside: "If you find this I went into the mushroom place to look for the thing with no face. Bring fire. Do not touch the green clouds. — G"'],
    ['colton', 'He went in alone.'],
    ['isaiah', 'He always goes in alone. That\'s the problem with Gavin.'],
  ],
  gateTip: 'Go to the spore gate at the north-east intersection and press G to step through.',
  arrive: [
    ['game', 'The Spored Universe. An abandoned world, grown over.'],
    ['isaiah', 'It\'s quiet. Not empty-quiet. Asleep-quiet.'],
    ['colton', 'The clouds — Gavin said don\'t touch them.'],
    ['isaiah', 'And those pools glow. Clean water, maybe. It\'s the only thing here that isn\'t green.'],
  ],
  sporeTip: 'Spore clouds fill the SPORES bar. When it is full you are OVERGROWN: slowed and losing health until it drains. Lumen Springs (glowing pools) wash spores off and heal you. Energy attacks burn clouds away for a while.',
  ambush: [
    ['isaiah', 'Something\'s moving under the caps!'],
  ],
  ambushTip: 'Sporelings burst into spore clouds when they die — unless an energy attack burns them. Spore Spitters lob balls that leave clouds where they land.',
  wall: [
    ['colton', 'A wall. Made of… string?'],
    ['isaiah', 'Mycelium. Fungus roots. Gavin said bring fire.'],
    ['colton', 'Energy blasts it is.'],
  ],
  wallTip: 'Burn the mycelium wall with energy blasts (E). They aim at it for you. It takes a few hits.',
  wallDone: [
    ['isaiah', 'Footprints. Small ones, and… sneakers. He went west.'],
    ['gavin', '…help… …anybody… …is that Colton…'],
    ['colton', 'Gavin!'],
  ],
  toHollowTip: 'Follow Gavin\'s voice west into the Cocoon Hollow.',
  cocoon: [
    ['game', 'In the middle of the Hollow, a pale cocoon pulses like a heartbeat.'],
    ['gavin', 'Hi! Hi. Don\'t freak out. I\'m fine. I\'m mostly fine. I can\'t feel my feet.'],
    ['colton', 'Gavin, what happened?'],
    ['gavin', 'I followed the faceless thing. It went through here and the mushrooms got weird and then a lady with a hat wrapped me up like a burrito.'],
    ['isaiah', 'Three roots are feeding it. Cut them and it should open.'],
    ['gavin', 'Uh, guys? The roots are getting up.'],
  ],
  cocoonTip: 'Cut the three Feeder Roots around the cocoon. Get close and hit them; they lash out, so watch for the pink rings. Cap Knights guard the front: get behind them, hit heavy, or burn their caps with energy.',
  freed: [
    ['gavin', 'FEET! I have FEET!'],
    ['colton', 'You went after PLAYER_UNKNOWN by yourself?'],
    ['gavin', 'Somebody had to. It was here, Colton. It walked straight through to her garden and the mushrooms just… let it.'],
    ['gavin', 'The Fungus Queen. Her heart is what makes the spores. Burn the heart, the whole world stops being sick. Simple. Big fire. Done.'],
    ['isaiah', 'And her?'],
    ['gavin', 'Her? She put me in a burrito.'],
    ['gavin', 'Here — take some boxes. I don\'t know what\'s in them. That\'s the fun part.'],
    ['game', 'Friend assist unlocked: Gavin — Mystery Box. Press 6 to call.'],
  ],
  climbTip: 'The Root Gate to the Queen\'s Garden is held by three Root Locks on the shelf fungi in the Canopy (east). Step onto a red bounce cap to be thrown up to a shelf, then burn each lock with energy.',
  gateOpen: [
    ['gavin', 'Ha! It\'s opening! I love fire. Fire is so honest.'],
    ['isaiah', 'Everyone into the garden. Stay out of the clouds.'],
  ],
  garden: [
    ['game', 'The Queen\'s Garden.'],
    ['queen', 'Visitors. And the little one I tucked in. You woke him. That was rude.'],
    ['gavin', 'You WRAPPED me —'],
    ['queen', 'I kept you warm. I keep everything warm. The thing with no face came through my garden and every root I have was afraid. You smell of the same fire it was looking for.'],
    ['colton', 'The fragments.'],
    ['queen', 'Sleep. It is easier asleep. Nothing finds you when you sleep.'],
    ['isaiah', 'Here she comes!'],
  ],
  bossTip: 'The Fungus Queen is rooted and shielded by three Spore Hearts (pink, around the garden). Break all three and she WILTS: hit her hard before they grow back. Dodge the root-spike lines; jump or dodge through her vine whip.',
  queenPhase2: [
    ['queen', 'You pull up my hearts like weeds.'],
    ['game', 'The Fungus Queen has uprooted herself.'],
    ['isaiah', 'Her cap turns light hits! Scorch her with energy — four blasts and she drops!'],
  ],
  phase2Tip: 'Phase II: the Queen walks and charges, leaving spore clouds behind. Her cap turns light hits from the front — use energy (four energy hits make her stagger), heavy attacks, or get behind her.',
  queenPhase3: [
    ['queen', 'Enough. Let the garden have you.'],
    ['game', 'Warning: the Great Bloom.'],
    ['isaiah', 'When she blooms, break the yellow buds — or get into a spring!'],
  ],
  phase3Tip: 'Phase III: during a GREAT BLOOM, break the three yellow Bloom Buds to interrupt it (she is stunned and takes double damage). If you cannot, stand in one of the two Lumen Springs in the garden (or Boadie\'s ward) when it goes off.',
  queenDefeat: [
    ['queen', 'Stop… stop. The roots are so tired.'],
    ['colton', 'Then let them rest.'],
    ['gavin', 'The heart! It\'s right there! One blast, Colton, and this whole place is just mushrooms again!'],
    ['isaiah', 'Wait. The springs washed the spores off us. What if they wash them off her?'],
    ['queen', 'Do what you like, fire-carrier. I only wanted everything to be safe.'],
  ],
  burnAfter: [
    ['colton', 'Gavin\'s right. It ends here.'],
    ['game', 'The Spore Heart burns. The clouds thin out. +150 Glitch Shards.'],
    ['gavin', 'See? Fire. Honest.'],
    ['isaiah', 'She\'s gone. The garden\'s just… quiet now.'],
    ['gavin', 'You trusted me. I won\'t forget that. Seriously. I write everything down.'],
  ],
  cureAfter: [
    ['colton', 'Isaiah — the springs. Help me carry the light.'],
    ['game', 'Spring-light runs through the fragments into the heart. The pink fades to green.'],
    ['queen', 'Oh. It doesn\'t hurt. It hasn\'t not-hurt in a very long time.'],
    ['queen', 'My spores know you now. They will not take you again. Go where you like in my garden.'],
    ['game', 'Spore immunity: the Spored Universe can no longer overgrow you, and its world has begun to heal.'],
    ['gavin', 'She WRAPPED me. And you hugged her. With light.'],
    ['gavin', 'No. It\'s fine. It\'s totally fine. I\'m writing it down.'],
  ],
  ending: [
    ['gavin', 'So. The faceless thing. It went through her garden toward the next world over.'],
    ['isaiah', 'Which world?'],
    ['gavin', 'I don\'t know. I only got the edge of the map. It tears holes and walks through them like doors.'],
    ['colton', 'Then we follow it.'],
    ['gavin', 'Box?'],
    ['game', 'Chapter six complete.'],
  ],
};
