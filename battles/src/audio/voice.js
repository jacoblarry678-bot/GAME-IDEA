/**
 * GAME VOICE: the in-world system announcer, read by the browser's built-in
 * speech synthesis when available and enabled. Character dialogue is shown as
 * subtitles with a short synthesized "voice blip" per character.
 */
export class Voice {
  constructor(settings) {
    this.settings = settings;
    this.ok = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';
    this.voice = null;
    if (this.ok) {
      const pickVoice = () => {
        const vs = speechSynthesis.getVoices();
        this.voice = vs.find((v) => /en-(US|GB)/i.test(v.lang) && /google|natural|daniel|samantha|zira|david/i.test(v.name)) || vs.find((v) => /^en/i.test(v.lang)) || null;
      };
      pickVoice();
      try { speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch { /* old browsers */ }
    }
  }
  say(text) {
    if (!this.ok || !this.settings.get('gameVoice')) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) u.voice = this.voice;
      u.rate = 0.92; u.pitch = 0.55; u.volume = Math.min(1, this.settings.get('masterVolume') * 1.1);
      speechSynthesis.speak(u);
    } catch { /* speech refused in this frame */ }
  }
  cancel() { if (this.ok) try { speechSynthesis.cancel(); } catch { /* ignore */ } }
}
