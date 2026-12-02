import { useEffect, useState } from 'react'
import type { ItemPick } from '../engine/items'
import { t } from './i18n'

// 패널 위에 마우스가 있을 때만 클릭을 받는다 (창 전체는 클릭 통과)
const clickable = (on: boolean) => window.api?.setClickable(on)

export type ItemInfo = { name: string; icon: string }

// 아이콘은 CommunityDragon에서 받는다. 못 받으면 빈 칸으로 두고 이름으로 알아보게 한다
function Icon({ item, size, lit }: { item?: ItemInfo; size: number; lit?: boolean }) {
  const [ok, setOk] = useState(true)
  return (
    <span className={`it-icon${lit ? ' lit' : ''}`} style={{ width: size, height: size }}>
      {item && ok && <img src={item.icon} alt="" width={size} height={size} onError={() => setOk(false)} />}
    </span>
  )
}

// 빌드 칩 아래 칩. 누르면 아이템 패널이 열린다
export function ItemChip({ count, added, onOpen }: { count: number; added: number; onOpen: () => void }) {
  useEffect(() => () => clickable(false), [])
  return (
    <button type="button" className="chip glass btnreset item-chip" onClick={onOpen} aria-label={t('추천 아이템 펼치기', 'Open recommended items')}
      onMouseEnter={() => clickable(true)} onMouseLeave={() => clickable(false)}>
      {t('추천 아이템', 'Items')}
      <span className="sub">{added ? t(`${count}개 · 증강 +${added}`, `${count} · +${added} from augments`) : t(`${count}개`, `${count}`)}</span>
      <span className="caret" aria-hidden>▾</span>
    </button>
  )
}

// 추천 아이템 패널. 순서는 매기지 않는다. 증강 때문에 권하는 아이템은 파란 테두리 + 증강 이름
export function ItemPanel({ build, core, added, common, items, augName, onClose }: {
  build: string; core: ItemPick[]; added: ItemPick[]; common?: boolean
  items: Record<number, ItemInfo>; augName: (id: number) => string; onClose: () => void
}) {
  useEffect(() => () => clickable(false), [])
  const name = (id: number) => items[id]?.name ?? String(id)
  const why = (p: ItemPick) => p.augs.map(augName).join(', ')
  return (
    <div className="panel glass item-panel" onMouseEnter={() => clickable(true)} onMouseLeave={() => clickable(false)}>
      <div className="p-head">
        <button type="button" className="fold" onClick={onClose} aria-label={t('아이템 패널 접기', 'Collapse items')}>{t('접기', 'Collapse')}</button>
        <div className="eyebrow">{build}</div>
        <h2>{t('추천 아이템', 'Recommended items')}</h2>
      </div>
      <div className="it-sec">
        <div className="it-head">{t('기본', 'Core')}{common && <span>{t('빌드 공통', 'Build-wide')}</span>}</div>
        <div className="it-grid">
          {core.map((p) => (
            <div key={p.id} className="it-tile" title={p.augs.length ? `${name(p.id)} · ${why(p)}` : name(p.id)}>
              <Icon item={items[p.id]} size={40} lit={p.augs.length > 0} />
              <span>{name(p.id)}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="it-sec">
        <div className="it-head">{t('고른 증강으로 추가', 'Added by your augments')}</div>
        {added.length
          ? added.map((p) => (
            <div key={p.id} className="it-row">
              <Icon item={items[p.id]} size={32} lit />
              <span>{name(p.id)}<small>{why(p)}</small></span>
            </div>
          ))
          : <div className="it-empty">{core.some((p) => p.augs.length)
            ? t('고른 증강이 권하는 아이템은 위에 파란 테두리로 표시했어요.', 'Items your augments call for are outlined in blue above.')
            : t('증강을 고르면 그에 맞는 아이템이 여기에 더해져요.', 'Items that fit your augments will show up here.')}</div>}
      </div>
    </div>
  )
}
