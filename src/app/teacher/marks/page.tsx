'use client'

import { useEffect, useState, useCallback, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { GlassCard, PageLoader, Spinner, EmptyState } from '@/components/ui'
import { clsx } from 'clsx'
import type { Exam, Profile, Question, Profile as StudentProfile, Competency } from '@/lib/types'
import toast, { Toaster } from 'react-hot-toast'

type ModeState = 'MARKING' | 'CONFIRM'

function FlashcardMarksPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialExamId = searchParams.get('exam') ?? ''

  const [profile, setProfile] = useState<Profile | null>(null)
  const [exams, setExams] = useState<Exam[]>([])
  const [selectedExam, setSelectedExam] = useState(initialExamId)
  
  const [students, setStudents] = useState<StudentProfile[]>([])
  const [selectedStudent, setSelectedStudent] = useState<string>('')
  
  const [questions, setQuestions] = useState<Question[]>([])
  
  // classMarks maps student_id -> { question_id -> passed }
  const [classMarks, setClassMarks] = useState<Record<string, Record<string, boolean | undefined>>>({})
  
  const [focusedIdx, setFocusedIdx] = useState(0)
  const [mode, setMode] = useState<ModeState>('MARKING')

  const [loading, setLoading] = useState(true)
  const [savedStudentIds, setSavedStudentIds] = useState<Record<string, boolean>>({})
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null)
  const [savingClass, setSavingClass] = useState(false)
  const [finishEarlyRequested, setFinishEarlyRequested] = useState(false)
  const [flashColor, setFlashColor] = useState<'green' | 'red' | null>(null)

  useEffect(() => {
    const init = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!p || p.role !== 'teacher') { router.replace('/login'); return }
      setProfile(p)

      const { data: e } = await supabase
        .from('exams')
        .select('*, units(name)')
        .eq('teacher_id', user.id)
        .order('created_at', { ascending: false })

      setExams(e ?? [])
      if (!initialExamId && e && e.length > 0) setSelectedExam(e[0].id)
      setLoading(false)
    }
    init()
  }, [router, initialExamId])

  useEffect(() => {
    const load = async () => {
      if (!selectedExam) return
      const supabase = createBrowserClient()

      const { data: exm } = await supabase.from('exams').select('unit_id').eq('id', selectedExam).single()
      if (!exm) return

      const { data: enrollments } = await supabase
        .from('student_units')
        .select('student_id, profiles(id, full_name, role)')
        .eq('unit_id', exm.unit_id)

      const studentList = (enrollments ?? [])
        .map((e: any) => Array.isArray(e.profiles) ? e.profiles[0] : e.profiles)
        .filter(Boolean) as StudentProfile[]

      studentList.sort((a, b) => a.full_name.localeCompare(b.full_name))
      setStudents(studentList)
      
      if (studentList.length > 0) {
        setSelectedStudent(studentList[0].id)
      } else {
        setSelectedStudent('')
      }
      
      // Fetch questions
      const { data: qData } = await supabase
        .from('questions')
        .select('*, competencies(name)')
        .eq('exam_id', selectedExam)
        .order('order_index')
      
      const qList = qData ?? []
      setQuestions(qList)

      // Start with a blank slate per student.
      // Missing question marks mean "not yet marked".
      const freshMarks: Record<string, Record<string, boolean | undefined>> = {}
      studentList.forEach(s => {
        freshMarks[s.id] = {}
      })
      setClassMarks(freshMarks)
      setSavedStudentIds({})
      setSavingStudentId(null)
      setFinishEarlyRequested(false)
      setFocusedIdx(0)
      setMode('MARKING')

    }
    load()
  }, [selectedExam])

  const triggerFlash = (color: 'green' | 'red') => {
    setFlashColor(color)
    setTimeout(() => setFlashColor(null), 300)
  }

  const markQuestion = (passed: boolean) => {
    if (questions.length === 0 || mode === 'CONFIRM') return
    const q = questions[focusedIdx]
    
    setClassMarks(prev => {
      const copy = { ...prev }
      if (!copy[selectedStudent]) copy[selectedStudent] = {}
      copy[selectedStudent][q.id] = passed
      return copy
    })
    
    triggerFlash(passed ? 'green' : 'red')
    
    // Auto-advance logic (only for non-last questions).
    // On the last question, the teacher must press Enter to save & move next.
    if (focusedIdx < questions.length - 1) {
      setFocusedIdx(i => i + 1)
    }
  }

  const isStudentComplete = (studentId: string) => {
    if (!studentId || questions.length === 0) return false
    const m = classMarks[studentId] ?? {}
    return questions.every(q => typeof m[q.id] === 'boolean')
  }

  const saveStudentMarks = async (studentId: string) => {
    if (!selectedExam) throw new Error('Missing exam id')
    const studentResultMap = classMarks[studentId] ?? {}

    const results = questions.map(q => ({
      question_id: q.id,
      passed: studentResultMap[q.id] as boolean,
    }))

    const res = await fetch('/api/marks/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exam_id: selectedExam, student_id: studentId, results }),
    })

    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data?.error ?? 'Failed to save marks')
    }

    return res.json().catch(() => ({}))
  }

  const autoSaveCurrentStudentAndMoveNext = (studentId: string) => {
    if (!studentId || !selectedExam) return
    if (savedStudentIds[studentId]) return
    if (savingStudentId) return
    if (!isStudentComplete(studentId)) {
      toast.error('Mark all questions before saving this student.')
      return
    }

    setSavingStudentId(studentId)

    // Decide navigation immediately (no interruption), but show "Saved!" when it persists.
    const idx = students.findIndex(s => s.id === studentId)
    const isLast = idx >= 0 && idx === students.length - 1

    if (isLast) {
      setFinishEarlyRequested(false)
      setMode('CONFIRM')
    } else {
      const nextStudentId = students[idx + 1]?.id ?? ''
      if (nextStudentId) {
        setSelectedStudent(nextStudentId)
        setFocusedIdx(0)
      }
    }

    void saveStudentMarks(studentId)
      .then(() => {
        setSavedStudentIds(prev => ({ ...prev, [studentId]: true }))
        toast.success('Saved!')
      })
      .catch(err => {
        toast.error(err?.message ?? 'Failed to save marks.')
      })
      .finally(() => {
        setSavingStudentId(null)
      })
  }

  const handleConfirmAndGo = async () => {
    if (!selectedExam || students.length === 0) return
    if (savingStudentId || savingClass) return

    setSavingClass(true)
    const toastId = toast.loading('Finalizing marks...')
    try {
      const remaining = students.filter(s => isStudentComplete(s.id) && !savedStudentIds[s.id])
      for (const s of remaining) {
        await saveStudentMarks(s.id)
        setSavedStudentIds(prev => ({ ...prev, [s.id]: true }))
      }

      toast.success('Marks saved!', { id: toastId })
      router.push(`/teacher/exams/${selectedExam}`)
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to finalize marks.', { id: toastId })
    } finally {
      setSavingClass(false)
    }
  }

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement).tagName)) return
      if (!questions.length) return

      if (mode === 'MARKING') {
        if (e.key === 'f' || e.key === 'F') { e.preventDefault(); markQuestion(false) }
        if (e.key === 'p' || e.key === 'P') { e.preventDefault(); markQuestion(true) }
        if (e.key === 'ArrowLeft')  { e.preventDefault(); setFocusedIdx(i => Math.max(i - 1, 0)) }
        if (e.key === 'ArrowRight') { e.preventDefault(); setFocusedIdx(i => Math.min(i + 1, questions.length - 1)) }
        if (e.key === 'Enter') {
          e.preventDefault()
          if (focusedIdx !== questions.length - 1) return
          autoSaveCurrentStudentAndMoveNext(selectedStudent)
        }
      } else if (mode === 'CONFIRM') {
        if (e.key === 'Enter') { e.preventDefault(); void handleConfirmAndGo() }
        if (e.key === 'Escape' || e.key === 'ArrowLeft') { e.preventDefault(); setFinishEarlyRequested(false); setMode('MARKING') }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [questions, focusedIdx, mode, selectedStudent, autoSaveCurrentStudentAndMoveNext, handleConfirmAndGo])

  const activeQuestion = questions[focusedIdx]
  const currentStudent = students.find(s => s.id === selectedStudent)
  
  // Calculate Global Stats
  let totalPasses = 0;
  let totalFails = 0;
  Object.values(classMarks).forEach(studentMarks => {
     Object.values(studentMarks).forEach(passed => {
        if (passed) totalPasses++;
        else totalFails++;
     })
  })

  // Calculate Active Student Stats for Live Preview
  const activeStudentMarks = classMarks[selectedStudent] || {}
  const activePassCount = Object.values(activeStudentMarks).filter(Boolean).length
  const activeFailCount = Object.values(activeStudentMarks).length - activePassCount
  const savedCount = students.reduce((count, student) => count + (savedStudentIds[student.id] ? 1 : 0), 0)

  if (loading) return <PageLoader />

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Toaster position="top-center" />
      <Sidebar role="teacher" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-4 lg:p-8 pb-28 lg:pb-8 max-w-6xl mx-auto w-full flex flex-col h-screen">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4 shrink-0 animate-slide-up">
          <div>
            <h1 className="font-display font-bold text-navy text-2xl">Class Marking Deck</h1>
            <p className="text-slate-500 text-sm flex gap-2 items-center mt-1">
               <span className="shrink-0">Finish the stack, save once.</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={selectedExam}
              onChange={e => setSelectedExam(e.target.value)}
              className="input w-auto text-sm py-2 pr-8 shadow-sm"
            >
              {exams.length === 0 && <option value="">No exams</option>}
              {exams.map(ex => (
                <option key={ex.id} value={ex.id}>{ex.title}</option>
              ))}
            </select>
            {mode === 'MARKING' && students.length > 0 && (
              <button
                onClick={() => { setFinishEarlyRequested(true); setMode('CONFIRM') }}
                className="btn-primary py-2 px-4 shadow-sm text-sm"
                disabled={savingStudentId !== null}
              >
                Finish Early
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-1 gap-6 min-h-0">
          
          <div className="w-[300px] hidden lg:flex flex-col gap-4 shrink-0">
             <GlassCard className="flex-1 flex flex-col p-0 overflow-hidden shadow-glass-md animate-slide-in-right">
                <div className="p-4 border-b border-white/40 flex justify-between items-center bg-white/30 backdrop-blur-md">
                   <p className="font-semibold text-navy text-sm">Class Roster</p>
                   <span className="text-xs font-bold bg-blue-100 text-blue-600 px-2 py-1 rounded-full">
                     {students.length} Total
                   </span>
                </div>
                <div className="overflow-y-auto flex-1 p-2 flex flex-col gap-1 relative scroll-smooth">
                  {students.map((s, idx) => {
                    const isSelected = selectedStudent === s.id
                    const passedIdx = students.findIndex(st => st.id === selectedStudent)
                    const isPast = idx < passedIdx

                    return (
                      <button
                        key={s.id}
                        onClick={() => { setSelectedStudent(s.id); setFocusedIdx(0) }}
                        className={clsx(
                          'flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all duration-200 border border-transparent',
                          isSelected ? 'bg-blue-600 text-white shadow-blue border-blue-600 sticky top-0 bottom-0 z-10' : 
                          isPast ? 'bg-emerald-50 text-emerald-800' : 'hover:bg-white text-navy hover:shadow-sm'
                        )}
                      >
                         <div className={clsx(
                           'w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 transition-colors',
                           isSelected ? 'bg-white/20 text-white' : 
                           isPast ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-500'
                         )}>
                            {isPast ? '✓' : s.full_name[0]}
                         </div>
                         <span className="text-sm font-medium truncate flex-1">{s.full_name}</span>
                      </button>
                    )
                  })}
                  {students.length === 0 && (
                    <p className="text-center text-sm text-slate-400 py-8">No students enrolled</p>
                  )}
                </div>
             </GlassCard>
             
             {/* Score Tracker Live for Active Student */}
             <GlassCard className="shrink-0 p-5 bg-gradient-to-br from-white to-blue-50/50">
               <p className="text-xs font-bold text-slate-400 tracking-wider uppercase mb-3 text-center">{currentStudent?.full_name}'s Score</p>
               <div className="flex items-center justify-between">
                 <div className="text-center">
                   <p className="text-emerald-500 font-display font-bold text-2xl">{activePassCount}</p>
                   <p className="text-[10px] text-slate-500 font-medium">PASS</p>
                 </div>
                 <div className="text-center">
                   <p className="text-rose-400 font-display font-bold text-2xl">{activeFailCount}</p>
                   <p className="text-[10px] text-slate-500 font-medium">FAIL</p>
                 </div>
                 <div className="text-center pl-4 border-l border-slate-200">
                   <p className="text-blue-600 font-display font-bold text-2xl">
                     {questions.length > 0 ? Math.round((activePassCount / questions.length) * 100) : 0}%
                   </p>
                 </div>
               </div>
             </GlassCard>
          </div>

          <div className="flex-1 flex flex-col relative min-w-0">
             
             {!activeQuestion ? (
                <div className="flex-1 flex items-center justify-center">
                   <EmptyState icon="📭" title="Empty Deck" description="This exam has no questions mapped or no students." />
                </div>
             ) : mode === 'CONFIRM' ? (
                <div className="flex-1 flex items-center justify-center animate-slide-up">
                  <GlassCard className="max-w-xl w-full p-10 text-center flex flex-col items-center bg-white shadow-2xl border-4 border-blue-500 transform scale-105 transition-transform">
                    <div className="w-24 h-24 rounded-full bg-blue-600 text-white flex items-center justify-center text-5xl mb-8 shadow-xl shadow-blue-500/30">
                      🚀
                    </div>
                    <h2 className="font-display font-extrabold text-3xl text-navy mb-3">
                      Commit Class Marks
                    </h2>
                    <p className="text-slate-500 text-base mb-8 max-w-md leading-relaxed">
                      {finishEarlyRequested
                        ? <>Saved <strong className="text-emerald-500">{savedCount}</strong> of <strong>{students.length}</strong> students so far. We'll finalize all complete records before opening analytics.</>
                        : <>You've finished the pile. We are about to permanently save <strong className="text-emerald-500">{totalPasses} Passes</strong> and <strong className="text-rose-500">{totalFails} Fails</strong> across the entire class.</>
                      }
                    </p>
                    <div className="flex gap-4 w-full">
                      <button 
                        onClick={() => { setFinishEarlyRequested(false); setMode('MARKING') }}
                        disabled={savingStudentId !== null || savingClass}
                        className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-4 rounded-2xl transition-all"
                      >
                        Keep Editing
                      </button>
                      <button 
                         onClick={() => void handleConfirmAndGo()}
                         disabled={savingStudentId !== null || savingClass}
                         className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 rounded-2xl shadow-xl shadow-blue-500/25 transition-all flex items-center justify-center gap-2"
                      >
                         {(savingStudentId !== null || savingClass) && <Spinner size="sm" />}
                         {savingClass ? 'Processing...' : 'Save & Analyze (Enter)'}
                      </button>
                    </div>
                  </GlassCard>
                </div>
             ) : (
                <div className="flex-1 flex flex-col gap-6">
                  
                  <div className="flex items-center justify-between text-slate-500 text-sm shrink-0 px-2">
                     <span className="font-medium">Student <strong className="text-blue-600 px-1">{students.findIndex(s=>s.id===selectedStudent)+1} / {students.length}</strong></span>
                     <span className="font-bold tracking-widest text-[#a8adc3]">
                       Q. {String(focusedIdx + 1).padStart(2, '0')} / {String(questions.length).padStart(2, '0')}
                     </span>
                  </div>
                  
                  <div className="flex-1 relative perspective-1000 flex items-center justify-center">
                    {flashColor === 'green' && <div className="absolute inset-0 bg-emerald-400/20 blur-3xl rounded-full transition-opacity duration-300" />}
                    {flashColor === 'red' && <div className="absolute inset-0 bg-rose-400/20 blur-3xl rounded-full transition-opacity duration-300" />}

                    <GlassCard 
                      className={clsx(
                        "w-full max-w-2xl min-h-[400px] flex flex-col border-4 transition-all duration-200 transform-gpu z-10 p-8 md:p-12 shadow-[0_30px_60px_-15px_rgba(0,0,0,0.1)]",
                        flashColor === 'green' ? 'border-emerald-400 scale-[0.98]' :
                        flashColor === 'red' ? 'border-rose-400 scale-[0.98]' :
                        'border-white/60 hover:shadow-[0_40px_80px_-20px_rgba(0,0,0,0.15)] bg-gradient-to-br from-white to-[#f5f8ff]'
                      )}
                    >
                      <div className="flex items-center gap-3 mb-6">
                        <div className="h-px flex-1 bg-slate-200" />
                        <span className="text-[10px] font-extrabold text-blue-500 tracking-widest uppercase px-3 py-1 bg-blue-50 rounded-full border border-blue-100">
                          {((activeQuestion.competencies as unknown) as Competency)?.name ?? 'General'}
                        </span>
                        <div className="h-px flex-1 bg-slate-200" />
                      </div>
                      
                      <div className="flex-1 flex flex-col items-center justify-center text-center">
                         <h3 className="text-xl md:text-3xl font-display font-medium text-navy leading-tight whitespace-pre-wrap selection:bg-blue-100">
                           {activeQuestion.text || `Question ${focusedIdx + 1}`}
                         </h3>
                      </div>
                      
                      <div className="mt-12 grid grid-cols-2 gap-4">
                        <button 
                          onClick={() => markQuestion(false)}
                          className="group relative overflow-hidden flex flex-col items-center justify-center py-6 rounded-2xl border-2 border-rose-100 bg-white hover:border-rose-400 hover:shadow-lg hover:shadow-rose-100 transition-all active:scale-95"
                        >
                           <span className="text-4xl mb-2 group-hover:-translate-y-1 transition-transform">❌</span>
                           <span className="text-sm font-bold text-rose-600">Failed</span>
                           <span className="absolute bottom-2 text-[10px] font-bold text-rose-300 uppercase tracking-widest opacity-0 group-hover:opacity-100">Press F</span>
                        </button>
                        <button 
                          onClick={() => markQuestion(true)}
                          className="group relative overflow-hidden flex flex-col items-center justify-center py-6 rounded-2xl border-2 border-emerald-100 bg-white hover:border-emerald-400 hover:shadow-lg hover:shadow-emerald-100 transition-all active:scale-95"
                        >
                           <span className="text-4xl mb-2 group-hover:-translate-y-1 transition-transform">✅</span>
                           <span className="text-sm font-bold text-emerald-600">Passed</span>
                           <span className="absolute bottom-2 text-[10px] font-bold text-emerald-300 uppercase tracking-widest opacity-0 group-hover:opacity-100">Press P</span>
                        </button>
                      </div>
                    </GlassCard>
                  </div>

                  <div className="flex items-center justify-center gap-6 text-xs font-semibold text-slate-400 shrink-0 pb-2">
                     <span className="flex items-center gap-2"><kbd className="bg-white px-2 py-1 rounded shadow-sm border border-slate-200">←</kbd> Back</span>
                     <span className="flex items-center gap-2"><kbd className="bg-white px-2 py-1 rounded shadow-sm border border-slate-200">F</kbd> Fail</span>
                     <span className="flex items-center gap-2"><kbd className="bg-white px-2 py-1 rounded shadow-sm border border-slate-200">P</kbd> Pass</span>
                     <span className="flex items-center gap-2"><kbd className="bg-emerald-50 text-emerald-600 px-2 py-1 rounded shadow-sm border border-emerald-200">Enter</kbd> Next Student</span>
                  </div>

                </div>
             )}
          </div>
        </div>
      </main>
      <MobileNav role="teacher" />
    </div>
  )
}

export default function FlashcardMarksPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <FlashcardMarksPageContent />
    </Suspense>
  )
}
