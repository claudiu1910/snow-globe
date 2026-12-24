/* Every sound is made here in the browser, so there are no audio files to load. */
let ac, master, verb, noise, muted = false, loop, box, lastJingle = 0;
const rand = (a,b) => a + Math.random()*(b-a);

export function start(){
 try{
  /* lets iPhones play even with the silent switch on */
  if(navigator.audioSession) navigator.audioSession.type = 'playback';
  if(ac){ ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
 }catch{ ac = null; return; }
 master = ac.createGain(); master.gain.value = muted ? 0 : 1;
 const comp = ac.createDynamicsCompressor(); master.connect(comp).connect(ac.destination);
 /* a soft hall, built from decaying noise */
 const len = Math.floor(ac.sampleRate*2.8), ir = ac.createBuffer(2, len, ac.sampleRate);
 for(let c=0;c<2;c++){ const d = ir.getChannelData(c); for(let i=0;i<len;i++) d[i] = (Math.random()*2-1)*(1-i/len)**3; }
 verb = ac.createConvolver(); verb.buffer = ir;
 const wet = ac.createGain(); wet.gain.value = .32; verb.connect(wet).connect(master);
 noise = ac.createBuffer(1, ac.sampleRate*2, ac.sampleRate);
 const n = noise.getChannelData(0); for(let i=0;i<n.length;i++) n[i] = Math.random()*2-1;
 ambience();
 ac.resume();
}

function filtered(type, freq, q, when, dur, peak, attack=.02){
 const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
 s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
 g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(peak, when+attack); g.gain.exponentialRampToValueAtTime(.0001, when+dur);
 s.connect(f).connect(g).connect(master); s.start(when, Math.random()); s.stop(when+dur+.05);
 return f;
}
function tone(freq, when, peak, dur, out){
 const o = ac.createOscillator(), g = ac.createGain();
 o.frequency.value = freq; g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(peak, when+.006); g.gain.exponentialRampToValueAtTime(.0001, when+dur);
 o.connect(g); g.connect(out || master); g.connect(verb); o.start(when); o.stop(when+dur+.05);
}

/* wind behind the window and a fire somewhere in the room */
function ambience(){
 const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
 s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .8; g.gain.value = .035;
 lfo.frequency.value = .09; depth.gain.value = 190; lfo.connect(depth).connect(f.frequency);
 s.connect(f).connect(g).connect(master); s.start(); lfo.start();
 setInterval(()=>{ if(ac.state!=='running' || document.hidden) return; for(let i=0;i<4;i++) if(Math.random()<.5) filtered('highpass', rand(900,2600), 1, ac.currentTime+rand(0,.4), rand(.012,.05), rand(.015,.06), .001); }, 420);
}

export function jingle(strength){
 if(!ac || ac.currentTime-lastJingle<.11) return;
 lastJingle = ac.currentTime;
 const t = ac.currentTime, v = .018 + strength*.03;
 for(let i=0;i<4;i++){ const at = t+rand(0,.07); tone(rand(2300,5200), at, v*rand(.5,1), rand(.12,.3)); }
 filtered('highpass', 6500, 1, t, .12, v*1.4, .004);
 /* the water moving in the glass */
 const f = filtered('lowpass', 260, 3, t, .45, .05+strength*.07, .08);
 f.frequency.linearRampToValueAtTime(900+strength*600, t+.18); f.frequency.linearRampToValueAtTime(240, t+.45);
}
export function chime(){
 if(!ac) return;
 [0,4,7,12,16,19].forEach((s,i)=>tone(784*2**(s/12), ac.currentTime+i*.085, .05, 1.8));
}
export function bell(){
 if(!ac) return;
 for(const at of [0,1.5]) [[1,.11,4],[2,.06,3],[2.4,.05,2.4],[3,.025,1.8],[4.2,.018,1.2]].forEach(([m,v,d])=>tone(294*m, ac.currentTime+at, v, d));
}
export function whoosh(){
 if(!ac) return;
 const f = filtered('bandpass', 200, 1.2, ac.currentTime, 2.6, .28, 1.4);
 f.frequency.exponentialRampToValueAtTime(3200, ac.currentTime+1.5);
 f.frequency.exponentialRampToValueAtTime(300, ac.currentTime+2.6);
 setTimeout(chime, 1500);
}

/* Silent Night ("Noapte de vis") as a music box: [note, beats] */
const MELODY = 'G4:1.5 A4:.5 G4 E4:3 G4:1.5 A4:.5 G4 E4:3 D5:2 D5 B4:3 C5:2 C5 G4:3 A4:2 A4 C5:1.5 B4:.5 A4 G4:1.5 A4:.5 G4 E4:3 A4:2 A4 C5:1.5 B4:.5 A4 G4:1.5 A4:.5 G4 E4:3 D5:2 D5 F5:1.5 D5:.5 B4 C5:3 E5:3 C5 G4 E4 G4:1.5 F4:.5 D4 C4:6';
const CHORDS = 'C C C C G G C C F F C C F F C C G G C C C G C C'.split(' ');
const ARP = {C:['C3','G3','E4'], G:['G2','D3','B3'], F:['F3','C4','A4']};
const hz = n => 440*2**(({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[n[0]]-9)/12 + (+n[1]-4));
export function music(){
 if(!ac || box) return;
 box = ac.createGain(); box.gain.value = 1; box.connect(master);
 const beat = .52, out = box;
 const round = () => {
  const t0 = ac.currentTime + .15; let t = t0;
  for(const tok of MELODY.split(' ')){
   const [n,d=1] = tok.split(':'), f = hz(n)*2;
   tone(f, t, .085, 2.2, out); tone(f*3, t, .012, .8, out); tone(f*4.17, t, .007, .3, out);
   t += d*beat;
  }
  CHORDS.forEach((c,bar)=>ARP[c].forEach((n,i)=>tone(hz(n)*2, t0+(bar*3+i)*beat, .026, 1.6, out)));
  loop = setTimeout(round, (CHORDS.length*3*beat+2)*1000);
 };
 round();
}
export function musicStop(){
 clearTimeout(loop);
 if(box){ const b = box; b.gain.setTargetAtTime(0, ac.currentTime, .15); setTimeout(()=>b.disconnect(), 900); box = null; }
}
export function toggle(){ muted = !muted; if(master) master.gain.value = muted ? 0 : 1; return muted; }
document.addEventListener('visibilitychange', ()=>{ if(ac) document.hidden ? ac.suspend() : ac.resume(); });
