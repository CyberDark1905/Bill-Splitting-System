import { useEffect, useState } from 'react'
import BillEditor, { type Step } from './screens/BillEditor'
import { useTheme } from './lib/theme'
import Home from './screens/Home'

type Route = { screen: 'home' } | { screen: 'bill'; id: string; step: Step }

const STEPS: Step[] = ['people', 'items', 'assign', 'summary']

// Hash routes (#/bill/<id>/<step>) so the phone's back button works between screens.
function parseHash(): Route {
  const [, kind, id, step] = window.location.hash.replace(/^#/, '').split('/')
  if (kind === 'bill' && id) {
    return { screen: 'bill', id, step: STEPS.includes(step as Step) ? (step as Step) : 'people' }
  }
  return { screen: 'home' }
}

export function navigate(route: Route) {
  window.location.hash = route.screen === 'home' ? '/' : `/bill/${route.id}/${route.step}`
}

export default function App() {
  const [route, setRoute] = useState<Route>(parseHash)
  // Lives at the top so "Match phone" keeps following the system setting on every screen.
  const [theme, setTheme] = useTheme()
  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <div className="mx-auto min-h-dvh max-w-md pb-28">
      {route.screen === 'home' ? (
        <Home theme={theme} onTheme={setTheme} onOpen={(id, step) => navigate({ screen: 'bill', id, step })} />
      ) : (
        <BillEditor
          billId={route.id}
          step={route.step}
          onStep={(step) => navigate({ screen: 'bill', id: route.id, step })}
          onHome={() => navigate({ screen: 'home' })}
        />
      )}
    </div>
  )
}
