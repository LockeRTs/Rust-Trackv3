
import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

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
};

export default function Account({ userId }: AccountProps) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [adminLoading, setAdminLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const isAdmin = profile?.role === "admin";

  async function loadUsers(query = "") {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, username, role, is_admin, is_premium, premium, premium_until")
      .ilike("username", `%${query.trim()}%`)
      .order("created_at", { ascending: false });

    if (error) throw error;
    setUsers((data ?? []) as Profile[]);
  }

 async function loadProfile() {
  setLoading(true);
  setError("");

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, username, role, is_admin, is_premium, premium, premium_until")
      .eq("id", userId)
      .single();

    if (error) throw error;

    setProfile(data as Profile);

    if (data.role === "admin") {
      await loadUsers();
    }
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
  }, [userId]);

  async function changePremium(user: Profile, enabled: boolean) {
    const action = enabled ? "выдать" : "отозвать";

    if (!window.confirm(`${action} Premium пользователю ${user.username}?`)) {
      return;
    }

    setAdminLoading(true);
    setMessage("");
    setError("");

    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          is_premium: enabled,
          premium: enabled,
          premium_until: null,
        })
        .eq("id", user.id);

      if (error) throw error;

      setMessage(
        enabled
          ? `Premium выдан пользователю ${user.username} бессрочно.`
          : `Premium отозван у пользователя ${user.username}.`
      );

      await loadUsers(search);
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось изменить Premium");
    } finally {
      setAdminLoading(false);
    }
  }

  if (loading) {
    return <section className="page"><p>Загрузка профиля...</p></section>;
  }

  if (!profile) {
    return <section className="page"><div className="auth-error">{error || "Профиль не найден."}</div></section>;
  }

  const hasPremium = profile.is_premium || profile.premium;

  return (
    <section className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">RUST TRACK ACCOUNT</div>
          <h1>Личный кабинет</h1>
          <p>Информация о твоём аккаунте.</p>
        </div>
        <div className="heading-icon">♙</div>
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
              : "Premium активен без ограничения срока"}
          </div>
        )}
      </div>

      {message && <div className="auth-message">{message}</div>}
      {error && <div className="auth-error">{error}</div>}

      {isAdmin && (
        <div className="admin-section">
          <div className="section-heading">
            <div>
              <h2>Управление Premium</h2>
              <span>Административная панель</span>
            </div>
            <span className="live-label">ADMIN</span>
          </div>

          <div className="panel">
            <label className="field-label">ПОИСК ПОЛЬЗОВАТЕЛЯ</label>

            <div className="search-row">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") loadUsers(search);
                }}
                placeholder="Введи никнейм..."
              />
              <button
                className="primary-button"
                onClick={() => loadUsers(search)}
                disabled={adminLoading}
              >
                Найти
              </button>
            </div>

            <div className="admin-user-list">
              {users.map((user) => {
                const active = user.is_premium || user.premium;

                return (
                  <div className="admin-user-card" key={user.id}>
                    <div className="admin-user-info">
                      <strong>{user.username}</strong>
                      <span>
                        {user.role === "admin" ? "Администратор" : "Пользователь"}
                        {" · "}
                        {active ? "PREMIUM" : "FREE"}
                      </span>
                    </div>

                    <button
                      className={active ? "premium-revoke" : "premium-grant"}
                      disabled={adminLoading || user.role === "admin"}
                      onClick={() => changePremium(user, !active)}
                    >
                      {user.role === "admin"
                        ? "АДМИН"
                        : active
                          ? "Забрать"
                          : "Выдать Premium"}
                    </button>
                  </div>
                );
              })}

              {users.length === 0 && (
                <p className="helper-text">Пользователи не найдены.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
