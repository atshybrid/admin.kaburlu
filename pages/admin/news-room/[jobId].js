import { useEffect, useState } from 'react'
import Link from 'next/link'
import DashboardLayout from '../../../components/dashboard/DashboardLayout'
import NewsDeskDetailView from '../../../components/dashboard/newsDesk/NewsDeskDetailView'
import newsDeskApi from '../../../lib/api/services/newsDeskApi'
import { newsRoomPaths } from '../../../lib/newsDesk/paths'
import { useRouter } from 'next/router'

export default function NewsRoomDetailPage() {
  const router = useRouter()
  const jobId = router.query.jobId
  const [deskFlow, setDeskFlow] = useState(false)

  useEffect(() => {
    if (!jobId) return
    newsDeskApi
      .getDeskJob(jobId)
      .then((v) => setDeskFlow(v?.deskFlow === true))
      .catch(() => setDeskFlow(false))
  }, [jobId])

  return (
    <DashboardLayout title="News Room — Review">
      {deskFlow ? (
        <div className="max-w-7xl mx-auto mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          This is a desk post.{' '}
          <Link href={newsRoomPaths('/admin/news-room').desk(jobId)} className="font-medium underline">
            Open the desk page
          </Link>{' '}
          to review each paper&apos;s web, print and short versions.
        </div>
      ) : null}
      <NewsDeskDetailView jobId={jobId} basePath="/admin/news-room" />
    </DashboardLayout>
  )
}