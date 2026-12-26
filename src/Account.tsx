import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { Icon } from "./icons";

type Profile = {
  id: string;
  username: string;
  role: string;
  is_admin: boolean | null;
  is_premium: boolean;
  premium: boolean;
  premium_until: string | null;
};

type AccountProps = {
  userId: string;
  onOpenAdmin?: () => void;
};

export default function Account({ userId, onOpenAdmin }: AccountProps) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadProfile() {
    setLoading(true);
    setError("");

    try {
      const { data, error } = await supabase
        .from("profiles")
        .select(
          "id, username, role, is_admin, is_premium, premium, premium_until"
        )
        .eq("id", userId)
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
  }, [userId]);

  if (loading) {
    return (
      <section className="page" aria-busy="true">
        <div className="panel admin-state" role="status">
          <span>Загрузка профиля...</span>
        </div>
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="page">
        <div className="auth-error">{error || "Профиль не найден."}</div>
      </section>
    );
  }

  const isAdmin = profile.role === "admin" || profile.is_admin === true;
  const hasPremium = profile.is_premium || profile.premium || isAdmin;

  return (
    <section className="page" aria-labelledby="account-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">RUST TRACK ACCOUNT</div>
          <h1 id="account-title">Личный кабинет</h1>
          <p>Информация о твоём аккаунте.</p>
        </div>
        <div className="heading-icon" aria-hidden="true">
          <Icon name="user" size={26} />
        </div>
      </div>

      <div className="panel account-panel">
        <div className="account-user">
          <div className="account-avatar">
            {profile.username?.charAt(0).toUpperCase() || "R"}
          </div>
          <div>
            <h2>{profile.username}</h2>
            <span>{isAdmin ? "АДМИНИСТРАТОР" : "ПОЛЬЗОВАТЕЛЬ"}</span>
          </div>
        </div>

        <div className="account-status">
          <span>Статус аккаунта</span>
          <strong>{hasPremium ? "PREMIUM" : "FREE"}</strong>
        </div>

        {hasPremium && (
          <div className="premium-description">
            {profile.premium_until
              ? `Premium до ${new Date(profile.premium_until).toLocaleDateString("ru-RU")}`
              : isAdmin
                ? "Полный доступ администратора"
                : "Premium активен без ограничения срока"}
          </div>
        )}

        {isAdmin && onOpenAdmin && (
          <div className="account-actions">
            <button
              type="button"
              className="primary-button"
              onClick={onOpenAdmin}
            >
              <Icon name="shield" size={16} />
              Открыть админ-панель
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
