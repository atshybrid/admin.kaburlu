import DashboardLayout from '../../../components/dashboard/DashboardLayout'
import NewsDeskDeskPostView from '../../../components/dashboard/newsDesk/NewsDeskDeskPostView'

export default function NewsDeskCreatePage() {
  return (
    <DashboardLayout title="News Desk — Desk post">
      <NewsDeskDeskPostView basePath="/admin/news-room" />
    </DashboardLayout>
  )
}