import { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase";
import { Icon } from "./icons";

type AdminProfile = {
  id: string;
  username: string;
  role: string;
  is_admin: boolean | null;
  is_premium: boolean;
  premium: boolean;
  premium_until: string | null;
  created_at: string | null;
};

type Filter = "all" | "premium" | "free" | "admins";

type AdminPanelProps = {
  userId: string;
};

const profileFields =
  "id, username, role, is_admin, is_premium, premium, premium_until, created_at";

function isAdminProfile(user: AdminProfile) {
  return user.role === "admin" || user.is_admin === true;
}

function hasPremiumAccess(user: AdminProfile) {
  return user.is_premium || user.premium || isAdminProfile(user);
}

function formatDate(value: string | null) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  return date.toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export default function AdminPanel({ userId }: AdminPanelProps) {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [users, setUsers] = useState<AdminProfile[]>([]);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadUsers(query: string, silent = false) {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const { data: me, error: meError } = await supabase
        .from("profiles")
        .select(profileFields)
        .eq("id", userId)
        .single();

      if (meError) throw meError;

      const admin = isAdminProfile(me as AdminProfile);
      setIsAdmin(admin);

      if (!admin) {
        setUsers([]);
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select(profileFields)
        .ilike("username", `%${query.trim()}%`)
        .order("created_at", { ascending: false });

      if (error) throw error;

      setUsers((data ?? []) as AdminProfile[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не удалось загрузить данные админ-панели."
      );
      setIsAdmin((prev) => (prev === null ? false : prev));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadUsers("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const stats = useMemo(() => {
    const premium = users.filter(hasPremiumAccess).length;

    return {
      total: users.length,
      premium,
      admins: users.filter(isAdminProfile).length,
      free: users.length - premium,
    };
  }, [users]);

  const visibleUsers = useMemo(() => {
    switch (filter) {
      case "premium":
        return users.filter(hasPremiumAccess);
      case "free":
        return users.filter((user) => !hasPremiumAccess(user));
      case "admins":
        return users.filter(isAdminProfile);
      default:
        return users;
    }
  }, [users, filter]);

  function runSearch() {
    setAppliedSearch(search);
    setMessage("");
    loadUsers(search);
  }

  async function changePremium(user: AdminProfile, enabled: boolean) {
    const action = enabled ? "Выдать" : "Забрать";

    if (!window.confirm(`${action} Premium у пользователя ${user.username}?`)) {
      return;
    }

    setBusyId(user.id);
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
          ? `Premium выдан пользователю ${user.username}.`
          : `Premium забран у пользователя ${user.username}.`
      );

      setUsers((prev) =>
        prev.map((item) =>
          item.id === user.id
            ? {
                ...item,
                is_premium: enabled,
                premium: enabled,
                premium_until: null,
              }
            : item
        )
      );

      await loadUsers(appliedSearch, true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось изменить Premium."
      );
    } finally {
      setBusyId(null);
    }
  }

  const filterChips: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "Все", count: stats.total },
    { id: "premium", label: "Premium", count: stats.premium },
    { id: "free", label: "Без Premium", count: stats.free },
    { id: "admins", label: "Админы", count: stats.admins },
  ];

  return (
    <section className="page admin-page" aria-labelledby="admin-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">ADMIN CONSOLE</div>
          <h1 id="admin-title">Админ-панель</h1>
          <p>Управление пользователями и Premium-доступом.</p>
        </div>

        <div className="heading-icon" aria-hidden="true">
          <Icon name="shield" size={26} />
        </div>
      </div>

      {loading ? (
        <div className="panel admin-state" role="status">
          <Icon name="shield" size={28} />
          <span>Загрузка данных...</span>
        </div>
      ) : isAdmin === false ? (
        <div className="panel admin-state admin-denied" role="alert">
          <Icon name="shield" size={28} />
          <h2>Доступ ограничен</h2>
          <p>Админ-панель доступна только администраторам RUST TRACK.</p>
          {error && <p className="admin-denied-error">{error}</p>}
        </div>
      ) : (
        <>
          <div className="admin-stats">
            <div className="stat-card">
              <span className="stat-icon" aria-hidden="true">
                <Icon name="users" size={19} />
              </span>
              <div>
                <span>Всего пользователей</span>
                <strong className="num">{stats.total}</strong>
              </div>
            </div>

            <div className="stat-card">
              <span className="stat-icon" aria-hidden="true">
                <Icon name="crown" size={19} />
              </span>
              <div>
                <span>Premium</span>
                <strong className="num">{stats.premium}</strong>
              </div>
            </div>

            <div className="stat-card">
              <span className="stat-icon" aria-hidden="true">
                <Icon name="shield" size={19} />
              </span>
              <div>
                <span>Администраторы</span>
                <strong className="num">{stats.admins}</strong>
              </div>
            </div>

            <div className="stat-card">
              <span className="stat-icon" aria-hidden="true">
                <Icon name="user" size={19} />
              </span>
              <div>
                <span>Без Premium</span>
                <strong className="num">{stats.free}</strong>
              </div>
            </div>
          </div>

          {message && (
            <div className="auth-message admin-flash" role="status">
              {message}
            </div>
          )}
          {error && (
            <div className="auth-error admin-flash" role="alert">
              {error}
            </div>
          )}

          <div className="panel admin-toolbar">
            <div className="admin-toolbar-head">
              <div className="admin-toolbar-title">
                <Icon name="users" size={18} />
                <h2>Пользователи</h2>
                <span className="admin-count num">{users.length}</span>
              </div>

              <button
                type="button"
                className="secondary-button"
                onClick={() => loadUsers(appliedSearch, true)}
                disabled={refreshing || busyId !== null}
              >
                <Icon name="refresh" size={15} />
                {refreshing ? "Обновление..." : "Обновить"}
              </button>
            </div>

            <form
              className="search-row admin-search"
              onSubmit={(event) => {
                event.preventDefault();
                runSearch();
              }}
            >
              <div className="search-input-wrap">
                <Icon name="search" size={17} className="search-icon" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Введи никнейм..."
                  aria-label="Поиск пользователя по никнейму"
                />
              </div>

              <button type="submit" className="primary-button">
                <Icon name="search" size={16} />
                Найти
              </button>
            </form>

            <div
              className="filter-chips"
              role="group"
              aria-label="Фильтр пользователей"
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

          <div className="section-heading admin-list-heading">
            <div>
              <h2>Список пользователей</h2>
              <span>
                {filter === "all"
                  ? `Показано ${visibleUsers.length} из ${users.length}`
                  : `Найдено: ${visibleUsers.length}`}
                {appliedSearch.trim()
                  ? ` · запрос «${appliedSearch.trim()}»`
                  : ""}
              </span>
            </div>

            <span className="live-label">
              <span className="status-dot" aria-hidden="true" />
              ADMIN
            </span>
          </div>

          {visibleUsers.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon" aria-hidden="true">
                <Icon name="search" size={30} />
              </div>
              <h3>Пользователи не найдены</h3>
              <p>
                {appliedSearch.trim()
                  ? "Попробуй изменить запрос или сбросить фильтр."
                  : "Список пользователей пуст."}
              </p>
            </div>
          ) : (
            <div className="admin-user-list admin-panel-list">
              {visibleUsers.map((user) => {
                const admin = isAdminProfile(user);
                const premium = hasPremiumAccess(user);
                const busy = busyId === user.id;
                const until = formatDate(user.premium_until);
                const registered = formatDate(user.created_at);

                return (
                  <div className="admin-user-card" key={user.id}>
                    <div className="admin-user-main">
                      <div className="admin-user-avatar" aria-hidden="true">
                        {user.username?.charAt(0).toUpperCase() || "R"}
                      </div>

                      <div className="admin-user-info">
                        <strong>{user.username || "Без имени"}</strong>

                        <div className="admin-user-badges">
                          <span
                            className={`badge ${
                              premium ? "badge-premium" : "badge-free"
                            }`}
                          >
                            {premium ? "PREMIUM" : "FREE"}
                          </span>

                          <span
                            className={`badge ${
                              admin ? "badge-admin" : "badge-role"
                            }`}
                          >
                            {admin ? "Администратор" : "Пользователь"}
                          </span>
                        </div>

                        <span className="admin-user-meta">
                          {registered
                            ? `В системе с ${registered}`
                            : "Дата регистрации неизвестна"}
                          {until ? ` · Premium до ${until}` : ""}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={
                        premium ? "premium-revoke" : "premium-grant"
                      }
                      disabled={busyId !== null || admin}
                      onClick={() => changePremium(user, !premium)}
                    >
                      {admin
                        ? "Админ"
                        : busy
                          ? "Сохранение..."
                          : premium
                            ? "Забрать Premium"
                            : "Выдать Premium"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
