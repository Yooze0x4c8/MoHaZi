// 아수라장 통계 사이트 → data/tiers.json (증강 전체 티어), data/champ-stats.json (챔피언·빌드 유형별 잘 맞는/안 맞는 증강)
// 실행: STATS_BASE=<통계 사이트 아수라장 주소> node tools/fetch-stats.mjs  (패치마다 한 번. 그다음 node tools/make-builds.mjs)
// 페이지 HTML에 들어 있는 SvelteKit 데이터를 정규식으로 읽는다. /api는 robots.txt가 막아 쓰지 않는다.
// ponytail: 사이트 구조가 바뀌면 정규식이 빈 값을 내고 아래 검사에서 멈춘다. 그때 정규식을 고친다
import { writeFileSync } from 'node:fs'

const BASE = process.env.STATS_BASE
if (!BASE) throw new Error('STATS_BASE 환경 변수에 통계 사이트 주소를 넣어 주세요')
const get = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return (await r.text()).replace(/description:"(?:[^"\\]|\\.)*"/g, '')   // 설명 안의 괄호·따옴표가 정규식을 헷갈리게 한다
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 증강 티어 페이지: {id:1388,name:"…",nameId:"…",rarity:"prismatic",tier:"A",…}
const augHtml = await get(`${BASE}/augments`)
const tiers = {}
for (const [, id, tier] of augHtml.matchAll(/\{id:(\d+),name:"[^"]*",nameId:"[^"]*",rarity:"\w+",tier:"([SABC])"/g)) tiers[id] = tier
const patch = augHtml.match(/patch:"([\d.]+)"/)?.[1] ?? null
if (Object.keys(tiers).length < 100) throw new Error(`증강 티어가 ${Object.keys(tiers).length}개뿐: 페이지 구조가 바뀐 듯`)

// 챔피언 페이지: builds:[{type:"ap",items:[…],good:[{id,rank,…}…],bad:[…],stats:{tier:"S",…}}, …]
const summary = await (await fetch('https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-summary.json')).json()
const champs = {}
const failed = []
for (const c of summary.filter((c) => c.id > 0 && !c.alias.includes('_'))) {
  try {
    const html = await get(`${BASE}/champion/${c.id}`)
    const at = html.indexOf('builds:[{type:')
    const builds = {}
    if (at >= 0) {
      // 여러 번 나오는 배열은 함수 인자로 빠지고 앞에서 e[0]={id:…,rank:…} 식으로 채워진다 → 변수 이름으로 찾는다
      const vars = {}
      for (const [, v, i, id] of html.slice(0, at).matchAll(/\b([a-z]+)\[(\d+)\]=\{id:(\d+),rank:/g)) (vars[v] ??= [])[+i] = +id
      const ids = (inline, v) => (inline != null ? [...inline.matchAll(/\{id:(\d+),rank:\d+/g)].map((m) => +m[1]) : vars[v] ?? [])   // rank 순서
      const re = /\{type:"(\w+)",items:(?:\[[^\]]*\]|[a-z]+),good:(?:\[(.*?)\]|([a-z]+)),bad:(?:\[(.*?)\]|([a-z]+)),stats:\{tier:"(\w)"/g
      for (const [, type, good, goodVar, bad, badVar, tier] of html.slice(at).matchAll(re))
        builds[type] = { tier, good: ids(good, goodVar).filter(Boolean), bad: ids(bad, badVar).filter(Boolean) }
    }
    if (Object.keys(builds).length) champs[c.alias] = builds
    else failed.push(c.alias)
  } catch (e) {
    failed.push(`${c.alias}(${e.message})`)
  }
  await sleep(300)   // 사이트에 부담 주지 않게 천천히
}
if (failed.length) console.log(`데이터 없음: ${failed.join(", ")}`)
if (Object.keys(champs).length < 100) throw new Error(`챔피언 데이터가 ${Object.keys(champs).length}명뿐: 페이지 구조가 바뀐 듯`)

writeFileSync(new URL('../data/tiers.json', import.meta.url), JSON.stringify({ patch, tiers }) + '\n')
writeFileSync(new URL('../data/champ-stats.json', import.meta.url), JSON.stringify({ patch, champs }) + '\n')
console.log(`패치 ${patch}: 증강 티어 ${Object.keys(tiers).length}개, 챔피언 ${Object.keys(champs).length}명 → data/tiers.json, data/champ-stats.json`)
