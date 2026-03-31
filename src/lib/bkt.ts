import type { MasteryLevel, TaskType } from './types'

// ── Parameters ────────────────────────────────────────────────────────

export interface BKTParams {
  /** Prior probability of knowing the topic before any evidence */
  p_init: number
  /** Learning rate: probability of transitioning to knowing after an attempt */
  p_transit: number
  /** Slip: probability of answering incorrectly even if the topic is known */
  p_slip: number
  /** Guess: probability of answering correctly even if the topic is unknown */
  p_guess: number
}

export const DEFAULT_BKT_PARAMS: BKTParams = {
  p_init:    0.10,
  p_transit: 0.20,
  p_slip:    0.10,
  p_guess:   0.20,
}

// ── Core update function ──────────────────────────────────────────────

/**
 * Perform a single Bayesian Knowledge Tracing update.
 *
 * @param p_mastery  Current mastery probability [0, 1]
 * @param correct    Whether the student answered correctly
 * @param params     BKT parameters (defaults to tuned Kenyan classroom values)
 * @returns          Updated mastery probability [0, 1]
 */
export function updateBKT(
  p_mastery: number,
  correct: boolean,
  params: BKTParams = DEFAULT_BKT_PARAMS
): number {
  const { p_transit, p_slip, p_guess } = params

  // Step 1 — Bayesian posterior update given the observed response
  let p_posterior: number
  if (correct) {
    // P(L | correct) ∝ P(correct | L) · P(L)
    const p_correct_known   = 1 - p_slip
    const p_correct_unknown = p_guess
    const p_correct = p_correct_known * p_mastery + p_correct_unknown * (1 - p_mastery)
    p_posterior = (p_correct_known * p_mastery) / p_correct
  } else {
    // P(L | wrong) ∝ P(wrong | L) · P(L)
    const p_wrong_known   = p_slip
    const p_wrong_unknown = 1 - p_guess
    const p_wrong = p_wrong_known * p_mastery + p_wrong_unknown * (1 - p_mastery)
    p_posterior = (p_wrong_known * p_mastery) / p_wrong
  }

  // Step 2 — Transit update: model the chance the student learned from the attempt
  const p_new = p_posterior + (1 - p_posterior) * p_transit

  // Clamp to [0, 1]
  return Math.min(1, Math.max(0, p_new))
}

// ── Sequence runner ───────────────────────────────────────────────────

/**
 * Run BKT over a full sequence of responses for a single topic.
 *
 * @param responses       Ordered array of booleans (true = passed)
 * @param initialMastery  Starting mastery (use existing DB value or p_init)
 * @param params          BKT parameters
 */
export function runBKTSequence(
  responses: boolean[],
  initialMastery: number = DEFAULT_BKT_PARAMS.p_init,
  params: BKTParams = DEFAULT_BKT_PARAMS
): number {
  let mastery = initialMastery
  for (const correct of responses) {
    mastery = updateBKT(mastery, correct, params)
  }
  return mastery
}

// ── Mastery classification ────────────────────────────────────────────

export function getMasteryLevel(p_mastery: number): MasteryLevel {
  if (p_mastery >= 0.80) return 'mastered'
  if (p_mastery >= 0.55) return 'developing'
  if (p_mastery >= 0.30) return 'struggling'
  return 'not_started'
}

/**
 * Determine what task type to assign, or null if the student has mastered.
 */
export function getTaskType(p_mastery: number): TaskType | null {
  if (p_mastery >= 0.80) return null          // mastered — no task
  if (p_mastery >= 0.40) return 'practice'    // developing — consolidate
  return 'revision'                            // struggling / not started — revise
}

// ── Display helpers ───────────────────────────────────────────────────

export const MASTERY_COLORS: Record<MasteryLevel, string> = {
  mastered:    'text-emerald-600 bg-emerald-50 border-emerald-200',
  developing:  'text-amber-600 bg-amber-50 border-amber-200',
  struggling:  'text-rose-600 bg-rose-50 border-rose-200',
  not_started: 'text-slate-500 bg-slate-50 border-slate-200',
}

export const MASTERY_BAR_COLORS: Record<MasteryLevel, string> = {
  mastered:    'bg-emerald-500',
  developing:  'bg-amber-400',
  struggling:  'bg-rose-400',
  not_started: 'bg-slate-300',
}

export const MASTERY_LABELS: Record<MasteryLevel, string> = {
  mastered:    'Mastered',
  developing:  'Developing',
  struggling:  'Struggling',
  not_started: 'Not Started',
}

export const TASK_TYPE_COLORS: Record<string, string> = {
  revision:  'border-rose-400 bg-rose-50',
  practice:  'border-amber-400 bg-amber-50',
  challenge: 'border-blue-400 bg-blue-50',
}

export const TASK_TYPE_BADGE: Record<string, string> = {
  revision:  'bg-rose-100 text-rose-700',
  practice:  'bg-amber-100 text-amber-700',
  challenge: 'bg-blue-100 text-blue-700',
}
