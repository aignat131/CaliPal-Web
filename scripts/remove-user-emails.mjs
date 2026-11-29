/**
 * One-time cleanup: delete the `email` field from every users/{uid} doc.
 * User docs are readable by every signed-in user, so they must not hold
 * addresses. The app now reads emails from Firebase Auth (lib/server/emails.ts).
 *
 * Usage (reads the Admin credentials from .env.local):
 *   node --env-file=.env.local scripts/remove-user-emails.mjs          # dry run: only counts
 *   node --env-file=.env.local scripts/remove-user-emails.mjs --apply  # deletes the field
 */
import { initializeApp, cert } from 'firebase-admin/app'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

const apply = process.argv.includes('--apply')
const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env
if (!FIREBASE_PROJECT_ID || !FIREBASE_CLIENT_EMAIL || !FIREBASE_PRIVATE_KEY) {
  console.error('Missing FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY')
  process.exit(1)
}
initializeApp({
  credential: cert({
    projectId: FIREBASE_PROJECT_ID,
    clientEmail: FIREBASE_CLIENT_EMAIL,
    privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
  }),
})
const db = getFirestore()

const snap = await db.collection('users').get()
const withEmail = snap.docs.filter(d => 'email' in d.data())
console.log(`users: ${snap.size}, with an email field: ${withEmail.length}`)

if (!apply) {
  console.log('Dry run. Re-run with --apply to delete the field.')
  process.exit(0)
}
for (let i = 0; i < withEmail.length; i += 400) {
  const batch = db.batch()
  withEmail.slice(i, i + 400).forEach(d => batch.update(d.ref, { email: FieldValue.delete() }))
  await batch.commit()
  console.log(`cleaned ${Math.min(i + 400, withEmail.length)}/${withEmail.length}`)
}
console.log('Done.')
