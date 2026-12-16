import { WORLDS } from '../data/worlds';
import { Conversation, CONVERSATIONS, conversationKey } from '../data/conversations';

export type ConversationState = 'locked' | 'premium-locked' | 'available' | 'complete';

// Experience also opens conversations. The XP asked grows exponentially along
// the path (+30% per conversation, like levels), so early ones open quickly and the
// last ones take real practice. Finishing the lessons is the other way in.
export function xpToUnlock(conv: Conversation): number {
  const i = Math.max(0, CONVERSATIONS.findIndex(c => c.id === conv.id));
  return Math.round((50 * Math.pow(1.3, i)) / 10) * 10;
}

// A conversation opens once enough lessons of its world are done, so the
// learner meets its vocabulary first. Like lessons, a finished one stays
// replayable, and Premium is judged at read time, never stored.
export function conversationState(
  conv: Conversation,
  lessonProgress: Record<string, string>,
  isPremium: boolean,
  xp: number = 0,
): ConversationState {
  if (lessonProgress[conversationKey(conv.id)] === 'complete') return 'complete';
  const world = WORLDS.find(w => w.id === conv.worldId);
  if (!world) return 'locked';
  if (world.isPremium && !isPremium) return 'premium-locked';
  const done = world.lessons.filter(l => lessonProgress[l.id] === 'complete').length;
  return done >= conv.unlockAfter || xp >= xpToUnlock(conv) ? 'available' : 'locked';
}

export function lessonsUntilUnlock(conv: Conversation, lessonProgress: Record<string, string>): number {
  const world = WORLDS.find(w => w.id === conv.worldId);
  const done = world ? world.lessons.filter(l => lessonProgress[l.id] === 'complete').length : 0;
  return Math.max(0, conv.unlockAfter - done);
}
