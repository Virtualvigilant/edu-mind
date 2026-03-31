import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { analyzeStudentPerformance } from '@/lib/groq'
import { getMasteryLevel } from '@/lib/bkt'
import type { StudentAnalysisInput } from '@/lib/types'

export async function POST(req: NextRequest) {
  try {
    const { student_id } = await req.json()

    if (!student_id) {
      return NextResponse.json({ error: 'Missing student_id' }, { status: 400 })
    }

    // 1. Fetch student profile
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('full_name')
      .eq('id', student_id)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 })
    }

    // 2. Fetch student knowledge states
    const { data: states, error: statesErr } = await supabaseAdmin
      .from('knowledge_states')
      .select('p_mastery, competencies(name, units(name))')
      .eq('student_id', student_id)

    if (statesErr) {
      console.error('[POST /api/ai/analyze-student] states error:', statesErr)
      return NextResponse.json({ error: statesErr.message }, { status: 500 })
    }

    // 3. Format data for Groq
    const inputStates: StudentAnalysisInput['knowledgeStates'] = (states ?? []).map(s => {
      const competency = Array.isArray(s.competencies) ? s.competencies[0] : s.competencies
      const unit = competency && typeof competency === 'object' && 'units' in competency 
        ? (Array.isArray(competency.units) ? competency.units[0] : competency.units) 
        : null

      return {
        competencyName: (competency as any)?.name ?? 'Unknown Competency',
        unitName: (unit as any)?.name ?? 'Unknown Unit',
        masteryLevel: getMasteryLevel(s.p_mastery),
        pMastery: s.p_mastery,
      }
    })

    const result = await analyzeStudentPerformance({
      studentName: profile.full_name,
      knowledgeStates: inputStates,
    })

    return NextResponse.json({ analysis: result })
  } catch (err) {
    console.error('[POST /api/ai/analyze-student]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
