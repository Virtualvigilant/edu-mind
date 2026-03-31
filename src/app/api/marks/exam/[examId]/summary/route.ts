import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const examId = searchParams.get('exam')
    if (!examId) {
      return NextResponse.json({ error: 'Missing exam id' }, { status: 400 })
    }

    // 1. Get all questions for the exam with competency info
    const { data: questions, error: qErr } = await supabaseAdmin
      .from('questions')
      .select('id, competencies(name)')
      .eq('exam_id', examId)
    if (qErr) throw qErr

    const qList = questions ?? []
    const compMap = new Map<string, string>() // question_id -> competency name
    qList.forEach(q => {
      const comp = Array.isArray(q.competencies) ? q.competencies[0] : q.competencies
      compMap.set(q.id, comp?.name ?? 'General')
    })

    // 2. Get all results for this exam
    const { data: results, error: rErr } = await supabaseAdmin
      .from('student_question_results')
      .select('question_id, passed')
      .eq('exam_id', examId)
    if (rErr) throw rErr

    // 3. Aggregate per competency
    const compStats = new Map<string, { total: number; fails: number; question_text?: string }>()
    results?.forEach(r => {
      const compName = compMap.get(r.question_id) ?? 'General'
      if (!compStats.has(compName)) compStats.set(compName, { total: 0, fails: 0 })
      const stats = compStats.get(compName)!
      stats.total++
      if (!r.passed) stats.fails++
    })

    const summary = Array.from(compStats.entries()).map(([competency, s]) => ({
      competency_name: competency,
      failure_rate: s.total > 0 ? s.fails / s.total : 0,
      total_count: s.total,
    }))

    return NextResponse.json({ summary })
  } catch (err: any) {
    console.error('[GET /api/marks/exam/summary]', err)
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}
