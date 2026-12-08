import DashboardLayout from '../../../components/dashboard/DashboardLayout'
import NewsDeskDeskPostView from '../../../components/dashboard/newsDesk/NewsDeskDeskPostView'

export default function NewsRoomPostPage() {
  return (
    <DashboardLayout title="News Room — Desk post">
      <NewsDeskDeskPostView basePath="/admin/news-room" />
    </DashboardLayout>
  )
}
