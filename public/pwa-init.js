/* Loaded in the document head before the application module. */
(() => {
  if (window.academyInstall) return
  const media = window.matchMedia('(display-mode: standalone)')
  let event
  let received = false
  let installed = false
  let prompting = false
  const changed = () => window.dispatchEvent(new Event('academy-install-change'))
  const state = () => installed || media.matches || navigator.standalone === true
    ? 'installed' : event && !prompting ? 'ready' : 'help'
  window.academyInstall = {
    state,
    received: () => received,
    async prompt() {
      const current = event
      if (!current || state() !== 'ready') return 'unavailable'
      prompting = true
      try {
        // Call prompt in the original user gesture, before any async work.
        const result = await current.prompt()
        const { outcome } = result?.outcome ? result : await current.userChoice
        return outcome === 'accepted' ? 'accepted' : 'cancelled'
      } catch {
        return 'unavailable'
      } finally {
        prompting = false
        if (event === current) event = undefined
        changed()
      }
    },
  }
  window.addEventListener('beforeinstallprompt', candidate => {
    if (typeof candidate.prompt !== 'function') return
    candidate.preventDefault()
    received = true
    event = candidate
    changed()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    event = undefined
    changed()
  })
  if (media.addEventListener) media.addEventListener('change', changed)
  else media.addListener(changed)
})()
