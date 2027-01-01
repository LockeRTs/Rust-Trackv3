import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import { Icon, type IconName } from "./icons";

type Profile = {
  id: string;
  username: string;
  role: string;
  is_admin: boolean | null;
  created_at: string | null;
};

type AccountProps = {
  user: User;
  onOpenAdmin?: () => void;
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

function AccountDetail({
  icon,
  label,
  value,
  mono = false,
}: {
  icon: IconName;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="account-detail">
      <span className="account-detail-icon" aria-hidden="true">
        <Icon name={icon} size={16} />
      </span>
      <div className="account-detail-text">
        <span>{label}</span>
        <strong className={mono ? "mono" : ""}>{value}</strong>
      </div>
    </div>
  );
}

export default function Account({ user, onOpenAdmin }: AccountProps) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  async function loadProfile() {
    setLoading(true);
    setError("");

    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, role, is_admin, created_at")
        .eq("id", user.id)
        .single();

      if (error) throw error;

      setProfile(data as Profile);
    } catch (err) {
      console.error("Ошибка загрузки профиля:", err);

      const message =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Неизвестная ошибка загрузки профиля";

      setError(message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  async function signOut() {
    if (signingOut) return;

    setSigningOut(true);
    setError("");

    const { error: signOutError } = await supabase.auth.signOut();

    if (signOutError) {
      setError(signOutError.message);
      setSigningOut(false);
    }
  }

  const metadataName =
    typeof user.user_metadata?.username === "string"
      ? user.user_metadata.username
      : "";

  const username =
    profile?.username ||
    metadataName ||
    user.email?.split("@")[0] ||
    "RUST TRACK";

  const isAdmin =
    profile?.role === "admin" || profile?.is_admin === true;

  const createdAt = profile?.created_at ?? user.created_at;

  return (
    <section className="page" aria-labelledby="account-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">RUST TRACK ACCOUNT</div>
          <h1 id="account-title">Личный кабинет</h1>
          <p>Подробная информация о твоём аккаунте.</p>
        </div>
        <div className="heading-icon" aria-hidden="true">
          <Icon name="user" size={26} />
        </div>
      </div>

      <div className="panel account-panel">
        <div className="account-user">
          <div className="account-avatar">
            {username.charAt(0).toUpperCase() || "R"}
          </div>
          <div>
            <h2>{username}</h2>
            <span>
              {loading
                ? "ЗАГРУЗКА..."
                : isAdmin
                  ? "АДМИНИСТРАТОР"
                  : "ПОЛЬЗОВАТЕЛЬ"}
            </span>
          </div>
        </div>

        {error && (
          <div className="auth-error account-error" role="alert">
            {error}
          </div>
        )}

        <div className="account-details">
          <AccountDetail
            icon="mail"
            label="Email"
            value={user.email || "—"}
          />
          <AccountDetail icon="user" label="Никнейм" value={username} />
          <AccountDetail
            icon="calendar"
            label="Дата создания аккаунта"
            value={formatDateTime(createdAt)}
          />
          <AccountDetail
            icon="history"
            label="Последний вход"
            value={formatDateTime(user.last_sign_in_at)}
          />
          <AccountDetail
            icon="shield"
            label="Роль"
            value={isAdmin ? "Администратор" : "Пользователь"}
          />
          <AccountDetail
            icon="check"
            label="Доступ к функциям"
            value="Полный доступ"
          />
          <AccountDetail
            icon="note"
            label="ID пользователя"
            value={user.id}
            mono
          />
        </div>

        <div className="account-note">
          Все функции RUST TRACK бесплатны для авторизованных пользователей.
        </div>

        <div className="account-actions">
          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              className="primary-button"
              onClick={onOpenAdmin}
            >
              <Icon name="shield" size={16} />
              Открыть админ-панель
            </button>
          )}

          <button
            type="button"
            className="logout-button account-logout"
            onClick={signOut}
            disabled={signingOut}
          >
            <Icon name="logout" size={16} />
            {signingOut ? "Выходим..." : "Выйти из аккаунта"}
          </button>
        </div>
      </div>
    </section>
  );
}
