import type { RoscoSlot } from '../types';
import { formatTimeMMSS } from '../utils/gameUtils';

interface RoscoWheelProps {
  slots: RoscoSlot[];
  activeIndex: number;
  timeRemaining: number;
  phase: 'idle' | 'playing' | 'finished';
  correctCount: number;
  wrongCount: number;
  lastFeedback: {
    type: 'correct' | 'wrong' | 'passed';
    message: string;
  } | null;
}

export function RoscoWheel({
  slots,
  activeIndex,
  timeRemaining,
  phase,
  correctCount,
  wrongCount,
  lastFeedback,
}: RoscoWheelProps) {
  const total = slots.length;
  const radiusPercent = 43; // percentage of wheel container width/height
  const activeSlot = activeIndex >= 0 ? slots[activeIndex] : null;
  const isUrgent = phase === 'playing' && timeRemaining <= 20;

  return (
    <div className="rosco-wrapper">
      <div className={`rosco-circle ${phase === 'playing' ? 'is-playing' : ''}`}>
        {/* Decorative Pokéball-inspired inner ring */}
        <div className="rosco-inner-halo" aria-hidden="true" />

        {/* 26 Letters around the circle */}
        {slots.map((slot, idx) => {
          const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
          const x = 50 + radiusPercent * Math.cos(angle);
          const y = 50 + radiusPercent * Math.sin(angle);
          const isActive = phase === 'playing' && idx === activeIndex;
          const isMissing = !slot.question;

          const statusClass = isMissing ? 'status-missing' : `status-${slot.status}`;

          return (
            <div
              key={slot.letter}
              className={`rosco-letter ${statusClass} ${isActive ? 'is-active' : ''}`}
              style={{
                left: `${x}%`,
                top: `${y}%`,
              }}
              title={
                isMissing
                  ? `Letra ${slot.letter}: sin pregunta asignada`
                  : `Letra ${slot.letter}`
              }
            >
              <span>{slot.letter}</span>
            </div>
          );
        })}

        {/* Center display */}
        <div className="rosco-center">
          {phase === 'idle' && (
            <div className="rosco-center-idle">
              <div className="pokeball-emblem" aria-hidden="true">
                <div className="pokeball-top" />
                <div className="pokeball-band" />
                <div className="pokeball-button" />
              </div>
              <p className="rosco-center-title">ROSCO POKÉMON</p>
              <p className="rosco-center-sub">26 Letras · 3 Minutos</p>
            </div>
          )}

          {phase === 'playing' && (
            <div className="rosco-center-playing">
              <div className={`rosco-timer ${isUrgent ? 'is-urgent' : ''}`}>
                {formatTimeMMSS(timeRemaining)}
              </div>

              {activeSlot && (
                <div className="rosco-active-badge">
                  <span className="rosco-active-letter">{activeSlot.letter}</span>
                  <span className="rosco-active-mode">
                    {activeSlot.question?.matchType === 'contains'
                      ? `Contiene la ${activeSlot.letter}`
                      : `Empieza por ${activeSlot.letter}`}
                  </span>
                </div>
              )}

              <div className="rosco-mini-stats">
                <span className="mini-stat correct">✓ {correctCount}</span>
                <span className="mini-stat wrong">✕ {wrongCount}</span>
              </div>

              {lastFeedback && (
                <div className={`rosco-feedback fb-${lastFeedback.type}`}>
                  {lastFeedback.message}
                </div>
              )}
            </div>
          )}

          {phase === 'finished' && (
            <div className="rosco-center-finished">
              <span className="finished-label">RESULTADO FINAL</span>
              <div className="finished-score">
                {correctCount}
                <small>/26</small>
              </div>
              <div className="rosco-mini-stats">
                <span className="mini-stat correct">✓ {correctCount}</span>
                <span className="mini-stat wrong">✕ {wrongCount}</span>
              </div>
              <span className="finished-time">
                Tiempo restante: {formatTimeMMSS(timeRemaining)}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
