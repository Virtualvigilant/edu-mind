import { cn } from '@/lib/utils'

interface GlassCardProps {
  children: React.ReactNode
  className?: string
  dark?: boolean
  onClick?: () => void
  hover?: boolean
}

export function GlassCard({ children, className, dark = false, onClick, hover = false }: GlassCardProps) {
  return (
    <div
      onClick={onClick}
      className={cn(
        dark ? 'glass-dark' : 'glass',
        'rounded-3xl p-5',
        hover && 'cursor-pointer transition-all duration-200 hover:scale-[1.01] hover:shadow-glass-lg',
        onClick && 'cursor-pointer',
        className
      )}
    >
      {children}
    </div>
  )
}

// ── Stat card ─────────────────────────────────────────────────────────

interface StatCardProps {
  label: string
  value: string | number
  icon: React.ReactNode
  color?: string
  bg?: string
  className?: string
}

export function StatCard({ label, value, icon, color = 'text-blue-600', bg = 'bg-blue-50', className }: StatCardProps) {
  return (
    <GlassCard className={cn('flex flex-col gap-3', className)}>
      <div className={cn('w-10 h-10 rounded-2xl flex items-center justify-center', bg)}>
        <span className={cn('w-5 h-5', color)}>{icon}</span>
      </div>
      <div>
        <p className="text-2xl font-display font-bold text-navy">{value}</p>
        <p className="text-sm text-slate-500 mt-0.5">{label}</p>
      </div>
    </GlassCard>
  )
}
