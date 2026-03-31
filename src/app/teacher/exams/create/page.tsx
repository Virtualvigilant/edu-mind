'use client'

import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { GlassCard, PageLoader, Spinner, EmptyState } from '@/components/ui'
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
  const [parsing, setParsing] = useState(false)
  const [error, setError] = useState('')
  const [parseError, setParseError] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const init = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!p || p.role !== 'teacher') { router.replace('/login'); return }
      setProfile(p)

      const { data: tu } = await supabase.from('teacher_units').select('units(*)').eq('teacher_id', user.id)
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

  // ── Handlers ──────────────────────────────────────────────────────────

  const addQuestion = () => setQuestions(q => [...q, { id: uid(), text: '', competency_id: '' }])
  const removeQuestion = (id: string) => setQuestions(q => q.filter(qq => qq.id !== id))
  const updateQuestion = (id: string, field: keyof QuestionDraft, val: string) =>
    setQuestions(q => q.map(qq => qq.id === id ? { ...qq, [field]: val } : qq))

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!unitId) {
      setParseError('Please select a unit first so the AI knows which topics to map against.')
      return
    }

    if (competencies.length === 0) {
      setParseError('This unit has no topics defined! Go to Settings in the sidebar to add them first.')
      return
    }

    setParseError('')
    setParsing(true)

    const formData = new FormData()
    formData.append('file', file)
    formData.append('unit_id', unitId)

    try {
       const res = await fetch('/api/exams/parse', { method: 'POST', body: formData })
       const data = await res.json()
       
       if (!res.ok) throw new Error(data.error || 'Failed to parse PDF')
       
       if (data.questions && Array.isArray(data.questions)) {
          // Re-map the AI's response into frontend drafts
          const mappedDrafts = data.questions.map((aiQ: any) => ({
             id: uid(),
             text: aiQ.text || '',
             // Ensure the AI actually predicted a valid competency exist in our list
             competency_id: competencies.some(c => c.id === aiQ.competency_id) ? aiQ.competency_id : ''
          }))
          
          setQuestions(mappedDrafts)
          
          if (!title.trim() && file.name.endsWith('.pdf')) {
             setTitle(file.name.replace('.pdf', ''))
          }
       } else {
         throw new Error('AI returned an unrecognised format.')
       }
    } catch (err: any) {
       setParseError(err.message || 'An error occurred during AI analysis.')
    } finally {
       setParsing(false)
       if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleSave = async () => {
    if (!title.trim()) { setError('Give the exam a title'); return }
    if (!unitId) { setError('Select a unit'); return }
    const invalid = questions.filter(q => !q.competency_id)
    if (invalid.length > 0) { setError('Every question needs a topic mapped to it'); return }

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

    router.replace('/teacher/exams')
  }

  if (loading) return <PageLoader />

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="teacher" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-4xl mx-auto w-full">
        {/* Header Navigation */}
        <div className="mb-6 animate-slide-up">
          <Link href="/teacher/exams" className="text-blue-500 font-medium text-sm hover:underline mb-2 inline-block">
            ← Back to Exams
          </Link>
          <div className="mt-2">
            <h1 className="font-display font-bold text-navy text-2xl md:text-3xl">Create Assessment</h1>
            <p className="text-slate-500 text-sm mt-1">Upload a paper PDF or construct your exam manually.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Left Column: Core Layout */}
          <div className="lg:col-span-1 flex flex-col gap-5">
            <GlassCard className="animate-slide-up">
              <h2 className="font-semibold text-navy mb-4">Exam Setup</h2>
              <div className="flex flex-col gap-4">
                <div>
                  <label className="label">Exam Title</label>
                  <input
                    type="text"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    placeholder="e.g. CAT 1, Final Paper..."
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label className="label">Unit/Class mapped to</label>
                  <select
                    value={unitId}
                    onChange={e => setUnitId(e.target.value)}
                    className="input"
                    required
                  >
                    <option value="">Select unit…</option>
                    {units.map(u => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </GlassCard>

            {/* AI Paper Import Widget */}
            <GlassCard className="animate-slide-up" style={{ animationDelay: '100ms' }}>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-blue-600 text-xl">✨</span>
                <h2 className="font-semibold text-navy text-sm">Paper-to-Digital Import</h2>
              </div>
              <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                Upload your printed PDF exam. The AI will extract the questions and automatically predict and map the topics.
              </p>
              
              <div 
                className={clsx(
                  "relative border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center text-center transition-all",
                  parsing ? "border-blue-400 bg-blue-50/50" : "border-blue-200 bg-blue-50/20 hover:bg-blue-50/50 hover:border-blue-300"
                )}
              >
                 <input 
                   type="file" 
                   accept="application/pdf"
                   onChange={handleFileUpload}
                   className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-wait"
                   disabled={parsing}
                   ref={fileInputRef}
                 />
                 
                 {parsing ? (
                   <>
                     <Spinner size="md" className="mb-2" />
                     <p className="text-xs font-semibold text-blue-600">Extracting questions...</p>
                   </>
                 ) : (
                   <>
                     <span className="text-3xl mb-2 opacity-50 block">📄</span>
                     <p className="text-xs font-semibold text-blue-600">Click or drag PDF here</p>
                     <p className="text-[10px] text-slate-500 mt-1">Select a unit first</p>
                   </>
                 )}
              </div>
              
              {parseError && (
                <div className="mt-3 p-3 bg-rose-50 border border-rose-100 rounded-xl text-xs text-rose-600">
                  ⚠️ {parseError}
                </div>
              )}
            </GlassCard>
            
            {/* Status Panel (Save) */}
            <div className="mt-auto hidden lg:flex flex-col gap-3">
              {error && (
                <div className="glass-blue rounded-2xl px-4 py-3 text-sm text-rose-600 font-medium">
                  ⚠️ {error}
                </div>
              )}
              <button
                onClick={handleSave}
                disabled={saving || parsing}
                className="btn-primary w-full py-4 text-base"
              >
                {saving && <Spinner size="sm" />}
                {saving ? 'Saving Assessment…' : `Save Exam`}
              </button>
            </div>
          </div>

          {/* Right Column: AI Mapped Questions Pipeline */}
          <div className="lg:col-span-2">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-navy">Questions Breakdown ({questions.length})</h2>
                <button onClick={addQuestion} className="btn-ghost text-sm">+ Add Manually</button>
              </div>

              {questions.length === 0 && !parsing && (
                <EmptyState icon="✏️" title="No Questions" description="Upload a PDF to let AI do the work, or add one manually." />
              )}

              {questions.map((q, idx) => (
                <GlassCard
                  key={q.id}
                  className={clsx('animate-slide-up transition-all hover:border-blue-200 border border-transparent')}
                  // @ts-ignore
                  style={{ animationDelay: `${idx * 40}ms` }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 flex flex-col gap-3">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-xl bg-slate-100 text-slate-500 text-xs font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={q.text}
                          onChange={e => updateQuestion(q.id, 'text', e.target.value)}
                          placeholder="Extracted Question Text..."
                          className="input w-full text-sm py-2 bg-white"
                        />
                      </div>
                      <div className="flex flex-col lg:flex-row lg:items-center gap-2 pl-8">
                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wider shrink-0">AI TOPIC PREDICTION:</label>
                        <select
                          value={q.competency_id}
                          onChange={e => updateQuestion(q.id, 'competency_id', e.target.value)}
                          className={clsx(
                            "text-sm font-semibold py-1.5 px-3 rounded-lg border focus:ring-1 focus:outline-none transition-colors w-full",
                            q.competency_id ? "bg-emerald-50 text-emerald-700 border-emerald-200 focus:border-emerald-400" : "bg-rose-50 text-rose-600 border-rose-200 focus:border-rose-400"
                          )}
                          disabled={!unitId}
                        >
                          <option value="">{unitId ? '⚠️ Missing Topic Mapping' : '⚠️ Choose Unit first'}</option>
                          {competencies.map(c => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {questions.length > 1 && (
                      <button
                        onClick={() => removeQuestion(q.id)}
                        className="text-slate-300 hover:text-rose-400 transition-colors p-1"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </GlassCard>
              ))}
            </div>
            
             <div className="mt-8 flex lg:hidden flex-col gap-3">
              {error && (
                <div className="glass-blue rounded-2xl px-4 py-3 text-sm text-rose-600 font-medium">
                  ⚠️ {error}
                </div>
              )}
              <button
                onClick={handleSave}
                disabled={saving || parsing}
                className="btn-primary w-full py-4 text-base"
              >
                {saving && <Spinner size="sm" />}
                {saving ? 'Saving Assessment…' : `Save Exam`}
              </button>
            </div>
            
          </div>

        </div>
      </main>

      <MobileNav role="teacher" />
    </div>
  )
}
