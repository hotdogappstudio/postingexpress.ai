import { createEditorIdea, editorIdeaSchema } from '../../../services/editor/articles'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'editor.manage')
  return createEditorIdea(event, staff, await validateBody(event, editorIdeaSchema))
})
