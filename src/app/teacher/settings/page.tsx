'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { PageLoader, EmptyState, GlassCard, Spinner } from '@/components/ui'
import type { Profile, Unit, Competency } from '@/lib/types'

function uid() {
  return Math.random().toString(36).slice(2, 9)
}

interface CompDraft {
  id: string
  name: string
  _isNew?: boolean
  _isDeleted?: boolean
}

export default function TeacherSettingsPage() {
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  
  const [units, setUnits] = useState<Unit[]>([])
  const [selectedUnitId, setSelectedUnitId] = useState('')
  
  const [competencies, setCompetencies] = useState<CompDraft[]>([])
  const [originalCompetencies, setOriginalCompetencies] = useState<CompDraft[]>([])

  const [loading, setLoading] = useState(true)
  const [loadingUnit, setLoadingUnit] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    const init = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!p || p.role !== 'teacher') { router.replace('/login'); return }
      setProfile(p)

      // Fetch teacher's units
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
    const loadUnitComps = async () => {
      if (!selectedUnitId) { 
        setCompetencies([])
        setOriginalCompetencies([])
        return 
      }
      setLoadingUnit(true)
      const supabase = createBrowserClient()
      const { data } = await supabase
        .from('competencies')
        .select('*')
        .eq('unit_id', selectedUnitId)
        .order('created_at', { ascending: true })

      const drafts = (data ?? []).map(c => ({ id: c.id, name: c.name }))
      setCompetencies(drafts)
      setOriginalCompetencies(drafts)
      setLoadingUnit(false)
    }
    loadUnitComps()
  }, [selectedUnitId])

  const addCompetency = () => {
    setCompetencies(prev => [...prev, { id: uid(), name: '', _isNew: true }])
  }

  const removeCompetency = (id: string) => {
    setCompetencies(prev => prev.map(c => c.id === id ? { ...c, _isDeleted: true } : c))
  }

  const updateCompetencyName = (id: string, name: string) => {
    setCompetencies(prev => prev.map(c => c.id === id ? { ...c, name } : c))
  }

  const handleSave = async () => {
    if (!selectedUnitId || saving) return
    setError('')
    setSuccess('')

    const activeComps = competencies.filter(c => !c._isDeleted)
    if (activeComps.some(c => !c.name.trim())) {
      setError('Please provide a name for all competencies, or delete empty ones.')
      return
    }

    setSaving(true)
    const supabase = createBrowserClient()

    try {
      // 1. Delete removed ones (that weren't just purely local drafts)
      const deletedIds = competencies.filter(c => c._isDeleted && !c._isNew).map(c => c.id)
      if (deletedIds.length > 0) {
        const { error: delErr } = await supabase.from('competencies').delete().in('id', deletedIds)
        if (delErr) throw delErr
      }

      // 2. Insert new ones
      const newComps = competencies.filter(c => c._isNew && !c._isDeleted).map(c => ({
        unit_id: selectedUnitId,
        name: c.name.trim()
      }))
      if (newComps.length > 0) {
        const { error: insErr } = await supabase.from('competencies').insert(newComps)
        if (insErr) throw insErr
      }

      // 3. Update existing ones
      const existingComps = competencies.filter(c => !c._isNew && !c._isDeleted)
      for (const comp of existingComps) {
        const { error: upErr } = await supabase
          .from('competencies')
          .update({ name: comp.name.trim() })
          .eq('id', comp.id)
        if (upErr) throw upErr
      }

      setSuccess('Competencies saved successfully!')
      
      // Reload fresh data
      const { data } = await supabase
        .from('competencies')
        .select('*')
        .eq('unit_id', selectedUnitId)
        .order('created_at', { ascending: true })

      const drafts = (data ?? []).map(c => ({ id: c.id, name: c.name }))
      setCompetencies(drafts)
      setOriginalCompetencies(drafts)
      
      setTimeout(() => setSuccess(''), 3000)
    } catch (err: any) {
      setError(err.message || 'Failed to save competencies')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <PageLoader />

  const activeComps = competencies.filter(c => !c._isDeleted)

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="teacher" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-4xl mx-auto w-full">
        <div className="mb-8 animate-slide-up">
          <p className="text-slate-500 text-sm">Manage curriculum mappings</p>
          <h1 className="font-display font-bold text-navy text-2xl mt-0.5">Unit Settings</h1>
        </div>

        <div className="flex flex-col gap-6">
          {/* Top Panel: Unit Selection */}
          <GlassCard className="animate-slide-up">
            <h2 className="font-semibold text-navy mb-4">Select Unit</h2>
            {units.length === 0 ? (
               <p className="text-sm text-slate-500">You have no assigned units.</p>
            ) : (
              <select
                value={selectedUnitId}
                onChange={e => setSelectedUnitId(e.target.value)}
                className="input"
              >
                <option value="">Choose a unit to configure…</option>
                {units.map(u => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            )}
          </GlassCard>

          {/* Bottom Panel: Competencies Setup */}
          {selectedUnitId && (
            <GlassCard className="animate-slide-up" style={{ animationDelay: '100ms' }}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-semibold text-navy">Topics / Competencies</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    These topics are used by the AI to map paper exam questions.
                  </p>
                </div>
                <button 
                  onClick={addCompetency}
                  className="btn-ghost text-sm py-1.5 px-3"
                >
                  + Add Topic
                </button>
              </div>

              {loadingUnit ? (
                <div className="py-12 flex justify-center"><Spinner /></div>
              ) : activeComps.length === 0 ? (
                <EmptyState 
                  icon="🏷️" 
                  title="No topics defined" 
                  description="Add topics (e.g., 'Algebra', 'Cell Biology') to track granular student performance."
                />
              ) : (
                <div className="flex flex-col gap-3">
                  {activeComps.map((comp, idx) => (
                    <div 
                      key={comp.id} 
                      className="flex items-center gap-3 animate-slide-in-right"
                      style={{ animationDelay: `${idx * 40}ms` }}
                    >
                      <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </div>
                      <input
                        type="text"
                        value={comp.name}
                        onChange={e => updateCompetencyName(comp.id, e.target.value)}
                        placeholder="e.g. Memory Management"
                        className="input text-sm py-2"
                      />
                      <button
                        onClick={() => removeCompetency(comp.id)}
                        className="text-slate-300 hover:text-rose-400 transition-colors px-2"
                        title="Delete topic"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Status & Save */}
              <div className="mt-8 flex flex-col gap-3">
                {error && (
                  <div className="glass-blue rounded-2xl px-4 py-3 text-sm text-rose-600 font-medium">
                    ⚠️ {error}
                  </div>
                )}
                {success && (
                  <div className="glass-blue rounded-2xl px-4 py-3 text-sm text-emerald-600 font-medium border border-emerald-200">
                    ✅ {success}
                  </div>
                )}
                <button
                  onClick={handleSave}
                  disabled={saving || activeComps.length === 0}
                  className="btn-primary flex items-center justify-center gap-2 w-full"
                >
                  {saving && <Spinner size="sm" />}
                  {saving ? 'Saving...' : 'Save Topics'}
                </button>
              </div>
            </GlassCard>
          )}

        </div>
      </main>

      <MobileNav role="teacher" />
    </div>
  )
}
