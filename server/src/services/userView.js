export const departmentView = (department) =>
  department?._id
    ? {
        id: String(department._id),
        name: department.name,
        code: department.code,
        isCommonArea: Boolean(department.isCommonArea),
      }
    : null

// Full details. Send this only to the person themselves, the HOD reviewing them, or the campus admin.
export const accountView = (user, extra = {}) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  collegeEmail: user.collegeEmail ?? null,
  mobile: user.mobile ?? null,
  role: user.role,
  department: departmentView(user.department),
  rollNo: user.rollNo ?? null,
  regNo: user.regNo ?? null,
  photo: user.photo ?? null,
  accountStatus: user.accountStatus,
  rejectReason: user.rejectReason ?? null,
  mustChangePassword: Boolean(user.mustChangePassword),
  isSample: Boolean(user.isSample),
  createdAt: user.createdAt,
  approvedAt: user.approvedAt ?? null,
  ...extra,
})
