/** 旅の景色（journey.ts）の WebGL2 版の描画。journey-gpu.ts と同じ絵を、同じシェーダーから作る */

import { cloudGlsl, globeGlsl, GLOBE_LEVELS, JOURNEY_VEC4, loadGlobe, makeNoise, NOISE_SIZE, setReady, type JourneyPose } from './journey';

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const HEAD = `#version 300 es
precision highp float;
precision highp sampler3D;
const float PI = 3.14159265;
uniform vec4 JU[${JOURNEY_VEC4}];
uniform sampler3D uNoise;
in vec2 vUv;
out vec4 fragColor;
vec3 noise3(vec3 p){ return textureLod(uNoise, p, 0.0).xyz; }
`;

export function createJourneyGl(gl: WebGL2RenderingContext, small: boolean, half: boolean) {
  const compile = (fs: string) => {
    const prog = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fs]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
      gl.attachShader(prog, sh);
    }
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    return prog;
  };
  const cloudProg = compile(`${HEAD}
${cloudGlsl(small)}
void main(){
  float g = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  fragColor = clouds(vUv, g);
}`);
  const globeProg = compile(`${HEAD}
uniform sampler2D uMoonT;
uniform sampler2D uEarthT;
uniform sampler2D uCloudT;
float moonTex(vec2 uv, float lod){ return textureLod(uMoonT, uv, lod).x; }
float earthTex(vec2 uv, float lod){ return textureLod(uEarthT, uv, lod).x; }
vec4 cloudTex(vec2 uv){ return textureLod(uCloudT, uv, 0.0); }
${globeGlsl}
void main(){ fragColor = globes(vUv, 1.0 / abs(JU[6].w)); }`);

  const tex2d = () => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  };
  const moon = tex2d();
  const earth = tex2d();
  const cloud = tex2d();
  const fbo = gl.createFramebuffer()!;
  const noise = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_3D, noise);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);

  let alive = true;
  let texReady = 0;
  let noiseReady = 0;
  let loading = false;
  let w = 1;
  let h = 1;
  const upload = (t: WebGLTexture, levels: ImageBitmap[]) => {
    gl.bindTexture(gl.TEXTURE_2D, t);
    levels.forEach((b, i) => {
      gl.texImage2D(gl.TEXTURE_2D, i, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, b);
      b.close();
    });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, GLOBE_LEVELS - 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  };
  const uniforms = (prog: WebGLProgram, p: JourneyPose) => {
    gl.useProgram(prog);
    gl.uniform4fv(gl.getUniformLocation(prog, 'JU'), p.data);
    ([['uNoise', gl.TEXTURE_3D, noise], ['uMoonT', gl.TEXTURE_2D, moon], ['uEarthT', gl.TEXTURE_2D, earth], ['uCloudT', gl.TEXTURE_2D, cloud]] as const).forEach(([name, kind, t], i) => {
      if (prog === cloudProg && i) return;
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(kind, t);
      gl.uniform1i(gl.getUniformLocation(prog, name), i);
    });
    gl.activeTexture(gl.TEXTURE0);
  };

  return {
    async load(changed: () => void) {
      if (loading) return;
      loading = true;
      const [m, e] = await Promise.all([loadGlobe('moon', small), loadGlobe('earth', small)]);
      if (!alive) return;
      if (m && e) {
        upload(moon, m);
        upload(earth, e);
        texReady = 1;
        changed();
      }
      const n = await makeNoise(() => alive);
      if (!n || !alive) return;
      gl.bindTexture(gl.TEXTURE_3D, noise);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, n);
      noiseReady = 1;
      changed();
    },
    resize(width: number, height: number) {
      h = height;
      w = Math.max(1, width >> 1);
      gl.bindTexture(gl.TEXTURE_2D, cloud);
      gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, Math.max(1, height >> 1), 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cloud, 0);
    },
    /** 雲を半分の解像度で描いておく（本体の描画先を結ぶ前に呼ぶ） */
    drawClouds(p: JourneyPose, tri: WebGLVertexArrayObject) {
      setReady(p, texReady, noiseReady, h);
      if (!p.clouds) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, w, Math.max(1, h >> 1));
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!noiseReady) return;
      uniforms(cloudProg, p);
      gl.bindVertexArray(tri);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    draw(p: JourneyPose, tri: WebGLVertexArrayObject) {
      if (!p.active) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      uniforms(globeProg, p);
      gl.bindVertexArray(tri);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      alive = false;
      [moon, earth, cloud, noise].forEach((t) => gl.deleteTexture(t));
      gl.deleteFramebuffer(fbo);
      [cloudProg, globeProg].forEach((p) => gl.deleteProgram(p));
    },
  };
}
