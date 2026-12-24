// One Breath: the story. Each step is one async function, so scenes read top to bottom.
import { createWorld } from './world.js';
// Google Flow doctor clips. If a clip cannot play, the 3D doctor speaks the line instead.
// One code base, two pages: index.html = video doctor, 3d.html = 3D doctor (<body data-doctor="3d">).
const D3 = document.body.dataset.doctor === '3d', CLIPS = D3 ? { a: '', b: '', c: '' } : { a: 'clips/a.mp4', b: 'clips/b.mp4', c: 'clips/c.mp4' }; const clipBlobs = {};
// Caption times measured on the clips themselves (Whisper word times, 22 Dec).
const CLIPCUES = {
  a: [[.9, 'My patient uses his inhaler every day.'], [4.5, 'Still breathless.'], [6.5, 'So tell me…'], [8.5, 'So tell me… is it the medicine?']],
  b: [[0, 'How he uses it?'], [1.85, 'Hmm.'], [3.0, 'Honestly… I have never watched him do it.'], [6.6, 'Show me.']],
  c: [[0, 'This is useful.'], [2.0, 'I will show my patients.'], [4.6, 'Oh, and one patient had palpitations after his inhaler.']]
};
// Lip-sync for the 3D doctor: mouth shapes per word timed to his voice (lipsync/make_lips.py on the Sanjay voice, 22 Dec). o=open r=round w=wide p=pressed, 30 per second, 0-z.
const LIPS = {"a":{"fps":30,"o":"1249jnmf9644765556655556555543224444455555667777767888765455689cb7521000000000000000000000000000000000112333333444567766765655556778aba64210000000000000000001237a98789998434432100000000000000000123445555678afgf9988bb975311","r":"1122222211232359a644456ahha6432122222222222211111123532235885322110000000000000000000000000000000000000111222222222221112359853221111111110000000000000000001235ahlljb64222211000000000000000000000111222222222222211122211100","w":"0123579bggcchjiecdddddca77abba77acddeeeeeeffgilmljecchjjfcabghfddfe84211000000000000000000000000000011359bddeeeeeeddcb8765569gjifda8888984211000000000000000011353346aehgb9aghf8421100000000000011359bddeeeeddca99bghecbbb9532","p":"38nn831138nn83100000000000000000000000000000000000000012772100000000000000000000000000000000000000000000000000000000000126i62100000000000000000000000000000000000000000138nn83100000000000000000000000000000000126i62100000000"},"b":{"fps":30,"o":"136dikmmia7679987677655555444433333210000000000000000000000000000000000000000000000000000000000000000000001249immhhgd989ba96311000000000000000000001136ceejmkiijhb9997655667aikha654355534465544432110000000000000000000000000000000000001248ege8532244431100000000000000000","r":"00122346ahha6322347bkmkc7533222222111000000000000000000000000000000000000000000000000000000000000000000000112222222222111000000000000000000000000000001111122222111112359gmolda9bb643333458dlpplc7421100000000000000000000000000000000011258floppmd8532100000000000000000000","w":"11246666667cgkmmkheb767acddeeeeeddb953110000000000000000000000000000000000000000000000000000000000000000000113568999acddeiif85211000000000000000000112369ca98889acegkkjea643356789aa9bbb9aa9544589842110000000000000000000000000000000000011211111358fiif8531100000000000000","p":"000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000138nn83100000000000000000000000000000000000000000000001252101277210000000000126i621000000000000000000000000000000000000000000000000000138ptp83100000000000000000000"},"c":{"fps":30,"o":"012455556555666544569cb7321000000001237fhc8656779dd868deca7643566444333321100000000000000000000000012486421000000001125abb7668agec9644665679cefdba967ceb87433467777ahie86321000001136cfd754666665556655556888876431100000000000000000000","r":"0011122223357ckmkb74322100000000000011247bknmfdhjmmkc8533222232359964322110000000000000000000000011359gih953210000000112347ckmkc754334469a6432222223322211222222359964322110000000001111112346432222222222111124884211000000000000000000","w":"1359bcddedddca6569aa876421100000000112368a655766532223579bggcchjiecdddcb95311000000000000000000000000000000000000000113567985445678989ffcbbb9877765445665557bdgjkidb999aa853110001123578abccbacddeeeeeeefghkkhb7421100000000000000000000","p":"0000000000000000012521000000000000000000000000000138nn831138nn8310000000000000000000000000000000000000000000000000000000000000000138nn8310000000138no83238on8310000000000000000000000013898310000000000000000000000000000000000000000000"}};
const lip = (L, t) => { const f = Math.max(0, t) * L.fps, i = Math.min(L.o.length - 2, Math.floor(f)), k = Math.min(1, f - i), g = s => (parseInt(s[i], 36) * (1 - k) + parseInt(s[i + 1], 36) * k) / 35; return { o: g(L.o), r: g(L.r), w: g(L.w), p: g(L.p) }; };
const CLIPACTS = { c: [[6.9, () => fx.heart()]] };
const voURL = id => id[0] === 'n' ? `vo/z${id.slice(1)}.mp3` : `vo/s${id}.mp3`; // z = ElevenLabs Zara narration (new names so no old copy is reused)
const $ = i => document.getElementById(i), B = document.body, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const CUES = {
  // doctor voice: ElevenLabs v3 'Sanjay' (older Indian male), word times by Whisper, 22 Dec
  a: [7.36, [.1, 'My patient uses his inhaler every day.'], [3.44, 'Still breathless.'], [5.32, 'So tell me…'], [6.52, 'So tell me… is it the medicine?']],
  b: [8.88, [.1, 'How he uses it?'], [2.98, 'Hmm.'], [3.66, 'Honestly… I have never watched him do it.'], [7.84, 'Show me.']],
  c: [7.68, [.1, 'This is useful.'], [1.22, 'I will show my patients.'], [3.4, 'Oh, and one patient had palpitations after his inhaler.']],
  // ElevenLabs v3 narrator (Zara), word times measured with Whisper, 22 Dec
  n1: [11.6, [.1, 'Inside is a small canister, under pressure.'], [3.86, 'One press releases one measured dose.'], [7.66, 'The spray comes out fast.'], [9.58, 'So the breath must be ready for it.']],
  n2: [6.4, [.1, 'Press too early, and the spray hits the back of the throat.'], [3.78, 'Less of it reaches the lungs.']],
  n3: [5.92, [.1, 'Your turn.'], [.88, 'Tap to breathe in.'], [2.68, 'Just after the breath begins, press the inhaler.']],
  n4: [10.16, [.1, 'Right on time.'], [1.64, 'The medicine rides the breath,'], [3.58, 'branch after branch,'], [4.88, 'deep into the lungs.'], [7.26, 'Now hold it there.']],
  n5: [7.92, [.1, 'The doctor mentioned a side effect.'], [2.58, 'A safety report needs four facts.'], [5.52, 'Can you find them?']],
  n6: [9.76, [.62, 'The patient.'], [2.4, 'The medicine.'], [3.98, 'What happened.'], [4.6, 'And who told you.'], [7.32, 'Four facts, and the report can begin.']],
  n7: [9.52, [.1, 'Two minutes ago, the medicine was blamed.'], [4.02, 'Now the doctor knows what to check,'], [6.65, 'and a patient’s safety report is on its way.']]
};

// ---------- sound ----------
let ac, out, sound = true, room; const vo = new Audio(); vo.preload = 'auto'; let an, buf; const blobs = {};
function audioOn() {
  if (ac) { ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = sound ? 1 : 0; out.connect(ac.destination);
    // narration plays straight from the audio element (not through Web Audio), so it is heard even if a phone pauses the sound engine
    const n = noise(4); n.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 190; room = ac.createGain(); room.gain.value = 0; n.connect(f); f.connect(room); room.connect(out); n.start();
  } catch (e) { ac = null; }
}
let nb; function noise() { if (!nb) { nb = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = ac.createBufferSource(); s.buffer = nb; return s; }
function hiss(type, f0, f1, dur, vol, att = .01, q = .7) { if (!ac) return; const t = ac.currentTime, s = noise(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 2); s.stop(t + dur + .05); }
function tone(f0, f1, dur, vol, type = 'sine', at = 0, att = .008) { if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .05); }
const fx = {
  puff() { tone(1900, 700, .03, .16, 'square'); hiss('highpass', 3200, 5200, .55, .2, .012); }, whoosh() { hiss('bandpass', 260, 1300, 1.1, .16, .45); }, low() { tone(120, 42, .9, .5); },
  glass() { [1318, 2637, 3951].forEach((f, i) => tone(f, f * .995, .9 - i * .2, .1 / (i + 1))); }, rise() { [392, 494, 587, 740, 880, 1175].forEach((f, i) => tone(f, f, 1.8, .05, 'sine', i * .75, .25)); },
  inhale(d) { hiss('bandpass', 380, 950, d, .13, d * .45, 1.1); }, exhale(d) { hiss('bandpass', 700, 260, d, .09, d * .25, 1); }, no() { tone(220, 165, .28, .12, 'triangle'); }, seal() { fx.glass(); tone(98, 98, 1.6, .28, 'sine', 0, .02); [523, 659, 784].forEach((f, i) => tone(f, f, 1.6, .06, 'sine', .1 + i * .09, .03)); }, heart() { tone(62, 44, .16, .34); tone(56, 40, .15, .24, 'sine', .2); }
};
const amb = v => { wake(); if (room) room.gain.setTargetAtTime(v, ac.currentTime, .4); };
function wake() { if (ac && ac.state !== 'running') ac.resume().catch(() => { }); }
addEventListener('pointerdown', wake, true); addEventListener('touchend', wake, true);

// ---------- flow control: skipping or replaying cancels whatever is running ----------
let W, run = 0; class Stop extends Error { } const guard = my => { if (my !== run) throw new Stop(); };
const race = async p => { const my = run; const r = await p; guard(my); return r; };
const wait = s => race(W.tween(s, () => { }, t => t));
const click = (...els) => race(new Promise(res => { const f = e => { els.forEach(x => x.removeEventListener('click', f)); res(e.currentTarget); }; els.forEach(x => x.addEventListener('click', f)); }));
const show = id => { ['intro', 'ask', 'breath', 'end'].forEach(s => $(s).hidden = s !== id); B.classList.toggle('left', !!id && id !== 'intro'); W.shift(id && id !== 'intro' ? -1 : 0); };
const cap = t => { if ($('cap').textContent !== t) $('cap').textContent = t; };
function level() { if (!an || vo.paused) return 0; an.getByteTimeDomainData(buf); let s = 0; for (const x of buf) s += Math.abs(x - 128); return clamp(s / buf.length / 14); }
let said = 0; async function say(id, acts = []) {
  const [dur, ...lines] = CUES[id], my = run, me = ++said; let t0 = performance.now(), ok = false, done = 0;
  wake(); vo.muted = !sound; vo.volume = 1; vo.src = blobs[id] || voURL(id); vo.currentTime = 0; vo.play().then(() => ok = true).catch(() => { });
  await race(new Promise(res => {
    const off = W.tick(() => {
      if (me !== said) { off(); return res(); } // a newer line has taken over
      const el = (performance.now() - t0) / 1000, t = ok && !vo.error ? (vo.ended ? dur : vo.currentTime) : el; if (!ok && el < 1.2 && !vo.error) return;
      let c = ''; for (const l of lines) if (t >= l[0] - .05) c = l[1]; cap(c); while (done < acts.length && t >= acts[done][0]) acts[done++][1]();
      if (id.length === 1) { const L = LIPS[id]; if (L) { const m = lip(L, t + .04); W.mouth(m); W.talk(Math.min(1, m.o * 1.4)); } else W.talk(.3 * Math.abs(Math.sin(el * 9))); }
      if (t >= dur - .05 || el > dur + 6) { off(); while (done < acts.length) acts[done++][1](); W.talk(0); W.mouth(null); res(); }
    });
  })); guard(my); if (me === said) cap('');
}
async function doctor(id, acts) {
  amb(.05);
  if (!CLIPS[id]) { W.show('clinic'); return say(id, acts); }
  const v = $('clip'), my = run, lines = CLIPCUES[id], ca = (CLIPACTS[id] || []).slice(); v.src = clipBlobs[id] || CLIPS[id]; v.dataset.id = id; v.muted = !sound; try { await v.play(); } catch { v.hidden = true; W.show('clinic'); return say(id, acts); } v.hidden = false; W.show('clinic');
  const off = W.tick(() => { if (my !== run) { off(); return; } const k = v.currentTime; let c = ''; for (const l of lines) if (k >= l[0]) c = l[1]; cap(c); while (ca.length && k >= ca[0][0]) ca.shift()[1](); });
  await race(new Promise(r => { v.onended = v.onerror = r; })); off(); cap(''); wake();
}
// Video version: a real photo of the doctor covers the 3D clinic whenever no clip is on screen, so the 3D doctor can never be seen there.
function cover() { const s = $('still'), show = W.show; if (!s) return; W.show = n => { s.hidden = n !== 'clinic'; show(n); }; }
const noClip = () => { $('clip').hidden = true; $('clip').pause(); };
// After a Skip the clip is hidden: put the doctor's last real frame back before the clinic shows, so the 3D doctor never appears in the clip version.
async function still(id) {
  const v = $('clip'), my = run; if (!CLIPS[id] || (!v.hidden && v.dataset.id === id)) return;
  v.pause(); v.muted = true; v.src = clipBlobs[id] || CLIPS[id]; v.dataset.id = id;
  await new Promise(r => { if (v.readyState >= 1) return r(); v.onloadedmetadata = r; v.onerror = r; setTimeout(r, 2000); });
  v.currentTime = Math.max(0, (v.duration || 10) - .08); await new Promise(r => { v.onseeked = r; setTimeout(r, 1000); });
  if (my === run) v.hidden = false;
}

// ---------- labels pinned to 3D points ----------
const pins = []; function pin(text, obj, p, cls = 'lead', w = 70) { const d = document.createElement('div'); d.className = cls; const s = document.createElement('span'); s.textContent = text; d.append(s); d.style.setProperty('--w', w + 'px'); $('labels').append(d); const o = { d, obj, p, w: cls === 'mid' ? 0 : w + 9 }; pins.push(o); requestAnimationFrame(() => d.classList.add('on')); return o; }
const unpin = () => { pins.splice(0).forEach(o => { o.d.classList.remove('on'); setTimeout(() => o.d.remove(), 500); }); };
const pinTick = () => pins.forEach(o => { const [x, y] = W.project(o.obj, ...o.p); o.d.style.transform = `translate(${x + o.w}px,calc(${y}px - ${o.w ? '50%' : '0px'}))`; });

// ---------- questions ----------
const score = { ask: 0, breath: 0, report: 0 };
async function decide(q, opts, key) {
  show('ask'); $('q').textContent = q; $('fb').textContent = ''; $('fb').className = ''; $('next').hidden = true; $('opts').className = ''; let tries = 0;
  $('opts').replaceChildren(...opts.map(([t], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.dataset.i = i; return b; }));
  const bs = [...$('opts').children]; for (; ;) {
    const b = await click(...bs.filter(x => !x.disabled)), [, good, fb] = opts[b.dataset.i]; tries++; b.disabled = true; b.className = good ? 'yes' : 'no';
    feedback($('fb'), good, good ? 'Good choice.' : 'Not yet.', fb); if (good) { fx.glass(); bs.forEach(x => x.disabled = true); $('opts').classList.add('done'); break; } fx.no(); W.look(1); setTimeout(() => W.look(0), 1400);
  }
  score[key] = tries; $('next').hidden = false; $('next').focus({ preventScroll: true }); $('next').scrollIntoView({ block: 'nearest' }); await click($('next')); show('');
}
function feedback(el, good, head, txt) { el.className = good ? 'te' : 'am'; const b = document.createElement('b'); b.textContent = head; el.replaceChildren(b, txt); el.scrollIntoView({ block: 'nearest' }); }

// ---------- steps ----------
const v = (x, y, z) => new W.T.Vector3(x, y, z); const docCam = () => W.camTo(v(0, -.45, 8.4), v(0, -.85, 0), 0, 34);
let thr, both, lungsV;
const air = () => { W.show('airway'); W.noMed(); W.U.br.value = 0; W.U.dim.value = 1; W.inh2.S.press = 0; amb(.02); };
const press = async i => { fx.puff(); await W.to(i.S, 'press', 1, .09); W.to(i.S, 'press', 0, .5); };
const R = 86, arcAt = f => { const a = f * 2 * Math.PI; return `${100 + R * Math.cos(a)} ${100 + R * Math.sin(a)}`; };
const DUR = 3.8, Z = [.04, .46];
const STEPS = [
  async function open() {
    const S = W.inh.S; W.show('studio'); Object.assign(S, { ex: 0, glass: 0, press: 0, cap: 0 }); W.noMist(); W.face(-.55); W.spin(1); W.shift(-1, 1); W.camTo(v(0, .9, 11.5), v(.2, -.1, 0), 0, 34); show('intro'); W.shift(-1, 1); $('name').style.opacity = 0;
    await click($('start')); audioOn(); if (CLIPS.a) { const cv = $('clip'); cv.muted = true; cv.src = clipBlobs.a || CLIPS.a; cv.play().then(() => cv.pause()).catch(() => { }); } $('name').style.opacity = 1; show(''); fx.inhale(1.7); W.to(S, 'cap', 1, 1.5); await race(W.camTo(v(0, .3, 9.4), v(.1, -.1, 0), 1.7, 34)); fx.exhale(1.5); await wait(.8);
  },
  async function theQuestion() { docCam(); W.camTo(v(0, -.42, 7.5), v(0, -.8, 0), 9, 34); await doctor('a'); },
  async function decision1() { await race(still('a')); W.show('clinic'); await decide('“Is it the medicine?” What do you say?', [['Our clinical data is very strong, Doctor.', 0, 'You defended the product. The doctor asked about a patient.'], ['May I ask how he uses it?', 1, 'One question, and the doctor starts thinking.'], ['Shall we look at a stronger option?', 0, 'That is the doctor’s decision, and we don’t know the cause yet.']], 'ask'); if (!CLIPS.b) noClip(); },
  async function showMe() { docCam(); W.camTo(v(0, -.4, 7), v(0, -.75, 0), 8, 34); await doctor('b', [[2.9, () => W.look(1)], [3.9, () => W.look(0)]]); await wait(.4); },
  async function insideInhaler() {
    const S = W.inh.S, G = W.inh.G, g = W.inh; W.show('studio'); noClip(); amb(.015); Object.assign(S, { ex: 0, glass: 0, press: 0, cap: 1 }); W.noMist(); W.spin(0); W.face(-.42); W.camTo(v(0, .4, 9.6), v(.2, 0, 0), 0, 34); W.camTo(v(-.3, .8, 14.6), v(.4, .72, 0), 2.6, 34);
    const n = innerWidth < 600 ? 26 : 80;
    await say('n1', [[.3, () => { W.to(S, 'glass', 1, 1.3); W.to(S, 'ex', -.05, .35).then(() => { fx.whoosh(); W.to(S, 'ex', 1, 1.6); }); }], [1.25, () => pin('Canister', G.can, [.72, 1.7, 0], 'lead', n)], [4.5, () => pin('Metering valve', G.valve, [.53, .08, 0], 'lead', n)],
      [6.6, () => { unpin(); fx.whoosh(); W.to(S, 'ex', 0, 1.15); W.camTo(v(-.6, .1, 9.4), v(1.5, -.35, 0), 1.6, 34); }], [7.75, () => { press(g); W.spray(); pin('Nozzle', G.nozzle, [.3, -.1, .1], 'lead', n * .6 + 60).p = [.3, -.1, .1]; }], [9.6, () => { unpin(); pin('Mouthpiece', G.shell, [1.7, innerHeight < 480 ? -1.45 : -1.75, .3], 'lead', n * .5); }]]);
    await wait(.8); unpin();
  },
  async function theMistake() { air(); W.camTo(...both, 0); W.camTo(...thr, 2.2); await wait(1.5); await say('n2', [[.6, () => { press(W.inh2); W.fire('early'); W.M.speed = .5; }], [2.0, () => fx.low()], [3.6, () => W.camTo(...both, 2.6)]]); await wait(.9); },
  async function challenge() {
    air(); W.camTo(...both, 0); show('breath'); const U = W.U, ui = m => { $('in').disabled = $('press').disabled = m === 'off'; };
    $('zone').setAttribute('d', `M${arcAt(Z[0])} A${R} ${R} 0 0 1 ${arcAt(Z[1])}`); $('bfb').textContent = ''; $('again').hidden = $('showme').hidden = true; $('rt').textContent = 'Ready'; $('arc').style.strokeDasharray = '0 100'; ui('off');
    await say('n3', [[.88, () => $('in').classList.add('hot')], [2.68, () => { $('in').classList.remove('hot'); $('press').classList.add('hot'); }]]); $('press').classList.remove('hot'); let tries = 0, demo = false;
    for (; ;) {
      W.noMed(); W.M.speed = 1.15; if (U.br.value > .01) { fx.exhale(1); await race(W.to(U.br, 'value', 0, .9)); } ui('on'); $('in').classList.add('hot'); $('arc').style.strokeDasharray = '0 100'; $('rt').textContent = 'Ready'; $('bfb').className = ''; $('bfb').textContent = demo ? 'Watch the ring. The press comes just after the start.' : 'Press while the ring is in the bright part.';
      let res, p = 0, b = false; if (!demo) { const first = await click($('in'), $('press')); b = first === $('in'); } else { await wait(.8); b = true; } $('in').classList.remove('hot'); $('in').disabled = true;
      if (b) {
        fx.inhale(DUR); $('press').classList.add('hot'); $('rt').textContent = 'Breathing in'; const my = run; let at = null; const f = () => { if (at === null && p > 0) at = p; }; $('press').addEventListener('click', f);
        await new Promise(r => { const off = W.tick(dt => { if (my !== run) { off(); return r(); } p += dt / DUR; if (demo && at === null && p > .16) at = p; U.br.value = 1 - (1 - Math.min(1, p)) ** 1.7; $('arc').style.strokeDasharray = `${Math.min(1, p) * 100} 100`; if (at !== null || p >= 1) { off(); r(); } }); }); guard(my); $('press').removeEventListener('click', f); $('press').classList.remove('hot');
        res = at === null ? 'none' : at < Z[1] ? 'right' : 'late'; const go = W.tick(dt => { if (p < 1) { p += dt / DUR; U.br.value = 1 - (1 - Math.min(1, p)) ** 1.7; $('arc').style.strokeDasharray = `${Math.min(1, p) * 100} 100`; } else go(); });
      } else res = 'early';
      ui('off'); if (!demo) tries++; if (res !== 'none') { press(W.inh2); W.fire(res); W.M.speed = res === 'right' ? 1.5 : 1.0; }
      if (res === 'right') { U.lit.value = .8; $('rt').textContent = 'On time'; feedback($('bfb'), 1, 'Right on time.', 'The medicine is going with the breath.'); fx.glass(); score.breath = demo ? 9 : tries; await wait(1.9); break; }
      if (res !== 'none') setTimeout(() => fx.low(), 260); $('rt').textContent = { early: 'Too early', late: 'Too late', none: 'No press' }[res];
      if (res === 'early') W.camTo(...thr, 1.4); feedback($('bfb'), 0, { early: 'Too early.', late: 'Too late.', none: 'The breath ended.' }[res], { early: 'It stayed in the throat.', late: 'The breath was nearly over, so it stopped in the upper airways.', none: 'Press while you are still breathing in.' }[res]);
      await wait(1.6); $('again').hidden = false; $('showme').hidden = tries < 2; const c = await click($('again'), $('showme')); demo = c === $('showme'); $('again').hidden = $('showme').hidden = true; if (res === 'early') W.camTo(...both, 1.2);
    }
  },
  async function theRide() {
    air(); show(''); const U = W.U; U.br.value = 1; U.lit.value = 1; W.M.speed = 1.25; W.fire('right'); W.camTo(...both, 0); W.camTo(v(1.4, -.45, 1.6), v(-.1, -.7, 0), 1.6, 45);
    await say('n4', [[0, () => fx.rise()], [1.55, () => {
      W.rideOn(true); W.M.t = 1.4; W.M.speed = 1.02; W.tween(W.calm ? .1 : 5.35, t => W.ride(t), t => t < .5 ? 2 * t * t * .9 + t * .1 : 1 - (1 - t) * (1 - t) * 2 * .9 - (1 - t) * .1);
    }], [7.0, () => { W.rideOn(false); W.camTo(v(2.2, -3.2, 3.2), v(.3, -3.4, -.6), 0, 38); W.camTo(...lungsV, 3.2); }]]);
    // the silence
    B.classList.add('hold'); amb(0); W.M.speed = 0; show(''); W.tween(5, (_, u) => { U.dim.value = 1 + .5 * Math.sin(u * Math.PI); }, t => t); await wait(3.6); B.classList.remove('hold'); fx.exhale(2); W.to(U.br, 'value', 0, 2); await wait(1.4);
  },
  async function sideEffect() { docCam(); W.camTo(v(0, -.42, 7.3), v(0, -.8, 0), 9, 34); await doctor('c', [[3.4, () => W.look(1)], [4.4, () => W.look(0)], [5.05, () => fx.heart()]]); },
  async function decision2() { await race(still('c')); W.show('clinic'); await decide('“One patient had palpitations.” What do you say?', [['That is nothing to worry about, Doctor.', 0, 'That is medical advice, and the safety team never hears about it.'], ['It may be from something else.', 0, 'You don’t have to prove the cause. A suspicion is enough to report.'], ['Thank you, Doctor. May I note the details and report it?', 1, 'You listened, noted it and passed it on.']], 'report'); noClip(); },
  async function fourFacts() {
    W.show('report'); amb(.015); W.seal.v = 0; W.quads.forEach(q => q.userData.k = 0); W.camTo(v(0, .3, innerHeight < 480 ? 10.9 : 9.2), v(0, innerHeight < 480 ? .25 : 0, 0), 0, 36); show('ask'); $('q').textContent = 'Pick the four facts a safety report needs.'; $('fb').textContent = ''; $('fb').className = ''; $('next').hidden = true; $('opts').className = 'facts';
    const F = [['Patient (age or initials)', 'Patient'], ['Monthly sales', 0, 'This is about safety, not sales.'], ['Medicine', 'Medicine'], ['Patient’s photo', 0, 'Age or initials are enough.'], ['What happened', 'What\nhappened'], ['Who told you', 'Who\ntold you']];
    $('opts').replaceChildren(...F.map(([t], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.dataset.i = i; return b; })); say('n5').catch(() => { }); let n = 0; // taps count while the narrator is still talking
    while (n < 4) { const b = await click(...[...$('opts').children].filter(x => !x.disabled)), [, lab, why] = F[b.dataset.i]; b.disabled = true; b.className = lab ? 'yes' : 'no'; if (!lab) { fx.no(); feedback($('fb'), 0, 'Not needed.', why); continue; } const q = W.quads[n++]; $('fb').className = 'te'; $('fb').textContent = n < 4 ? `${n} of 4` : ''; W.to(q.userData, 'k', 1, .8, t => t).then(() => fx.glass()); const a = Math.PI / 4; setTimeout(() => { if (W.quads.includes(q)) pin(lab, q, [Math.cos(a) * 1.18, Math.sin(a) * 1.18, .25], 'mid'); }, 520); }
    await wait(1.1); show(''); fx.seal(); W.to(W.seal, 'v', 1, 1.2); W.camTo(v(0, .1, innerHeight < 480 ? 10 : 8), v(0, -.1, 0), 5, 36); await say('n6'); await wait(.4); unpin();
  },
  async function result() {
    const S = W.inh.S; W.show('studio'); amb(.015); Object.assign(S, { ex: 0, glass: 0, press: 0, cap: 1 }); W.noMist(); W.spin(1); W.face(-.6); W.camTo(v(0, .5, 9), v(.1, -.1, 0), 0, 34); W.camTo(v(0, .9, 11), v(.1, -.2, 0), 5, 34);
    const row = [['Asked first', score.ask], ['Timed the breath', score.breath], ['Reported it', score.report]], word = n => !n ? 'Skipped' : n > 8 ? 'With help' : n === 1 ? 'First try' : `${n} tries`, val = n => !n ? 0 : n > 8 ? 35 : [100, 70, 50][n - 1] || 40;
    $('skills').innerHTML = row.map(([t, n]) => `<p>${t}<span>${word(n)}</span><u style="--v:${val(n)}%"></u></p>`).join(''); $('you').textContent = row.map(([t, n]) => `${t}: ${word(n).toLowerCase()}`).join('. ') + '.'; $('by').hidden = false; show('end'); say('n7').catch(() => { });
    await click($('replay')); $('by').hidden = true; Object.assign(score, { ask: 0, breath: 0, report: 0 }); go(0);
  }
];
$('bars').innerHTML = [['Asked first', 15], ['Timed the breath', 9], ['Reported it', 18]].map(([t, n]) => `<div class="${n < 10 ? 'low' : ''}">${t}<u style="--v:${n / 21 * 100}%"></u><span>${n} of 21</span></div>`).join('');
let at = 0; async function go(i) {
  run++; const my = run; W.kill(); vo.pause(); noClip(); unpin(); cap(''); B.classList.remove('hold'); W.look(0); W.talk(0); W.mouth(null); W.tick(pinTick); show(''); $('sheet').hidden = true; $('by').hidden = true;
  try { for (; ; i = (i + 1) % STEPS.length) { guard(my); at = i; $('skip').style.visibility = i === 0 || i === STEPS.length - 1 ? 'hidden' : ''; $('dots').style.visibility = i === 0 ? 'hidden' : '';[...$('dots').children].forEach((d, k) => d.className = k < i ? 'on' : ''); await STEPS[i](); } } catch (e) { if (!(e instanceof Stop)) throw e; }
}
$('dots').innerHTML = '<i></i>'.repeat(STEPS.length - 1);
$('skip').onclick = () => go(at + 1);
$('snd').onclick = () => { sound = !sound; if (out) out.gain.value = sound ? 1 : 0; vo.muted = !sound; $('clip').muted = !sound; $('snd').textContent = sound ? 'Sound on' : 'Sound off'; $('snd').setAttribute('aria-pressed', sound); };
let backTo; const sheet = o => { $('sheet').hidden = !o; if (o) { backTo = document.activeElement; $('close').focus(); } else backTo?.focus(); };
$('mgr').onclick = () => sheet(true); $('close').onclick = () => sheet(false); $('sheet').onclick = e => { if (e.target === $('sheet')) sheet(false); }; addEventListener('keydown', e => { if (e.key === 'Escape') sheet(false); });
try {
  const ids = Object.keys(CUES); let n = 0; const wp = createWorld($('c'), p => { $('start').textContent = `Loading ${Math.round(p * 100)}%`; });
  await Promise.all([...ids.map(async id => { try { const r = await fetch(voURL(id), { cache: 'reload' }); if (r.ok) blobs[id] = URL.createObjectURL(await r.blob()); } catch { } }),
    ...Object.entries(CLIPS).filter(([, u]) => u).map(async ([k, u]) => { try { const r = await fetch(u); if (r.ok) clipBlobs[k] = URL.createObjectURL(await r.blob()); } catch { } })]);
  W = await wp; cover(); thr = [v(4.2, -.2, 6), v(.55, -.75, 0)]; both = [v(6.4, -1.0, 9.4), v(.45, -1.6, 0)]; lungsV = [v(5.4, -2.6, 7.6), v(0, -3.0, 0)]; go(0);
  $('start').textContent = 'Start'; $('start').disabled = false; window.__O = { W, go, STEPS, score };
} catch (e) { console.error(e); const net = /^net /.test(e.message); $('start').textContent = net ? 'Connection dropped. Tap to retry' : 'This device can’t show 3D'; if (net) { $('start').disabled = false; $('start').onclick = () => location.reload(); } }
