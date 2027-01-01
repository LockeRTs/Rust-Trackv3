import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import { Icon } from "./icons";

type Question = {
  id: string;
  message: string;
  answer: string | null;
  created_at: string;
  answered_at: string | null;
};

type QuestionsPageProps = {
  user: User;
  language: "ru" | "en";
};

const MAX_QUESTION_LENGTH = 2000;

function formatDateTime(value: string | null | undefined, language: "ru" | "en") {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString(language === "ru" ? "ru-RU" : "en-US", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function QuestionsPage({ user, language }: QuestionsPageProps) {
  const t = language === "ru";
  const [message, setMessage] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadQuestions() {
    setLoading(true);

    try {
      const { data, error: loadError } = await supabase
        .from("questions")
        .select("id, message, answer, created_at, answered_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (loadError) throw loadError;

      setQuestions((data ?? []) as Question[]);
    } catch (err) {
      console.error("Ошибка загрузки вопросов:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadQuestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  async function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const text = message.trim();

    setError("");
    setSuccess("");

    if (text.length < 10) {
      setError(
        t
          ? "Опиши вопрос подробнее — минимум 10 символов."
          : "Please describe your question in at least 10 characters."
      );
      return;
    }

    if (text.length > MAX_QUESTION_LENGTH) {
      setError(
        t
          ? `Вопрос не должен превышать ${MAX_QUESTION_LENGTH} символов.`
          : `Question must not exceed ${MAX_QUESTION_LENGTH} characters.`
      );
      return;
    }

    setSubmitting(true);

    try {
      const metadataName =
        typeof user.user_metadata?.username === "string"
          ? user.user_metadata.username
          : "";
      const username =
        metadataName || user.email?.split("@")[0] || "RUST TRACK";

      const { error: insertError } = await supabase.from("questions").insert({
        user_id: user.id,
        username,
        email: user.email ?? null,
        message: text,
      });

      if (insertError) throw insertError;

      setMessage("");
      setSuccess(
        t
          ? "Вопрос отправлен. Ответ появится здесь."
          : "Your question has been sent. The answer will appear here."
      );
      await loadQuestions();
    } catch (err) {
      console.error("Ошибка отправки вопроса:", err);
      setError(
        err instanceof Error
          ? err.message
          : t
            ? "Не удалось отправить вопрос. Попробуй ещё раз."
            : "Failed to send the question. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="page" aria-labelledby="questions-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">SUPPORT · RUST TRACK</div>
          <h1 id="questions-title">
            {t ? "Задать вопрос" : "Ask a question"}
          </h1>
          <p>
            {t
              ? "Напиши вопрос автору RUST TRACK — ответ появится в этом разделе."
              : "Send a question to the RUST TRACK author — the answer will appear here."}
          </p>
        </div>

        <div className="heading-icon" aria-hidden="true">
          <Icon name="message" size={26} />
        </div>
      </div>

      <form className="panel question-form" onSubmit={submitQuestion}>
        <label className="field-label" htmlFor="question-message">
          {t ? "ТВОЙ ВОПРОС" : "YOUR QUESTION"}
        </label>

        <textarea
          id="question-message"
          className="tool-input question-textarea"
          rows={5}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={
            t
              ? "Например: как настроить щит базы или когда выйдет следующее обновление?"
              : "For example: how do I set up Base Shield or when is the next update?"
          }
          maxLength={MAX_QUESTION_LENGTH}
          disabled={submitting}
        />

        <div className="question-form-footer">
          <span className="question-counter">
            {message.length} / {MAX_QUESTION_LENGTH}
          </span>

          <button
            type="submit"
            className="primary-button"
            disabled={submitting}
          >
            <Icon name="send" size={15} />
            {submitting
              ? t
                ? "Отправляем..."
                : "Sending..."
              : t
                ? "Отправить вопрос"
                : "Send question"}
          </button>
        </div>

        {error && (
          <div className="auth-error question-message" role="alert">
            {error}
          </div>
        )}

        {success && (
          <div className="auth-message question-message" role="status">
            {success}
          </div>
        )}
      </form>

      <div className="section-heading">
        <div>
          <h2>{t ? "Мои вопросы" : "My questions"}</h2>
          <span>
            {t
              ? `${questions.length} вопросов`
              : `${questions.length} questions`}
          </span>
        </div>

        <button
          type="button"
          className="ghost-button small-button"
          onClick={loadQuestions}
          disabled={loading}
        >
          <Icon name="refresh" size={14} />
          {t ? "Обновить" : "Refresh"}
        </button>
      </div>

      {loading ? (
        <div className="panel admin-state" role="status">
          <Icon name="message" size={26} />
          <span>{t ? "Загрузка вопросов..." : "Loading questions..."}</span>
        </div>
      ) : questions.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon" aria-hidden="true">
            <Icon name="message" size={30} />
          </div>
          <h3>{t ? "Вопросов пока нет" : "No questions yet"}</h3>
          <p>
            {t
              ? "Задай первый вопрос в форме выше — ответ появится здесь."
              : "Ask your first question above — the answer will appear here."}
          </p>
        </div>
      ) : (
        <div className="question-list">
          {questions.map((question) => (
            <article className="panel question-card" key={question.id}>
              <div className="question-card-head">
                <span>
                  {formatDateTime(question.created_at, language)}
                </span>
                <span
                  className={`question-status ${
                    question.answer ? "question-status-answered" : ""
                  }`}
                >
                  {question.answer
                    ? t
                      ? "Есть ответ"
                      : "Answered"
                    : t
                      ? "Ожидает ответа"
                      : "Pending"}
                </span>
              </div>

              <p className="question-text">{question.message}</p>

              {question.answer && (
                <div className="question-answer">
                  <span className="question-answer-label">
                    <Icon name="message" size={14} />
                    {t ? "Ответ автора" : "Author's answer"}
                  </span>
                  <p>{question.answer}</p>
                  {question.answered_at && (
                    <small>
                      {formatDateTime(question.answered_at, language)}
                    </small>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
