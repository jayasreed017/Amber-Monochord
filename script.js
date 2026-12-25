'use strict';
const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
const X0 = 110, X1 = 830, LEN = X1 - X0, STEP = 1 / 120, TOL = .006, GX = 920;

/* ---------- Level configuration ---------- */
// ratios [a,b] put the bridge at a/(a+b). links [from,to,factor] are gear couplings.
const LEVELS = [
  { name: 'The Fossilized Chamber', time: Infinity, ratios: [[1, 2]], start: [.7], y: [330], links: [] },
  { name: 'The Resin Collapse', time: 180, ratios: [[1, 2], [2, 3], [3, 1]], start: [.7, .75, .25], y: [200, 345, 490],
    links: [[0, 1, -.5], [1, 2, -.5], [2, 0, .25]] }
];
let state = 'start', level = 0, L, pos, pend, hard, sel, time, score, bank = 0, hazard, solvent;
let drops, spawn, drag = false, clock = 0, door = 0, audio;

function beep(f, d = .15) {
  try {
    audio = audio || new AudioContext(); audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + d);
  } catch (e) { /* sound is optional */ }
}
const say = m => { $('msg').textContent = m; };
const clamp = v => Math.min(.95, Math.max(.05, v));

/* ---------- Ratio calculation and validation ---------- */
const target = i => L.ratios[i][0] / (L.ratios[i][0] + L.ratios[i][1]);
const bridgeX = i => X0 + pos[i] * LEN;
const correct = i => Math.abs((bridgeX(i) - X0) / LEN - target(i)) <= TOL;
const solved = () => pos.every((_, i) => correct(i)) && pend.every(p => Math.abs(p) < .001);
const current = i => correct(i) ? L.ratios[i].join(':') : `1:${((X1 - bridgeX(i)) / (bridgeX(i) - X0)).toFixed(2)}`;

/* ---------- Game states ---------- */
function overlay(title, text, button) {
  $('title').textContent = title; $('text').textContent = text; $('go').textContent = button;
  $('overlay').className = ''; $('go').focus();
}
function load(n) {
  level = n; L = LEVELS[n];
  pos = [...L.start]; pend = pos.map(() => 0); hard = pos.map(() => 0);
  sel = hazard = door = 0; solvent = n ? 3 : 0; drops = []; spawn = 3; time = L.time; score = bank; drag = false;
  state = 'play'; $('overlay').className = 'hidden';
  say(n ? 'Gears are coupled: every move turns a neighbour.' : 'Drag the amber bridge. 1:2 means one part on the left and two on the right.');
  hud();
}
function intro(n) {
  state = n ? 'intro' : 'tutorial';
  if (n) overlay('Level 2: The Resin Collapse', 'Tune three strings at once: 1:2, 2:3 and 3:1. You have 180 seconds.\n\nMoving bridge 1 turns bridge 2 the opposite way by half. Bridge 2 does the same to 3. Bridge 3 pushes 1 the same way by a quarter.\n\nDodge resin: each hit adds 25 hazard and hardens the bridge. 100 ends the game. You have 3 solvent charges (E).', 'Enter the collapse');
  else overlay('Tutorial', 'A ratio compares the two sides of the bridge. For 1:2, cut the string into 3 equal parts and place the bridge after the first.\n\nDrag it, or use A / D. The gear turns as you move. When the string glows green, press Space.', 'Start level 1');
}
function fail(why) {
  state = 'over'; drag = false; beep(80, .8); hud();
  overlay('Game over', `${why}\nScore: ${score}`, 'Retry level');
}
function activate() {
  if (!solved()) {
    score = Math.max(0, score - 20); beep(110, .3);
    return say(`Not tuned: ${pos.filter((_, i) => correct(i)).length}/${pos.length} strings are correct. -20`);
  }
  score += pos.length * 500 + solvent * 100 + (level ? Math.ceil(time) * 5 : 0);
  state = 'opening'; drag = false; drops = []; say('Resonance! The amber chamber is opening.');
  [330, 440, 550, 660].forEach((f, i) => setTimeout(() => beep(f, .8), i * 150));
  hud();
}
function opened() {
  if (level === 0) { state = 'complete'; bank = score; overlay('Chamber unlocked', `The string sings at 1:2.\nScore: ${score}`, 'Continue'); }
  else { state = 'victory'; overlay('Victory', `All strings resonate and the gears are synchronized. The ancient chamber is yours.\nFinal score: ${score}`, 'Play again'); }
}
function pause() {
  if (state === 'play') { state = 'pause'; drag = false; overlay('Paused', 'The resin hangs still.', 'Resume'); }
  else if (state === 'pause') { state = 'play'; $('overlay').className = 'hidden'; }
}

/* ---------- Bridge movement and gear momentum transfer ---------- */
function move(i, to) {
  if (state !== 'play') return;
  if (hard[i] > 0) return say(`Bridge ${i + 1} is hardened for ${Math.ceil(hard[i])}s.`);
  const delta = clamp(to) - pos[i];
  if (!delta) return;
  pos[i] += delta;
  pend[i] = 0;
  for (const [a, b, k] of L.links) if (a === i) pend[b] += delta * k;
}
function snap(i, range) {
  if (!correct(i) && Math.abs(pos[i] - target(i)) > range) return;
  const was = Math.abs(pos[i] - target(i)) < 1e-6;
  move(i, target(i));
  if (!was && correct(i)) { beep(440 + i * 110, .6); say(`String ${i + 1} resonates at ${L.ratios[i].join(':')}.`); }
}
function nudge(i, dir) { move(i, pos[i] + dir * STEP); snap(i, TOL); beep(220, .04); hud(); }
function dissolve() {
  if (state !== 'play' || !solvent) return say('No solvent available.');
  solvent--; hard.fill(0); hazard = Math.max(0, hazard - 25); beep(700, .3); say('Solvent frees the bridges. Hazard -25.'); hud();
}

/* ---------- Update: momentum, resin and timer ---------- */
function update(dt) {
  pos.forEach((_, i) => {
    hard[i] = Math.max(0, hard[i] - dt);
    if (hard[i] || !pend[i]) return;
    const step = Math.sign(pend[i]) * Math.min(Math.abs(pend[i]), dt * .6);
    const next = clamp(pos[i] + step);
    pend[i] = next === pos[i] ? 0 : pend[i] - step;
    pos[i] = next;
  });
  if (!level) return hud();
  time = Math.max(0, time - dt);
  if (!time) return fail('The countdown reached zero.');
  if ((spawn -= dt) <= 0) {
    spawn = 1.6 + time / 180;
    const aim = Math.random() < .6 ? bridgeX(Math.floor(Math.random() * 3)) : X0 + Math.random() * LEN;
    drops.push({ x: aim, y: -30, v: 95 + (180 - time) * .3 });
  }
  for (const d of [...drops]) {
    d.y += d.v * dt;
    const i = L.y.findIndex((y, n) => Math.hypot(d.x - bridgeX(n), d.y - y) < 26);
    if (i >= 0) {
      hard[i] = 4; hazard += 25; beep(90, .4); say(`Resin struck bridge ${i + 1}. It is hardening.`);
      drops.splice(drops.indexOf(d), 1);
    } else if (d.y > 620) drops.splice(drops.indexOf(d), 1);
  }
  if (hazard >= 100) return fail('Hardening resin sealed the mechanism: hazard at maximum.');
  hud();
}
const set = (id, html) => { if ($(id).innerHTML !== html) $(id).innerHTML = html; };
function hud() {
  const ok = pos.filter((_, i) => correct(i)).length;
  set('hud', [`Level ${level + 1}`, `Score ${score}`, `Time ${level ? Math.ceil(time) + 's' : '∞'}`,
    `Progress ${ok}/${pos.length}`, `Gears ${solved() ? 'synchronized' : pend.some(p => Math.abs(p) > .001) ? 'turning' : 'out of tune'}`,
    ...(level ? [`Resin hazard ${hazard}/100`, `Solvent ${solvent}`] : [])].map(t => `<span>${t}</span>`).join(''));
  set('ratios', pos.map((p, i) => `<li class="${correct(i) ? 'ok' : 'no'}">${i === sel ? '▶ ' : ''}String ${i + 1}: target ${L.ratios[i].join(':')}, now ${current(i)}, at ${(p * 100).toFixed(1)}%</li>`).join(''));
  set('goal', `${L.name}: ${solved() ? 'press Space to activate the chamber.' : 'tune every string to its target ratio.'}`);
}

/* ---------- Rendering ---------- */
function circle(x, y, r, fill, stroke, w = 3) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke(); }
}
function text(s, x, y, size = 18, color = '#ffe9bd') {
  ctx.font = `bold ${size}px Georgia`; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
function path(points, color, w, fill) {
  ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  if (fill) { ctx.fillStyle = color; ctx.fill(); } else { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); }
}
function gear(x, y, angle, lit) {
  const pts = [];
  for (let t = 0; t <= 24; t++) {
    const a = angle + t * Math.PI / 12, r = t % 2 ? 34 : 43;
    pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  path(pts, '#a8702c', 0, true);
  circle(x, y, 22, '#3b220c', lit ? '#8fe36b' : '#e0a85a', 5);
  path([[x, y], [x + Math.cos(angle) * 20, y + Math.sin(angle) * 20]], '#ffd071', 4);
}
function draw() {
  const bg = ctx.createRadialGradient(500, 250, 50, 500, 300, 600);
  bg.addColorStop(0, '#4b2a0b'); bg.addColorStop(1, '#100803');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1000, 600);
  for (let i = 0; i < 14; i++) {
    const x = i * 78, h = 25 + (i * 47) % 55;
    path([[x - 25, 0], [x + 30, 0], [x + 3, h]], '#c96f0c55', 0, true);
    circle((i * 191) % 1000, 560 + (i * 23) % 40, 30 + i % 4 * 9, '#8a480830');
  }
  // chamber door slides apart
  ctx.fillStyle = '#ffd97a'; ctx.fillRect(420, 20, 160, 90);
  ctx.fillStyle = '#6b3d10'; ctx.fillRect(420, 20, 80 * (1 - door), 90); ctx.fillRect(580 - 80 * (1 - door), 20, 80 * (1 - door), 90);
  text(door > .9 ? 'OPEN' : 'CHAMBER', 500, 65, 16, door > .9 ? '#4a2606' : '#ffe9bd');
  pos.forEach((p, i) => {
    const y = L.y[i], x = bridgeX(i), ok = correct(i), color = ok ? '#a8f57a' : '#ffc247';
    if (!level) for (let n = 0; n <= 3; n++) path([[X0 + LEN * n / 3, y + 30], [X0 + LEN * n / 3, y + 45]], '#c99a5b', 2);
    for (const [a, b] of [[X0, x], [x, X1]]) {
      const pts = [];
      for (let k = 0; k <= 30; k++) {
        const u = k / 30, amp = ok ? 12 : 1.5;
        pts.push([a + (b - a) * u, y + Math.sin(u * Math.PI) * Math.sin(clock * (ok ? 22 : 7)) * amp]);
      }
      ctx.shadowColor = color; ctx.shadowBlur = ok ? 18 : 5; path(pts, color, 3); ctx.shadowBlur = 0;
    }
    if (ok) for (let r = 0; r < 3; r++) circle(x, y, 25 + (clock * 40 + r * 20) % 60, null, '#ffb02e55', 2);
    circle(X0, y, 12, '#b87932', '#ffe3a3'); circle(X1, y, 12, '#b87932', '#ffe3a3');
    path([[x, y - 24], [x + 20, y + 24], [x - 20, y + 24]], hard[i] ? '#8a3d06' : '#ff9d14', 0, true);
    path([[x, y - 24], [x + 20, y + 24], [x - 20, y + 24], [x, y - 24]], i === sel ? '#fff' : ok ? '#a8f57a' : '#d9573c', 3);
    text(i + 1, x, y + 8, 16, '#201000');
    text(L.ratios[i].join(':'), 50, y, 22);
    gear(GX, y, p * 18, ok);
  });
  L.links.forEach(([a, b, k], n) => {
    const x = n < 2 ? GX : 978, mid = (L.y[a] + L.y[b]) / 2;
    if (n < 2) path([[x, L.y[a] + 46], [x, L.y[b] - 46]], '#e0a85a', 5);
    else path([[GX + 40, L.y[a]], [x, L.y[a]], [x, L.y[b]], [GX + 40, L.y[b]]], '#e0a85a', 3);
    text(`${a + 1}→${b + 1} ×${k}`, n < 2 ? GX - 38 : 945, n < 2 ? mid : 130, 13);
  });
  for (const d of drops) {
    path([[d.x, 0], [d.x, d.y]], '#ff8a0033', 2);
    path([[d.x, d.y - 24], [d.x + 9, d.y], [d.x - 9, d.y]], '#ff7a00', 0, true); circle(d.x, d.y, 10, '#ff7a00', '#ffd071', 2);
  }
}

/* ---------- Input ---------- */
function point(e) {
  const r = canvas.getBoundingClientRect(), b = canvas.clientLeft || 0;
  return { x: (e.clientX - r.left - b) * 1000 / (r.width - 2 * b), y: (e.clientY - r.top - b) * 600 / (r.height - 2 * b) };
}
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  const p = point(e), i = L.y.findIndex(y => Math.abs(p.y - y) < 48);
  if (i < 0) return;
  if (Math.abs(p.x - bridgeX(i)) < 34) { sel = i; drag = true; canvas.setPointerCapture(e.pointerId); }
  else if (Math.abs(p.x - GX) < 45) { sel = i; nudge(i, p.x < GX ? -1 : 1); }
  hud();
});
canvas.addEventListener('pointermove', e => {
  if (drag && state === 'play') { move(sel, (point(e).x - X0) / LEN); hud(); }
});
canvas.addEventListener('pointerup', () => { if (drag && state === 'play') { snap(sel, .012); hud(); } drag = false; });
canvas.addEventListener('pointercancel', () => { drag = false; });
function press(k) {
  if (k === 'escape') return pause();
  if (k === 'r') { if (['play', 'pause', 'over'].includes(state)) load(level); return; }
  if (state !== 'play') return;
  if (k === 'a' || k === 'arrowleft') nudge(sel, -1);
  else if (k === 'd' || k === 'arrowright') nudge(sel, 1);
  else if (k === 's' || k === 'arrowdown') sel = (sel + 1) % pos.length;
  else if (k === 'w' || k === 'arrowup') sel = (sel + pos.length - 1) % pos.length;
  else if (k === 'e') dissolve();
  else if (k === ' ') activate();
  if (state === 'play') hud();
}
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (state === 'play' && (k === ' ' || k.startsWith('arrow'))) { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); }
  if (!(e.repeat && (k === ' ' || k === 'e'))) press(k);
});
document.querySelector('nav').addEventListener('click', e => { if (e.target.dataset.k) press(e.target.dataset.k); });
$('go').addEventListener('click', () => {
  if (state === 'pause') pause();
  else if (state === 'start') intro(0);
  else if (state === 'tutorial') load(0);
  else if (state === 'complete') intro(1);
  else if (state === 'intro') load(1);
  else if (state === 'over') load(level);
  else { bank = 0; intro(0); }
});

/* ---------- Animation loop ---------- */
let last = 0;
function loop(now) {
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
  if (state !== 'pause') clock += dt;
  if (state === 'play') update(dt);
  else if (state === 'opening') { door = Math.min(1, door + dt / 1.8); if (door === 1) opened(); }
  draw();
  requestAnimationFrame(loop);
}
load(0); state = 'start';
overlay('Amber Monochord', 'Ancient strings sleep in the fossilized caverns. Divide them in perfect ratios to open the amber chamber.', 'Start game');
requestAnimationFrame(loop);