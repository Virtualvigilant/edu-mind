'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { PageLoader, GlassCard, EmptyState } from '@/components/ui'
import type { Profile, Unit } from '@/lib/types'

interface TeacherWithUnits extends Profile {
  teacher_units?: { unit_id: string; units: { name: string } | null }[]
}

export default function AdminTeachersPage() {
  const router = useRouter()
  const [profile, setProfile] = useState<{ full_name: string, institution_id: string } | null>(null)
  
  const [teachers, setTeachers] = useState<TeacherWithUnits[]>([])
  const [allUnits, setAllUnits] = useState<Unit[]>([])
  
  const [selectedTeacher, setSelectedTeacher] = useState<TeacherWithUnits | null>(null)
  const [teacherUnitIds, setTeacherUnitIds] = useState<Set<string>>(new Set())
  
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const supabase = createBrowserClient()

  const loadData = async (instId: string) => {
    const [tRes, uRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('*, teacher_units(unit_id, units(name))')
        .eq('institution_id', instId)
        .eq('role', 'teacher')
        .order('full_name'),
      supabase
        .from('units')
        .select('*')
        .eq('institution_id', instId)
        .order('name')
    ])

    if (tRes.data) setTeachers(tRes.data as any[])
    if (uRes.data) setAllUnits(uRes.data as any[])
  }

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (!p || p.role !== 'admin') { router.replace('/login'); return }
      setProfile(p)

      await loadData(p.institution_id)
      setLoading(false)
    }
    init()
  }, [router, supabase])

  const handleSelectTeacher = (teacher: TeacherWithUnits) => {
    setSelectedTeacher(teacher)
    // Pre-fill the set with current units
    const currentList = teacher.teacher_units?.map(tu => tu.unit_id) ?? []
    setTeacherUnitIds(new Set(currentList))
  }

  const toggleUnit = (unitId: string) => {
    const next = new Set(teacherUnitIds)
    if (next.has(unitId)) {
      next.delete(unitId)
    } else {
      next.add(unitId)
    }
    setTeacherUnitIds(next)
  }

  const handleSaveAssignments = async () => {
    if (!selectedTeacher || !profile) return
    setSaving(true)

    // 1. Delete all current assignments for this teacher
    await supabase.from('teacher_units').delete().eq('teacher_id', selectedTeacher.id)

    // 2. Insert the new ones
    if (teacherUnitIds.size > 0) {
      const inserts = Array.from(teacherUnitIds).map(uid => ({
        teacher_id: selectedTeacher.id,
        unit_id: uid
      }))
      await supabase.from('teacher_units').insert(inserts)
    }

    await loadData(profile.institution_id)
    setSelectedTeacher(null)
    setSaving(false)
  }

  if (loading) return <PageLoader />

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="admin" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-6xl mx-auto w-full">
        <div className="mb-8 animate-slide-up">
          <p className="text-slate-500 text-sm">Faculty Management</p>
          <h1 className="font-display font-bold text-navy text-2xl mt-0.5">Teacher Assignments</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 flex flex-col gap-4">
            {teachers.length === 0 ? (
              <EmptyState icon="👨‍🏫" title="No teachers found" description="There are no teachers registered in this institution yet." />
            ) : (
              <div className="glass rounded-[2rem] p-6 lg:p-8 animate-slide-up">
                <div className="grid gap-4">
                  {teachers.map((teacher, i) => (
                    <div 
                      key={teacher.id} 
                      className={`glass-dark rounded-2xl p-5 border transition-all ${selectedTeacher?.id === teacher.id ? 'border-blue-500 bg-white shadow-blue-sm' : 'border-white/10 hover:border-slate-300 cursor-pointer'}`}
                      onClick={() => handleSelectTeacher(teacher)}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                              <span className="text-blue-600 font-bold">{teacher.full_name[0]}</span>
                            </div>
                            <div>
                              <h3 className="font-display font-bold text-navy text-lg leading-tight">{teacher.full_name}</h3>
                              <p className="text-xs text-slate-400 mt-0.5 select-all">{teacher.email}</p>
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-semibold text-blue-600">
                            {teacher.teacher_units?.length || 0}
                          </p>
                          <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Units</p>
                        </div>
                      </div>
                      
                      {teacher.teacher_units && teacher.teacher_units.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap gap-2">
                          {teacher.teacher_units.map(tu => (
                            <span key={tu.unit_id} className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-1 rounded-full">
                              {tu.units?.name ?? 'Unknown'}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            {selectedTeacher ? (
              <GlassCard className="animate-slide-up bg-blue-50/50 sticky top-10">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="font-display font-bold text-navy">Assign Units to {selectedTeacher.full_name.split(' ')[0]}</h2>
                  <button onClick={() => setSelectedTeacher(null)} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
                </div>
                
                <div className="flex flex-col gap-2 max-h-[50vh] overflow-y-auto mb-6 pr-2">
                  {allUnits.length === 0 ? (
                    <p className="text-sm text-slate-500 italic p-4 text-center">No units exist yet. Create some in the Courses view first.</p>
                  ) : (
                    allUnits.map(unit => {
                      const isSelected = teacherUnitIds.has(unit.id);
                      return (
                        <label 
                          key={unit.id} 
                          className={`flex items-start gap-3 p-3 rounded-xl cursor-pointer transition-colors border ${isSelected ? 'bg-blue-600/10 border-blue-200' : 'bg-white hover:bg-slate-50 border-slate-100'}`}
                        >
                          <input 
                            type="checkbox" 
                            className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            checked={isSelected}
                            onChange={() => toggleUnit(unit.id)}
                          />
                          <div>
                            <p className={`text-sm font-semibold block ${isSelected ? 'text-blue-800' : 'text-navy'}`}>{unit.name}</p>
                            {unit.description && <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{unit.description}</p>}
                          </div>
                        </label>
                      )
                    })
                  )}
                </div>
                
                <button 
                  onClick={handleSaveAssignments}
                  disabled={saving}
                  className="btn-primary w-full py-3 shadow-blue"
                >
                  {saving ? 'Saving...' : 'Save Assignments ✓'}
                </button>
              </GlassCard>
            ) : (
             <div className="glass-dark rounded-3xl p-8 flex flex-col items-center justify-center text-center opacity-70 sticky top-10">
               <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center text-3xl mb-4">👈</div>
               <p className="text-navy font-semibold">Select a Teacher</p>
               <p className="text-sm text-slate-500 mt-2">Click on a teacher card to modify their unit assignments.</p>
             </div>
            )}
          </div>
        </div>
      </main>

      <MobileNav role="admin" />
    </div>
  )
}
