// Every picture in the game, drawn from scratch as small SVG strings. Nothing is downloaded.
import type { EnergyType } from '../rules/types';

const INK = '#33283a';
const eye = (x: number, y: number, r = 3.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}"/><circle cx="${x + r * 0.32}" cy="${y - r * 0.36}" r="${r * 0.36}" fill="#fff"/>`;
const eyes = (x: number, y: number, gap: number, r?: number) => eye(x - gap, y, r) + eye(x + gap, y, r);
const smile = (x: number, y: number, w = 4) => `<path d="M${x - w} ${y}q${w} ${w * 1.1} ${w * 2} 0" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`;
const blush = (x: number, y: number, gap: number, c = '#f58b8b') => `<ellipse cx="${x - gap}" cy="${y}" rx="4" ry="2.4" fill="${c}" opacity=".6"/><ellipse cx="${x + gap}" cy="${y}" rx="4" ry="2.4" fill="${c}" opacity=".6"/>`;
const e = (cx: number, cy: number, rx: number, ry: number, f: string, x = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${f}" ${x}/>`;
const p = (d: string, f: string, x = '') => `<path d="${d}" fill="${f}" ${x}/>`;
const line = (d: string, c: string, w: number, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const flip = (s: string) => s + `<g transform="matrix(-1 0 0 1 120 0)">${s}</g>`; // mirror around the middle
const leaf = (x: number, y: number, r: number, f: string, s = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 0C-7-6-6-15 0-20C6-15 7-6 0 0Z" fill="${f}"/><path d="M0-2V-15" stroke="#fff" stroke-opacity=".45" stroke-width="1.2"/></g>`;
const flame = (x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0C-12-3-12-14-6-20C-5-15-3-15-2-18C-2-24 1-28 4-31C4-24 12-18 11-9C11-3 6 0 0 0Z" fill="#f2622b"/><path d="M0-1C-6-3-5-9-1-14C1-10 6-9 5-5C5-2 3-1 0-1Z" fill="#ffd257"/></g>`;
const flower = (x: number, y: number, c: string, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-3.6" rx="2.6" ry="3.4" fill="${c}" transform="rotate(${a})"/>`).join('')}<circle r="2.2" fill="#ffd257"/></g>`;

const CREATURES: Record<string, string> = {
  Spriglet: e(60,58,24,25,'#ab6536') + e(60,59,20,17,'#ffdc95') + e(60,36,28,10,'#42763f') + leaf(58,35,-30,'#76bd39') + eyes(60,55,10) + smile(60,63),
  Oakwarden: flip(p('M60 83L21 85 37 67 31 29 14 15 39 21 44 7 52 38 60 34Z','#874e30') + e(32,26,21,13,'#438548')) + e(60,50,24,27,'#d79a50') + e(60,23,27,16,'#79af33') + eyes(60,47,13,5) + flip(leaf(60,58,55,'#347249',.7)),
  Glowick: e(60,74,25,9,'#b44330') + e(60,56,20,24,'#fff1b4') + flame(60,37,1.1) + eyes(60,54,10) + blush(60,61,14) + smile(60,63),
  Lanternox: flip(p('M54 36Q10 49 18 7Q27 29 52 19Z','#872636') + flame(26,35,.8)) + e(60,48,29,34,'#c74927') + flame(60,35,1) + eyes(60,45,15,5) + e(60,64,21,13,'#ffbc68') + eyes(60,62,8,2),
  Pearlbit: flip(p('M60 75Q-4 50 37 22Q46 3 60 18Z','#9562b4')) + e(60,50,20,21,'#fffaff') + eyes(60,47,10) + smile(60,54) + e(60,69,34,10,'#dc91cf'),
  Reefqueen: flip(p('M59 66Q10 88 17 34L38 45 28 19 60 43Z','#3474aa') + e(29,51,5,5,'#fafbfa')) + e(60,54,25,26,'#8ee3de') + p('M40 34L35 10 52 21 60 4 68 21 85 10 80 34Z','#f2ad31') + e(60,25,6,6,'white') + eyes(60,50,12) + smile(60,60),
  Zipkit: flip(p('M58 38L32 13 31 53Z','#6b4063')) + e(60,53,29,24,'#ffb92d') + eyes(60,49,12) + flip(line('M38 56L19 50M37 61L20 64',INK,2)) + smile(60,59),
  Voltlynx: flip(p('M60 76L18 60 32 52 17 36 33 39 24 6 60 32Z','#473568') + p('M60 80L31 57 46 54 36 34 60 41Z','#ffce43')) + p('M54 14H73L60 29H70L51 49 55 34H47Z','white') + eyes(60,51,12,5) + smile(60,62),
  Budbun: flip(p('M52 40C38 30 36 10 44 5C54 8 60 26 58 40Z', '#7cc26a') + p('M50 34C43 26 41 16 45 11C51 15 54 26 54 35Z', '#bfe6a6')) +
    e(60, 72, 21, 14, '#dff0c8') + e(60, 52, 24, 20, '#eef7da') + e(47, 82, 8, 5, '#eef7da') + e(73, 82, 8, 5, '#eef7da') +
    p('M60 36C52 32 53 22 60 17C67 22 68 32 60 36Z', '#ef83a6') + p('M60 36C56 31 57 24 60 17C63 24 64 31 60 36Z', '#f8b3c8') +
    eyes(60, 52, 9.5) + blush(60, 59, 15) + p('M58 57h4l-2 2.4Z', '#e0708f') + smile(60, 60, 3),
  Hedgehare: [[22, 58, -80], [26, 44, -60], [34, 33, -40], [98, 58, 80], [94, 44, 60], [86, 33, 40], [20, 72, -95], [100, 72, 95]].map(([x, y, r]) => leaf(x + (x < 60 ? 14 : -14), y + 4, r, '#3f8f4d', 1.15)).join('') +
    flip(p('M50 36C34 24 30 4 38 0C51 4 60 22 58 38Z', '#58a855') + p('M48 30C40 21 37 11 40 6C48 11 53 22 53 32Z', '#a9d98f')) +
    e(60, 68, 27, 19, '#c9e6ab') + e(60, 48, 25, 20, '#e3f2c9') + e(44, 84, 10, 5, '#e3f2c9') + e(76, 84, 10, 5, '#e3f2c9') +
    line('M46 40l8 3M74 40l-8 3', INK, 2) + eyes(60, 48, 10, 4) + blush(60, 56, 16) + p('M57.5 53h5l-2.5 3Z', '#e0708f') + smile(60, 57, 4) + flower(78, 32, '#fff', 1.1),
  Briarhart: flip(line('M50 28C44 20 30 20 24 6M36 17C30 18 22 18 16 14M42 21C40 14 40 8 44 3', '#7b5236', 4.6) + leaf(24, 8, -20, '#58a855', 0.8) + leaf(16, 15, -70, '#7cc26a', 0.7) + leaf(44, 5, 15, '#58a855', 0.7) + flower(33, 17, '#f8b3c8', 0.9) + leaf(46, 34, -75, '#c98d5c', 1)) +
    p('M30 90C30 66 42 54 60 54C78 54 90 66 90 90Z', '#a86d42') + [40, 50, 60, 70, 80].map((x, i) => leaf(x, 60 + (i % 2) * 5, 180, i % 2 ? '#7cc26a' : '#3f8f4d', 1.2)).join('') +
    p('M44 34C44 24 52 21 60 21C68 21 76 24 76 34C76 48 69 60 60 60C51 60 44 48 44 34Z', '#c98d5c') + p('M51 46C51 40 56 40 60 40C64 40 69 40 69 46C69 54 65 60 60 60C55 60 51 54 51 46Z', '#f0d9b8') +
    eyes(60, 36, 9.5, 3.8) + e(60, 46, 4, 2.8, INK) + smile(60, 51, 4) + leaf(60, 30, 0, '#7cc26a', 0.75),
  Mosshell: p('M14 80C16 70 30 74 50 74L98 72C104 60 98 50 104 44C114 42 116 56 112 68C109 80 98 84 86 84H22C16 84 13 83 14 80Z', '#eccb93') +
    `<circle cx="56" cy="50" r="30" fill="#6fae54"/><circle cx="56" cy="50" r="30" fill="none" stroke="#4a8a43" stroke-width="3"/>` + line('M56 50C60 44 68 50 64 58C58 67 43 62 43 49C44 34 64 28 75 40', '#4a8a43', 4) +
    p('M28 40C32 24 46 18 58 20C72 20 82 30 84 40C76 34 72 38 66 32C58 36 52 28 46 34C40 32 36 40 28 40Z', '#a7d97e') + flower(42, 24, '#fff') + flower(66, 21, '#f8b3c8') +
    line('M102 44L98 32M108 43L112 31', '#eccb93', 3.4) + eye(98, 31, 3.8) + eye(112, 30, 3.8) + blush(106, 58, 5) + smile(106, 53, 3),
  Fizzfinch: line('M46 82l-4 6M46 82l3 6M72 82l-4 6M72 82l3 6', '#d9782d', 2.6) + p('M58 24L50 6L60 13L66 2L68 14L78 8L70 26Z', '#ef8f2f') +
    e(60, 54, 29, 28, '#ffd84a') + e(60, 66, 18, 15, '#fff3c0') + p('M32 48C18 48 14 60 20 70C26 68 36 66 38 58Z', '#f0b429') + p('M88 48C102 48 106 60 100 70C94 68 84 66 82 58Z', '#f0b429') +
    eyes(60, 46, 11, 4.2) + blush(60, 55, 19, '#ef8f2f') + p('M54 51h12l-6 8Z', '#ef8f2f') + line('M96 32l6-6l0 7l6-5M14 38l-5-6l0 7l-6-4', '#f0b429', 2.4),
  Stormcrest: flip(p('M46 48C30 34 16 30 2 14C2 32 6 42 14 48C8 48 5 48 3 46C6 58 14 64 22 64C19 67 16 67 13 67C22 76 38 76 48 66Z', '#5b5f9e') + p('M46 54C34 46 24 44 16 34C18 48 30 60 46 62Z', '#8d93d1')) +
    p('M46 72L34 90L52 82L60 92L68 82L86 90L74 72Z', '#474a80') + p('M56 26L42 8L56 14L60 0L66 14L80 6L68 26Z', '#ffd84a') + e(60, 54, 20, 26, '#6f74b5') + e(60, 64, 13, 16, '#ffe88a') + p('M62 56l-8 11h6l-3 9l9-12h-6Z', '#ef8f2f') +
    line('M46 34l9 4M74 34l-9 4', INK, 2.4) + eyes(60, 41, 8.5, 3.8) + p('M54 46h12l-6 8Z', '#ffb52e'),
  Joltoad: e(32, 76, 15, 10, '#e2ac1f') + e(88, 76, 15, 10, '#e2ac1f') + e(60, 60, 36, 26, '#ffd23f') + e(60, 70, 26, 15, '#fff1b5') + `<circle cx="42" cy="32" r="11" fill="#ffd23f"/><circle cx="78" cy="32" r="11" fill="#ffd23f"/><circle cx="42" cy="32" r="7.6" fill="#fff"/><circle cx="78" cy="32" r="7.6" fill="#fff"/>` +
    eye(43, 33, 4.6) + eye(77, 33, 4.6) + line('M40 54q20 13 40 0', INK, 2.2) + p('M58 54c0 9 1 13 5 13s5-5 3-14Z', '#ef6a6a') + p('M26 48l9 2l-4 5l9 3l-14 5l3-6l-7-2Z', '#4b3a68') + p('M94 48l-9 2l4 5l-9 3l14 5l-3-6l7-2Z', '#4b3a68') + e(44, 84, 9, 4, '#ffd23f') + e(76, 84, 9, 4, '#ffd23f'),
  Cindercub: flame(60, 32, 0.95) + `<circle cx="39" cy="34" r="9" fill="#c9562b"/><circle cx="81" cy="34" r="9" fill="#c9562b"/><circle cx="39" cy="34" r="4.6" fill="#ffc793"/><circle cx="81" cy="34" r="4.6" fill="#ffc793"/>` +
    e(60, 74, 20, 14, '#e47a3c') + e(60, 77, 12, 10, '#ffd9ad') + e(60, 50, 26, 21, '#f0894a') + e(60, 58, 11, 8.5, '#ffe3c2') + e(43, 80, 8, 6, '#c9562b') + e(77, 80, 8, 6, '#c9562b') + eyes(60, 47, 11) + blush(60, 56, 19) + e(60, 54, 3.8, 2.8, INK) + smile(60, 59, 3.4),
  Blazebruin: flame(28, 48, 0.95) + flame(92, 48, 0.95) + flame(60, 25, 0.85) + p('M24 88C22 62 36 48 60 48C84 48 98 62 96 88Z', '#cf5527') + e(60, 78, 18, 15, '#ffc793') +
    `<circle cx="41" cy="24" r="8.5" fill="#a83e1c"/><circle cx="79" cy="24" r="8.5" fill="#a83e1c"/>` + e(60, 40, 25, 20, '#e06a34') + e(60, 48, 12, 9, '#ffe3c2') + line('M44 32l9 4M76 32l-9 4', INK, 2.6) + eyes(60, 39, 10.5, 3.9) + e(60, 44, 4.4, 3.2, INK) + line('M53 51q7 5 14 0', INK, 2) + p('M55 52l2 4l2-3.4ZM65 52l-2 4l-2-3.4Z', '#fff') + e(33, 84, 11, 7, '#a83e1c') + e(87, 84, 11, 7, '#a83e1c'),
  Volcagrizz: p('M8 90C12 54 28 26 40 16L46 20L54 13L62 20L70 13L80 17C94 28 108 56 112 90Z', '#6b4646') + p('M40 16L46 20L54 13L62 20L70 13L80 17L86 26C80 24 80 36 75 34C71 32 71 24 66 26C62 28 63 40 57 38C52 36 54 25 49 25C44 25 44 34 39 32C36 30 36 24 34 23Z', '#ff8a2b') + p('M46 20L54 13L62 20L70 13L76 16C70 20 66 18 62 23C57 19 51 20 46 20Z', '#ffd257') + flame(60, 17, 0.6) +
    `<circle cx="36" cy="42" r="8" fill="#4f3336"/><circle cx="84" cy="42" r="8" fill="#4f3336"/>` + e(60, 58, 28, 21, '#8a5a52') + e(60, 67, 13, 9.5, '#f0cba8') + line('M42 48l10 5M78 48l-10 5', INK, 3) + eye(48, 57, 4) + eye(72, 57, 4) + e(60, 62, 5, 3.6, INK) + line('M52 70q8 5 16 0', INK, 2.2) + p('M54 71l2.4 5l2.4-4ZM66 71l-2.4 5l-2.4-4Z', '#fff') + line('M18 72l7 5l-3 9M102 72l-7 5l3 9', '#ff8a2b', 3) + e(32, 87, 13, 6, '#4f3336') + e(88, 87, 13, 6, '#4f3336'),
  Kettlecrab: line('M40 18q-6-6 0-12M50 14q-6-6 0-12', '#cfc7c2', 3) + line('M30 76l-10 8M36 80l-7 9M90 76l10 8M84 80l7 9', '#c8432a', 4) + p('M22 56C10 58 4 48 8 38L16 42L18 34C28 38 30 50 22 56Z', '#e8573a') + p('M98 56C110 58 116 48 112 38L104 42L102 34C92 38 90 50 98 56Z', '#e8573a') +
    p('M32 40C34 26 46 22 60 22C74 22 86 26 88 40Z', '#5e7f95') + p('M86 34l12-9l5 5l-13 14Z', '#5e7f95') + `<circle cx="60" cy="19" r="4.4" fill="#e5b13a"/>` + `<rect x="29" y="38" width="62" height="6" rx="3" fill="#e5b13a"/>` + e(60, 62, 36, 21, '#e8573a') + e(60, 70, 25, 11, '#ffb49a') + eyes(60, 57, 12, 4.4) + blush(60, 65, 21) + smile(60, 65, 5),
  Puddlepup: p('M40 34C24 28 14 42 18 62C28 66 38 58 44 46Z', '#2f78c4') + p('M80 34C96 28 106 42 102 62C92 66 82 58 76 46Z', '#2f78c4') + e(60, 74, 20, 14, '#5fa8e6') + e(60, 78, 11, 9, '#e6f5ff') + e(60, 48, 25, 22, '#79bdf0') + e(60, 57, 12, 9, '#e6f5ff') + p('M60 27C54 21 56 14 60 8C64 14 66 21 60 27Z', '#bfe6ff') + e(44, 82, 8, 5, '#79bdf0') + e(76, 82, 8, 5, '#79bdf0') + eyes(60, 46, 11) + blush(60, 55, 19) + e(60, 53, 4, 3, INK) + p('M57 58h6c1 7-1 9-3 9s-4-2-3-9Z', '#f27d8d') + line('M54 57q6 4 12 0', INK, 1.8),
  Tidehound: p('M10 88C2 66 14 34 38 20C34 30 42 30 46 26C46 34 54 30 58 24C64 32 70 32 74 26C78 32 86 30 82 20C106 34 118 66 110 88Z', '#2f78c4') + p('M18 88C14 70 24 48 40 38C38 48 48 46 52 42H68C72 46 82 48 80 38C96 48 106 70 102 88Z', '#5fa8e6') + line('M24 60q6-6 10 0t10 0M96 60q-6-6-10 0t-10 0', '#d8f0ff', 2.6) +
    p('M42 30L34 8L54 22ZM78 30L86 8L66 22Z', '#245f9e') + p('M38 42C38 28 48 22 60 22C72 22 82 28 82 42C82 58 72 72 60 72C48 72 38 58 38 42Z', '#79bdf0') + p('M50 54C50 47 55 47 60 47C65 47 70 47 70 54C70 64 66 71 60 71C54 71 50 64 50 54Z', '#eef9ff') + line('M44 36l9 4M76 36l-9 4', INK, 2.4) + eyes(60, 43, 10, 3.9) + e(60, 52, 4.8, 3.4, INK) + line('M53 60q7 5 14 0', INK, 2) + e(44, 86, 11, 5, '#eef9ff') + e(76, 86, 11, 5, '#eef9ff'),
  Snoozeal: p('M18 78C6 74 2 62 4 54C12 56 18 60 22 68Z', '#6f9ec0') + p('M12 80C16 58 40 46 64 46C92 46 108 60 108 74C108 84 100 86 88 86H26C18 86 11 86 12 80Z', '#8fbcd8') + e(80, 58, 27, 24, '#a9d0e8') + p('M40 84C40 76 54 74 60 78C62 84 54 88 46 88Z', '#6f9ec0') + e(82, 68, 13, 9, '#eaf6fd') +
    line('M64 57q5 5 10 0M88 57q5 5 10 0', INK, 2.4) + e(82, 64, 4, 3, INK) + smile(82, 69, 3.6) + blush(82, 68, 19) + `<g fill="#4a7fae" font-family="system-ui" font-weight="800"><text x="24" y="42" font-size="14">z</text><text x="36" y="30" font-size="19">z</text><text x="52" y="20" font-size="24">z</text></g>` + p('M52 40C54 28 70 24 82 30L104 42L84 38Z', '#e9b949') + `<circle cx="106" cy="43" r="5" fill="#fff"/>`,
  Dizzymoth: flip(p('M56 46C44 16 14 8 6 24C2 40 22 54 54 52Z', '#b79ad6') + p('M56 54C38 52 20 60 24 76C32 88 52 78 58 60Z', '#8f6fb8') + line('M28 32c4-5 12-1 9 5c-4 7-16 3-15-6c2-11 20-12 25 0', '#f6e7ff', 2.6) + `<circle cx="38" cy="70" r="4.6" fill="#f6e7ff"/>` + line('M55 28C50 16 46 14 41 14', '#6c5a4e', 2.4)) +
    e(60, 58, 9, 22, '#e6cfa8') + line('M53 62h14M53 69h13', '#c4a678', 2.4) + e(60, 40, 14, 13, '#f3e2c2') + eyes(60, 39, 6.5, 3.6) + blush(60, 45, 10) + smile(60, 45, 2.8),
  Cloudlamb: line('M46 76v10M74 76v10', '#6b5a6e', 5) + `<g fill="#fff"><circle cx="34" cy="54" r="16"/><circle cx="50" cy="38" r="18"/><circle cx="72" cy="36" r="18"/><circle cx="88" cy="54" r="16"/><circle cx="74" cy="64" r="17"/><circle cx="48" cy="65" r="17"/></g><g fill="#dfe8f3"><circle cx="40" cy="72" r="8"/><circle cx="60" cy="75" r="9"/><circle cx="80" cy="72" r="8"/></g>` + flip(e(40, 48, 9, 5, '#8c7a90', 'transform="rotate(-20 40 48)"')) + e(60, 53, 15, 16, '#f4dcc9') + `<g fill="#fff"><circle cx="52" cy="38" r="7"/><circle cx="60" cy="35" r="8"/><circle cx="68" cy="38" r="7"/></g>` + eyes(60, 52, 7) + blush(60, 59, 11) + p('M57.6 58h4.8l-2.4 2.6Z', '#a06a6a') + smile(60, 62, 3),
  'Snack Berry': e(60, 54, 27, 26, '#e14b6a') + e(50, 46, 7, 9, '#f58aa0', 'transform="rotate(25 50 46)"') + leaf(58, 32, -60, '#58a855', 1.2) + leaf(62, 32, 60, '#3f8f4d', 1.2) + line('M60 32V18', '#7b5236', 4) + p('M88 60a10 10 0 0 1-8 18a14 14 0 0 0 7-18Z', '#fff'),
  'Friend Finder': `<rect x="68" y="58" width="12" height="32" rx="6" transform="rotate(-45 74 74)" fill="#7b5236"/><circle cx="54" cy="42" r="28" fill="#4a7fae"/><circle cx="54" cy="42" r="21" fill="#e6f5ff"/>` + e(54, 48, 11, 9, '#f0894a') + `<circle cx="44" cy="34" r="4.4" fill="#f0894a"/><circle cx="51" cy="30" r="4.4" fill="#f0894a"/><circle cx="58" cy="30" r="4.4" fill="#f0894a"/><circle cx="65" cy="34" r="4.4" fill="#f0894a"/>`,
  'Growth Album': `<rect x="18" y="16" width="84" height="62" rx="6" fill="#8a4f7d"/><rect x="23" y="20" width="35" height="54" rx="3" fill="#fff8ea"/><rect x="62" y="20" width="35" height="54" rx="3" fill="#fff8ea"/>` + leaf(40, 58, 0, '#7cc26a', 0.9) + line('M34 60h12', '#c98d5c', 4) + leaf(80, 48, 0, '#3f8f4d', 1.2) + leaf(80, 50, -60, '#7cc26a', 1.1) + leaf(80, 50, 60, '#7cc26a', 1.1) + line('M80 60V46M72 61h16', '#c98d5c', 4),
  'Energy Lantern': line('M44 24C44 6 76 6 76 24', '#6b5a6e', 4) + `<rect x="38" y="22" width="44" height="8" rx="4" fill="#6b5a6e"/><rect x="42" y="30" width="36" height="42" rx="8" fill="#fff1b5"/><rect x="36" y="70" width="48" height="10" rx="5" fill="#6b5a6e"/>` + p('M64 34l-14 19h9l-4 15l15-20h-9Z', '#ffb52e') + line('M28 40l-10-4M28 54H16M92 40l10-4M92 54h12', '#ffd23f', 4),
  Switcheroo: p('M20 40C24 20 48 10 70 20L74 10L92 32L64 42L67 32C52 26 40 30 34 42Z', '#2f9c95') + p('M100 50C96 70 72 80 50 70L46 80L28 58L56 48L53 58C68 64 80 60 86 48Z', '#ef8f2f'),
  'Helpful Teacher': p('M28 90C28 68 42 60 60 60C78 60 92 68 92 90Z', '#2f9c95') + p('M50 60l10 12l10-12Z', '#fff8ea') + e(60, 38, 21, 23, '#c98d5c') + p('M38 38C34 14 50 8 62 10C78 8 88 20 82 40C78 30 72 24 62 26C50 26 42 28 38 38Z', '#4a3328') + `<circle cx="50" cy="40" r="7" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="70" cy="40" r="7" fill="#fff" stroke="${INK}" stroke-width="2"/>` + line('M57 40h6', INK, 2) + eyes(60, 40, 10, 2.8) + smile(60, 50, 5) + blush(60, 49, 14),
  'Fresh Start': `<circle cx="60" cy="50" r="22" fill="#ffd257"/>` + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x="57" y="12" width="6" height="11" rx="3" fill="#ffb52e" transform="rotate(${a} 60 50)"/>`).join('') + eyes(60, 47, 7, 3.2) + smile(60, 53, 5) + blush(60, 54, 12) + p('M0 74C20 62 38 70 60 70C82 70 100 62 120 74V90H0Z', '#7cc26a'),
};

/** Where each painted creature sits in wildspark.webp, a 4 x 4 sheet. Painted for Codex's Wildspark entry. */
const PAINTED = ['Kindle', 'Pipray', 'Cinderoo', 'Luma', 'Solmane', 'Flarewing', 'Magmahorn', 'Novelle', 'Ripple', 'Reeflet', 'Pluno', 'Bloop', 'Tidalfur', 'Atoll', 'Orcadia', 'Crownfin'];
export function paintedAt(name: string): string | null {
  const i = PAINTED.indexOf(name);
  return i < 0 ? null : `${((i % 4) * 100) / 3}% ${(Math.floor(i / 4) * 100) / 3}%`;
}

export const TYPE_COLOR: Record<string, string> = {
  Grass: '#3f8f4d', Fire: '#d9502a', Water: '#2f78c4', Lightning: '#d99a0b', Metal: '#6f7f90', Fighting: '#b0602c', Colorless: '#8b8194', Item: '#2f9c95', Supporter: '#a8508c',
};
const SKY: Record<string, [string, string]> = {
  Grass: ['#d9f0c4', '#a4d488'], Fire: ['#ffe0bd', '#f5ab7a'], Water: ['#d3ecfb', '#92c8ec'], Lightning: ['#fff2bd', '#f3d166'], Metal: ['#e6eaef', '#b4bec9'], Fighting: ['#f6dcc4', '#d9a176'],
  Colorless: ['#ece6f2', '#c9bfd6'], Item: ['#d5f0ec', '#a2d8d1'], Supporter: ['#f6dcec', '#dfa9cb'],
};
const SYMBOL: Record<EnergyType, string> = {
  Grass: '<path d="M4.5 19.5C3 9 10 4 20.5 4C21 14 16 21 7.5 18.5C9.5 13.5 12 11 15.5 9C11 10 7 13.5 4.5 19.5Z" fill="#fff"/>',
  Fire: '<path d="M12 21.5C6.5 21.5 4.5 17.5 5.5 13.5C6.200 11 8 10 8.200 7C10 8 10.500 9.500 10.500 11C12.500 9 13 6 12 2.500C16.500 5 19.500 10 19 15C18.600 19 16 21.500 12 21.500Z" fill="#fff"/>',
  Water: '<path d="M12 2.500C15.500 7.500 18.500 11 18.500 15A6.500 6.500 0 0 1 5.500 15C5.500 11 8.500 7.500 12 2.500Z" fill="#fff"/>',
  Lightning: '<path d="M14 2L5 13.500H11L9 22L19 10H12.500Z" fill="#fff"/>',
  Metal: '<path d="M2.500 7.500C5 3 19 3 21.500 7.500L14 21H10ZM7 8.500L12 17L17 8.500Z" fill="#fff" fill-rule="evenodd"/><circle cx="12" cy="10" r="2.200" fill="#fff"/>',
  Fighting: '<path d="M5 9a2 2 0 0 1 4 0V6.500a2 2 0 0 1 4 0V6a2 2 0 0 1 4 0V8a2 2 0 0 1 3.500 1V15C20.500 19 18 21.500 14 21.500H11C7 21.500 5 18 5 15Z" fill="#fff"/>',
  Colorless: '<path d="M12 3L14.600 9.200L21.300 9.800L16.200 14.200L17.800 20.800L12 17.200L6.200 20.800L7.800 14.200L2.700 9.800L9.400 9.200Z" fill="#fff"/>',
};

export const energySvg = (t: EnergyType) => `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="${TYPE_COLOR[t]}"/><g transform="translate(3.400 3.400) scale(.717)">${SYMBOL[t]}</g></svg>`;

export function artSvg(name: string, kind: string): string {
  const [hi, lo] = SKY[kind] ?? SKY.Colorless;
  const energy = name.endsWith(' Energy') ? (name.split(' ')[0] as EnergyType) : null;
  const body = energy
    ? `<circle cx="60" cy="45" r="36" fill="#fff" opacity=".35"/><circle cx="60" cy="45" r="29" fill="${TYPE_COLOR[energy]}"/><g transform="translate(39 24) scale(1.750)">${SYMBOL[energy]}</g>`
    : CREATURES[name] ?? '';
  return `<svg viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="120" height="90" fill="${hi}"/><circle cx="60" cy="96" r="62" fill="${lo}" opacity=".55"/><ellipse cx="60" cy="88" rx="46" ry="6" fill="${INK}" opacity=".12"/>${body}</svg>`;
}
export const hasArt = (name: string) => PAINTED.includes(name) || name in CREATURES || name.endsWith(' Energy');
