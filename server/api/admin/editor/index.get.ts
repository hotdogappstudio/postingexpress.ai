import { listEditorArticles } from '../../../services/editor/articles'

export default defineEventHandler(async (event) => {
  await requireStaff(event, 'editor.view')
  return listEditorArticles(event)
})
