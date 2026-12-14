// units.js — the Bannerfall roster: seven named heroes with classes, portraits,
// weapons (weapon triangle, durability, status-inflicting tomes), combat arts,
// personal skills, support bonds and growth rates; enemy archetypes and
// bosses; shop stock, consumables and achievements.
export const WEAPONS = {
  ironSword:  { name: 'Iron Sword',   type: 'sword', mt: 5, hit: 90, crit: 0,  rng: [1, 1], uses: 46, price: 460 },
  steelSword: { name: 'Steel Sword',  type: 'sword', mt: 8, hit: 75, crit: 0,  rng: [1, 1], uses: 30, price: 600 },
  dawnblade:  { name: 'Dawnblade ★',  type: 'sword', mt: 9, hit: 95, crit: 10, rng: [1, 1], uses: 40, price: 0 },
  ironLance:  { name: 'Iron Lance',   type: 'lance', mt: 7, hit: 80, crit: 0,  rng: [1, 1], uses: 45, price: 360 },
  javelin:    { name: 'Javelin',      type: 'lance', mt: 6, hit: 65, crit: 0,  rng: [1, 2], uses: 20, price: 400 },
  ironAxe:    { name: 'Iron Axe',     type: 'axe',   mt: 8, hit: 70, crit: 0,  rng: [1, 1], uses: 45, price: 270 },
  handAxe:    { name: 'Hand Axe',     type: 'axe',   mt: 7, hit: 60, crit: 0,  rng: [1, 2], uses: 20, price: 300 },
  ironBow:    { name: 'Iron Bow',     type: 'bow',   mt: 6, hit: 85, crit: 0,  rng: [2, 2], uses: 45, price: 540 },
  longbow:    { name: 'Longbow',      type: 'bow',   mt: 5, hit: 70, crit: 5,  rng: [2, 3], uses: 25, price: 800 },
  fire:       { name: 'Fire Tome',    type: 'tome',  mt: 5, hit: 90, crit: 0,  rng: [1, 2], uses: 40, price: 560, status: 'burn', statusChance: 40 },
  venomTome:  { name: 'Venom Tome',   type: 'tome',  mt: 4, hit: 85, crit: 0,  rng: [1, 2], uses: 30, price: 640, status: 'poison', statusChance: 60 },
  emberTome:  { name: 'Ember Tome',   type: 'tome',  mt: 7, hit: 75, crit: 5,  rng: [1, 2], uses: 25, price: 900, status: 'burn', statusChance: 50 },
  thunder:    { name: 'Thunder Tome', type: 'tome',  mt: 6, hit: 80, crit: 5,  rng: [1, 2], uses: 35, price: 700 },
  healStaff:  { name: 'Heal Staff',   type: 'staff', mt: 0, hit: 100, crit: 0, rng: [1, 1], uses: 30, price: 600 },
  mendStaff:  { name: 'Mend Staff',   type: 'staff', mt: 0, hit: 100, crit: 0, rng: [1, 1], uses: 20, price: 1000 },
};
// Weapon triangle: sword > axe > lance > sword. Bows/tomes/staves are neutral.
const BEATS = { sword: 'axe', axe: 'lance', lance: 'sword' };
export function triangle(aType, bType) {
  if (BEATS[aType] === bType) return 1;
  if (BEATS[bType] === aType) return -1;
  return 0;
}
export const ITEMS = {
  vulnerary: { name: 'Vulnerary', heal: 10, uses: 3, price: 300, desc: 'Restore 10 HP' },
  elixir:    { name: 'Elixir',    heal: 99, uses: 3, price: 900, desc: 'Restore all HP' },
  tonic:     { name: 'War Tonic', heal: 0,  uses: 2, price: 350, desc: '+4 Str/Mag this chapter' },
  seal:      { name: 'Master Seal', heal: 0, uses: 1, price: 2500, desc: 'Promote a Lv 3+ hero' },
  antidote:  { name: 'Antidote', heal: 5, uses: 3, price: 200, desc: 'Cure poison/burn, +5 HP', cure: true },
  pureWater: { name: 'Pure Water', heal: 0, uses: 2, price: 400, desc: '+6 Res this chapter', res: 6 },
};
export const CLASSES = {
  lord:     { label: 'Banner Lord', icon: '⚑', mov: 5, promo: 'Banner Sovereign' },
  knight:   { label: 'Knight',      icon: '♞', mov: 4, promo: 'Aegis General' },
  archer:   { label: 'Archer',      icon: '➶', mov: 5, promo: 'Sky Sniper' },
  mage:     { label: 'Mage',        icon: '✦', mov: 5, promo: 'Storm Sage' },
  cleric:   { label: 'Cleric',      icon: '✚', mov: 5, promo: 'Dawn Bishop' },
  cavalier: { label: 'Cavalier',    icon: '🐎', mov: 7, promo: 'Paladin' },
  rogue:    { label: 'Rogue',       icon: '🗡', mov: 6, promo: 'Nightblade' },
  fighter:  { label: 'Fighter',     icon: '🪓', mov: 5, promo: 'Warrior' },
  soldier:  { label: 'Soldier',     icon: '♟', mov: 5, promo: 'Halberdier' },
  myrmidon: { label: 'Myrmidon',    icon: '⚔', mov: 6, promo: 'Swordmaster' },
  darkmage: { label: 'Dark Mage',   icon: '☾', mov: 5, promo: 'Sorcerer' },
  boss:     { label: 'Warlord',     icon: '♛', mov: 4, promo: '—' },
};
// Six heroes. stats: hp str mag skl spd def res. growths are % per level.
export const HEROES = [
  { id: 'seren', name: 'Seren', cls: 'lord', title: 'Banner Lord of Dawnmere', weapon: 'dawnblade',
    stats: { hp: 24, str: 8, mag: 2, skl: 9, spd: 9, def: 7, res: 4 },
    growths: { hp: 80, str: 55, mag: 20, skl: 60, spd: 55, def: 40, res: 35 },
    art: { name: 'Dawnfall Strike', desc: '+6 dmg, +20 hit', dmg: 6, hit: 20 },
    skill: 'Charisma: allies within 2 tiles +10 hit/avoid',
    colors: { main: '#2563eb', trim: '#fbbf24', hair: '#f59e0b', skin: '#ffd9b3', cape: '#dc2626' },
    quote: 'The banner does not fall while we stand.' },
  { id: 'bram', name: 'Bram', cls: 'knight', title: 'The Wall of Emberford', weapon: 'ironLance',
    stats: { hp: 28, str: 9, mag: 0, skl: 6, spd: 4, def: 12, res: 2 },
    growths: { hp: 90, str: 50, mag: 5, skl: 40, spd: 25, def: 60, res: 25 },
    art: { name: 'Aegis Slam', desc: '+4 dmg, foe -4 Str next turn', dmg: 4, hit: 10 },
    skill: 'Aegis: takes -3 damage from every hit',
    colors: { main: '#64748b', trim: '#38bdf8', hair: '#334155', skin: '#e8b98a', cape: '#1d4ed8' },
    quote: 'Behind me. All of you. Now.' },
  { id: 'wren', name: 'Wren', cls: 'archer', title: 'Hawkeye of the Pine Marches', weapon: 'ironBow',
    stats: { hp: 20, str: 8, mag: 1, skl: 11, spd: 10, def: 5, res: 3 },
    growths: { hp: 65, str: 50, mag: 15, skl: 65, spd: 60, def: 30, res: 30 },
    art: { name: 'Deadeye', desc: '+5 dmg, +35 hit, +15 crit', dmg: 5, hit: 35, crit: 15 },
    skill: 'Hawkeye: +15 hit; bows deal ×3 vs fliers',
    colors: { main: '#16a34a', trim: '#fef08a', hair: '#166534', skin: '#ffd9b3', cape: '#65a30d' },
    quote: 'Count to three. I only need two.' },
  { id: 'isolde', name: 'Isolde', cls: 'mage', title: 'Stormcaller of the Ashen Tower', weapon: 'thunder',
    stats: { hp: 19, str: 1, mag: 10, skl: 8, spd: 8, def: 4, res: 8 },
    growths: { hp: 55, str: 10, mag: 65, skl: 50, spd: 50, def: 25, res: 55 },
    art: { name: 'Meteor Call', desc: '+7 dmg, strikes Res', dmg: 7, hit: 5 },
    skill: 'Stormheart: tomes +2 dmg on hills',
    colors: { main: '#7c3aed', trim: '#f0abfc', hair: '#e9d5ff', skin: '#ffe4c7', cape: '#4c1d95' },
    quote: 'The sky was never neutral. Neither am I.' },
  { id: 'mira', name: 'Mira', cls: 'cleric', title: 'Dawn Sister of the River Chapel', weapon: 'healStaff',
    stats: { hp: 20, str: 2, mag: 9, skl: 7, spd: 9, def: 4, res: 10 },
    growths: { hp: 60, str: 15, mag: 60, skl: 45, spd: 55, def: 30, res: 60 },
    art: { name: 'Radiant Mend', desc: 'Heal an ally for 24 HP', heal: 24 },
    skill: 'Renewal: heals 5 HP at turn start; staff +50%',
    colors: { main: '#f8fafc', trim: '#f59e0b', hair: '#fbbf24', skin: '#ffd9b3', cape: '#fde68a' },
    quote: 'Hold still. The light does the rest.' },
  { id: 'cassian', name: 'Cassian', cls: 'cavalier', title: 'Knight-Errant of the Sun Road', weapon: 'javelin',
    stats: { hp: 25, str: 8, mag: 1, skl: 8, spd: 9, def: 8, res: 4 },
    growths: { hp: 75, str: 50, mag: 20, skl: 50, spd: 55, def: 45, res: 35 },
    art: { name: 'Sunroad Charge', desc: '+5 dmg after moving 4+ tiles', dmg: 5, hit: 10 },
    skill: 'Canto: move again after attacking (half Mov)',
    colors: { main: '#dc2626', trim: '#fde68a', hair: '#7f1d1d', skin: '#e8b98a', cape: '#f97316' },
    quote: 'The road is short when the cause is right.' },
  { id: 'nyx', name: 'Nyx', cls: 'rogue', title: 'The Quiet Knife of Port Sable', weapon: 'steelSword',
    stats: { hp: 21, str: 7, mag: 3, skl: 12, spd: 13, def: 5, res: 5 },
    growths: { hp: 60, str: 45, mag: 30, skl: 60, spd: 70, def: 30, res: 40 },
    art: { name: 'Shadowstep', desc: '+4 dmg, +25 crit, then vanish', dmg: 4, hit: 10, crit: 25 },
    skill: 'Locktouch: opens villages & chests; +20 avoid in forest',
    colors: { main: '#0f766e', trim: '#5eead4', hair: '#134e4a', skin: '#f2c79b', cape: '#115e59' },
    quote: 'You saw nothing. That was the point.' },
];
export const ENEMY_TYPES = {
  fighter:  { cls: 'fighter',  weapon: 'ironAxe',   stats: { hp: 26, str: 9, mag: 0, skl: 5, spd: 6, def: 5, res: 1 }, exp: 28 },
  soldier:  { cls: 'soldier',  weapon: 'ironLance', stats: { hp: 24, str: 7, mag: 0, skl: 7, spd: 7, def: 7, res: 2 }, exp: 26 },
  myrmidon: { cls: 'myrmidon', weapon: 'ironSword', stats: { hp: 21, str: 7, mag: 0, skl: 10, spd: 11, def: 5, res: 3 }, exp: 30 },
  archer:   { cls: 'archer',   weapon: 'ironBow',   stats: { hp: 20, str: 7, mag: 0, skl: 9, spd: 8, def: 5, res: 2 }, exp: 28 },
  darkmage: { cls: 'darkmage', weapon: 'venomTome',      stats: { hp: 20, str: 0, mag: 9, skl: 7, spd: 7, def: 4, res: 7 }, exp: 32 },
  knight:   { cls: 'knight',   weapon: 'ironLance', stats: { hp: 28, str: 9, mag: 0, skl: 6, spd: 4, def: 12, res: 2 }, exp: 36 },
  cavalier: { cls: 'cavalier', weapon: 'ironLance', stats: { hp: 25, str: 8, mag: 0, skl: 7, spd: 9, def: 8, res: 3 }, exp: 34 },
};
export const ENEMY_COLORS = { main: '#b91c1c', trim: '#450a0a', hair: '#1f2937', skin: '#e8b98a', cape: '#7f1d1d' };
export const BOSS_COLORS = { main: '#581c87', trim: '#fbbf24', hair: '#111827', skin: '#d6a679', cape: '#312e81' };
export const SHOP = [
  { kind: 'item', id: 'vulnerary' }, { kind: 'item', id: 'antidote' },
  { kind: 'item', id: 'elixir' }, { kind: 'item', id: 'tonic' },
  { kind: 'item', id: 'pureWater' }, { kind: 'item', id: 'seal' },
  { kind: 'weapon', id: 'steelSword' }, { kind: 'weapon', id: 'javelin' },
  { kind: 'weapon', id: 'longbow' }, { kind: 'weapon', id: 'thunder' },
  { kind: 'weapon', id: 'emberTome' }, { kind: 'weapon', id: 'mendStaff' },
];
// Support bonds: named pairs who fight better side by side. When bonded
// partners stand adjacent, both gain +10 Hit, +10 Crit and +10 Avoid on top
// of the generic adjacent-ally bonus (+5 Hit/Avoid per neighbouring ally).
export const BONDS = [
  { a: 'seren', b: 'bram', name: 'Oathbound' },
  { a: 'wren', b: 'nyx', name: 'Pine & Shadow' },
  { a: 'isolde', b: 'mira', name: 'Storm & Dawn' },
  { a: 'cassian', b: 'seren', name: 'The Sun Road' },
  { a: 'bram', b: 'mira', name: 'Shield & Prayer' },
];
export const STATUS = {
  poison: { name: 'Poison', icon: '☠', color: '#22c55e', tick: 3, turns: 3, desc: '-3 HP at phase start' },
  burn: { name: 'Burn', icon: '♨', color: '#f97316', tick: 4, turns: 2, desc: '-4 HP at phase start' },
};
export const ACHIEVEMENTS = [
  { id: 'first-blood', name: 'First Blood', desc: 'Defeat your first enemy' },
  { id: 'rout', name: 'Clean Sweep', desc: 'Rout a chapter with no hero fallen' },
  { id: 'crit', name: 'Critical!', desc: 'Land a critical hit' },
  { id: 'village', name: 'Village Friend', desc: 'Visit a village for its gift' },
  { id: 'level5', name: 'Seasoned', desc: 'Raise a hero to level 5' },
  { id: 'promote', name: 'Ascendant', desc: 'Promote a hero with a Master Seal' },
  { id: 'swift', name: 'Swift Banner', desc: 'Clear a chapter in 6 turns or fewer' },
  { id: 'campaign', name: 'Bannerfall', desc: 'Finish all three chapters' },
  { id: 'bond', name: 'Bonded Blow', desc: 'Defeat a foe with a support bond active' },
  { id: 'forge', name: 'Master Smith', desc: 'Forge a weapon at the War Camp' },
  { id: 'dragonslayer', name: 'Dragonslayer', desc: 'Defeat an enraged boss' },
  { id: 'hard', name: 'Hard Banner', desc: 'Clear a chapter on Hard difficulty' },
  { id: 'chain', name: 'Banner Chain', desc: 'Build a ×5 hit chain in one battle' },
];
