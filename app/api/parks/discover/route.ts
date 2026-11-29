import { NextRequest, NextResponse } from 'next/server'
import { adminAuth, adminDb } from '@/lib/firebase/admin'

// Each call runs 9 paid Google Places searches, so it is rate limited per user
const DISCOVER_LIMIT = 10 // per hour

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  // ── Auth — any signed-in user ─────────────────────────────────────────────
  const authHeader = req.headers.get('authorization') ?? ''
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
  if (!idToken) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let uid: string
  try {
    uid = (await adminAuth().verifyIdToken(idToken)).uid
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = req.nextUrl
  const latNum = Number(searchParams.get('lat'))
  const lonNum = Number(searchParams.get('lon'))
  if (!searchParams.get('lat') || !searchParams.get('lon') || !Number.isFinite(latNum) || !Number.isFinite(lonNum)
    || Math.abs(latNum) > 90 || Math.abs(lonNum) > 180) {
    return NextResponse.json({ error: 'lat and lon required' }, { status: 400 })
  }
  const lat = latNum.toFixed(5)
  const lon = lonNum.toFixed(5)

  const now = Date.now()
  const rateRef = adminDb().collection('discover_rate').doc(uid)
  const rate = (await rateRef.get()).data() ?? {}
  const inWindow = (rate.windowStart ?? 0) > now - 60 * 60 * 1000
  const count: number = inWindow ? (rate.count ?? 0) : 0
  if (count >= DISCOVER_LIMIT) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }
  await rateRef.set(inWindow ? { count: count + 1 } : { windowStart: now, count: 1 }, { merge: true })

  const key = process.env.GOOGLE_PLACES_API_KEY
  if (!key) {
    return NextResponse.json({ error: 'Google Places API key not configured' }, { status: 500 })
  }

  try {
    const queries = [
      'calisthenics park',
      'street workout park',
      'outdoor fitness park',
      'parc calisthenics',
      'street workout',
      'outdoor gym',
      'workout park',
      'fitness park',
      'parc fitness',
    ]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const allResults: any[] = []
    const seenIds = new Set<string>()

    // Words that indicate an indoor gym (not an outdoor park)
    const gymKeywords = [
      'gym', 'fitness', 'sala', 'crossfit', 'bodybuilding',
      'world class', 'smartfit', 'igym',
      'body time', 'fit gym', 'sport club', 'flex gym', 'go gym',
      'be fit', 'stay fit', 'nextfit', 'vitalfit', 'megagym', '18 gym',
    ]

    for (const q of queries) {
      const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(q)}&location=${lat},${lon}&radius=30000&key=${key}`
      const res = await fetch(url)
      const data = await res.json()

      if (data.results) {
        for (const place of data.results) {
          if (seenIds.has(place.place_id)) continue
          seenIds.add(place.place_id)

          const nameLower = (place.name || '').toLowerCase()

          // Skip places that are clearly indoor gyms by name
          const hasGymName = gymKeywords.some(kw => nameLower.includes(kw))
          // Keep if name mentions calisthenics/street workout/outdoor/parc
          const isOutdoor = nameLower.includes('calisthenics') || nameLower.includes('calistenice') || nameLower.includes('street workout') || nameLower.includes('outdoor') || nameLower.includes('parc') || nameLower.includes('workout')

          if (hasGymName && !isOutdoor) continue

          // Additional type-based filtering: skip unmistakably indoor types
          const types: string[] = place.types || []
          const indoorTypes = ['spa', 'physiotherapist', 'beauty_salon', 'hair_care', 'shopping_mall']
          if (indoorTypes.some((t: string) => types.includes(t)) && !isOutdoor) continue

          allResults.push({
            id: place.place_id,
            name: place.name,
            address: place.formatted_address || '',
            lat: place.geometry.location.lat,
            lon: place.geometry.location.lng,
            rating: place.rating || null,
            totalRatings: place.user_ratings_total || 0,
          })
        }
      }
    }

    return NextResponse.json({ parks: allResults })
  } catch {
    return NextResponse.json({ error: 'Failed to fetch parks' }, { status: 500 })
  }
}
