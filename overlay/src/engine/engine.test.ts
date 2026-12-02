// 실행: npm test (Node 내장 테스트, 갱플 예시 빌드 기준)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rate, rateCards, tipFor, shouldReroll, suggestSwitch, type Build, type Tags } from './index.ts'

const gp: Build = {
  id: 'gp-ap-ult', name: 'AP 무한궁 갱플', style: 'fun',
  wantTags: { ult_haste: 1.0, ap: 0.8, ability_haste: 0.6 }, mustHave: [], avoidTags: ['crit']
}
const labels = { ult_haste: '궁 쿨감', ap: 'AP', ability_haste: '스킬 가속', crit: '치명타', tank: '탱', ms: '이동 속도' }
const tags: Tags = {
  1: ['ult_haste'],
  2: ['ap'],
  3: ['ability_haste'],
  4: ['crit'],
  5: ['ms'],
  6: ['ult_haste', 'ability_haste'],
  7: ['tank'],
  8: ['tank'],
  9: ['ability_haste', 'crit']
}

test('등급: 핵심 태그 S, 보조 A, 무관 B, 반대 C', () => {
  assert.equal(rate(1, gp, tags, labels).grade, 'S')
  assert.equal(rate(2, gp, tags, labels).grade, 'A')
  assert.equal(rate(3, gp, tags, labels).grade, 'A')
  assert.equal(rate(5, gp, tags, labels).grade, 'B')
  assert.equal(rate(4, gp, tags, labels).grade, 'C')
})

test('이유: 기여 큰 태그 순, 템플릿 문장', () => {
  assert.deepEqual(pick(rate(6, gp, tags, labels)), ['궁 쿨감 · 스킬 가속', 'AP 무한궁 갱플 핵심'])
  assert.deepEqual(pick(rate(5, gp, tags, labels)), ['이동 속도', '빌드와 무관'])
  assert.deepEqual(pick(rate(4, gp, tags, labels)), ['치명타', '빌드와 반대'])
  assert.deepEqual(pick(rate(99, gp, tags, labels)), ['특징 없음', '빌드와 무관'])
  // 좋은 태그가 섞여 있어도 C면 피할 태그를 보여준다
  assert.deepEqual(pick(rate(9, gp, tags, labels)), ['치명타', '빌드와 반대'])
})

test('추천: 세 장 중 최고 점수 카드', () => {
  assert.equal(rateCards([2, 1, 4], gp, tags, labels).pick, 1)
  // 못 알아본 카드는 등급 없이 빠진다
  const r = rateCards([2, null, 4], gp, tags, labels)
  assert.equal(r.cards[1], null)
  assert.equal(r.pick, 0)
  // 순위: 점수 순, 못 알아본 카드는 순위 없음
  assert.deepEqual(rateCards([2, 1, 4], gp, tags, labels).cards.map((c) => c?.rank), [2, 1, 3])
})

test('증강 팁: 챔피언·빌드 조건이 맞는 것 중 더 구체적인 팁', () => {
  const tips = { 7: [{ tip: '공통' }, { champs: ['Ekko'], tip: '에코용' }, { champs: ['Ekko'], builds: ['apult'], tip: '에코 무한궁' }] }
  assert.equal(tipFor(7, 'Ekko', 'Ekko-burst', tips), '에코용')
  assert.equal(tipFor(7, 'Ekko', 'Ekko-apult', tips), '에코 무한궁')
  assert.equal(tipFor(7, 'Annie', 'Annie-apult', tips), '공통')
  assert.equal(tipFor(8, 'Ekko', 'Ekko-burst', tips), undefined)
})

test('리롤 권장: 세 장 모두 B 이하이고 리롤이 남았을 때만', () => {
  const low = rateCards([5, 4, 7], gp, tags, labels).cards
  assert.equal(shouldReroll(low, 1), true)
  assert.equal(shouldReroll(low, null), true)
  assert.equal(shouldReroll(low, 0), false)
  assert.equal(shouldReroll(rateCards([5, 4, 2], gp, tags, labels).cards, 1), false) // A가 하나 있음
  assert.equal(shouldReroll(rateCards([5, 4, null], gp, tags, labels).cards, 1), false) // 못 알아본 카드
})

test('필수 증강 보너스', () => {
  const r = rate(5, { ...gp, mustHave: [5] }, tags, labels)
  assert.equal(r.grade, 'S')
  assert.equal(r.reason, '필수 증강')
})

test('시너지: 고른 증강과 태그가 겹치면 점수가 오르고 이유가 바뀐다', () => {
  const before = rate(7, gp, tags, labels)
  const after = rate(7, gp, tags, labels, [8])
  assert.ok(after.score > before.score)
  assert.equal(after.detail, '고른 증강과 시너지')
})

const pick = (r: { reason: string; detail: string }) => [r.reason, r.detail]

test('전환 제안: 고른 증강이 다른 빌드에 훨씬 맞으면 제안', () => {
  const crit: Build = { id: 'crit', name: '치명타', style: 'meta', wantTags: { crit: 1 }, mustHave: [], avoidTags: ['ap'] }
  const s = suggestSwitch([1, 2], crit, [crit, gp], tags, labels)
  assert.equal(s?.to.id, gp.id)
  assert.ok(s!.toFit - s!.fromFit >= 20)
  assert.equal(s!.why, '고른 증강 2개가 모두 궁 쿨감 · AP 쪽이에요.')
  // 지금 빌드가 이미 제일 맞으면, 또는 고른 증강이 1개면 제안하지 않는다
  assert.equal(suggestSwitch([1, 2], gp, [crit, gp], tags, labels), null)
  assert.equal(suggestSwitch([1], crit, [crit, gp], tags, labels), null)
})

test('챔피언 규칙: 빼는 증강은 C + 이유, 고른 증강 조합은 등급 하한', () => {
  const b: Build = { ...gp, ban: { 1: ['궁극기 의존', 'Relies on ult'] } }
  assert.deepEqual(pick(rate(1, b, tags, labels)), ['궁극기 의존', '이 챔피언엔 비추'])
  assert.equal(rate(1, b, tags, labels, [], 'en').reason, 'Relies on ult')
  // 보석 건틀릿(1048)을 고르면 치명타 증강이 최소 A
  assert.equal(rate(4, gp, tags, labels).grade, 'C')
  assert.equal(rate(4, gp, tags, labels, [1048]).grade, 'A')
  // 꽃피는 새벽의 검(1379) + 벌이다(3086)는 서폿 빌드만
  const t2: Tags = { ...tags, 3086: ['on_hit'] }
  const sup: Build = { ...gp, id: 'Nami-enchanter' }
  assert.equal(rate(3086, sup, t2, labels, [1379]).grade, 'A')
  assert.equal(rate(3086, gp, t2, labels, [1379]).grade, 'B')
})

test('통계: 챔피언 순위·전체 티어가 같은 태그 점수를 가른다', () => {
  const meta: Build = { ...gp, style: 'meta', stats: { good: [5], bad: [7] }, tiers: { 8: 'S' } }
  // 이동 속도(무관, B)도 이 챔피언 통계 1위면 A
  assert.deepEqual(pick(rate(5, meta, tags, labels)), ['이동 속도', '이 챔피언 통계 1위'])
  assert.equal(rate(5, meta, tags, labels).grade, 'A')
  // 같은 태그(탱)라도 통계 하위는 C, 전체 S 티어는 B보다 높은 점수
  assert.equal(rate(7, meta, tags, labels).grade, 'C')
  assert.ok(rate(8, meta, tags, labels).score > rate(8, gp, tags, labels).score)
  // 재미 빌드는 통계 비중이 작다
  assert.equal(rate(5, { ...meta, style: 'fun' }, tags, labels).grade, 'B')
})

test('통계: 무관한 증강이 티어 때문에 C면 "빌드와 반대"가 아니라 "통계상 약함"', () => {
  const r = rate(5, { ...gp, style: 'meta', tiers: { 5: 'C' } }, tags, labels)
  assert.deepEqual([r.grade, r.detail], ['C', '통계상 약함'])
})
