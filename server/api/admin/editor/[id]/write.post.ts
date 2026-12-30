import { startEditorWriting } from '../../../../services/editor/articles'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'editor.manage')
  await startEditorWriting(event, staff, adminRouteId(event))
  return { ok: true }
})
