import { SPEAKERS2, BARKS2 } from './story2.js';
import { SPEAKERS3, BARKS3 } from './story3.js';
import { SPEAKERS4, BARKS4 } from './story4.js';
import { SPEAKERS5, BARKS5 } from './story5.js';
import { SPEAKERS6, BARKS6 } from './story6.js';
import { SPEAKERS7, BARKS7 } from './story7.js';
import { SPEAKERS8, BARKS8 } from './story8.js';
import { SPEAKERS9, BARKS9 } from './story9.js';
import { SPEAKERS10, BARKS10 } from './story10.js';
import { SPEAKERS11, BARKS11 } from './story11.js';
import { SPEAKERS12, BARKS12 } from './story12.js';

/**
 * Original dialogue for this non-canon continuity. Speakers: game (GAME VOICE),
 * colton, isaiah, ezra. Nothing here retells or alters events of the films.
 */
export const SPEAKERS = {
  game: { name: 'GAME VOICE', color: '#7fb4ff' },
  colton: { name: 'Colton', color: '#9fd0ff' },
  isaiah: { name: 'Isaiah', color: '#ffbf6a' },
  ezra: { name: 'Ezra?', color: '#d49cff' },
  ezraKnown: { name: 'Rift Master Ezra', color: '#d49cff' },
};

export const BARKS = {
  isaiah: {
    barrier: ['Barrier up — move!', 'I got you, stay behind it!', 'Shield\'s on you. Go!'],
    downed: ['Agh — I\'m down! Give me a second!', 'Colton, cover me!'],
    revive: ['I\'m back. Let\'s finish this.', 'Okay. Round two.'],
    anchor: ['One crystal left! Take it out!'],
    fight: ['Here they come!', 'They\'re coming out of the cracks!', 'Watch your back!'],
    portal: ['Portal\'s open — use it!'],
    transform: ['THAT\'s what I\'m talking about!', 'Whoa. Okay. Go get \'em.'],
  },
  ezra: {
    rise: ['You call that a hit?', 'Again. Show me again.', 'I\'ve died in better timelines than this.'],
  },
  colton: {
    win: ['That\'s how we do it.', 'Next.'],
  },
};

export const LINES = {
  opening: {
    connect: 'Connecting to universe…',
    detected: 'Previous progress detected.',
    corrupted: 'Previous progress corrupted.',
    wake1: ['isaiah', 'Colton… something\'s wrong.'],
    wake2: ['colton', 'My head… what happened to the sky?'],
    wake3: ['isaiah', 'Those aren\'t clouds. Those are other worlds.'],
    newgame: 'New game initiated.',
  },
  basics: [
    ['isaiah', 'Okay. Okay. We stay calm. Can you still move?'],
    ['colton', 'Everything feels… loaded wrong. Like the game forgot my save.'],
  ],
  firstFight: [
    ['isaiah', 'Something just crawled out of that crack in the street!'],
    ['colton', 'Glitchlings. Corrupted code with teeth.'],
  ],
  firstFightDone: [
    ['isaiah', 'They came out of nowhere. Literally nowhere.'],
    ['game', 'Zero Point signature detected. Location: Signal Tower rooftop.'],
    ['colton', 'Zero Point? Here? That shouldn\'t be possible.'],
    ['isaiah', 'Signal Tower\'s just up the road. Let\'s move.'],
  ],
  signal: [
    ['isaiah', 'More of them! They\'re guarding the tower!'],
  ],
  signalDone: [
    ['isaiah', 'Clear! The signal\'s coming from the roof.'],
    ['colton', 'No stairs. No elevator. Guess I\'m making my own way up.'],
  ],
  portalHint: [
    ['isaiah', 'Hold F, aim at the top of the wall, let go. Portals, Colton. You know this.'],
  ],
  roof: [
    ['colton', 'There. A fragment of the Zero Point. It\'s… humming.'],
  ],
  fragment: {
    voice: 'Transformation unlocked: Maximum Power.',
    c1: ['colton', 'I can feel it. Like the old power never left.'],
    i1: ['isaiah', 'Colton! The sky over Breach Street — it\'s tearing open!'],
  },
  breach: [
    ['isaiah', 'It\'s a full breach! They\'re pouring through!'],
    ['colton', 'Then we close it the hard way.'],
  ],
  breachWave2: [['isaiah', 'Flying ones! Knock them out of the sky!']],
  breachWave3: [['isaiah', 'Big one! Watch out for that slam — you can\'t block it!']],
  breachDone: [
    ['game', 'Warning: dimensional integrity failing.'],
    ['isaiah', 'Every crack in the city is pointing to the plaza.'],
    ['colton', 'Then that\'s where the answers are.'],
  ],
  bossIntro: [
    ['isaiah', 'Who is that?'],
    ['ezra', 'Another Colton. How many of you are left out there?'],
    ['colton', 'Ezra? No… you\'re not him.'],
    ['ezra', 'Not your Ezra. I\'m from a timeline that doesn\'t exist anymore.'],
    ['ezra', 'Someone erased it. Every save. Every memory. Everyone I knew.'],
    ['isaiah', 'So you\'re tearing ours apart too?'],
    ['ezra', 'I\'m taking back what the Zero Point owes me. Give me the fragment.'],
    ['colton', 'Not happening.'],
  ],
  phase2: [
    ['ezra', 'Enough. Let\'s see how you fight what you can\'t reach.'],
    ['isaiah', 'Those crystals on the rooftops — they\'re feeding his shield! Break them!'],
  ],
  phase3: [
    ['ezra', 'You want to see what\'s really out there? Let me show you.'],
    ['game', 'Warning: local universe destabilising.'],
    ['isaiah', 'The whole plaza is falling into the rift!'],
  ],
  defeat: [
    ['ezra', 'Heh… you hit harder than he did.'],
    ['colton', 'Who did this to you?'],
    ['ezra', 'Someone who remembers every save file. Every deleted world.'],
    ['ezra', 'The Forgotten Player isn\'t trying to destroy the multiverse…'],
    ['ezra', '…it\'s trying to remember it.'],
    ['isaiah', 'Ezra — wait!'],
  ],
  outro: [
    ['colton', 'He left the fragment behind.'],
    ['isaiah', 'And about a hundred more cracks in the sky.'],
    ['colton', 'Then we find the rest before the Forgotten Player does.'],
  ],
  complete: 'Chapter 1 complete. Progress saved.',
};

// Chapter 2 speakers and barks join the shared tables
Object.assign(SPEAKERS, SPEAKERS2, SPEAKERS3, SPEAKERS4, SPEAKERS5, SPEAKERS6, SPEAKERS7, SPEAKERS8, SPEAKERS9, SPEAKERS10, SPEAKERS11, SPEAKERS12);
for (const B of [BARKS2, BARKS3, BARKS4, BARKS5, BARKS6, BARKS7, BARKS8, BARKS9, BARKS10, BARKS11, BARKS12]) for (const [who, keys] of Object.entries(B)) BARKS[who] = { ...(BARKS[who] || {}), ...keys };
