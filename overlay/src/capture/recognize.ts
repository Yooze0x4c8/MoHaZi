// 1920×1080 프레임 → 떠 있는 증강 3장(마에스트로면 4장)의 ID. DOM 없이 도는 순수 로직 (렌더러 연결은 renderer/main.tsx)
import { match, type Img, type Template } from '../engine/match.ts'
import { closestName } from '../engine/search.ts'

// 1920×1080 기준 (높이 1080으로 줄이고 가운데 정렬한 프레임). 2880×1800 실제 게임 스크린샷에서 잰 값 (2026-11-13)
// 카드는 폭 320, 세로 193~720, 간격 368. 리롤 버튼은 카드마다 하나, 카드 가운데 아래
export const CARD_X = [432, 800, 1168]
export const CARD = { y: 193, w: 320, h: 527 }
// 마에스트로(26.23 헤드라이너)는 4장 중에서 고른다. 4장 화면을 아직 못 봐서 3장과 같은 크기·간격(368)에 가운데 정렬로 가정
// ponytail: 추정 좌표. 4장 화면 스크린샷(수집 모드)을 모으면 실측값으로 고친다
export const CARD_X4 = [248, 616, 984, 1352]
export const cardXs = (n: number) => (n === 4 ? CARD_X4 : CARD_X)
export const REROLL = { dx: 126, y: 745, w: 68, h: 40 }
export const ICON = { dx: 79, y: 230, size: 162 } // 아이콘 영역 (정답 라벨로 위치·크기를 찾음, ±5px만 어긋나도 떨어진다)
export const NAME = { dx: 30, y: 420, w: 260, h: 48 } // 이름 영역 (OCR). 양옆 빛나는 테두리를 빼야 한다 (넣으면 "를 … 갤"로 읽힘)
// 증강 화면 판정: 세 장 모두 상대 거리 rel이 이보다 작을 때 (실제 게임 250장 실측, 2026-11-13)
// 증강 화면은 가장 나쁜 카드가 0.04~0.32, 능력치 모루(같은 카드 모양, 증강 아님)는 0.43, 그 밖의 화면은 0.68 이상
// ponytail: 증강과 모루 사이 여유가 작다. 샘플이 더 모이면 다시 본다
const REL_MAX = 0.38
const CONF_MIN = 0.15 // 이름으로 못 찾았을 때 아이콘을 믿는 기준
const NAME_MIN = 0.6 // 읽은 이름이 이보다 안 맞으면 '?' (3-6에서 직접 고르기)

export type Region = (x: number, y: number, w: number, h: number) => Img
export type Slot = ReturnType<typeof match>

// 모든 카드가 아이콘과 닮았을 때만 증강 화면. 3장 배치 → 4장 배치 순으로 보고, 둘 다 아니면 null
// (게임 대부분은 배치마다 첫 장에서 끝난다). 슬롯 수로 배치를 안다 (cardXs)
export function findCards(region: Region, templates: Template[]): Slot[] | null {
  layouts: for (const xs of [CARD_X, CARD_X4]) {
    const slots: Slot[] = []
    for (const x of xs) {
      const s = match(region(x + ICON.dx, ICON.y, ICON.size, ICON.size), templates)
      if (s.rel >= REL_MAX) continue layouts
      slots.push(s)
    }
    return slots
  }
  return null
}

// 능력치 모루 카드: 증강과 같은 카드 모양이고 아이콘(방패·칼 등)까지 증강과 같은 그림이 있어 아이콘으로는 못 가른다.
// 이름이 모두 "○○ 파편"이라 이름으로 거른다 (증강 이름엔 "파편"이 없다)
// ponytail: 영어 이름 "Shard"는 추정값. 영어 클라이언트 화면으로 확인하면 고친다
const ANVIL = /파\s*편|shard/i

// 슬롯 → 증강 ID 3개, 증강 화면이 아니면(능력치 모루) null.
// 이름을 먼저 본다: 실제 게임 이름 OCR은 거의 틀리지 않고(66장 중 66장), 아이콘은 비슷한 그림끼리 틀린다
// (푸른 방어막 → 바람전달자의 축복, conf 0.18). 이름으로 못 찾으면 아이콘이 확실할 때만 아이콘, 아니면 '?'.
// 이름 읽기가 실패하면 그 카드만 빈 글자로 본다 (세 장 결과를 통째로 버리지 않게)
export async function resolveCards(slots: Slot[], readName: (i: number) => Promise<string>, names: Record<number, string>) {
  const memo: Promise<string>[] = []
  const read = (i: number) => (memo[i] ??= readName(i).catch(() => ''))
  if (ANVIL.test(await read(0))) return null
  const all = Object.entries(names).map(([id, name]) => ({ id: Number(id), name }))
  return Promise.all(slots.map(async (s, i) => {
    const byName = closestName(await read(i), all)
    if (byName && byName.score >= NAME_MIN) return byName.it.id
    return s.conf >= CONF_MIN ? s.id : null
  }))
}

// 고른 카드 추정 (3-3): 증강 화면이 닫힐 때 마우스가 올라가 있던 카드 번호. 카드 밖이면 null
// (화면을 잠깐 숨기는 등 고르지 않고 닫힌 경우를 걸러 낸다)
export function cardAt(p: { x: number; y: number } | null, n = 3) {
  if (!p || p.y < CARD.y || p.y > CARD.y + CARD.h) return null
  const i = cardXs(n).findIndex((x) => p.x >= x && p.x <= x + CARD.w)
  return i < 0 ? null : i
}

// 리롤 버튼 상태 (3-4): 카드마다 버튼이 하나, 쓰면 회색이 된다. 쓸 수 있으면 갈색·금색.
// 버튼 안쪽에서 따뜻한 색(빨강 − 파랑 > 25) 픽셀 비율로 가른다 (실제 66개: 쓸 수 있음 0.78 이상, 쓴 뒤 0.03 이하)
// ponytail: 롤 커서(금색)가 버튼을 덮으면 0.13~0.15로 섞여 '쓴 것'으로 읽힐 수 있다. 커서를 치우면 돌아온다
const WARM_MIN = 0.4
export function rerollsLeft(region: Region, n = 3) {
  return cardXs(n).map((x) => {
    const { data } = region(x + REROLL.dx + 6, REROLL.y + 6, REROLL.w - 12, REROLL.h - 12)
    let warm = 0
    for (let i = 0; i < data.length; i += 4) if (data[i] - data[i + 2] > 25) warm++
    return warm / (data.length / 4) > WARM_MIN
  })
}
