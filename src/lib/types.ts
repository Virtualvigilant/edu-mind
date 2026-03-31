// ── Core domain types ────────────────────────────────────────────────

export type UserRole = 'admin' | 'teacher' | 'student' | 'parent'
export type MasteryLevel = 'mastered' | 'developing' | 'struggling' | 'not_started'
export type TaskType = 'revision' | 'practice' | 'challenge'
export type TaskStatus = 'pending' | 'assigned' | 'completed' | 'skipped'

export interface Institution {
  id: string
  name: string
  type: string
}

export interface Profile {
  id: string
  full_name: string
  role: 'student' | 'teacher' | 'parent' | 'admin'
  institution_id: string
  email?: string
  created_at: string
  institutions?: Institution
}

export interface Course {
  id: string
  institution_id: string
  name: string
  description?: string
  created_at: string
}

export interface Unit {
  id: string
  institution_id: string
  name: string
  description?: string
  created_at: string
  courses?: Course[] // Conceptual depending on join
}

export interface Competency {
  id: string
  name: string
  unit_id: string
  units?: Unit
}

export interface Exam {
  id: string
  title: string
  unit_id: string
  teacher_id: string
  created_at: string
  units?: Unit
}

export interface Question {
  id: string
  exam_id: string
  competency_id: string
  text: string | null
  order_index: number
  competencies?: Competency
}

export interface StudentQuestionResult {
  id: string
  exam_id: string
  student_id: string
  question_id: string
  passed: boolean
}

export interface KnowledgeState {
  id: string // No longer exists technically, uses strict composite PK, but good for UI keys if pulled
  student_id: string
  competency_id: string
  p_mastery: number
  updated_at: string
  competencies?: Competency & { units?: Unit }
}

export interface KnowledgeStateWithLevel extends KnowledgeState {
  mastery_level: MasteryLevel
}

export interface TaskAssignment {
  id: string
  student_id: string
  competency_id: string
  description: string
  hint?: string
  task_type: TaskType
  status: TaskStatus
  created_at: string
  competencies?: Competency & { units?: Unit }
}

// ── API request / response shapes ────────────────────────────────────

export interface SubmitMarksRequest {
  exam_id: string
  student_id: string
  results: Array<{
    question_id: string
    passed: boolean
  }>
}

export interface SubmitMarksResponse {
  success: boolean
  tasks_generated: number
  message: string
}

export interface QuestionSummaryItem {
  question_id: string
  question_text: string | null
  competency_name: string
  order_index: number
  fail_count: number
  total_count: number
  failure_rate: number
}

export interface ClassKnowledgeItem {
  student_id: string
  student_name: string
  competency_id: string
  competency_name: string
  unit_name: string
  p_mastery: number
  mastery_level: MasteryLevel
}

// ── UI helper types ───────────────────────────────────────────────────

export interface StatCard {
  label: string
  value: string | number
  icon: string
  color: string
  bg: string
}

export interface StudentAnalysisInput {
  studentName: string
  knowledgeStates: Array<{
    competencyName: string
    unitName: string
    masteryLevel: string
    pMastery: number
  }>
}

export interface StudentAnalysisResult {
  strengths: string
  weaknesses: string
  actionableAdvice: string
}
