import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { SRSCard } from '../types';

export interface SyncPayload {
  streak: number;
  bestStreak: number;
  lastPlayDate: string;
  targetLang: string;
  dailyGoal: number;
  seenWords: Set<string>;
  favorites: Set<string>;
  xp: number;
  displayName: string;
  srsData: Record<string, SRSCard>;
}

export interface SyncSetters {
  setStreak: (v: number) => void;
  setBestStreak: (v: number) => void;
  setLastPlayDate: (v: string) => void;
  setTargetLang: (v: string) => void;
  setSeenWords: (v: Set<string>) => void;
  setFavorites: (v: Set<string>) => void;
  setSrsData: (v: Record<string, SRSCard>) => void;
  activatePro: (token: string) => void;
  setXp: (v: number) => void;
}

// Which account the progress on this device belongs to.
const OWNER_KEY = 'vv-sync-user';
const PAGE = 1000; // Supabase returns at most this many rows per request
const RETRY_MS = 30_000;

/** SM-2 sets due = review time + interval days, so this recovers the review time. */
const reviewedAt = (c: SRSCard) => c.due - c.interval * 864e5;

const toRow = (userId: string, wordId: string, card: SRSCard) => ({
  user_id: userId,
  word_id: wordId,
  ease: card.ef,
  interval: card.interval,
  repetitions: card.reps,
  next_review: new Date(card.due).toISOString(),
  updated_at: new Date().toISOString(),
});

async function saveCards(rows: ReturnType<typeof toRow>[]) {
  // One row per person and word: without onConflict, a second review of the
  // same word was rejected as a duplicate and never saved.
  const { error } = await supabase.from('srs_cards').upsert(rows, { onConflict: 'user_id,word_id' });
  if (error) console.error('[sync] saving cards failed', error.message);
}

async function fetchCards(userId: string): Promise<Record<string, SRSCard> | null> {
  const cards: Record<string, SRSCard> = {};
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('srs_cards').select('*').eq('user_id', userId)
      .order('word_id').range(from, from + PAGE - 1);
    if (error || !data) return null;
    for (const c of data) {
      cards[c.word_id] = {
        ef: c.ease, interval: c.interval, reps: c.repetitions, due: new Date(c.next_review).getTime(),
      };
    }
    if (data.length < PAGE) return cards;
  }
}

export function useCloudSync(user: User | null, payload: SyncPayload, setters: SyncSetters) {
  const userId = user?.id;
  const latest = useRef(payload);
  latest.current = payload;
  const lastPushed = useRef('');
  // Nothing is uploaded until this account's saved progress has been read,
  // so a new or empty device can never overwrite it.
  const [readyFor, setReadyFor] = useState<string | null>(null);

  /** Combine the account's progress with this device's. False if it couldn't be read. */
  const pullFromCloud = useCallback(async (isCurrent: () => boolean = () => true) => {
    if (!userId) return false;
    const { data: row, error } = await supabase
      .from('user_sync')
      .select('streak, best_streak, last_play_date, target_lang, seen_words, favorites, xp, is_pro').eq('id', userId).maybeSingle();
    if (error) return false;
    const cloudCards = await fetchCards(userId);
    if (!cloudCards || !isCurrent()) return false;

    const owner = localStorage.getItem(OWNER_KEY);
    // Someone else's progress on a shared device is replaced, never mixed in.
    const keepLocal = !owner || owner === userId;
    const local = latest.current;

    const cloudDate: string = row?.last_play_date ?? '';
    const localDate = keepLocal ? local.lastPlayDate : '';
    const cloudStreak = row?.streak ?? 0;
    const localStreak = keepLocal ? local.streak : 0;
    setters.setStreak(
      localDate > cloudDate ? localStreak
      : cloudDate > localDate ? cloudStreak
      : Math.max(localStreak, cloudStreak));
    setters.setLastPlayDate(localDate > cloudDate ? localDate : cloudDate);
    setters.setBestStreak(Math.max(row?.best_streak ?? 0, keepLocal ? local.bestStreak : 0));
    setters.setXp(Math.max(row?.xp ?? 0, keepLocal ? local.xp : 0));
    setters.setSeenWords(new Set([...(row?.seen_words ?? []), ...(keepLocal ? local.seenWords : [])]));
    setters.setFavorites(new Set([...(row?.favorites ?? []), ...(keepLocal ? local.favorites : [])]));
    // After the first sync, the language chosen on this device wins.
    if (row?.target_lang && owner !== userId) setters.setTargetLang(row.target_lang);
    if (row?.is_pro) setters.activatePro('cloud');

    const merged = { ...cloudCards };
    const toSave: ReturnType<typeof toRow>[] = [];
    if (keepLocal) {
      for (const [wordId, card] of Object.entries(local.srsData)) {
        const saved = cloudCards[wordId];
        // A second's grace covers rounding in the stored time.
        if (!saved || reviewedAt(card) > reviewedAt(saved) + 1000) {
          merged[wordId] = card;
          toSave.push(toRow(userId, wordId, card));
        }
      }
    }
    setters.setSrsData(merged);
    localStorage.setItem(OWNER_KEY, userId);
    for (let i = 0; i < toSave.length; i += 500) await saveCards(toSave.slice(i, i + 500));
    return true;
  }, [userId]);

  const pushToCloud = useCallback(async () => {
    if (!userId || readyFor !== userId) return;
    const p = latest.current;
    // is_pro is never sent: only the payment webhooks may change it.
    const fingerprint = [userId, p.streak, p.bestStreak, p.lastPlayDate, p.targetLang, p.dailyGoal,
      [...p.favorites].sort().join(','), p.seenWords.size, p.xp, p.displayName].join('|');
    if (fingerprint === lastPushed.current) return;

    const row = {
      streak: p.streak,
      best_streak: p.bestStreak,
      last_play_date: p.lastPlayDate,
      target_lang: p.targetLang,
      daily_goal: p.dailyGoal,
      seen_words: Array.from(p.seenWords),
      favorites: Array.from(p.favorites),
      xp: p.xp,
      display_name: p.displayName || null,
      updated_at: new Date().toISOString(),
    };
    // Update first, then insert if there is no row yet. An upsert also writes the id column,
    // which signed-in users may not change, so the database refused every save.
    const updated = await supabase.from('user_sync').update(row).eq('id', userId).select('id');
    let error = updated.error;
    if (!error && !updated.data?.length) {
      ({ error } = await supabase.from('user_sync').insert({ id: userId, ...row }));
    }
    if (error) { console.error('[sync] saving progress failed', error.message); return; }
    lastPushed.current = fingerprint;
  }, [userId, readyFor]);

  const pushSrsCard = useCallback(async (wordId: string, card: SRSCard) => {
    // Reviews made before the first read, or offline, are saved by the next one.
    if (!userId || readyFor !== userId) return;
    await saveCards([toRow(userId, wordId, card)]);
  }, [userId, readyFor]);

  useEffect(() => {
    if (!userId) { setReadyFor(null); return; }
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = async () => {
      const ok = await pullFromCloud(() => current).catch(() => false);
      if (!current) return;
      if (ok) setReadyFor(userId);
      else timer = setTimeout(attempt, RETRY_MS);
    };
    void attempt();
    return () => { current = false; clearTimeout(timer); };
  }, [userId, pullFromCloud]);

  useEffect(() => {
    if (!userId || readyFor !== userId) return;
    const t = setTimeout(pushToCloud, 3000);
    return () => clearTimeout(t);
  }, [payload.streak, payload.bestStreak, payload.lastPlayDate, payload.targetLang, payload.favorites,
    payload.seenWords, payload.xp, payload.displayName, userId, readyFor, pushToCloud]);

  return { pullFromCloud, pushToCloud, pushSrsCard };
}
