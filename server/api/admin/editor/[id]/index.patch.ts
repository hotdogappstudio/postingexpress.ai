import { editorSaveSchema, saveEditorArticle } from '../../../../services/editor/articles'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'editor.manage')
  return saveEditorArticle(event, staff, adminRouteId(event), await validateBody(event, editorSaveSchema))
})
