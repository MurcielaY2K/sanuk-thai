import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { SUPABASE_CONFIGURED } from '../constants/supabase';
import {
  REWARDS, RewardStats, FrameId, AvatarPackId, AVATAR_PACKS,
} from '../data/rewards';

import { StorageKeys } from '../constants/storageKeys';
import { track } from '../lib/analytics';

const PROFILE_KEY  = StorageKeys.profile;
const REWARDS_KEY  = StorageKeys.rewards;

export interface UserProfile {
  profileId: string | null;   // Supabase profile UUID
  authId:    string | null;   // Supabase auth UID
  username:     string;
  displayName:  string;
  avatarEmoji:  string;
  countryFlag:  string;
  bio:          string;
  profileFrame: FrameId;
  isSetup:      boolean;
}

export interface LeaderboardEntry {
  rank:          number;
  profileId:     string;
  username:      string;
  displayName:   string;
  avatarEmoji:   string;
  countryFlag:   string;
  profileFrame:  string;
  xp:            number;
  streak:        number;
  wordsMastered: number;
}

const DEFAULT_PROFILE: UserProfile = {
  profileId:    null,
  authId:       null,
  username:     '',
  displayName:  '',
  avatarEmoji:  'px:naga',
  countryFlag:  'world',
  bio:          '',
  profileFrame: 'default',
  isSetup:      false,
};

interface UserStore extends UserProfile {
  leaderboard:        LeaderboardEntry[];
  myRank:             number | null;
  isLoadingLeaderboard: boolean;
  unlockedRewards:    string[];
  newRewards:         string[];   // IDs of just-unlocked rewards (for toast)
  isOnline:           boolean;
  isLoaded:           boolean;

  load:             () => Promise<void>;
  deleteAccount:    () => Promise<string | null>;
  setupProfile:     (data: { username: string; displayName: string; avatarEmoji: string; countryFlag: string; bio: string }) => Promise<string | null>;
  updateProfile:    (data: Partial<UserProfile>) => Promise<void>;
  syncScore:        (stats: RewardStats) => Promise<void>;
  fetchLeaderboard: () => Promise<void>;
  checkRewards:     (stats: RewardStats) => void;
  clearNewRewards:  () => void;
  getUnlockedAvatars: () => string[];
  getUnlockedFrames:  () => FrameId[];
  getUnlockedContent: () => string[];
}

function computeUnlocks(rewardIds: string[]) {
  const frames: FrameId[]   = ['default'];
  const packs:  AvatarPackId[] = ['starter'];
  const content: string[]   = [];
  for (const id of rewardIds) {
    const r = REWARDS.find(x => x.id === id);
    if (!r) continue;
    for (const u of r.unlocks) {
      if (u.type === 'frame')       frames.push(u.frameId);
      if (u.type === 'avatar-pack') packs.push(u.packId);
      if (u.type === 'content')     content.push(u.contentKey);
    }
  }
  return { frames, packs, content };
}

export const useUserStore = create<UserStore>((set, get) => ({
  ...DEFAULT_PROFILE,
  leaderboard: [],
  myRank: null,
  isLoadingLeaderboard: false,
  unlockedRewards: [],
  newRewards: [],
  isOnline: false,
  isLoaded: false,

  load: async () => {
    try {
      const [profileJ, rewardsJ] = await Promise.all([
        AsyncStorage.getItem(PROFILE_KEY),
        AsyncStorage.getItem(REWARDS_KEY),
      ]);
      const profile: UserProfile = profileJ ? JSON.parse(profileJ) : DEFAULT_PROFILE;
      const unlockedRewards: string[] = rewardsJ ? JSON.parse(rewardsJ) : [];
      set({ ...profile, unlockedRewards, isLoaded: true });

      if (SUPABASE_CONFIGURED && supabase) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          set({ authId: session.user.id, isOnline: true } as any);
        } else if (profile.authId) {
          // Local state remembers a linked account, but this browser's own
          // session has died (expired/rotated refresh token, storage purged
          // after inactivity, etc). Re-authenticate anonymously so Cloud
          // Sync / Link Email work again — local progress is untouched
          // either way, and pushProgress will re-upload it under the fresh
          // session on the next sync.
          try {
            const { data, error } = await supabase.auth.signInAnonymously();
            if (!error && data.user) {
              const authId = data.user.id;
              set({ authId, isOnline: true } as any);
              await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify({ ...get(), authId }));
            }
          } catch {
            // Stay in local-only mode — nothing lost, just not synced.
          }
        }
      }
    } catch {
      set({ isLoaded: true });
    }
  },

  // Permanently delete the account: server-side rows (auth user cascades to
  // profile, scores, cloud progress, entitlement) plus everything on-device.
  // Returns an error message, or null on success.
  deleteAccount: async () => {
    try {
      if (SUPABASE_CONFIGURED && supabase) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          const { error } = await supabase.rpc('delete_my_account');
          if (error) {
            return 'Could not delete server data — check your connection and try again, or email us.';
          }
          await supabase.auth.signOut().catch(() => {});
        }
      }
      // This wipes the Thai learner account only — the personal dashboard
      // (health, money, dogs, photo) has its own reset in Settings.
      const keep = new Set<string>([StorageKeys.life, StorageKeys.lifePortrait]);
      await AsyncStorage.multiRemove(Object.values(StorageKeys).filter(k => !keep.has(k)));
      set({
        ...DEFAULT_PROFILE,
        leaderboard: [], myRank: null, isLoadingLeaderboard: false,
        unlockedRewards: [], newRewards: [], isOnline: false, isLoaded: true,
      });
      return null;
    } catch {
      return 'Something went wrong. Try again, or email us and we will delete your data manually.';
    }
  },

  setupProfile: async ({ username, displayName, avatarEmoji, countryFlag, bio }) => {
    // Create a local-only profile. Used when Supabase isn't configured AND as
    // the graceful fallback when the backend is unreachable / anonymous auth is
    // disabled / the insert is blocked — so a new user is never stuck on the
    // setup screen. Cloud sync + leaderboard start working once the backend is
    // set up; the profile can be linked to an account later.
    const saveLocal = async (): Promise<null> => {
      const update: Partial<UserProfile> = {
        username: username.trim(), displayName: displayName.trim() || username.trim(),
        avatarEmoji, countryFlag, bio, isSetup: true,
      };
      set({ ...update, isOnline: false } as any);
      await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify({ ...get(), ...update }));
      track('profile_created', { online: false });
      return null;
    };

    if (!SUPABASE_CONFIGURED || !supabase) return saveLocal();

    try {
      // Username uniqueness — a real conflict is a fixable error, so surface it.
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', username.toLowerCase().trim())
        .maybeSingle();
      if (existing) return 'Username already taken';

      // Anonymous auth
      let authId = get().authId;
      if (!authId) {
        const { data, error } = await supabase.auth.signInAnonymously();
        if (error || !data.user) throw error ?? new Error('no anonymous session');
        authId = data.user.id;
      }

      // Insert profile
      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .insert({
          auth_id:      authId,
          username:     username.toLowerCase().trim(),
          display_name: displayName.trim() || username.trim(),
          avatar_emoji: avatarEmoji,
          country_flag: countryFlag,
          bio:          bio.trim(),
          profile_frame: 'default',
        })
        // auth_id is not client-selectable (see supabase/hardening.sql), so
        // only return the columns we use — a bare select() does RETURNING *
        // and would fail on the revoked column.
        .select('id, username, display_name')
        .single();
      // Unique-constraint race: someone claimed the name between our check
      // and the insert. That's a real, fixable error — don't mask it with the
      // local fallback or the cloud name would silently belong to someone else.
      if ((profileErr as { code?: string } | null)?.code === '23505') {
        return 'Username already taken';
      }
      if (profileErr) throw profileErr;

      const update: Partial<UserProfile> = {
        profileId: profile.id, authId,
        username: profile.username, displayName: profile.display_name,
        avatarEmoji, countryFlag, bio, isSetup: true,
      };
      set({ ...update, isOnline: true } as any);
      await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify({ ...get(), ...update }));
      track('profile_created', { online: true });
      return null;
    } catch {
      // Backend not reachable / not fully set up — fall back to a local
      // profile so the app is usable now instead of blocking the user.
      return saveLocal();
    }
  },

  updateProfile: async (data) => {
    set(data as any);
    const full = { ...get(), ...data };
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(full));

    if (SUPABASE_CONFIGURED && supabase && get().profileId) {
      await supabase.from('profiles').update({
        display_name:  data.displayName,
        avatar_emoji:  data.avatarEmoji,
        country_flag:  data.countryFlag,
        bio:           data.bio,
        profile_frame: data.profileFrame,
      }).eq('id', get().profileId!);
    }
  },

  syncScore: async (stats) => {
    if (!SUPABASE_CONFIGURED || !supabase || !get().profileId) return;
    await supabase.from('scores').upsert({
      profile_id:        get().profileId,
      xp:                stats.xp,
      streak:            stats.streak,
      words_mastered:    stats.wordsMastered,
      lessons_completed: stats.lessonsCompleted,
      updated_at:        new Date().toISOString(),
    }, { onConflict: 'profile_id' });
  },

  fetchLeaderboard: async () => {
    if (!SUPABASE_CONFIGURED || !supabase) return;
    set({ isLoadingLeaderboard: true });
    const { data } = await supabase
      .from('leaderboard')
      .select('*')
      .order('rank')
      .limit(100);

    if (data) {
      const entries: LeaderboardEntry[] = data.map(r => ({
        rank:          r.rank,
        profileId:     r.profile_id,
        username:      r.username,
        displayName:   r.display_name,
        avatarEmoji:   r.avatar_emoji,
        countryFlag:   r.country_flag,
        profileFrame:  r.profile_frame,
        xp:            r.xp,
        streak:        r.streak,
        wordsMastered: r.words_mastered,
      }));
      const myId = get().profileId;
      const myEntry = myId ? entries.find(e => e.profileId === myId) : null;
      set({ leaderboard: entries, myRank: myEntry?.rank ?? null });
    }
    set({ isLoadingLeaderboard: false });
  },

  checkRewards: (stats) => {
    const { unlockedRewards } = get();
    const newlyUnlocked: string[] = [];
    for (const r of REWARDS) {
      if (!unlockedRewards.includes(r.id) && r.condition(stats)) {
        newlyUnlocked.push(r.id);
      }
    }
    if (newlyUnlocked.length > 0) {
      const updated = [...unlockedRewards, ...newlyUnlocked];
      set({ unlockedRewards: updated, newRewards: newlyUnlocked });
      AsyncStorage.setItem(REWARDS_KEY, JSON.stringify(updated));
    }
  },

  clearNewRewards: () => set({ newRewards: [] }),

  getUnlockedAvatars: () => {
    const { packs } = computeUnlocks(get().unlockedRewards);
    return packs.flatMap(p => AVATAR_PACKS[p]);
  },

  getUnlockedFrames: () => {
    return computeUnlocks(get().unlockedRewards).frames;
  },

  getUnlockedContent: () => {
    return computeUnlocks(get().unlockedRewards).content;
  },
}));
