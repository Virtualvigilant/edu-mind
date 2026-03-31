import Groq from 'groq-sdk'
import type { MasteryLevel, TaskType } from './types'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

interface GenerateTaskInput {
  studentName: string
  competencyName: string
  unitName: string
  masteryLevel: MasteryLevel
  taskType: TaskType
  failedQuestions: string[]   // question texts or empty strings
  p_mastery: number
}

interface GeneratedTask {
  description: string
  hint: string
}

const DEFAULT_TASKS: Record<TaskType, GeneratedTask> = {
  revision: {
    description: 'Review the core concepts for this competency and revisit your class notes. Focus on understanding the fundamentals before attempting exercises.',
    hint: 'Start with the definitions and work through basic examples step by step.',
  },
  practice: {
    description: 'Work through a set of practice exercises for this competency. You have a good foundation — now strengthen it by solving varied problems.',
    hint: 'Try to solve each problem independently before checking your work.',
  },
  challenge: {
    description: 'Take on advanced problems for this competency. Your mastery is strong — push it further with complex, multi-step challenges.',
    hint: 'Look for connections between concepts and think about edge cases.',
  },
}

/**
 * Generate a personalised task description using Groq's LLM.
 * Falls back to a safe default if the LLM call fails or returns invalid JSON.
 */
export async function generateTask(input: GenerateTaskInput): Promise<GeneratedTask> {
  const {
    studentName,
    competencyName,
    unitName,
    masteryLevel,
    taskType,
    failedQuestions,
    p_mastery,
  } = input

  const failedContext = failedQuestions.length > 0
    ? `They specifically struggled with: ${failedQuestions.filter(Boolean).slice(0, 3).join('; ')}.`
    : ''

  const prompt = `You are an encouraging educational AI assistant helping a Kenyan secondary school or university student.

Student name: ${studentName}
Unit: ${unitName}
Competency: ${competencyName}
Competency level: ${masteryLevel} (${Math.round(p_mastery * 100)}% estimated competency)
Task type to generate: ${taskType}
${failedContext}

Generate a SHORT, specific, encouraging task for this student. Be warm and direct.

Respond ONLY with valid JSON in this exact format:
{"description": "...", "hint": "..."}

Rules:
- description: 1-2 sentences, specific to the competency, encouraging, max 200 chars
- hint: 1 sentence practical tip, max 100 chars
- No markdown, no extra fields, no preamble`

  try {
    const completion = await groq.chat.completions.create({
      model: 'llama3-8b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 200,
      temperature: 0.7,
    })

    const raw = completion.choices[0]?.message?.content?.trim() ?? ''

    // Strip any accidental markdown fences
    const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()
    const parsed = JSON.parse(cleaned) as GeneratedTask

    if (typeof parsed.description === 'string' && typeof parsed.hint === 'string') {
      return {
        description: parsed.description.slice(0, 300),
        hint: parsed.hint.slice(0, 150),
      }
    }

    return DEFAULT_TASKS[taskType]
  } catch (err) {
    console.error('[Groq] Task generation failed:', err)
    return DEFAULT_TASKS[taskType]
  }
}

export async function analyzeStudentPerformance(input: import('./types').StudentAnalysisInput): Promise<import('./types').StudentAnalysisResult> {
  const { studentName, knowledgeStates } = input

  if (knowledgeStates.length === 0) {
    return {
      strengths: 'Not enough data yet to determine strengths.',
      weaknesses: 'Not enough data yet to determine weaknesses.',
      actionableAdvice: 'Encourage the student to take more exams to build up their knowledge profile.',
    }
  }

  const sortedStates = [...knowledgeStates].sort((a, b) => b.pMastery - a.pMastery)
  
  const stateSummary = sortedStates.map(s => 
    `- ${s.unitName} > ${s.competencyName}: ${Math.round(s.pMastery * 100)}% mastery (${s.masteryLevel})`
  ).join('\n')

  const prompt = `You are an expert AI educational analyst helping a teacher understand a student's performance based on Bayesian Knowledge Tracing (BKT) data mapped to the Competency-Based Curriculum (CBC).

Student Name: ${studentName}

Current Competency Levels:
${stateSummary}

Analyze the student's performance. Identify their top strengths, their main weaknesses (knowledge gaps), and provide exactly 1-2 sentences of actionable advice for the teacher to help this student. Be objective, concise, and constructive.

Respond ONLY with valid JSON in this exact format:
{"strengths": "1-2 sentences", "weaknesses": "1-2 sentences", "actionableAdvice": "1-2 sentences"}

Rules:
- No markdown, no extra fields, no preamble`

  try {
    const completion = await groq.chat.completions.create({
      model: 'llama3-8b-8192',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 300,
      temperature: 0.5,
    })

    const raw = completion.choices[0]?.message?.content?.trim() ?? ''
    const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()
    
    return JSON.parse(cleaned) as import('./types').StudentAnalysisResult
  } catch (err) {
    console.error('[Groq] Student analysis failed:', err)
    return {
      strengths: 'Could not generate strengths at this time.',
      weaknesses: 'Could not generate weaknesses at this time.',
      actionableAdvice: 'Please check back later or review the data manually.',
    }
  }
}
