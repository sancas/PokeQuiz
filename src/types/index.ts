export const ALPHABET = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
] as const;

export type Letter = (typeof ALPHABET)[number];

export type MatchType = 'starts' | 'contains';

export type Difficulty = 'easy' | 'medium' | 'hard';

export const QUESTION_CATEGORIES = [
  'Pokémon',
  'Movimientos',
  'Regiones',
  'Objetos',
  'Personajes',
  'Tipos y Mecánicas',
  'General',
] as const;

export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export interface Question {
  id: string;
  letter: Letter;
  matchType: MatchType;
  clue: string;
  answer: string;
  acceptedAnswers: string[];
  category: QuestionCategory;
  difficulty: Difficulty;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface QuestionInput {
  letter: Letter;
  matchType: MatchType;
  clue: string;
  answer: string;
  acceptedAnswers: string[];
  category: QuestionCategory;
  difficulty: Difficulty;
  active: boolean;
}

export type RoscoLetterStatus = 'pending' | 'passed' | 'correct' | 'wrong';

export interface RoscoSlot {
  letter: Letter;
  question: Question | null;
  status: RoscoLetterStatus;
  userAnswer?: string;
}

export interface PlayerScore {
  id: string;
  playerName: string;
  dateKey: string; // YYYY-MM-DD (local date when played)
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  timeUsedSeconds: number;
  timeRemainingSeconds: number;
  rankScore: number;
  playedAt: number;
}

export interface ScoreSubmission {
  playerName: string;
  dateKey: string;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  timeUsedSeconds: number;
  timeRemainingSeconds: number;
}

export interface DailyLeaderboardMeta {
  dateKey: string;
  totalGames: number;
  topPlayer: string;
  topCorrect: number;
  topRankScore: number;
  updatedAt: number;
}

export type AppView = 'play' | 'leaderboard' | 'admin';

export const TOTAL_GAME_SECONDS = 180;
