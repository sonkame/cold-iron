// Facts and figures used on the page. Sources are listed in the footer.
export const REGIONS = [
  { key: 'limgrave', art: 'wind', name: 'Limgrave', c0: '#2b3820', c1: '#dcd8a8', text: 'Where everyone starts. Long grass, hard wind, and a mounted sentinel near the first road who was fought 277 million times in the first year.' },
  { key: 'liurnia', art: 'water', name: 'Liurnia of the Lakes', c0: '#23404f', c1: '#d6e7ec', text: 'A drowned valley under standing mist. You wade from one side to the other, with a school of sorcery out in the middle of it.' },
  { key: 'caelid', art: 'rot', name: 'Caelid', c0: '#561109', c1: '#f3a26a', text: 'Red sky and swollen ground. A plague called scarlet rot got loose here in the war, and nothing has grown right since.' },
  { key: 'altus', art: 'leaf', name: 'Altus Plateau', c0: '#96691c', c1: '#241505', text: 'High country where the light turns gold and the leaves never stop coming down. The road to the royal capital runs through it.' },
  { key: 'mountaintops', art: 'snow', name: 'Mountaintops of the Giants', c0: '#c3cdd2', c1: '#313c45', text: 'Snow lying over a very old war that the giants lost. Few landmarks, long sightlines, and weather that hides whatever is coming.' },
  { key: 'farum', art: 'storm', name: 'Crumbling Farum Azula', c0: '#25282b', c1: '#d2ccab', text: 'A ruined city held up in the air by a storm that never moves on. Pieces of it have been falling for longer than anyone can say.' },
];

export const ATTRS = ['Vigor', 'Mind', 'Endurance', 'Strength', 'Dexterity', 'Intelligence', 'Faith', 'Arcane'];
// Starting attributes. A character's level is always the sum of the eight minus 79.
export const CLASSES = [
  ['Vagabond', 15, 10, 11, 14, 13, 9, 9, 7], ['Warrior', 11, 12, 11, 10, 16, 10, 8, 9], ['Hero', 14, 9, 12, 16, 9, 7, 8, 11], ['Bandit', 10, 11, 10, 9, 13, 9, 8, 14],
  ['Astrologer', 9, 15, 9, 8, 12, 16, 7, 9], ['Prophet', 10, 14, 8, 11, 10, 7, 16, 10], ['Samurai', 12, 11, 13, 12, 15, 9, 8, 8], ['Prisoner', 11, 12, 11, 11, 14, 14, 6, 9],
  ['Confessor', 10, 13, 10, 12, 12, 9, 14, 9], ['Wretch', 10, 10, 10, 10, 10, 10, 10, 10],
];

// Share of deaths by cause in the first year; one grain is one million deaths.
export const CAUSES = [['69%', 'enemies and characters', 6210], ['15%', 'poison, rot, bleeding and other afflictions', 1350], ['14%', 'falling', 1260], ['2%', 'other players', 180]];

export const YEARS = [
  ['2022', '25 February', 'Elden Ring comes out. In December it is named Game of the Year at The Game Awards.'],
  ['2024', '21 June', 'Shadow of the Erdtree, its one large expansion. Ten million sold within about a year.'],
  ['2025', '30 May', 'Nightreign, a co-op spin-off built around three-player runs. Five million by late July.'],
  ['2026', '28 August', 'Tarnished Edition brings the game and its expansion to Nintendo Switch 2.'],
  ['2028', '3 March', 'Alex Garland’s film for A24 is due in cinemas, shot for IMAX.'],
];

export const ENDINGS = {
  mend: ['You mended it.', 'Four of the six endings put the ring back together. One restores it as it was; the other three set a different rune into it, and the age that follows takes after that rune.'],
  stars: ['You sent it away.', 'One ending hands the ring’s power to the moon and the cold night sky, far from anyone’s reach, and you walk out after it.'],
  burn: ['You burned it.', 'One ending burns down the world and everything in it, so that nothing is ever divided again. It shuts out all the others, unless you find a way to undo it first.'],
};
