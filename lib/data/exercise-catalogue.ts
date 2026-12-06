// Shared exercise catalogue used by both workout page and admin hub

export interface CatalogueEntry {
  name: string
  category: string
  metric: 'reps' | 'seconds'
}

/** Default catalogue (used as fallback when Firestore collection is empty) */
export const DEFAULT_EXERCISE_CATALOGUE: CatalogueEntry[] = [
  // ── Trageri ──────────────────────────────────────────────────────────────────
  { name: 'Tracțiuni',          category: 'Trageri',   metric: 'reps'    },
  { name: 'Chin-up',            category: 'Trageri',   metric: 'reps'    },
  { name: 'Australian Pull-up', category: 'Trageri',   metric: 'reps'    },
  { name: 'Chest-to-Bar',       category: 'Trageri',   metric: 'reps'    },
  { name: 'Muscle-Up',          category: 'Trageri',   metric: 'reps'    },
  { name: 'One-Arm Pull-up',    category: 'Trageri',   metric: 'reps'    },
  { name: 'Tracțiuni negative', category: 'Trageri',   metric: 'reps'    },
  { name: 'Tracțiuni pronat',   category: 'Trageri',   metric: 'reps'    },
  { name: 'Tracțiuni supinat',  category: 'Trageri',   metric: 'reps'    },
  { name: 'Tracțiuni neutru',   category: 'Trageri',   metric: 'reps'    },
  { name: 'Tracțiuni înalte',   category: 'Trageri',   metric: 'reps'    },
  // ── Împingeri ────────────────────────────────────────────────────────────────
  { name: 'Flotări',            category: 'Împingeri', metric: 'reps'    },
  { name: 'Flotări pe genunchi', category: 'Împingeri', metric: 'reps'    },
  { name: 'Flotări înclinate',  category: 'Împingeri', metric: 'reps'    },
  { name: 'Diamond Push-up',    category: 'Împingeri', metric: 'reps'    },
  { name: 'Pike Push-up',       category: 'Împingeri', metric: 'reps'    },
  { name: 'Handstand Push-up',  category: 'Împingeri', metric: 'reps'    },
  { name: 'One-Arm Push-up',    category: 'Împingeri', metric: 'reps'    },
  { name: 'Dips',               category: 'Împingeri', metric: 'reps'    },
  { name: 'Ring Dip',           category: 'Împingeri', metric: 'reps'    },
  // ── Core ─────────────────────────────────────────────────────────────────────
  { name: 'L-Sit',              category: 'Core',      metric: 'seconds' },
  { name: 'Dragon Flag',        category: 'Core',      metric: 'seconds' },
  { name: 'Hollow Body Hold',   category: 'Core',      metric: 'seconds' },
  { name: 'Arch Body Hold',     category: 'Core',      metric: 'seconds' },
  { name: 'Leg Raises',         category: 'Core',      metric: 'reps'    },
  { name: 'Plank',              category: 'Core',      metric: 'seconds' },
  // ── Picioare ─────────────────────────────────────────────────────────────────
  { name: 'Squaturi',           category: 'Picioare',  metric: 'reps'    },
  { name: 'Lunges',             category: 'Picioare',  metric: 'reps'    },
  { name: 'Pistol Squat',       category: 'Picioare',  metric: 'reps'    },
  { name: 'Box Jump',           category: 'Picioare',  metric: 'reps'    },
  { name: 'Calf Raise',         category: 'Picioare',  metric: 'reps'    },
  // ── Statice ──────────────────────────────────────────────────────────────────
  { name: 'Front Lever',        category: 'Statice',   metric: 'seconds' },
  { name: 'Back Lever',         category: 'Statice',   metric: 'seconds' },
  { name: 'Planche',            category: 'Statice',   metric: 'seconds' },
  { name: 'Tuck Planche',       category: 'Statice',   metric: 'seconds' },
  { name: 'Handstand Hold',     category: 'Statice',   metric: 'seconds' },
  { name: 'Dead Hang',          category: 'Statice',   metric: 'seconds' },
  // ── Izometrice ───────────────────────────────────────────────────────────────
  { name: 'Tracțiuni izometrice',       category: 'Izometrice', metric: 'seconds' },
  { name: 'Flotare izometrică',         category: 'Izometrice', metric: 'seconds' },
  { name: 'Dip izometric',              category: 'Izometrice', metric: 'seconds' },
  { name: 'Squat izometric',            category: 'Izometrice', metric: 'seconds' },
  { name: 'Atârnat cu brațele flexate', category: 'Izometrice', metric: 'seconds' },
  { name: 'Împingere la perete',        category: 'Izometrice', metric: 'seconds' },
  { name: 'Lunge izometric',            category: 'Izometrice', metric: 'seconds' },
  { name: 'Ridicare gambă izometrică',  category: 'Izometrice', metric: 'seconds' },
  // ── Cardio ───────────────────────────────────────────────────────────────────
  { name: 'Burpees',                     category: 'Cardio',      metric: 'reps'    },
  { name: 'Mountain Climbers',           category: 'Cardio',      metric: 'reps'    },
  { name: 'Jumping Jacks',              category: 'Cardio',      metric: 'reps'    },
  { name: 'Sprint 100m',                category: 'Cardio',      metric: 'seconds' },
  // ── Cu Greutate ───────────────────────────────────────────────────────────────
  { name: 'Tracțiuni cu greutate',    category: 'Cu Greutate', metric: 'reps' },
  { name: 'Chin-up cu greutate',      category: 'Cu Greutate', metric: 'reps' },
  { name: 'Flotări cu greutate',      category: 'Cu Greutate', metric: 'reps' },
  { name: 'Dips cu greutate',         category: 'Cu Greutate', metric: 'reps' },
  { name: 'Ring Dip cu greutate',     category: 'Cu Greutate', metric: 'reps' },
  { name: 'Squaturi cu greutate',     category: 'Cu Greutate', metric: 'reps' },
  { name: 'Lunges cu greutate',       category: 'Cu Greutate', metric: 'reps' },
  { name: 'Pistol Squat cu greutate', category: 'Cu Greutate', metric: 'reps' },
  { name: 'Calf Raise cu greutate',   category: 'Cu Greutate', metric: 'reps' },
  { name: 'Muscle-Up cu greutate',    category: 'Cu Greutate', metric: 'reps' },
  // ── Cu Bandă ──────────────────────────────────────────────────────────────────
  { name: 'Tracțiuni cu bandă',       category: 'Cu Bandă',    metric: 'reps' },
  { name: 'Chin-up cu bandă',         category: 'Cu Bandă',    metric: 'reps' },
  { name: 'Australian Pull-up bandă', category: 'Cu Bandă',    metric: 'reps' },
  { name: 'Flotări cu bandă',         category: 'Cu Bandă',    metric: 'reps' },
  { name: 'Dips cu bandă',            category: 'Cu Bandă',    metric: 'reps' },
  { name: 'Squaturi cu bandă',        category: 'Cu Bandă',    metric: 'reps' },
  { name: 'Lunges cu bandă',          category: 'Cu Bandă',    metric: 'reps' },
  { name: 'Glute Bridge cu bandă',    category: 'Cu Bandă',    metric: 'reps' },
  { name: 'Face Pull cu bandă',       category: 'Cu Bandă',    metric: 'reps' },
  { name: 'Bicep Curl cu bandă',      category: 'Cu Bandă',    metric: 'reps' },
  { name: 'Tricep Ext. cu bandă',     category: 'Cu Bandă',    metric: 'reps' },
  { name: 'Band Pull-Apart',          category: 'Cu Bandă',    metric: 'reps' },
  // ── Flexibilitate ─────────────────────────────────────────────────────────
  { name: 'Front Split',              category: 'Flexibilitate', metric: 'seconds' },
  { name: 'Side Split',               category: 'Flexibilitate', metric: 'seconds' },
  { name: 'Forward Fold',             category: 'Flexibilitate', metric: 'seconds' },
  { name: 'Pike Stretch',             category: 'Flexibilitate', metric: 'seconds' },
  { name: 'Bridge',                   category: 'Flexibilitate', metric: 'seconds' },
  { name: 'Pancake',                  category: 'Flexibilitate', metric: 'seconds' },
  { name: 'Pigeon Pose',              category: 'Flexibilitate', metric: 'seconds' },
]

/** Group entries by category for display */
export function groupByCategoryByCatalogue(entries: CatalogueEntry[]): { category: string; exercises: CatalogueEntry[] }[] {
  const map = new Map<string, CatalogueEntry[]>()
  for (const e of entries) {
    const arr = map.get(e.category) ?? []
    arr.push(e)
    map.set(e.category, arr)
  }
  return Array.from(map.entries()).map(([category, exercises]) => ({ category, exercises }))
}

/** Look up the metric for an exercise name from a catalogue (falls back to 'reps') */
export function getMetric(name: string, catalogue: CatalogueEntry[]): 'reps' | 'seconds' {
  return catalogue.find(e => e.name === name)?.metric ?? 'reps'
}

/** Look up the category for an exercise name from a catalogue (falls back to 'Altele') */
export function getCategory(name: string, catalogue: CatalogueEntry[]): string {
  return catalogue.find(e => e.name === name)?.category ?? 'Altele'
}
