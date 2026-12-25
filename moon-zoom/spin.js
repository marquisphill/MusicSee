// The round Moon as a ball that turns: NASA's map of the whole Moon, drawn where the picture of the round Moon is, with the same camera.
import { DISC, CAMERA } from './engine/geometry.mjs?v=d05a275a';

const VERTEX = 'attribute vec2 p;varying vec2 at;void main(){at=p*vec2(.5,-.5)+.5;gl_Position=vec4(p,0.,1.);}';
// Everything is in Moon radii. The map has its brightness in the top half and its heights in the bottom half. The Sun stays put while the Moon turns.
const FRAGMENT = `precision highp float;
varying vec2 at;uniform sampler2D map;uniform mat3 turn;uniform vec4 box;uniform vec3 moon;uniform float focal,pixel;
const float PI=3.14159265;
vec2 spot(vec3 m){return vec2(fract(atan(m.x,-m.z)/(2.*PI)),acos(clamp(-m.y,-1.,1.))/PI);}
float height(vec2 s){return texture2D(map,vec2(fract(s.x),.501+clamp(s.y,.002,.996)*.498)).r;}
void main(){
  vec3 v=normalize(vec3(box.xy+at*box.zw,focal));
  float t=dot(v,moon),q=t*t-dot(moon,moon)+1.;
  if(q<0.){gl_FragColor=vec4(0.);return;}
  vec3 n=v*(t-sqrt(q))-moon,m=n*turn;
  vec2 s=spot(m);
  float c=texture2D(map,vec2(s.x,clamp(s.y,.001,.998)*.499)).r;
  vec2 d=vec2(1./1024.,1./512.);
  float wide=max(.12,sqrt(1.-m.y*m.y));
  vec3 east=normalize(vec3(-m.z,0.,m.x)+1e-5),north=cross(east,m);
  if(north.y>0.)north=-north;
  vec3 tilt=east*(height(s+vec2(d.x,0.))-height(s-vec2(d.x,0.)))/wide+north*(height(s-vec2(0.,d.y))-height(s+vec2(0.,d.y)));
  vec3 rough=normalize(n-turn*tilt*5.);
  float sun=max(0.,dot(rough,normalize(vec3(-.25,-.8,-.62))));
  float light=pow(c,1.5)*(.26+.76*sun);
  float edge=smoothstep(0.,1.,sqrt(q)/pixel);
  gl_FragColor=vec4(vec3(light)*vec3(1.,.985,.96)*edge,edge);
}`;

/** canvas: covers the box around the Moon. Returns { draw(turn), size(pixels) }, or null when this browser can't draw it. draw() does nothing until the map is here, then onReady is called once. */
export function makeBall(canvas, src, onReady) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(program)); return null; }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  const at = name => gl.getUniformLocation(program, name);
  gl.uniform4f(at('box'), DISC.x0 - CAMERA.x, DISC.y0 - CAMERA.y, DISC.width, DISC.height);
  gl.uniform3f(at('moon'), ...CAMERA.moon); gl.uniform1f(at('focal'), CAMERA.focal);
  let ready = false;
  fetch(src).then(r => { if (!r.ok) throw new Error(`${src}: ${r.status}`); return r.blob(); }).then(createImageBitmap).then(map => {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, map);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    ready = true; onReady();
  }).catch(e => console.error(e)); // without its map the Moon stays as it was, and only what lies on it turns
  return {
    lost: () => gl.isContextLost(),
    size(n) { if (canvas.width !== n) { canvas.width = canvas.height = n; gl.viewport(0, 0, n, n); gl.uniform1f(at('pixel'), 1.5 * Math.sqrt(2 / n)); } },
    /** turn: the 9 numbers of a rotation, row by row. Returns false when there is nothing to show yet. */
    draw(turn) {
      if (!ready || gl.isContextLost()) return false;
      gl.uniformMatrix3fv(at('turn'), false, [0, 3, 6, 1, 4, 7, 2, 5, 8].map(i => turn[i]));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    },
  };
}

/* ---------- turns, as quaternions [w, x, y, z]. x is right, y is down, z is away from us ---------- */
export const NO_TURN = [1, 0, 0, 0];
export const after = ([a, b, c, d], [e, f, g, h]) => { // the second turn first, then the first
  const q = [a * e - b * f - c * g - d * h, a * f + b * e + c * h - d * g, a * g - b * h + c * e + d * f, a * h + b * g - c * f + d * e], l = Math.hypot(...q);
  return q.map(v => v / l);
};
/** The turn that makes the front of a ball follow a finger that moves dx, dy, in ball radii. */
export const follow = (dx, dy) => { const a = Math.hypot(dx, dy); if (!a) return NO_TURN; const s = Math.sin(a / 2) / a; return [Math.cos(a / 2), dy * s, -dx * s, 0]; };
/** How far a turn goes, 0 to pi. */
export const angle = q => 2 * Math.acos(Math.min(1, Math.abs(q[0])));
/** A part of a turn: 0 is none of it, 1 is all of it. */
export const part = (q, u) => { const a = angle(q), s = Math.sin(a / 2), k = Math.sign(q[0]) || 1; return s < 1e-6 ? NO_TURN : [Math.cos(a * u / 2), ...q.slice(1).map(v => k * v / s * Math.sin(a * u / 2))]; };
export const matrix = ([w, x, y, z]) => [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
