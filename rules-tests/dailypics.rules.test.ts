/**
 * Firestore rules for the community "Poza zilei" (daily pic) strip.
 * Run with:  npm run test:rules
 */
import { readFileSync } from 'node:fs'
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest'
import {
  initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc, serverTimestamp, updateDoc } from 'firebase/firestore'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-calipal-dailypics',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})
afterAll(async () => { await env?.cleanup() })

const as = (uid: string) => env.authenticatedContext(uid).firestore()
const DAY = '2026-12-07'
const pic = (uid: string, extra: Record<string, unknown> = {}) => ({
  authorId: uid, authorName: uid, authorPhotoUrl: null, day: DAY,
  mediaUrl: 'https://example.com/x', mediaType: 'image', createdAt: serverTimestamp(), ...extra,
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'communities', 'c1'), { name: 'C1', creatorId: 'ana', memberCount: 3, dailyPicEnabled: true })
    await setDoc(doc(db, 'communities', 'c2'), { name: 'C2', creatorId: 'ana', memberCount: 1 })
    await setDoc(doc(db, 'communities', 'c1', 'members', 'ana'), { role: 'ADMIN' })
    await setDoc(doc(db, 'communities', 'c1', 'members', 'bob'), { role: 'MEMBER' })
    await setDoc(doc(db, 'communities', 'c1', 'members', 'cat'), { role: 'MEMBER' })
    await setDoc(doc(db, 'communities', 'c2', 'members', 'bob'), { role: 'MEMBER' })
  })
})

describe('daily pics', () => {
  it('a member posts and replaces their own pic of the day', async () => {
    const ref = doc(as('bob'), 'communities', 'c1', 'dailyPics', `${DAY}_bob`)
    await assertSucceeds(setDoc(ref, pic('bob', { caption: 'leg day' })))
    await assertSucceeds(setDoc(ref, pic('bob', { mediaType: 'video' })))
    await assertSucceeds(getDoc(doc(as('cat'), 'communities', 'c1', 'dailyPics', `${DAY}_bob`)))
  })

  it('needs the community toggle on', async () => {
    await assertFails(setDoc(doc(as('bob'), 'communities', 'c2', 'dailyPics', `${DAY}_bob`), pic('bob')))
  })

  it('only the Fondator turns it on', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'communities', 'c1'), { dailyPicEnabled: false }))
    await assertSucceeds(updateDoc(doc(as('ana'), 'communities', 'c1'), { dailyPicEnabled: false }))
  })

  it('no posting for someone else, under a wrong id, or by non-members', async () => {
    await assertFails(setDoc(doc(as('bob'), 'communities', 'c1', 'dailyPics', `${DAY}_cat`), pic('cat')))
    await assertFails(setDoc(doc(as('bob'), 'communities', 'c1', 'dailyPics', `2026-12-08_bob`), pic('bob')))
    await assertFails(setDoc(doc(as('zed'), 'communities', 'c1', 'dailyPics', `${DAY}_zed`), pic('zed')))
    await assertFails(getDoc(doc(as('zed'), 'communities', 'c1', 'dailyPics', `${DAY}_bob`)))
  })

  it('rejects bad fields', async () => {
    const ref = doc(as('bob'), 'communities', 'c1', 'dailyPics', `${DAY}_bob`)
    await assertFails(setDoc(ref, pic('bob', { mediaType: 'audio' })))
    await assertFails(setDoc(ref, pic('bob', { caption: 'x'.repeat(151) })))
    await assertFails(setDoc(ref, pic('bob', { likes: 99 })))
  })

  it('author or staff deletes; other members do not', async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'communities', 'c1', 'dailyPics', `${DAY}_bob`), pic('bob'))
      await setDoc(doc(ctx.firestore(), 'communities', 'c1', 'dailyPics', `${DAY}_cat`), pic('cat'))
    })
    await assertFails(deleteDoc(doc(as('cat'), 'communities', 'c1', 'dailyPics', `${DAY}_bob`)))
    await assertSucceeds(deleteDoc(doc(as('bob'), 'communities', 'c1', 'dailyPics', `${DAY}_bob`)))
    await assertSucceeds(deleteDoc(doc(as('ana'), 'communities', 'c1', 'dailyPics', `${DAY}_cat`)))
  })
})
