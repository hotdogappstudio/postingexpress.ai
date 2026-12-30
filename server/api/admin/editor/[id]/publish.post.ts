import { publishEditorArticle } from '../../../../services/editor/articles'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'editor.manage')
  return publishEditorArticle(event, staff, adminRouteId(event))
})
