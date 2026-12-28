import { useQuery } from '@tanstack/react-query'
import { api } from '../../lib/api.js'
import { PasswordField, SelectField, TextField } from '../ui/index.js'

export const useOptions = () =>
  useQuery({ queryKey: ['options'], queryFn: () => api('/public/options'), staleTime: 5 * 60_000 })

function DepartmentField(props) {
  const { data, isPending, error, refetch } = useOptions()
  const options = (data?.departments ?? []).map(({ id, name, code }) => ({ value: id, label: `${name} (${code})` }))
  return (
    <div className="flex flex-col gap-1.5">
      <SelectField
        label="Department"
        autoComplete="off"
        placeholder={isPending ? 'Loading departments' : 'Choose your department'}
        disabled={isPending || Boolean(error)}
        options={options}
        {...props}
      />
      {error ? (
        <p className="text-sm text-muted">
          The department list did not load.{' '}
          <button type="button" onClick={() => refetch()} className="min-h-11 font-semibold text-brand underline">
            Load it again
          </button>
        </p>
      ) : null}
      {data && options.length === 0 ? (
        <p className="text-sm text-muted">No departments have been added yet. Ask your college office to set them up.</p>
      ) : null}
    </div>
  )
}

// Step 1 of sign-up, and the whole correction form after a rejection.
export function ApplicantFields({ role, form, withPassword = false, lockedEmail = false }) {
  const student = role === 'student'
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <TextField label="Full name" autoComplete="name" maxLength={80} className="sm:col-span-2" {...form.bind('name')} />
      <TextField
        label="Email"
        type="email"
        inputMode="email"
        autoComplete="email"
        hint={lockedEmail ? 'From your Google account. You log in with Google.' : 'You log in with this.'}
        readOnly={lockedEmail}
        {...form.bind('email')}
      />
      <TextField
        label="Mobile number"
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        hint="10 digits, without +91."
        {...form.bind('mobile')}
      />
      {student ? (
        <TextField
          label="College email"
          optional
          type="email"
          inputMode="email"
          autoComplete="off"
          hint="You can log in with this one too."
          className="sm:col-span-2"
          {...form.bind('collegeEmail')}
        />
      ) : null}
      <TextField
        label={student ? 'Roll number' : 'Faculty registration number'}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={30}
        {...form.bind(student ? 'rollNo' : 'regNo')}
      />
      <DepartmentField {...form.bind('department')} />
      {withPassword ? (
        <PasswordField
          label="Password"
          autoComplete="new-password"
          hint="8 characters or more."
          className="sm:col-span-2"
          {...form.bind('password')}
        />
      ) : null}
    </div>
  )
}
