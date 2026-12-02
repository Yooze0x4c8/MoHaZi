// 추천 아이템: 순서 없이 "이 빌드·고른 증강이면 이런 아이템"만 보여준다
import type { Build } from './index.ts'

// augs = 이 아이템을 권하게 만든 고른 증강 (기본 아이템이면 빈 배열)
export type ItemPick = { id: number; augs: number[] }

// common: 모든 챔피언 공통 증강 → 아이템 (data/items.json의 augItems, 업그레이드 증강 등)
export function recommendItems(build: Build, picked: number[], common: Record<number, number[]> = {}) {
  const by = new Map<number, number[]>()
  for (const aug of picked)
    for (const id of new Set([...(build.augItems?.[aug] ?? []), ...(common[aug] ?? [])])) by.set(id, [...(by.get(id) ?? []), aug])
  const core = build.items ?? []
  return {
    // 기본 아이템도 증강이 권하면 augs가 붙는다 (강조)
    core: core.map((id): ItemPick => ({ id, augs: by.get(id) ?? [] })),
    added: [...by].filter(([id]) => !core.includes(id)).map(([id, augs]): ItemPick => ({ id, augs }))
  }
}
