// Stand-ins for a family's own cards: made-up names and a one-pixel picture, with every new kind of rule.
import type { Pack } from '../src/data/family';

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
const energy = (id: string, type: 'Metal' | 'Fighting') => ({ id, localId: id, category: 'Energy' as const, energyType: 'Normal' as const, name: `${type} Energy`, types: [type] });
const deck = (id: string, name: string, hero: string, type: 'Metal' | 'Fighting', fuel: string) => ({
  id, name, blurb: 'Test deck.', types: [type], cover: hero,
  cards: ([[hero, 4], ['learn1-31', 4], ['learn1-35', 3], ['learn1-16', 4], ['learn1-15', 3], ['learn1-17', 3], ['learn1-18', 4], ['learn1-19', 3], ['learn1-20', 1], ['learn1-21', 2], ['learn1-22', 4], ['learn1-23', 2], [fuel, 23]] as const)
    .map(([card, count]) => ({ id: card, name: card, count })),
});

export const TEST_PACK: Pack = {
  kind: 'ptcg-learn-cards', version: 1,
  cards: [
    {
      id: 'our-knight', localId: '1', category: 'Pokemon', name: 'Test Knight', hp: 160, types: ['Metal'], stage: 'Basic', retreat: 2, picture: PIXEL, art: PIXEL,
      ability: { name: 'Test Focus', text: 'Attach 1 extra Energy while Active.', kind: 'extraAttach' },
      attacks: [
        { name: 'Test Surge', cost: ['Metal', 'Colorless'], damage: 60, script: [{ kind: 'stripEnergy', coin: true }] },
        { name: 'Test Slam', cost: ['Metal', 'Metal', 'Colorless'], damage: 120, script: [{ kind: 'benchDamage', amount: 30 }] },
      ],
      weaknesses: [{ type: 'Fire', value: '×2' }], resistances: [{ type: 'Grass', value: '-30' }],
    },
    {
      id: 'our-dino', localId: '2', category: 'Pokemon', name: 'Test Dino', hp: 140, types: ['Fighting'], stage: 'Basic', retreat: 2, picture: PIXEL, art: PIXEL,
      ability: { name: 'Test Flex', text: 'Take 30 less damage on the next turn.', kind: 'shield', amount: 30 },
      attacks: [
        { name: 'Test Roar', cost: ['Fighting', 'Colorless'], damage: 40, script: [{ kind: 'condition', condition: 'paralyzed', coin: true }] },
        { name: 'Test Bash', cost: ['Fighting', 'Fighting', 'Colorless'], damage: 90, script: [{ kind: 'perFlex', amount: 30 }] },
      ],
      weaknesses: [{ type: 'Water', value: '×2' }], resistances: [{ type: 'Lightning', value: '-30' }],
    },
    energy('our-metal', 'Metal'), energy('our-fighting', 'Fighting'),
  ],
  decks: [deck('our-knights', 'Test Knights', 'our-knight', 'Metal', 'our-metal'), deck('our-dinos', 'Test Dinos', 'our-dino', 'Fighting', 'our-fighting')],
};
