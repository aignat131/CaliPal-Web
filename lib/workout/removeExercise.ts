/**
 * Remove exercise `idx` from the running workout. Ticks ("exercise-set" keys),
 * circuits and the running timed set refer to exercises by position, so the
 * ones after it move up by one.
 */
export function removeExerciseFrom<
  E,
  C extends { exerciseIndices: number[] },
  T extends { exerciseIndex: number },
>(
  s: { exercises: E[]; doneKeys: Set<string>; circuits: C[]; activeTimedSet: T | null },
  idx: number,
): { exercises: E[]; doneKeys: Set<string>; circuits: C[]; activeTimedSet: T | null } {
  const move = (i: number) => (i > idx ? i - 1 : i)
  const timed = s.activeTimedSet
  return {
    exercises: s.exercises.filter((_, i) => i !== idx),
    doneKeys: new Set([...s.doneKeys].flatMap(key => {
      const [ei, si] = key.split('-').map(Number)
      return ei === idx ? [] : [`${move(ei)}-${si}`]
    })),
    circuits: s.circuits
      .map(c => ({ ...c, exerciseIndices: c.exerciseIndices.filter(i => i !== idx).map(move) }))
      .filter(c => c.exerciseIndices.length >= 2),
    activeTimedSet: !timed || timed.exerciseIndex === idx ? null : { ...timed, exerciseIndex: move(timed.exerciseIndex) },
  }
}
