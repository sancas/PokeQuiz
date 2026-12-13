import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { SEED_POKEMON_QUESTIONS } from '../data/seedQuestions';
import type { Question, QuestionInput } from '../types';

const COLLECTION_NAME = 'questions';
const LOCAL_STORAGE_KEY = 'pokequiz_demo_questions_v1';

function readLocalQuestions(): Question[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const seeded = SEED_POKEMON_QUESTIONS.map((q, index) => ({
        ...q,
        id: `demo-q-${index + 1}`,
        createdAt: Date.now() - (SEED_POKEMON_QUESTIONS.length - index) * 1000,
        updatedAt: Date.now(),
      }));
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw) as Question[];
  } catch {
    return [];
  }
}

function writeLocalQuestions(questions: Question[]): void {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(questions));
}

export async function getAllQuestions(): Promise<Question[]> {
  if (!isFirebaseConfigured || !db) {
    return readLocalQuestions().sort((a, b) => a.letter.localeCompare(b.letter));
  }

  const q = query(collection(db, COLLECTION_NAME), orderBy('letter', 'asc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((snap) => {
    const data = snap.data();
    return {
      id: snap.id,
      letter: data.letter,
      matchType: data.matchType === 'contains' ? 'contains' : 'starts',
      clue: data.clue ?? '',
      answer: data.answer ?? '',
      acceptedAnswers: Array.isArray(data.acceptedAnswers) ? data.acceptedAnswers : [],
      category: data.category ?? 'Pokémon',
      difficulty: data.difficulty ?? 'medium',
      active: data.active !== false,
      createdAt: typeof data.createdAt === 'number' ? data.createdAt : Date.now(),
      updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
    } as Question;
  });
}

export async function createQuestion(input: QuestionInput): Promise<Question> {
  const now = Date.now();
  const payload = {
    letter: input.letter,
    matchType: input.matchType,
    clue: input.clue.trim(),
    answer: input.answer.trim(),
    acceptedAnswers: input.acceptedAnswers
      .map((a) => a.trim())
      .filter(Boolean),
    category: input.category,
    difficulty: input.difficulty,
    active: input.active,
    createdAt: now,
    updatedAt: now,
  };

  if (!isFirebaseConfigured || !db) {
    const existing = readLocalQuestions();
    const created: Question = {
      ...payload,
      id: `demo-q-${crypto.randomUUID()}`,
    };
    writeLocalQuestions([...existing, created]);
    return created;
  }

  const docRef = await addDoc(collection(db, COLLECTION_NAME), payload);
  return {
    id: docRef.id,
    ...payload,
  };
}

export async function updateQuestion(id: string, input: QuestionInput): Promise<Question> {
  const now = Date.now();
  const payload = {
    letter: input.letter,
    matchType: input.matchType,
    clue: input.clue.trim(),
    answer: input.answer.trim(),
    acceptedAnswers: input.acceptedAnswers
      .map((a) => a.trim())
      .filter(Boolean),
    category: input.category,
    difficulty: input.difficulty,
    active: input.active,
    updatedAt: now,
  };

  if (!isFirebaseConfigured || !db) {
    const existing = readLocalQuestions();
    let updatedItem: Question | null = null;
    const next = existing.map((q) => {
      if (q.id !== id) return q;
      updatedItem = { ...q, ...payload };
      return updatedItem;
    });
    writeLocalQuestions(next);
    if (!updatedItem) throw new Error('Pregunta no encontrada');
    return updatedItem;
  }

  const ref = doc(db, COLLECTION_NAME, id);
  await updateDoc(ref, payload);
  return {
    id,
    ...payload,
    createdAt: now,
  };
}

export async function deleteQuestion(id: string): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    const existing = readLocalQuestions();
    writeLocalQuestions(existing.filter((q) => q.id !== id));
    return;
  }

  await deleteDoc(doc(db, COLLECTION_NAME, id));
}

export async function seedDefaultQuestions(): Promise<number> {
  const now = Date.now();
  const existing = await getAllQuestions();
  const existingSignatures = new Set(
    existing.map((q) => `${q.letter}|${q.answer.trim().toLowerCase()}`),
  );

  const toInsert = SEED_POKEMON_QUESTIONS.filter(
    (q) => !existingSignatures.has(`${q.letter}|${q.answer.trim().toLowerCase()}`),
  );

  if (toInsert.length === 0) return 0;

  if (!isFirebaseConfigured || !db) {
    const appended: Question[] = toInsert.map((q, idx) => ({
      ...q,
      id: `demo-seed-${now}-${idx}`,
      createdAt: now + idx,
      updatedAt: now + idx,
    }));
    writeLocalQuestions([...existing, ...appended]);
    return appended.length;
  }

  const batch = writeBatch(db);
  const colRef = collection(db, COLLECTION_NAME);

  toInsert.forEach((item, idx) => {
    const newDocRef = doc(colRef);
    batch.set(newDocRef, {
      ...item,
      createdAt: now + idx,
      updatedAt: now + idx,
    });
  });

  await batch.commit();
  return toInsert.length;
}
