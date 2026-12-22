/* Bird songs for when the tea is ready. They are made with plain tones, so there are no recordings.
   A song is a list of notes: [start in seconds, length in seconds, [pitches in Hz it glides through], loudness 0-1].
   Each song lasts under 3.8 seconds, because the timer repeats it every 4 seconds. */
(function () {
  "use strict";
  // the same note several times, getting louder or softer
  const run = (at, times, gap, length, pitches, from = 1, to = from) => Array.from({ length:times }, (_, i) => [at + i * gap, length, pitches, from + (to - from) * i / Math.max(1, times - 1)]);
  const BIRDS = {
    blackbird: { name:"Blackbird", notes:() => [
      [0, .22, [1750, 1900, 1880], .8], [.27, .3, [2350, 2300, 2050], 1], [.62, .16, [1900, 2150], .8], [.82, .42, [2600, 2520, 2100, 1950], 1],
      [1.28, .07, [4200, 5200], .25], [1.37, .07, [5400, 4300], .25], [1.46, .09, [4600, 5600, 4400], .2],
      [2, .3, [2050, 2080, 1800], .9], [2.34, .18, [2250, 2500], .8], [2.56, .4, [2150, 2120, 1700], 1], [3.02, .07, [4500, 5400], .22], [3.11, .1, [5200, 4100], .2]] },
    robin: { name:"Robin", notes:() => [
      [0, .16, [4600, 5000, 4700], .6], [.2, .3, [3900, 3300, 2900], .9], ...run(.55, 6, .065, .05, [5200, 4300], .4, .7), [1, .35, [3100, 3600, 3300], .9],
      [1.42, .12, [5600, 6000], .4], [1.58, .4, [4400, 3700, 2800, 2600], .9], ...run(2.1, 5, .08, .06, [3400, 4300], .7, .4), [2.55, .45, [3900, 3850, 3000], .8]] },
    greattit: { name:"Great tit (“tea-cher, tea-cher”)", notes:() => [0, 1, 2, 3, 4].flatMap(i => [[i * .5, .13, [4500, 4650, 4500], .8], [i * .5 + .19, .2, [3450, 3500, 3400], 1]]) },
    nightingale: { name:"Nightingale", notes:() => [
      ...run(0, 5, .3, .24, [2500, 2450, 2300], .25, 1), ...run(1.55, 14, .055, .042, [3600, 2300], .9, .7), [2.36, .1, [4600, 5200], .5],
      ...run(2.6, 5, .13, .09, [1900, 2900, 2200], .8, 1), [3.28, .22, [3900, 3000], .7]] },
    cuckoo: { name:"Cuckoo", notes:() => [0, 1.25, 2.5].flatMap(at => [[at, .2, [690, 700, 685], 1], [at + .36, .38, [560, 565, 550], .9]]) }
  };

  /* Sings into an audio context and returns a function that stops it. */
  function sing(ctx, id) {
    const start = ctx.currentTime + .05, out = ctx.createGain(), echo = ctx.createDelay(1), wet = ctx.createGain(), playing = [];
    out.gain.value = .35; out.connect(ctx.destination);
    echo.delayTime.value = .13; wet.gain.value = .22; out.connect(echo); echo.connect(wet); wet.connect(ctx.destination); // a little garden echo
    for (const [at, length, pitches, loud] of BIRDS[id].notes()) for (const [times, part] of [[1, 1], [2, .12]]) { // the soft second tone makes it less like a beep
      const o = ctx.createOscillator(), g = ctx.createGain(), t = start + at, edge = Math.min(.03, length / 3);
      o.frequency.setValueCurveAtTime(Float32Array.from(pitches, p => p * times), t, length);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * part, t + edge);
      g.gain.setValueAtTime(loud * part, t + length - edge); g.gain.linearRampToValueAtTime(0, t + length);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + length + .01); playing.push(o);
    }
    return () => { for (const o of playing) o.stop(); out.disconnect(); wet.disconnect(); };
  }
  window.BIRDS = BIRDS; window.birdSing = sing;
})();
