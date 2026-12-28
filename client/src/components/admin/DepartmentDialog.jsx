import { api } from '../../lib/api.js'
import { Button, Dialog, FormError, TextField } from '../ui/index.js'
import { useSave } from './useSave.js'

// Adds a department, or renames `department` when one is passed.
export function DepartmentDialog({ open, department, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} title={department ? `Rename ${department.name}` : 'Add a department'}>
      <DepartmentForm department={department} onClose={onClose} />
    </Dialog>
  )
}

function DepartmentForm({ department, onClose }) {
  const { form, submit, busy, message, errors, touch } = useSave(
    (body) =>
      department
        ? api(`/admin/departments/${department.id}`, { method: 'PATCH', body })
        : api('/admin/departments', { method: 'POST', body }),
    { refresh: [['admin'], ['options'], ['locations'], ['map']], done: department ? 'Department renamed' : 'Department added', onDone: onClose },
  )
  return (
    <form
      ref={form}
      noValidate
      autoComplete="off"
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        submit(Object.fromEntries(new FormData(event.currentTarget)))
      }}
    >
      <FormError>{message}</FormError>
      <TextField
        label="Department name"
        name="name"
        defaultValue={department?.name}
        placeholder="Chemical Engineering"
        error={errors.name}
        onChange={() => touch('name')}
      />
      <TextField
        label="Short code"
        name="code"
        hint="2 to 12 letters or numbers. It appears on the campus map and in lists."
        defaultValue={department?.code}
        placeholder="CHEM"
        autoCapitalize="characters"
        error={errors.code}
        onChange={() => touch('code')}
      />
      {department ? null : (
        <p className="text-muted">Next, add its places and assign an HOD. Until then its approvals and issues come to you.</p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" busy={busy}>
          {department ? 'Save name' : 'Add department'}
        </Button>
      </div>
    </form>
  )
}
