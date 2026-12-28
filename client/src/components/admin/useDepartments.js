import { useQuery } from '@tanstack/react-query'
import { api } from '../../lib/api.js'

// Every department with its HOD and counts, common areas last.
export const useDepartments = () =>
  useQuery({ queryKey: ['admin', 'departments'], queryFn: () => api('/admin/departments') })

// Choices for a department list. Pass `commonAreas: false` where only real departments make sense.
export const departmentOptions = (departments = [], { commonAreas = true } = {}) =>
  departments
    .filter((department) => commonAreas || !department.isCommonArea)
    .map((department) => ({
      value: department.id,
      label: department.isCommonArea ? department.name : `${department.name} (${department.code})`,
    }))
