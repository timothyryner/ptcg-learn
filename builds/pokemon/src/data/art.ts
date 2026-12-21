import type { CardDef, EnergyType } from '../rules/types';

const TYPE_FILL: Record<EnergyType, string> = {
  Leaf: '#3f9d4a',
  Flame: '#e25b2a',
  Wave: '#2b7de0',
  Volt: '#e0b000',
  Rock: '#a07848',
  Mind: '#8a5ad6',
  Colorless: '#c5c1b7',
};

export function typeColor(type: EnergyType | undefined): string {
  return TYPE_FILL[type ?? 'Colorless'];
}

export function cardArtSvg(card: CardDef): string {
  const fill = typeColor(card.types?.[0] ?? card.energyType);
  const name = card.name.slice(0, 12);
  if (card.category === 'Energy') {
    return `<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="28" fill="${fill}"/><circle cx="40" cy="40" r="16" fill="#fff8"/></svg>`;
  }
  if (card.category === 'Trainer') {
    return `<svg viewBox="0 0 80 80" aria-hidden="true"><rect x="14" y="18" width="52" height="44" rx="8" fill="${fill}"/><path d="M24 40h32" stroke="#fff" stroke-width="4"/></svg>`;
  }
  return `<svg viewBox="0 0 80 80" aria-hidden="true">
    <ellipse cx="40" cy="50" rx="24" ry="18" fill="${fill}"/>
    <circle cx="40" cy="30" r="16" fill="${fill}"/>
    <circle cx="34" cy="28" r="3" fill="#1b1b1b"/>
    <circle cx="46" cy="28" r="3" fill="#1b1b1b"/>
    <text x="40" y="74" text-anchor="middle" font-size="8" fill="#fff">${name}</text>
  </svg>`;
}
