import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { app } from './config'
import { compressImage } from '@/lib/utils/imageUtils'

// app is null during SSR/build when env vars are absent — skip init, runtime always has them
export const storage = app ? getStorage(app) : null!

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime']
const MAX_IMAGE_BYTES = 8 * 1024 * 1024   // 8 MB
const MAX_VIDEO_BYTES = 100 * 1024 * 1024 // 100 MB

function validateImageType(file: File) {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type))
    throw new Error(`Tip fișier invalid. Acceptat: JPEG, PNG, WebP, GIF.`)
}

function validateImage(file: File) {
  validateImageType(file)
  if (file.size > MAX_IMAGE_BYTES)
    throw new Error(`Imaginea depășește limita de 8 MB.`)
}

function validateVideo(file: File) {
  if (!ALLOWED_VIDEO_TYPES.includes(file.type))
    throw new Error(`Tip fișier invalid. Acceptat: MP4, WebM, MOV.`)
  if (file.size > MAX_VIDEO_BYTES)
    throw new Error(`Videoclipul depășește limita de 100 MB.`)
}

// Profile photos arrive already cropped + compressed from the crop modal.
// We return a stable token-free URL (works because storage rules allow public read).
// This URL never changes when the file is overwritten, so all stored references stay valid.
export async function uploadProfilePhoto(uid: string, file: File): Promise<string> {
  validateImage(file)
  const storageRef = ref(storage, `profile_photos/${uid}/photo.jpg`)
  await uploadBytes(storageRef, file, { contentType: 'image/jpeg' })
  const stableUrl = `https://firebasestorage.googleapis.com/v0/b/${storageRef.bucket}/o/${encodeURIComponent(storageRef.fullPath)}?alt=media`
  return stableUrl
}

export async function uploadCommunityPhoto(communityId: string, file: File): Promise<string> {
  validateImageType(file)
  const compressed = await compressImage(file, { maxDimension: 1200, quality: 0.82 })
  validateImage(compressed)
  const storageRef = ref(storage, `community_photos/${communityId}/photo.jpg`)
  await uploadBytes(storageRef, compressed, { contentType: 'image/jpeg' })
  return getDownloadURL(storageRef)
}

export async function uploadWorkoutPhoto(userId: string, timestamp: number, file: File): Promise<string> {
  validateImageType(file)
  const compressed = await compressImage(file, { maxDimension: 1080, quality: 0.82 })
  validateImage(compressed)
  const storageRef = ref(storage, `workout_photos/${userId}/${timestamp}.jpg`)
  await uploadBytes(storageRef, compressed, { contentType: 'image/jpeg' })
  return getDownloadURL(storageRef)
}

export async function uploadPostPhoto(communityId: string, postId: string, file: File): Promise<string> {
  validateImageType(file)
  const compressed = await compressImage(file, { maxDimension: 1080, quality: 0.82 })
  validateImage(compressed)
  const storageRef = ref(storage, `community_posts/${communityId}/${postId}.jpg`)
  await uploadBytes(storageRef, compressed, { contentType: 'image/jpeg' })
  return getDownloadURL(storageRef)
}

export async function uploadChatImage(conversationId: string, uid: string, timestamp: number, file: File): Promise<string> {
  validateImageType(file)
  const compressed = await compressImage(file, { maxDimension: 1080, quality: 0.82 })
  validateImage(compressed)
  const storageRef = ref(storage, `chatImages/${conversationId}/${uid}_${timestamp}.jpg`)
  await uploadBytes(storageRef, compressed, { contentType: 'image/jpeg' })
  return getDownloadURL(storageRef)
}

export async function uploadTrainingPhoto(communityId: string, trainingId: string, uid: string, file: File): Promise<string> {
  validateImageType(file)
  const compressed = await compressImage(file, { maxDimension: 1080, quality: 0.82 })
  validateImage(compressed)
  const storageRef = ref(storage, `training_photos/${communityId}/${trainingId}/${uid}_${Date.now()}.jpg`)
  await uploadBytes(storageRef, compressed, { contentType: 'image/jpeg' })
  return getDownloadURL(storageRef)
}

export async function uploadFormCheckVideo(userId: string, timestamp: number, file: File): Promise<string> {
  validateVideo(file)
  const ext = file.name.split('.').pop() ?? 'mp4'
  const storageRef = ref(storage, `form_check_videos/${userId}/${timestamp}.${ext}`)
  await uploadBytes(storageRef, file)
  return getDownloadURL(storageRef)
}

// ── Daily pic (community feed) ───────────────────────────────────────────────
export const DAILY_VIDEO_MAX_SECONDS = 15
const DAILY_VIDEO_MAX_BYTES = 30 * 1024 * 1024 // 30 MB

/** Duration of a local video file in seconds (NaN if the browser can't read it). */
export function videoDuration(file: File): Promise<number> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(v.duration) }
    v.onerror = () => { URL.revokeObjectURL(url); resolve(NaN) }
    v.src = url
  })
}

/**
 * One photo or short video per member per day. Stored at daily_pics/{communityId}/{uid}_{day};
 * a second upload the same day overwrites the first.
 */
export async function uploadDailyPic(
  communityId: string, uid: string, day: string, file: File,
): Promise<{ url: string; mediaType: 'image' | 'video' }> {
  const storageRef = ref(storage, `daily_pics/${communityId}/${uid}_${day}`)
  if (file.type.startsWith('video/')) {
    if (!ALLOWED_VIDEO_TYPES.includes(file.type))
      throw new Error('Tip fișier invalid. Acceptat: MP4, WebM, MOV.')
    if (file.size > DAILY_VIDEO_MAX_BYTES)
      throw new Error('Videoclipul depășește limita de 30 MB.')
    const secs = await videoDuration(file)
    if (secs > DAILY_VIDEO_MAX_SECONDS + 0.5)
      throw new Error(`Videoclipul poate avea maxim ${DAILY_VIDEO_MAX_SECONDS} secunde.`)
    await uploadBytes(storageRef, file, { contentType: file.type })
    return { url: await getDownloadURL(storageRef), mediaType: 'video' }
  }
  validateImageType(file)
  const compressed = await compressImage(file, { maxDimension: 1080, quality: 0.82 })
  validateImage(compressed)
  await uploadBytes(storageRef, compressed, { contentType: 'image/jpeg' })
  return { url: await getDownloadURL(storageRef), mediaType: 'image' }
}
