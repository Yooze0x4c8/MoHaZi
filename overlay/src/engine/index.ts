// 추천 엔진: 순수 함수. 빌드 + 증강 태그 + 고른 증강 → 카드별 등급·이유, 추천 카드
export type Grade = 'S' | 'A' | 'B' | 'C'

export type Build = {
  id: string
  name: string
  desc?: string    // 빌드 패널의 한 줄 설명
  style: 'fun' | 'meta'
  default?: boolean
  wantTags: Record<string, number>
  mustHave: number[]
  avoidTags: string[]
  ban?: Record<number, [string, string]>   // 이 챔피언에게 맞지 않는 증강 → C 고정, [이유, 영어 이유]
  stats?: { good: number[]; bad: number[] }   // 이 챔피언·빌드 유형에서 잘 맞는 증강(순위순)·안 맞는 증강 (통계 사이트)
  tiers?: Record<number, Grade>               // 증강 전체 티어 (data/tiers.json, 화면에서 붙인다)
  items?: number[]                            // 기본 추천 아이템 (순서 없음)
  itemsCommon?: boolean                       // 이 챔피언 통계가 없어 빌드 유형 공통 아이템을 쓴 경우
  augItems?: Record<number, number[]>         // 이 챔피언이 그 증강을 고르면 더할 아이템
}

export type Tags = Record<number, string[]>   // 증강 ID → 태그 (data/tags.json)
export type Labels = Record<string, string>   // 태그 → 표시명 (한국어 또는 영어)
export type Lang = 'ko' | 'en'

export type Rated = { id: number; score: number; grade: Grade; reason: string; detail: string; rank?: number }

// 고른 증강에 따라 등급 하한을 올리는 조합. kinds = 빌드 종류(빌드 ID의 '-' 뒤)일 때만
const COMBOS: { when: number; tag?: string; id?: number; kinds?: string[]; min: Grade }[] = [
  { when: 1048, tag: 'crit', min: 'A' },   // 보석 건틀릿: 스킬에도 치명타가 터져서 치명타 증강이 산다
  { when: 1379, id: 3086, kinds: ['enchanter', 'engage'], min: 'A' },   // 꽃피는 새벽의 검 + 벌이다!!! (서폿)
  { when: 3086, id: 1379, kinds: ['enchanter', 'engage'], min: 'A' }
]

// 기획서 출발값. fit·syn은 둘의 비율로 쓰고(통계 없을 때와 등급 구간이 같게), stat은 그 위에 더한다
const WEIGHTS = { fun: { fit: 0.8, syn: 0.1, stat: 0.1 }, meta: { fit: 0.5, syn: 0.1, stat: 0.4 } }
const MUST_BONUS = 1
const AVOID_PENALTY = 1
const SYN_PER_TAG = 0.5
// 통계 점수: 전체 티어 + 이 챔피언 순위 (잘 맞는 1위 1.0, 한 칸마다 −0.05 / 안 맞음 −1)
// ponytail: 통계 사이트 순위·티어로 승률을 대신한다. M4 통계가 생기면 승률로 바꾼다
const TIER_STAT: Record<Grade, number> = { S: 0.3, A: 0.15, B: 0, C: -0.3 }
const RANK_TOP = 1
const RANK_STEP = 0.05
const BAD_STAT = -1
// ponytail: 등급 구간 임시값, 플레이하며 조정
const CUTS: [Grade, number][] = [['S', 0.8], ['A', 0.4], ['B', 0]]

export function rate(id: number, build: Build, tags: Tags, labels: Labels, picked: number[] = [], lang: Lang = 'ko'): Rated {
  const t = (ko: string, en: string) => (lang === 'en' ? en : ko)
  const w = WEIGHTS[build.style]
  const wf = w.fit / (w.fit + w.syn)
  const ws = w.syn / (w.fit + w.syn)
  const banned = build.ban?.[id]
  if (banned) return { id, score: -1, grade: 'C', reason: lang === 'en' ? banned[1] : banned[0], detail: t('이 챔피언엔 비추', 'Bad on this champion') }
  const mine = tags[id] ?? []
  const pickedTags = new Set(picked.flatMap((p) => tags[p] ?? []))

  // 태그별 기여도 (이유 문장에 씀)
  const parts = mine.map((t) => ({
    t,
    v: wf * ((build.wantTags[t] ?? 0) - (build.avoidTags.includes(t) ? AVOID_PENALTY : 0))
  }))
  const must = build.mustHave.includes(id) ? wf * MUST_BONUS : 0
  const syn = ws * Math.min(1, mine.filter((t) => pickedTags.has(t)).length * SYN_PER_TAG)
  const rank = build.stats?.good.indexOf(id) ?? -1
  const champStat = rank >= 0 ? RANK_TOP - RANK_STEP * rank : build.stats?.bad.includes(id) ? BAD_STAT : 0
  const tier = build.tiers?.[id]
  const stat = (w.stat / (w.fit + w.syn)) * ((tier ? TIER_STAT[tier] : 0) + champStat)
  let score = parts.reduce((s, p) => s + p.v, 0) + must + syn + stat
  const kind = build.id.slice(build.id.indexOf('-') + 1)
  const combo = COMBOS.filter((c) => picked.includes(c.when) && (c.id === id || (c.tag && mine.includes(c.tag))) && (!c.kinds || c.kinds.includes(kind)))
    .map((c) => CUTS.find(([g]) => g === c.min)![1])
  const floor = Math.max(score, ...combo)
  const lifted = floor > score
  score = floor
  const grade = CUTS.find(([, c]) => score >= c)?.[0] ?? 'C'

  const name = (t: string) => labels[t] ?? t
  const good = parts.filter((p) => p.v > 0).sort((a, b) => b.v - a.v).slice(0, 2).map((p) => name(p.t))
  const bad = parts.filter((p) => p.v < 0).sort((a, b) => a.v - b.v).slice(0, 2).map((p) => name(p.t))

  // C면 등급을 끌어내린 태그를, 아니면 도움 된 태그를 이유로 보여준다
  const shown = grade === 'C' && bad.length ? bad : good.length ? good : bad
  const core = t(`${build.name} 핵심`, `Core for ${build.name}`)
  let reason = shown.join(' · ') || (mine[0] ? name(mine[0]) : t('특징 없음', 'Nothing notable'))
  let detail =
    grade === 'C' ? (bad.length ? t('빌드와 반대', 'Against build') : t('통계상 약함', 'Weak in stats'))
    : !good.length ? t('빌드와 무관', 'Off-build')
    : grade === 'S' ? core
    : grade === 'A' ? t('빌드에 도움', 'Helps build')
    : t('효과 작음', 'Minor effect')
  if (must) [reason, detail] = [t('필수 증강', 'Must-have'), core]
  else if (lifted) detail = t('고른 증강과 조합', 'Combos with picks')
  else if (rank >= 0 && grade !== 'C') detail = t(`이 챔피언 통계 ${rank + 1}위`, `#${rank + 1} on this champion`)
  else if (champStat < 0 && grade !== 'S') detail = t('이 챔피언 통계 하위', 'Poor on this champion')
  else if (syn > Math.max(0, ...parts.map((p) => p.v)) && grade !== 'C') detail = t('고른 증강과 시너지', 'Synergy with picks')

  return { id, score, grade, reason, detail }
}

// 카드 3장 평가 + 최고 점수 카드 번호 (동점이면 왼쪽). null은 못 알아본 카드 → 등급 없음, 추천 후보에서 빠짐
export function rateCards(ids: (number | null)[], build: Build, tags: Tags, labels: Labels, picked: number[] = [], lang: Lang = 'ko') {
  const cards = ids.map((id) => (id == null ? null : rate(id, build, tags, labels, picked, lang)))
  let pick: number | undefined
  cards.forEach((c, i) => { if (c && (pick == null || c.score > cards[pick]!.score)) pick = i })
  // 같은 등급이어도 점수로 순위를 매긴다 (1 = 가장 좋음, 동점은 같은 순위)
  for (const c of cards) if (c) c.rank = 1 + cards.filter((o) => o && o.score > c.score).length
  return { cards, pick }
}

// 리롤 권장: 세 장 모두 B 이하이고 리롤이 남았을 때. rerolls = 쓸 수 있는 리롤 버튼 수, null = 모름(있다고 본다).
// 못 알아본 카드가 있으면 판단하지 않는다
export function shouldReroll(cards: (Rated | null)[], rerolls: number | null) {
  return rerolls !== 0 && cards.length > 0 && cards.every((c) => c != null && (c.grade === 'B' || c.grade === 'C'))
}

// 빌드 적합도 0~100: 고른 증강의 평균 점수(시너지 제외)를 0~1로 자른 값
export function fitOf(picked: number[], build: Build, tags: Tags, labels: Labels) {
  if (!picked.length) return 0
  const avg = picked.reduce((s, id) => s + rate(id, build, tags, labels).score, 0) / picked.length
  return Math.round(Math.min(1, Math.max(0, avg)) * 100)
}

// ponytail: 임계값·최소 증강 수 임시값, 플레이하며 조정
const SWITCH_GAP = 20
const SWITCH_MIN_PICKED = 2

export type Switch = { to: Build; fromFit: number; toFit: number; why: string }

// 고른 증강이 다른 빌드에 SWITCH_GAP 이상 더 맞으면 그 빌드를 제안 (가장 높은 것 하나)
export function suggestSwitch(picked: number[], current: Build, builds: Build[], tags: Tags, labels: Labels, lang: Lang = 'ko'): Switch | null {
  if (picked.length < SWITCH_MIN_PICKED) return null
  const fromFit = fitOf(picked, current, tags, labels)
  const best = builds
    .filter((b) => b.id !== current.id)
    .map((b) => ({ b, fit: fitOf(picked, b, tags, labels) }))
    .sort((x, y) => y.fit - x.fit)[0]
  if (!best || best.fit - fromFit < SWITCH_GAP) return null

  // 이유: 제안 빌드에 맞는 증강 수 + 가장 많이 기여한 태그 2개
  const fits = picked.filter((id) => rate(id, best.b, tags, labels).score > 0)
  const sum: Record<string, number> = {}
  for (const id of fits) for (const t of tags[id] ?? []) sum[t] = (sum[t] ?? 0) + (best.b.wantTags[t] ?? 0)
  const top = Object.entries(sum).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t]) => labels[t] ?? t)
  const n = picked.length
  const why = lang === 'en'
    ? `${fits.length === n ? `All ${n}` : `${fits.length} of ${n}`} picked augments lean ${top.join(' · ')}.`
    : `${fits.length === n ? `고른 증강 ${n}개가 모두` : `고른 증강 ${n}개 중 ${fits.length}개가`} ${top.join(' · ')} 쪽이에요.`
  return { to: best.b, fromFit, toFit: best.fit, why }
}

// 증강 팁 (data/tips.json): 증강 ID → 팁 목록. champs·builds(빌드 종류 = 빌드 ID의 '-' 뒤, 예: apult)가 있으면
// 그 챔피언·빌드일 때만. 맞는 팁 중 조건이 많은(더 구체적인) 것을 보여준다
export type Tip = { champs?: string[]; builds?: string[]; tip: string; tipEn?: string }
export function tipFor(id: number, champ: string, buildId: string, tips: Record<string, Tip[]>, lang: Lang = 'ko') {
  const kind = buildId.slice(buildId.indexOf('-') + 1)
  const fits = (tips[id] ?? []).filter((t) => (!t.champs || t.champs.includes(champ)) && (!t.builds || t.builds.includes(kind)))
  const n = (t: Tip) => +!!t.champs + +!!t.builds
  const best = fits.sort((a, b) => n(b) - n(a))[0]
  return lang === 'en' ? best?.tipEn ?? best?.tip : best?.tip
}
