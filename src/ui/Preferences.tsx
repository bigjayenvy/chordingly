import { useEffect, useState } from 'react'
import { canTellWifi, loadWifiOnly, saveWifiOnly } from '../account/wifiOnly'
import { useAccount } from '../account/useAccount'
import { FREE_FOR_ALL } from '../premium/limits'
import { usePremium } from '../premium/usePremium'
import { Icon } from './Icon'
import { address } from './useRoute'

/** A line that leads somewhere, with what is there. */
export function RowLink({ name, value, href }: { name: string; value: string | number; href: string }) {
  return (
    <a className="row body" href={href}>
      {name}
      <span className="muted">
        {value} <Icon name="forward" />
      </span>
    </a>
  )
}

function size(bytes: number) {
  const [n, unit] = bytes < 1e6 ? [bytes / 1e3, 'KB'] : bytes < 1e9 ? [bytes / 1e6, 'MB'] : [bytes / 1e9, 'GB']
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${unit}`
}

export function Preferences({ songs, signedIn }: { songs: number; signedIn: boolean }) {
  const has = usePremium()
  const { plan, toReview } = useAccount()
  const [wifiOnly, setWifiOnly] = useState(false)
  const [used, setUsed] = useState<number>()
  useEffect(() => {
    let current = true
    void loadWifiOnly().then((on) => current && setWifiOnly(on))
    void navigator.storage?.estimate?.().then(
      ({ usage }) => current && setUsed(usage),
      () => {},
    )
    return () => {
      current = false
    }
  }, [])
  const count = songs === 1 ? '1 song' : `${songs} songs`
  return (
    <section className="part">
      <h2 className="heading">Preferences</h2>
      <div className="panel">
        {signedIn && (
          <RowLink name="Plan" value={plan && plan.state !== 'stopped' ? (plan.state === 'trial' ? 'Free trial' : 'Premium') : toReview !== undefined || (has && !FREE_FOR_ALL) ? 'Premium' : 'Free'} href={address({ screen: 'premium' })} />
        )}
        {signedIn && canTellWifi() && (
          <label className="row body">
            Sync over Wi-Fi only
            <input
              type="checkbox"
              role="switch"
              className="switch"
              checked={wifiOnly}
              onChange={(event) => {
                setWifiOnly(event.target.checked)
                void saveWifiOnly(event.target.checked)
              }}
            />
          </label>
        )}
        <details>
          <summary className="row body">
            Storage footprint
            <span className="muted">
              {used ? `${size(used)} used (${count})` : count} <Icon name="forward" />
            </span>
          </summary>
          <p className="small muted">
            On this device. Songs are tiny. Most of this is the app itself, kept here so it also works without a signal.
          </p>
        </details>
      </div>
    </section>
  )
}
