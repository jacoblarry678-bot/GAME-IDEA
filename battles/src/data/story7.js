/**
 * Chapter 7 — "Betrayal". Original dialogue for this non-canon continuity.
 * The Animated Shorts Universe is a comedic bonus world drawn for this game;
 * Gavin (an original stylised take for this alternate timeline) is tested by
 * a counterfeit of himself, and which way he goes depends on the player.
 * "Gavin™" and PLAYER_UNKNOWN's lines are original. Nothing here retells or
 * changes the films.
 */
export const SPEAKERS7 = {
  fake: { name: 'Gavin™', color: '#ff5ad8' },
};

export const BARKS7 = {
  gavin: {
    wheel: ['BUZZER! Hit the buzzer!', 'Spin, spin, spin — NOW!'],
    taunt: ['You never trusted me anyway!', 'Pick a box. Any box. Wrong!', 'I wrote it ALL down!'],
    hurt: ['Ow. Okay. Fair.', 'That one was deserved.'],
  },
  fake: {
    taunt: ['Rate your experience: one star!', 'Unboxing time!', 'New and improved!', 'Now with fewer chickens! Kidding. More chickens.'],
    hurt: ['Hey! I\'m under warranty!', 'Returns are NOT accepted!'],
  },
  isaiah: {
    wheel: ['The buzzer — when it lands on STUN!', 'Watch the wheel!'],
    shell: ['Keep your eye on the glowing one!', 'Which box? WHICH BOX?'],
  },
};

export const LINES7 = {
  // Battle City; who opens depends on how Gavin has been treated so far
  openTrusted: [
    ['game', 'Battle City. Three days after the garden.'],
    ['gavin', 'Okay, okay, okay. Look at this. LOOK at it.'],
    ['colton', 'It\'s a door. Painted on a wall.'],
    ['gavin', 'It wasn\'t there this morning. And it says THIS WAY. Doors never tell you which way.'],
  ],
  openDoubted: [
    ['game', 'Battle City. Three days after the garden.'],
    ['isaiah', 'He\'s been standing at that wall for an hour.'],
    ['gavin', 'Because SOMEBODY painted a door on it. And it hums. And nobody believes me about anything anymore.'],
    ['colton', 'Gavin—'],
    ['gavin', 'It\'s fine! It\'s fine. Just look at it.'],
  ],
  openRest: [
    ['game', 'The paint is wet. On the other side of it, something is laughing — a laugh track.'],
    ['isaiah', 'That\'s the faceless thing\'s trail. Same static as the garden.'],
    ['gavin', 'Then it went into a cartoon. Which is honestly the worst place to chase anyone.'],
    ['colton', 'Everybody stay together.'],
  ],
  gateTip: 'Go to the painted door at the south-east intersection and press G to step through.',
  arrive: [
    ['game', 'The Animated Shorts Universe. Everything has an outline.'],
    ['isaiah', 'My hands are… thicker. Why are my hands thicker?'],
    ['gavin', 'It\'s the line art. Don\'t think about it. If you think about it you get a smear frame.'],
    ['colton', 'There — a factory. "Ezra Industries". And every chimney is puffing out boxes.'],
    ['gavin', 'Those are MY boxes. With MY question mark. Somebody is selling my boxes.'],
  ],
  askFragment: [
    ['gavin', 'Colton. Listen. Whatever\'s in there wants the fragments. Let me carry one.'],
    ['gavin', 'If they\'re split up, they can\'t grab them all at once. It\'s a shell game. I\'m very good at shell games.'],
    ['isaiah', 'He\'s… not wrong about the shell games.'],
  ],
  giveFragment: [
    ['colton', 'Here. Don\'t open it.'],
    ['gavin', 'I would NEVER open a — okay, I would. But I won\'t.'],
  ],
  keepFragment: [
    ['colton', 'They stay with me. Nothing personal.'],
    ['gavin', 'Sure. Nothing personal. That\'s the most personal thing a person can say.'],
  ],
  ambush: [
    ['isaiah', 'Wind-up robots! Off the shelf, out of the factory, and coming this way!'],
    ['gavin', 'They run on keys! Make them swing and miss — they run down!'],
  ],
  ambushTip: 'Wind-up Bots run down after a few swings. When the key on their back is spinning they are REWINDING: hit them then for double damage.',
  toLot: [
    ['colton', 'Front door\'s locked. Keycard reader.'],
    ['gavin', 'The Box Lot, west of the street. Anything with a keycard ends up in a box eventually. That\'s just science.'],
  ],
  lotTip: 'Open the mystery boxes in the Box Lot (west of Main Street) with G until one has the keycard. Careful: some of them are breathing.',
  mimic: [
    ['isaiah', 'THAT BOX HAS TEETH.'],
    ['gavin', 'That is NOT one of mine. Mine have personality. That one has a mouth.'],
  ],
  keycard: [
    ['gavin', 'An Ezra Industries keycard. Told you. Science.'],
    ['colton', 'Back to the front door.'],
  ],
  doorTip: 'Swipe the keycard at the front door of the Ezra Industries factory (north end of Main Street).',
  lobby: [
    ['game', 'The lobby. Every screen is playing the same security footage.'],
    ['isaiah', 'Is that… you, Gavin? At the vault?'],
    ['game', 'A purple jacket. A question-mark box. A figure loading fragments into it — and waving at the camera.'],
    ['gavin', 'That\'s not me. I don\'t wave at cameras. I do finger guns at cameras.'],
    ['isaiah', 'It\'s timestamped last night. Where were you last night?'],
    ['gavin', 'Asleep! In a box! Which… I know how that sounds.'],
  ],
  defend: [
    ['colton', 'It\'s not him. I know what he looks like when he\'s lying. He looks like that.'],
    ['gavin', 'Thank you. I think. Thank you.'],
  ],
  accuse: [
    ['colton', 'Then explain the footage.'],
    ['gavin', 'I can\'t! That\'s the whole point of framing someone! Ugh — fine. FINE.'],
  ],
  factory: [
    ['game', 'The factory floor. A conveyor belt runs the length of the hall toward a giant press.'],
    ['gavin', 'Nice place. Very evil. Love the—'],
    ['game', 'A trapdoor. A box. Tape. In half a second Gavin is packed and riding the belt toward the press.'],
    ['gavin', 'HELP! HELLO! I AM IN A BOX! FROM THE INSIDE!'],
    ['isaiah', 'The press! Stop the belt!'],
  ],
  beltTip: 'Hit all three red STOP buttons along the belt (south side) before the box reaches the press. Each one slows the belt. Wind-up Bots will get in the way.',
  beltSaved: [
    ['game', 'The belt grinds to a halt. The box pops open.'],
    ['gavin', 'Oh thank goodness. Somebody stuffed me in a box. ME. In a box. The irony is not lost.'],
    ['gavin', 'You came back for me. Even with — you came back.'],
  ],
  beltSquashed: [
    ['game', 'The press comes down. The box is flat. Then it unfolds, and Gavin climbs out of it, also flat.'],
    ['gavin', 'Cartoon physics. Ow. OW. Still counts.'],
    ['gavin', 'You were slower than the belt. A BELT, Colton.'],
  ],
  reveal: [
    ['fake', 'Hi! I\'m Gavin! The NEW one! Thanks for testing the prototype!'],
    ['game', 'Behind the press stands a Gavin in a brighter jacket with a ™ on the back.'],
    ['isaiah', 'There are two of you.'],
    ['gavin', 'There\'s ONE of me and one… merchandise.'],
    ['fake', 'Version two! Same great boxes, now with a faceless partner and zero trust issues!'],
  ],
  unknown: [
    ['unknown', 'GAVIN. EVERYONE DOUBTS YOU. I DO NOT.'],
    ['unknown', 'HOLD THE FRAGMENT. WALK THROUGH MY DOOR. YOUR BOXES WILL ALWAYS OPEN THE RIGHT WAY.'],
  ],
  loyalReveal: [
    ['gavin', 'My boxes open the way they open. That\'s what makes them mine.'],
    ['gavin', 'I don\'t need a better box. I\'ve got friends who come back for me. Mostly.'],
    ['fake', 'Ugh. Fine. Soundstage. Bring snacks. It\'s a game show!'],
    ['colton', 'Stay with us, Gavin.'],
  ],
  betrayReveal: [
    ['gavin', '…Always the right way?'],
    ['isaiah', 'Gavin. Don\'t.'],
    ['gavin', 'You watched that footage and you didn\'t even blink. You\'ve been doubting me since the garden.'],
    ['gavin', 'Sorry, Colton. I\'m taking my box and going.'],
    ['fake', 'Oooh. Plot twist. I\'m redundant. I\'ll show myself out—'],
    ['game', 'Gavin opens a box. The counterfeit falls in. The box swallows it. Gavin puts the lid on his own head.'],
    ['gavin', 'See you on the soundstage. It\'s a game show. I\'m the host now.'],
  ],
  stageTip: 'Go through the red soundstage doors at the back of the factory floor.',
  stageLoyal: [
    ['game', 'THE BOX OFFICE. A game-show soundstage. A giant prize wheel. An audience of cardboard cut-outs.'],
    ['fake', 'Welcome back to BOX OFFICE! Tonight\'s contestants: a hero, his buddy, and the off-brand original!'],
    ['gavin', 'I\'m the ORIGINAL. You\'re the off-brand!'],
    ['fake', 'Agree to disagree! Let\'s spin that wheel!'],
  ],
  stageBetray: [
    ['game', 'THE BOX OFFICE. A game-show soundstage. A giant prize wheel. An audience of cardboard cut-outs.'],
    ['gavin', 'Welcome to BOX OFFICE! Tonight\'s contestants: two people who never trusted me!'],
    ['isaiah', 'Gavin, he\'s using you. That thing doesn\'t keep promises.'],
    ['gavin', 'Neither did the footage. Spin the wheel!'],
  ],
  bossTip: 'When the prize wheel spins, hit the red BUZZER (G nearby, or strike it) to stop it. Landing on STUN or OOPS hurts the host; the other prizes hurt you. Jab, spring punches and thrown boxes: pink explode, blue glue you down, yellow are chickens.',
  phase2: [
    ['host', 'Time for… THE SHELL GAME!'],
    ['game', 'Three boxes. One with the host inside. Keep your eye on the glowing one.'],
  ],
  phase2Tip: 'The shell game: watch which box the host hides in while they shuffle, then hit THAT box. The right box makes the host dizzy (double damage). A wrong box explodes and lets out chickens.',
  phase3: [
    ['host', 'FINAL ROUND! Everything must go!'],
    ['isaiah', 'Anvils! Look up!'],
  ],
  phase3Tip: 'Final round: the wheel spins more often and anvils fall from the rafters — watch for the shadows. Keep buzzing for STUN.',
  defeatLoyal: [
    ['fake', 'Warranty… void…'],
    ['game', 'The counterfeit folds itself flat, then into a small cardboard square. Behind the stage, the Box Press is still running.'],
    ['gavin', 'That machine made him. It can make more. Or…'],
    ['gavin', 'Or I could re-tool it. My boxes, but better. No more chickens. Probably.'],
  ],
  defeatBetray: [
    ['gavin', 'Okay. Okay. Stop. I yield. I yield!'],
    ['game', 'The fragment drops out of Gavin\'s box and rolls across the stage to Colton\'s feet.'],
    ['gavin', 'It lied. The thing on the screens. Nothing opens the right way every time.'],
    ['gavin', 'I just… wanted somebody to believe me before the footage, not after.'],
  ],
  rigAfter: [
    ['colton', 'Re-tool it. Make them yours.'],
    ['game', 'Gavin climbs into the press with a screwdriver and a sandwich. Rigged Mystery Box: no rubber chickens, and it recharges faster.'],
    ['gavin', 'Look at that. Quality control. I AM quality control now.'],
  ],
  smashAfter: [
    ['colton', 'Smash it. Nobody gets copied again.'],
    ['game', 'Two heroes and one Gavin hit the Box Press until it is a pile of springs. +200 Glitch Shards.'],
    ['gavin', 'Goodbye, my one weakness. Which was being mass-produced.'],
  ],
  forgiveAfter: [
    ['colton', 'Get up. You\'re still on the team.'],
    ['gavin', 'Even after — I put a lid on my own HEAD, Colton.'],
    ['isaiah', 'We\'ve all done dumber things. He punched a Corrupted version of himself for an hour once.'],
    ['game', 'Gavin\'s Mystery Box assist stays with you.'],
  ],
  exileAfter: [
    ['colton', 'Go home, Gavin. I can\'t have someone at my back who\'d do that.'],
    ['gavin', '…Yeah. Yeah, that\'s fair.'],
    ['game', 'Gavin walks out through the painted door alone. His Mystery Box assist is gone. +250 Glitch Shards from the prize vault.'],
    ['isaiah', 'He left a box on the step. It just says "sorry".'],
  ],
  ending: [
    ['isaiah', 'The faceless thing was never here. It just watched through the screens.'],
    ['colton', 'It wanted us arguing. It got that, for a bit.'],
    ['isaiah', 'It\'s testing every one of us. One at a time.'],
    ['colton', 'Then we stop letting it pick who goes first.'],
    ['game', 'Chapter seven complete.'],
  ],
};
