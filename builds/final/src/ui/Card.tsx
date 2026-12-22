import { cardOf } from '../data';
import { attackDamage, hpLeft, topOf } from '../rules/engine';
import type { Card, CardInstance, EnergyType, Slot } from '../rules/types';
import { artSvg, energySvg, paintedAt, TYPE_COLOR } from './art';

export const kindOf = (c: Card): string => (c.category === 'Trainer' ? c.trainerType : c.types[0]);
const artCache = new Map<string, string>();
export function Art({ card }: { card: Card }) {
  if (card.category === 'Pokemon' && card.art) return <div class="art"><img class="photo" src={card.art} alt="" draggable={false} /></div>;
  const spot = paintedAt(card.name);
  if (spot) return <div class="art"><i class="paint" style={{ backgroundPosition: spot }} /></div>;
  let svg = artCache.get(card.id);
  if (!svg) artCache.set(card.id, (svg = artSvg(card.name, kindOf(card))));
  return <div class="art" dangerouslySetInnerHTML={{ __html: svg }} />;
}
export function Pip({ type, uid }: { type: EnergyType; uid?: string }) {
  return <span class="pip" role="img" aria-label={`${type} Energy`} data-fly={uid} dangerouslySetInnerHTML={{ __html: energySvg(type) }} />;
}
export const Cost = ({ cost }: { cost: EnergyType[] }) => <span class="cost">{cost.map((t, i) => <Pip key={i} type={t} />)}</span>;

export const stageWord = (c: Card) => c.category === 'Trainer' ? c.trainerType : c.category === 'Energy' ? 'Energy' : c.stage === 'Basic' ? 'Basic' : c.stage === 'Stage1' ? 'Stage 1' : 'Stage 2';

/** A card as it looks in a hand or a pile, laid out like a printed one. All text and shapes, so it stays sharp however small. */
export function CardFace({ card, count }: { card: Card; count?: number }) {
  const mon = card.category === 'Pokemon' ? card : null;
  const long = card.name.length > 10;
  // A family card comes with its own printed face.
  if (mon?.picture) return (
    <div class="face printed">
      <img src={mon.picture} alt={mon.name} draggable={false} />
      {count && count > 1 && <span class="count">×{count}</span>}
    </div>
  );
  return (
    <div class={`face card-${card.category.toLowerCase()}`} style={{ '--type': TYPE_COLOR[kindOf(card)] }}>
      <div class="face-top">
        <span class="stage">{stageWord(card)}</span>
        {mon && <b class="hp-print"><small>HP</small>{mon.hp}<Pip type={mon.types[0]} /></b>}
      </div>
      <div class={`face-name ${long ? 'long' : ''}`}>{card.name}</div>
      <Art card={card} />
      <div class="face-body">
        {mon && mon.attacks.map((a) => <div key={a.name} class={`line ${a.name.length + a.cost.length * 2 > 13 ? 'long' : ''}`}><Cost cost={a.cost} /><span>{a.name}</span><b>{a.damage || ''}</b></div>)}
        {card.category === 'Trainer' && <p>{card.effect}</p>}
        {card.category === 'Energy' && <p class="energy-mark"><Pip type={card.types[0]} /></p>}
      </div>
      {mon && <div class="face-foot">
        <span>weak {mon.weaknesses?.length ? <><Pip type={mon.weaknesses[0].type} />×2</> : '–'}</span>
        <span>retreat {mon.retreat ? <Cost cost={Array(mon.retreat).fill('Colorless')} /> : '–'}</span>
      </div>}
      {count && count > 1 && <span class="count">×{count}</span>}
    </div>
  );
}
export const Back = () => <div class="back"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.4" /><path d="M12 7l1.500 3.500 3.700.300-2.800 2.500.900 3.700L12 15l-3.300 2 .900-3.700-2.800-2.500 3.700-.300z" fill="currentColor" /></svg></div>;

const energyType = (c: CardInstance): EnergyType => { const card = cardOf(c); return card.category === 'Energy' ? card.types[0] : 'Colorless'; };
export const CONDITION_WORD = { poisoned: 'Poisoned', burned: 'Burned', asleep: 'Asleep', paralyzed: 'Paralyzed', confused: 'Confused' };
export const conditionsOf = (x: Slot) => [...(x.poisoned ? ['poisoned' as const] : []), ...(x.burned ? ['burned' as const] : []), ...(x.rotated ? [x.rotated] : [])];

/** A Pokemon on the table. */
export function InPlay({ slot, active }: { slot: Slot; active: boolean }) {
  const card = topOf(slot);
  const left = hpLeft(slot);
  const part = left / card.hp;
  return (
    <div class={`mon ${active ? 'mon-active' : ''}`} style={{ '--type': TYPE_COLOR[card.types[0]] }}>
      <div class="on-table"><CardFace card={card} /></div>
      <div class="mon-name" data-fly={slot.stack[slot.stack.length - 1].uid}><span>{card.name}</span></div>
      <span class="rank">{stageWord(card)}</span>
      {active && <div class="conds">{conditionsOf(slot).map((c) => <span key={c} class={`cond ${c}`}>{CONDITION_WORD[c]}</span>)}</div>}
      <div class="mon-foot">
        <div class="pips">{slot.energy.map((e) => <Pip key={e.uid} uid={e.uid} type={energyType(e)} />)}</div>
        <div class="hp" role="img" aria-label={`${left} of ${card.hp} HP left`}>
          <div class="bar"><i style={{ width: `${part * 100}%`, background: part > 0.5 ? '#4fae5a' : part > 0.25 ? '#e8a916' : '#dd4a3a' }} /></div>
          <b>{left}</b><small>HP</small>
        </div>
      </div>
    </div>
  );
}

export function AttackRow({ slot, foe, index }: { slot: Slot; foe: Slot | null; index: number }) {
  const a = topOf(slot).attacks[index];
  const hit = foe ? attackDamage(slot, a, foe) : { amount: a.damage ?? 0, weakness: false };
  return (
    <>
      <span class="atk-top"><Cost cost={a.cost} /><b class="atk-name">{a.name}</b>{!!hit.amount && <b class={`dmg ${hit.weakness ? 'x2' : ''}`}>{hit.amount}{hit.weakness && <small>×2</small>}</b>}</span>
      {a.effect && <span class="atk-text">{a.effect}</span>}
    </>
  );
}
