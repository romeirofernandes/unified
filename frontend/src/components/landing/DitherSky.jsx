import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

// Each drawn pixel covers this many CSS pixels, so a full-width scene stays cheap.
const PIXEL = 3;
const FRAME_MS = 1000 / 24;

const palettes = {
  light: ["#f4f3ee", "#dfe6f5", "#b9c9e8", "#9bb3e3", "#7c99d7", "#5575b4", "#405783"],
  dark: ["#141413", "#1b2130", "#26385b", "#354972", "#405783", "#5575b4", "#7c99d7"],
};

const vertex = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const fragment = `
precision highp float;
uniform vec2 size;
uniform vec2 light;
uniform float time;
uniform float dark;
uniform vec3 palette[7];

float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }
float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
float bayer8(vec2 a){ return bayer2(a * .25) * .0625 + bayer2(a * .5) * .25 + bayer2(a); }

void main(){
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / size;
  float x = uv.x * size.x / size.y;
  float horizon = .4;
  float glow = exp(-pow(distance(vec2(x, uv.y), vec2(light.x * size.x / size.y, light.y)) * 1.9, 2.)) * smoothstep(1., .78, uv.y);
  float haze = smoothstep(1., horizon - .1, uv.y);
  float cloud = smoothstep(.45, .85, fbm(vec2(x * 1.6 + time * .012, uv.y * 5.))) * smoothstep(1.02, .5, uv.y);
  float shade = mix(haze * .24 + cloud * .13 - glow * .16, haze * haze * .52 + cloud * .1 + glow * .2, dark);

  for (int i = 0; i < 4; i++) {
    float n = float(i);
    float drift = time * .004 * (n + 1.);
    float top = horizon - n * .095 + (fbm(vec2(x * (1.1 + n * .35) + n * 9.7 + drift, n)) - .5) * (.3 - n * .035);
    if (uv.y < top) {
      float depth = clamp((top - uv.y) * 3.2, 0., 1.);
      float crest = exp(-(top - uv.y) * 46.) * (.09 + glow * .3);
      shade = mix(.34 + n * .17 + depth * .15 - crest, .5 - n * .13 - depth * .12 + crest, dark);
    }
  }

  float level = clamp(shade, 0., 1.) * 6.;
  float index = floor(level) + step(bayer8(px) + .008, fract(level));
  vec3 color = palette[0];
  for (int i = 1; i < 7; i++) color = mix(color, palette[i], step(float(i) - .5, index));
  gl_FragColor = vec4(color, 1.);
}`;

const toRgb = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);

function createScene(canvas) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name) => gl.getUniformLocation(program, name);
  const locations = { size: uniform("size"), light: uniform("light"), time: uniform("time"), dark: uniform("dark"), palette: uniform("palette[0]") };
  return {
    setTheme(name) {
      gl.uniform3fv(locations.palette, new Float32Array(palettes[name].flatMap(toRgb)));
      gl.uniform1f(locations.dark, name === "dark" ? 1 : 0);
    },
    draw(time, light) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(locations.size, canvas.width, canvas.height);
      gl.uniform2f(locations.light, light.x, light.y);
      gl.uniform1f(locations.time, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

// A dithered valley at dusk. The light follows the pointer, and it rests when nobody can see it.
export default function DitherSky({ className }) {
  const ref = useRef(null);
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === "dark" ? "dark" : "light";
  const setSceneTheme = useRef(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  useEffect(() => {
    const canvas = ref.current;
    const scene = createScene(canvas);
    if (!scene) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const light = { x: 0.7, y: 0.62 };
    const target = { ...light };
    let frame = 0;
    let last = 0;
    let clock = 0;
    let visible = false;

    const paint = () => scene.draw(clock, light);
    const tick = (now) => {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return;
      clock += Math.min(now - last, 100) / 1000;
      last = now;
      light.x += (target.x - light.x) * 0.06;
      light.y += (target.y - light.y) * 0.06;
      paint();
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden && !motion.matches) frame = requestAnimationFrame(tick);
    };
    const resize = new ResizeObserver(([entry]) => {
      canvas.width = Math.max(1, Math.round(entry.contentRect.width / PIXEL));
      canvas.height = Math.max(1, Math.round(entry.contentRect.height / PIXEL));
      paint();
    });
    const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    const follow = (event) => {
      if (!visible || event.pointerType === "touch") return;
      const box = canvas.getBoundingClientRect();
      target.x = (event.clientX - box.left) / box.width;
      target.y = 1 - (event.clientY - box.top) / box.height;
    };

    setSceneTheme.current = (name) => { scene.setTheme(name); paint(); };
    scene.setTheme(themeRef.current);
    resize.observe(canvas);
    watch.observe(canvas);
    window.addEventListener("pointermove", follow, { passive: true });
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      watch.disconnect();
      window.removeEventListener("pointermove", follow);
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
      setSceneTheme.current = null;
    };
  }, []);

  useEffect(() => { setSceneTheme.current?.(theme); }, [theme]);

  return <canvas ref={ref} aria-hidden="true" className={cn("pointer-events-none block size-full bg-linear-to-b from-[#f4f3ee] to-[#7c99d7] [image-rendering:pixelated] dark:from-[#141413] dark:to-[#26385b]", className)} />;
}
