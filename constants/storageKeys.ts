// Single source of truth for AsyncStorage keys. lib/progressSync.ts writes
// these keys directly when restoring a cloud snapshot, so every store MUST
// read its state through this map — never a locally re-declared literal.
export const StorageKeys = {
  // progressStore
  xp:             '@thaiapp_xp',
  hearts:         '@thaiapp_hearts',
  gems:           '@thaiapp_gems',
  premium:        '@thaiapp_premium_v2',
  lessonProgress: '@thaiapp_lesson_progress',
  lessonStars:    '@thaiapp_lesson_stars',
  skillLevel:     '@thaiapp_skill_level',
  dailyXp:        '@thaiapp_daily_xp',
  // srsStore
  srsProgress:    '@thaiapp_progress',
  writing:        '@thaiapp_writing',
  streak:         '@thaiapp_streak',
  // userStore
  profile:        '@thaiapp_user_profile',
  rewards:        '@thaiapp_unlocked_rewards',
  // packStore — which private content packs this device has unlocked.
  // Deliberately NOT part of the cloud progress snapshot: unlocking is a
  // per-device switch, not progress to be synced.
  unlockedPacks:  '@thaiapp_unlocked_packs',
  // prefsStore — whether the learner speaks as a man or a woman (decides
  // ครับ/ค่ะ and ผม/ฉัน in conversation lines). A per-device preference.
  speakerGender:  '@thaiapp_speaker_gender',
  // lifeStore — the personal dashboard (health, money, dogs, targets). Stays
  // on this device only; never part of any cloud sync. The portrait is kept
  // under its own key so logging a glass of water doesn't rewrite a photo.
  // uiStore — which dropdowns are open. A per-device convenience.
  lifeUi:         '@life_ui_v1',
  life:           '@life_v1',
  lifePortrait:   '@life_portrait_v1',
} as const;
