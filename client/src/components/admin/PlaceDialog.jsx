import { useId, useState } from 'react'
import { api } from '../../lib/api.js'
import { Button, Dialog, FormError, SelectField, TextField } from '../ui/index.js'
import { departmentOptions } from './useDepartments.js'
import { useSave } from './useSave.js'

// Adds a place, or edits `place` when one is passed. `start` fills in a department and block to begin with.
export function PlaceDialog({ open, onClose, departments, places, start, place }) {
  return (
    <Dialog open={open} onClose={onClose} title={place ? `Edit ${place.name}` : 'Add a place'}>
      <PlaceForm {...{ departments, places, start, place, onClose }} />
    </Dialog>
  )
}

function PlaceForm({ departments, places, start, place, onClose }) {
  const listId = useId()
  const [department, setDepartment] = useState(place?.department.id ?? start?.department ?? '')
  const { form, submit, busy, message, errors, touch } = useSave(
    (body) =>
      place
        ? api(`/admin/locations/${place.id}`, { method: 'PATCH', body })
        : api('/admin/locations', { method: 'POST', body: { ...body, department } }),
    { refresh: [['admin'], ['locations'], ['map']], done: place ? 'Place saved' : 'Place added', onDone: onClose },
  )
  const blocks = [...new Set(places.filter((item) => item.department.id === department).map((item) => item.block))]

  return (
    <form
      ref={form}
      noValidate
      autoComplete="off"
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const { block, floor, name } = Object.fromEntries(new FormData(event.currentTarget))
        submit({ block, floor, name })
      }}
    >
      <FormError>{message}</FormError>
      {place ? (
        <p className="text-muted">In {place.department.name}. To move a place, add it again under the other department.</p>
      ) : (
        <SelectField
          label="Department"
          placeholder="Choose a department"
          options={departmentOptions(departments)}
          value={department}
          error={errors.department}
          onChange={(event) => {
            setDepartment(event.target.value)
            touch('department')
          }}
        />
      )}
      <TextField
        label="Block"
        name="block"
        list={listId}
        hint="Pick an existing block or type a new one. A new block gets its own tile on the campus map by itself."
        placeholder="IT Block"
        defaultValue={place?.block ?? start?.block}
        error={errors.block}
        onChange={() => touch('block')}
      />
      <datalist id={listId}>
        {blocks.map((block) => (
          <option key={block} value={block} />
        ))}
      </datalist>
      <TextField
        label="Floor"
        name="floor"
        placeholder="2nd floor"
        defaultValue={place?.floor}
        error={errors.floor}
        onChange={() => touch('floor')}
      />
      <TextField
        label="Room or spot"
        name="name"
        placeholder="Lab 2"
        defaultValue={place?.name}
        error={errors.name}
        onChange={() => touch('name')}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" busy={busy}>
          {place ? 'Save place' : 'Add place'}
        </Button>
      </div>
    </form>
  )
}
