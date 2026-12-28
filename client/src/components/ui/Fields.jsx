import { CircleAlert, Eye, EyeOff } from 'lucide-react'
import { useId, useState } from 'react'

const CONTROL =
  'w-full min-h-11 rounded-lg border bg-surface px-3 py-2 text-base text-ink placeholder:text-muted disabled:bg-sunken disabled:text-muted'
const border = (error) => (error ? 'border-urgent' : 'border-line-strong')

// Label, hint and error around any control. `children` receives the ids to connect them.
export function FieldShell({ label, hint, error, optional, className = '', children }) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-base font-semibold text-ink">
        {label}
        {optional ? <span className="font-normal text-muted"> (optional)</span> : null}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  )
}

export function FieldError({ id, children }) {
  if (!children) return null
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm font-medium text-urgent">
      <CircleAlert size={18} className="mt-px shrink-0" aria-hidden="true" />
      {children}
    </p>
  )
}

export function TextField({ label, hint, error, optional, className, ...props }) {
  return (
    <FieldShell {...{ label, hint, error, optional, className }}>
      {(ids) => <input type="text" className={`${CONTROL} ${border(error)}`} {...ids} {...props} />}
    </FieldShell>
  )
}

export function PasswordField({ label, hint, error, className, ...props }) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <FieldShell {...{ label, hint, error, className }}>
      {(ids) => (
        <div className="relative">
          <input type={visible ? 'text' : 'password'} className={`${CONTROL} ${border(error)} pr-12`} {...ids} {...props} />
          <button
            type="button"
            onClick={() => setVisible((value) => !value)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-lg text-muted hover:text-ink"
          >
            <Icon size={20} aria-hidden="true" />
          </button>
        </div>
      )}
    </FieldShell>
  )
}

export function TextAreaField({ label, hint, error, optional, className, rows = 4, ...props }) {
  return (
    <FieldShell {...{ label, hint, error, optional, className }}>
      {(ids) => <textarea rows={rows} className={`${CONTROL} ${border(error)}`} {...ids} {...props} />}
    </FieldShell>
  )
}

// options: [{ value, label }] or [{ label, options: [...] }] for groups.
export function SelectField({ label, hint, error, optional, className, options, placeholder, ...props }) {
  return (
    <FieldShell {...{ label, hint, error, optional, className }}>
      {(ids) => (
        <select className={`${CONTROL} ${border(error)}`} {...ids} {...props}>
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((option) =>
            option.options ? (
              <optgroup key={option.label} label={option.label}>
                {option.options.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </optgroup>
            ) : (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ),
          )}
        </select>
      )}
    </FieldShell>
  )
}

// Large tappable choices, used for category and severity. options: [{ value, label, hint?, icon? }].
export function ChoiceField({ legend, name, options, value, onChange, error, columns = 'grid-cols-2' }) {
  const id = useId()
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined} className="flex flex-col gap-2">
      <legend className="mb-2 text-base font-semibold text-ink">{legend}</legend>
      <div className={`grid gap-2 ${columns}`}>
        {options.map(({ value: option, label, hint, icon: Icon }) => (
          <label
            key={option}
            className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus ${
              value === option ? 'border-leaf bg-leaf-tint ring-1 ring-leaf' : 'border-line-strong bg-surface hover:bg-sunken'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {Icon ? <Icon size={22} className="shrink-0 text-brand" aria-hidden="true" /> : null}
            <span>
              <span className="block font-semibold">{label}</span>
              {hint ? <span className="block text-sm text-muted">{hint}</span> : null}
            </span>
          </label>
        ))}
      </div>
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </fieldset>
  )
}

// One message above the button for problems that do not belong to a single field.
export function FormError({ children }) {
  if (!children) return null
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg bg-urgent-tint px-3 py-2.5 text-base text-urgent">
      <CircleAlert size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  )
}
