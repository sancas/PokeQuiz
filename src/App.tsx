import { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Gamepad2,
  Shield,
  Trophy,
} from 'lucide-react';
import type { AppView, Question } from './types';
import { isFirebaseConfigured } from './lib/firebase';
import { getAllQuestions } from './services/questionsService';
import { formatFirestoreError } from './utils/firebaseError';
import { GameView } from './components/GameView';
import { LeaderboardView } from './components/LeaderboardView';
import { AdminView } from './components/AdminView';

export function App() {
  const [view, setView] = useState<AppView>('play');
  const [leaderboardDate, setLeaderboardDate] = useState<string | undefined>(
    undefined,
  );
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshQuestions = useCallback(async () => {
    setLoadingQuestions(true);
    setLoadError(null);
    try {
      const data = await getAllQuestions();
      setQuestions(data);
    } catch (err) {
      console.error('Error cargando preguntas:', err);
      setLoadError(
        formatFirestoreError(err, 'No se pudieron cargar las preguntas desde Firebase.'),
      );
    } finally {
      setLoadingQuestions(false);
    }
  }, []);

  useEffect(() => {
    void refreshQuestions();
  }, [refreshQuestions]);

  const handleGoToLeaderboard = (dateKey?: string) => {
    setLeaderboardDate(dateKey);
    setView('leaderboard');
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <button
            type="button"
            className="brand-btn"
            onClick={() => setView('play')}
          >
            <span className="brand-pokeball" aria-hidden="true" />
            <span className="brand-text">
              Poké<strong>Quiz</strong>
            </span>
          </button>

          <nav className="main-nav" aria-label="Navegación principal">
            <button
              type="button"
              className={`nav-item ${view === 'play' ? 'is-active' : ''}`}
              onClick={() => setView('play')}
            >
              <Gamepad2 size={17} />
              <span>Jugar</span>
            </button>
            <button
              type="button"
              className={`nav-item ${view === 'leaderboard' ? 'is-active' : ''}`}
              onClick={() => handleGoToLeaderboard(undefined)}
            >
              <Trophy size={17} />
              <span>Top 10</span>
            </button>
            <button
              type="button"
              className={`nav-item ${view === 'admin' ? 'is-active' : ''}`}
              onClick={() => setView('admin')}
            >
              <Shield size={17} />
              <span>Admin</span>
            </button>
          </nav>

          <div
            className={`connection-pill ${
              isFirebaseConfigured ? 'is-online' : 'is-demo'
            }`}
            title={
              isFirebaseConfigured
                ? 'Conectado a Cloud Firestore y Firebase Auth'
                : 'Configura tu archivo .env con las credenciales de Firebase para conectar la nube'
            }
          >
            {isFirebaseConfigured ? (
              <>
                <Cloud size={14} /> <span>Firebase</span>
              </>
            ) : (
              <>
                <CloudOff size={14} /> <span>Demo Local</span>
              </>
            )}
          </div>
        </div>
      </header>

      {!isFirebaseConfigured && (
        <div className="env-banner">
          <div className="env-banner-inner">
            <strong>Modo Demo Local:</strong> los datos se guardan en tu navegador hasta
            que configures tus credenciales de Firebase en el archivo{' '}
            <code>.env</code> (ver <code>.env.example</code>).
          </div>
        </div>
      )}

      {loadError && (
        <div className="main-container">
          <div className="notice-banner notice-error">{loadError}</div>
        </div>
      )}

      <main className="main-container">
        {view === 'play' && (
          <GameView
            questions={questions}
            loadingQuestions={loadingQuestions}
            onGoToLeaderboard={handleGoToLeaderboard}
            onGoToAdmin={() => setView('admin')}
          />
        )}

        {view === 'leaderboard' && (
          <LeaderboardView initialDateKey={leaderboardDate} />
        )}

        {view === 'admin' && (
          <AdminView
            questions={questions}
            onQuestionsChanged={refreshQuestions}
          />
        )}
      </main>
    </div>
  );
}

export default App;
