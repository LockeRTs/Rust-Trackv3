import { useEffect, useMemo, useState, type FormEvent } from "react";
import { supabase } from "./lib/supabase";
import { Icon } from "./icons";

type AdminQuestion = {
  id: string;
  user_id: string;
  username: string | null;
  email: string | null;
  message: string;
  answer: string | null;
  created_at: string;
  answered_at: string | null;
  answered_by: string | null;
};

type QuestionFilter = "open" | "all" | "answered";

type AdminQuestionsProps = {
  userId: string;
};

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminQuestions({ userId }: AdminQuestionsProps) {
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<QuestionFilter>("open");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  async function loadQuestions(silent = false) {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const { data, error: loadError } = await supabase
        .from("questions")
        .select(
          "id, user_id, username, email, message, answer, created_at, answered_at, answered_by"
        )
        .order("created_at", { ascending: false });

      if (loadError) throw loadError;

      setQuestions((data ?? []) as AdminQuestion[]);
    } catch (err) {
      console.error("Ошибка загрузки вопросов:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось загрузить вопросы пользователей."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadQuestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveAnswer(
    event: FormEvent<HTMLFormElement>,
    question: AdminQuestion
  ) {
    event.preventDefault();

    const answer = (
      drafts[question.id] ?? question.answer ?? ""
    ).trim();

    if (!answer) {
      setError("Введите текст ответа.");
      return;
    }

    setError("");
    setSavingId(question.id);
    setSavedId(null);

    try {
      const answeredAt = new Date().toISOString();

      const { error: updateError } = await supabase
        .from("questions")
        .update({
          answer,
          answered_at: answeredAt,
          answered_by: userId,
        })
        .eq("id", question.id);

      if (updateError) throw updateError;

      setQuestions((prev) =>
        prev.map((item) =>
          item.id === question.id
            ? {
                ...item,
                answer,
                answered_at: answeredAt,
                answered_by: userId,
              }
            : item
        )
      );

      setDrafts((prev) => ({ ...prev, [question.id]: answer }));
      setSavedId(question.id);
      window.setTimeout(() => {
        setSavedId((current) => (current === question.id ? null : current));
      }, 2200);
    } catch (err) {
      console.error("Ошибка сохранения ответа:", err);
      setError(
        err instanceof Error ? err.message : "Не удалось сохранить ответ."
      );
    } finally {
      setSavingId(null);
    }
  }

  const stats = useMemo(() => {
    const answered = questions.filter((item) => !!item.answer).length;
    return {
      total: questions.length,
      answered,
      open: questions.length - answered,
    };
  }, [questions]);

  const visibleQuestions = useMemo(() => {
    switch (filter) {
      case "open":
        return questions.filter((item) => !item.answer);
      case "answered":
        return questions.filter((item) => !!item.answer);
      default:
        return questions;
    }
  }, [questions, filter]);

  const filterChips: {
    id: QuestionFilter;
    label: string;
    count: number;
  }[] = [
    { id: "open", label: "Без ответа", count: stats.open },
    { id: "all", label: "Все", count: stats.total },
    { id: "answered", label: "Отвеченные", count: stats.answered },
  ];

  return (
    <div className="admin-questions">
      <div className="admin-stats">
        <div className="stat-card">
          <span className="stat-icon" aria-hidden="true">
            <Icon name="message" size={19} />
          </span>
          <div>
            <span>Всего вопросов</span>
            <strong className="num">{stats.total}</strong>
          </div>
        </div>

        <div className="stat-card">
          <span className="stat-icon" aria-hidden="true">
            <Icon name="info" size={19} />
          </span>
          <div>
            <span>Без ответа</span>
            <strong className="num">{stats.open}</strong>
          </div>
        </div>

        <div className="stat-card">
          <span className="stat-icon" aria-hidden="true">
            <Icon name="check" size={19} />
          </span>
          <div>
            <span>Отвечено</span>
            <strong className="num">{stats.answered}</strong>
          </div>
        </div>
      </div>

      {error && (
        <div className="auth-error admin-flash" role="alert">
          {error}
        </div>
      )}

      <div className="panel admin-toolbar">
        <div className="admin-toolbar-head">
          <div className="admin-toolbar-title">
            <Icon name="message" size={18} />
            <h2>Вопросы пользователей</h2>
            <span className="admin-count num">{questions.length}</span>
          </div>

          <button
            type="button"
            className="secondary-button"
            onClick={() => loadQuestions(true)}
            disabled={refreshing}
          >
            <Icon name="refresh" size={15} />
            {refreshing ? "Обновление..." : "Обновить"}
          </button>
        </div>

        <div
          className="filter-chips"
          role="group"
          aria-label="Фильтр вопросов"
        >
          {filterChips.map((chip) => (
            <button
              type="button"
              key={chip.id}
              className={`filter-chip ${filter === chip.id ? "active" : ""}`}
              aria-pressed={filter === chip.id}
              onClick={() => setFilter(chip.id)}
            >
              {chip.label}
              <span className="num">{chip.count}</span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="panel admin-state" role="status">
          <Icon name="message" size={28} />
          <span>Загрузка вопросов...</span>
        </div>
      ) : visibleQuestions.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon" aria-hidden="true">
            <Icon name="message" size={30} />
          </div>
          <h3>Вопросов не найдено</h3>
          <p>
            {filter === "open"
              ? "Все вопросы уже отвечены."
              : "В этой категории пока нет вопросов."}
          </p>
        </div>
      ) : (
        <div className="admin-question-list">
          {visibleQuestions.map((question) => {
            const draft = drafts[question.id] ?? question.answer ?? "";
            const saving = savingId === question.id;
            const saved = savedId === question.id;

            return (
              <article className="panel admin-question-card" key={question.id}>
                <div className="admin-question-head">
                  <div className="admin-question-author">
                    <div className="admin-user-avatar" aria-hidden="true">
                      {(question.username || "R").charAt(0).toUpperCase()}
                    </div>
                    <div className="admin-question-meta">
                      <strong>{question.username || "Без имени"}</strong>
                      <span>
                        {question.email || "Email не указан"} ·{" "}
                        {formatDateTime(question.created_at)}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`badge ${
                      question.answer ? "badge-answered" : "badge-open"
                    }`}
                  >
                    {question.answer ? "Отвечен" : "Новый"}
                  </span>
                </div>

                <p className="admin-question-text">{question.message}</p>

                {question.answer && (
                  <div className="admin-question-answer-preview">
                    <span>Ответ пользователю</span>
                    <p>{question.answer}</p>
                    <small>
                      {formatDateTime(question.answered_at)}
                    </small>
                  </div>
                )}

                <form
                  className="admin-answer-form"
                  onSubmit={(event) => saveAnswer(event, question)}
                >
                  <label
                    className="field-label"
                    htmlFor={`answer-${question.id}`}
                  >
                    {question.answer ? "ИЗМЕНИТЬ ОТВЕТ" : "ОТВЕТИТЬ НА ВОПРОС"}
                  </label>

                  <textarea
                    id={`answer-${question.id}`}
                    className="tool-input"
                    rows={3}
                    value={draft}
                    onChange={(event) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [question.id]: event.target.value,
                      }))
                    }
                    placeholder="Напиши ответ пользователю..."
                    maxLength={4000}
                    disabled={saving}
                  />

                  <div className="admin-answer-actions">
                    <button
                      type="submit"
                      className="primary-button small-button"
                      disabled={saving || !draft.trim()}
                    >
                      <Icon name="send" size={14} />
                      {saving
                        ? "Отправка..."
                        : question.answer
                          ? "Обновить ответ"
                          : "Ответить"}
                    </button>

                    {saved && (
                      <span className="admin-answer-saved">
                        <Icon name="check" size={14} />
                        Ответ сохранён
                      </span>
                    )}
                  </div>
                </form>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
