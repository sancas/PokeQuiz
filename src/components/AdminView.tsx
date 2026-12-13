import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Database,
  Edit3,
  Lock,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALPHABET,
  QUESTION_CATEGORIES,
  type Difficulty,
  type Letter,
  type MatchType,
  type Question,
  type QuestionCategory,
  type QuestionInput,
} from '../types';
import { isFirebaseConfigured } from '../lib/firebase';
import {
  loginAdmin,
  logoutAdmin,
  subscribeAdminAuth,
  type AdminUser,
} from '../services/authService';
import {
  createQuestion,
  deleteQuestion,
  seedDefaultQuestions,
  updateQuestion,
} from '../services/questionsService';
import { normalizeAnswer } from '../utils/gameUtils';
import { formatFirestoreError } from '../utils/firebaseError';

interface AdminViewProps {
  questions: Question[];
  onQuestionsChanged: () => Promise<void>;
}

const EMPTY_FORM: QuestionInput = {
  letter: 'A',
  matchType: 'starts',
  clue: '',
  answer: '',
  acceptedAnswers: [],
  category: 'Pokémon',
  difficulty: 'easy',
  active: true,
};

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo o contraseña incorrectos.';
    case 'auth/invalid-email':
      return 'El formato del correo electrónico no es válido.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos fallidos. Espera un momento e inténtalo de nuevo.';
    default:
      return 'No se pudo iniciar sesión. Revisa tu configuración de Firebase Auth.';
  }
}

export function AdminView({ questions, onQuestionsChanged }: AdminViewProps) {
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);

  // Login form state
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState<boolean>(false);

  // Filter state
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [letterFilter, setLetterFilter] = useState<Letter | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<QuestionCategory | 'ALL'>('ALL');

  // CRUD Modal / Form state
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<QuestionInput>(EMPTY_FORM);
  const [acceptedText, setAcceptedText] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  // Action feedback
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [seeding, setSeeding] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeAdminAuth((user) => {
      setAdminUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const letterCounts = useMemo(() => {
    const counts = new Map<Letter, { total: number; active: number }>();
    for (const l of ALPHABET) {
      counts.set(l, { total: 0, active: 0 });
    }
    for (const q of questions) {
      const entry = counts.get(q.letter);
      if (entry) {
        entry.total += 1;
        if (q.active) entry.active += 1;
      }
    }
    return counts;
  }, [questions]);

  const coveredLettersCount = useMemo(() => {
    let count = 0;
    for (const l of ALPHABET) {
      if ((letterCounts.get(l)?.active ?? 0) > 0) count += 1;
    }
    return count;
  }, [letterCounts]);

  const filteredQuestions = useMemo(() => {
    const needle = normalizeAnswer(searchTerm);
    return questions.filter((q) => {
      if (letterFilter !== 'ALL' && q.letter !== letterFilter) return false;
      if (categoryFilter !== 'ALL' && q.category !== categoryFilter) return false;
      if (needle) {
        const hay = normalizeAnswer(
          `${q.letter} ${q.answer} ${q.clue} ${q.category} ${q.acceptedAnswers.join(' ')}`,
        );
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [questions, letterFilter, categoryFilter, searchTerm]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const user = await loginAdmin(email, password);
      setAdminUser(user);
      setPassword('');
    } catch (err) {
      setLoginError(formatAuthError(err));
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutAdmin();
    setAdminUser(null);
  };

  const openCreateForm = (presetLetter?: Letter) => {
    setEditingId(null);
    setFormData({
      ...EMPTY_FORM,
      letter: presetLetter ?? (letterFilter !== 'ALL' ? letterFilter : 'A'),
    });
    setAcceptedText('');
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (q: Question) => {
    setEditingId(q.id);
    setFormData({
      letter: q.letter,
      matchType: q.matchType,
      clue: q.clue,
      answer: q.answer,
      acceptedAnswers: q.acceptedAnswers,
      category: q.category,
      difficulty: q.difficulty,
      active: q.active,
    });
    setAcceptedText(q.acceptedAnswers.join(', '));
    setFormError(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setFormError(null);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const clue = formData.clue.trim();
    const answer = formData.answer.trim();
    if (clue.length < 6) {
      setFormError('La pista / definición debe tener al menos 6 caracteres.');
      return;
    }
    if (!answer) {
      setFormError('Debes ingresar la respuesta correcta.');
      return;
    }

    const normAnswer = normalizeAnswer(answer);
    const normLetter = formData.letter.toLowerCase();
    if (formData.matchType === 'starts' && !normAnswer.startsWith(normLetter)) {
      setFormError(
        `La respuesta "${answer}" no empieza por la letra "${formData.letter}". Cambia la letra o selecciona "Contiene la letra".`,
      );
      return;
    }
    if (formData.matchType === 'contains' && !normAnswer.includes(normLetter)) {
      setFormError(
        `La respuesta "${answer}" no contiene la letra "${formData.letter}".`,
      );
      return;
    }

    const acceptedAnswers = acceptedText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: QuestionInput = {
      ...formData,
      clue,
      answer,
      acceptedAnswers,
    };

    setSaving(true);
    try {
      if (editingId) {
        await updateQuestion(editingId, payload);
        setStatusMessage({
          type: 'success',
          text: `Pregunta "${answer}" (${payload.letter}) actualizada correctamente.`,
        });
      } else {
        await createQuestion(payload);
        setStatusMessage({
          type: 'success',
          text: `Pregunta "${answer}" (${payload.letter}) creada y guardada.`,
        });
      }
      await onQuestionsChanged();
      closeForm();
    } catch (err) {
      console.error('Error guardando pregunta:', err);
      setFormError(formatFirestoreError(err, 'No se pudo guardar en Firebase.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (q: Question) => {
    try {
      await updateQuestion(q.id, {
        letter: q.letter,
        matchType: q.matchType,
        clue: q.clue,
        answer: q.answer,
        acceptedAnswers: q.acceptedAnswers,
        category: q.category,
        difficulty: q.difficulty,
        active: !q.active,
      });
      await onQuestionsChanged();
    } catch (err) {
      console.error('Error actualizando estado:', err);
      setStatusMessage({
        type: 'error',
        text: 'No se pudo cambiar el estado de la pregunta.',
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteQuestion(id);
      setConfirmDeleteId(null);
      setStatusMessage({
        type: 'info',
        text: 'Pregunta eliminada del banco de datos.',
      });
      await onQuestionsChanged();
    } catch (err) {
      console.error('Error eliminando pregunta:', err);
      setStatusMessage({
        type: 'error',
        text: 'No se pudo eliminar la pregunta.',
      });
    }
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    setStatusMessage(null);
    try {
      const addedCount = await seedDefaultQuestions();
      await onQuestionsChanged();
      setStatusMessage({
        type: 'success',
        text:
          addedCount > 0
            ? `Se cargaron ${addedCount} preguntas iniciales de Pokémon (A–Z).`
            : 'Todas las preguntas de ejemplo ya estaban cargadas en la base de datos.',
      });
    } catch (err) {
      console.error('Error sembrando preguntas:', err);
      setStatusMessage({
        type: 'error',
        text: formatFirestoreError(
          err,
          'No se pudieron cargar las preguntas iniciales.',
        ),
      });
    } finally {
      setSeeding(false);
    }
  };

  if (!authReady) {
    return (
      <div className="card empty-state">
        <p>Verificando sesión administrativa...</p>
      </div>
    );
  }

  // Protected Login Gate
  if (!adminUser) {
    return (
      <section className="admin-auth-wrap">
        <div className="card auth-card">
          <div className="auth-icon-badge">
            <Lock size={28} />
          </div>
          <h1 className="section-title">Panel Administrativo</h1>
          <p className="section-subtitle">
            {isFirebaseConfigured
              ? 'Inicia sesión con tu cuenta de administrador de Firebase Authentication para gestionar las preguntas del Rosco.'
              : 'Modo Demo Local activo: conecta tus credenciales de Firebase en .env para activar Firebase Authentication real.'}
          </p>

          <form className="auth-form" onSubmit={handleLogin}>
            <div className="form-group">
              <label className="field-label" htmlFor="admin-email">
                Correo electrónico
              </label>
              <input
                id="admin-email"
                type="email"
                className="text-input"
                placeholder="admin@pokequiz.com"
                required={isFirebaseConfigured}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="field-label" htmlFor="admin-password">
                Contraseña
              </label>
              <input
                id="admin-password"
                type="password"
                className="text-input"
                placeholder="••••••••"
                required={isFirebaseConfigured}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {loginError && (
              <div className="notice-banner notice-error">{loginError}</div>
            )}

            <button
              type="submit"
              className="btn btn-primary btn-lg btn-block"
              disabled={loggingIn}
            >
              <ShieldCheck size={18} />
              {loggingIn
                ? 'Iniciando sesión...'
                : isFirebaseConfigured
                  ? 'Ingresar al Panel Admin'
                  : 'Ingresar en Modo Demo'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="admin-layout">
      {/* Header */}
      <div className="card admin-header-card">
        <div className="admin-header-top">
          <div>
            <span className="pill pill-accent">
              <ShieldCheck size={14} /> Administrador · {adminUser.email}
            </span>
            <h1 className="section-title">Gestión de Preguntas (CRUD)</h1>
            <p className="section-subtitle">
              Cobertura del Rosco: <strong>{coveredLettersCount} / 26 letras</strong> ·{' '}
              {questions.length} preguntas totales en{' '}
              {isFirebaseConfigured ? 'Cloud Firestore' : 'Modo Demo Local'}
            </p>
          </div>

          <div className="admin-header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleSeedDefaults}
              disabled={seeding}
            >
              <Sparkles size={16} />
              {seeding ? 'Cargando...' : 'Cargar preguntas base (A–Z)'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openCreateForm()}
            >
              <Plus size={18} /> Nueva Pregunta
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleLogout}
              title="Cerrar sesión"
            >
              <LogOut size={16} /> Salir
            </button>
          </div>
        </div>

        {/* Rosco Coverage A-Z */}
        <div className="coverage-strip">
          <button
            type="button"
            className={`cov-letter cov-all ${letterFilter === 'ALL' ? 'is-selected' : ''}`}
            onClick={() => setLetterFilter('ALL')}
          >
            <span>Todas</span>
            <small>{questions.length}</small>
          </button>
          {ALPHABET.map((letter) => {
            const count = letterCounts.get(letter)?.active ?? 0;
            const isSelected = letterFilter === letter;
            return (
              <button
                key={letter}
                type="button"
                className={`cov-letter ${count > 0 ? 'has-questions' : 'is-empty'} ${
                  isSelected ? 'is-selected' : ''
                }`}
                onClick={() =>
                  setLetterFilter((prev) => (prev === letter ? 'ALL' : letter))
                }
                title={`Letra ${letter}: ${count} pregunta(s) activa(s)`}
              >
                <span>{letter}</span>
                <small>{count}</small>
              </button>
            );
          })}
        </div>
      </div>

      {statusMessage && (
        <div className={`notice-banner notice-${statusMessage.type}`}>
          <span>{statusMessage.text}</span>
          <button
            type="button"
            className="icon-btn-sm"
            onClick={() => setStatusMessage(null)}
            aria-label="Cerrar aviso"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="card admin-table-card">
        <div className="admin-filters-bar">
          <div className="search-input-wrap">
            <Search size={16} />
            <input
              type="text"
              className="search-input"
              placeholder="Buscar por respuesta, pista o categoría..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <select
            className="select-input"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as QuestionCategory | 'ALL')
            }
          >
            <option value="ALL">Todas las categorías</option>
            {QUESTION_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          {letterFilter !== 'ALL' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openCreateForm(letterFilter)}
            >
              <Plus size={14} /> Agregar para la "{letterFilter}"
            </button>
          )}
        </div>

        {filteredQuestions.length === 0 ? (
          <div className="empty-state">
            <Database size={34} />
            <h3>No se encontraron preguntas</h3>
            <p>
              Crea una nueva pregunta o utiliza el botón "Cargar preguntas base (A–Z)"
              para llenar el rosco inicial.
            </p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table admin-table">
              <thead>
                <tr>
                  <th>Letra</th>
                  <th>Respuesta</th>
                  <th>Definición / Pista</th>
                  <th>Categoría</th>
                  <th>Estado</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredQuestions.map((q) => (
                  <tr key={q.id} className={!q.active ? 'row-inactive' : ''}>
                    <td>
                      <div className="admin-letter-cell">
                        <span className="admin-letter-badge">{q.letter}</span>
                        <span className="match-type-tag">
                          {q.matchType === 'contains' ? 'Contiene' : 'Empieza'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <strong className="cell-strong">{q.answer}</strong>
                      {q.acceptedAnswers.length > 0 && (
                        <div className="alt-answers">
                          Alt: {q.acceptedAnswers.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="clue-cell">{q.clue}</td>
                    <td>
                      <span className="pill pill-subtle">{q.category}</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`status-toggle ${q.active ? 'is-on' : 'is-off'}`}
                        onClick={() => void handleToggleActive(q)}
                      >
                        {q.active ? 'Activa' : 'Inactiva'}
                      </button>
                    </td>
                    <td className="text-right">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => openEditForm(q)}
                          title="Editar pregunta"
                        >
                          <Edit3 size={16} />
                        </button>

                        {confirmDeleteId === q.id ? (
                          <div className="confirm-delete-group">
                            <button
                              type="button"
                              className="btn btn-danger btn-xs"
                              onClick={() => void handleDelete(q.id)}
                            >
                              <Check size={13} /> Borrar
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="icon-btn icon-btn-danger"
                            onClick={() => setConfirmDeleteId(q.id)}
                            title="Eliminar pregunta"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {isFormOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={closeForm}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingId ? 'Editar Pregunta' : 'Nueva Pregunta del Rosco'}</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={closeForm}
                aria-label="Cerrar modal"
              >
                <X size={18} />
              </button>
            </div>

            <form className="modal-form" onSubmit={handleSaveQuestion}>
              <div className="form-row-2">
                <div className="form-group">
                  <label className="field-label" htmlFor="q-letter">
                    Letra del Rosco
                  </label>
                  <select
                    id="q-letter"
                    className="select-input"
                    value={formData.letter}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        letter: e.target.value as Letter,
                      }))
                    }
                  >
                    {ALPHABET.map((l) => (
                      <option key={l} value={l}>
                        Letra {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="field-label" htmlFor="q-matchType">
                    Condición de la letra
                  </label>
                  <select
                    id="q-matchType"
                    className="select-input"
                    value={formData.matchType}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        matchType: e.target.value as MatchType,
                      }))
                    }
                  >
                    <option value="starts">Empieza por la letra</option>
                    <option value="contains">Contiene la letra</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="field-label" htmlFor="q-answer">
                  Respuesta principal
                </label>
                <input
                  id="q-answer"
                  type="text"
                  className="text-input"
                  placeholder="Ej. Pikachu"
                  required
                  value={formData.answer}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, answer: e.target.value }))
                  }
                />
              </div>

              <div className="form-group">
                <label className="field-label" htmlFor="q-accepted">
                  Respuestas alternativas aceptadas (separadas por coma, opcional)
                </label>
                <input
                  id="q-accepted"
                  type="text"
                  className="text-input"
                  placeholder="Ej. Poké Ball, Poke Ball, Pokebola"
                  value={acceptedText}
                  onChange={(e) => setAcceptedText(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="field-label" htmlFor="q-clue">
                  Definición / Pista
                </label>
                <textarea
                  id="q-clue"
                  className="textarea-input"
                  rows={3}
                  placeholder="Describe el Pokémon, ataque, región u objeto sin revelar el nombre..."
                  required
                  value={formData.clue}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, clue: e.target.value }))
                  }
                />
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label className="field-label" htmlFor="q-category">
                    Categoría
                  </label>
                  <select
                    id="q-category"
                    className="select-input"
                    value={formData.category}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        category: e.target.value as QuestionCategory,
                      }))
                    }
                  >
                    {QUESTION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="field-label" htmlFor="q-difficulty">
                    Dificultad
                  </label>
                  <select
                    id="q-difficulty"
                    className="select-input"
                    value={formData.difficulty}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        difficulty: e.target.value as Difficulty,
                      }))
                    }
                  >
                    <option value="easy">Fácil</option>
                    <option value="medium">Media</option>
                    <option value="hard">Difícil</option>
                  </select>
                </div>
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={formData.active}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, active: e.target.checked }))
                  }
                />
                <span>Pregunta activa (disponible para salir en el Rosco)</span>
              </label>

              {formError && (
                <div className="notice-banner notice-error">{formError}</div>
              )}

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={closeForm}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving}
                >
                  {saving
                    ? 'Guardando...'
                    : editingId
                      ? 'Guardar cambios'
                      : 'Crear pregunta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
