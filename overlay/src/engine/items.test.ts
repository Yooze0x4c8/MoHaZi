import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recommendItems } from './items.ts'
import type { Build } from './index.ts'

const voli: Build = {
  id: 'Volibear-fighter', name: '평타 전사', style: 'meta', wantTags: {}, mustHave: [], avoidTags: [],
  items: [10, 11, 12], augItems: { 3086: [87], 1058: [87, 11] }
}

test('추천 아이템: 기본만, 증강이 더한 아이템, 기본과 겹치면 기본 쪽에 표시', () => {
  assert.deepEqual(recommendItems(voli, []), { core: [{ id: 10, augs: [] }, { id: 11, augs: [] }, { id: 12, augs: [] }], added: [] })
  const r = recommendItems(voli, [3086, 1058, 1336], { 1336: [31] })
  assert.deepEqual(r.added, [{ id: 87, augs: [3086, 1058] }, { id: 31, augs: [1336] }])
  assert.deepEqual(r.core[1], { id: 11, augs: [1058] })
})
