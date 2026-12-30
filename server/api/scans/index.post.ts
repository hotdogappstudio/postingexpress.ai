import { createScan } from '../../services/scans.service'

export default defineEventHandler(async (event) => {
  const { domain, mode, engines, competitors, location, serviceArea, country, city } = await validateBody(event, createScanSchema)
  const survey: ScanSurvey | undefined = engines || competitors || location || serviceArea || country
    ? { engines: engines ?? [], competitors: competitors ?? [], location: location ?? '', serviceArea: serviceArea ?? '', ...(country ? { country, ...(city !== undefined ? { city } : {}) } : {}) }
    : undefined
  const res = await createScan(event, domain, mode, survey)
  setResponseStatus(event, res.reused ? 200 : 201)
  return res
})
