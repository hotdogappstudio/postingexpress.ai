import { editorSuggestSchema, suggestEditorIdeas } from '../../../services/editor/articles'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'editor.manage')
  return suggestEditorIdeas(event, staff, await validateBody(event, editorSuggestSchema))
})
