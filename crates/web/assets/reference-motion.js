/* The wallpaper never moves. This small canvas draws only scene-specific atmosphere. */
(() => {
  "use strict";
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const tau = 2 * Math.PI;
  const wave = (t, rate, phase = 0) => Math.sin(t * rate + phase);
  const frac = n => n - Math.floor(n);
  const rand = (i, salt = 0) => frac(Math.sin((i + 1) * 37.716 + salt * 13.167) * 42751.293);
  const pulse = p => Math.sin(Math.PI * p) ** 1.3;
  const rgb = (c, a) => "rgba(" + c + "," + Math.max(0, Math.min(1, a)) + ")";

  function haze(c, x, y, rx, ry, col, a) {
    if (a < .002) return;
    c.save(); c.translate(x, y); c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, rgb(col, a)); g.addColorStop(.5, rgb(col, a * .44));
    g.addColorStop(1, rgb(col, 0));
    c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  }

  function ribbon(c, t, y, ry, col, strength, start, end, count = 5) {
    for (let i = 0; i < count; i++) {
      const p = frac(t * (.055 + rand(i) * .042) + i / count);
      const x = start + (end - start) * p;
      haze(c, x, y + wave(t, .28, i) * 14 + (rand(i, 7) - .5) * ry,
        104 + rand(i, 2) * 117, ry * (.72 + rand(i, 3) * .56), col, strength * pulse(p));
    }
  }

  function line(c, x, y, dx, dy, width, col, a) {
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx, y + dy);
    c.lineWidth = width; c.strokeStyle = rgb(col, a); c.stroke();
  }

  function leaf(c, x, y, size, angle, color, alpha) {
    c.save(); c.translate(x, y); c.rotate(angle); c.fillStyle = rgb(color, alpha);
    c.beginPath(); c.moveTo(-size, 0); c.quadraticCurveTo(0, -size * .7, size, 0);
    c.quadraticCurveTo(0, size * .8, -size, 0); c.fill(); c.restore();
  }

  const effects = {
    "forest-waterfall"(c, t) {
      // Follow the actual cascade and keep every effect left of the figures.
      c.save(); c.beginPath(); c.moveTo(201, 203); c.lineTo(216, 201); c.lineTo(224, 250);
      c.lineTo(234, 301); c.lineTo(250, 340); c.lineTo(227, 346); c.lineTo(217, 320);
      c.lineTo(208, 276); c.closePath(); c.clip();
      for (let i = 0; i < 29; i++) {
        const p = frac(t * (.43 + rand(i, 6) * .28) + rand(i));
        line(c, 199 + rand(i, 3) * 21 + p * 26, 198 + p * 149, .5 + p * 2.8, 12 + rand(i, 4) * 36,
          1.1 + rand(i, 1) * 2.5, "231,255,252", .28 + rand(i, 5) * .59);
      }
      c.restore();
      for (let i = 0; i < 7; i++) {
        const p = frac(t * (.12 + rand(i, 7) * .07) + i / 7);
        haze(c, 224 + p * 91 + wave(t,.68,i) * 9, 343 - p * 22,
          22 + 43 * p, 10 + 16 * p, "215,247,231", .48 * pulse(p));
        c.beginPath(); c.ellipse(238 + p * 13, 346 + p * 3, 4 + p * 19, 1 + p * 4, 0, 0, tau);
        c.lineWidth = 1.1; c.strokeStyle = rgb("221,251,239", .34 * pulse(p)); c.stroke();
      }
    },
    dandelion(c, t) {
      for (let i = 0; i < 27; i++) {
        const p = frac(t * (.093 + rand(i, 5) * .050) + rand(i));
        const x = 746 - p * (640 + rand(i, 2) * 145);
        const y = 161 + (rand(i, 6) - .48) * 95 - p * 110 + wave(t, 1.08, i) * 20;
        const a = pulse(p) * (.66 + rand(i, 2) * .34);
        c.save(); c.translate(x, y); c.rotate(-.4 + wave(t, 1.4, i) * .42);
        for (let j = -2; j <= 2; j++) {
          line(c, .4, .6, j * 3.0, -7 - rand(i, j) * 4, 2.3, "91,65,103", a * .52);
          line(c, 0, 0, j * 3.0, -7 - rand(i, j) * 4, 1.35, "255,251,230", a);
        }
        line(c, 0, 0, 2.9, 8.5, 1.5, "245,215,177", a); c.restore();
      }
    },
    "snowy-mountains"(c, t) {
      ribbon(c, t, 385, 31, "190,216,245", .43, -155, 1150, 6);
      ribbon(c, -t * .88, 288, 22, "232,243,255", .32, -160, 910, 5);
      ribbon(c, t * .76, 440, 21, "128,164,200", .2, -180, 1120, 4);
    },
    "misty-forest"(c, t) {
      ribbon(c, t, 305, 46, "255,233,202", .45, -180, 1180, 6);
      ribbon(c, -t * .84, 222, 27, "255,239,217", .35, -140, 1190, 6);
      ribbon(c, t * .57, 392, 31, "242,213,187", .33, -170, 1180, 5);
    },
    "comet-night"(c, t) {
      const trails = [[285,315,641,265],[385,273,525,214],[560,185,430,146]];
      trails.forEach(([x, y, dx, dy], i) => {
        const p = frac(t * (.20 + i * .031) + i * .302);
        const yy = y - dy * p + Math.sin(p * Math.PI) * (30 - i * 7);
        const xx = x + dx * p, a = pulse(p);
        line(c, xx, yy, -48 - i * 9, 19 - i * 2, 3.4, i === 2 ? "255,180,246" : "167,230,255", a * .95);
        line(c, xx, yy, -17, 7, 1.7, "255,253,249", a);
        haze(c, xx, yy, 55, 16, "146,215,255", a * .72);
      });
      for (let i = 0; i < 22; i++) {
        haze(c, 60 + rand(i, 2) * 890, 28 + rand(i, 5) * 269, 3.6, 4.3, "199,218,255",
          .83 * Math.max(0, wave(t, 1.2 + rand(i), i)) ** 3);
      }
    },
    "autumn-overlook"(c, t) {
      for (let i = 0; i < 26; i++) {
        const p = frac(t * (.092 + rand(i, 9) * .063) + rand(i));
        const right = i % 3 === 0;
        const x = (right ? 620 : 60) + p * (right ? 370 : 470) + wave(t, 1.13, i) * 14;
        const y = (right ? 84 : 170) + rand(i, 2) * 155 + p * 120 + wave(t, .8, i + 5) * 24;
        const size = 3.5 + rand(i, 3) * 6, angle = wave(t, 2.1, i) * 2.4;
        leaf(c, x + 1, y + 1, size + 1, angle, "79,39,42", pulse(p) * .6);
        leaf(c, x, y, size, angle, i % 2 ? "255,174,73" : "220,87,55", pulse(p) * .98);
      }
      for (let i = 0; i < 10; i++) {
        const p = frac(t * (.11 + rand(i, 4) * .06) + i / 10);
        const x = 250 + p * 299, y = 104 + rand(i, 12) * 51 + 25 * p + wave(t, 1.3, i) * 12;
        const a = pulse(p);
        leaf(c, x + 1, y + 1, 7.7, wave(t, 1.85, i) * 2.1, "95,42,39", a * .74);
        leaf(c, x, y, 6.1, wave(t, 1.85, i) * 2.1, "238,123,59", a * .98);
      }
    },
    "zhuang-fangyi"(c, t) {
      const a = .33 + .26 * wave(t, 1.14);
      haze(c, 852 + 39 * wave(t, .72), 330, 160, 124, "74,255,219", a);
      haze(c, 936, 374, 108, 104, "127,255,224", .31 + .20 * wave(t, 1.13, 1.7));
      // Visible in the narrow crop, away from the portrait.
      haze(c, 760 + 65 * wave(t, .89), 123, 95, 60, "98,245,224", .22 + .18 * wave(t, 1.25));
      haze(c, 333, 118 + 11 * wave(t, .3), 155, 78, "255,144,204", .09 + .06 * wave(t, .64));
      for (let i = 0; i < 18; i++) {
        const p = frac(t * (.08 + .03 * rand(i, 7)) + rand(i));
        const x = 760 + rand(i, 2) * 240 + 26 * p, y = 466 - p * 254;
        haze(c, x, y, 6.5, 4.6, "143,255,234", pulse(p) * .56);
      }
    },
    castorice(c, t) {
      for (let i = 0; i < 19; i++) {
        const p = frac(t * (.102 + rand(i, 3) * .067) + rand(i));
        const left = i % 2 === 0, x = (left ? 35 : 765) + p * (left ? 290 : 218) + wave(t, 1.5, i) * 22;
        const y = 370 - p * 303 + (rand(i, 5) - .5) * 96;
        const w = 2.4 + Math.abs(wave(t, 5.3 + rand(i) * 2, i)) * (5 + rand(i, 2) * 6);
        const a = pulse(p) * (.46 + rand(i, 3) * .44);
        leaf(c, x - w * .42, y, w, -.64, "239,157,255", a);
        leaf(c, x + w * .42, y, w, .64, "199,142,255", a);
        haze(c, x, y, 20, 17, "217,119,255", a * .64);
      }
    },
    robin(c, t) {
      haze(c, 173 + 48 * wave(t,.83), 350, 183, 152, "176,179,255", .20 + .16 * wave(t, .86));
      haze(c, 872 + 24 * wave(t,.75), 327, 165, 134, "251,175,255", .19 + .16 * wave(t, .97, 2));
      for (let i = 0; i < 18; i++) {
        const p = frac(t * (.059 + rand(i, 6) * .035) + rand(i));
        const x = (i % 2 ? 678 : 15) + rand(i, 3) * 295 + p * 79 + wave(t, .88, i) * 12;
        const y = 52 + rand(i, 9) * 192 + p * 235;
        leaf(c, x, y, 5 + rand(i, 4) * 7, -.57 + wave(t, 1.7, i) * .64, "250,238,255", pulse(p) * .95);
      }
      for (let i = 0; i < 10; i++) {
        const p = frac(t * (.079 + rand(i, 2) * .06) + i / 10);
        const x = 188 + p * 251 + wave(t, .91, i) * 14, y = 87 + rand(i, 6) * 44 + p * 75;
        const angle = -.6 + wave(t, 1.54, i) * .88;
        leaf(c, x + 1, y + 1, 7 + rand(i, 4) * 6, angle, "102,85,168", pulse(p) * .63);
        leaf(c, x, y, 6 + rand(i, 4) * 6, angle, "247,234,255", pulse(p) * .96);
      }
    },
    "winter-warrior"(c, t) {
      for (let i = 0; i < 49; i++) {
        const p = frac(t * (.19 + rand(i, 5) * .16) + rand(i));
        const x = i % 3 ? -70 + p * 450 : 713 + p * 330;
        const y = rand(i, 2) * 535 + 45 * p + wave(t, 1.25, i) * 9;
        line(c, x, y, 5 + rand(i, 4) * 17, 2 + rand(i, 2) * 5, 1.4 + rand(i, 6) * 1.4,
          i % 3 ? "249,253,255" : "95,137,164", pulse(p) * (.50 + rand(i, 8) * .42));
      }
      ribbon(c, t, 470, 32, "218,239,251", .38, -90, 468, 5);
      // Cool gray and white flurries stay legible against both sky and hair.
      for (let i = 0; i < 25; i++) {
        const p = frac(t * (.13 + rand(i,3) * .2) + i / 25);
        const x = 90 + p * 367, y = 78 + rand(i, 6) * 88 + p * 32 + wave(t, 1.1, i) * 10;
        const a = pulse(p), len = 7 + rand(i, 1) * 15;
        line(c, x, y, len, 3.6, 2.3 + rand(i, 4) * 1.5, "81,121,155", a * .78);
        line(c, x, y - 1, len * .78, 2.9, 1.6, "248,254,255", a * .89);
      }
    },
    "tomb-raider"(c, t) {
      // The left third is clear of the face and most of the windblown hair.
      c.save(); c.beginPath(); c.rect(0, 0, 405, 565); c.clip();
      ribbon(c,t, 354, 52, "151,198,226", .54, -200, 491, 6);
      ribbon(c,-t * .88, 224, 33, "231,248,255", .43, -170, 450, 5);
      ribbon(c,t * .68, 465, 35, "222,246,255", .4, -110, 480, 4);
      c.restore();
    },
    "ember-battlefield"(c, t) {
      ribbon(c, t, 440, 51, "114,77,57", .48, -130, 391, 5);
      ribbon(c, -t * .91, 399, 38, "162,102,73", .42, 712, 1135, 6);
      haze(c, 869, 468, 143, 86, "255,148,65", .23 + .16 * wave(t, 1.72));
      for (let i = 0; i < 37; i++) {
        const p = frac(t * (.10 + rand(i, 5) * .114) + rand(i));
        const x = (i % 2 ? 662 : 29) + rand(i, 2) * 258 + p * (27 + rand(i, 4) * 40);
        const y = 535 - p * (236 + rand(i, 3) * 140);
        const a = pulse(p) * (.45 + rand(i, 7) * .5);
        line(c, x, y, -3 - rand(i, 4) * 5, 8.5, 1.8 + rand(i, 5) * 1.3, "255,197,105", a);
        if (i % 2) haze(c, x, y, 13, 12, "255,139,61", a * .75);
      }
    },
  };
  let img = null, canvas = null, ctx = null, effect = null, frame = 0, last = -Infinity;
  function active() {
    return root.dataset.motion === "on" && !reduced.matches && !document.hidden;
  }
  function stop(clear) {
    if (frame) cancelAnimationFrame(frame);
    frame = 0; last = -Infinity;
    if (clear && canvas) canvas.remove();
    if (clear) { img = canvas = ctx = effect = null; }
  }
  function render(ms) {
    frame = 0;
    if (!active() || !img?.isConnected || !canvas || !ctx) { stop(true); return; }
    frame = requestAnimationFrame(render);
    if (ms - last < 31 || !img.naturalWidth) return;
    last = ms;
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, width, height);
    const anchor = Number.parseFloat(getComputedStyle(img).objectPosition) / 100;
    ctx.setTransform(w / 1000, 0, 0, h / 565, (width - w) * (Number.isFinite(anchor) ? anchor : .5), (height - h) / 2);
    effect(ctx, ms / 1000);
  }
  function sync() {
    const next = document.querySelector(".reference-wallpaper[data-reference-motion]");
    const nextFx = effects[next?.dataset.referenceMotion];
    if (!active() || !nextFx) { stop(true); return; }
    if (next === img && nextFx === effect && canvas?.isConnected) return;
    stop(true);
    canvas = document.createElement("canvas");
    canvas.className = "reference-motion";
    canvas.setAttribute("aria-hidden", "true");
    ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) { stop(true); return; }
    img = next; effect = nextFx;
    img.after(canvas); frame = requestAnimationFrame(render);
  }
  const observer = new MutationObserver(records => {
    if (records.some(r => r.type === "attributes" || [...r.addedNodes, ...r.removedNodes]
      .some(n => n.nodeType === 1 && (n.matches(".reference-wallpaper") || n.querySelector(".reference-wallpaper"))))) sync();
  });
  observer.observe(root, { attributes: true, attributeFilter: ["data-motion", "data-reference-motion", "src"], childList: true, subtree: true });
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  sync();
})();
