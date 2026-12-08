import { useCallback, useEffect, useState } from 'react'
import newsDeskApi, { formatNewsDeskError } from '../../../lib/api/services/newsDeskApi'
import { Button, Input, Spinner, Textarea, toast } from '../../ui'

/** What each check flag means for the editor. */
export const DESK_FLAG_TEXT = {
  HIGH_SIMILARITY: 'Too close to another paper’s version — change the headline or wording',
  SAME_OPENING: 'The first sentence opens like the source or another paper',
  SAME_PARAGRAPH: 'A paragraph reads like another paper’s — rewrite it in new sentences',
  NEW_NUMBERS: 'Has a number that is not in the source — check it',
  MISSING_PERSON: 'A person from the source is missing in print',
  NO_PRINT: 'No print version was written',
  SHORT_NEWS_LENGTH: 'Short news is too short or too long',
  PRINT_SAME_HEADLINE: 'Print headline is almost the same as the web headline',
}

const TABS = [
  ['web', 'Web'],
  ['print', 'Print'],
  ['short', 'Short news'],
]

const htmlToText = (html) =>
  String(html || '')
    .replace(/<\/p>\s*/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

const textToHtml = (text) =>
  String(text || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p}</p>`)
    .join('\n')

const wordCount = (s) => (String(s || '').trim() ? String(s).trim().split(/\s+/).length : 0)

/** One paper's web, print and short versions: edit, rewrite or publish. */
export default function NewsDeskDeskPaperEditor({ jobId, paper, onChanged, onPublish, publishing }) {
  const [tab, setTab] = useState('web')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [rewriting, setRewriting] = useState(false)
  const [version, setVersion] = useState(null)
  const [web, setWeb] = useState({ headline: '', lead: '', body: '' })
  const [print, setPrint] = useState({
    headline: '',
    subHeadline: '',
    body: '',
    highlights: '',
  })
  const [short, setShort] = useState({ title: '', body: '' })
  const [factsCheck, setFactsCheck] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [instruction, setInstruction] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await newsDeskApi.getTenantDraft(jobId, paper.tenantId)
      const d = res?.currentDraft
      const desk = res?.desk || {}
      setVersion(d?.version ?? null)
      setWeb({
        headline: d?.headline || '',
        lead: d?.lead || '',
        body: htmlToText(d?.bodyHtml),
      })
      setPrint({
        headline: desk.print?.headline || '',
        subHeadline: desk.print?.subHeadline || '',
        body: (desk.print?.body || []).join('\n\n'),
        highlights: (desk.print?.highlights || []).join('\n'),
      })
      setShort({
        title: desk.shortNews?.title || '',
        body: desk.shortNews?.body || '',
      })
      setFactsCheck(desk.factsCheck || null)
      setDirty(false)
    } catch (error) {
      toast.error(formatNewsDeskError(error))
    } finally {
      setLoading(false)
    }
  }, [jobId, paper.tenantId])

  useEffect(() => {
    load()
  }, [load, paper.draft?.version])

  const edit = (setter) => (key) => (e) => {
    setter((prev) => ({ ...prev, [key]: e.target.value }))
    setDirty(true)
  }

  const save = async () => {
    if (version == null) return false
    setSaving(true)
    try {
      await newsDeskApi.patchTenantDraft(jobId, paper.tenantId, {
        baseVersion: version,
        headline: web.headline,
        lead: web.lead,
        bodyHtml: textToHtml(web.body),
        ...(print.headline.trim()
          ? {
              print: {
                headline: print.headline,
                subHeadline: print.subHeadline,
                body: print.body.split(/\n{2,}/),
                highlights: print.highlights.split(/\n+/),
              },
            }
          : {}),
        ...(short.title.trim() ? { shortNews: short } : {}),
      })
      toast.success(`Saved — ${paper.nativeName}`)
      setDirty(false)
      onChanged?.()
      return true
    } catch (error) {
      toast.error(formatNewsDeskError(error))
      return false
    } finally {
      setSaving(false)
    }
  }

  const rewrite = async () => {
    setRewriting(true)
    try {
      await newsDeskApi.regenerateTenantDraft(jobId, paper.tenantId, {
        instruction: instruction.trim() || undefined,
      })
      toast.info(`Rewriting ${paper.nativeName}…`)
      setInstruction('')
      onChanged?.()
    } catch (error) {
      toast.error(formatNewsDeskError(error))
    } finally {
      setRewriting(false)
    }
  }

  const publish = async () => {
    if (dirty && !(await save())) return
    onPublish?.(paper.tenantId)
  }

  if (loading) {
    return (
      <div className="py-10 flex justify-center">
        <Spinner />
      </div>
    )
  }

  const flags = paper.draft?.flags || []
  const published = paper.state === 'PUBLISHED'
  const busy = saving || rewriting || publishing || published
  const canPublish = paper.state === 'READY' || paper.state === 'NEEDS_EDITOR'

  return (
    <div className="space-y-4">
      {flags.length ? (
        <ul className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 space-y-1">
          {flags.map((f) => (
            <li key={f}>
              {DESK_FLAG_TEXT[f] || f}
              {f === 'NEW_NUMBERS' && factsCheck?.newNumbers?.length ? `: ${factsCheck.newNumbers.join(', ')}` : ''}
              {f === 'MISSING_PERSON' && factsCheck?.missingPersons?.length
                ? `: ${factsCheck.missingPersons.slice(0, 6).join(', ')}${factsCheck.missingPersons.length > 6 ? '…' : ''}`
                : ''}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex gap-1 border-b border-slate-200" role="tablist">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`px-3 py-2 text-sm font-medium -mb-px border-b-2 ${
              tab === key ? 'border-brand text-brand' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'web' ? (
        <div className="space-y-3">
          <Field label="Headline">
            <Input value={web.headline} onChange={edit(setWeb)('headline')} disabled={busy} />
          </Field>
          <Field label="Lead">
            <Textarea rows={3} value={web.lead} onChange={edit(setWeb)('lead')} disabled={busy} />
          </Field>
          <Field
            label="Body"
            hint={`${wordCount(web.lead) + wordCount(web.body)} words · blank line between paragraphs`}
          >
            <Textarea
              rows={12}
              value={web.body}
              onChange={edit(setWeb)('body')}
              disabled={busy}
              className="leading-relaxed"
            />
          </Field>
        </div>
      ) : null}

      {tab === 'print' ? (
        print.headline || print.body ? (
          <div className="space-y-3">
            <Field label="Print headline">
              <Input value={print.headline} onChange={edit(setPrint)('headline')} disabled={busy} />
            </Field>
            <Field label="Sub headline">
              <Input value={print.subHeadline} onChange={edit(setPrint)('subHeadline')} disabled={busy} />
            </Field>
            <Field
              label="Print story"
              hint={`${wordCount(print.body)} words · the dateline (place, date, paper name) is added when published`}
            >
              <Textarea
                rows={12}
                value={print.body}
                onChange={edit(setPrint)('body')}
                disabled={busy}
                className="leading-relaxed"
              />
            </Field>
            <Field label="Highlights" hint="One per line">
              <Textarea rows={3} value={print.highlights} onChange={edit(setPrint)('highlights')} disabled={busy} />
            </Field>
          </div>
        ) : (
          <p className="text-sm text-slate-500 py-6">No print version for this paper. Rewrite it to get one.</p>
        )
      ) : null}

      {tab === 'short' ? (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">
            One short news goes to the Kaburlu app per post, taken from the paper with the fewest warnings.
          </p>
          <Field label="Title" hint={`${short.title.length} characters (under 60)`}>
            <Input value={short.title} onChange={edit(setShort)('title')} disabled={busy} />
          </Field>
          <Field label="Body" hint={`${wordCount(short.body)} words`}>
            <Textarea
              rows={5}
              value={short.body}
              onChange={edit(setShort)('body')}
              disabled={busy}
              className="leading-relaxed"
            />
          </Field>
        </div>
      ) : null}

      {published ? (
        <p className="text-sm text-slate-600 pt-3 border-t border-slate-100">
          Published. To change the live story, edit it in Articles (web) or the daily newspaper desk (print).
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          <Button type="button" onClick={publish} disabled={busy || !canPublish}>
            {publishing ? 'Publishing…' : dirty ? 'Save and publish' : 'Publish this paper'}
          </Button>
          <Button type="button" variant="outline" onClick={save} disabled={busy || !dirty}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
          {dirty ? <span className="text-xs text-amber-700">Unsaved changes</span> : null}
        </div>
      )}

      {published ? null : (
        <div className="space-y-2 pt-3 border-t border-slate-100">
          <label className="text-xs font-medium text-slate-600" htmlFor={`rw-${paper.tenantId}`}>
            Rewrite this paper (optional note for the writer)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              id={`rw-${paper.tenantId}`}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="e.g. open with the coach’s words"
              disabled={busy}
            />
            <Button type="button" variant="outline" onClick={rewrite} disabled={busy || paper.state === 'PUBLISHED'}>
              {rewriting ? 'Sending…' : 'Rewrite'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-slate-600">{label}</span>
        {hint ? <span className="text-[11px] text-slate-500">{hint}</span> : null}
      </span>
      <span className="block mt-1">{children}</span>
    </label>
  )
}
