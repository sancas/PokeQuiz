import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import type {
  DailyLeaderboardMeta,
  PlayerScore,
  ScoreSubmission,
} from '../types';
import {
  computeRankScore,
  getTodayDateKey,
  getWeekDateKeys,
} from '../utils/gameUtils';

const LEADERBOARDS_COLLECTION = 'leaderboards';
const SCORES_SUBCOLLECTION = 'scores';
const LOCAL_SCORES_KEY = 'pokequiz_demo_scores_v1';

function createInitialDemoScores(): PlayerScore[] {
  const today = getTodayDateKey();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = getTodayDateKey(yesterdayDate);

  const raw: Omit<PlayerScore, 'rankScore'>[] = [
    {
      id: 'demo-s-1',
      playerName: 'Red',
      dateKey: today,
      correctCount: 24,
      wrongCount: 2,
      unansweredCount: 0,
      timeUsedSeconds: 132,
      timeRemainingSeconds: 48,
      playedAt: Date.now() - 3_600_000,
    },
    {
      id: 'demo-s-2',
      playerName: 'Cynthia',
      dateKey: today,
      correctCount: 22,
      wrongCount: 1,
      unansweredCount: 3,
      timeUsedSeconds: 158,
      timeRemainingSeconds: 22,
      playedAt: Date.now() - 2_400_000,
    },
    {
      id: 'demo-s-3',
      playerName: 'Blue',
      dateKey: today,
      correctCount: 19,
      wrongCount: 4,
      unansweredCount: 3,
      timeUsedSeconds: 165,
      timeRemainingSeconds: 15,
      playedAt: Date.now() - 1_200_000,
    },
    {
      id: 'demo-s-4',
      playerName: 'Lance',
      dateKey: yesterday,
      correctCount: 23,
      wrongCount: 3,
      unansweredCount: 0,
      timeUsedSeconds: 149,
      timeRemainingSeconds: 31,
      playedAt: Date.now() - 86_400_000,
    },
  ];

  return raw.map((entry) => ({
    ...entry,
    rankScore: computeRankScore(
      entry.correctCount,
      entry.wrongCount,
      entry.timeRemainingSeconds,
    ),
  }));
}

function readLocalScores(): PlayerScore[] {
  try {
    const raw = localStorage.getItem(LOCAL_SCORES_KEY);
    if (!raw) {
      const seeded = createInitialDemoScores();
      localStorage.setItem(LOCAL_SCORES_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw) as PlayerScore[];
  } catch {
    return [];
  }
}

function writeLocalScores(scores: PlayerScore[]): void {
  localStorage.setItem(LOCAL_SCORES_KEY, JSON.stringify(scores));
}

export async function submitScore(submission: ScoreSubmission): Promise<PlayerScore> {
  const now = Date.now();
  const cleanName = submission.playerName.trim().slice(0, 30);
  const rankScore = computeRankScore(
    submission.correctCount,
    submission.wrongCount,
    submission.timeRemainingSeconds,
  );

  const scorePayload = {
    playerName: cleanName,
    dateKey: submission.dateKey,
    correctCount: submission.correctCount,
    wrongCount: submission.wrongCount,
    unansweredCount: submission.unansweredCount,
    timeUsedSeconds: submission.timeUsedSeconds,
    timeRemainingSeconds: submission.timeRemainingSeconds,
    rankScore,
    playedAt: now,
  };

  if (!isFirebaseConfigured || !db) {
    const created: PlayerScore = {
      id: `demo-s-${crypto.randomUUID()}`,
      ...scorePayload,
    };
    const existing = readLocalScores();
    writeLocalScores([created, ...existing]);
    return created;
  }

  const dayDocRef = doc(db, LEADERBOARDS_COLLECTION, submission.dateKey);
  const scoresColRef = collection(dayDocRef, SCORES_SUBCOLLECTION);
  const newScoreRef = doc(scoresColRef);

  await runTransaction(db, async (tx) => {
    const daySnap = await tx.get(dayDocRef);
    tx.set(newScoreRef, scorePayload);

    if (!daySnap.exists()) {
      tx.set(dayDocRef, {
        dateKey: submission.dateKey,
        totalGames: 1,
        topPlayer: cleanName,
        topCorrect: submission.correctCount,
        topRankScore: rankScore,
        updatedAt: now,
      });
    } else {
      const data = daySnap.data();
      const prevTopRank = typeof data.topRankScore === 'number' ? data.topRankScore : -1;
      const isNewTop = rankScore > prevTopRank;

      tx.update(dayDocRef, {
        totalGames: (typeof data.totalGames === 'number' ? data.totalGames : 0) + 1,
        topPlayer: isNewTop ? cleanName : data.topPlayer,
        topCorrect: isNewTop ? submission.correctCount : data.topCorrect,
        topRankScore: isNewTop ? rankScore : prevTopRank,
        updatedAt: now,
      });
    }
  });

  return {
    id: newScoreRef.id,
    ...scorePayload,
  };
}

export async function getDailyTop10(dateKey: string): Promise<PlayerScore[]> {
  if (!isFirebaseConfigured || !db) {
    return readLocalScores()
      .filter((s) => s.dateKey === dateKey)
      .sort((a, b) => b.rankScore - a.rankScore || a.playedAt - b.playedAt)
      .slice(0, 10);
  }

  const scoresRef = collection(
    db,
    LEADERBOARDS_COLLECTION,
    dateKey,
    SCORES_SUBCOLLECTION,
  );
  const q = query(scoresRef, orderBy('rankScore', 'desc'), limit(10));
  const snap = await getDocs(q);

  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<PlayerScore, 'id'>),
  }));
}

export async function getAvailableLeaderboardDates(): Promise<DailyLeaderboardMeta[]> {
  if (!isFirebaseConfigured || !db) {
    const scores = readLocalScores();
    const byDate = new Map<string, PlayerScore[]>();
    for (const s of scores) {
      const list = byDate.get(s.dateKey) ?? [];
      list.push(s);
      byDate.set(s.dateKey, list);
    }

    return Array.from(byDate.entries())
      .map(([dateKey, list]) => {
        const sorted = [...list].sort((a, b) => b.rankScore - a.rankScore);
        const top = sorted[0];
        return {
          dateKey,
          totalGames: list.length,
          topPlayer: top.playerName,
          topCorrect: top.correctCount,
          topRankScore: top.rankScore,
          updatedAt: Math.max(...list.map((i) => i.playedAt)),
        };
      })
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }

  const q = query(
    collection(db, LEADERBOARDS_COLLECTION),
    orderBy('dateKey', 'desc'),
    limit(60),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      dateKey: (data.dateKey as string) || d.id,
      totalGames: typeof data.totalGames === 'number' ? data.totalGames : 0,
      topPlayer: (data.topPlayer as string) || '',
      topCorrect: typeof data.topCorrect === 'number' ? data.topCorrect : 0,
      topRankScore: typeof data.topRankScore === 'number' ? data.topRankScore : 0,
      updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
    };
  });
}

export async function getWeeklyTop10(referenceDateKey: string): Promise<PlayerScore[]> {
  const weekDates = getWeekDateKeys(referenceDateKey);
  const perDayResults = await Promise.all(weekDates.map((dk) => getDailyTop10(dk)));
  return perDayResults
    .flat()
    .sort((a, b) => b.rankScore - a.rankScore || a.playedAt - b.playedAt)
    .slice(0, 10);
}

export async function deleteScoreEntry(dateKey: string, scoreId: string): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    const next = readLocalScores().filter((s) => s.id !== scoreId);
    writeLocalScores(next);
    return;
  }

  const ref = doc(db, LEADERBOARDS_COLLECTION, dateKey, SCORES_SUBCOLLECTION, scoreId);
  await deleteDoc(ref);
}
