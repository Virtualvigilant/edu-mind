'use client'

import { useEffect, useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabase/client'
import Sidebar, { MobileNav } from '@/components/Sidebar'
import { PageLoader, EmptyState, GlassCard } from '@/components/ui'
import { getMasteryLevel, MASTERY_COLORS, MASTERY_LABELS } from '@/lib/bkt'
import type { MasteryLevel } from '@/lib/types'
import { clsx } from 'clsx'

// ── Types ─────────────────────────────────────────────────────────────

interface HierarchyUnit {
  id: string
  name: string
}

interface HierarchyExam {
  id: string
  title: string
  created_at: string
}

interface HierarchyCourse {
  id: string
  name: string
  units: HierarchyUnit[]
}

interface StudentAnalytics {
  id: string
  full_name: string
  passes: number
  fails: number
  total: number
  score_percentage: number
}

type SortOption = 'name_asc' | 'score_desc' | 'score_asc' | 'struggling_first'

const SORT_OPTIONS: { label: string; value: SortOption }[] = [
  { label: 'Name (A-Z)', value: 'name_asc' },
  { label: 'Highest Score First', value: 'score_desc' },
  { label: 'Lowest Score First', value: 'score_asc' },
  { label: 'Critical Risk (Failing First)', value: 'struggling_first' },
]

export default function StudentsHierarchyPage() {
  const router = useRouter()
  const [profile, setProfile] = useState<{ full_name: string, institution_id: string } | null>(null)
  
  // Navigation State
  const [courses, setCourses] = useState<HierarchyCourse[]>([])
  const [selectedCourse, setSelectedCourse] = useState<HierarchyCourse | null>(null)
  const [selectedUnit, setSelectedUnit] = useState<HierarchyUnit | null>(null)
  const [selectedExam, setSelectedExam] = useState<HierarchyExam | null>(null)
  
  // Data State
  const [exams, setExams] = useState<HierarchyExam[]>([])
  const [students, setStudents] = useState<StudentAnalytics[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('name_asc')
  
  // App State
  const [loading, setLoading] = useState(true)
  const [loadingExams, setLoadingExams] = useState(false)
  const [loadingStudents, setLoadingStudents] = useState(false)

  const supabase = createBrowserClient()

  // 1. Initial Load: Fetch Courses & Teacher Units
  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.replace('/login'); return }

      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      if (!p || p.role !== 'teacher') { router.replace('/login'); return }
      setProfile(p)

      const { data: tu } = await supabase
        .from('teacher_units')
        .select(`
          unit_id,
          units (
            id, name,
            course_units (courses (id, name))
          )
        `)
        .eq('teacher_id', user.id)

      const courseMap = new Map<string, HierarchyCourse>()

      if (tu) {
        tu.forEach((row: any) => {
          const u = row.units
          if (!u) return
          
          const relatedCourses = u.course_units?.map((cu: any) => cu.courses).filter(Boolean) ?? []
          relatedCourses.forEach((c: any) => {
            if (!courseMap.has(c.id)) courseMap.set(c.id, { id: c.id, name: c.name, units: [] })
            const mappedCourse = courseMap.get(c.id)!
            if (!mappedCourse.units.find(mu => mu.id === u.id)) mappedCourse.units.push({ id: u.id, name: u.name })
          })
        })
      }

      setCourses(Array.from(courseMap.values()).sort((a,b) => a.name.localeCompare(b.name)))
      setLoading(false)
    }
    init()
  }, [router, supabase])

  // 2. Fetch Exams when a Unit is Selected
  useEffect(() => {
    const loadExams = async () => {
      if (!selectedUnit) return
      setLoadingExams(true)
      const { data: exms } = await supabase
        .from('exams')
        .select('id, title, created_at')
        .eq('unit_id', selectedUnit.id)
        .order('created_at', { ascending: false })
        
      setExams(exms ?? [])
      setLoadingExams(false)
    }
    loadExams()
  }, [selectedUnit, supabase])

  // 3. Fetch Student Exam Results when an Exam is Selected
  useEffect(() => {
    const loadStudents = async () => {
      if (!selectedExam || !selectedUnit) return
      setLoadingStudents(true)
      
      // A. Fetch students enrolled in this unit
      const { data: su } = await supabase
        .from('student_units')
        .select('student_id, profiles!inner(id, full_name)')
        .eq('unit_id', selectedUnit.id)

      if (!su || su.length === 0) {
        setStudents([])
        setLoadingStudents(false)
        return
      }

      const enrolledStudents = su.map((row: any) => {
        const p = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles
        return { id: p.id, full_name: p.full_name }
      })
      const studentIds = enrolledStudents.map(s => s.id)

      // B. Fetch marks for this specific exam
      const { data: results } = await supabase
        .from('student_question_results')
        .select('student_id, passed')
        .eq('exam_id', selectedExam.id)
        .in('student_id', studentIds)

      // C. Aggregate marks per student
      const marksMap = new Map<string, { passes: number, fails: number }>()
      enrolledStudents.forEach(s => marksMap.set(s.id, { passes: 0, fails: 0 }))

      results?.forEach((r: any) => {
         const m = marksMap.get(r.student_id)
         if (m) {
           if (r.passed) m.passes++
           else m.fails++
         }
      })

      const analytics: StudentAnalytics[] = enrolledStudents.map(student => {
        const m = marksMap.get(student.id)!
        const t = m.passes + m.fails
        return {
          ...student,
          passes: m.passes,
          fails: m.fails,
          total: t,
          score_percentage: t > 0 ? (m.passes / t) * 100 : 0
        }
      })

      setStudents(analytics)
      setLoadingStudents(false)
    }

    loadStudents()
  }, [selectedExam, selectedUnit, supabase])

  // 4. Sorting & Filtering
  const filteredAndSortedStudents = useMemo(() => {
    let result = [...students]

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      result = result.filter(s => s.full_name.toLowerCase().includes(q))
    }

    result.sort((a, b) => {
      if (sortBy === 'name_asc') return a.full_name.localeCompare(b.full_name)
      if (sortBy === 'score_desc') return b.score_percentage - a.score_percentage
      if (sortBy === 'score_asc') return a.score_percentage - b.score_percentage
      
      if (sortBy === 'struggling_first') {
         // Sort by Lowest Score first, then name
         if (a.score_percentage !== b.score_percentage) return a.score_percentage - b.score_percentage
         return a.full_name.localeCompare(b.full_name)
      }
      return 0
    })

    return result
  }, [students, searchQuery, sortBy])

  // ── Handlers ──────────────────────────────────────────────────────────

  const resetToCourses = () => {
    setSelectedCourse(null)
    setSelectedUnit(null)
    setSelectedExam(null)
    setExams([])
    setStudents([])
    setSearchQuery('')
  }
  
  const resetToUnits = () => {
    setSelectedUnit(null)
    setSelectedExam(null)
    setExams([])
    setStudents([])
    setSearchQuery('')
  }

  const resetToExams = () => {
    setSelectedExam(null)
    setStudents([])
    setSearchQuery('')
  }

  // ── Render Helpers ──────────────────────────────────────────────────

  if (loading) return <PageLoader />

  return (
    <div className="flex min-h-screen bg-[#eaf0fb]">
      <Sidebar role="teacher" userName={profile?.full_name ?? ''} />

      <main className="flex-1 p-6 lg:p-10 pb-28 lg:pb-10 max-w-6xl mx-auto w-full">
        {/* Breadcrumb Header */}
        <div className="mb-8 animate-slide-up">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500 mb-2 font-medium">
             <button onClick={resetToCourses} className={`hover:text-blue-600 transition-colors ${!selectedCourse ? 'text-blue-600 font-bold' : ''}`}>
               All Courses
             </button>
             {selectedCourse && (
               <>
                 <span>/</span>
                 <button onClick={resetToUnits} className={`hover:text-blue-600 transition-colors ${selectedCourse && !selectedUnit ? 'text-blue-600 font-bold' : ''}`}>
                   {selectedCourse.name}
                 </button>
               </>
             )}
             {selectedUnit && (
               <>
                 <span>/</span>
                 <button onClick={resetToExams} className={`hover:text-blue-600 transition-colors ${selectedUnit && !selectedExam ? 'text-blue-600 font-bold' : ''}`}>
                   {selectedUnit.name}
                 </button>
               </>
             )}
             {selectedExam && (
               <>
                 <span>/</span>
                 <span className="text-navy font-bold max-w-[200px] truncate">{selectedExam.title}</span>
               </>
             )}
          </div>
          
          <h1 className="font-display font-bold text-navy text-2xl md:text-3xl mt-0.5">
            {!selectedCourse && 'Course Directory'}
            {selectedCourse && !selectedUnit && 'Select Unit'}
            {selectedUnit && !selectedExam && 'Select CAT / Exam'}
            {selectedExam && 'Student Exam Analytics'}
          </h1>
        </div>

        {/* ── Level 1: Course Selection ──────────────────────────────── */}
        {!selectedCourse && (
           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
             {courses.map((course, i) => (
               <button
                 key={course.id}
                 onClick={() => setSelectedCourse(course)}
                 className="glass rounded-2xl p-6 text-left hover:-translate-y-1 hover:shadow-lg transition-all duration-300 group relative overflow-hidden border border-white/40"
               >
                 <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-bl-full pointer-events-none transition-colors group-hover:bg-blue-500/10" />
                 <h2 className="font-display font-bold text-navy text-lg mb-1 leading-tight">{course.name}</h2>
                 <p className="text-sm text-slate-500 font-medium">{course.units.length} Assigned Unit(s)</p>
               </button>
             ))}
           </div>
        )}

        {/* ── Level 2: Unit Selection ────────────────────────────────── */}
        {selectedCourse && !selectedUnit && (
           <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl">
             {selectedCourse.units.map(unit => (
                <button
                  key={unit.id}
                  onClick={() => setSelectedUnit(unit)}
                  className="glass rounded-xl p-5 flex items-center justify-between text-left hover:border-blue-400 border border-transparent transition-all hover:shadow-md group"
                >
                  <div>
                    <p className="text-xs font-bold text-blue-500 uppercase tracking-wider mb-1">Unit</p>
                    <p className="font-semibold text-navy text-lg">{unit.name}</p>
                  </div>
                </button>
             ))}
           </div>
        )}

        {/* ── Level 3: Exam Selection ────────────────────────────────── */}
        {selectedUnit && !selectedExam && (
           <div>
              {loadingExams ? <PageLoader /> : exams.length === 0 ? (
                 <EmptyState icon="📄" title="No Exams Yet" description="You haven't uploaded any exams for this unit yet." />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl">
                   {exams.map(exam => (
                      <button
                        key={exam.id}
                        onClick={() => setSelectedExam(exam)}
                        className="glass rounded-xl p-5 flex items-center justify-between text-left hover:border-blue-400 border border-transparent transition-all hover:shadow-md group"
                      >
                        <div>
                          <p className="font-semibold text-navy text-lg">{exam.title}</p>
                          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-1">{new Date(exam.created_at).toLocaleDateString()}</p>
                        </div>
                      </button>
                   ))}
                </div>
              )}
           </div>
        )}

        {/* ── Level 4: Student Analytics Grid ─────────────────────────── */}
        {selectedExam && (
          <div className="flex flex-col gap-6 animate-slide-up">
             
             {/* Toolbar */}
             <div className="glass rounded-2xl p-3 flex flex-col sm:flex-row gap-3">
               <input
                 type="text"
                 placeholder="Search student names..."
                 value={searchQuery}
                 onChange={e => setSearchQuery(e.target.value)}
                 className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-blue-500"
               />
               <div className="shrink-0 flex items-center bg-white border border-slate-200 rounded-xl px-3 focus-within:ring-1 focus-within:ring-blue-500">
                 <span className="text-slate-400 text-sm font-medium mr-2">Sort:</span>
                 <select
                   value={sortBy}
                   onChange={e => setSortBy(e.target.value as SortOption)}
                   className="bg-transparent py-3 pr-4 text-sm font-semibold text-navy focus:outline-none cursor-pointer"
                 >
                   {SORT_OPTIONS.map(opt => (
                     <option key={opt.value} value={opt.value}>{opt.label}</option>
                   ))}
                 </select>
               </div>
             </div>

             {/* Students Grid */}
             {loadingStudents ? <PageLoader /> : filteredAndSortedStudents.length === 0 ? (
                <EmptyState icon="🧑‍🎓" title="No matching students" description="All students filtered out, or none enrolled." />
             ) : (
               <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                 {filteredAndSortedStudents.map((student) => {
                   const hasMarkings = student.total > 0
                   const isPassing = student.score_percentage >= 50
                   
                   return (
                     <Link
                       key={student.id}
                       href={`/teacher/students/exam/${selectedExam.id}/student/${student.id}`}
                       className={clsx(
                         'glass rounded-2xl p-5 flex flex-col gap-4 border-2 transition-all hover:-translate-y-1 hover:shadow-lg relative overflow-hidden group',
                         hasMarkings 
                           ? (isPassing ? 'border-emerald-100 bg-emerald-50/20' : 'border-rose-100 bg-rose-50/20') 
                           : 'border-white/60 bg-slate-50'
                       )}
                     >
                       <div className="flex items-start justify-between">
                         <div className="flex items-center gap-3">
                           <div className={clsx(
                              "w-11 h-11 rounded-full flex items-center justify-center shrink-0 border",
                              hasMarkings ? (isPassing ? 'bg-emerald-100 text-emerald-600 border-emerald-200' : 'bg-rose-100 text-rose-600 border-rose-200') : 'bg-slate-200 text-slate-500 border-slate-300'
                           )}>
                             <span className="font-bold text-lg opacity-80">{student.full_name[0]}</span>
                           </div>
                           <h3 className="font-display font-bold text-base leading-tight text-navy">
                             {student.full_name}
                           </h3>
                         </div>
                       </div>

                       <div className="mt-auto pt-2">
                         {hasMarkings ? (
                            <div className="flex items-end justify-between">
                               <div>
                                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Score</p>
                                  <p className="text-lg font-bold text-navy">{Math.round(student.score_percentage)}%</p>
                               </div>
                               <span className={clsx("px-2 py-1 rounded text-[10px] font-bold uppercase tracking-widest", isPassing ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700')}>
                                  {isPassing ? 'Passed' : 'Struggling'}
                               </span>
                            </div>
                         ) : (
                            <div className="text-center bg-slate-100/50 py-2 rounded-lg border border-slate-200">
                               <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Unmarked Paper</p>
                            </div>
                         )}
                       </div>
                     </Link>
                   )
                 })}
               </div>
             )}
          </div>
        )}
      </main>

      <MobileNav role="teacher" />
    </div>
  )
}
