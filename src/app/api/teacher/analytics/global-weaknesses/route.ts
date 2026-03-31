import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function GET(req: NextRequest) {
  try {
    const { data: { user } } = await supabaseAdmin.auth.getUser(req.headers.get('Authorization')?.split(' ')[1] || '')
    
    // 1. Get recent exams by this teacher
    const { data: exams } = await supabaseAdmin
      .from('exams')
      .select('id')
      .order('created_at', { ascending: false })
      .limit(5)
    
    if (!exams || exams.length === 0) {
      return NextResponse.json({ weaknesses: [] })
    }

    const examIds = exams.map(e => e.id)

    // 2. Get all questions for these exams
    const { data: questions } = await supabaseAdmin
      .from('questions')
      .select('id, exam_id, competencies(name)')
      .in('exam_id', examIds)
    
    const compMap = new Map()
    questions?.forEach(q => {
      const comp = Array.isArray(q.competencies) ? q.competencies[0] : q.competencies
      compMap.set(q.id, comp?.name || 'General')
    })

    // 3. Get results for these exams
    const { data: results } = await supabaseAdmin
      .from('student_question_results')
      .select('question_id, passed')
      .in('exam_id', examIds)

    if (!results || results.length === 0) {
      return NextResponse.json({ weaknesses: [] })
    }

    // 4. Aggregate
    const stats = new Map<string, { total: number; fails: number }>()
    results.forEach(r => {
      const name = compMap.get(r.question_id)
      if (!name) return
      if (!stats.has(name)) stats.set(name, { total: 0, fails: 0 })
      const s = stats.get(name)!
      s.total++
      if (!r.passed) s.fails++
    })

    const weaknesses = Array.from(stats.entries())
      .map(([name, s]) => ({
        name,
        fail_rate: s.total > 0 ? s.fails / s.total : 0,
        count: s.total
      }))
      .filter(w => w.fail_rate > 0.3) // Only show topics where > 30% failed
      .sort((a,b) => b.fail_rate - a.fail_rate)
      .slice(0, 3)

    return NextResponse.json({ weaknesses })
  } catch (err: any) {
    console.error('[GET /api/teacher/analytics/global-weaknesses]', err)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
