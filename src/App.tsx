import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./styles.css";

type VacancyAnalysis = {
  category: string | null;
  skills: unknown;
  requirements: unknown;
  summary: string | null;
};

type ApiVacancy = {
  id: string;
  source: string;
  externalId: string;
  title: string;
  company: string | null;
  city: string | null;
  salaryFrom: number | null;
  salaryTo: number | null;
  currency: string | null;
  experience: string | null;
  employment: string | null;
  schedule: string | null;
  description: string | null;
  originalUrl: string;
  publishedAt: string | null;
  analysis: VacancyAnalysis | null;
};

type Vacancy = {
  id: string;
  company: string;
  logo: string;
  title: string;
  description: string;
  originalDescription: string;
  salary: string;
  salaryValue: number;
  city: string;
  category: string;
  source: string;
  type: string;
  experience: string;
  skills: string[];
  requirements: string[];
  originalUrl: string;
  publishedAt: string | null;
  analyzed: boolean;
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type AnalysisStats = {
  total: number;
  analyzed: number;
  pending: number;
  progress: number;
};

const PAGE_SIZE = 50;

const suggestions = [
  "Найди удалённую работу от 150 000 ₽",
  "Какие профессии сейчас востребованы?",
  "Какие навыки чаще всего требуют работодатели?",
];

function formatSalary(
  from: number | null,
  to: number | null,
  currency: string | null,
) {
  if (from === null && to === null) {
    return "Зарплата не указана";
  }

  const symbol =
    currency === "RUB" || !currency ? "₽" : currency;

  const format = (value: number) =>
    new Intl.NumberFormat("ru-RU").format(value);

  if (from !== null && to !== null) {
    if (from === to) return `${format(from)} ${symbol}`;
    return `${format(from)} – ${format(to)} ${symbol}`;
  }

  if (from !== null) return `от ${format(from)} ${symbol}`;

  return `до ${format(to!)} ${symbol}`;
}

function mapVacancy(item: ApiVacancy): Vacancy {
  const analysis = item.analysis;

  const skills = Array.isArray(analysis?.skills)
    ? analysis.skills.filter(
        (value): value is string => typeof value === "string",
      )
    : [];

  const requirements = Array.isArray(analysis?.requirements)
    ? analysis.requirements.filter(
        (value): value is string => typeof value === "string",
      )
    : [];

  const sourceNames: Record<string, string> = {
    trudvsem: "Работа России",
    jobicy: "Jobicy",
  };

  return {
    id: item.id,
    company: item.company || "Работодатель не указан",
    logo: (item.company || "Р").trim().charAt(0).toUpperCase(),
    title: item.title,
    description:
      analysis?.summary ||
      item.description ||
      "Описание вакансии отсутствует.",
    originalDescription: item.description || "",
    salary: formatSalary(
      item.salaryFrom,
      item.salaryTo,
      item.currency,
    ),
    salaryValue: item.salaryFrom ?? item.salaryTo ?? 0,
    city: item.city || "Регион не указан",
    category: analysis?.category || "Не определено",
    source: sourceNames[item.source] || item.source,
    type: item.schedule || item.employment || "Не указан",
    experience: item.experience || "Не указан",
    skills,
    requirements,
    originalUrl: item.originalUrl,
    publishedAt: item.publishedAt,
    analyzed: Boolean(analysis),
  };
}

export default function App() {
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [selectedVacancy, setSelectedVacancy] =
    useState<Vacancy | null>(null);

  const [search, setSearch] = useState("");
  const [city, setCity] = useState("Все города");
  const [category, setCategory] = useState("Все вакансии");
  const [sort, setSort] = useState("default");

  const [favorites, setFavorites] = useState<string[]>([]);
  const [showFavorites, setShowFavorites] = useState(false);
  const [activePage, setActivePage] = useState("Каталог");

  const [chatOpen, setChatOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);

  const [loadingVacancies, setLoadingVacancies] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<AnalysisStats | null>(null);

  // Загрузка вакансий из PostgreSQL.
  useEffect(() => {
    let cancelled = false;

    async function loadVacancies() {
      setLoadingVacancies(true);
      setError("");

      try {
        const response = await fetch(
          `/api/vacancies?page=${page}&limit=${PAGE_SIZE}`,
        );

        if (!response.ok) {
          throw new Error(
            `Ошибка загрузки вакансий: HTTP ${response.status}`,
          );
        }

        const data = await response.json();

        if (!cancelled) {
          setVacancies(
            (data.items || []).map((item: ApiVacancy) =>
              mapVacancy(item),
            ),
          );

          setTotal(data.pagination?.total ?? 0);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Не удалось подключиться к серверу",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingVacancies(false);
        }
      }
    }

    loadVacancies();

    return () => {
      cancelled = true;
    };
  }, [page]);

  // Загрузка статистики AI-анализа.
  useEffect(() => {
    let cancelled = false;

    async function loadStats() {
      try {
        const response = await fetch("/api/analyze/stats");

        if (!response.ok) return;

        const data = await response.json();

        if (!cancelled) {
          setStats(data);
        }
      } catch (err) {
        console.error("Не удалось загрузить статистику:", err);
      }
    }

    loadStats();

    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => {
    const values = Array.from(
      new Set(
        vacancies
          .map((vacancy) => vacancy.category)
          .filter(
            (value) => value && value !== "Не определено",
          ),
      ),
    ).sort((a, b) => a.localeCompare(b, "ru"));

    return ["Все вакансии", ...values];
  }, [vacancies]);

  const cities = useMemo(() => {
    const values = Array.from(
      new Set(
        vacancies
          .map((vacancy) => vacancy.city)
          .filter(
            (value) => value && value !== "Регион не указан",
          ),
      ),
    ).sort((a, b) => a.localeCompare(b, "ru"));

    return ["Все города", ...values];
  }, [vacancies]);

  const filteredVacancies = useMemo(() => {
    let result = vacancies.filter((vacancy) => {
      const searchText = [
        vacancy.title,
        vacancy.company,
        vacancy.description,
        vacancy.city,
        vacancy.category,
        ...vacancy.skills,
      ]
        .join(" ")
        .toLowerCase();

      const searchMatch = searchText.includes(
        search.toLowerCase(),
      );

      const cityMatch =
        city === "Все города" || vacancy.city === city;

      const categoryMatch =
        category === "Все вакансии" ||
        vacancy.category === category;

      const favoriteMatch =
        !showFavorites || favorites.includes(vacancy.id);

      return (
        searchMatch &&
        cityMatch &&
        categoryMatch &&
        favoriteMatch
      );
    });

    if (sort === "salary") {
      result = [...result].sort(
        (a, b) => b.salaryValue - a.salaryValue,
      );
    }

    if (sort === "salary-low") {
      result = [...result].sort(
        (a, b) => a.salaryValue - b.salaryValue,
      );
    }

    return result;
  }, [
    vacancies,
    search,
    city,
    category,
    sort,
    favorites,
    showFavorites,
  ]);

  function toggleFavorite(id: string) {
    setFavorites((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  function resetFilters() {
    setSearch("");
    setCity("Все города");
    setCategory("Все вакансии");
    setShowFavorites(false);
    setActivePage("Каталог");
  }

  
  async function sendMessage(text?: string) {
    const question = (text ?? message).trim();
    
    if (!question || loadingChat) return;

    // Добавляем новое сообщение к истории диалога.
    const conversation: ChatMessage[] = [
      ...messages,
      { role: "user", content: question },
    ].slice(-20);

    setMessages(conversation);
    setMessage("");
    setLoadingChat(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: question,
          history: conversation,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Ошибка сервера");
      }

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.answer || "Не удалось получить ответ.",
        },
      ]);
    } catch (err) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Не удалось подключиться к AI.",
        },
      ]);
    } finally {
      setLoadingChat(false);
    }
  }


  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="app">
      <header className="topbar">
        <a
          className="brand"
          href="#"
          onClick={(event) => {
            event.preventDefault();
            resetFilters();
          }}
        >
          <span className="brand-icon">M</span>
          <span>
            market<span className="brand-ai">AI</span>
          </span>
        </a>

        <nav className="navigation">
          {["Каталог", "Аналитика", "Площадки"].map((item) => (
            <button
              key={item}
              className={
                activePage === item ? "nav-link active" : "nav-link"
              }
              onClick={() => {
                setActivePage(item);
                setShowFavorites(false);
              }}
            >
              {item}
            </button>
          ))}
        </nav>

        <div className="header-right">
          <button
            className="favorites-nav"
            onClick={() => {
              setShowFavorites(!showFavorites);
              setActivePage("Избранное");
            }}
          >
            <span>♡</span> Избранное
            {favorites.length > 0 && (
              <span className="favorite-count">
                {favorites.length}
              </span>
            )}
          </button>

          <button className="profile-button" title="Профиль">
            <span>В</span>
          </button>
        </div>
      </header>

      <main className="page-container">
        <section className="welcome-section">
          <div className="welcome-copy">
            <div className="eyebrow">
              <span className="status-dot" />
              Единый поиск возможностей
            </div>

            <h1>
              Найди работу.
              <br />
              <span>Найди возможности.</span>
            </h1>

            <p>
              Анализируем реальные вакансии российского рынка
              и помогаем находить подходящие возможности.
            </p>

            <div className="welcome-stats">
              <div>
                <strong>{stats?.total ?? total}</strong>
                <span>вакансий в базе</span>
              </div>

              <div className="stat-divider" />

              <div>
                <strong>AI</strong>
                <span>умный анализ</span>
              </div>

              <div className="stat-divider" />

              <div>
                <strong>{stats?.progress ?? 0}%</strong>
                <span>проанализировано</span>
              </div>
            </div>
          </div>

          <div className="welcome-visual">
            <div className="visual-glow" />

            <div className="visual-card visual-card-back">
              <span className="mini-logo">AI</span>
              <div>
                <strong>Анализ рынка труда</strong>
                <small>Реальные данные · PostgreSQL</small>
              </div>
            </div>

            <div className="visual-card visual-card-front">
              <div className="visual-check">✓</div>
              <div>
                <strong>Подходящие предложения</strong>
                <small>AI поможет выбрать лучшее</small>
              </div>
            </div>

            <div className="visual-orbit">AI</div>
          </div>
        </section>

        <section className="search-section">
          <div className="search-heading">
            <div>
              <h2>Поиск вакансий</h2>
              <p>Реальные предложения из базы MarketAI</p>
            </div>

            <span className="live-indicator">
              <span /> PostgreSQL
            </span>
          </div>

          <div className="search-panel">
            <div className="search-input-wrap">
              <span className="search-icon">⌕</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Должность, компания или ключевые слова"
              />
            </div>

            <div className="search-divider" />

            <div className="city-select-wrap">
              <span>⌖</span>
              <select
                value={city}
                onChange={(event) => setCity(event.target.value)}
              >
                {cities.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <button
              className="search-button"
              onClick={() => setPage(1)}
            >
              Найти вакансии
            </button>
          </div>
        </section>

        <div className="content-layout">
          <aside className="sidebar">
            <div className="sidebar-block">
              <h3>Категории</h3>

              {categories.map((item) => (
                <button
                  key={item}
                  className={
                    category === item
                      ? "category-item selected"
                      : "category-item"
                  }
                  onClick={() => {
                    setCategory(item);
                    setShowFavorites(false);
                  }}
                >
                  <span>{item}</span>
                  {category === item && <span>✓</span>}
                </button>
              ))}
            </div>

            <div className="sidebar-block source-block">
              <h3>Источники</h3>

              <div className="source-item">
                <span className="source-dot rabota" />
                Работа России
              </div>

              <p className="source-note">
                Официальный источник данных о вакансиях.
              </p>

              <div className="source-item">
                <span className="source-dot" />
                Jobicy
              </div>

              <p className="source-note">
                Международные предложения о работе.
              </p>
            </div>
          </aside>

          <section className="vacancies-section">
            <div className="vacancies-heading">
              <div>
                <h2>
                  {showFavorites
                    ? "Избранное"
                    : activePage === "Аналитика"
                      ? "Обзор предложений"
                      : activePage === "Площадки"
                        ? "Вакансии из источников"
                        : "Подходящие предложения"}
                </h2>

                <p>
                  Найдено {filteredVacancies.length} из {total} вакансий
                </p>
              </div>

              <select
                className="sort-select"
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="default">По умолчанию</option>
                <option value="salary">Сначала высокая зарплата</option>
                <option value="salary-low">Сначала низкая зарплата</option>
              </select>
            </div>

            {loadingVacancies && (
              <div className="empty-state">
                <h3>Загружаем вакансии...</h3>
                <p>Получаем данные из PostgreSQL.</p>
              </div>
            )}

            {!loadingVacancies && error && (
              <div className="empty-state">
                <h3>Не удалось загрузить вакансии</h3>
                <p>{error}</p>
                <button onClick={() => setPage(1)}>
                  Повторить загрузку
                </button>
              </div>
            )}

            {!loadingVacancies && !error && (
              <>
                <div className="vacancy-list">
                  {filteredVacancies.map((vacancy) => (
                    <article
                      className="vacancy-card"
                      key={vacancy.id}
                    >
                      <div className="company-logo">
                        {vacancy.logo}
                      </div>

                      <div className="vacancy-info">
                        <div className="vacancy-company">
                          {vacancy.company}
                          <span className="vacancy-source">
                            {vacancy.source}
                          </span>
                        </div>

                        <h3>{vacancy.title}</h3>

                        <p className="vacancy-description">
                          {vacancy.description}
                        </p>

                        <div className="vacancy-tags">
                          <span>⌖ {vacancy.city}</span>
                          <span>{vacancy.type}</span>
                          <span>{vacancy.category}</span>
                        </div>

                        {vacancy.skills.length > 0 && (
                          <div className="vacancy-tags">
                            {vacancy.skills.slice(0, 4).map((skill) => (
                              <span key={skill}>{skill}</span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="vacancy-actions">
                        <strong>{vacancy.salary}</strong>

                        <button
                          className={
                            favorites.includes(vacancy.id)
                              ? "favorite-button is-favorite"
                              : "favorite-button"
                          }
                          onClick={() => toggleFavorite(vacancy.id)}
                          title="Добавить в избранное"
                        >
                          {favorites.includes(vacancy.id) ? "♥" : "♡"}
                        </button>

                        <button
                          className="analysis-button"
                          onClick={() => setSelectedVacancy(vacancy)}
                        >
                          AI-анализ
                        </button>

                        <button
                          className="details-button"
                          onClick={() =>
                            window.open(
                              vacancy.originalUrl,
                              "_blank",
                              "noopener,noreferrer",
                            )
                          }
                        >
                          Открыть вакансию
                        </button>
                      </div>
                    </article>
                  ))}

                  {filteredVacancies.length === 0 && (
                    <div className="empty-state">
                      <div>⌕</div>
                      <h3>Ничего не найдено</h3>
                      <p>
                        Попробуй изменить запрос или фильтры.
                      </p>
                      <button onClick={resetFilters}>
                        Сбросить фильтры
                      </button>
                    </div>
                  )}
                </div>

                {totalPages > 1 && !showFavorites && (
                  <div className="vacancies-heading">
                    <button
                      className="details-button"
                      disabled={page <= 1}
                      onClick={() => setPage((current) => current - 1)}
                    >
                      Назад
                    </button>

                    <span>
                      Страница {page} из {totalPages}
                    </span>

                    <button
                      className="details-button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((current) => current + 1)}
                    >
                      Далее
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        <footer className="footer">
          <span>© 2026 MarketAI</span>
          <span>Поиск возможностей стал проще</span>
        </footer>
      </main>

      <button
        className="ai-floating-button"
        onClick={() => setChatOpen(true)}
      >
        <span className="ai-robot">✦</span>
        <span>Могу помочь найти работу!</span>
        <span className="ai-online-dot" />
      </button>

      {/* Чат MarketAI */}

      {chatOpen && (
        <div
          className="chat-overlay"
          onClick={() => setChatOpen(false)}
        >
          <section
            className="chat-window"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="chat-header">
              <div className="chat-avatar">✦</div>

              <div className="chat-title">
                <strong>MarketAI помощник</strong>
                <span>
                  <i /> AI-помощник онлайн
                </span>
              </div>

              <button
                className="chat-close"
                onClick={() => setChatOpen(false)}
              >
                ×
              </button>
            </header>

            <div className="chat-messages">
              {messages.length === 0 && (
                <div className="chat-welcome">
                  <div className="chat-big-icon">✦</div>
                  <h2>Привет! Я MarketAI</h2>

                  <p>
                    Помогу разобраться в рынке вакансий,
                    подобрать работу и оценить предложения.
                    С чего начнём?
                  </p>

                  <div className="suggestion-list">
                    <span className="suggestion-label">
                      ПОПРОБУЙ СПРОСИТЬ
                    </span>

                    {suggestions.map((item) => (
                      <button
                        key={item}
                        onClick={() => sendMessage(item)}
                      >
                        {item}
                        <span>↗</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((item, index) => (
                <div
                  key={index}
                  className={
                    item.role === "user"
                      ? "message user-message"
                      : "message assistant-message"
                  }
                >
                  {item.role === "assistant" ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {item.content}
                    </ReactMarkdown>
                  ) : (
                    item.content
                  )}
                </div>
              ))}

              {loadingChat && (
                <div className="message assistant-message typing">
                  MarketAI готовит ответ...
                </div>
              )}
            </div>

            <form
              className="chat-input-area"
              onSubmit={(event) => {
                event.preventDefault();
                sendMessage();
              }}
            >
              <input
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Напиши свой вопрос..."
                disabled={loadingChat}
              />

              <button
                type="submit"
                disabled={!message.trim() || loadingChat}
              >
                ↑
              </button>
            </form>

            <div className="chat-disclaimer">
              Ответы генерируются искусственным интеллектом
            </div>
          </section>
        </div>
      )}

      {/* Большое окно AI-анализа вакансии */}

      {selectedVacancy && (
        <div
          className="analysis-overlay"
          onClick={() => setSelectedVacancy(null)}
        >
          <section
            className="analysis-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="analysis-header">
              <div>
                <span className="analysis-eyebrow">
                  MARKETAI · АНАЛИЗ ВАКАНСИИ
                </span>
                <h2>Подробная информация</h2>
              </div>

              <button
                className="analysis-close"
                onClick={() => setSelectedVacancy(null)}
                aria-label="Закрыть окно"
              >
                ×
              </button>
            </header>

            <div className="analysis-content">
              <section className="analysis-hero">
                <div className="analysis-company-logo">
                  {selectedVacancy.logo}
                </div>

                <div className="analysis-main-info">
                  <h1>{selectedVacancy.title}</h1>
                  <p>{selectedVacancy.company}</p>

                  <div className="analysis-tags">
                    <span>{selectedVacancy.source}</span>
                    <span>{selectedVacancy.city}</span>
                    <span>{selectedVacancy.type}</span>
                  </div>
                </div>
              </section>

              <section className="analysis-salary">
                <div>
                  <span>ЗАРАБОТНАЯ ПЛАТА</span>
                  <strong>{selectedVacancy.salary}</strong>
                </div>

                <div>
                  <span>КАТЕГОРИЯ</span>
                  <strong>{selectedVacancy.category}</strong>
                </div>
              </section>

              <section className="analysis-section">
                <div className="analysis-section-title">
                  <span className="analysis-icon">✦</span>
                  <h3>Вывод искусственного интеллекта</h3>
                </div>

                {selectedVacancy.analyzed ? (
                  <>
                    <div className="analysis-status">
                      AI-анализ выполнен
                    </div>

                    <p className="analysis-summary">
                      {selectedVacancy.description}
                    </p>
                  </>
                ) : (
                  <p className="analysis-muted">
                    AI-анализ этой вакансии ещё не выполнен.
                    Ниже доступна информация из исходного объявления.
                  </p>
                )}
              </section>

              <section className="analysis-section">
                <div className="analysis-section-title">
                  <span className="analysis-icon">✓</span>
                  <h3>Профессиональные навыки</h3>
                </div>

                {selectedVacancy.skills.length > 0 ? (
                  <div className="analysis-skills">
                    {selectedVacancy.skills.map((skill, index) => (
                      <span key={`${skill}-${index}`}>
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="analysis-muted">
                    Навыки не указаны в результатах анализа.
                  </p>
                )}
              </section>

              <section className="analysis-section">
                <div className="analysis-section-title">
                  <span className="analysis-icon">▤</span>
                  <h3>Требования работодателя</h3>
                </div>

                {selectedVacancy.requirements.length > 0 ? (
                  <ul className="analysis-requirements">
                    {selectedVacancy.requirements.map(
                      (requirement, index) => (
                        <li key={`${requirement}-${index}`}>
                          <span>•</span>
                          {requirement}
                        </li>
                      ),
                    )}
                  </ul>
                ) : (
                  <p className="analysis-muted">
                    Структурированные требования не найдены.
                  </p>
                )}
              </section>

              <section className="analysis-section">
                <div className="analysis-section-title">
                  <span className="analysis-icon">▤</span>
                  <h3>Опыт и условия</h3>
                </div>

                <div className="analysis-summary">
                  <p>
                    <strong>Опыт работы:</strong>{" "}
                    {selectedVacancy.experience}
                  </p>
                  <p>
                    <strong>Формат работы:</strong>{" "}
                    {selectedVacancy.type}
                  </p>
                  <p>
                    <strong>Город:</strong>{" "}
                    {selectedVacancy.city}
                  </p>
                </div>
              </section>

              {selectedVacancy.originalDescription && (
                <section className="analysis-section">
                  <div className="analysis-section-title">
                    <span className="analysis-icon">▤</span>
                    <h3>Оригинальное описание вакансии</h3>
                  </div>

                  <div className="analysis-original">
                    {selectedVacancy.originalDescription}
                  </div>
                </section>
              )}

              <section className="analysis-source">
                <div>
                  <span>ИСТОЧНИК ВАКАНСИИ</span>
                  <strong>{selectedVacancy.source}</strong>

                  {selectedVacancy.publishedAt && (
                    <small>
                      Опубликована:{" "}
                      {new Date(
                        selectedVacancy.publishedAt,
                      ).toLocaleDateString("ru-RU")}
                    </small>
                  )}
                </div>

                <a
                  href={selectedVacancy.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Перейти к вакансии ↗
                </a>
              </section>

              <p className="analysis-disclaimer">
                Анализ сформирован искусственным интеллектом
                на основе информации из объявления. Он не является
                гарантией трудоустройства или персональной оценкой
                соответствия кандидата.
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
