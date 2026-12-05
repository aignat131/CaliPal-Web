/**
 * Firestore rules tests for the PRs tab (records/{uid}_{exerciseId}).
 * Run with:  npm run test:rules
 */
import { readFileSync } from 'node:fs'
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest'
import {
  initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { arrayRemove, arrayUnion, deleteDoc, doc, getDoc, setDoc, updateDoc, serverTimestamp, Timestamp } from 'firebase/firestore'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-calipal-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})
afterAll(async () => { await env?.cleanup() })

const as = (uid: string) => env.authenticatedContext(uid).firestore()
const created = Timestamp.fromMillis(1_700_000_000_000)

const fresh = (uid: string, over: Record<string, unknown> = {}) => ({
  userId: uid, displayName: 'Ana', photoUrl: null, gender: 'F',
  exerciseId: 'pull-ups', category: 'reps', score: 12, videoUrl: null,
  reactedBy: [], history: [],
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  ...over,
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), 'records', 'ana_dips'), {
      userId: 'ana', displayName: 'Ana', photoUrl: null, gender: 'F',
      exerciseId: 'dips', category: 'reps', score: 20, videoUrl: null,
      reactedBy: ['bob'], history: [], createdAt: created, updatedAt: created,
    })
  })
})

describe('create', () => {
  it('owner creates their own PR with the deterministic id', async () => {
    await assertSucceeds(setDoc(doc(as('ana'), 'records', 'ana_pull-ups'), fresh('ana')))
  })
  it('cannot create under another id or for someone else', async () => {
    await assertFails(setDoc(doc(as('ana'), 'records', 'random'), fresh('ana')))
    await assertFails(setDoc(doc(as('ana'), 'records', 'bob_pull-ups'), fresh('bob')))
  })
  it('rejects bad values and non-https links', async () => {
    await assertFails(setDoc(doc(as('ana'), 'records', 'ana_pull-ups'), fresh('ana', { score: 0 })))
    await assertFails(setDoc(doc(as('ana'), 'records', 'ana_pull-ups'), fresh('ana', { score: 99999 })))
    await assertFails(setDoc(doc(as('ana'), 'records', 'ana_pull-ups'), fresh('ana', { videoUrl: 'javascript:alert(1)' })))
    await assertFails(setDoc(doc(as('ana'), 'records', 'ana_pull-ups'), fresh('ana', { category: 'cheat' })))
    await assertFails(setDoc(doc(as('ana'), 'records', 'ana_pull-ups'), fresh('ana', { reactedBy: ['ana'] })))
    await assertSucceeds(setDoc(doc(as('ana'), 'records', 'ana_pull-ups'), fresh('ana', { videoUrl: 'https://youtu.be/x' })))
  })
  it('guests can read (public rankings)', async () => {
    await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'records', 'ana_dips')))
    await assertSucceeds(getDoc(doc(as('bob'), 'records', 'ana_dips')))
  })
})

describe('update', () => {
  it('owner improves the score (and may reset reactions)', async () => {
    await assertSucceeds(updateDoc(doc(as('ana'), 'records', 'ana_dips'), {
      score: 25, reactedBy: [], history: [{ score: 20, at: 1 }], updatedAt: serverTimestamp(),
    }))
  })
  it('owner cannot change user/exercise or hand themselves reactions', async () => {
    await assertFails(updateDoc(doc(as('ana'), 'records', 'ana_dips'), { exerciseId: 'muscle-ups' }))
    await assertFails(updateDoc(doc(as('ana'), 'records', 'ana_dips'), { userId: 'bob' }))
    await assertFails(updateDoc(doc(as('ana'), 'records', 'ana_dips'), { reactedBy: ['bob', 'x', 'y'] }))
    await assertFails(updateDoc(doc(as('ana'), 'records', 'ana_dips'), { updatedAt: Timestamp.fromMillis(1) }))
  })
  it('others can only toggle their own 🔥', async () => {
    await assertSucceeds(updateDoc(doc(as('cat'), 'records', 'ana_dips'), { reactedBy: arrayUnion('cat') }))
    await assertSucceeds(updateDoc(doc(as('bob'), 'records', 'ana_dips'), { reactedBy: arrayRemove('bob') }))
    await assertFails(updateDoc(doc(as('cat'), 'records', 'ana_dips'), { reactedBy: arrayUnion('dan') }))
    await assertFails(updateDoc(doc(as('cat'), 'records', 'ana_dips'), { reactedBy: arrayRemove('bob') }))
    await assertFails(updateDoc(doc(as('cat'), 'records', 'ana_dips'), { score: 1 }))
  })
  it('owner cannot fire their own PR through the reaction path', async () => {
    await assertFails(updateDoc(doc(as('ana'), 'records', 'ana_dips'), { reactedBy: arrayUnion('ana') }))
  })
})

describe('delete', () => {
  it('only the owner deletes', async () => {
    await assertFails(deleteDoc(doc(as('bob'), 'records', 'ana_dips')))
    await assertSucceeds(deleteDoc(doc(as('ana'), 'records', 'ana_dips')))
  })
})
