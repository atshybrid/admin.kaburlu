import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import { useLayout } from '../DashboardLayout'
import newsDeskApi, { formatNewsDeskError } from '../../../lib/api/services/newsDeskApi'
import { loadNewsDeskCategories, pickNewsDeskDefaultCategoryId } from '../../../lib/newsDesk/categoryLoader'
import { canonicalStateFromText } from '../../../lib/newsDesk/locationHint'
import { DEFAULT_NEWS_ROOM_BASE, newsRoomPaths } from '../../../lib/newsDesk/paths'
import NewsDeskAccessGate from './NewsDeskAccessGate'
import NewsDeskImageUploader from './NewsDeskImageUploader'
import NewsDeskLocationSearch from './NewsDeskLocationSearch'
import NewsDeskPageShell from './NewsDeskPageShell'
import NewsDeskPageHeader from './NewsDeskPageHeader'
import NewsDeskSection from './NewsDeskSection'
import { Button, FormField, Input, Select, Spinner, Textarea, toast } from '../../ui'

const RAW_KEY = 'kaburlu-desk-post-raw-v1'

/**
 * One desk flow: the editor posts the source once and picks the papers.
 * The server writes a different web article, print article and short news for every paper.
 */
export default function NewsDeskDeskPostView({ basePath = DEFAULT_NEWS_ROOM_BASE }) {
  const router = useRouter()
  const paths = newsRoomPaths(basePath)
  const { user } = useLayout()

  const [loading, setLoading] = useState(true)
  const [categories, setCategories] = useState([])
  const [papers, setPapers] = useState([])
  const [picked, setPicked] = useState({})
  const [categoryId, setCategoryId] = useState('')
  const [rawText, setRawText] = useState('')
  const [images, setImages] = useState([])
  const [publishMode, setPublishMode] = useState('review')
  const [loc, setLoc] = useState({ state: '', district: '', mandal: '', area: '', master: null })
  const [sending, setSending] = useState(false)

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(RAW_KEY)
      if (saved) setRawText(saved)
    } catch {
      // private mode
    }
  }, [])

  useEffect(() => {
    try {
      sessionStorage.setItem(RAW_KEY, rawText)
    } catch {
      // quota
    }
  }, [rawText])

  useEffect(() => {
    ;(async () => {
      try {
        const [cats, paperRes] = await Promise.all([loadNewsDeskCategories(), newsDeskApi.listDeskPapers()])
        setCategories(cats)
        setCategoryId(pickNewsDeskDefaultCategoryId(cats))
        const items = paperRes?.items || []
        setPapers(items)
        setPicked(Object.fromEntries(items.map((p) => [p.tenantId, true])))
      } catch (error) {
        toast.error(formatNewsDeskError(error))
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const pickedIds = useMemo(() => papers.filter((p) => picked[p.tenantId]).map((p) => p.tenantId), [papers, picked])
  const words = rawText.trim() ? rawText.trim().split(/\s+/).length : 0

  const onPick = ({ state, district, mandal, area, master }) => {
    const districtAsState = canonicalStateFromText(district)
    const statePick = master?.level === 'state' || Boolean(state && !district) || Boolean(districtAsState && !state)
    setLoc((prev) => ({
      state: statePick ? state || districtAsState || master?.displayName || district || '' : state || prev.state,
      district: statePick ? '' : district || '',
      mandal: mandal || '',
      area: area || prev.area,
      master: master || null,
    }))
  }

  const locationHint = () => {
    const area = loc.area.trim()
    const displayName = loc.master?.displayName || area || loc.mandal.trim() || loc.district.trim() || loc.state.trim()
    if (!displayName) return null
    return {
      state: loc.state.trim(),
      district: loc.district.trim(),
      mandal: loc.mandal.trim(),
      area,
      displayName,
      master: loc.master || (area ? { displayName: area, level: 'area', resolution: 'free_text', needsReview: true } : null),
    }
  }

  const onSubmit = async () => {
    if (rawText.trim().length < 40) return toast.error('Paste the source news (at least a few lines)')
    if (!categoryId) return toast.error('Pick a category')
    if (!pickedIds.length) return toast.error('Pick at least one paper')
    setSending(true)
    try {
      const res = await newsDeskApi.createDeskJob({
        rawText: rawText.trim(),
        categoryId,
        tenantIds: pickedIds.length === papers.length ? [] : pickedIds,
        images,
        publishMode,
        locationHint: locationHint(),
        languageCode: 'te',
      })
      const jobId = res?.jobId || res?.job?.job?.id
      if (!jobId) throw new Error('The server did not return the job id')
      try {
        sessionStorage.removeItem(RAW_KEY)
      } catch {
        // ignore
      }
      toast.success(`Writing for ${pickedIds.length} paper(s)`)
      router.push(paths.desk(jobId))
    } catch (error) {
      toast.error(error?.message === 'NO_TARGET_PAPERS' ? 'None of these papers can take desk posts' : formatNewsDeskError(error))
      setSending(false)
    }
  }

  return (
    <NewsDeskAccessGate user={user}>
      <NewsDeskPageShell>
        <NewsDeskPageHeader
          title="Desk post"
          description="Post the source once. Every paper you pick gets its own web article, print article and short news, written differently from the others with the same facts."
          backHref={paths.posts}
          backLabel="All posts"
        />

        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] max-w-6xl mt-4">
            <div className="space-y-6 min-w-0">
              <NewsDeskSection title="Source news" subtitle={`${words} words · kept in this browser until you send it`}>
                <Textarea
                  rows={14}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  disabled={sending}
                  placeholder="మణుగూరు, డిసెంబర్ 6: … (paste the reporter's news here)"
                  className="leading-relaxed"
                />
              </NewsDeskSection>

              <NewsDeskSection title="Photos" subtitle="The first photo is the cover on every paper">
                <NewsDeskImageUploader images={images} onChange={setImages} disabled={sending} />
              </NewsDeskSection>

              <NewsDeskSection title="Place" subtitle="Where the story happened. Leave empty to use the dateline in the news.">
                <NewsDeskLocationSearch
                  disabled={sending}
                  state={loc.state}
                  district={loc.district}
                  mandal={loc.mandal}
                  area={loc.area}
                  selectedLabel={loc.master?.displayName || loc.area || loc.district || loc.state}
                  onPick={onPick}
                />
                <div className="grid gap-3 sm:grid-cols-4 mt-3">
                  {[
                    ['state', 'State'],
                    ['district', 'District'],
                    ['mandal', 'Mandal'],
                    ['area', 'Village / area'],
                  ].map(([key, label]) => (
                    <FormField key={key} label={label}>
                      <Input value={loc[key]} onChange={(e) => setLoc((p) => ({ ...p, [key]: e.target.value, master: null }))} disabled={sending} />
                    </FormField>
                  ))}
                </div>
              </NewsDeskSection>
            </div>

            <aside className="space-y-6">
              <NewsDeskSection title="Category">
                <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} disabled={sending}>
                  <option value="">Select category</option>
                  {categories.map((c) => (
                    <option key={c.categoryId} value={c.categoryId}>
                      {c.categoryName}
                    </option>
                  ))}
                </Select>
              </NewsDeskSection>

              <NewsDeskSection
                title={`Papers (${pickedIds.length} of ${papers.length})`}
                action={
                  papers.length > 1 ? (
                    <button
                      type="button"
                      className="text-xs text-brand hover:underline"
                      onClick={() =>
                        setPicked(Object.fromEntries(papers.map((p) => [p.tenantId, pickedIds.length !== papers.length])))
                      }
                    >
                      {pickedIds.length === papers.length ? 'Clear all' : 'Pick all'}
                    </button>
                  ) : null
                }
              >
                {papers.length ? (
                  <ul className="space-y-1.5 max-h-72 overflow-y-auto">
                    {papers.map((p) => (
                      <li key={p.tenantId}>
                        <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(picked[p.tenantId])}
                            onChange={(e) => setPicked((prev) => ({ ...prev, [p.tenantId]: e.target.checked }))}
                            disabled={sending}
                          />
                          <span className="truncate">{p.nativeName}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500">No paper with an active domain is assigned to you.</p>
                )}
              </NewsDeskSection>

              <NewsDeskSection title="After writing">
                <div className="space-y-2 text-sm">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input type="radio" name="publishMode" checked={publishMode === 'review'} onChange={() => setPublishMode('review')} disabled={sending} className="mt-1" />
                    <span>
                      <strong className="font-medium text-slate-900">I review first</strong>
                      <span className="block text-xs text-slate-500">Drafts wait on the next page until you publish them.</span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input type="radio" name="publishMode" checked={publishMode === 'auto'} onChange={() => setPublishMode('auto')} disabled={sending} className="mt-1" />
                    <span>
                      <strong className="font-medium text-slate-900">Publish clean drafts</strong>
                      <span className="block text-xs text-slate-500">Drafts with no warnings publish themselves; the rest wait for you.</span>
                    </span>
                  </label>
                </div>
              </NewsDeskSection>

              <Button type="button" className="w-full" onClick={onSubmit} disabled={sending || !papers.length}>
                {sending ? 'Sending…' : `Write for ${pickedIds.length} paper${pickedIds.length === 1 ? '' : 's'}`}
              </Button>
            </aside>
          </div>
        )}
      </NewsDeskPageShell>
    </NewsDeskAccessGate>
  )
}
