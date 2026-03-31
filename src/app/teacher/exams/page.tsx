'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { GlassCard, PageLoader, Spinner } from '@/components/ui'
import { clsx } from 'clsx'
import type { Profile, Unit, Competency } from '@/lib/types'

interface QuestionDraft {
  id: string
  text: string
  competency_id: string
}

function uid() {
  return Math.random().toString(36).slice(2, 9)
}

export default function CreateExamPage() {
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [units, setUnits] = useState<Unit[]>([])
  const [competencies, setCompetencies] = useState<Competency[]>([])
  const [title, setTitle] = useState('')
  const [unitId, setUnitId] = useState('')
  const [questions, setQuestions] = useState<QuestionDraft[]>([
    { id: uid(), text: '', competency_id: '' },
  ])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const init = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!p || p.role !== 'teacher') { router.replace('/login'); return }
      setProfile(p)

      // Fetch units this teacher is assigned to
      const { data: tu } = await supabase
        .from('teacher_units')
        .select('units(*)')
        .eq('teacher_id', user.id)

      const u = (tu?.map(row => row.units) ?? []).filter(Boolean) as any as Unit[]
      setUnits(u.sort((a,b) => a.name.localeCompare(b.name)))
      setLoading(false)
    }
    init()
  }, [router])

  useEffect(() => {
    const fetchCompetencies = async () => {
      if (!unitId) { setCompetencies([]); return }
      const supabase = createBrowserClient()
      const { data } = await supabase.from('competencies').select('*').eq('unit_id', unitId).order('name')
      setCompetencies(data ?? [])
    }
    fetchCompetencies()
  }, [unitId])

  const addQuestion = () => setQuestions(q => [...q, { id: uid(), text: '', competency_id: '' }])
  const removeQuestion = (id: string) => setQuestions(q => q.filter(qq => qq.id !== id))
  const updateQuestion = (id: string, field: keyof QuestionDraft, val: string) =>
    setQuestions(q => q.map(qq => qq.id === id ? { ...qq, [field]: val } : qq))

  const handleSave = async () => {
    if (!title.trim()) { setError('Give the exam a title'); return }
    if (!unitId) { setError('Select a unit'); return }
    const invalid = questions.filter(q => !q.competency_id)
    if (invalid.length > 0) { setError('Every question needs a competency'); return }

    setError('')
    setSaving(true)

    const supabase = createBrowserClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    // 1. Create exam row
    const { data: exam, error: examErr } = await supabase
      .from('exams')
      .insert({ title: title.trim(), unit_id: unitId, teacher_id: user.id })
      .select()
      .single()

    if (examErr || !exam) { setError(examErr?.message ?? 'Failed to create exam'); setSaving(false); return }

    // 2. Insert all questions
    const questionRows = questions.map((q, idx) => ({
      exam_id: exam.id,
      competency_id: q.competency_id,
      text: q.text.trim() || null,
      order_index: idx,
    }))

    const { error: qErr } = await supabase.from('questions').insert(questionRows)
    if (qErr) { setError(qErr.message); setSaving(false); return }

    router.replace('/teacher')
  }

  if (loading) return <PageLoader />

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="teacher" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-3xl mx-auto w-full">
        <div className="mb-8 animate-slide-up">
          <p className="text-slate-500 text-sm">Build your assessment</p>
          <h1 className="font-display font-bold text-navy text-2xl mt-0.5">Create Exam</h1>
        </div>

        <div className="flex flex-col gap-5">
          {/* Exam meta */}
          <GlassCard className="animate-slide-up">
            <h2 className="font-semibold text-navy mb-4">Exam Details</h2>
            <div className="flex flex-col gap-4">
              <div>
                <label className="label">Exam title</label>
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="e.g. Mid-term Exam"
                  className="input"
                />
              </div>
              <div>
                <label className="label">Unit</label>
                <select
                  value={unitId}
                  onChange={e => setUnitId(e.target.value)}
                  className="input"
                >
                  <option value="">Select unit…</option>
                  {units.map(u => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </GlassCard>

          {/* Questions */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-navy">Questions ({questions.length})</h2>
              <button onClick={addQuestion} className="btn-ghost text-sm">+ Add question</button>
            </div>

            {questions.map((q, idx) => (
              <GlassCard
                key={q.id}
                className={clsx('animate-slide-up transition-all')}
                // @ts-ignore
                style={{ animationDelay: `${idx * 40}ms` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-xl bg-blue-50 text-blue-600 text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={q.text}
                        onChange={e => updateQuestion(q.id, 'text', e.target.value)}
                        placeholder="Question text (optional — number is enough)"
                        className="input text-sm py-2"
                      />
                    </div>
                    <div>
                      <label className="label">Competency</label>
                      <select
                        value={q.competency_id}
                        onChange={e => updateQuestion(q.id, 'competency_id', e.target.value)}
                        className="input text-sm py-2"
                        disabled={!unitId}
                      >
                        <option value="">{unitId ? 'Select competency…' : 'Choose a unit first'}</option>
                        {competencies.map(c => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {questions.length > 1 && (
                    <button
                      onClick={() => removeQuestion(q.id)}
                      className="text-slate-300 hover:text-rose-400 transition-colors mt-1 text-lg leading-none"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </GlassCard>
            ))}
          </div>

          {error && (
            <div className="glass-blue rounded-2xl px-4 py-3 text-sm text-rose-600 font-medium">
              ⚠️ {error}
            </div>
          )}

          <button
            onClick={handleSave}
            disabled={saving}
            className="btn-primary flex items-center justify-center gap-2 w-full"
          >
            {saving && <Spinner size="sm" />}
            {saving ? 'Saving…' : `Save Exam (${questions.length} question${questions.length !== 1 ? 's' : ''})`}
          </button>
        </div>
      </main>

      <MobileNav role="teacher" />
    </div>
  )
}
