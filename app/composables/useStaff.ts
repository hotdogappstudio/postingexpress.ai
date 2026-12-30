/** The logged-in staff member in the admin area. Filled by the `staff` route middleware. */
export const useStaff = () => {
  const staff = useState<AdminMe | null>('staff', () => null)
  /** Only for showing or hiding things. The server checks every request itself. */
  const can = (permission: StaffPermission) => !!staff.value?.permissions.includes(permission)
  return { staff, can }
}
