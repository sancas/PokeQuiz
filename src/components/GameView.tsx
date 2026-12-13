import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Flag,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  ALPHABET,
  TOTAL_GAME_SECONDS,
  type PlayerScore,
  type Question,
  type RoscoSlot,
} from '../types';
import {
  buildRoscoFromPool,
  checkAnswer,
  findNextPlayableIndex,
  formatDateKeySpanish,
  formatTimeMMSS,
  getTodayDateKey,
} from '../utils/gameUtils';
import {
  playCorrectSound,
  playFinishSound,
  playPassSound,
  playWrongSound,
} from '../utils/soundEffects';
import { submitScore } from '../services/leaderboardService';
import { formatFirestoreError } from '../utils/firebaseError';
import { RoscoWheel } from './RoscoWheel';

interface GameViewProps {
  questions: Question[];
  loadingQuestions: boolean;
  onGoToLeaderboard: (dateKey?: string) => void;
  onGoToAdmin: () => void;
}

type GamePhase = 'idle' | 'playing' | 'finished';

export function GameView({
  questions,
  loadingQuestions,
  onGoToLeaderboard,
  onGoToAdmin,
}: GameViewProps) {
  const [playerName, setPlayerName] = useState<string>(
    () => localStorage.getItem('pokequiz_player_name') || '',
  );
  const [phase, setPhase] = useState<GamePhase>('idle');
  const [slots, setSlots] = useState<RoscoSlot[]>(() =>
    ALPHABET.map((letter) => ({ letter, question: null, status: 'pending' })),
  );
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [answerInput, setAnswerInput] = useState<string>('');
  const [timeRemaining, setTimeRemaining] = useState<number>(TOTAL_GAME_SECONDS);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [lastFeedback, setLastFeedback] = useState<{
    type: 'correct' | 'wrong' | 'passed';
    message: string;
  } | null>(null);
  const [savedScore, setSavedScore] = useState<PlayerScore | null>(null);
  const [savingScore, setSavingScore] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const hasSavedCurrentGameRef = useRef<boolean>(false);
  const slotsRef = useRef<RoscoSlot[]>(slots);
  slotsRef.current = slots;

  const activeLettersCount = useMemo(() => {
    const letters = new Set<string>();
    for (const q of questions) {
      if (q.active) letters.add(q.letter);
    }
    return letters.size;
  }, [questions]);

  const correctCount = useMemo(
    () => slots.filter((s) => s.status === 'correct').length,
    [slots],
  );
  const wrongCount = useMemo(
    () => slots.filter((s) => s.status === 'wrong').length,
    [slots],
  );
  const playableCount = useMemo(
    () => slots.filter((s) => Boolean(s.question)).length,
    [slots],
  );
  const unansweredCount = useMemo(
    () =>
      slots.filter(
        (s) => s.question && (s.status === 'pending' || s.status === 'passed'),
      ).length,
    [slots],
  );

  const activeSlot = activeIndex >= 0 ? slots[activeIndex] : null;
  const todayKey = getTodayDateKey();

  const finishGame = async (finalSlots: RoscoSlot[], remainingSeconds: number) => {
    setPhase('finished');
    setActiveIndex(-1);
    if (soundEnabled) playFinishSound();

    if (hasSavedCurrentGameRef.current) return;
    hasSavedCurrentGameRef.current = true;

    const finalCorrect = finalSlots.filter((s) => s.status === 'correct').length;
    const finalWrong = finalSlots.filter((s) => s.status === 'wrong').length;
    const finalUnanswered = finalSlots.filter(
      (s) => s.question && (s.status === 'pending' || s.status === 'passed'),
    ).length;
    const timeUsed = Math.max(0, TOTAL_GAME_SECONDS - remainingSeconds);

    setSavingScore(true);
    setSaveError(null);
    try {
      const saved = await submitScore({
        playerName: playerName.trim(),
        dateKey: getTodayDateKey(),
        correctCount: finalCorrect,
        wrongCount: finalWrong,
        unansweredCount: finalUnanswered,
        timeUsedSeconds: timeUsed,
        timeRemainingSeconds: remainingSeconds,
      });
      setSavedScore(saved);
    } catch (err) {
      console.error('Error guardando puntaje:', err);
      setSaveError(
        formatFirestoreError(err, 'No se pudo guardar el puntaje en Firebase.'),
      );
    } finally {
      setSavingScore(false);
    }
  };

  // Countdown timer
  useEffect(() => {
    if (phase !== 'playing') return;

    const interval = window.setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          void finishGame(slotsRef.current, 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Focus input on letter change
  useEffect(() => {
    if (phase === 'playing') {
      inputRef.current?.focus();
    }
  }, [phase, activeIndex]);

  const handleStartGame = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = playerName.trim();
    if (trimmed.length < 2) {
      setNameError('Ingresa un nombre de entrenador (mínimo 2 caracteres).');
      return;
    }
    if (activeLettersCount === 0) {
      setNameError('No hay preguntas activas cargadas todavía.');
      return;
    }

    setNameError(null);
    localStorage.setItem('pokequiz_player_name', trimmed);

    const newRosco = buildRoscoFromPool(questions);
    const firstPlayable = findNextPlayableIndex(newRosco, newRosco.length - 1);

    hasSavedCurrentGameRef.current = false;
    setSavedScore(null);
    setSaveError(null);
    setLastFeedback(null);
    setAnswerInput('');
    setSlots(newRosco);
    setTimeRemaining(TOTAL_GAME_SECONDS);
    setActiveIndex(firstPlayable);
    setPhase('playing');
  };

  const advanceOrFinish = (updatedSlots: RoscoSlot[]) => {
    const nextIdx = findNextPlayableIndex(updatedSlots, activeIndex);
    if (nextIdx === -1) {
      void finishGame(updatedSlots, timeRemaining);
    } else {
      setActiveIndex(nextIdx);
    }
  };

  const handleSubmitAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (phase !== 'playing' || !activeSlot || !activeSlot.question) return;

    const trimmed = answerInput.trim();
    if (!trimmed) {
      handlePasapalabra();
      return;
    }

    const isCorrect = checkAnswer(trimmed, activeSlot.question);
    const nextSlots = slots.map((slot, idx) =>
      idx === activeIndex
        ? {
            ...slot,
            status: (isCorrect ? 'correct' : 'wrong') as 'correct' | 'wrong',
            userAnswer: trimmed,
          }
        : slot,
    );

    setSlots(nextSlots);
    setAnswerInput('');

    if (isCorrect) {
      if (soundEnabled) playCorrectSound();
      setLastFeedback({
        type: 'correct',
        message: `¡Correcto! ${activeSlot.question.answer}`,
      });
    } else {
      if (soundEnabled) playWrongSound();
      setLastFeedback({
        type: 'wrong',
        message: `Fallaste · Era: ${activeSlot.question.answer}`,
      });
    }

    advanceOrFinish(nextSlots);
  };

  const handlePasapalabra = () => {
    if (phase !== 'playing' || !activeSlot || !activeSlot.question) return;

    const nextSlots = slots.map((slot, idx) =>
      idx === activeIndex ? { ...slot, status: 'passed' as const } : slot,
    );

    setSlots(nextSlots);
    setAnswerInput('');
    if (soundEnabled) playPassSound();
    setLastFeedback({
      type: 'passed',
      message: `Pasapalabra (${activeSlot.letter})`,
    });

    const nextIdx = findNextPlayableIndex(nextSlots, activeIndex);
    if (nextIdx !== -1) {
      setActiveIndex(nextIdx);
    }
  };

  const handleGiveUp = () => {
    if (phase !== 'playing') return;
    void finishGame(slots, timeRemaining);
  };

  const handleResetToLobby = () => {
    setPhase('idle');
    setActiveIndex(-1);
    setAnswerInput('');
    setLastFeedback(null);
    setTimeRemaining(TOTAL_GAME_SECONDS);
    setSlots(ALPHABET.map((letter) => ({ letter, question: null, status: 'pending' })));
  };

  return (
    <section className="game-layout">
      <div className="game-wheel-column">
        <RoscoWheel
          slots={slots}
          activeIndex={activeIndex}
          timeRemaining={timeRemaining}
          phase={phase}
          correctCount={correctCount}
          wrongCount={wrongCount}
          lastFeedback={lastFeedback}
        />
      </div>

      <div className="game-panel-column">
        {phase === 'idle' && (
          <div className="card lobby-card">
            <div className="card-header-row">
              <span className="pill pill-accent">
                <Sparkles size={14} /> Reto del día · {formatDateKeySpanish(todayKey)}
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSoundEnabled((s) => !s)}
                title={soundEnabled ? 'Silenciar efectos' : 'Activar efectos'}
              >
                {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>
            </div>

            <h1 className="hero-title">
              El Rosco <span>Pokémon</span>
            </h1>
            <p className="hero-description">
              Responde las 26 letras de la A a la Z antes de que el reloj llegue a cero.
              Puedes decir <strong>Pasapalabra</strong> para dejar una letra para la
              siguiente vuelta y competir en el <strong>Top 10 del día</strong>.
            </p>

            <div className="lobby-metrics">
              <div className="metric-box">
                <span className="metric-label">Letras disponibles</span>
                <strong className="metric-value">
                  {loadingQuestions ? '...' : `${activeLettersCount} / 26`}
                </strong>
              </div>
              <div className="metric-box">
                <span className="metric-label">Banco total</span>
                <strong className="metric-value">
                  {loadingQuestions ? '...' : `${questions.filter((q) => q.active).length} preg.`}
                </strong>
              </div>
              <div className="metric-box">
                <span className="metric-label">Tiempo límite</span>
                <strong className="metric-value">03:00</strong>
              </div>
            </div>

            {!loadingQuestions && activeLettersCount < 26 && (
              <div className="notice-banner notice-warn">
                <span>
                  {activeLettersCount === 0
                    ? 'Aún no hay preguntas en la base de datos. Ve al Panel Admin para crear o cargar las preguntas iniciales de Pokémon.'
                    : `Actualmente hay preguntas activas para ${activeLettersCount} de 26 letras. Puedes jugar ahora o completar las faltantes en el Panel Admin.`}
                </span>
                <button
                  type="button"
                  className="btn-link"
                  onClick={onGoToAdmin}
                >
                  Ir al Admin
                </button>
              </div>
            )}

            <form className="start-form" onSubmit={handleStartGame}>
              <label className="field-label" htmlFor="trainer-name">
                Nombre de Entrenador
              </label>
              <input
                id="trainer-name"
                type="text"
                className="text-input text-input-lg"
                placeholder="Ej. Ash, Red, Cynthia..."
                maxLength={30}
                value={playerName}
                onChange={(e) => {
                  setPlayerName(e.target.value);
                  if (nameError) setNameError(null);
                }}
              />
              {nameError && <p className="field-error">{nameError}</p>}

              <div className="start-actions">
                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  disabled={loadingQuestions || activeLettersCount === 0}
                >
                  <Play size={18} />
                  ¡Comenzar Rosco!
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  onClick={() => onGoToLeaderboard(todayKey)}
                >
                  <Trophy size={18} />
                  Top 10 de Hoy
                </button>
              </div>
            </form>
          </div>
        )}

        {phase === 'playing' && activeSlot && activeSlot.question && (
          <div className="card play-card">
            <div className="card-header-row">
              <div className="play-player-badge">
                Entrenador: <strong>{playerName}</strong>
              </div>
              <div className="play-header-actions">
                <span className="pill pill-subtle">{activeSlot.question.category}</span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setSoundEnabled((s) => !s)}
                  title={soundEnabled ? 'Silenciar efectos' : 'Activar efectos'}
                >
                  {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
                </button>
              </div>
            </div>

            <div className="clue-box">
              <div className="clue-letter-tag">
                <span className="clue-letter-circle">{activeSlot.letter}</span>
                <span>
                  {activeSlot.question.matchType === 'contains'
                    ? `Contiene la letra "${activeSlot.letter}"`
                    : `Empieza por la letra "${activeSlot.letter}"`}
                </span>
              </div>
              <p className="clue-text">{activeSlot.question.clue}</p>
            </div>

            <form className="answer-form" onSubmit={handleSubmitAnswer}>
              <input
                ref={inputRef}
                type="text"
                className="text-input text-input-xl"
                placeholder="Escribe tu respuesta..."
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={answerInput}
                onChange={(e) => setAnswerInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    handlePasapalabra();
                  }
                }}
              />

              <div className="answer-actions">
                <button type="submit" className="btn btn-primary btn-lg">
                  <Send size={18} />
                  Responder
                </button>
                <button
                  type="button"
                  className="btn btn-warning btn-lg"
                  onClick={handlePasapalabra}
                >
                  <ArrowRight size={18} />
                  Pasapalabra
                </button>
              </div>
            </form>

            <div className="play-footer-bar">
              <span className="shortcut-hint">
                Atajos: <kbd>Enter</kbd> responder · <kbd>Esc</kbd> pasapalabra
              </span>
              <span className="remaining-hint">
                Quedan {unansweredCount} de {playableCount}
              </span>
              <button
                type="button"
                className="btn-danger-ghost"
                onClick={handleGiveUp}
              >
                <Flag size={14} /> Terminar
              </button>
            </div>
          </div>
        )}

        {phase === 'finished' && (
          <div className="card summary-card">
            <div className="card-header-row">
              <span className="pill pill-accent">
                <Trophy size={14} /> Partida finalizada
              </span>
              <span className="summary-player-name">{playerName}</span>
            </div>

            <h2 className="summary-title">
              {correctCount === playableCount && playableCount > 0
                ? '¡EL ROSCO COMPLETO! Maestro Pokémon'
                : correctCount >= 18
                  ? '¡Excelente desempeño, Entrenador!'
                  : correctCount >= 10
                    ? '¡Buen intento! Sigue entrenando'
                    : '¡El Profesor Oak cree en ti! Inténtalo de nuevo'}
            </h2>

            <div className="summary-stats-grid">
              <div className="summary-stat correct">
                <span>Aciertos</span>
                <strong>{correctCount}</strong>
              </div>
              <div className="summary-stat wrong">
                <span>Fallos</span>
                <strong>{wrongCount}</strong>
              </div>
              <div className="summary-stat neutral">
                <span>Sin responder</span>
                <strong>{unansweredCount}</strong>
              </div>
              <div className="summary-stat time">
                <span>Tiempo usado</span>
                <strong>{formatTimeMMSS(TOTAL_GAME_SECONDS - timeRemaining)}</strong>
              </div>
            </div>

            {savingScore && (
              <div className="notice-banner notice-info">
                Guardando tu puntaje en el Top 10 del {todayKey}...
              </div>
            )}

            {savedScore && !savingScore && (
              <div className="notice-banner notice-success">
                <CheckCircle2 size={18} />
                <span>
                  Puntaje registrado el <strong>{savedScore.dateKey}</strong>. ¡Ya estás
                  en el ranking del día!
                </span>
              </div>
            )}

            {saveError && (
              <div className="notice-banner notice-error">
                <XCircle size={18} />
                <span>{saveError}</span>
              </div>
            )}

            <div className="summary-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleResetToLobby}
              >
                <RotateCcw size={16} /> Jugar otra vez
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onGoToLeaderboard(todayKey)}
              >
                <Trophy size={16} /> Ver Top 10 de hoy
              </button>
            </div>

            <div className="review-section">
              <h3 className="review-title">Repaso del Rosco</h3>
              <div className="review-list">
                {slots
                  .filter((s) => s.question)
                  .map((slot) => (
                    <div
                      key={slot.letter}
                      className={`review-item review-${slot.status}`}
                    >
                      <span className="review-letter">{slot.letter}</span>
                      <div className="review-body">
                        <div className="review-answers">
                          <strong>{slot.question?.answer}</strong>
                          {slot.status === 'wrong' && slot.userAnswer && (
                            <span className="review-user-wrong">
                              Tu respuesta: {slot.userAnswer}
                            </span>
                          )}
                          {(slot.status === 'pending' || slot.status === 'passed') && (
                            <span className="review-user-skipped">Sin responder</span>
                          )}
                        </div>
                        <p className="review-clue">{slot.question?.clue}</p>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
