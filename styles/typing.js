STYLES[0] = (line, text, step) => {
  line.className = 'typing';
  const random = (min, max) => min + Math.random() * (max - min);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const words = text.split(/\s+/);
  const base = Math.min(innerWidth, innerHeight);
  const next = { n: 0 };
  let big = Math.random() < 0.5;
  let side = pick([-1, 1]);
  let color = '';

  for (let i = 0; i < words.length;) {
    const count = Math.random() < 0.65 ? 1 : 2;
    const box = document.createElement('span');
    box.className = 'row';
    color = pick(['var(--c0)', 'var(--c1)', 'var(--c2)', 'var(--c3)'].filter(c => c !== color));
    box.style.color = color;
    box.style.fontSize = base * (big ? random(0.13, 0.19) : random(0.06, 0.1)) + 'px';
    box.style.transform = `rotate(${side * random(3, 8)}deg)`;
    addWords(box, words.slice(i, i + count), 'type', step * 2, next);
    line.append(box);

    const limit = innerWidth * 0.75;
    if (box.offsetWidth > limit) {
      box.style.fontSize = parseFloat(box.style.fontSize) * limit / box.offsetWidth + 'px';
    }
    i += count;
    big = !big;
    side = -side;
  }

  const height = innerHeight * 0.6;
  if (line.offsetHeight > height) {
    const scale = height / line.offsetHeight;
    for (const box of line.children) {
      box.style.fontSize = parseFloat(box.style.fontSize) * scale + 'px';
    }
  }
};