// Writes every picture to one page, for looking at the art on its own.
import { writeFileSync } from 'node:fs';
import { CARDS } from '../src/data';
import { artSvg } from '../src/ui/art';
const kind = (c: (typeof CARDS)[number]) => (c.category === 'Trainer' ? c.trainerType : c.types[0]);
writeFileSync(process.argv[2], `<body style="margin:0;display:grid;grid-template-columns:repeat(6,1fr);gap:6px;font:14px system-ui">${CARDS.map((c) => `<div>${artSvg(c.name, kind(c))}${c.name}</div>`).join('')}`);
