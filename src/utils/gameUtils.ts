import { ALPHABET, type Letter, type Question, type RoscoSlot } from '../types';

/**
 * Normalizes a string for forgiving Pasapalabra answer comparison:
 * - trims and lowercases
 * - removes accents/diacritics
 * - replaces hyphens, dots, apostrophes with spaces
 * - collapses multiple spaces
 */
export function normalizeAnswer(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-.'’`´_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function checkAnswer(userInput: string, question: Question): boolean {
  const normalizedInput = normalizeAnswer(userInput);
  if (!normalizedInput) return false;

  const candidates = [question.answer, ...(question.acceptedAnswers ?? [])];
  return candidates.some((candidate) => {
    const normalizedCandidate = normalizeAnswer(candidate);
    // Match exact normalized OR compact without spaces (e.g. "ho oh" vs "hooh", "pokeball" vs "poke ball")
    return (
      normalizedInput === normalizedCandidate ||
      normalizedInput.replace(/\s+/g, '') === normalizedCandidate.replace(/\s+/g, '')
    );
  });
}

/**
 * Computes a single sortable integer for Firestore single-field ordering (zero composite indexes):
 * Primary: higher correctCount (0..26)
 * Tie-breaker 1: lower wrongCount (26 - wrongCount)
 * Tie-breaker 2: higher timeRemainingSeconds (0..180)
 */
export function computeRankScore(
  correctCount: number,
  wrongCount: number,
  timeRemainingSeconds: number,
): number {
  const safeCorrect = Math.max(0, Math.min(26, Math.round(correctCount)));
  const safeWrong = Math.max(0, Math.min(26, Math.round(wrongCount)));
  const safeRemaining = Math.max(0, Math.min(999, Math.round(timeRemainingSeconds)));
  return safeCorrect * 1_000_000 + (26 - safeWrong) * 10_000 + safeRemaining;
}

/**
 * Returns local calendar date formatted as YYYY-MM-DD
 */
export function getTodayDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDateKeySpanish(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatShortDateSpanish(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function formatTimeMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Returns the 7 date keys (Monday..Sunday) for the week containing referenceDateKey
 */
export function getWeekDateKeys(referenceDateKey: string): string[] {
  const ref = parseDateKey(referenceDateKey);
  const dayOfWeek = ref.getDay(); // 0=Sun, 1=Mon...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(ref);
  monday.setDate(ref.getDate() + diffToMonday);

  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    keys.push(getTodayDateKey(d));
  }
  return keys;
}

/**
 * Builds a 26-letter Rosco picking one random active question per letter.
 */
export function buildRoscoFromPool(questions: Question[]): RoscoSlot[] {
  const activeByLetter = new Map<Letter, Question[]>();
  for (const letter of ALPHABET) {
    activeByLetter.set(letter, []);
  }

  for (const q of questions) {
    if (!q.active) continue;
    const bucket = activeByLetter.get(q.letter);
    if (bucket) bucket.push(q);
  }

  return ALPHABET.map((letter) => {
    const candidates = activeByLetter.get(letter) ?? [];
    const chosen =
      candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : null;
    return {
      letter,
      question: chosen,
      status: 'pending',
    };
  });
}

/**
 * Finds the next playable letter index (pending or passed), wrapping around the Rosco.
 */
export function findNextPlayableIndex(slots: RoscoSlot[], fromIndex: number): number {
  const total = slots.length;
  for (let offset = 1; offset <= total; offset++) {
    const idx = (fromIndex + offset) % total;
    const slot = slots[idx];
    if (slot.question && (slot.status === 'pending' || slot.status === 'passed')) {
      return idx;
    }
  }
  return -1;
}
