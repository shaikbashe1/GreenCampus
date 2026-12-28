import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import * as T from "three";
import { source, type Stop } from "./walkStops";

// Panoramas are wrapped on a sphere. Single photos are pushed out onto a simple room or street
// (ground, two sides, canopy, far end), so near things pass the camera faster than far things.
export type ViewHandle = { nudge: (yaw: number, pitch: number) => void };
type Look = { yaw: number; pitch: number };
type Place = { stop: Stop; group: T.Group; camera: T.PerspectiveCamera; look: Look; target: Look; materials: T.MeshBasicMaterial[] };
const rad = Math.PI / 180;
const HALF_W = 720 / 1080 / 2; // photo half width over focal length
const TALL = 1600 / 1080;
const textures = new Map<string, Promise<T.Texture>>();
export function preload(url: string) {
  let found = textures.get(url);
  if (!found) {
    found = new T.TextureLoader().loadAsync(url).then((t) => {
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    });
    found.catch(() => textures.delete(url));
    textures.set(url, found);
  }
  return found;
}
function surface(cols: number, rows: number, at: (u: number, v: number) => [number, number, number]) {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      position.push(...at(i / cols, j / rows));
      uv.push(i / cols, 1 - j / rows);
      if (i < cols && j < rows) {
        const a = j * (cols + 1) + i,
          b = a + cols + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
function build(stop: Stop, texture: T.Texture): Place {
  const group = new T.Group(),
    materials: T.MeshBasicMaterial[] = [];
  const add = (g: T.BufferGeometry, map: T.Texture, order: number) => {
    const m = new T.MeshBasicMaterial({ map, side: T.DoubleSide, transparent: true, depthTest: order > 0, depthWrite: order > 0 });
    const mesh = new T.Mesh(g, m);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    materials.push(m);
    group.add(mesh);
  };
  // A tiny blurred copy behind everything hides the edges of what was filmed.
  const small = document.createElement("canvas");
  small.width = 12;
  small.height = 16;
  small.getContext("2d")!.drawImage(texture.image as CanvasImageSource, 0, 0, 12, 16);
  const haze = new T.CanvasTexture(small);
  haze.colorSpace = T.SRGBColorSpace;
  const p = stop.pano;
  if (p) {
    const ball = (y0: number, y1: number, e0: number, e1: number, r: number) =>
      surface(96, 48, (u, v) => {
        const a = (y0 + (y1 - y0) * u) * rad,
          e = (e1 + (e0 - e1) * v) * rad;
        return [Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, -Math.cos(a) * Math.cos(e) * r];
      });
    add(ball(-180, 180, -89, 89, 60), haze, 0);
    add(ball(p.span[0], p.span[1], p.rise[0], p.rise[1], 40), texture, 1);
  } else {
    const d = stop.depth!;
    add(surface(1, 1, (u, v) => [(u - 0.5) * 220, (0.5 - v) * 220, -90]), haze, 0);
    add(
      surface(72, 140, (u, v) => {
        const x = (u - d.at[0]) * 2 * HALF_W,
          y = (d.at[1] - v) * TALL;
        let z = d.far;
        if (y < 0) z = Math.min(z, 1.6 / -y);
        if (y > 0 && d.top) z = Math.min(z, d.top / y);
        if (x < 0 && d.left) z = Math.min(z, d.left / -x);
        if (x > 0 && d.right) z = Math.min(z, d.right / x);
        return [x * z, y * z, -z];
      }),
      texture,
      1,
    );
  }
  const look = p ? { yaw: p.look[0], pitch: p.look[1] } : { yaw: (0.5 - stop.depth!.at[0]) * 2 * HALF_W / rad, pitch: (stop.depth!.at[1] - (stop.look ?? 50) / 100) * TALL / rad };
  return { stop, group, materials, look: { ...look }, target: { ...look }, camera: new T.PerspectiveCamera(50, 1, 0.05, 300) };
}
function release(place?: Place) {
  place?.group.children.forEach((c) => (c as T.Mesh).geometry.dispose());
  place?.materials.forEach((m, i) => {
    if (!i) m.map?.dispose();
    m.dispose();
  });
}
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

export default function View3D({ stop, dir, onTurn, ref }: { stop: Stop; dir: string; onTurn: (yaw: number) => void; ref: Ref<ViewHandle> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<{ show: (s: Stop, dir: string) => void; nudge: ViewHandle["nudge"]; drag: (x: number, y: number) => void }>(null);
  const turn = useRef(onTurn);
  turn.current = onTurn;
  const [flat, setFlat] = useState(false);
  useImperativeHandle(ref, () => ({ nudge: (y, p) => api.current?.nudge(y, p) }));
  useEffect(() => {
    const el = canvas.current!;
    let renderer: T.WebGLRenderer;
    try {
      if (!el.getContext("webgl2", { antialias: true })) throw new Error("no webgl");
      renderer = new T.WebGLRenderer({ canvas: el, antialias: true });
    } catch {
      setFlat(true);
      return;
    }
    renderer.autoClear = false;
    const scene = new T.Scene();
    let here: Place | undefined,
      old: Place | undefined,
      started = 0,
      heading = "ahead",
      wanted = "",
      raf = 0,
      gone = false,
      told = NaN;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wake = () => {
      if (!raf && !gone) raf = requestAnimationFrame(frame);
    };
    const lens = (p: Place) => {
      const aspect = el.clientWidth / Math.max(1, el.clientHeight);
      const v = p.stop.pano ? p.stop.pano.fov : Math.min(60, (2 * Math.atan((HALF_W * 0.93) / aspect)) / rad);
      return { aspect, v, h: (2 * Math.atan(Math.tan((v * rad) / 2) * aspect)) / rad };
    };
    const between = (n: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, n)));
    const limit = (p: Place) => {
      const { v, h } = lens(p),
        o = p.stop.pano,
        t = p.target;
      if (o) {
        t.yaw = between(t.yaw, o.pan?.[0] ?? o.span[0] + h / 2 + 1, o.pan?.[1] ?? o.span[1] - h / 2 - 1);
        t.pitch = between(t.pitch, (o.tilt?.[0] ?? o.rise[0] + v / 2), (o.tilt?.[1] ?? o.rise[1] - v / 2));
      } else {
        const d = stopDepth(p);
        t.yaw = between(t.yaw, d.yaw - 7, d.yaw + 7);
        const top = Math.atan(d.at * TALL) / rad,
          low = -Math.atan((1 - d.at) * TALL) / rad;
        t.pitch = between(t.pitch, low + v / 2, top - v / 2);
      }
    };
    const stopDepth = (p: Place) => ({ yaw: ((0.5 - p.stop.depth!.at[0]) * 2 * HALF_W) / rad, at: p.stop.depth!.at[1] });
    function draw(p: Place, alpha: number, forward: number, swing: number, zoom: number) {
      const { aspect, v } = lens(p);
      p.camera.aspect = aspect;
      p.camera.fov = v * zoom;
      p.camera.updateProjectionMatrix();
      p.camera.rotation.set(p.look.pitch * rad, -(p.look.yaw + swing) * rad, 0, "YXZ");
      const side = p.stop.pano ? 0 : (p.look.yaw - stopDepth(p).yaw) * 0.045;
      p.camera.position.set(side, 0, -forward);
      p.materials.forEach((m) => (m.opacity = alpha));
      scene.clear();
      scene.add(p.group);
      renderer.clearDepth();
      renderer.render(scene, p.camera);
    }
    function frame(now: number) {
      raf = 0;
      if (!here) return;
      const w = el.clientWidth,
        h = el.clientHeight,
        ratio = Math.min(devicePixelRatio, 2);
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
        renderer.setPixelRatio(ratio);
        renderer.setSize(w, h, false);
      }
      limit(here);
      const dy = here.target.yaw - here.look.yaw,
        dp = here.target.pitch - here.look.pitch,
        moving = Math.abs(dy) + Math.abs(dp) > 0.02;
      here.look.yaw += dy * (moving && !calm ? 0.16 : 1);
      here.look.pitch += dp * (moving && !calm ? 0.16 : 1);
      const t = old ? Math.min(1, (now - started) / (calm ? 1 : 1250)) : 1,
        k = ease(t);
      renderer.clear();
      if (old) {
        const side = heading === "left" ? -1 : heading === "right" ? 1 : 0,
          back = heading === "back";
        const step = old.stop.depth?.step ?? 0;
        draw(old, 1, side ? step * 0.3 * k : back ? -0.7 * k : step * k, side * 30 * k, old.stop.pano && !side ? (back ? 1 + 0.15 * k : 1 - 0.45 * k) : 1);
        const near = here.stop.depth ? 0.9 : 0;
        draw(here, ease(Math.min(1, Math.max(0, (t - 0.38) / 0.5))), (1 - k) * (back ? near : -near), -side * 24 * (1 - k), here.stop.pano && !side ? 1 + (back ? -0.2 : 0.18) * (1 - k) : 1);
        if (t === 1) {
          release(old);
          old = undefined;
        }
      } else draw(here, 1, 0, 0, 1);
      if (Math.abs(here.look.yaw - told) > 0.4 || (told !== told)) turn.current((told = here.look.yaw));
      if (old || moving) wake();
    }
    api.current = {
      show(s, d) {
        wanted = s.id;
        preload(source(s)).then(
          (texture) => {
            if (gone || wanted !== s.id || here?.stop === s) return;
            release(old);
            old = here;
            here = build(s, texture);
            limit(here);
            here.look = { ...here.target };
            heading = d;
            told = NaN;
            started = performance.now();
            wake();
          },
          () => setFlat(true),
        );
      },
      nudge(y, p) {
        if (!here) return;
        here.target.yaw += y;
        here.target.pitch += p;
        wake();
      },
      drag(x, y) {
        if (!here) return;
        const { v } = lens(here),
          per = v / el.clientHeight;
        here.target.yaw -= x * per;
        here.target.pitch += y * per;
        wake();
      },
    };
    const size = new ResizeObserver(wake);
    size.observe(el);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      size.disconnect();
      release(old);
      release(here);
      renderer.dispose();
      api.current = null;
    };
  }, []);
  useEffect(() => {
    api.current?.show(stop, dir);
  }, [stop, dir]);
  if (flat) return <img className="flatView" src={source(stop)} alt="" draggable={false} />;
  return (
    <canvas
      ref={canvas}
      className="view3d"
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => e.buttons && api.current?.drag(e.movementX, e.movementY)}
    />
  );
}
