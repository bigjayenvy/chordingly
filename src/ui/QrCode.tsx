import { useEffect, useState } from 'react'
import { Icon } from './Icon'

/** Made on this device. No service sees the link. */
export function QrCode({ link, label }: { link: string; label: string }) {
  const [dots, setDots] = useState<{ size: number; path: string }>()
  useEffect(() => {
    let current = true
    void import('qrcode-generator').then(({ default: qrcode }) => {
      const code = qrcode(0, 'M')
      code.addData(link)
      code.make()
      const size = code.getModuleCount()
      let path = ''
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (code.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`
      if (current) setDots({ size, path })
    })
    return () => {
      current = false
    }
  }, [link])
  return (
    <div className="join-code">
      {/* Scanners need the empty border. */}
      <svg viewBox={dots ? `-4 -4 ${dots.size + 8} ${dots.size + 8}` : '0 0 1 1'} role="img" aria-label={label}>
        {dots && <path d={dots.path} />}
      </svg>
    </div>
  )
}

export function CopyButton({ text, icon, children }: { text: string; /** For a small button beside others. */ icon?: boolean; children: string }) {
  const [done, setDone] = useState<boolean>()
  return (
    <button
      type="button"
      className="button label copy"
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => setDone(true),
          () => setDone(false),
        )
      }
    >
      {icon && <Icon name="copy" />}
      <span role="status">
        {done === undefined ? children : done ? 'Copied' : icon ? "Couldn't copy" : "Couldn't copy. Hold the text above instead."}
      </span>
    </button>
  )
}
