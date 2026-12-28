import { expect, it } from 'vitest'
import { removeExerciseFrom } from '../removeExercise'

it('keeps ticks, circuits and the timed set on the right exercises', () => {
  const next = removeExerciseFrom({
    exercises: ['a', 'b', 'c', 'd'],
    doneKeys: new Set(['0-0', '1-0', '2-1']),
    circuits: [{ exerciseIndices: [1, 2] }, { exerciseIndices: [0, 2, 3] }],
    activeTimedSet: { exerciseIndex: 3 },
  }, 1)
  expect(next.exercises).toEqual(['a', 'c', 'd'])
  expect([...next.doneKeys]).toEqual(['0-0', '1-1'])
  expect(next.circuits).toEqual([{ exerciseIndices: [0, 1, 2] }])
  expect(next.activeTimedSet).toEqual({ exerciseIndex: 2 })
})
