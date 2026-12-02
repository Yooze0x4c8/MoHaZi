// 모든 챔피언의 빌드 → data/builds.json
// 실행: node tools/make-builds.mjs
// 빌드 = 역할 프리셋 + 챔피언별 덧붙임 태그. 고칠 땐 아래 BUILDS 표만 고치고 다시 돌린다.
// 출력: { "<alias>": { name, builds: Build[] } }. alias는 Live Client rawChampionName의 끝부분과 같다.
import { readFileSync, writeFileSync } from 'node:fs'

const P = {
  // 원거리 딜러
  crit:      { want: { crit: 1, ad: 0.8, attack_speed: 0.7, range: 0.5, damage: 0.4, item: 0.3 }, avoid: ['ap'] },
  onhit:     { want: { on_hit: 1, attack_speed: 1, ad: 0.5, damage: 0.4, item: 0.3 }, avoid: ['ap'] },
  aponhit:   { want: { on_hit: 1, attack_speed: 0.9, ap: 0.8, damage: 0.3 }, avoid: ['crit'] },
  // 물리 스킬
  lethality: { want: { ad: 1, pen: 0.8, ability_haste: 0.7, damage: 0.5, dash: 0.4 }, avoid: ['ap', 'crit'] },
  adcaster:  { want: { ad: 0.9, ability_haste: 1, pen: 0.5, range: 0.4, damage: 0.4 }, avoid: ['ap'] },
  // 근접 전사
  bruiser:   { want: { ad: 0.8, heal: 0.7, tank: 0.6, ability_haste: 0.6, damage: 0.4, dash: 0.3 }, avoid: ['ap'] },
  fighter:   { want: { attack_speed: 0.8, on_hit: 0.8, ad: 0.7, heal: 0.5, damage: 0.3 }, avoid: ['ap'] },
  // 마법사
  burst:     { want: { ap: 1, pen: 0.6, damage: 0.6, ability_haste: 0.6, burn: 0.3 }, avoid: ['ad', 'crit'] },
  mage:      { want: { ap: 1, ability_haste: 0.8, burn: 0.5, damage: 0.4, cc: 0.4, range: 0.4 }, avoid: ['ad', 'crit'] },
  artillery: { want: { ap: 1, range: 1, ability_haste: 0.6, damage: 0.4 }, avoid: ['ad', 'crit'] },
  apassassin:{ want: { ap: 1, dash: 0.6, pen: 0.6, damage: 0.6, ms: 0.4 }, avoid: ['ad', 'crit'] },
  apbruiser: { want: { ap: 0.9, heal: 0.6, ability_haste: 0.6, tank: 0.4, damage: 0.4, burn: 0.3 }, avoid: ['crit'] },
  apult:     { want: { ult_haste: 1, ap: 0.8, ult: 0.7, ability_haste: 0.7 }, avoid: ['crit'] },
  // 탱커·서포터
  tank:      { want: { tank: 1, resist: 0.8, cc: 0.7, shield: 0.4, heal: 0.4, ability_haste: 0.4 }, avoid: ['crit'] },
  aptank:    { want: { tank: 0.9, ap: 0.6, burn: 0.6, resist: 0.5, cc: 0.5 }, avoid: ['crit'] },
  engage:    { want: { cc: 1, tank: 0.8, resist: 0.6, support: 0.6, shield: 0.3, ms: 0.3 }, avoid: ['crit'] },
  enchanter: { want: { support: 1, heal: 0.9, shield: 0.9, ability_haste: 0.7, ap: 0.5, ms: 0.3 }, avoid: ['ad', 'crit'] },
  // 회복·보호막 계수를 키워 황홀한 나비·자비의 일격으로 딜을 넣는다
  healdmg:   { want: { heal_dmg: 1, heal: 0.8, shield: 0.8, support: 0.6, ap: 0.6, ability_haste: 0.5, attack_speed: 0.3 }, avoid: ['ad', 'crit'], must: [3163, 2133] },
  // 무한 반복·대마법사로 쿨을 줄여 기절·에어본을 계속 건다
  cclock:    { want: { ability_haste: 1, cc: 1, tank: 0.5, ap: 0.4, resist: 0.3 }, avoid: ['crit'], must: [1388, 2087] }
}

const NAME = {
  crit: '치명타', onhit: '적중', aponhit: 'AP 적중', lethality: '물리 관통', adcaster: '스킬 물리',
  bruiser: '브루저', fighter: '평타 전사', burst: 'AP 폭딜', mage: 'AP 마법사', artillery: 'AP 포킹',
  apassassin: 'AP 암살', apbruiser: 'AP 브루저', apult: 'AP 무한궁', tank: '탱커', aptank: 'AP 탱커',
  engage: '이니시 서폿', enchanter: '보호 서폿', healdmg: '회복 딜 서폿', cclock: 'CC 무한'
}

// 패널에 보이는 한 줄 설명
const DESC = {
  crit: '치명타 증강으로 평타 한 방을 키워요', onhit: '공격 속도와 적중 효과로 평타를 키워요',
  aponhit: '주문력과 적중 효과로 평타에 마법 피해를 얹어요', lethality: '물리 관통으로 스킬 한 번에 끝내요',
  adcaster: '스킬 가속과 공격력으로 스킬을 자주 써요', bruiser: '체력과 회복으로 앞에서 오래 싸워요',
  fighter: '공격 속도와 흡혈로 평타 싸움을 이겨요', burst: '주문력과 관통으로 콤보 한 번에 터뜨려요',
  mage: '주문력과 스킬 가속으로 스킬을 계속 돌려요', artillery: '사거리와 주문력으로 멀리서 깎아요',
  apassassin: '주문력과 돌진으로 파고들어 끊어요', apbruiser: '주문력과 회복으로 버티며 싸워요',
  apult: '궁 쿨감을 쌓아 궁을 쉬지 않고 깔아요', tank: '체력과 방어 증강으로 앞을 막아요',
  aptank: '체력에 주문력을 더해 버티며 피해를 줘요', engage: '군중 제어와 체력으로 싸움을 열어요',
  enchanter: '회복과 보호막으로 아군을 지켜요', healdmg: '회복·보호막을 키워 나비·자비의 일격으로 딜을 넣어요',
  cclock: '무한 반복·대마법사로 쿨을 줄여 기절·에어본을 계속 걸어요'
}

// 영어판 (롤 클라이언트가 영어일 때). 위 NAME·DESC와 같은 키
const NAME_EN = {
  crit: 'Crit', onhit: 'On-hit', aponhit: 'AP On-hit', lethality: 'Lethality', adcaster: 'AD Caster',
  bruiser: 'Bruiser', fighter: 'Auto Fighter', burst: 'AP Burst', mage: 'AP Mage', artillery: 'AP Poke',
  apassassin: 'AP Assassin', apbruiser: 'AP Bruiser', apult: 'AP Infinite Ult', tank: 'Tank', aptank: 'AP Tank',
  engage: 'Engage Support', enchanter: 'Enchanter', healdmg: 'Heal-Damage Support', cclock: 'Infinite CC'
}
const DESC_EN = {
  crit: 'Crit augments make every auto hit hard', onhit: 'Attack speed and on-hit power up your autos',
  aponhit: 'AP and on-hit add magic damage to autos', lethality: 'Lethality ends fights in one combo',
  adcaster: 'Ability haste and AD to cast often', bruiser: 'Health and healing to fight up front for long',
  fighter: 'Attack speed and lifesteal to win auto trades', burst: 'AP and penetration to burst in one combo',
  mage: 'AP and ability haste to keep casting', artillery: 'Range and AP to whittle from afar',
  apassassin: 'AP and dashes to dive and pick off', apbruiser: 'AP and healing to fight while tanking',
  apult: 'Stack ult haste and keep casting your ult', tank: 'Health and defensive augments to hold the front',
  aptank: 'Health plus AP to tank and deal damage', engage: 'Crowd control and health to start fights',
  enchanter: 'Heals and shields to protect allies', healdmg: 'Boost heals and shields, then deal damage with Butterfly and Mercy',
  cclock: 'Cut cooldowns with Infinite Recursion or Archmage to chain stuns and knock-ups'
}
// 표에 직접 쓴 이름·설명의 영어판
const CUSTOM_EN = {
  '궁 쿨감을 쌓아 궁을 계속 깔아요. 대마법사를 노리면 E는 1레벨만 찍어 두세요': 'Stack ult haste and keep casting your ult. Going for Archmage? Keep E at level 1',
  'AP 코르키': 'AP Corki', 'AP 이즈리얼': 'AP Ezreal', '치명타 배럴': 'Crit Barrel', 'AP 카이사': "AP Kai'Sa",
  'AP 상자': 'AP Boxes', '치명타 전사': 'Crit Fighter', '흡혈 AP': 'Sustain AP', 'AP 미스 포츈': 'AP Miss Fortune'
}
const en = (ko) => { if (!CUSTOM_EN[ko]) throw new Error(`영어판 없음: ${ko}`); return CUSTOM_EN[ko] }

// 챔피언: [프리셋, 덧붙임 태그?, 이름?, 설명?] 목록. 첫 번째가 기본(meta) 빌드, 나머지는 재미(fun) 빌드.
// 덧붙임에 같은 태그가 있으면 덮어쓰고, 프리셋의 피할 태그에서도 뺀다.
const BUILDS = {
  Aatrox: [['bruiser', { heal: 1 }], ['lethality']],
  Ahri: [['apassassin', { heal: 0.3 }], ['burst']],
  Akali: [['apassassin'], ['apbruiser']],
  Akshan: [['crit', { on_hit: 0.4 }], ['lethality'], ['onhit']],
  Alistar: [['engage', { heal: 0.4 }], ['aptank'], ['cclock']],
  Ambessa: [['bruiser', { dash: 0.7 }], ['lethality']],
  Amumu: [['aptank'], ['burst'], ['cclock']],
  Anivia: [['mage', { cc: 0.6 }], ['aptank']],
  Annie: [['burst'], ['aptank', { cc: 0.7 }], ['mage'], ['cclock']],
  Aphelios: [['crit'], ['lethality']],
  Ashe: [['crit', { cc: 0.5 }], ['onhit'], ['apult', { ap: 0.8 }, undefined, '궁 쿨감을 쌓아 궁을 계속 깔아요. 대마법사를 노리면 E는 1레벨만 찍어 두세요']],
  AurelionSol: [['mage', { stack: 1 }], ['burst']],
  Aurora: [['apassassin', { dash: 0.5 }], ['mage']],
  Azir: [['mage', { summon: 0.6, attack_speed: 0.5 }], ['aponhit']],
  Bard: [['enchanter', { ms: 0.6, cc: 0.6, stack: 0.4 }], ['aponhit'], ['aptank'], ['healdmg']],
  Belveth: [['fighter', { attack_speed: 1, stack: 0.5 }], ['bruiser']],
  Blitzcrank: [['engage'], ['aptank'], ['burst'], ['cclock']],
  Brand: [['mage', { burn: 1 }], ['burst']],
  Braum: [['engage', { shield: 0.7 }], ['tank']],
  Briar: [['bruiser', { attack_speed: 0.6, heal: 0.8 }], ['lethality'], ['fighter']],
  Caitlyn: [['crit', { range: 0.8 }], ['lethality']],
  Camille: [['bruiser', { true_dmg: 0.5 }], ['lethality']],
  Cassiopeia: [['mage', { ms: 0.3 }], ['apbruiser']],
  Chogath: [['tank', { stack: 0.6, ult: 0.5 }], ['burst'], ['aptank']],
  Corki: [['adcaster', { crit: 0.4 }], ['burst', {}, 'AP 코르키'], ['crit']],
  Darius: [['bruiser', { stack: 0.5 }], ['tank']],
  Diana: [['apassassin'], ['apbruiser'], ['aponhit']],
  DrMundo: [['tank', { heal: 1 }], ['bruiser']],
  Draven: [['crit', { ad: 1 }], ['lethality']],
  Ekko: [['apassassin'], ['apbruiser'], ['aponhit']],
  Elise: [['apassassin'], ['aptank'], ['mage']],
  Evelynn: [['apassassin'], ['burst']],
  Ezreal: [['adcaster', { on_hit: 0.5 }], ['burst', {}, 'AP 이즈리얼'], ['crit'], ['apult', { ap: 0.8 }, undefined, '궁 쿨감을 쌓아 궁을 계속 깔아요. 대마법사를 노리면 E는 1레벨만 찍어 두세요']],
  FiddleSticks: [['mage', { cc: 0.6 }], ['burst'], ['aptank']],
  Fiora: [['fighter', { true_dmg: 0.6, heal: 0.6 }], ['bruiser']],
  Fizz: [['apassassin'], ['aptank'], ['burst']],
  Galio: [['aptank'], ['burst'], ['cclock']],
  Gangplank: [['crit', { ability_haste: 0.4 }, '치명타 배럴'], ['apult', { ap: 0.8 }, undefined, '궁 쿨감을 쌓아 궁을 계속 깔아요. 대마법사를 노리면 E는 1레벨만 찍어 두세요'], ['lethality']],
  Garen: [['bruiser', { crit: 0.4, ms: 0.4 }], ['crit'], ['tank']],
  Gnar: [['bruiser', { tank: 0.7 }], ['onhit'], ['tank']],
  Gragas: [['apbruiser', { cc: 0.5 }], ['tank'], ['burst']],
  Graves: [['crit', { ad: 1, range: 0 }], ['lethality']],
  Gwen: [['apbruiser', { on_hit: 0.6 }], ['apassassin']],
  Hecarim: [['bruiser', { ms: 1 }], ['tank'], ['lethality']],
  Heimerdinger: [['mage', { summon: 1 }], ['burst']],
  Hwei: [['artillery'], ['mage'], ['burst']],
  Illaoi: [['bruiser', { heal: 0.6 }], ['tank']],
  Irelia: [['fighter', { on_hit: 1, dash: 0.6 }], ['bruiser']],
  Ivern: [['enchanter', { summon: 0.5 }], ['aptank'], ['mage'], ['healdmg']],
  Janna: [['enchanter', { shield: 1 }], ['mage'], ['healdmg'], ['cclock']],
  JarvanIV: [['bruiser', { cc: 0.5 }], ['lethality'], ['tank']],
  Jax: [['fighter'], ['aponhit'], ['bruiser']],
  Jayce: [['adcaster'], ['lethality']],
  Jhin: [['crit', { ad: 1, range: 0.7, attack_speed: 0 }], ['lethality']],
  Jinx: [['crit'], ['onhit']],
  KSante: [['tank', { resist: 0.9 }], ['bruiser']],
  Kaisa: [['onhit', { crit: 0.4 }], ['aponhit', {}, 'AP 카이사'], ['crit']],
  Kalista: [['onhit', { dash: 0.5 }], ['crit']],
  Karma: [['enchanter', { ap: 0.6 }], ['mage'], ['healdmg']],
  Karthus: [['mage', { ult: 0.6 }], ['burst'], ['aptank']],
  Kassadin: [['apassassin', { ability_haste: 0.6 }], ['mage']],
  Katarina: [['apassassin', { on_hit: 0.4 }], ['aponhit'], ['lethality']],
  Kayle: [['aponhit', { ap: 1, range: 0.4 }], ['onhit']],
  Kayn: [['lethality'], ['bruiser']],
  Kennen: [['mage', { cc: 0.6 }], ['aptank'], ['aponhit']],
  Khazix: [['lethality'], ['bruiser']],
  Kindred: [['crit', { on_hit: 0.5, stack: 0.5 }], ['onhit'], ['lethality']],
  Kled: [['bruiser'], ['lethality']],
  KogMaw: [['onhit', { range: 0.6 }], ['artillery'], ['aponhit']],
  Leblanc: [['apassassin'], ['mage']],
  LeeSin: [['bruiser'], ['lethality'], ['tank']],
  Leona: [['engage'], ['aptank'], ['cclock']],
  Lillia: [['apbruiser', { ms: 0.7 }], ['mage'], ['burst']],
  Lissandra: [['mage', { cc: 0.8 }], ['burst'], ['aptank'], ['cclock']],
  // ponytail: Locke·Zaahen은 CommunityDragon 역할군만 보고 정함. 직접 해 보고 고친다
  Locke: [['apassassin'], ['burst']],
  Lucian: [['crit', { dash: 0.4 }], ['lethality'], ['onhit']],
  Lulu: [['enchanter', { shield: 1, attack_speed: 0.3 }], ['mage'], ['aponhit'], ['healdmg']],
  Lux: [['artillery', { shield: 0.3 }], ['enchanter'], ['burst'], ['healdmg'], ['cclock']],
  Malphite: [['tank', { resist: 0.9 }], ['burst'], ['aptank']],
  Malzahar: [['mage', { summon: 0.6 }], ['aptank']],
  Maokai: [['tank', { heal: 0.5 }], ['aptank']],
  MasterYi: [['fighter', { true_dmg: 0.4 }], ['crit'], ['onhit']],
  Mel: [['mage'], ['burst'], ['artillery']],
  Milio: [['enchanter'], ['mage'], ['healdmg']],
  MissFortune: [['crit', { ult: 0.4 }], ['lethality', { ult: 0.6 }], ['burst', { ult: 0.6 }, 'AP 미스 포츈']],
  MonkeyKing: [['bruiser', { crit: 0.4 }], ['crit'], ['tank']],
  Mordekaiser: [['apbruiser', { shield: 0.5 }], ['aptank']],
  Morgana: [['mage', { cc: 0.8, shield: 0.4 }], ['aptank'], ['burst'], ['cclock']],
  Naafiri: [['lethality'], ['bruiser']],
  Nami: [['enchanter'], ['mage'], ['healdmg']],
  Nasus: [['bruiser', { stack: 1, tank: 0.5 }], ['tank']],
  Nautilus: [['engage'], ['aptank'], ['cclock']],
  Neeko: [['burst'], ['mage'], ['aptank'], ['cclock']],
  Nidalee: [['burst', { range: 0.6 }], ['enchanter']],
  Nilah: [['crit', { heal: 0.5, range: 0 }], ['fighter']],
  Nocturne: [['bruiser', { attack_speed: 0.4 }], ['lethality'], ['fighter']],
  Nunu: [['aptank'], ['burst']],
  Olaf: [['bruiser', { attack_speed: 0.4 }], ['tank'], ['fighter']],
  Orianna: [['mage', { shield: 0.4 }], ['burst'], ['enchanter'], ['healdmg']],
  Ornn: [['tank', { item: 0.5 }], ['aptank']],
  Pantheon: [['lethality'], ['bruiser']],
  Poppy: [['tank', { cc: 0.7 }], ['lethality']],
  Pyke: [['lethality', { support: 0.4 }], ['bruiser']],
  Qiyana: [['lethality'], ['bruiser']],
  Quinn: [['lethality', { range: 0.3 }], ['crit'], ['onhit']],
  Rakan: [['engage', { ap: 0.5, ms: 0.5, shield: 0.6 }], ['enchanter'], ['burst'], ['healdmg'], ['cclock']],
  Rammus: [['tank', { resist: 1, ms: 0.6 }], ['aptank'], ['cclock']],
  RekSai: [['bruiser'], ['lethality']],
  Rell: [['engage'], ['aptank'], ['cclock']],
  Renata: [['enchanter', { cc: 0.5 }], ['mage']],
  Renekton: [['bruiser'], ['lethality']],
  Rengar: [['lethality'], ['crit'], ['bruiser']],
  Riven: [['bruiser', { dash: 0.7, shield: 0.4 }], ['lethality']],
  Rumble: [['apbruiser', { burn: 0.8 }], ['burst'], ['aptank']],
  Ryze: [['mage', { ability_haste: 1, tank: 0.4 }], ['aptank'], ['cclock']],
  Samira: [['crit', { dash: 0.5, heal: 0.4 }], ['lethality']],
  Sejuani: [['tank'], ['aptank']],
  Senna: [['crit', { stack: 0.6, range: 0.6 }], ['enchanter'], ['lethality'], ['healdmg']],
  Seraphine: [['enchanter', { ap: 0.8 }], ['mage'], ['artillery'], ['healdmg']],
  Sett: [['bruiser', { tank: 0.6 }], ['tank']],
  Shaco: [['lethality'], ['mage', { summon: 0.8 }, 'AP 상자'], ['crit']],
  Shen: [['tank', { support: 0.5, shield: 0.4 }], ['bruiser']],
  Shyvana: [['fighter', { on_hit: 0.8 }], ['apbruiser', { burn: 0.8 }]],
  Singed: [['aptank', { ms: 0.8 }], ['apbruiser']],
  Sion: [['tank', { cc: 0.8 }], ['lethality']],
  Sivir: [['crit', { on_hit: 0.3 }], ['lethality']],
  Skarner: [['tank', { cc: 0.8 }], ['bruiser']],
  Smolder: [['adcaster', { stack: 1, burn: 0.4 }], ['crit']],
  Sona: [['enchanter', { ap: 0.6 }], ['mage'], ['aponhit'], ['healdmg']],
  Soraka: [['enchanter', { heal: 1 }], ['mage'], ['healdmg']],
  Swain: [['apbruiser', { heal: 0.8, tank: 0.6 }], ['mage'], ['aptank']],
  Sylas: [['apbruiser', { ult: 0.6 }], ['apassassin'], ['aptank']],
  Syndra: [['burst'], ['mage']],
  TahmKench: [['tank', { heal: 0.6, shield: 0.5 }], ['aptank']],
  Taliyah: [['mage'], ['burst']],
  Talon: [['lethality'], ['bruiser']],
  Taric: [['engage', { heal: 0.6, shield: 0.6 }], ['enchanter'], ['healdmg'], ['cclock']],
  Teemo: [['aponhit', { burn: 0.6 }], ['onhit'], ['mage']],
  Thresh: [['engage'], ['aptank'], ['enchanter'], ['cclock']],
  Tristana: [['crit'], ['lethality'], ['burst']],
  Trundle: [['fighter', { heal: 0.6, tank: 0.5 }], ['tank']],
  Tryndamere: [['fighter', { crit: 1, on_hit: 0.3 }, '치명타 전사'], ['bruiser']],
  TwistedFate: [['mage'], ['onhit'], ['aponhit']],
  Twitch: [['crit', { on_hit: 0.4 }], ['aponhit'], ['lethality']],
  Udyr: [['fighter', { tank: 0.5 }], ['tank'], ['aptank']],
  Urgot: [['bruiser', { tank: 0.7 }], ['tank']],
  Varus: [['adcaster', { range: 0.6 }], ['onhit'], ['aponhit']],
  Vayne: [['onhit', { true_dmg: 0.6, crit: 0.5 }], ['crit']],
  Veigar: [['burst', { stack: 1 }], ['mage'], ['aptank'], ['cclock']],
  Velkoz: [['artillery', { true_dmg: 0.6 }], ['burst'], ['mage']],
  Vex: [['burst'], ['mage']],
  Vi: [['bruiser'], ['lethality']],
  Viego: [['fighter', { on_hit: 0.8, crit: 0.3 }], ['crit']],
  Viktor: [['mage'], ['artillery'], ['burst']],
  Vladimir: [['mage', { heal: 0.8, tank: 0.4 }, '흡혈 AP'], ['burst']],
  Volibear: [['fighter', { tank: 0.6, on_hit: 0.7 }], ['aptank']],
  Warwick: [['fighter', { heal: 0.8 }], ['tank']],
  Xayah: [['crit'], ['lethality']],
  Xerath: [['artillery'], ['burst']],
  XinZhao: [['bruiser', { attack_speed: 0.5 }], ['fighter'], ['crit']],
  Yasuo: [['crit', { dash: 0.6, attack_speed: 0.8, range: 0 }], ['bruiser']],
  Yone: [['crit', { dash: 0.5, attack_speed: 0.8, range: 0 }], ['bruiser']],
  Yorick: [['bruiser', { summon: 1 }], ['tank']],
  Yunara: [['onhit', { crit: 0.6 }], ['crit']],
  Yuumi: [['enchanter'], ['mage'], ['healdmg']],
  Zaahen: [['bruiser'], ['lethality']],
  Zac: [['tank', { heal: 0.6 }], ['aptank']],
  Zed: [['lethality'], ['bruiser']],
  Zeri: [['crit', { ms: 0.5 }], ['onhit']],
  Ziggs: [['artillery'], ['burst'], ['mage']],
  Zilean: [['enchanter', { ability_haste: 1 }], ['burst'], ['mage']],
  Zoe: [['burst', { range: 0.6 }], ['artillery']],
  Zyra: [['mage', { summon: 0.8 }], ['burst']]
}

// 챔피언별로 맞지 않는 증강 → C 고정. champs = 그 챔피언 모든 빌드, presets = 그 프리셋 빌드(except 챔피언 빼고)
// ponytail: 챔피언 목록은 플레이 감으로 정함. 해 보며 더하고 뺀다
const BAN = {
  // 기본으로 돌아가기: 궁극기 봉인
  1004: {
    why: ['궁극기 의존도가 높아요', 'Relies on ult'], presets: ['apult'],
    champs: ['Aatrox', 'Amumu', 'Annie', 'Chogath', 'Darius', 'Evelynn', 'FiddleSticks', 'Galio', 'Jhin', 'Karthus', 'Katarina',
      'Kayle', 'Kennen', 'Kindred', 'Kled', 'Malphite', 'Malzahar', 'MissFortune', 'Neeko', 'Nocturne', 'Nunu', 'Orianna', 'Rell',
      'Riven', 'Samira', 'Sejuani', 'Seraphine', 'Shen', 'Sion', 'Sona', 'Soraka', 'Swain', 'Sylas', 'Taric', 'Tryndamere', 'Urgot',
      'Veigar', 'Vi', 'Warwick', 'Xerath', 'Yasuo', 'Zed', 'Zilean']
  },
  // 마법 명사수: 평타를 잘 안 치는 마법사 빌드
  1129: {
    why: ['평타를 잘 안 쳐요', 'Rarely auto attacks'], presets: ['burst', 'mage', 'artillery', 'apult', 'enchanter'],
    except: ['Ashe', 'Azir', 'Bard', 'Corki', 'Ezreal', 'Kayle', 'Senna', 'Teemo', 'TwistedFate']
  },
  // 더블 타임: 서로 다른 피해 스킬 2개를 빠르게 맞히기 어려운 챔피언
  3036: {
    why: ['피해 스킬 2개를 연달아 맞히기 어려워요', 'Hard to land two damaging abilities'],
    champs: ['Aphelios', 'Ashe', 'Bard', 'Ivern', 'Kayle', 'MasterYi', 'Milio', 'Rammus', 'Sona', 'Soraka', 'Taric', 'Tryndamere',
      'Twitch', 'Vayne', 'Yuumi']
  },
  // 노련한 저격수: 카서스는 멀리서 맞힐 스킬이 없다
  1113: { why: ['멀리서 맞힐 스킬이 없어요', 'No long-range hits to refund'], champs: ['Karthus'] }
}
// 챔피언 모든 빌드의 필수 증강 (S)
const MUST = { Katarina: [1112] }   // 궁극의 저지 불가: 궁 도중 끊기지 않는다

// 우리 빌드 종류 → 통계 사이트 빌드 유형 (앞에서부터 그 챔피언에게 있는 첫 유형). data/champ-stats.json은 tools/fetch-stats.mjs가 만든다
const STAT_TYPES = {
  burst: ['ap'], mage: ['ap'], artillery: ['ap'], apassassin: ['ap'], apult: ['ap'], aponhit: ['mixed', 'ap'],
  apbruiser: ['ap_bruiser', 'ap'], aptank: ['ap_bruiser', 'tank'],
  crit: ['ad'], onhit: ['ad', 'mixed'], lethality: ['ad'], adcaster: ['ad'], fighter: ['ad', 'ad_bruiser'], bruiser: ['ad_bruiser', 'ad'],
  tank: ['tank'], engage: ['tank', 'support'], cclock: ['tank', 'support', 'ap'], enchanter: ['support'], healdmg: ['support']
}
const champStats = JSON.parse(readFileSync(new URL('../data/champ-stats.json', import.meta.url), 'utf8')).champs
const typeOf = (alias, preset) => (STAT_TYPES[preset] ?? []).find((t) => champStats[alias]?.[t])
const statsOf = (alias, preset) => {
  const type = typeOf(alias, preset)
  return type && { good: champStats[alias][type].good, bad: champStats[alias][type].bad }
}

// 추천 아이템 (순서 없음). 기본 = 그 챔피언·빌드 유형의 통계 아이템, 없으면 그 유형에서 여러 챔피언이 가장 많이 가는 6개
const commonItems = {}
for (const type of new Set(Object.values(STAT_TYPES).flat())) {
  const n = {}
  for (const c of Object.values(champStats)) for (const id of c[type]?.items ?? []) n[id] = (n[id] ?? 0) + 1
  commonItems[type] = Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => +id)
}
// 공통 아이템을 가져올 유형이 첫 유형과 다른 빌드 (평타 전사의 'ad' 공통은 원딜 아이템이라 맞지 않는다)
const COMMON_TYPE = { fighter: 'ad_bruiser' }
const coreItems = (alias, preset) => {
  const type = typeOf(alias, preset)
  return type ? { items: champStats[alias][type].items } : { items: commonItems[COMMON_TYPE[preset] ?? STAT_TYPES[preset][0]], itemsCommon: true }
}

// 증강을 고르면 더할 아이템. champs가 없으면 모든 챔피언. 아이템은 한국어 이름(CommunityDragon), 없는 이름이면 멈춘다
// 통계 사이트의 '그 증강을 골랐을 때 따로 사는 아이템'은 챔피언별로 자동으로 더해진다. 여기엔 그 밖의 것만 적는다
const AUG_ITEMS = [
  // 업그레이드 증강: 그 아이템을 산다 (눈덩이 업그레이드는 아이템이 아니고, 즈롯 차원문은 지금 상점에 없다)
  { aug: 1318, items: ['존야의 모래시계'] },
  { aug: 1319, items: ['태양불꽃 방패', '공허한 광휘'] },
  { aug: 1320, items: ['징수의 총'] },
  { aug: 1336, items: ['무한의 대검'] },
  { aug: 1379, items: ['꽃피는 새벽의 검'] },
  { aug: 1996, items: ['광휘의 검'] },
  { aug: 2140, items: ['굶주린 히드라'] },
  { aug: 2143, items: ['갈라진 하늘'] },
  { aug: 2157, items: ['죽음의 무도'] },
  { aug: 3150, items: ['폭풍 쇄도'] },
  { aug: 7007, items: ['죽음불꽃 손아귀'] },
  { aug: 7009, items: ['활력증진의 펜던트'] },
  // 챔피언별
  { aug: 3086, champs: ['Volibear'], items: ['스태틱의 단검'] },   // 벌이다!!!: 스태틱 전류가 벌을 터뜨린다
  { aug: 1029, champs: ['TahmKench'], items: ['황혼과 새벽'] }      // 환영 무기
]

const itemList = (l) => fetch(`https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/${l}/v1/items.json`).then((r) => r.json())
const [itemsKo, itemsEn] = await Promise.all([itemList('ko_kr'), itemList('default')])
const itemId = (name) => {
  const ids = itemsKo.filter((i) => i.name === name).map((i) => i.id).sort((a, b) => a - b)   // 같은 이름이 여러 모드에 있다 → 가장 작은(기본) ID
  if (!ids.length) throw new Error(`없는 아이템: ${name}`)
  return ids[0]
}
const rules = AUG_ITEMS.map((r) => ({ ...r, ids: r.items.map(itemId) }))
const augItemsOf = (alias, preset) => {
  const type = typeOf(alias, preset)
  const m = {}
  const add = (aug, ids) => { m[aug] = [...new Set([...(m[aug] ?? []), ...ids])] }
  if (type) for (const [aug, ids] of Object.entries(champStats[alias][type].sig ?? {})) add(aug, ids)
  for (const r of rules) if (r.champs?.includes(alias)) add(r.aug, r.ids)
  return m
}

// 표에 없는 새 챔피언은 역할군으로 기본 빌드 하나
const BY_ROLE = { marksman: 'crit', mage: 'mage', assassin: 'lethality', fighter: 'bruiser', tank: 'tank', support: 'enchanter' }

const summary = (l) => fetch(`https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/${l}/v1/champion-summary.json`).then((r) => r.json())
const [ko, enList] = await Promise.all([summary('ko_kr'), summary('default')])
const nameEn = new Map(enList.map((c) => [c.id, c.name]))
const champs = ko.filter((c) => c.id > 0 && !c.alias.includes('_')) // Jade_* 등 특수 모드 제외
const labels = JSON.parse(readFileSync(new URL('../data/tags.json', import.meta.url), 'utf8')).labels

const out = {}
const guessed = []
for (const c of champs) {
  let rows = BUILDS[c.alias]
  if (!rows) {
    rows = [[BY_ROLE[c.roles?.[0]] ?? 'bruiser']]
    guessed.push(c.alias)
  }
  const builds = rows.map(([preset, extra = {}, name, desc], i) => {
    const p = P[preset]
    if (!p) throw new Error(`${c.alias}: 없는 프리셋 ${preset}`)
    const wantTags = Object.fromEntries(Object.entries({ ...p.want, ...extra }).filter(([, v]) => v > 0))
    for (const t of Object.keys(wantTags)) if (!labels[t]) throw new Error(`${c.alias}: 없는 태그 ${t}`)
    return {
      id: `${c.alias}-${preset}`,
      name: name ?? NAME[preset],
      desc: desc ?? DESC[preset],
      nameEn: name ? en(name) : NAME_EN[preset],
      descEn: desc ? en(desc) : DESC_EN[preset],
      style: i === 0 ? 'meta' : 'fun',
      default: i === 0,
      wantTags,
      mustHave: [...(MUST[c.alias] ?? []), ...(p.must ?? [])],
      avoidTags: p.avoid.filter((t) => !(t in extra)),
      ban: Object.fromEntries(Object.entries(BAN)
        .filter(([, b]) => b.champs?.includes(c.alias) || (b.presets?.includes(preset) && !b.except?.includes(c.alias)))
        .map(([id, b]) => [id, b.why])),
      ...(statsOf(c.alias, preset) && { stats: statsOf(c.alias, preset) }),
      ...coreItems(c.alias, preset),
      augItems: augItemsOf(c.alias, preset)
    }
  })
  out[c.alias] = { name: c.name, nameEn: nameEn.get(c.id) ?? c.alias, builds }
}
const unknown = [...Object.keys(BUILDS), ...Object.keys(MUST), ...Object.values(BAN).flatMap((b) => [...(b.champs ?? []), ...(b.except ?? [])]),
  ...rules.flatMap((r) => r.champs ?? [])]
  .filter((a) => !out[a])
if (unknown.length) throw new Error(`표에만 있고 챔피언 목록에 없음: ${unknown.join(', ')}`)

writeFileSync(new URL('../data/builds.json', import.meta.url), JSON.stringify(out, null, 1) + '\n')

// data/items.json: 쓰이는 아이템의 이름·아이콘 + 모든 챔피언 공통 증강 → 아이템
const augItems = {}
for (const r of rules) if (!r.champs) augItems[r.aug] = [...new Set([...(augItems[r.aug] ?? []), ...r.ids])]
const used = new Set([...Object.values(augItems).flat(),
  ...Object.values(out).flatMap((c) => c.builds.flatMap((b) => [...b.items, ...Object.values(b.augItems).flat()]))])
const enName = new Map(itemsEn.map((i) => [i.id, i.name]))
const ICON = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/'
const items = {}
for (const id of [...used].sort((a, b) => a - b)) {
  const it = itemsKo.find((i) => i.id === id)
  if (!it) { console.log(`아이템 정보 없음: ${id}`); continue }
  items[id] = { name: it.name, nameEn: enName.get(id) ?? it.name, icon: ICON + it.iconPath.replace('/lol-game-data/assets/', '').toLowerCase() }
}
writeFileSync(new URL('../data/items.json', import.meta.url), JSON.stringify({ items, augItems }, null, 1) + '\n')
console.log(`아이템 ${Object.keys(items).length}개 → data/items.json`)
const n = Object.values(out).reduce((s, c) => s + c.builds.length, 0)
console.log(`챔피언 ${champs.length}명, 빌드 ${n}개 → data/builds.json`)
if (guessed.length) console.log(`표에 없어 역할군으로 정함: ${guessed.join(', ')}`)
