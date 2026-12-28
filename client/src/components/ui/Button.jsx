import { LoaderCircle } from 'lucide-react'
import { Link } from 'react-router'

const BASE =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-base font-semibold transition-colors duration-150 disabled:opacity-60 aria-disabled:opacity-60'
const VARIANTS = {
  primary: 'bg-leaf text-on-leaf hover:bg-leaf-strong',
  secondary: 'border border-line-strong bg-surface text-ink hover:bg-sunken',
  quiet: 'text-brand hover:bg-leaf-tint',
  danger: 'border border-urgent bg-surface text-urgent hover:bg-urgent-tint',
}

const classes = (variant, className) => `${BASE} ${VARIANTS[variant]} ${className}`

// `busy` shows progress and ignores more clicks while keeping the label readable.
export function Button({ variant = 'primary', busy = false, icon: Icon, className = '', children, type = 'button', onClick, ...props }) {
  return (
    <button
      type={type}
      className={classes(variant, className)}
      aria-disabled={busy || undefined}
      onClick={busy ? (event) => event.preventDefault() : onClick}
      {...props}
    >
      {busy ? <LoaderCircle size={20} className="animate-spin" aria-hidden="true" /> : Icon ? <Icon size={20} aria-hidden="true" /> : null}
      {children}
    </button>
  )
}

export function ButtonLink({ variant = 'primary', icon: Icon, className = '', children, ...props }) {
  return (
    <Link className={classes(variant, className)} {...props}>
      {Icon ? <Icon size={20} aria-hidden="true" /> : null}
      {children}
    </Link>
  )
}

// A square button with only an icon. `label` is required because it is the only name it has.
export function IconButton({ icon: Icon, label, className = '', size = 22, type = 'button', ...props }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`relative inline-flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 ${className}`}
      {...props}
    >
      <Icon size={size} aria-hidden="true" />
    </button>
  )
}
