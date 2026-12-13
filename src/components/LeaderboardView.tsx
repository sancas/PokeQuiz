import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Medal,
  RefreshCw,
  Trophy,
  Users,
} from 'lucide-react';
import type { DailyLeaderboardMeta, PlayerScore } from '../types';
import {
  getAvailableLeaderboardDates,
  getDailyTop10,
  getWeeklyTop10,
} from '../services/leaderboardService';
import { formatFirestoreError } from '../utils/firebaseError';
import {
  formatDateKeySpanish,
  formatShortDateSpanish,
  formatTimeMMSS,
  getTodayDateKey,
  getWeekDateKeys,
  parseDateKey,
} from '../utils/gameUtils';

interface LeaderboardViewProps {
  initialDateKey?: string;
}

type LeaderboardMode = 'daily' | 'weekly';

export function LeaderboardView({ initialDateKey }: LeaderboardViewProps) {
  const todayKey = getTodayDateKey();
  const [selectedDate, setSelectedDate] = useState<string>(initialDateKey || todayKey);
  const [mode, setMode] = useState<LeaderboardMode>('daily');
  const [scores, setScores] = useState<PlayerScore[]>([]);
  const [availableDates, setAvailableDates] = useState<DailyLeaderboardMeta[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialDateKey) {
      setSelectedDate(initialDateKey);
    }
  }, [initialDateKey]);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [topScores, dates] = await Promise.all([
        mode === 'daily'
          ? getDailyTop10(selectedDate)
          : getWeeklyTop10(selectedDate),
        getAvailableLeaderboardDates(),
      ]);
      setScores(topScores);
      setAvailableDates(dates);
    } catch (err) {
      console.error('Error cargando ranking:', err);
      setError(formatFirestoreError(err, 'No se pudo cargar el Top 10.'));
    } finally {
      setLoading(false);
    }
  }, [mode, selectedDate]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const shiftDate = (days: number) => {
    const d = parseDateKey(selectedDate);
    d.setDate(d.getDate() + days);
    setSelectedDate(getTodayDateKey(d));
  };

  const weekKeys = getWeekDateKeys(selectedDate);
  const weekRangeLabel = `${formatShortDateSpanish(weekKeys[0])} – ${formatShortDateSpanish(
    weekKeys[6],
  )}`;

  const selectedDayMeta = availableDates.find((d) => d.dateKey === selectedDate);

  return (
    <section className="leaderboard-layout">
      <div className="card leaderboard-header-card">
        <div className="lb-top-row">
          <div>
            <span className="pill pill-accent">
              <Trophy size={14} /> Clasificación Oficial
            </span>
            <h1 className="section-title">
              {mode === 'daily' ? 'Top 10 del Día' : 'Top 10 Semanal'}
            </h1>
            <p className="section-subtitle">
              {mode === 'daily'
                ? formatDateKeySpanish(selectedDate)
                : `Semana del ${weekRangeLabel}`}
            </p>
          </div>

          <div className="lb-mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'daily'}
              className={`tab-btn ${mode === 'daily' ? 'is-active' : ''}`}
              onClick={() => setMode('daily')}
            >
              Por Día
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'weekly'}
              className={`tab-btn ${mode === 'weekly' ? 'is-active' : ''}`}
              onClick={() => setMode('weekly')}
            >
              Semanal
            </button>
          </div>
        </div>

        <div className="lb-controls-row">
          <div className="date-navigator">
            <button
              type="button"
              className="icon-btn"
              onClick={() => shiftDate(mode === 'daily' ? -1 : -7)}
              title={mode === 'daily' ? 'Día anterior' : 'Semana anterior'}
            >
              <ChevronLeft size={18} />
            </button>

            <label className="date-input-wrap">
              <Calendar size={16} />
              <input
                type="date"
                className="date-input"
                value={selectedDate}
                max={todayKey}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
              />
            </label>

            <button
              type="button"
              className="icon-btn"
              onClick={() => shiftDate(mode === 'daily' ? 1 : 7)}
              disabled={selectedDate >= todayKey}
              title={mode === 'daily' ? 'Día siguiente' : 'Semana siguiente'}
            >
              <ChevronRight size={18} />
            </button>

            {selectedDate !== todayKey && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedDate(todayKey)}
              >
                Ir a Hoy
              </button>
            )}
          </div>

          <div className="lb-meta-right">
            {mode === 'daily' && selectedDayMeta && (
              <span className="pill pill-subtle">
                <Users size={14} /> {selectedDayMeta.totalGames}{' '}
                {selectedDayMeta.totalGames === 1 ? 'partida' : 'partidas'}
              </span>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void loadLeaderboard()}
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
              Actualizar
            </button>
          </div>
        </div>
      </div>

      <div className="leaderboard-body-grid">
        <div className="card leaderboard-table-card">
          {error && <div className="notice-banner notice-error">{error}</div>}

          {loading ? (
            <div className="empty-state">
              <RefreshCw size={28} className="spin" />
              <p>Cargando clasificación...</p>
            </div>
          ) : scores.length === 0 ? (
            <div className="empty-state">
              <Trophy size={36} />
              <h3>Sin partidas registradas</h3>
              <p>
                {mode === 'daily'
                  ? `Todavía nadie ha jugado el ${selectedDate}. ¡Sé el primero en liderar el Top 10 de este día!`
                  : 'No se registraron partidas durante esta semana.'}
              </p>
            </div>
          ) : (
            <>
              {/* Podium Top 3 */}
              <div className="podium-grid">
                {scores.slice(0, 3).map((entry, idx) => (
                  <div
                    key={entry.id}
                    className={`podium-card rank-${idx + 1}`}
                  >
                    <div className="podium-medal">
                      {idx === 0 ? <Crown size={22} /> : <Medal size={20} />}
                      <span>#{idx + 1}</span>
                    </div>
                    <strong className="podium-name">{entry.playerName}</strong>
                    <div className="podium-score">
                      {entry.correctCount}
                      <small>/26 aciertos</small>
                    </div>
                    <div className="podium-sub">
                      <span>{entry.wrongCount} fallos</span>
                      <span>·</span>
                      <span>{formatTimeMMSS(entry.timeUsedSeconds)}</span>
                    </div>
                    {mode === 'weekly' && (
                      <span className="podium-date-tag">{entry.dateKey}</span>
                    )}
                  </div>
                ))}
              </div>

              {/* Full Top 10 Table */}
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Entrenador</th>
                      <th>Aciertos</th>
                      <th>Fallos</th>
                      <th>Tiempo</th>
                      <th>{mode === 'weekly' ? 'Día jugado' : 'Hora'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scores.map((entry, idx) => (
                      <tr key={entry.id} className={idx < 3 ? `row-rank-${idx + 1}` : ''}>
                        <td>
                          <span className={`rank-badge rank-${idx + 1}`}>{idx + 1}</span>
                        </td>
                        <td className="cell-strong">{entry.playerName}</td>
                        <td>
                          <span className="badge badge-success">
                            {entry.correctCount} / 26
                          </span>
                        </td>
                        <td>
                          <span className="badge badge-danger">{entry.wrongCount}</span>
                        </td>
                        <td className="mono-cell">
                          <Clock size={13} /> {formatTimeMMSS(entry.timeUsedSeconds)}
                        </td>
                        <td className="mono-cell muted-cell">
                          {mode === 'weekly'
                            ? entry.dateKey
                            : new Intl.DateTimeFormat('es-ES', {
                                hour: '2-digit',
                                minute: '2-digit',
                              }).format(new Date(entry.playedAt))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="ranking-criteria">
                Criterio de desempate: Mayor cantidad de aciertos → Menor cantidad de
                fallos → Menor tiempo utilizado.
              </p>
            </>
          )}
        </div>

        {/* Sidebar of recorded days */}
        <aside className="card dates-sidebar-card">
          <h3 className="sidebar-title">
            <Calendar size={17} /> Días con partidas
          </h3>
          <p className="sidebar-hint">
            Selecciona una fecha para consultar su Top 10 histórico.
          </p>

          {availableDates.length === 0 ? (
            <p className="muted-text">Aún no hay días registrados.</p>
          ) : (
            <div className="dates-list">
              {availableDates.map((day) => {
                const isSelected = day.dateKey === selectedDate;
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    className={`date-chip ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => {
                      setSelectedDate(day.dateKey);
                      setMode('daily');
                    }}
                  >
                    <div className="date-chip-main">
                      <strong>
                        {day.dateKey === todayKey
                          ? `Hoy (${day.dateKey})`
                          : formatShortDateSpanish(day.dateKey)}
                      </strong>
                      <span className="date-chip-key">{day.dateKey}</span>
                    </div>
                    <div className="date-chip-stats">
                      <span className="chip-leader">
                        <Crown size={12} /> {day.topPlayer} ({day.topCorrect})
                      </span>
                      <span className="chip-games">{day.totalGames} jug.</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
