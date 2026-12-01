// 증바람 증강 목록·설명·아이콘을 CommunityDragon에서 받는다 (cherry-augments.json의 ID 1000 이상).
// 실행: node tools/fetch-augments.mjs → data/augments.json, .cache/augment-icons/{id}.png
import { mkdirSync, existsSync, writeFileSync } from 'node:fs'

const CD = 'https://raw.communitydragon.org/latest/'
const ICONS = '.cache/augment-icons'
const get = async (p) => {
  const r = await fetch(CD + p)
  if (!r.ok) throw new Error(`${r.status} ${p}`)
  return r
}
const json = async (p) => (await get(p)).json()

const [list, listEn, strings, arena] = await Promise.all([
  json('plugins/rcp-be-lol-game-data/global/ko_kr/v1/cherry-augments.json'),
  json('plugins/rcp-be-lol-game-data/global/default/v1/cherry-augments.json'), // 영어 이름 (롤 클라이언트가 영어일 때)
  json('game/ko_kr/data/menu/en_us/lol.stringtable.json').then((s) => s.entries),
  json('cdragon/arena/ko_kr.json').then((a) => new Map(a.augments.map((x) => [x.name, x.desc])))
])

const nameEn = new Map(listEn.map((x) => [x.id, x.nameTRA.trim()]))
const clean = (s) => s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
// 설명문 키: ARAM_ 증강은 kiwi_aram_*, 새 증강은 kiwi_*·kiwi_augment_*·augment_* (summary가 짧고 깔끔해서 먼저)
const SUFFIX = ['kiwi_aram_%_tooltip', 'kiwi_aram_%_summary', 'kiwi_aram_%_desc', 'kiwi_aram_%_description',
  'kiwi_%_summary', 'kiwi_augment_%_description', 'kiwi_%_description', 'kiwi_%_tooltip', 'kiwi_augment_%_tooltip',
  'augment_%_summary', 'augment_%_tooltip',
  'cherry_%_tooltipdescription', 'cherry_%_tooltip', 'cherry_%_summary']

// 게임에서 빠졌지만 CommunityDragon 목록엔 남은 증강 (26.12 특성 삭제 40종, 26.21 13종, 26.23 3종. 공식 패치노트 대조, 2026-11-30)
const REMOVED = new Set([1009,1023,1032,1035,1039,1050,1052,1067,1069,1070,1082,1085,1086,1107,1108,1198,1208,1220,1250,1313,1316,1317,1321,1338,1339,1340,1341,1342,1345,1356,1372,1391,1397,1405,1406,1409,1411,1418,1424,2001,2002,2003,2006,2008,2024,2031,2042,2046,2063,2082,2095,2118,2128,2034,2134,2137])

const augments = list
  // 증바람 증강 = ID 1000 이상 (아레나는 1000 미만). ARAM_ 접두사만 보면 실제 게임에 나오는 증강이 빠진다
  // (2026-11-13 실제 게임 13종 중 7종 누락: 불길한 서약=OminousPact 등). GoH_는 다른 모드, 이름 빈 것도 뺀다
  .filter((x) => x.id >= 1000 && !x.augmentNameId.startsWith('GoH') && x.nameTRA.trim() && !REMOVED.has(x.id))
  .map((x) => {
    const icon = x.augmentSmallIconPath.toLowerCase().replace('/lol-game-data/assets/', 'game/')
    const bases = [x.augmentNameId.replace(/^ARAM_/, '').toLowerCase(), icon.split('/').pop().replace('_small.png', '')]
    const raw = bases.flatMap((b) => SUFFIX.map((k) => strings[k.replace('%', b)])).find((s) => s != null) ?? arena.get(x.nameTRA)
    return {
      id: x.id,
      nameId: x.augmentNameId,
      name: x.nameTRA,
      nameEn: nameEn.get(x.id) ?? x.nameTRA,
      rarity: x.rarity.slice(1).toLowerCase(),
      desc: raw == null ? null : clean(raw),
      icon: `${x.id}.png`,
      _src: icon
    }
  })
  .sort((a, b) => a.id - b.id)

if (!augments.length || new Set(augments.map((a) => a.id)).size !== augments.length ||
    augments.some((a) => !Number.isInteger(a.id) || !['silver', 'gold', 'prismatic'].includes(a.rarity))) {
  throw new Error('Invalid augment IDs or rarities')
}

mkdirSync(ICONS, { recursive: true })
const failed = []
const queue = [...augments]
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let a; (a = queue.shift()); ) {
    const out = `${ICONS}/${a.icon}`
    if (existsSync(out)) continue
    try {
      const large = a._src.replace('_small.png', '_large.png')
      let r = await fetch(CD + large)
      if (!r.ok) r = await get(a._src) // 큰 아이콘이 없으면 서버가 404 대신 522를 주기도 한다
      if (!r.ok) throw new Error(`${r.status} ${large}`)
      writeFileSync(out, Buffer.from(await r.arrayBuffer()))
    } catch (e) {
      failed.push(`${a.nameId}: ${e.message}`)
    }
  }
}))

augments.forEach((a) => delete a._src)
mkdirSync('data', { recursive: true })
writeFileSync('data/augments.json', JSON.stringify(augments, null, 2) + '\n')

const by = {}
augments.forEach((a) => (by[a.rarity] = (by[a.rarity] ?? 0) + 1))
console.log('총', augments.length, by, '설명 없음', augments.filter((a) => a.desc === null).length)
console.log('아이콘 실패', failed.length ? failed : '없음')
