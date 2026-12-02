import { useEffect, useState } from 'react'
import type { Settings as State } from '../main'
import { t } from './i18n'

// 설정 창 (#settings, 360×540, 테두리 없음). 트레이 왼쪽 클릭·메뉴 "설정"으로 연다
function Toggle({ on, disabled, onChange, label }: { on: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      className={`switch-btn${on ? ' on' : ''}`} onClick={() => onChange(!on)}><i /></button>
  )
}

export function Settings() {
  const api = window.api?.settings
  const [s, setS] = useState<State | null>(null)
  useEffect(() => {
    if (!api) return
    api.get().then(setS)
    api.on(setS)
  }, [])
  if (!api) return <div className="settings">{t('앱 안에서만 열 수 있어요.', 'Open this from the app.')}</div>
  if (!s) return <div className="settings" />
  const set = (k: 'visible' | 'autoStart' | 'withLol' | 'lang', v: unknown) => api.set(k, v).then(setS)

  const status = s.status.kind === 'on' ? t(`증바람 중 · ${s.status.champion}`, `In ARAM Mayhem · ${s.status.champion}`)
    : s.status.kind === 'other' ? t('다른 모드라 쉬는 중', 'Idle: not ARAM Mayhem')
    : t('게임을 기다리는 중', 'Waiting for a game')

  return (
    <div className="settings">
      <div className="s-head">
        <div>
          <div className="s-title">MoHaZi</div>
          <div className="s-ver">v{s.version}</div>
        </div>
        <button type="button" className="mini" onClick={() => api.do('close')}>{t('닫기', 'Close')}</button>
      </div>

      <div className="s-status"><span className={`dot ${s.status.kind}`} />{status}</div>

      <div className="s-list">
        <div className="s-row">
          <div><div className="s-name">{t('오버레이 보이기', 'Show overlay')}</div><div className="s-desc">{t('게임 중엔 F8로도 바꿀 수 있어요', 'F8 also works in game')}</div></div>
          <Toggle on={s.visible} onChange={(v) => set('visible', v)} label={t('오버레이 보이기', 'Show overlay')} />
        </div>
        <div className="s-row">
          <div><div className="s-name">{t('롤과 함께 시작', 'Start with League')}</div>
            <div className="s-desc">{s.withLol == null ? t('윈도우 설치본에서만 바꿀 수 있어요', 'Only in the installed Windows app')
              : t('롤 클라이언트가 켜지면 자동으로 켜져요', 'Turns on when the League client opens')}</div></div>
          <Toggle on={!!s.withLol} disabled={s.withLol == null || !!s.autoStart} onChange={(v) => set('withLol', v)} label={t('롤과 함께 시작', 'Start with League')} />
        </div>
        <div className="s-row">
          <div><div className="s-name">{t('윈도우 시작 시 실행', 'Start with Windows')}</div>
            <div className="s-desc">{s.autoStart == null ? t('설치한 앱에서만 바꿀 수 있어요', 'Only in the installed app')
              : t('켜 두면 롤과 상관없이 바로 켜져요', 'Starts right away, League or not')}</div></div>
          <Toggle on={!!s.autoStart} disabled={s.autoStart == null} onChange={(v) => set('autoStart', v)} label={t('윈도우 시작 시 실행', 'Start with Windows')} />
        </div>
        <div className="s-row">
          <div><div className="s-name">{t('언어', 'Language')}</div>
            {s.langNext !== s.lang && <div className="s-desc accent">{t('다시 시작하면 적용돼요', 'Applies after restart')}</div>}</div>
          <div className="seg">
            {(['ko', 'en'] as const).map((l) => (
              <button key={l} type="button" className={s.langNext === l ? 'on' : ''} aria-pressed={s.langNext === l} onClick={() => set('lang', l)}>
                {l === 'ko' ? '한국어' : 'English'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="s-foot">
        {s.update
          ? <button type="button" className="accept" onClick={() => api.do('update')}>{t(`${s.update} 업데이트하고 재시작`, `Restart to update to ${s.update}`)}</button>
          : s.langNext !== s.lang && <button type="button" className="accept" onClick={() => api.do('restart')}>{t('지금 다시 시작', 'Restart now')}</button>}
        <button type="button" className="mini" onClick={() => api.do('feedback')}>{t('피드백 보내기', 'Send feedback')}</button>
        <button type="button" className="mini" onClick={() => api.do('quit')}>{t('종료', 'Quit')}</button>
      </div>
    </div>
  )
}
