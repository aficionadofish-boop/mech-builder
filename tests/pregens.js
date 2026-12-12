// The seven pregens of pregens.md (v0.48) as build objects, with every number the document lists.
// The officer Symph, the celebrity and the grease monkey from origins.md are added at the end.
// Expected values are copied from the documents (they are the test oracle, not engine output).

const P = (uid, id, extra = {}) => ({ uid, id, grade: 'C', ...extra });
const free = src => ({ free: true, src });

export const PREGENS = [
  {
    name: 'Mara Vance "Long Shot" (Human, Bastion-rail)',
    build: {
      pilot: {
        name: 'Mara Vance', species: 'human', path: [3, 4, 3, 2],
        dots: { species: 'willpower', r2: 'reflex', r4: 'willpower' }, specialty: 'urban', armor: 'medium',
        choices: { 'r3c4:trait': 'sound-constitution' }, hatred: { r4: 'the army that besieged her garrison' },
        gear: { weapons: ['marksman-rifle', 'pistol'], items: ['first-aid-kit', { id: 'med-stim', qty: 3 }, 'emergency-beacon', 'night-vision-goggles', 'survival-kit'] }
      },
      mech: {
        frame: 'heavy', bulkhead: 'military', budget: 'pilot',
        parts: [
          P(1, 'reactor-l'), P(2, 'distributor', free('r3c4:0')), P(3, 'sensors'), P(4, 'life-m'), P(5, 'shield-l'),
          P(6, 'heat-sink', free('r4c3:0')), P(7, 'frame-reinf', free('r4c3:1')),
          P(8, 'railgun', { slot: 'hand-R' }), P(9, 'missile-rack'), P(10, 'autocannon', free('r3c4:1'))
        ],
        pips: { WEP: { 8: 2 }, ENG: 4, SHD: 0 }
      }
    },
    expect: {
      stats: { willpower: 2, reflex: 1, fellowship: 0 }, hp: 8, pilotDodge: 2, pilotMove: 2, initiative: 0,
      willpowerPool: 2, willpowerSpends: 2, dehum: 1, fellowshipPenalty: 0, specialty: 'urban',
      traits: ['chain-of-command', 'sound-constitution', 'hatred', 'fortune'],
      credits: 120, paid: 112, savings: 8, listCost: 143,
      space: '50/50', power: '15/16', pips: 6, move: 4, charge: 8, mechDodge: 2, armor: '0/1/2', integrity: '63/25/30',
      shield: { size: 'L', value: 2, threshold: 2 }, lock: 10, heatShed: 5, freeTurns: 1,
      internals: { 'reactor-l': 10, distributor: 4, sensors: 4, 'life-m': 5, 'shield-l': 6, 'heat-sink': 2 },
      hits: { railgun: 1, 'missile-rack': 0, autocannon: 1 },
      heatBase: 5, gear: { weaponSlots: 2, itemSlots: 5 }
    }
  },
  {
    name: 'Tavik Orrun "Anvil" (Tyrell, Grappler-hammer)',
    build: {
      pilot: {
        name: 'Tavik Orrun', species: 'tyrell', path: [3, 2, 3, 4],
        dots: { species: 'reflex', r2: 'reflex', r4: 'willpower' }, armor: 'heavy',
        choices: { 'species:0:part': 'hammer', 'r3c2:0:part': 'claws' }, hatred: { r4: "the warlord's army" },
        gear: { weapons: ['shotgun', 'knife'], items: ['first-aid-kit', { id: 'med-stim', qty: 3 }, 'emergency-beacon', 'toolkit', 'climbing-kit'] }
      },
      mech: {
        frame: 'heavy', bulkhead: 'reinforced', budget: 'pilot',
        parts: [
          P(1, 'reactor-l'), P(2, 'distributor'), P(3, 'sensors'), P(4, 'life-m'), P(5, 'shield-l', { grade: 'B' }),
          P(6, 'frame-reinf', free('r4c3:1')), P(7, 'heat-sink', free('r4c3:0')), P(8, 'heat-sink'),
          P(9, 'hammer', free('species:0')), P(10, 'claws', free('r3c2:0')), P(11, 'rotary'), P(12, 'rotary')
        ],
        pips: { WEP: { 9: 1 }, ENG: 4, SHD: 1 }
      }
    },
    expect: {
      stats: { reflex: 2, willpower: 1, fellowship: 0 }, hp: 7, pilotDodge: 2, pilotMove: 1, initiative: 1,
      willpowerPool: 1, willpowerSpends: 1, allyReroll: true, dehum: 2, specialty: 'duels',
      traits: ['chain-of-command', 'hatred', 'air-of-authority'],
      credits: 115, paid: 110, savings: 5, listCost: 152,
      space: '46/46', power: '15/16', pips: 6, move: 3, charge: 6, mechDodge: 2, armor: '2/2/2', integrity: '63/25/30',
      shield: { size: 'L', value: 2, threshold: 2 }, lock: 10, heatShed: 5, freeTurns: 1,
      internals: { 'reactor-l': 10, distributor: 4, sensors: 4, 'life-m': 5, 'shield-l': 12, 'heat-sink': 2 },
      moduleArmor: { 'shield-l': 1 },
      hits: { hammer: -1, claws: 1, rotary: 3 },
      heatBase: 6, gear: { weaponSlots: 2, itemSlots: 5 }
    }
  },
  {
    name: 'Liora Vey "Encore" (Symph, Symph-M)',
    build: {
      pilot: {
        name: 'Liora Vey', species: 'symph', path: [1, 1, 1, 1],
        dots: { species: 'willpower', r2: 'fellowship', r4: 'fellowship' }, armor: 'light',
        hatred: { r4: 'the gossip press' },
        gear: { weapons: ['signature-instrument', 'pistol', 'knife'], items: ['first-aid-kit', { id: 'med-stim', qty: 3 }, 'emergency-beacon', 'disguise-kit', 'vacuum-seal'] }
      },
      mech: {
        frame: 'medium', bulkhead: 'reactive', budget: 'pilot',
        parts: [
          P(1, 'reactor-m'), P(2, 'distributor'), P(3, 'sensors'), P(4, 'module-reinf', { target: 'head' }), P(5, 'life-m'),
          P(6, 'tempo'), P(7, 'frame-reinf'), P(8, 'heat-sink'), P(9, 'heat-sink'), P(10, 'ammo-s'),
          P(11, 'amp-m'), P(12, 'autocannon'), P(13, 'missile-rack'), P(14, 'rotary')
        ],
        pips: { ENG: 5 }
      }
    },
    expect: {
      stats: { fellowship: 2, willpower: 1, reflex: 0 }, hp: 5, pilotDodge: 2, pilotMove: 3, initiative: 0,
      willpowerPool: 1, willpowerSpends: 1, allyReroll: true, dehum: 4, fellowshipPenalty: -1, specialty: 'navigation',
      traits: ['decadence', 'hatred', 'sound-constitution', 'endurance'],
      credits: 150, paid: 143, savings: 7, listCost: 143,
      space: '41/42', power: '14/14', pips: 5, move: 9, charge: 18, mechDodge: 3, armor: '2/0/1', integrity: '41/22/26',
      shield: null, lock: 10, heatShed: 6, freeTurns: 2,
      internals: { 'reactor-m': 11, distributor: 7, sensors: 7, 'life-m': 8, tempo: 7, 'heat-sink': 5, 'ammo-s': 7,
        'amp-m': 9, autocannon: 9, 'missile-rack': 9, rotary: 7 },
      moduleArmor: { sensors: 1 },
      hits: { 'amp-m': 0, autocannon: 1, 'missile-rack': 0, rotary: 3 },
      heatBase: 4, gear: { weaponSlots: 2, itemSlots: 5 }
    }
  },
  {
    name: 'Sef Talun "Hush" (Kayarian, Stalker)',
    build: {
      pilot: {
        name: 'Sef Talun', species: 'kayarian', path: [4, 5, 6, 6],
        dots: { species: 'reflex', r2: 'willpower', r4: 'reflex' }, specialty: 'forest', armor: 'light',
        choices: { 'r4c6:0:part': 'laser-s', 'r5c6:trait': 'sharp-eyes' }, hatred: { r4: 'the army he left' },
        sold: ['r2c4:0'],
        gear: { weapons: ['marksman-rifle', 'knife'], items: ['night-vision-goggles', 'climbing-kit', 'survival-kit', 'first-aid-kit', { id: 'med-stim', qty: 3 }] }
      },
      mech: {
        frame: 'light', bulkhead: 'lightweight', budget: 'pilot',
        parts: [
          P(1, 'echobone', free('species:0')), P(2, 'distributor'), P(3, 'sensors'), P(4, 'life-s'), P(5, 'targeting'),
          P(6, 'frame-reinf'), P(7, 'heat-sink'), P(8, 'ammo-s', free('r3c5:0')),
          P(9, 'rotary'), P(10, 'laser-s', free('r4c6:0')),
          P(11, 'torpedo', { torpedoes: 2, ...free('r3c5:1') }), P(12, 'torpedo', { torpedoes: 2 })
        ],
        pips: { WEP: { 10: 2 }, ENG: 2 }
      }
    },
    expect: {
      stats: { reflex: 2, willpower: 1, fellowship: 0 }, hp: 3, pilotDodge: 4, pilotMove: 3, initiative: 3,
      willpowerPool: 1, dehum: 3, fellowshipPenalty: -1, specialty: 'forest',
      traits: ['ambusher', 'hatred', 'sharp-eyes'],
      credits: 91, paid: 82, savings: 9, listCost: 134,
      space: '26/26', power: '7/8', pips: 4, move: 9, charge: 18, mechDodge: 5, armor: '0/0/0', integrity: '30/13/15',
      shield: null, lock: 10, heatShed: 3, freeTurns: 3,
      internals: { echobone: 6, distributor: 4, sensors: 4, 'life-s': 3, targeting: 3, 'heat-sink': 2, 'ammo-s': 4 },
      hits: { rotary: 3, torpedo: 0 }, hitsLocked: { rotary: 4 },
      heatBase: 4, gear: { weaponSlots: 2, itemSlots: 5 }
    }
  },
  {
    name: 'Brakka "Clinch" (Rekar, Wrestler)',
    build: {
      pilot: {
        name: 'Brakka', species: 'rekar', path: [2, 2, 2, 2],
        dots: { species: 'willpower', r2: 'reflex', r4: 'reflex' }, armor: 'heavy',
        choices: { 'r3c2:0:part': 'bolt-gun' }, hatred: { r4: 'the rival champion' },
        gear: { weapons: ['shotgun', 'knife'], items: ['toolkit', 'first-aid-kit', { id: 'med-stim', qty: 3 }, 'emergency-beacon', 'survival-kit'] }
      },
      mech: {
        frame: 'medium', bulkhead: 'reactive', budget: 'pilot',
        parts: [
          P(1, 'reactor-m'), P(2, 'distributor'), P(3, 'sensors'), P(4, 'life-s'), P(5, 'shield-m'), P(6, 'heat-sink'),
          P(7, 'ammo-s'), P(8, 'frame-reinf'),
          P(9, 'bolt-gun', free('r3c2:0')), P(10, 'claws'), P(11, 'autocannon', { grade: 'A' }), P(12, 'missile-rack'), P(13, 'rotary')
        ],
        pips: { ENG: 3, SHD: 2 }
      }
    },
    expect: {
      stats: { reflex: 2, willpower: 1, fellowship: 0 }, hp: 8, pilotDodge: 2, pilotMove: 1, initiative: 2,
      willpowerPool: 1, dehum: 7, fellowshipPenalty: -2, specialty: 'salvage',
      traits: ['muscle-memory', 'hatred', 'fortune'],
      credits: 145, paid: 144, savings: 1, listCost: 154,
      space: '41/42', power: '14/14', pips: 5, move: 7, charge: 14, mechDodge: 3, armor: '2/0/1', integrity: '38/19/23',
      shield: { size: 'M', value: 1, threshold: 2 }, lock: 10, heatShed: 6, freeTurns: 2,
      internals: { 'reactor-m': 8, distributor: 4, sensors: 4, 'life-s': 3, 'shield-m': 4, 'heat-sink': 2, 'ammo-s': 4 },
      hits: { 'bolt-gun': -1, claws: 1, autocannon: 1, 'missile-rack': 0, rotary: 3 },
      strength: { autocannon: 5 },
      gear: { weaponSlots: 2, itemSlots: 5 }
    }
  },
  {
    name: 'TALLY-9 "Nine" (Artificial Being, Lancer)',
    build: {
      pilot: {
        name: 'TALLY-9', species: 'ab', path: [2, 2, 3, 2],
        dots: { species: 'reflex', r2: 'reflex', r4: 'willpower' }, armor: 'medium',
        choices: { 'r3c2:0:part': 'bolt-gun' }, hatred: { r4: 'the besiegers' },
        sold: ['r3c2:0', 'r4c3:1'],
        gear: { weapons: ['marksman-rifle', 'pistol'], items: ['hacking-rig', 'toolkit', 'first-aid-kit', { id: 'med-stim', qty: 3 }, 'emergency-beacon'] }
      },
      mech: {
        frame: 'heavy', bulkhead: 'military', budget: 'pilot',
        parts: [
          P(1, 'reactor-l'), P(2, 'distributor'), P(3, 'sensors'), P(4, 'life-m'), P(5, 'shield-m'),
          P(6, 'heat-sink', free('r4c3:0')), P(7, 'heat-sink'), P(8, 'ammo-s'),
          P(9, 'railgun'), P(10, 'mass-driver'), P(11, 'missile-rack'), P(12, 'rotary')
        ],
        pips: { WEP: { 9: 2 }, ENG: 4, SHD: 0 }
      }
    },
    expect: {
      stats: { reflex: 2, willpower: 1, fellowship: 0 }, hp: 5, pilotDodge: 3, pilotMove: 2, initiative: 1,
      willpowerPool: 1, dehum: 4, fellowshipPenalty: -1, specialty: 'hacking',
      traits: ['muscle-memory', 'hatred', 'fortune'],
      credits: 156, paid: 149, savings: 7, listCost: 153,
      space: '49/50', power: '16/16', pips: 6, move: 4, charge: 8, mechDodge: 2, armor: '0/1/2', integrity: '50/20/24',
      shield: { size: 'M', value: 1, threshold: 0 }, lock: 10, heatShed: 5, freeTurns: 1,
      internals: { 'reactor-l': 10, distributor: 4, sensors: 4, 'life-m': 5, 'shield-m': 4, 'heat-sink': 2, 'ammo-s': 4 },
      hits: { railgun: 1, 'mass-driver': -1, 'missile-rack': 0, rotary: 3 },
      heatBase: 8, gear: { weaponSlots: 2, itemSlots: 5 }
    }
  },
  {
    name: 'Ysolde Carrow "Nightfall" (Nocturn, Missile boat)',
    build: {
      pilot: {
        name: 'Ysolde Carrow', species: 'nocturn', path: [4, 3, 4, 4],
        dots: { species: 'fellowship', r2: 'willpower', r4: 'reflex' }, specialty: 'intimidation', armor: 'light',
        hatred: { r4: 'the House elders' }, vials: 2,
        gear: { weapons: ['pistol', 'knife'], items: ['first-aid-kit', { id: 'med-stim', qty: 3 }, 'emergency-beacon', 'disguise-kit', 'night-vision-goggles'] }
      },
      mech: {
        frame: 'heavy', bulkhead: 'reinforced', budget: 'pilot',
        parts: [
          P(1, 'reactor-l'), P(2, 'distributor'), P(3, 'sensors', { grade: 'A', ...free('r3c3:0') }), P(4, 'life-s'), P(5, 'ammo-m'),
          P(6, 'heat-sink'), P(7, 'heat-sink'), P(8, 'heat-sink'), P(9, 'heat-sink'), P(10, 'heat-sink'),
          P(11, 'missile-rack', free('r2c4:0')), P(12, 'missile-rack'), P(13, 'missile-rack'), P(14, 'missile-rack')
        ],
        pips: { ENG: 6 }
      }
    },
    expect: {
      stats: { fellowship: 1, willpower: 1, reflex: 1 }, hp: 3, pilotDodge: 3, pilotMove: 3, initiative: 1,
      willpowerPool: 1, allyReroll: true, dehum: 3, fellowshipPenalty: -1, specialty: 'intimidation',
      traits: ['ambusher', 'battle-plan', 'hatred', 'air-of-authority'],
      credits: 130, spendVials: 4, paid: 126, savings: 0, listCost: 153,
      space: '46/46', power: '8/16', pips: 6, move: 4, charge: 8, mechDodge: 2, armor: '2/2/2', integrity: '50/20/24',
      shield: null, lock: 14, heatShed: 5, freeTurns: 1,
      internals: { 'reactor-l': 10, distributor: 4, sensors: 4, 'life-s': 3, 'ammo-m': 6, 'heat-sink': 2 },
      hits: { 'missile-rack': 0 },
      heatBase: 0, heatMissiles: 24, gear: { weaponSlots: 2, itemSlots: 5 }
    }
  },

  // ---- origins.md examples
  {
    name: 'origins.md worked character: the officer Symph',
    build: {
      pilot: {
        species: 'symph', path: [3, 3, 3, 4], dots: { species: 'willpower', r2: 'reflex', r4: 'willpower' }, armor: 'medium',
        hatred: { r4: 'the besiegers' },
        gear: { weapons: ['rifle'], items: ['first-aid-kit', { id: 'med-stim', qty: 3 }, 'emergency-beacon'] }
      },
      mech: {
        frame: 'medium', bulkhead: 'reflective', budget: 'pilot',
        parts: [
          P(1, 'reactor-m'), P(2, 'distributor'), P(3, 'sensors', { grade: 'A', ...free('r3c3:0') }), P(4, 'life-m'),
          P(5, 'tempo'), P(6, 'amp-m'), P(7, 'heat-sink', free('r4c3:0')), P(8, 'frame-reinf', free('r4c3:1'))
        ]
      }
    },
    expect: {
      stats: { willpower: 2, reflex: 1, fellowship: 0 }, hp: 6, pilotDodge: 2, pilotMove: 2, initiative: 2,
      willpowerPool: 2, allyReroll: true, dehum: 1,
      credits: 115, paid: 86, savings: 29,
      space: '25/42', power: '12/14', move: 4, mechDodge: 2, armor: '1/2/0', integrity: '38/19/23',
      hits: { 'amp-m': 1 }
    }
  },
  {
    name: 'origins.md example: the celebrity (pilot only)',
    build: {
      pilot: { species: 'nocturn', path: [1, 2, 2, 2], dots: { species: 'fellowship', r2: 'fellowship', r4: 'reflex' }, specialty: 'charm',
        armor: 'light', choices: { 'r3c2:0:part': 'monoblade' }, hatred: { r4: 'the rival she beat' } },
      mech: { frame: null }
    },
    expect: { stats: { fellowship: 2, reflex: 1, willpower: 0 }, credits: 185, dehum: 5, traits: ['decadence', 'hatred', 'fortune'] }
  },
  {
    name: 'origins.md example: the grease monkey (pilot only)',
    build: {
      pilot: { species: 'kayarian', path: [5, 5, 5, 6], dots: { species: 'reflex', r2: 'reflex', r4: 'willpower' }, specialty: 'space',
        armor: 'light', choices: { 'r5c6:trait': 'learned-survivor', 'r5c6:trait:sub': 'space' }, hatred: { r4: 'whoever wiped out her unit' } },
      mech: { frame: 'light' }
    },
    expect: { stats: { reflex: 2, willpower: 1, fellowship: 0 }, credits: 75, dehum: 2, unlocks: ['cascade'],
      pathParts: ['echobone', 'module-reinf', 'ammo-s', 'torpedo', 'reactor-s'] }
  }
];
