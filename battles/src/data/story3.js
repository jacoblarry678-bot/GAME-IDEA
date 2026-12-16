/**
 * Chapter 3 — "The Broken Timeline". Original dialogue for this non-canon
 * continuity. The corrupted Coltons are versions of Colton from timelines that
 * broke in this alternate story; nothing here retells or changes the films.
 */
export const SPEAKERS3 = {
  zero: { name: 'Zero Colton', color: '#ff6a9a' },
  zeroQ: { name: '???', color: '#ff6a9a' },
  hollow: { name: 'Hollow Colton', color: '#e8ecff' },
  burnout: { name: 'Burnout Colton', color: '#ff9a5a' },
  rift: { name: 'Rift Colton', color: '#d88aff' },
  bryarRadio: { name: 'Bryar (radio)', color: '#7affd6' },
  rayleeLight: { name: 'Raylee', color: '#fff0a0' },
};

export const BARKS3 = {
  isaiah: {
    void: ['Careful — there\'s nothing down there!', 'Edges, Colton. Watch the edges.'],
    lock: ['Hold it! I\'ve got your back!', 'Stay in the circle!'],
  },
};

export const LINES3 = {
  open: [
    ['game', 'Chapter three loaded. Timeline stability: twenty-two percent.'],
    ['isaiah', 'You keep looking at shop windows.'],
    ['colton', 'Because my reflection keeps being late. Like it\'s deciding whether to copy me.'],
    ['zeroQ', 'You\'re late too. By about a hundred timelines.'],
    ['bryarRadio', 'Colton, that signal is you. Your exact frequency — wrong in every other way. And it just opened a door in the plaza.'],
    ['game', 'Rift gate detected. Destination: the Fractured Multiverse.'],
    ['isaiah', 'We\'re going through, aren\'t we.'],
    ['colton', 'He looked like me. After losing. I need to know what happened to him.'],
  ],
  gateTip: 'Walk up to the rift gate in the plaza and press G to step through.',
  arrive: [
    ['game', 'Warning: you are standing on pieces of timelines that no longer exist.'],
    ['isaiah', 'Don\'t look down. Seriously. There is no down.'],
    ['colton', 'Bus stop. Lamp posts. That\'s our street. Somebody\'s version of it.'],
    ['bryarRadio', 'Signal\'s weak in there. If you fall, the gate pulls you back to the last solid ground — it\'ll hurt. Don\'t fall.'],
  ],
  fallTip: 'Islands float over the void. Falling costs health and returns you to solid ground. Enemies that fall are gone for good — knock them off.',
  frozenArrive: [
    ['isaiah', 'Is that… us? Fighting?'],
    ['colton', 'A version of us. Stuck in the last second of a fight they didn\'t finish.'],
  ],
  wraithTip: 'Rewind Wraiths snap back to where they were three seconds ago and take back the health they lost there. Heavy attacks (hold K), launchers and spikes break their clock for a few seconds.',
  frozenClear: [
    ['bryarRadio', 'There\'s a stabiliser on that island — a Timeline Lock. Stand in it and it\'ll rewind the bridge west back into place. Things will try to stop you.'],
  ],
  lockTip: 'Stand inside the Timeline Lock circle (either hero counts). Enemies inside the circle slow it down; leaving lets it slip back.',
  lock1Done: [
    ['game', 'Timeline Lock stabilised. A bridge is phasing back into existence.'],
    ['isaiah', 'Phasing. As in, sometimes there and sometimes not there. Great.'],
  ],
  bridgeTip: 'Phasing bridges flicker out every few seconds — wait until one is solid, then cross. If you fall, you come back to the last island.',
  burnoutIntro: [
    ['burnout', 'Don\'t come closer. I can\'t turn it off. I never could turn it off.'],
    ['colton', 'You\'re stuck in Maximum Power. How long?'],
    ['burnout', 'Since the end of my world. Hit me before it hits you!'],
  ],
  burnoutDown: [
    ['burnout', 'It\'s… quiet. Finally.'],
    ['colton', 'That\'s what happens if I never let go of it.'],
    ['isaiah', 'Then you let go of it. Every time. That\'s why I\'m here.'],
  ],
  hollowIntro: [
    ['isaiah', 'Everyone on this island is grey. Like somebody turned the people down to zero.'],
    ['hollow', 'You first. Then I\'ll do it too.'],
    ['colton', 'He\'s copying everything I do.'],
  ],
  hollowDown: [
    ['hollow', 'I… only knew… what you taught me…'],
    ['colton', 'He\'s what\'s left when there\'s nothing of you but the fighting.'],
  ],
  riftIntro: [
    ['rift', 'Portals, portals, portals. Every door I opened took something with it.'],
    ['isaiah', 'He\'s everywhere at once — watch for the purple flash!'],
    ['rift', 'Which one of us is the real one? I stopped checking.'],
  ],
  riftDown: [
    ['rift', 'Close… the door… behind you…'],
    ['bryarRadio', 'Last lock\'s on that island. Stabilise it and the bridge to the centre comes back. Whatever is at the centre, it\'s been waiting for you.'],
  ],
  lock2Done: [
    ['game', 'Timeline Lock stabilised. Path to the Zero Point restored.'],
    ['isaiah', 'Last chance to go home and pretend we never saw any of this.'],
    ['colton', 'Can\'t. He saw me.'],
  ],
  zeroIntro: [
    ['zero', 'Every one of them was you. Every one of them lost something and kept going. I\'m what you are at the end of that.'],
    ['colton', 'You\'re the one from the plaza.'],
    ['zero', 'I\'m Colton at the Zero Point. The fragment didn\'t break here. I did.'],
    ['isaiah', 'Where was I? In your timeline. Where was I?'],
    ['zero', '…'],
    ['zero', 'Show me you\'re different. Or give me the fragments and I\'ll finish what they started.'],
  ],
  phase2: [
    ['zero', 'One timeline was never enough.'],
    ['game', 'Timeline split. The original is anchored to the Zero Point — follow the tether.'],
  ],
  phase3: [
    ['zero', 'You want to see Atomic Zero after it breaks? Look.'],
    ['isaiah', 'Colton, that stuff is getting into you — keep moving!'],
  ],
  phase3Restore: [['rayleeLight', 'You sealed my split. Let me return the favour.']],
  phase3Absorb: [['colton', 'I can feel her dark half. It wants to bite back.']],
  defeat: [
    ['zero', 'You\'re… different. You kept someone next to you.'],
    ['isaiah', 'He did. He still does.'],
    ['game', 'Corrupted fragment detected. Stability unknown.'],
  ],
  keep: [
    ['colton', 'I\'ll keep it. If it\'s part of me, I want to know what it does.'],
    ['isaiah', 'Then I\'m watching you. Every time you use it.'],
    ['zero', 'Good. Somebody should.'],
    ['bryarRadio', 'For the record, I hate this.'],
  ],
  give: [
    ['colton', 'Bryar. Can you lock this away somewhere it can\'t get to anyone?'],
    ['bryarRadio', 'Sealed box, three locks, and I\'m going to put a sign on it. Bring it home.'],
    ['zero', 'Smart. I never asked for help. Not once.'],
    ['isaiah', 'You could start now.'],
  ],
  outro: [
    ['zero', 'There are more of us out there. Timelines you haven\'t seen yet. Someone has been collecting them.'],
    ['colton', 'Then we find who.'],
    ['game', 'Timeline stability: thirty percent. And rising.'],
  ],
  complete: 'Chapter 3 complete.',
};
