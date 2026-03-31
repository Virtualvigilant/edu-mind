'use client'

import { clsx } from 'clsx'
import { MASTERY_COLORS, MASTERY_BAR_COLORS, MASTERY_LABELS } from '@/lib/bkt'
import type { MasteryLevel } from '@/lib/types'

// ── GlassCard ────────────────────────────────────────────────────────
interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode
  className?: string
  dark?: boolean
  ref?: React.Ref<HTMLDivElement>
}

export function GlassCard({ children, className, dark, onClick, ref, ...rest }: CardProps) {
  return (
    <div
      ref={ref}
      onClick={onClick}
      className={clsx(
        dark ? 'glass-dark' : 'glass',
        'rounded-3xl p-5',
        onClick && 'cursor-pointer hover:scale-[1.01] transition-transform duration-200',
        className
      )}
      {...rest}
    >
      {children}
    </div>
  )
}

// ── Spinner ──────────────────────────────────────────────────────────
export function Spinner({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const sizes = { sm: 'w-4 h-4', md: 'w-6 h-6', lg: 'w-10 h-10' }
  return (
    <div
      className={clsx(
        'rounded-full border-2 border-blue-100 border-t-blue-500 animate-spin',
        sizes[size],
        className
      )}
    />
  )
}

// ── PageLoader ───────────────────────────────────────────────────────
export function PageLoader() {
  return (
    <div className="min-h-screen bg-[#eaf0fb] flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-14 h-14 bg-blue-gradient rounded-2xl shadow-blue flex items-center justify-center">
          <span className="text-white font-display font-bold text-xl">E</span>
        </div>
        <Spinner size="md" />
      </div>
    </div>
  )
}

// ── MasteryBadge ─────────────────────────────────────────────────────
export function MasteryBadge({ level }: { level: MasteryLevel }) {
  return (
    <span className={clsx('mastery-pill border', MASTERY_COLORS[level])}>
      {MASTERY_LABELS[level]}
    </span>
  )
}

// ── MasteryBar ───────────────────────────────────────────────────────
interface MasteryBarProps {
  pMastery: number
  level: MasteryLevel
  showPercent?: boolean
  size?: 'sm' | 'md'
}

export function MasteryBar({ pMastery, level, showPercent = false, size = 'md' }: MasteryBarProps) {
  const pct = Math.round(pMastery * 100)
  const height = size === 'sm' ? 'h-1.5' : 'h-2'
  return (
    <div className="flex items-center gap-2 w-full">
      <div className={clsx('flex-1 bg-slate-200/60 rounded-full overflow-hidden', height)}>
        <div
          className={clsx('h-full rounded-full transition-all duration-700', MASTERY_BAR_COLORS[level])}
          style={{ width: `${pct}%` }}
        />
      </div>
      {showPercent && (
        <span className="text-xs font-semibold text-slate-500 w-8 text-right">{pct}%</span>
      )}
    </div>
  )
}

// ── StatCard ─────────────────────────────────────────────────────────
interface StatCardProps {
  label: string
  value: string | number
  icon: string
  accent?: boolean
  delay?: number
}

export function StatCard({ label, value, icon, accent, delay = 0 }: StatCardProps) {
  return (
    <GlassCard
      dark={accent}
      className={clsx('flex flex-col gap-3 animate-slide-up', accent && 'border-blue-500/20')}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className={clsx(
        'w-10 h-10 rounded-2xl flex items-center justify-center text-xl',
        accent ? 'bg-blue-500/20' : 'bg-blue-50'
      )}>
        {icon}
      </div>
      <div>
        <p className={clsx('text-2xl font-display font-bold', accent ? 'text-white' : 'text-navy')}>
          {value}
        </p>
        <p className={clsx('text-sm font-medium mt-0.5', accent ? 'text-blue-200' : 'text-slate-500')}>
          {label}
        </p>
      </div>
    </GlassCard>
  )
}

// ── SkeletonBlock ─────────────────────────────────────────────────────
export function SkeletonBlock({ className }: { className?: string }) {
  return <div className={clsx('skeleton', className)} />
}

// ── EmptyState ────────────────────────────────────────────────────────
interface EmptyStateProps {
  icon: string
  title: string
  description: string
}
export function EmptyState({ icon, title, description }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
      <span className="text-5xl">{icon}</span>
      <p className="font-display font-semibold text-navy text-lg">{title}</p>
      <p className="text-slate-500 text-sm max-w-xs">{description}</p>
    </div>
  )
}
