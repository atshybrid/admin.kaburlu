import DashboardLayout from '../../../components/dashboard/DashboardLayout'
import NewsDeskDeskPostView from '../../../components/dashboard/newsDesk/NewsDeskDeskPostView'

/** Same desk flow as News Room — legacy API has desk-jobs only (no syndication create). */
export default function NewsDeskPostPage() {
  return (
    <DashboardLayout title="News Desk — Desk post">
      <NewsDeskDeskPostView basePath="/admin/news-room" />
    </DashboardLayout>
  )
}