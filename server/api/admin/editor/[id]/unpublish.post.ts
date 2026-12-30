import { unpublishEditorArticle } from '../../../../services/editor/articles'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'editor.manage')
  return unpublishEditorArticle(event, staff, adminRouteId(event))
})
