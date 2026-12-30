import { createArticle } from '../../services/articles.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'content.publish')
  const input = await validateBody(event, createArticleSchema)
  const article = await createArticle(event, ws, input)
  await logActivity(event, ws, 'article.create', `Added "${input.topic}" for ${input.domain}`)
  setResponseStatus(event, 201)
  return article
})
