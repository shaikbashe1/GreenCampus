import { Ellipsis } from 'lucide-react'
import { Link } from 'react-router'
import { Popover } from '../Popover.jsx'
import { IconButton } from '../ui/index.js'

const ITEM = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-sunken'

// The less common actions for one row. items: [{ label, icon, onClick | to, danger }], blanks are skipped.
export function MoreMenu({ label, items }) {
  const shown = items.filter(Boolean)
  if (shown.length === 0) return null
  return (
    <Popover
      className="absolute top-full right-0 mt-1 w-64 p-2"
      trigger={(props) => (
        <IconButton icon={Ellipsis} label={label} className="border border-line-strong bg-surface hover:bg-sunken" {...props} />
      )}
    >
      {(close) => (
        <ul>
          {shown.map(({ label: text, icon: Icon, onClick, to, danger }) => {
            const content = (
              <>
                <Icon size={20} aria-hidden="true" className="shrink-0" />
                {text}
              </>
            )
            const className = `${ITEM} ${danger ? 'text-urgent' : ''}`
            return (
              <li key={text}>
                {to ? (
                  <Link to={to} onClick={close} className={className}>
                    {content}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={className}
                    onClick={() => {
                      close()
                      onClick()
                    }}
                  >
                    {content}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Popover>
  )
}
