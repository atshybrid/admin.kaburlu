import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import DashboardLayout from '../../../components/dashboard/DashboardLayout'
import NewsDeskDetailView from '../../../components/dashboard/newsDesk/NewsDeskDetailView'
import newsDeskApi from '../../../lib/api/services/newsDeskApi'
import { newsRoomPaths } from '../../../lib/newsDesk/paths'

const RESERVED_SLUGS = new Set(['post', 'create', 'settings', 'locations', 'desk'])

export default function NewsDeskDetailPage() {
  const router = useRouter()
  const jobId = typeof router.query.jobId === 'string' ? router.query.jobId : ''
  const [deskFlow, setDeskFlow] = useState(null)

  useEffect(() => {
    if (!router.isReady || !jobId || RESERVED_SLUGS.has(jobId)) return
    newsDeskApi
      .getDeskJob(jobId)
      .then((v) => {
        const isDesk = v?.deskFlow === true
        setDeskFlow(isDesk)
        if (isDesk) {
          router.replace(newsRoomPaths('/admin/news-desk').desk(jobId))
        }
      })
      .catch(() => setDeskFlow(false))
  }, [router, jobId])

  if (!router.isReady || !jobId || RESERVED_SLUGS.has(jobId)) {
    return (
      <DashboardLayout title="News Desk review">
        <div className="flex justify-center py-16 text-sm text-slate-500">Loading…</div>
      </DashboardLayout>
    )
  }

  if (deskFlow === null || deskFlow === true) {
    return (
      <DashboardLayout title="News Desk — Desk post">
        <div className="flex justify-center py-16 text-sm text-slate-500">Opening desk review…</div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout title="News Desk review">
      <NewsDeskDetailView jobId={jobId} basePath="/admin/news-desk" />
    </DashboardLayout>
  )
}