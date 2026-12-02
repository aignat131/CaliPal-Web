import type { CSSProperties } from 'react'
import { Dumbbell, Repeat, Timer } from 'lucide-react'
import { EXERCISE_ICON_SVG, type ExerciseIconName } from '@/lib/records/exerciseIconPaths'
import type { PRCategory } from '@/lib/records/exercises'

/**
 * PR exercise id → icon. Variations reuse the base movement's icon.
 * Exercises missing here (and ones an admin adds) get their category's icon.
 */
const ICON_FOR: Record<string, ExerciseIconName> = {
  'pull-ups': 'pull-up',
  'chin-ups': 'pull-up',
  'archer-pull-ups': 'pull-up',
  'weighted-pull-ups': 'pull-up',
  'weighted-chin-ups': 'pull-up',
  'push-ups': 'push-up',
  'diamond-push-ups': 'push-up',
  'weighted-push-ups': 'push-up',
  'dips': 'dip',
  'ring-dips': 'dip',
  'weighted-dips': 'dip',
  'muscle-ups': 'muscle-up',
  'weighted-muscle-ups': 'muscle-up',
  'hspu': 'handstand',
  'handstand': 'handstand',
  'squats': 'squat',
  'pistol-squats': 'pistol-squat',
  'toes-to-bar': 'hanging-leg-raise',
  'front-lever': 'front-lever',
  'planche': 'planche',
  'l-sit': 'l-sit',
  'plank': 'plank',
}

const FALLBACK = { reps: Repeat, static: Timer, weighted: Dumbbell } satisfies Record<PRCategory, unknown>

export function hasExerciseIcon(exerciseId: string): boolean {
  return exerciseId in ICON_FOR
}

/** Exercise silhouette in the current text colour (set `color` / a text-* class). */
export function ExerciseIcon({
  exerciseId, category = 'reps', size = 32, className, style,
}: {
  exerciseId: string
  category?: PRCategory
  size?: number
  className?: string
  style?: CSSProperties
}) {
  const name = ICON_FOR[exerciseId]
  if (!name) {
    const Icon = FALLBACK[category] ?? Repeat
    return (
      <span aria-hidden className={`inline-flex items-center justify-center flex-shrink-0 ${className ?? ''}`} style={{ width: size, height: size, ...style }}>
        <Icon size={Math.round(size * 0.55)} />
      </span>
    )
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 128 128"
      width={size}
      height={size}
      className={`flex-shrink-0 ${className ?? ''}`}
      style={style}
      // Static markup generated from our own icon set (no user input)
      dangerouslySetInnerHTML={{ __html: EXERCISE_ICON_SVG[name] }}
    />
  )
}
