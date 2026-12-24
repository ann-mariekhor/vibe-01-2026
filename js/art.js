// All drawing. Everything is drawn in code, so it looks the same on every phone.
(function (root) {
  'use strict';

  const PRESENT_COLOURS = [
    ['#d63a48', '#ffe08a'],
    ['#2f9e6e', '#fff3df'],
    ['#f2a93b', '#b3283a'],
    ['#7d5cc6', '#ffe08a'],
  ];

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function circle(c, x, y, r, fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  function present(c, colour = 0, _time, [box, ribbon] = PRESENT_COLOURS[colour % PRESENT_COLOURS.length]) {
    c.fillStyle = box;
    roundRect(c, -17, -9, 34, 27, 3); c.fill();
    c.fillStyle = 'rgba(0,0,0,.14)';
    c.fillRect(-17, -2, 34, 3);
    c.fillStyle = box;
    roundRect(c, -20, -12, 40, 11, 3); c.fill();
    c.fillStyle = ribbon;
    c.fillRect(-4, -12, 8, 30);
    c.strokeStyle = ribbon;
    c.lineWidth = 4;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(side * 7, -17, 7, 4, side * -0.5, 0, Math.PI * 2);
      c.stroke();
    }
  }

  // Jagged, dark and pale-rimmed: different from a present in shape as well as colour.
  function coal(c) {
    c.beginPath();
    [[-18, 4], [-13, -11], [-2, -17], [11, -13], [19, -1], [14, 13], [0, 17], [-13, 14]]
      .forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.lineJoin = 'round';
    c.lineWidth = 5;
    c.strokeStyle = 'rgba(255,250,243,.85)';
    c.stroke();
    c.fillStyle = '#22242c';
    c.fill();
    c.fillStyle = '#4b505e';
    c.beginPath(); c.moveTo(-11, -8); c.lineTo(-2, -14); c.lineTo(3, -4); c.lineTo(-7, 1); c.closePath(); c.fill();
    c.fillStyle = '#363a46';
    c.beginPath(); c.moveTo(5, -2); c.lineTo(14, -2); c.lineTo(10, 9); c.lineTo(1, 7); c.closePath(); c.fill();
  }

  function star(c, x, y, size) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 ? size * 0.24 : size;
      c.lineTo(x + r * Math.sin(a), y - r * Math.cos(a));
    }
    c.closePath();
    c.stroke();
    c.fill();
  }

  // Star glints that twinkle on, around and trailing behind the snowflake: x, y, size.
  const GLINTS = [
    [-21, -12, 13], [17, 15, 12], [2, -2, 10], [27, -13, 14], [-25, 17, 12], [5, 30, 10],
    [-9, -37, 13], [13, -46, 11], [-15, -59, 10], [7, -70, 9], [-3, -84, 7],
  ];
  function sparkle(c, time) {
    c.save();
    c.lineJoin = 'round';
    c.lineWidth = 2.5;
    c.strokeStyle = '#3f8ddb';
    c.fillStyle = '#ffffff';
    GLINTS.forEach(([x, y, size], i) => {
      // Each glint brightens and fades about 1.3 times a second, at its own moment.
      const bright = 0.5 + 0.5 * Math.sin(time * 8 + i * 2.4);
      c.globalAlpha = Math.min(1, bright * 1.5);
      star(c, x, y, size * (0.35 + 0.65 * bright));
    });
    c.restore();
  }
  function glow(c, time) {
    const r = 46 + 5 * Math.sin(time * 6);
    const light = c.createRadialGradient(0, 0, 6, 0, 0, r);
    light.addColorStop(0, 'rgba(225,245,255,.85)');
    light.addColorStop(0.5, 'rgba(170,220,255,.4)');
    light.addColorStop(1, 'rgba(170,220,255,0)');
    circle(c, 0, 0, r, light);
  }

  // Bigger than the background snow, with a dark edge so it shows against the pale horizon.
  // Pass a time in seconds to make it glow and sparkle; without one it is a plain icon.
  function snowflake(c, _colour, time = null) {
    if (time !== null) glow(c, time);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const [colour, width] of [['#1f5fa8', 9], ['#eafaff', 4]]) {
      c.strokeStyle = colour;
      c.lineWidth = width;
      c.beginPath();
      for (let arm = 0; arm < 6; arm++) {
        const point = (along, side) => {
          const a = (arm * Math.PI) / 3;
          return [along * Math.sin(a) + side * Math.cos(a), -along * Math.cos(a) + side * Math.sin(a)];
        };
        c.moveTo(0, 0); c.lineTo(...point(22, 0));
        c.moveTo(...point(18, -7)); c.lineTo(...point(12, 0)); c.lineTo(...point(18, 7));
      }
      c.stroke();
    }
    if (time !== null) sparkle(c, time);
  }

  // Bigger than the other presents, glowing, with a dark edge and twinkling corners.
  function golden(c, _colour, time = 0) {
    const r = 40 + 4 * Math.sin(time * 6);
    const light = c.createRadialGradient(0, 0, 8, 0, 0, r);
    light.addColorStop(0, 'rgba(255,240,170,.95)');
    light.addColorStop(1, 'rgba(255,220,110,0)');
    circle(c, 0, 0, r, light);
    c.save();
    c.scale(1.2, 1.2);
    c.strokeStyle = '#6b4100';
    c.lineWidth = 4;
    roundRect(c, -20, -12, 40, 30, 3); c.stroke();
    present(c, 0, time, ['#ffc21a', '#fffaf3']);
    c.restore();
    c.lineJoin = 'round';
    c.lineWidth = 2;
    c.strokeStyle = '#6b4100';
    c.fillStyle = '#ffffff';
    [[-24, -14, 11], [24, 6, 12], [-14, 22, 9]].forEach(([x, y, size], i) => {
      star(c, x, y, size * (0.55 + 0.45 * Math.sin(time * 8 + i * 2.4)));
    });
  }

  // Origin is the top edge of the sleigh, where items land.
  function sleigh(c) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // Sack
    c.fillStyle = '#a8743f';
    c.beginPath();
    c.moveTo(-46, 12); c.bezierCurveTo(-54, -12, -42, -24, -34, -24);
    c.lineTo(-14, -24); c.bezierCurveTo(-4, -22, 0, -8, -4, 12);
    c.closePath(); c.fill();
    c.strokeStyle = '#7d5227'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(-35, -20); c.lineTo(-13, -20); c.stroke();
    // Santa
    c.fillStyle = '#c22f3d';
    c.beginPath(); c.ellipse(19, 4, 18, 20, 0, 0, Math.PI * 2); c.fill();
    circle(c, 20, -21, 12, '#f3c7a4');
    c.fillStyle = '#fffaf3';
    c.beginPath(); c.moveTo(7, -20); c.quadraticCurveTo(20, -12, 33, -20);
    c.quadraticCurveTo(34, 0, 20, 2); c.quadraticCurveTo(6, 0, 7, -20); c.fill();
    circle(c, 20, -18, 3, '#e08a74');
    circle(c, 15.5, -23, 1.7, '#1d2b45');
    circle(c, 24.5, -23, 1.7, '#1d2b45');
    c.fillStyle = '#c22f3d';
    c.beginPath(); c.moveTo(8, -29); c.quadraticCurveTo(14, -50, 0, -46);
    c.quadraticCurveTo(22, -60, 32, -29); c.closePath(); c.fill();
    c.fillStyle = '#fffaf3';
    roundRect(c, 5, -33, 30, 8, 4); c.fill();
    circle(c, 0, -45, 5, '#fffaf3');
    // Runners
    c.strokeStyle = '#f0b93f'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-28, 32); c.lineTo(-28, 44); c.moveTo(24, 32); c.lineTo(24, 44);
    c.moveTo(-50, 44); c.lineTo(42, 44); c.quadraticCurveTo(62, 44, 60, 28); c.stroke();
    // Body
    c.fillStyle = '#d63a48';
    c.beginPath();
    c.moveTo(-56, -4); c.bezierCurveTo(-58, 20, -48, 34, -28, 34);
    c.lineTo(28, 34); c.bezierCurveTo(50, 34, 58, 12, 50, -10);
    c.bezierCurveTo(46, 4, 36, 8, 20, 8); c.lineTo(-30, 8); c.bezierCurveTo(-44, 8, -50, 4, -56, -4);
    c.closePath(); c.fill();
    c.strokeStyle = '#f0b93f'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(-56, -4); c.bezierCurveTo(-50, 4, -44, 8, -30, 8);
    c.lineTo(20, 8); c.bezierCurveTo(36, 8, 46, 4, 50, -10); c.stroke();
  }

  function pine(c, x, y, s, fill) {
    c.fillStyle = fill;
    c.beginPath();
    for (const [w, top, base] of [[13, -52, -28], [18, -38, -12], [23, -22, 6]]) {
      c.moveTo(x, y + top * s); c.lineTo(x + w * s, y + base * s); c.lineTo(x - w * s, y + base * s); c.closePath();
    }
    c.fill();
  }
  function house(c, x, y, s) {
    c.fillStyle = '#5a4a63'; c.fillRect(x - 20 * s, y - 24 * s, 40 * s, 30 * s);
    c.fillStyle = '#ffd76a';
    c.fillRect(x - 12 * s, y - 16 * s, 8 * s, 10 * s); c.fillRect(x + 4 * s, y - 16 * s, 8 * s, 10 * s);
    c.fillStyle = '#5a4a63'; c.fillRect(x + 8 * s, y - 50 * s, 7 * s, 20 * s);
    c.fillStyle = '#fffaf3';
    c.beginPath(); c.moveTo(x - 27 * s, y - 22 * s); c.lineTo(x, y - 46 * s); c.lineTo(x + 27 * s, y - 22 * s); c.closePath(); c.fill();
  }

  // Drawn once per screen size, then reused every frame.
  function background(c, w, h, golden = false) {
    const sky = c.createLinearGradient(0, 0, 0, h);
    const colours = golden ? ['#2b1f52', '#8a4f8f', '#ffbe6b'] : ['#24406f', '#6f93bd', '#f1cdb9'];
    [0, 0.55, 0.86].forEach((at, i) => sky.addColorStop(at, colours[i]));
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);

    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 45; i++) {
      c.globalAlpha = 0.25 + rnd() * 0.6;
      circle(c, rnd() * w, rnd() * h * 0.42, 0.6 + rnd() * 1.1, '#fffaf3');
    }
    c.globalAlpha = 1;
    circle(c, w * 0.8, h * 0.2, 26, '#fff1cf');

    c.fillStyle = '#b9c9e2';
    c.beginPath(); c.moveTo(0, h * 0.9);
    c.quadraticCurveTo(w * 0.25, h * 0.83, w * 0.55, h * 0.9);
    c.quadraticCurveTo(w * 0.8, h * 0.94, w, h * 0.86);
    c.lineTo(w, h); c.lineTo(0, h); c.fill();
    pine(c, w * 0.1, h * 0.885, 0.8, '#47698a');
    pine(c, w * 0.2, h * 0.875, 1, '#3b5c7d');
    house(c, w * 0.42, h * 0.89, 0.9);
    pine(c, w * 0.9, h * 0.89, 1.05, '#3b5c7d');
    house(c, w * 0.72, h * 0.915, 0.75);
    c.fillStyle = '#fffaf3';
    c.beginPath(); c.moveTo(0, h * 0.93);
    c.quadraticCurveTo(w * 0.35, h * 0.89, w * 0.65, h * 0.94);
    c.quadraticCurveTo(w * 0.85, h * 0.965, w, h * 0.93);
    c.lineTo(w, h); c.lineTo(0, h); c.fill();
  }

  root.Art = { present, coal, snowflake, golden, sleigh, background, circle, PRESENT_COLOURS };
})(this);
