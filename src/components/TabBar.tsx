import { Building2, CalendarRange, Home, NotebookPen, Settings2, Target } from 'lucide-react'
import type { Account } from '@/lib/accounts'
import type { Tab } from '@/components/Masthead'

/**
 * Updates the address without adding a history entry per keystroke.
 * `popstate` is handled in App, so the phone back gesture walks the tabs.
 */
export function tabHash(tab: Tab) {
  return `#/${tab}`
}

/**
 * The phone tab bar. Five flat destinations, thumb-reachable, with the active
 * one marked by a pine tick above the icon rather than by colour alone.
 */
export function TabBar({
  tab,
  onTab,
  kind,
}: {
  tab: Tab
  onTab: (t: Tab) => void
  kind: Account['kind']
}) {
  const business = kind === 'business'
  const items: { id: Tab; label: string; icon: React.ReactNode }[] = [
    {
      id: business ? 'business' : 'plain',
      label: 'Month',
      icon: business ? <Building2 className="size-[19px]" /> : <Home className="size-[19px]" />,
    },
    { id: 'ledger', label: 'Ledger', icon: <NotebookPen className="size-[19px]" /> },
    { id: 'ahead', label: 'Ahead', icon: <CalendarRange className="size-[19px]" /> },
    {
      id: 'goals',
      label: business ? 'Plans' : 'Goals',
      icon: <Target className="size-[19px]" />,
    },
    { id: 'settings', label: 'Settings', icon: <Settings2 className="size-[19px]" /> },
  ]

  const active = business && tab === 'plain' ? 'business' : tab

  return (
    <nav
      aria-label="Sections"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-ink/12 bg-paper/95 backdrop-blur-md sm:hidden"
      style={{ paddingBottom: 'var(--db-safe-bottom)' }}
    >
      <ul className="mx-auto flex max-w-[520px] items-stretch">
        {items.map((item) => {
          const current = active === item.id
          return (
            <li key={item.id} className="flex-1">
              <button
                type="button"
                onClick={() => onTab(item.id)}
                aria-current={current ? 'page' : undefined}
                className={`focusable relative flex h-14 w-full flex-col items-center justify-center gap-1 text-[10px] tracking-[0.02em] ${
                  current ? 'text-ink' : 'text-faint'
                }`}
              >
                {current && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-5 top-0 h-[2px] rounded-b-full bg-pine"
                  />
                )}
                <span className={current ? 'text-pine' : 'text-faint'}>{item.icon}</span>
                {item.label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
