import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { runBKTSequence, getMasteryLevel, getTaskType, DEFAULT_BKT_PARAMS } from '@/lib/bkt'
import { generateTask } from '@/lib/groq'
import type { SubmitMarksRequest, SubmitMarksResponse } from '@/lib/types'

export async function POST(req: NextRequest) {
  try {
    const body: SubmitMarksRequest = await req.json()
    const { exam_id, student_id, results } = body

    if (!exam_id || !student_id || !Array.isArray(results)) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // ── 1. Replace question results for this student+exam ───────────
    // Some deployments don't have the unique constraint needed by ON CONFLICT.
    // Use delete+insert so saving works regardless of DB constraint setup.
    const rowData = results.map(r => ({
      exam_id,
      student_id,
      question_id: r.question_id,
      passed: r.passed,
    }))

    const { error: deleteResultsError } = await supabaseAdmin
      .from('student_question_results')
      .delete()
      .eq('exam_id', exam_id)
      .eq('student_id', student_id)

    if (deleteResultsError) throw deleteResultsError

    const { error: insertResultsError } = await supabaseAdmin
      .from('student_question_results')
      .insert(rowData)

    if (insertResultsError) throw insertResultsError

    // ── 2. Fetch questions with their competencies to group by competency ─────
    const { data: questions, error: qErr } = await supabaseAdmin
      .from('questions')
      .select('id, competency_id, text, competencies(id, name, units(id, name))')
      .eq('exam_id', exam_id)

    if (qErr) throw qErr

    // Map question_id → result for fast lookup
    const resultMap = new Map(results.map(r => [r.question_id, r.passed]))

    // Group responses by competency_id
    const competencyResponses = new Map<
      string,
      { responses: boolean[]; competencyName: string; unitName: string; failedTexts: string[] }
    >()

    for (const q of questions ?? []) {
      const passed = resultMap.get(q.id) ?? true
      const rawCompetency = Array.isArray(q.competencies) ? q.competencies[0] : q.competencies
      const competency = rawCompetency as unknown as { id: string; name: string; units?: { id: string; name: string } } | null
      
      if (!competency) continue

      if (!competencyResponses.has(q.competency_id)) {
        competencyResponses.set(q.competency_id, {
          responses: [],
          competencyName: competency.name,
          unitName: competency.units?.name ?? 'Unknown Unit',
          failedTexts: [],
        })
      }

      const entry = competencyResponses.get(q.competency_id)!
      entry.responses.push(passed)
      if (!passed && q.text) entry.failedTexts.push(q.text)
    }

    // ── 3. Fetch existing knowledge states for this student ────────
    const competencyIds = [...competencyResponses.keys()]
    const { data: existingStates } = await supabaseAdmin
      .from('knowledge_states')
      .select('competency_id, p_mastery')
      .eq('student_id', student_id)
      .in('competency_id', competencyIds)

    const existingMap = new Map(existingStates?.map((s: { competency_id: string; p_mastery: number }) => [s.competency_id, s.p_mastery]) ?? [])

    // ── 4. Run BKT per competency ───────────────────────────────────────
    const knowledgeUpserts: Array<{ student_id: string; competency_id: string; p_mastery: number; updated_at: string }> = []
    const tasksToGenerate: Array<{
      competency_id: string; competencyName: string; unitName: string;
      p_mastery: number; failedTexts: string[]
    }> = []

    for (const [competency_id, data] of competencyResponses.entries()) {
      const initialMastery = existingMap.get(competency_id) ?? DEFAULT_BKT_PARAMS.p_init
      const newMastery = runBKTSequence(data.responses, initialMastery)

      knowledgeUpserts.push({
        student_id,
        competency_id,
        p_mastery: newMastery,
        updated_at: new Date().toISOString(),
      })

      if (getTaskType(newMastery) !== null) {
        tasksToGenerate.push({
          competency_id,
          competencyName: data.competencyName,
          unitName: data.unitName,
          p_mastery: newMastery,
          failedTexts: data.failedTexts,
        })
      }
    }

    // ── 5. Replace knowledge states for touched competencies ────────
    // Avoid ON CONFLICT dependency to keep this endpoint robust across schemas.
    if (competencyIds.length > 0) {
      const { error: deleteKsError } = await supabaseAdmin
        .from('knowledge_states')
        .delete()
        .eq('student_id', student_id)
        .in('competency_id', competencyIds)

      if (deleteKsError) throw deleteKsError
    }

    const { error: ksError } = await supabaseAdmin
      .from('knowledge_states')
      .insert(knowledgeUpserts)

    if (ksError) throw ksError

    // Return success immediately — task generation runs after response
    const response = NextResponse.json<SubmitMarksResponse>({
      success: true,
      tasks_generated: tasksToGenerate.length,
      message: `Marks saved. Generating ${tasksToGenerate.length} personalised task(s).`,
    })

    // ── 6. Fetch student name for Groq prompt ─────────────────────
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('full_name')
      .eq('id', student_id)
      .single()

    const studentName = profile?.full_name ?? 'Student'

    // ── 7. Generate tasks via Groq (runs after response is sent) ──
    // We deliberately don't await — fire and forget after returning to keep UI snappy
    ;(async () => {
      for (const task of tasksToGenerate) {
        const masteryLevel = getMasteryLevel(task.p_mastery)
        const taskType = getTaskType(task.p_mastery)!

        const generated = await generateTask({
          studentName,
          competencyName: task.competencyName,
          unitName: task.unitName,
          masteryLevel,
          taskType,
          failedQuestions: task.failedTexts,
          p_mastery: task.p_mastery,
        })

        await supabaseAdmin.from('task_assignments').insert({
          student_id,
          competency_id: task.competency_id,
          description: generated.description,
          hint: generated.hint,
          task_type: taskType,
          status: 'pending',
        })
      }
    })()

    return response
  } catch (err) {
    console.error('[POST /api/marks/submit]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
