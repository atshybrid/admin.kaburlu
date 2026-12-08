import { newsRoomPaths } from './paths'

/** Desk post flow (web + print + short) — open `/desk/:jobId`, not legacy V2 detail. */
export function shouldOpenDeskJobPage(row) {
  const tenants = Array.isArray(row?.targetTenants) ? row.targetTenants : []
  if (row?.extractionStatus === 'EXTRACTION_SUCCEEDED' && tenants.some((t) => t.tenantJobStatus === 'DRAFT_READY')) {
    return true
  }
  return false
}

export function jobReviewHref(basePath, jobId, row) {
  const paths = newsRoomPaths(basePath)
  if (shouldOpenDeskJobPage(row)) return paths.desk(jobId)
  return paths.review(jobId)
}