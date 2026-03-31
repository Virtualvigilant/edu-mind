'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { GlassCard, PageLoader, EmptyState, MasteryBadge, MasteryBar, StatCard } from '@/components/ui'
import { getMasteryLevel, MASTERY_BAR_COLORS } from '@/lib/bkt'
import { clsx } from 'clsx'
import type { Profile, KnowledgeStateWithLevel } from '@/lib/types'

interface UnitGroup {
  unitName: string
  competencies: KnowledgeStateWithLevel[]
}

export default function StudentProgressPage() {
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [knowledge, setKnowledge] = useState<KnowledgeStateWithLevel[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const init = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!p || p.role !== 'student') { router.replace('/login'); return }
      setProfile(p)

      const res = await fetch(`/api/knowledge/student/${user.id}`)
      const data = await res.json()
      setKnowledge(data.knowledge ?? [])
      setLoading(false)
    }
    init()
  }, [router])

  if (loading) return <PageLoader />

  // Group by unit
  const unitGroups: UnitGroup[] = []
  const unitMap = new Map<string, KnowledgeStateWithLevel[]>()

  for (const ks of knowledge) {
    const rawCompetency = Array.isArray(ks.competencies) ? ks.competencies[0] : ks.competencies
    const competency = rawCompetency as { name: string; units?: { name: string } } | null
    const unitName = competency?.units?.name ?? 'General'
    if (!unitMap.has(unitName)) unitMap.set(unitName, [])
    unitMap.get(unitName)!.push(ks)
  }

  unitMap.forEach((competencies, unitName) => {
    unitGroups.push({ unitName, competencies })
  })

  const mastered = knowledge.filter(k => k.p_mastery >= 0.80).length
  const total = knowledge.length
  const overallPct = total > 0 ? Math.round((mastered / total) * 100) : 0
  const avgMastery = total > 0
    ? Math.round((knowledge.reduce((s, k) => s + k.p_mastery, 0) / total) * 100)
    : 0

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="student" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-4xl mx-auto w-full">
        <div className="mb-8 animate-slide-up">
          <p className="text-slate-500 text-sm">Track your growth</p>
          <h1 className="font-display font-bold text-navy text-2xl mt-0.5">My Progress</h1>
        </div>

        {/* Hero mastery stat */}
        <GlassCard dark className="mb-6 animate-slide-up">
          <div className="flex items-center gap-6">
            <div className="relative w-20 h-20 shrink-0">
              <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
                <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
                <circle
                  cx="40" cy="40" r="34" fill="none"
                  stroke="#3b82f6" strokeWidth="8"
                  strokeDasharray={`${2 * Math.PI * 34}`}
                  strokeDashoffset={`${2 * Math.PI * 34 * (1 - avgMastery / 100)}`}
                  strokeLinecap="round"
                  style={{ transition: 'stroke-dashoffset 1s ease' }}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-white font-display font-bold text-lg">{avgMastery}%</span>
              </div>
            </div>
            <div>
              <p className="text-blue-200 text-sm font-medium mb-1">Overall Mastery</p>
              <p className="text-white font-display font-bold text-3xl">{mastered}<span className="text-white/40 text-lg font-normal"> / {total}</span></p>
              <p className="text-blue-200/60 text-sm mt-0.5">competencies mastered</p>
            </div>
          </div>
        </GlassCard>

        {/* Summary stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8 animate-slide-up" style={{ animationDelay: '100ms' }}>
          <StatCard label="Mastered" value={knowledge.filter(k => k.p_mastery >= 0.80).length} icon="🏆" accent delay={0} />
          <StatCard label="Developing" value={knowledge.filter(k => k.p_mastery >= 0.55 && k.p_mastery < 0.80).length} icon="📈" delay={60} />
          <StatCard label="Struggling" value={knowledge.filter(k => k.p_mastery >= 0.30 && k.p_mastery < 0.55).length} icon="💪" delay={120} />
          <StatCard label="Not Started" value={knowledge.filter(k => k.p_mastery < 0.30).length} icon="🌱" delay={180} />
        </div>

        {/* Per-unit groups */}
        {unitGroups.length === 0 ? (
          <EmptyState icon="📚" title="No data yet" description="Your teacher needs to mark your exams before mastery data appears here." />
        ) : (
          <div className="flex flex-col gap-5">
            {unitGroups.map(({ unitName, competencies }, gi) => {
              const subAvg = Math.round((competencies.reduce((s, t) => s + t.p_mastery, 0) / competencies.length) * 100)
              return (
                <GlassCard
                  key={unitName}
                  className="animate-slide-up p-0 overflow-hidden"
                  // @ts-ignore
                  style={{ animationDelay: `${gi * 80}ms` }}
                >
                  {/* Unit header */}
                  <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100/60">
                    <div>
                      <p className="font-display font-bold text-navy">{unitName}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{competencies.length} competencies</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-blue-600 text-xl">{subAvg}%</p>
                      <p className="text-xs text-slate-400">avg mastery</p>
                    </div>
                  </div>

                  {/* Competencies */}
                  <div className="divide-y divide-slate-100/60">
                    {competencies
                      .sort((a, b) => b.p_mastery - a.p_mastery)
                      .map(ks => {
                        const rawCompetency = Array.isArray(ks.competencies) ? ks.competencies[0] : ks.competencies
                        const competency = rawCompetency as { name: string } | null
                        const level = getMasteryLevel(ks.p_mastery)
                        const updated = new Date(ks.updated_at).toLocaleDateString('en-KE', {
                          day: 'numeric', month: 'short'
                        })
                        return (
                          <div key={ks.id} className="px-5 py-3.5 flex items-center gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1.5">
                                <p className="text-sm font-semibold text-navy truncate">{competency?.name ?? '—'}</p>
                                <MasteryBadge level={level} />
                              </div>
                              <MasteryBar pMastery={ks.p_mastery} level={level} showPercent size="sm" />
                            </div>
                            <p className="text-xs text-slate-300 shrink-0 hidden sm:block">{updated}</p>
                          </div>
                        )
                      })}
                  </div>
                </GlassCard>
              )
            })}
          </div>
        )}
      </main>

      <MobileNav role="student" />
    </div>
  )
}
