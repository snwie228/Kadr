(async () => {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  stream.getVideoTracks().forEach(t => t.enabled = false);
  const audio = new AudioContext();
  const analyser = audio.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.5;
  audio.createMediaStreamSource(stream).connect(analyser);

  const data = new Uint8Array(analyser.frequencyBinCount);
  const flash = document.createElement('div');
  flash.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none';
  document.body.append(flash);

  let slow = 0, before = 0, power = 0, lastDrop = 0, enabled = true;
  addEventListener('keydown', e => {
    if (e.code === 'KeyB' && e.target.id !== 'cid') enabled = !enabled;
  });

  function frame(now) {
    analyser.getByteFrequencyData(data);
    const bass = data.slice(1, 7).reduce((a, b) => a + b, 0) / 6 / 255;

    const hit = Math.max(0, bass - slow - 0.06) * 4;
    power = Math.max(power * 0.85, Math.min(hit, 1));

    // Дроп: после затишья резко ударил сильный бас
    if (enabled && bass > 0.6 && bass > before * 1.5 && before > 0.02 && now - lastDrop > 8000) {
      lastDrop = now;
      flash.animate([{ opacity: 0.6 }, { opacity: 0 }], { duration: 600, easing: 'ease-out' });
    }
    slow += (bass - slow) * 0.03;
    before += (bass - before) * 0.01;

    const boost = now - lastDrop < 900 ? 24 * (1 - (now - lastDrop) / 900) : 0;
    const size = enabled ? power * 9 + boost : 0;
    const move = `${(Math.random() - 0.5) * size}px ${(Math.random() - 0.5) * size}px`;
    document.querySelector('main').style.translate = move;
    $('bg').style.translate = move;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})().catch(e => $('info').textContent = 'Нет доступа к звуку: ' + e.message);