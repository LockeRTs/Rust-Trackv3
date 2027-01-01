
import { useState } from "react";
import FestiveLogo from "./FestiveLogo";
import { supabase } from "./lib/supabase";
import "./App.css";

type AuthProps = {
  onAuthenticated: () => void;
  festive?: boolean;
};

export default function Auth({ onAuthenticated, festive = true }: AuthProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    setError("");
    setMessage("");

    if (!email.trim() || !password) {
      setError("Заполни email и пароль.");
      return;
    }

    if (mode === "register" && !username.trim()) {
      setError("Введи игровой никнейм.");
      return;
    }

    if (mode === "register" && password.length < 6) {
      setError("Пароль должен содержать минимум 6 символов.");
      return;
    }

    setLoading(true);

    try {
      if (mode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              username: username.trim(),
            },
          },
        });

        if (error) throw error;

        if (data.session) {
          onAuthenticated();
        } else {
          setMessage(
            "Регистрация прошла успешно! Проверь почту и подтверди email, затем войди в аккаунт."
          );
          setMode("login");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        onAuthenticated();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось выполнить операцию."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <FestiveLogo className="auth-logo" festive={festive} />

        <div className="eyebrow">RUST TRACK ACCOUNT</div>
        <h1>{mode === "login" ? "С возвращением" : "Создать аккаунт"}</h1>
        <p className="auth-description">
          {mode === "login"
            ? "Войди в свой аккаунт RUST TRACK."
            : "Зарегистрируйся, чтобы пользоваться RUST TRACK."}
        </p>

        <div className="auth-switch">
          <button
            className={mode === "login" ? "auth-active" : ""}
            onClick={() => {
              setMode("login");
              setError("");
              setMessage("");
            }}
          >
            Вход
          </button>

          <button
            className={mode === "register" ? "auth-active" : ""}
            onClick={() => {
              setMode("register");
              setError("");
              setMessage("");
            }}
          >
            Регистрация
          </button>
        </div>

        {mode === "register" && (
          <label className="auth-label">
            ИГРОВОЙ НИКНЕЙМ
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Твой никнейм"
              maxLength={32}
            />
          </label>
        )}

        <label className="auth-label">
          EMAIL
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="example@mail.com"
          />
        </label>

        <label className="auth-label">
          ПАРОЛЬ
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Минимум 6 символов"
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
            }}
          />
        </label>

        {error && <div className="auth-error">{error}</div>}
        {message && <div className="auth-message">{message}</div>}

        <button
          className="primary-button auth-submit"
          onClick={submit}
          disabled={loading}
        >
          {loading
            ? "Подожди..."
            : mode === "login"
              ? "ВОЙТИ В АККАУНТ"
              : "СОЗДАТЬ АККАУНТ"}
        </button>

        <div className="auth-footer">
          RUST TRACK © 2026
        </div>
      </div>
    </div>
  );
}
