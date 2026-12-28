// Heat field: every datum is a rounded block that gives off heat. Overlapping heat adds up,
// then a colour ramp turns temperature into colour. Same idea as a thermal camera.
function createHeat(W, H, scale) {
  const cv = document.createElement('canvas');
  cv.width = W * scale; cv.height = H * scale;
  const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false });
  if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('WebGL2 float buffers are needed');
  gl.getExtension('EXT_float_blend');
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };

  const blocks = prog(`#version 300 es
    layout(location=0) in vec2 q; layout(location=1) in vec4 box; layout(location=2) in vec4 par; layout(location=3) in float rot;
    uniform vec2 res; out vec2 p; flat out vec4 b; flat out vec4 a;
    void main(){ vec2 e = box.zw + par.z*3.6 + 2.; p = q*e; b = box; a = par;
      vec2 k = vec2(p.x*cos(rot)-p.y*sin(rot), p.x*sin(rot)+p.y*cos(rot)); vec2 c = (box.xy + k)/res*2.-1.; gl_Position = vec4(c.x,-c.y,0,1); }`,
    `#version 300 es
    precision highp float; in vec2 p; flat in vec4 b; flat in vec4 a; uniform float px; out vec4 o;
    void main(){ float r = min(a.y, min(b.z,b.w)); vec2 d = abs(p)-b.zw+r;
      float s = length(max(d,0.))+min(max(d.x,d.y),0.)-r;
      float g = max(s,0.)/a.z; float glow = exp(-g*g*.55-g*.35) - .0009;
      float core = clamp(.5 - s/px, 0., 1.);
      o = vec4(max(glow,0.)*a.x*a.w, 0., 0., core*(a.x+.0)); }`);
  const comp = prog(`#version 300 es
    layout(location=0) in vec2 q; out vec2 uv; void main(){ uv = q*.5+.5; gl_Position = vec4(q,0,1); }`,
    `#version 300 es
    precision highp float; in vec2 uv; uniform sampler2D f; uniform vec2 res; uniform float t, haze, grain, gain; uniform vec3 c[7]; out vec4 o;
    float h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
    float n(vec2 p){ vec2 i=floor(p), k=fract(p); k=k*k*(3.-2.*k); return mix(mix(h(i),h(i+vec2(1,0)),k.x),mix(h(i+vec2(0,1)),h(i+1.),k.x),k.y); }
    vec3 lin(vec3 x){ return pow(x, vec3(2.2)); }
    vec3 ramp(float v){ v = clamp(v,0.,1.)*6.; vec3 r = lin(c[0]);
      for(int i=0;i<6;i++){ float k = clamp(v-float(i),0.,1.); k = k*k*(3.-2.*k); r = mix(r, lin(c[i+1]), k); } return pow(r, vec3(1./2.2)); }
    void main(){ vec2 P = uv*res;
      vec2 w = vec2(n(P/74.+vec2(0,-t*.9)), n(P/90.+vec2(9.,-t*1.1)))-.5;
      w += .5*(vec2(n(P/31.+vec2(3.,-t*1.7)), n(P/36.+vec2(17.,-t*1.5)))-.5);
      float R = texture(f, uv + w*haze/res).r; float A = texture(f, uv).a;
      float field = 1.-exp(-R*gain);
      float v = field*.86;
      v = mix(v, max(A*.92 + field*.10, v*.9), step(.002,A)*smoothstep(0.,.02,A));
      v += (h(P+fract(floor(t*15.)*.7131)*91.)-.5)*grain*(.35+v);
      o = vec4(ramp(v),1.); }`);
  const u = (p, n) => gl.getUniformLocation(p, n);
  const U = { res: u(blocks, 'res'), px: u(blocks, 'px'), cres: u(comp, 'res'), t: u(comp, 't'), haze: u(comp, 'haze'), grain: u(comp, 'grain'), gain: u(comp, 'gain'), c: u(comp, 'c') };

  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, cv.width, cv.height, 0, gl.RGBA, gl.HALF_FLOAT, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
  const MAX = 4000, data = new Float32Array(MAX * 9);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (const [loc, off] of [[1, 0], [2, 16]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 36, off); gl.vertexAttribDivisor(loc, 1); }
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, 32); gl.vertexAttribDivisor(3, 1);

  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  let n = 0;
  return {
    canvas: cv,
    begin() { n = 0; },
    // x, y = centre. heat 0..1 picks the colour, spread = glow radius in px, power = how much it warms its surroundings
    add(x, y, w, h, heat, { r = 5, spread = 14, power = 1, rot = 0 } = {}) {
      if (n >= MAX || w <= 0 || h <= 0 || heat <= 0) return;
      data.set([x, y, w / 2, h / 2, heat, r, spread, power, rot], n++ * 9);
    },
    end(ramp, t, { haze = 26, grain = .07, gain = 1 } = {}) {
      gl.bindVertexArray(vao);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, cv.width, cv.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(blocks); gl.uniform2f(U.res, W, H); gl.uniform1f(U.px, 1 / scale);
      gl.enable(gl.BLEND); gl.blendEquationSeparate(gl.FUNC_ADD, gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, n * 9));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);
      gl.useProgram(comp); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform2f(U.cres, W, H); gl.uniform1f(U.t, t); gl.uniform1f(U.haze, haze); gl.uniform1f(U.grain, grain); gl.uniform1f(U.gain, gain);
      gl.uniform3fv(U.c, ramp.flatMap(rgb));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
