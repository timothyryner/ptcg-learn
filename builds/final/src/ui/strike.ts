// Local vector effects. Attack frames use screen coordinates so both seats and
// both layouts share the same physics without rotating the overlay.
import type { EnergyType } from '../rules/types';
import { strikeSound, silenceStrike } from './sound';

const paints = {
  fire: ['#a51836', '#ff5e19', '#ffdf49'],
  sun: ['#ea4814', '#ffb100', '#fff895'],
  water: ['#1350ba', '#00bbfc', '#abffff'],
  bubble: ['#345ddd', '#55d9ff', '#f1fcff'],
  bolt: ['#6124b8', '#ffad00', '#fff945'],
  leaf: ['#046451', '#66c623', '#f3ff7c'],
  spore: ['#5834ae', '#bd65ff', '#f8caff'],
  star: ['#5836ae', '#dd77eb', '#ffef80'],
  song: ['#4a48b5', '#fc73ce', '#abfaff'],
  frost: ['#3440ae', '#7d9fff', '#ebfbff'],
  blade: ['#15399b', '#59dfff', '#fff5a6'],
  crown: ['#9b5300', '#ffba28', '#ffffc2'],
  fist: ['#88202b', '#fa6233', '#ffda60'],
  roar: ['#62402d', '#fa872e', '#ffeaa0'],
  claw: ['#9a264d', '#ff6547', '#ffe793'],
};
export type Style = keyof typeof paints;
export function styleFor(name: string, type: EnergyType): Style {
  if (/song|lullaby/i.test(name)) return 'song';
  if (/spores|dust|dizzy/i.test(name)) return 'spore';
  if (/sunburst|dawn/i.test(name)) return 'sun';
  if (/bubble|spring/i.test(name)) return 'bubble';
  if (/swipe|warm paw/i.test(name)) return 'claw';
  if (/roar/i.test(name)) return 'roar';
  if (type === 'Metal') return /surge/i.test(name) ? 'crown' : 'blade';
  if (/moon/i.test(name)) return 'frost';
  return (
    { Grass: 'leaf', Fire: 'fire', Water: 'water', Lightning: 'bolt', Fighting: 'fist', Colorless: 'star' } as const
  )[type];
}
const tau = 2 * Math.PI;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const glyphs: Partial<Record<Style, string>> = {
  fire: 'M0 18Q-25 11-12-10L-7 0Q1-8-3-24Q12-16 10 0L15-7Q22 10 0 18Z',
  water: 'M0-22Q-30 13 0 18Q30 13 0-22Z',
  leaf: 'M-11 15Q-23-12 15-19Q23 14-11 15L7-10Z',
  bolt: 'M2-23L-16 4H-3L-8 23L17-5H5L13-23Z',
  crown: 'M-17 12L-21-11L-9-3L0-18L9-3L21-11L17 12ZM-16 17H16',
  blade: 'M0-26L7-15L4 7H15V12H3V22H-3V12H-15V7H-4L-7-15Z',
  song: 'M-10 7V-14L14-19V7C14 16 0 18 0 10Q0 4 10 4V-10L-6-7V10C-6 20-21 20-21 12Q-21 6-10 7Z',
  fist: 'M-13 16L-21 4V-9Q-20-15-14-12V-16Q-10-21-5-16Q-1-22 4-17Q10-20 13-13L17-11V-2Q23 0 19 7L11 16Z M-13-12V-3M-5-16V-4M4-17V-4M16-2H2Q-6 4 4 7H9',
  claw: 'M-22 16Q-13-13-3-20L-15 14ZM-9 21Q0-12 10-20L-2 16ZM4 20Q14-9 23-16L11 16Z',
  frost: 'M13-17A20 20 0 1 0 13 17Q-10 0 13-17Z',
};
const paths = new Map<string, Path2D>();
let cancel: (() => void) | undefined;
export function stopStrike() {
  cancel?.();
  silenceStrike();
}

export function strike(
  uid: string,
  target: string,
  name: string,
  type: EnergyType,
  damage: number,
  gift: boolean,
  speed: number,
) {
  stopStrike();
  if (!(speed > 0)) return 0;
  const style = styleFor(name, type);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const power = clamp(damage / 110);
  const travel = calm ? 180 : 440 + power * 130;
  const hit = travel * speed;
  const duration = hit + (calm ? 180 : 470) * speed;
  const box = (id: string) => document.querySelector(`[data-slot="${id}"] .on-table`)?.getBoundingClientRect();
  const a = box(uid),
    b = box(gift ? uid : target),
    layer = document.getElementById('fx');
  if (!a || !b || !layer) return 0;
  const [edge, mid, light] = paints[style];
  try {
    strikeSound(style, hit / 1000, power, gift);
  } catch {
    /* silent devices */
  }
  const canvas = document.createElement('canvas'),
    c = canvas.getContext('2d');
  if (!c) return 0;
  const scale = a.width / 112,
    pad = scale * 175,
    ratio = Math.min(devicePixelRatio, 2);
  const x0 = a.left + a.width / 2,
    y0 = a.top + a.height / 2,
    x1 = b.left + b.width / 2,
    y1 = b.top + b.height / 2;
  const dx = x1 - x0,
    dy = y1 - y0,
    distance = Math.hypot(dx, dy);
  const w = Math.abs(dx) + 2 * pad,
    h = Math.abs(dy) + 2 * pad;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  canvas.style.cssText = `position:absolute;left:${Math.min(x0, x1) - pad}px;top:${Math.min(y0, y1) - pad}px;width:${w}px;height:${h}px`;
  canvas.dataset.strike = style;
  canvas.setAttribute('aria-hidden', 'true');
  layer.prepend(canvas);
  c.scale(ratio, ratio);
  c.translate(pad - Math.min(dx, 0), pad - Math.min(dy, 0));
  c.rotate(gift ? (y0 < innerHeight / 2 ? Math.PI : 0) : Math.atan2(dx, -dy));
  c.scale(scale, scale);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const len = distance / scale;
  const wave = style === 'water' && /wave|tidal|splash/i.test(name);
  const rush = /slam|charge|dive|kick|dash|bash|crash|leap/i.test(name);

  const seed = [...name].reduce((sum, v) => sum + v.charCodeAt(0), 0);
  const rand = (i: number) => {
    const n = Math.sin(i * 41 + seed) * 43576;
    return n - Math.floor(n);
  };
  const ring = (x: number, y: number, r: number, color: string, size: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.strokeStyle = color;
    c.lineWidth = size;
    c.stroke();
  };
  const glow = (x: number, y: number, r: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.32, light + 'ef');
    g.addColorStop(0.62, mid + '85');
    g.addColorStop(1, edge + '00');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  function mark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number, kind: Style) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(r / 20, r / 20);
    if (kind === 'bubble' || kind === 'spore' || kind === 'roar') {
      ring(0, 0, 16, mid, 5);
      ring(0, 0, 17, 'white', 2);
      ctx.fillStyle = light + 'ad';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, tau);
      ctx.fill();
      ctx.fillStyle = 'white';
      ctx.beginPath();
      ctx.arc(-6, -7, 4, 0, tau);
      ctx.fill();
    } else {
      const svg = glyphs[kind] ?? 'M0-24L5-6L21 0L5 5L0 23L-5 5L-21 0L-5-6Z';
      let path = paths.get(svg);
      if (!path) {
        path = new Path2D(svg);
        paths.set(svg, path);
      }
      const g = ctx.createLinearGradient(-8, -20, 8, 19);
      g.addColorStop(0, 'white');
      g.addColorStop(0.45, light);
      g.addColorStop(1, mid);
      ctx.lineWidth = 5;
      ctx.strokeStyle = edge;
      ctx.stroke(path);
      ctx.fillStyle = g;
      ctx.fill(path);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'white';
      ctx.stroke(path);
    }
    ctx.restore();
  }
  const start = performance.now();
  let frame = 0;
  function end() {
    cancelAnimationFrame(frame);
    canvas.remove();
    window.removeEventListener('resize', end);
    if (cancel === end) cancel = undefined;
  }
  cancel = end;
  window.addEventListener('resize', end);
  const draw = (now: number) => {
    const t = now - start;
    if (t >= duration) {
      end();
      return;
    }
    const u = clamp(t / hit),
      f = clamp((t - hit) / (duration - hit)),
      v = clamp((u - 0.32) / 0.68);
    const y = -len * v * v,
      x = 18 * Math.sin(v * Math.PI);
    c.clearRect(-250, -len - 250, 500, len + 500);
    c.globalAlpha = 1 - f * f;
    if (calm) {
      c.globalAlpha *= 0.72;
      mark(c, 0, -len, 24, 0, style);
    } else {
      if (u < 1) {
        const charge = clamp(u / 0.32);
        glow(x, y, 35 + charge * 36);
        for (let i = 0; i < 10; i++) {
          const a = (i * tau) / 10 + u * 4,
            r = 68 - 45 * charge;
          mark(c, x + Math.cos(a) * r, y + Math.sin(a) * r, 3 + rand(i) * 5, a, 'star');
        }
        if (rush && v > 0) {
          for (let i = 0; i < 14; i++) {
            const side = i % 2 ? 1 : -1,
              lane = side * (22 + rand(i) * 38);
            c.beginPath();
            c.moveTo(x + lane, y + rand(17 + i) * 24);
            c.lineTo(x + lane * 1.35, y + v * (32 + rand(i) * 93));
            c.strokeStyle = i % 3 ? light : mid;
            c.lineWidth = 1 + rand(i) * 3;
            c.stroke();
          }
        }
        if (wave && v > 0) {
          for (let i = 0; i < 3; i++) {
            const r = 30 + v * 48 - i * 6;
            c.beginPath();
            c.arc(x, y + 26 + i * 12, r, Math.PI * 1.06, Math.PI * 1.94);
            c.strokeStyle = [edge, mid, light][i];
            c.lineWidth = 15 - i * 3;
            c.stroke();
            for (let j = 0; j < 6; j++) {
              const theta = Math.PI * (1.08 + 0.17 * j);
              mark(c, x + r * Math.cos(theta), y + 25 + r * Math.sin(theta), 5 + rand(j) * 9, theta, 'bubble');
            }
          }
        }
        if (style === 'bolt' && v > 0) {
          c.beginPath();
          c.moveTo(0, 0);
          for (let j = 1; j < 13; j++) c.lineTo((x * j) / 13 + 34 * (rand(j + Math.floor(v * 9)) - 0.5), (y * j) / 13);
          c.lineTo(x, y);
          for (const [color, size] of [
            [edge, 14],
            [light, 8],
            ['white', 3],
          ] as const) {
            c.lineWidth = size;
            c.strokeStyle = color;
            c.stroke();
          }
        } else if (style === 'roar') {
          for (let i = 0; i < 4; i++) if (v > i * 0.16) ring(0, -len * (v - i * 0.16), 15 + v * 38, light, 6 - i);
        } else {
          for (let i = 0; i < 18; i++) {
            const p = v - i * 0.022;
            if (p <= 0) continue;
            const rad = 1 - i / 18;
            const xx = 18 * Math.sin(p * Math.PI) + Math.sin(p * 11 + i * 3) * 13;
            const yy = -len * p * p;
            c.globalAlpha = rad * 0.88;
            if (i % 3 === 0) mark(c, xx, yy, rad * 15, p * 6, style === 'water' ? 'bubble' : style);
            else glow(xx, yy, rad * 24);
          }
          c.globalAlpha = 1;
        }
        mark(c, x, y, 17 + power * 9 + charge * 12, style === 'fire' ? Math.PI : style === 'blade' ? -0.48 : 0, style);
      } else {
        const spread = 1 - (1 - f) ** 3,
          size = 1 + power * 0.38;
        if (style === 'blade' || style === 'claw') {
          for (let i = -1; i <= 1; i++) {
            const d = spread * 92;
            c.beginPath();
            c.moveTo(-d, -len + d + i * 21);
            c.quadraticCurveTo(25, -len + i * 21, d, -len - d + i * 21);
            c.strokeStyle = mid;
            c.lineWidth = 12 * (1 - f);
            c.stroke();
            c.strokeStyle = 'white';
            c.lineWidth = 6 * (1 - f);
            c.stroke();
          }
        }
        glow(0, -len, (1 - f) * 88 * size);
        ring(0, -len, (15 + spread * 72) * size, mid, 8 * (1 - f));
        ring(0, -len, (17 + spread * 72) * size, light, 3 * (1 - f));
        for (let i = 0; i < 24 + power * 12; i++) {
          const a = i * 2.4 + seed,
            r = (25 + rand(i) * 91) * spread * size;
          const px = Math.cos(a) * r,
            py = -len + Math.sin(a) * r + f * f * 32;
          if (i % 3 === 0) {
            c.beginPath();
            c.moveTo(px * 0.62, (py + len) * 0.62 - len);
            c.lineTo(px, py);
            c.strokeStyle = i % 2 ? light : mid;
            c.lineWidth = 4 * (1 - f);
            c.stroke();
          } else mark(c, px, py, (1 - f * 0.7) * (6 + rand(i + 18) * 10), a + f * 4, i % 2 ? 'star' : style);
        }
      }
    }
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return travel;
}
