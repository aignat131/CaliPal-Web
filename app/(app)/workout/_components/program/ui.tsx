'use client'

import type { ReactNode } from 'react'
import { Check, Minus, Plus } from 'lucide-react'

export function Card({ children, className = '', accent = false }: { children: ReactNode; className?: string; accent?: boolean }) {
  return (
    <div
      className={`rounded-2xl p-4 ${className}`}
      style={{
        backgroundColor: 'var(--app-surface)',
        ...(accent && { border: '1px solid rgba(var(--accent-rgb), 0.3)', background: 'linear-gradient(135deg, rgba(var(--accent-rgb), 0.10), var(--app-surface) 60%)' }),
      }}
    >
      {children}
    </div>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="text-[11px] font-bold text-white/40 tracking-widest uppercase mb-2 mt-2">{children}</p>
}

export function PrimaryButton({ children, onClick, disabled, className = '' }: { children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full h-13 rounded-2xl font-black text-sm text-black flex items-center justify-center gap-2 active:scale-[0.97] transition-transform disabled:opacity-40 disabled:active:scale-100 ${className}`}
      style={{ backgroundColor: 'var(--accent)' }}
    >
      {children}
    </button>
  )
}

export function SecondaryButton({ children, onClick, className = '' }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button
      onClick={onClick}
      className={`w-full h-12 rounded-2xl font-bold text-sm text-white flex items-center justify-center gap-2 active:scale-[0.97] transition-transform ${className}`}
      style={{ backgroundColor: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)' }}
    >
      {children}
    </button>
  )
}

/** Big tappable option card (single choice) */
export function ChoiceCard({ selected, onClick, title, sub, icon }: { selected: boolean; onClick: () => void; title: string; sub?: string; icon?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className="w-full rounded-2xl p-4 flex items-center gap-3 text-left active:scale-[0.98] transition-all"
      style={{
        backgroundColor: selected ? 'rgba(var(--accent-rgb), 0.10)' : 'var(--app-surface)',
        border: `1.5px solid ${selected ? 'var(--accent)' : 'rgba(255,255,255,0.06)'}`,
      }}
    >
      {icon && <span className="text-2xl flex-shrink-0">{icon}</span>}
      <div className="flex-1 min-w-0">
        <p className="font-black text-white text-sm">{title}</p>
        {sub && <p className="text-[11px] text-white/45 mt-0.5 leading-snug">{sub}</p>}
      </div>
      <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${selected ? 'bg-brand-green' : 'border border-white/20'}`}>
        {selected && <Check size={12} strokeWidth={3} className="text-black" />}
      </div>
    </button>
  )
}

export function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`px-4 h-10 rounded-full text-sm font-bold transition-colors active:scale-95 ${selected ? 'text-black' : 'text-white/70'}`}
      style={{ backgroundColor: selected ? 'var(--accent)' : 'rgba(255,255,255,0.06)' }}
    >
      {children}
    </button>
  )
}

/** Number box with − / + buttons; '' means "not answered" */
export function NumField({
  label, value, onChange, unit, tag, step = 1, max = 999, autoFocus,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  unit: string
  tag?: string
  step?: number
  max?: number
  autoFocus?: boolean
}) {
  const n = value === '' ? null : Number(value)
  const set = (v: number) => onChange(String(Math.min(max, Math.max(0, v))))
  return (
    <div className="rounded-2xl p-4 animate-fade-in-up" style={{ backgroundColor: 'var(--app-surface)' }}>
      <div className="flex items-start justify-between gap-2 mb-3">
        <p className="font-bold text-white text-sm leading-snug">{label}</p>
        {tag && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 text-brand-green" style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.12)' }}>
            {tag}
          </span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="−"
          onClick={() => set((n ?? 0) - step)}
          className="w-12 h-12 rounded-xl bg-white/6 flex items-center justify-center active:scale-90 transition-transform"
        >
          <Minus size={18} className="text-white/70" />
        </button>
        <div className="flex-1 flex items-baseline justify-center gap-1.5">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={max}
            value={value}
            autoFocus={autoFocus}
            placeholder="–"
            aria-label={label}
            onChange={e => onChange(e.target.value === '' ? '' : String(Math.min(max, Math.max(0, Math.floor(Number(e.target.value)) || 0))))}
            className="w-20 bg-transparent text-center text-3xl font-black text-white outline-none placeholder:text-white/20 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <span className="text-sm font-bold text-white/40">{unit}</span>
        </div>
        <button
          type="button"
          aria-label="+"
          onClick={() => set((n ?? 0) + step)}
          className="w-12 h-12 rounded-xl bg-white/6 flex items-center justify-center active:scale-90 transition-transform"
        >
          <Plus size={18} className="text-white/70" />
        </button>
      </div>
    </div>
  )
}

export function Toggle({ checked, onChange, title, sub }: { checked: boolean; onChange: (v: boolean) => void; title: string; sub?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full rounded-2xl p-4 flex items-center gap-3 text-left"
      style={{ backgroundColor: 'var(--app-surface)' }}
    >
      <div className="flex-1 min-w-0">
        <p className="font-bold text-white text-sm">{title}</p>
        {sub && <p className="text-[11px] text-white/40 mt-0.5">{sub}</p>}
      </div>
      <div className={`w-11 h-6 rounded-full p-0.5 transition-colors flex-shrink-0 ${checked ? 'bg-brand-green' : 'bg-white/15'}`}>
        <div className={`w-5 h-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </div>
    </button>
  )
}
