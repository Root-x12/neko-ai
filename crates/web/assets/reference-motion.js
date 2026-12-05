/* Local, optional wind. Original pixels outside the selected regions do not move. */
(() => {
  'use strict';
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const vertex = `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = vec2(position.x + 1.0, 1.0 - position.y) * 0.5;
      gl_Position = vec4(position, 0.0, 1.0);
    }`;
  const fragment = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec2 uv;
    uniform sampler2D artwork;
    uniform vec2 fit;
    uniform float time;
    uniform int scene;

    float feather(vec2 at, vec2 center, vec2 radius) {
      return 1.0 - smoothstep(0.48, 1.0, length((at - center) / radius));
    }
    vec2 lantern(vec2 p, vec2 center, vec2 radius, float phase) {
      vec2 pivot = center - vec2(0.0, radius.y * 0.65);
      vec2 d = p - pivot;
      float a = 0.305 * sin(time * 1.75 + phase);
      vec2 rotated = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
      float outline = length((p - center) / (radius * vec2(1.4, 1.1)));
      float mask = 1.0 - smoothstep(0.72, 1.0, outline);
      return (rotated - d) * mask;
    }
    float rain(vec2 p, float speed, float scale, float seed) {
      // Straight falling streaks drift with the wind; each column has its own phase.
      float x = (p.x - p.y * .16) * scale;
      float column = floor(x);
      float rand = fract(sin((column + seed) * 15.913) * 157.19);
      float y = fract(p.y * 2.0 - time * speed + rand);
      float core = 1.0 - smoothstep(.014, .045, abs(fract(x) - (.23 + .54*rand)));
      float length = .056 + .085*rand;
      return core * smoothstep(.0,.02,y) * (1.0 - smoothstep(.032,length,y));
    }
    void main() {
      vec2 p = (uv - 0.5) * fit + 0.5;
      vec2 delta = vec2(0.0);
      float light = 0.0;
      float atmosphere = 0.0;
      if (scene == 1) {
        delta += lantern(p, vec2(.077,.278), vec2(.052,.136), .2);
        delta += lantern(p, vec2(.157,.28), vec2(.034,.101), .6);
        delta += lantern(p, vec2(.212,.318), vec2(.030,.084), 1.2);
        delta += lantern(p, vec2(.259,.334), vec2(.025,.069), 1.7);
        delta += lantern(p, vec2(.919,.243), vec2(.055,.144), .25);
        delta += lantern(p, vec2(.839,.265), vec2(.038,.107), .75);
        delta += lantern(p, vec2(.790,.298), vec2(.031,.088), 1.15);
        delta += lantern(p, vec2(.746,.318), vec2(.025,.072), 1.8);
        float left = feather(p, vec2(.320,.585), vec2(.194,.157));
        float right = feather(p, vec2(.683,.580), vec2(.204,.152));
        float edges = smoothstep(.062,.169,abs(p.x-.50));
        delta += vec2(.023 * sin(time*1.58 + abs(p.x-.5)*21.0),
                      .051 * sin(time*1.58 + abs(p.x-.5)*22.0 + p.y*7.0)) * (left+right) * edges;
      } else if (scene == 2) { // Rainlit Terraces: rice tips and water, never the cottages.
        float grasses = feather(p,vec2(.15,.84),vec2(.31,.28));
        float water = feather(p,vec2(.76,.81),vec2(.27,.11));
        delta.x += .015*sin(time*1.34+p.y*9.0+p.x*5.0)*grasses;
        delta.y += .005*sin(time*1.29+p.x*21.0)*water;
        light += .12*sin(time*.83+p.x*11.0)*water;
      } else if (scene == 3) { // Meadow: a breeze through the flowers, sun softens.
        delta.x += .012*sin(time*1.6+p.x*16.0) * smoothstep(.66,.88,p.y) * smoothstep(.34,.45,p.x);
        light += .085*sin(time*.95)*feather(p,vec2(.29,.58),vec2(.18,.23));
      } else if (scene == 4) { // Blue hour: sky and the foreground grasses, never the figures.
        delta.x += .012*sin(time*.5)*feather(p,vec2(.55,.23),vec2(.50,.28));
        delta.x += .012*sin(time*1.6+p.y*12.0)*smoothstep(.72,.96,p.y)*smoothstep(.12,.28,abs(p.x-.5));
      } else if (scene == 5) { // Umbrella: two rain layers in the open sky, no shape warp.
        float openSky = feather(p,vec2(.47,.34),vec2(.36,.38));
        float shelter = 1.0 - feather(p,vec2(.592,.472),vec2(.19,.27));
        atmosphere = (.29*rain(p,.48,29.0,3.0)+.47*rain(p,.77,17.0,8.0))*openSky*shelter;
        light += .095*sin(time*.91)*feather(p,vec2(.63,.49),vec2(.10,.15));
      } else if (scene == 6) { // Mist Ruins: slowly drifting fog above still stone.
        vec2 a = vec2(.25 + .072*sin(time*.61), .48 + .042*sin(time*.68));
        vec2 b = vec2(.72 - .082*sin(time*.52), .54 + .039*sin(time*.63));
        float bands = .65 + .35*sin(p.y*40.0 + p.x*8.0 - time*.92);
        atmosphere = .23 * bands * (feather(p,a,vec2(.36,.32)) + feather(p,b,vec2(.30,.28)));
      } else if (scene == 7) { // Midnight Stairway: side rain and overhead light, portrait stays still.
        float left = feather(p,vec2(.08,.38),vec2(.21,.57));
        float right = feather(p,vec2(.97,.31),vec2(.16,.47));
        atmosphere = (.40*rain(p,.51,23.0,3.0)+.30*rain(p,.74,15.0,8.0))*(left+right);
        light += .16*sin(time*.84)*feather(p,vec2(.89,.066),vec2(.20,.09));
      }
      vec4 color = texture2D(artwork, clamp(p + delta, vec2(0.0), vec2(1.0)));
      float glow = smoothstep(.28,.91,max(color.r,max(color.g,color.b)));
      vec3 lit = clamp(color.rgb * (1.0 + glow * light),0.0,1.0);
      vec3 air = scene == 5 ? vec3(.67,.85,.89) : vec3(.60,.76,.78);
      gl_FragColor = vec4(mix(lit, air, clamp(atmosphere,0.0,1.0)), color.a);
    }`;

  const scenes = [null, 'lantern-scene', 'torii-breeze', 'golden-meadow',
    'blue-hour', 'umbrella-evening', 'forest-ruins', 'neon-rush'];
  let active;
  function createRenderer(image) {
    if (!image.complete || !image.naturalWidth) return null;
    const canvas = document.createElement('canvas');
    canvas.className = 'reference-motion';
    canvas.dataset.windScene = image.dataset.referenceMotion;
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return null;

    function shader(type, value) {
      const code = gl.createShader(type);
      gl.shaderSource(code, value);
      gl.compileShader(code);
      if (gl.getShaderParameter(code, gl.COMPILE_STATUS)) return code;
      gl.deleteShader(code);
      return null;
    }

    const vs = shader(gl.VERTEX_SHADER, vertex);
    const fs = shader(gl.FRAGMENT_SHADER, fragment);
    if (!vs || !fs) return null;
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    const vertices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    if (gl.getError() !== gl.NO_ERROR) return null;
    gl.uniform1i(gl.getUniformLocation(program, 'artwork'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'scene'), scenes.indexOf(image.dataset.referenceMotion));
    const fit = gl.getUniformLocation(program, 'fit');
    const time = gl.getUniformLocation(program, 'time');
    image.after(canvas);
    let frame, prev = 0;
    let stopped = false;

    function dispose() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(frame);
      canvas.remove();
      gl.deleteTexture(texture);
      gl.deleteBuffer(vertices);
      gl.deleteProgram(program);
    }

    function paint(now) {
      if (stopped || !image.isConnected || gl.isContextLost()) { dispose(); return; }
      frame = requestAnimationFrame(paint);
      if (now - prev < 31) return;
      prev = now;
      const box = canvas.getBoundingClientRect();
      if (!(box.width && box.height)) return;
      const density = Math.min(devicePixelRatio || 1, 1.4, 1600 / box.width, 1000 / box.height);
      const w = Math.max(1, Math.round(box.width * density));
      const h = Math.max(1, Math.round(box.height * density));
      if (w !== canvas.width || h !== canvas.height) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      const ratio = (box.width / box.height) / (image.naturalWidth / image.naturalHeight);
      gl.uniform2f(fit, Math.min(1, ratio), Math.min(1, 1 / ratio));
      // Frequencies are multiples of .01, so this wrap completes whole cycles.
      gl.uniform1f(time, (now / 1000) % (200 * Math.PI));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    canvas.addEventListener('webglcontextlost', dispose, { once: true });
    frame = requestAnimationFrame(paint);
    return { image, src: image.src, variant: image.dataset.referenceMotion, dispose };
  }

  function sync() {
    const permitted = root.dataset.motion === 'on' && !reduced.matches && !document.hidden;
    const image = permitted ? document.querySelector('.reference-wallpaper[data-reference-motion]:not([data-reference-motion=""])') : null;
    if (active && (active.image !== image || active.src !== image?.src ||
        active.variant !== image?.dataset.referenceMotion)) {
      const previous = active;
      active = null;
      previous.dispose();
    }
    if (!active && image) {
      try { active = createRenderer(image); }
      catch (_) { /* The original image remains visible if rendering is unavailable. */ }
    }
  }

  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-motion'] });
  new MutationObserver((changes) => {
    if (changes.some(c => c.type === 'attributes'
      ? c.target.matches('img.reference-wallpaper')
      : [...c.addedNodes, ...c.removedNodes].some(n =>
        n.nodeType === 1 && (n.matches('img.reference-wallpaper') || n.querySelector('img.reference-wallpaper'))))) sync();
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src','data-reference-motion'] });
  document.addEventListener('load', (event) => {
    if (event.target.matches?.('.reference-wallpaper')) sync();
  }, true);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  sync();
})();
