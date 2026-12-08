import { useRouter } from 'next/router'
import DashboardLayout from '../../../../components/dashboard/DashboardLayout'
import NewsDeskDeskJobView from '../../../../components/dashboard/newsDesk/NewsDeskDeskJobView'

export default function NewsRoomDeskJobPage() {
  const router = useRouter()
  return (
    <DashboardLayout title="News Room — Desk post">
      <NewsDeskDeskJobView jobId={router.query.jobId} basePath="/admin/news-room" />
    </DashboardLayout>
  )
}
