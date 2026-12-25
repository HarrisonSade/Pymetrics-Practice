chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type !== 'play') return;
  const ctx = new AudioContext();
  for (let i = 0; i < 6; i++) {
    const at = ctx.currentTime + i * 0.35;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = i % 2 ? 1175 : 880;
    gain.gain.setValueAtTime(0.4, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.3);
    if (i === 5) osc.onended = () => ctx.close();
  }
});
