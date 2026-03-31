'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { PageLoader, GlassCard, StatCard, MasteryBadge } from '@/components/ui'
import type { StudentAnalysisResult, KnowledgeStateWithLevel } from '@/lib/types'
import { getMasteryLevel } from '@/lib/bkt'

export default function StudentProfilePage({ params }: { params: Promise<{ studentId: string }> }) {
  const router = useRouter()
  const [studentId, setStudentId] = useState<string | null>(null)
  
  const [profile, setProfile] = useState<{ full_name: string } | null>(null)
  const [teacherProfile, setTeacherProfile] = useState<{ full_name: string } | null>(null)
  const [unitCount, setUnitCount] = useState(0)
  const [questionsAnswered, setQuestionsAnswered] = useState(0)
  const [passRate, setPassRate] = useState(0)
  const [knowledge, setKnowledge] = useState<KnowledgeStateWithLevel[]>([])
  
  const [loading, setLoading] = useState(true)
  
  // AI state
  const [aiAnalysis, setAiAnalysis] = useState<StudentAnalysisResult | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')

  useEffect(() => {
    params.then((p) => setStudentId(p.studentId))
  }, [params])

  useEffect(() => {
    if (!studentId) return

    const init = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: tp } = await supabase.from('profiles').select('full_name, role').eq('id', user.id).single()
      if (!tp || tp.role !== 'teacher') { router.replace('/login'); return }
      setTeacherProfile(tp)

      const { data: p } = await supabase.from('profiles').select('full_name').eq('id', studentId).single()
      if (!p) { router.replace('/teacher/students'); return }
      setProfile(p)

      const { count: uCount } = await supabase.from('student_units').select('*', { count: 'exact', head: true }).eq('student_id', studentId)
      setUnitCount(uCount ?? 0)

      const { data: results } = await supabase.from('student_question_results').select('passed').eq('student_id', studentId)
      if (results && results.length > 0) {
        setQuestionsAnswered(results.length)
        const passes = results.filter(r => r.passed).length
        setPassRate(Math.round((passes / results.length) * 100))
      }

      const { data: ks } = await supabase
        .from('knowledge_states')
        .select('*, competencies(id, name, units(name))')
        .eq('student_id', studentId)

      if (ks) {
        const mapped = ks.map((k: any) => ({
          ...k,
          mastery_level: getMasteryLevel(k.p_mastery)
        }))
        setKnowledge(mapped)
      }

      setLoading(false)
    }
    
    init()
  }, [studentId, router])

  const generateAnalysis = async () => {
    if (!studentId) return
    setAiLoading(true)
    setAiError('')
    
    try {
      const res = await fetch('/api/ai/analyze-student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId }),
      })
      
      const data = await res.json()
      
      if (!res.ok) {
        setAiError(data.error ?? 'Failed to generate analysis')
      } else {
        setAiAnalysis(data.analysis)
      }
    } catch (err) {
      setAiError('Network error')
    } finally {
      setAiLoading(false)
    }
  }

  if (loading) return <PageLoader />

  // Group knowledge by unit
  const unitMap = new Map<string, KnowledgeStateWithLevel[]>()
  for (const k of knowledge) {
    const rawCompetency = Array.isArray(k.competencies) ? k.competencies[0] : k.competencies
    const uName = (rawCompetency?.units as any)?.name ?? 'Unknown Unit'
    if (!unitMap.has(uName)) unitMap.set(uName, [])
    unitMap.get(uName)!.push(k)
  }

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="teacher" userName={teacherProfile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-5xl mx-auto w-full">
        {/* Breadcrumb */}
        <Link href="/teacher/students" className="text-sm font-semibold text-blue-600 hover:text-blue-700 mb-4 inline-block">
          ← Back to Students
        </Link>
        
        <div className="mb-8 animate-slide-up">
          <p className="text-slate-500 text-sm">Student Profile</p>
          <h1 className="font-display font-bold text-navy text-2xl mt-0.5">{profile?.full_name}</h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <StatCard label="Units Enrolled" value={unitCount} icon="📋" delay={0} />
          <StatCard label="Questions Answered" value={questionsAnswered} icon="📝" delay={80} />
          <StatCard label="Overall Pass Rate" value={`${passRate}%`} icon="📈" accent delay={160} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* AI Analysis Section */}
          <div className="lg:col-span-1 flex flex-col gap-4 animate-slide-up" style={{ animationDelay: '200ms' }}>
            <GlassCard className="h-full">
              <div className="flex items-center gap-2 mb-4">
                <span className="text-xl">🤖</span>
                <h2 className="font-display font-bold text-navy text-lg">AI Analysis</h2>
              </div>
              
              {!aiAnalysis ? (
                <div className="flex flex-col items-center justify-center text-center py-10">
                  <p className="text-sm text-slate-500 mb-4 px-4">
                    Generate an AI-powered summary of {profile?.full_name.split(' ')[0]}'s performance and actionable tips.
                  </p>
                  <button
                    onClick={generateAnalysis}
                    disabled={aiLoading}
                    className="btn-primary py-2 px-5 text-sm flex items-center gap-2"
                  >
                    {aiLoading ? (
                      <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    ) : '✨'}
                    {aiLoading ? 'Analyzing...' : 'Generate Analysis'}
                  </button>
                  {aiError && <p className="text-xs text-rose-500 mt-3">{aiError}</p>}
                </div>
              ) : (
                <div className="flex flex-col gap-5">
                  <div className="bg-emerald-50 rounded-2xl p-4 border border-emerald-100">
                    <h3 className="text-xs font-bold text-emerald-800 uppercase tracking-wide mb-1 flex items-center gap-1.5"><span className="text-emerald-500">↑</span> Strengths</h3>
                    <p className="text-sm text-emerald-900 leading-relaxed">{aiAnalysis.strengths}</p>
                  </div>
                  <div className="bg-rose-50 rounded-2xl p-4 border border-rose-100">
                    <h3 className="text-xs font-bold text-rose-800 uppercase tracking-wide mb-1 flex items-center gap-1.5"><span className="text-rose-500">↓</span> Weaknesses</h3>
                    <p className="text-sm text-rose-900 leading-relaxed">{aiAnalysis.weaknesses}</p>
                  </div>
                  <div className="bg-blue-50 rounded-2xl p-4 border border-blue-100">
                    <h3 className="text-xs font-bold text-blue-800 uppercase tracking-wide mb-1 flex items-center gap-1.5"><span className="text-blue-500">💡</span> Actionable Advice</h3>
                    <p className="text-sm text-blue-900 leading-relaxed">{aiAnalysis.actionableAdvice}</p>
                  </div>
                  <button onClick={generateAnalysis} disabled={aiLoading} className="text-xs font-semibold text-blue-600 hover:text-blue-800 self-start">
                    {aiLoading ? 'Regenerating...' : 'Regenerate Analysis ↺'}
                  </button>
                </div>
              )}
            </GlassCard>
          </div>

          {/* Mastery Section */}
          <div className="lg:col-span-2 flex flex-col gap-4 animate-slide-up" style={{ animationDelay: '300ms' }}>
            <GlassCard>
              <h2 className="font-display font-bold text-navy text-lg mb-6">Competency Levels</h2>
              
              {knowledge.length === 0 ? (
                <div className="text-center py-10 bg-white/50 rounded-2xl">
                  <p className="text-sm text-slate-500">No performance data yet.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-8">
                  {Array.from(unitMap.entries()).map(([unit, competencies]) => (
                    <div key={unit}>
                      <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3 px-1">{unit}</h3>
                      <div className="grid sm:grid-cols-2 gap-3">
                        {competencies.sort((a, b) => b.p_mastery - a.p_mastery).map(k => {
                          const competencyName = (Array.isArray(k.competencies) ? k.competencies[0] : k.competencies)?.name ?? 'Unknown'
                          const pct = Math.round(k.p_mastery * 100)
                          return (
                            <div key={k.competency_id} className="bg-white/60 rounded-2xl p-4 border border-white/40 flex flex-col justify-between hover:bg-white/80 transition-colors">
                              <div className="flex justify-between items-start mb-3">
                                <p className="font-semibold text-navy text-sm leading-tight pr-2">{competencyName}</p>
                                <MasteryBadge level={k.mastery_level} />
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                  <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                                <span className="text-xs font-bold text-slate-600">{pct}%</span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>
          </div>
        </div>
      </main>

      <MobileNav role="teacher" />
    </div>
  )
}
