import { getMasteryLevel, MASTERY_BAR_COLORS, MASTERY_COLORS, MASTERY_LABELS } from '@/lib/bkt'
import type { MasteryLevel } from '@/lib/types'
import { cn } from '@/lib/utils'

interface MasteryBarProps {
  pMastery: number
  showLabel?: boolean
  showPercent?: boolean
  className?: string
}

export function MasteryBar({ pMastery, showLabel = true, showPercent = true, className }: MasteryBarProps) {
  const level = getMasteryLevel(pMastery)
  const pct = Math.round(pMastery * 100)

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {(showLabel || showPercent) && (
        <div className="flex items-center justify-between">
          {showLabel && <MasteryPill level={level} />}
          {showPercent && <span className="text-xs font-semibold text-slate-500">{pct}%</span>}
        </div>
      )}
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all duration-700 ease-out', MASTERY_BAR_COLORS[level])}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

interface MasteryPillProps {
  level: MasteryLevel
  className?: string
}

export function MasteryPill({ level, className }: MasteryPillProps) {
  return (
    <span className={cn('mastery-pill border', MASTERY_COLORS[level], className)}>
      {MASTERY_LABELS[level]}
    </span>
  )
}
