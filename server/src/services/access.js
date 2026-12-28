// Who may do what. Route files call these instead of comparing roles by hand.
const idOf = (value) => (value ? String(value._id ?? value) : null)

export const departmentIdOf = (user) => idOf(user?.department)
export const isCampusAdmin = (user) => user?.role === 'campus_admin'
export const isHod = (user) => user?.role === 'hod'
export const isStaff = (user) => isCampusAdmin(user) || isHod(user)
export const isReporterRole = (user) => user?.role === 'student' || user?.role === 'faculty'

// An HOD manages only their own department. The campus admin manages all of them.
export const canManageDepartment = (user, department) =>
  isCampusAdmin(user) || (isHod(user) && departmentIdOf(user) !== null && departmentIdOf(user) === idOf(department))

export const sameId = (a, b) => idOf(a) !== null && idOf(a) === idOf(b)
