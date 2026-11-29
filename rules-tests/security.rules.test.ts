/**
 * Firestore rules tests for the security audit fixes (Nov 2026).
 * Run with:  npm run test:rules
 */
import { readFileSync } from 'node:fs'
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest'
import {
  initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { deleteField, doc, getDoc, setDoc, updateDoc, serverTimestamp, Timestamp } from 'firebase/firestore'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-calipal-security',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})
afterAll(async () => { await env?.cleanup() })

const as = (uid: string) => env.authenticatedContext(uid).firestore()
const guest = () => env.unauthenticatedContext().firestore()
const t0 = Timestamp.fromMillis(1_700_000_000_000)

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'users', 'ana'), { uid: 'ana', displayName: 'Ana', isCoach: false, createdAt: t0 })
    await setDoc(doc(db, 'live_locations', 'ana'), { uid: 'ana', latitude: 44.4, longitude: 26.1 })
    await setDoc(doc(db, 'communities', 'c1'), { name: 'C1', creatorId: 'ana', memberCount: 2 })
    await setDoc(doc(db, 'communities', 'c1', 'members', 'ana'), { role: 'ADMIN' })
    await setDoc(doc(db, 'communities', 'c1', 'members', 'bob'), { role: 'MEMBER' })
    await setDoc(doc(db, 'communities', 'c1', 'trainings', 't1'), {
      name: 'T', description: '', authorId: 'ana', guestRsvps: { g1: { name: 'G1' }, g2: { name: 'G2' } }, createdAt: t0,
    })
    await setDoc(doc(db, 'conversations', 'k1'), { participantIds: ['ana', 'bob'] })
    await setDoc(doc(db, 'conversations', 'k1', 'messages', 'm1'), { senderId: 'ana', text: 'hi', isRead: false, timestamp: t0 })
    await setDoc(doc(db, 'parks', 'p1'), { name: 'P', communityId: null })
  })
})

describe('profiles', () => {
  it('nobody makes themselves a coach', async () => {
    await assertFails(updateDoc(doc(as('ana'), 'users', 'ana'), { isCoach: true }))
    await assertSucceeds(updateDoc(doc(as('ana'), 'users', 'ana'), { bio: 'hey' }))
    await assertFails(setDoc(doc(as('cat'), 'users', 'cat'), { uid: 'cat', isCoach: true, createdAt: serverTimestamp() }))
    await assertSucceeds(setDoc(doc(as('cat'), 'users', 'cat'), { uid: 'cat', isCoach: false, createdAt: serverTimestamp() }))
  })
})

describe('live locations', () => {
  it('nobody else can read your position, and it is no longer written', async () => {
    await assertFails(getDoc(doc(as('bob'), 'live_locations', 'ana')))
    await assertSucceeds(getDoc(doc(as('ana'), 'live_locations', 'ana')))
    await assertFails(setDoc(doc(as('ana'), 'live_locations', 'ana'), { latitude: 1, longitude: 2 }))
  })
})

describe('impersonation', () => {
  it('posts, comments and trainings are created as yourself only', async () => {
    const post = (authorId: string) => ({ authorId, content: 'x', createdAt: serverTimestamp() })
    await assertFails(setDoc(doc(as('bob'), 'communities', 'c1', 'posts', 'x1'), post('ana')))
    await assertSucceeds(setDoc(doc(as('bob'), 'communities', 'c1', 'posts', 'x2'), post('bob')))
    const tr = (authorId: string) => ({ authorId, name: 'T', description: '', createdAt: serverTimestamp() })
    await assertFails(setDoc(doc(as('bob'), 'communities', 'c1', 'trainings', 'x3'), tr('ana')))
    await assertSucceeds(setDoc(doc(as('bob'), 'communities', 'c1', 'trainings', 'x4'), tr('bob')))
    await assertFails(setDoc(doc(as('bob'), 'parks', 'p1', 'trainings', 'x5'), tr('ana')))
    await assertSucceeds(setDoc(doc(as('bob'), 'parks', 'p1', 'trainings', 'x6'), tr('bob')))
  })
})

describe('guest RSVPs', () => {
  it('a guest changes one entry at a time and cannot wipe the list', async () => {
    const ref = doc(guest(), 'communities', 'c1', 'trainings', 't1')
    await assertSucceeds(updateDoc(ref, { 'guestRsvps.g3': { name: 'G3' } }))
    await assertSucceeds(updateDoc(ref, { 'guestRsvps.g3': deleteField() }))
    await assertFails(updateDoc(ref, { guestRsvps: {} }))
  })
})

describe('chat', () => {
  it('the other person can mark read but not rewrite your message', async () => {
    const ref = (uid: string) => doc(as(uid), 'conversations', 'k1', 'messages', 'm1')
    await assertSucceeds(updateDoc(ref('bob'), { isRead: true }))
    await assertSucceeds(updateDoc(ref('bob'), { 'reactions.👍': ['bob'] }))
    await assertFails(updateDoc(ref('bob'), { text: 'I owe you 500 lei' }))
    await assertFails(updateDoc(ref('bob'), { senderId: 'bob' }))
    await assertSucceeds(updateDoc(ref('ana'), { text: 'hello' }))
  })
})

describe('parks', () => {
  it('only the superadmin links a park to a community', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'parks', 'p1'), { communityId: 'c1' }))
  })
})
