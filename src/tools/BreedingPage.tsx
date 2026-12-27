import { useMemo, useState, type FormEvent } from "react";
import { Icon } from "../icons";
import type { Lang } from "../data/rust";
import {
  GENES,
  GENE_WEIGHT,
  IDEAL_PLANT,
  breedSlot,
  countGenes,
  findBestPlans,
  genesToIdeal,
  isGene,
  isValidPlant,
  normalizePlantInput,
  scorePlant,
  type BreedingPlan,
  type Gene,
} from "./breedingEngine";
import { GeneBadge } from "./ItemIcon";

const GENE_META: Record<
  Gene,
  { ru: string; en: string; descRu: string; descEn: string }
> = {
  G: {
    ru: "Рост",
    en: "Growth",
    descRu: "Ускоряет рост растения",
    descEn: "Faster plant growth",
  },
  Y: {
    ru: "Урожай",
    en: "Yield",
    descRu: "Больше ягод с куста",
    descEn: "More berries per bush",
  },
  H: {
    ru: "Стойкость",
    en: "Hardiness",
    descRu: "Повышает выносливость растения",
    descEn: "Improves plant hardiness",
  },
  W: {
    ru: "Вода",
    en: "Water",
    descRu: "Ген воды, в цель не входит",
    descEn: "Water gene, not part of the goal",
  },
  X: {
    ru: "Пусто",
    en: "Nothing",
    descRu: "Бесполезный ген, мешает скрещиванию",
    descEn: "Junk gene, hard to breed out",
  },
};

const EXAMPLE_SEEDS = ["GGYYXX", "GGGYYX", "YYHHXX", "GYGYYY", "GGYYYY"];
const MAX_SEEDS = 24;

/** Позиции соседей вокруг центра (4) в сетке 3×3. */
const NEIGHBOR_CELLS = [
  { index: 1, labelRu: "Сверху", labelEn: "Top" },
  { index: 3, labelRu: "Слева", labelEn: "Left" },
  { index: 5, labelRu: "Справа", labelEn: "Right" },
  { index: 7, labelRu: "Снизу", labelEn: "Bottom" },
];

function GeneRow({
  genes,
  size = "md",
}: {
  genes: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span className="gene-row">
      {genes.split("").map((g, i) => (
        <GeneBadge key={`${g}-${i}`} gene={g} size={size} />
      ))}
    </span>
  );
}

function PlantGrid({
  plan,
  language,
}: {
  plan: BreedingPlan;
  language: Lang;
}) {
  const t = language === "ru";
  const cells = new Map<number, { genes: string; role: string }>();
  cells.set(4, { genes: plan.center, role: t ? "Центр" : "Center" });
  plan.neighbors.forEach((genes, i) => {
    const cell = NEIGHBOR_CELLS[i];
    if (cell) {
      cells.set(cell.index, {
        genes,
        role: t ? cell.labelRu : cell.labelEn,
      });
    }
  });

  return (
    <div className="plant-grid" role="img" aria-label={t ? "Схема посадки 3 на 3" : "3 by 3 planting layout"}>
      {Array.from({ length: 9 }, (_, index) => {
        const cell = cells.get(index);
        const isCenter = index === 4;
        if (!cell) {
          return (
            <div className="plant-cell plant-cell-empty" key={index}>
              <span>{t ? "свободно" : "empty"}</span>
            </div>
          );
        }
        return (
          <div
            className={`plant-cell ${isCenter ? "plant-cell-center" : "plant-cell-neighbor"}`}
            key={index}
          >
            <span className="plant-cell-role">{cell.role}</span>
            <GeneRow genes={cell.genes} size="sm" />
          </div>
        );
      })}
    </div>
  );
}

function SlotBreakdown({
  plan,
  language,
}: {
  plan: BreedingPlan;
  language: Lang;
}) {
  const t = language === "ru";
  const rows = Array.from({ length: 6 }, (_, slot) => {
    const centerGene = plan.center[slot] as Gene;
    const neighborGenes = plan.neighbors.map((n) => n[slot] as Gene);
    return {
      slot,
      centerGene,
      neighborGenes,
      result: breedSlot(centerGene, neighborGenes),
    };
  });

  return (
    <div className="table-wrap">
      <table className="data-table slot-table">
        <thead>
          <tr>
            <th>{t ? "Слот" : "Slot"}</th>
            <th>{t ? "Центр" : "Center"}</th>
            <th>{t ? "Соседи" : "Neighbors"}</th>
            <th>{t ? "Голоса" : "Votes"}</th>
            <th>{t ? "Итог" : "Result"}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.slot}>
              <td className="num">{row.slot + 1}</td>
              <td>
                <GeneBadge gene={row.centerGene} size="sm" />
              </td>
              <td>
                {row.neighborGenes.length === 0 ? (
                  <span className="detail-muted">—</span>
                ) : (
                  <span className="slot-neighbors">
                    {row.neighborGenes.map((g, i) => (
                      <GeneBadge key={`${g}-${i}`} gene={g} size="sm" />
                    ))}
                  </span>
                )}
              </td>
              <td className="slot-votes">
                {row.result.changed
                  ? `${t ? "соседи" : "neighbors"} ${row.result.neighborVotes}×${row.result.neighborGene} = ${row.result.neighborWeight} > ${row.result.centerWeight}`
                  : `${t ? "центр" : "center"} ${row.centerGene} ${row.result.centerWeight} ≥ ${row.result.neighborWeight || 0}`}
              </td>
              <td>
                <GeneBadge gene={row.result.gene} size="sm" />
                <span className="slot-reason">
                  {row.result.changed
                    ? t
                      ? "замена"
                      : "replaced"
                    : t
                      ? "удержал"
                      : "held"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function BreedingPage({ language }: { language: Lang }) {
  const t = language === "ru";

  const [seeds, setSeeds] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [allowClones, setAllowClones] = useState(true);
  const [plans, setPlans] = useState<BreedingPlan[] | null>(null);
  const [lastSearched, setLastSearched] = useState<{
    count: number;
    distinct: number;
    clones: boolean;
  } | null>(null);

  const bestOwnScore = useMemo(
    () => (seeds.length ? Math.max(...seeds.map(scorePlant)) : 0),
    [seeds]
  );

  const idealReached = seeds.includes(IDEAL_PLANT);

  function addSeed(value: string) {
    const plant = normalizePlantInput(value);
    if (plant.length !== 6 || !isValidPlant(plant)) {
      setMessage(
        t
          ? "Нужно ровно 6 генов из набора G, Y, H, W, X. Например: GGGYYY."
          : "Enter exactly 6 genes from G, Y, H, W, X. Example: GGGYYY."
      );
      return;
    }
    if (seeds.length >= MAX_SEEDS) {
      setMessage(
        t
          ? `Достигнут лимит: не больше ${MAX_SEEDS} семян в списке.`
          : `Limit reached: no more than ${MAX_SEEDS} seeds.`
      );
      return;
    }
    setSeeds((prev) => [...prev, plant]);
    setInput("");
    setMessage("");
    setPlans(null);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    addSeed(input);
  }

  function removeSeed(index: number) {
    setSeeds((prev) => prev.filter((_, i) => i !== index));
    setPlans(null);
    setMessage("");
  }

  function clearSeeds() {
    setSeeds([]);
    setPlans(null);
    setMessage("");
  }

  function loadExample() {
    setSeeds(EXAMPLE_SEEDS);
    setPlans(null);
    setMessage("");
  }

  function appendGene(gene: Gene) {
    if (input.length >= 6) return;
    setInput((prev) => (prev + gene).slice(0, 6));
    setMessage("");
  }

  function searchPlans() {
    if (seeds.length === 0) return;
    if (!allowClones && seeds.length < 2) {
      setPlans([]);
      setLastSearched({
        count: seeds.length,
        distinct: new Set(seeds).size,
        clones: allowClones,
      });
      return;
    }
    const found = findBestPlans(seeds, allowClones, 3);
    setPlans(found);
    setLastSearched({
      count: seeds.length,
      distinct: new Set(seeds).size,
      clones: allowClones,
    });
  }

  const bestPlan = plans && plans.length > 0 ? plans[0] : null;
  const otherPlans = plans ? plans.slice(1) : [];

  const inputGenes = input.split("");
  const counts = bestPlan ? countGenes(bestPlan.offspring) : null;

  return (
    <section className="page" aria-labelledby="breeding-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t ? "RUST PLANT GENETICS" : "RUST PLANT GENETICS"}</div>
          <h1 id="breeding-title">
            {t ? "Помощник скрещивания" : "Breeding assistant"}
          </h1>
          <p>
            {t
              ? "Введи гены своих семян и получи пошаговый план, как вывести клон GGGYYY."
              : "Enter your seed genes and get a step-by-step plan to breed a GGGYYY clone."}
          </p>
        </div>
        <div className="heading-icon" aria-hidden="true">
          <Icon name="dna" size={26} />
        </div>
      </div>

      <div className="panel breeding-legend">
        <div className="breeding-legend-head">
          <div>
            <h2>{t ? "Гены и их вес" : "Genes and weights"}</h2>
            <p>
              {t
                ? "Гены G, Y и H весят 3, гены W и X — 5. Чем больше вес, тем сильнее ген сопротивляется замене."
                : "Genes G, Y, H weigh 3; W and X weigh 5. Heavier genes are harder to breed out."}
            </p>
          </div>
          <div className="goal-chip">
            <span>{t ? "Цель" : "Goal"}</span>
            <GeneRow genes={IDEAL_PLANT} size="sm" />
          </div>
        </div>
        <div className="gene-legend-grid">
          {GENES.map((gene) => (
            <div className="gene-legend-card" key={gene}>
              <GeneBadge gene={gene} size="md" />
              <div>
                <strong>
                  {t ? GENE_META[gene].ru : GENE_META[gene].en}
                  <span className="num"> · {GENE_WEIGHT[gene]}</span>
                </strong>
                <span>{t ? GENE_META[gene].descRu : GENE_META[gene].descEn}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="breeding-rules">
          <strong>{t ? "Правила скрещивания:" : "Breeding rules:"}</strong>{" "}
          {t
            ? "каждый из 6 слотов считается отдельно; соседи по плантатору (сверху, снизу, слева, справа) складывают веса одинаковых генов в слоте; если вес соседей строго больше веса гена центра, слот заменяется на ген соседей; при равенстве центр сохраняет свой ген."
            : "each of the 6 slots is resolved independently; orthogonal neighbors (top, bottom, left, right) sum weights of identical genes in that slot; if the neighbors' weight is strictly greater than the center gene's weight, the slot flips to the neighbor gene; ties go to the center."}
        </div>
      </div>

      <div className="breeding-layout">
        <div className="panel breeding-input-panel">
          <div className="section-heading">
            <div>
              <h2>{t ? "Мои семена" : "My seeds"}</h2>
              <span>
                {seeds.length} / {MAX_SEEDS} · {t ? "лучшая оценка" : "best score"}:{" "}
                <strong className="num">{bestOwnScore}</strong>
              </span>
            </div>
            {seeds.length > 0 && (
              <button type="button" className="ghost-button" onClick={clearSeeds}>
                {t ? "Очистить" : "Clear"}
              </button>
            )}
          </div>

          <form className="seed-form" onSubmit={onSubmit}>
            <div className="search-input-wrap tools-search seed-input-wrap">
              <Icon name="dna" size={17} className="search-icon" />
              <input
                value={input}
                onChange={(e) => {
                  setInput(normalizePlantInput(e.target.value));
                  setMessage("");
                }}
                placeholder={t ? "6 генов, например GGGYYY" : "6 genes, e.g. GGGYYY"}
                aria-label={t ? "Гены семени" : "Seed genes"}
                maxLength={6}
                spellCheck={false}
                autoComplete="off"
              />
              <div className="seed-input-preview" aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => {
                  const g = inputGenes[i];
                  return g && isGene(g) ? (
                    <GeneBadge key={i} gene={g} size="sm" />
                  ) : (
                    <span className="gene-placeholder" key={i} />
                  );
                })}
              </div>
            </div>
            <button
              type="submit"
              className="primary-button"
              disabled={input.length !== 6}
            >
              <Icon name="plus" size={16} />
              {t ? "Добавить" : "Add"}
            </button>
          </form>

          <div className="gene-palette" role="group" aria-label={t ? "Клавиши генов" : "Gene keys"}>
            {GENES.map((gene) => (
              <button
                type="button"
                key={gene}
                className={`gene-key gene-key-${gene}`}
                onClick={() => appendGene(gene)}
                title={t ? GENE_META[gene].ru : GENE_META[gene].en}
              >
                <GeneBadge gene={gene} size="sm" />
                {t ? GENE_META[gene].ru : GENE_META[gene].en}
              </button>
            ))}
            <button
              type="button"
              className="gene-key gene-key-back"
              onClick={() => setInput((prev) => prev.slice(0, -1))}
              disabled={input.length === 0}
            >
              ⌫ {t ? "Стереть" : "Backspace"}
            </button>
          </div>

          {message && (
            <div className="notice notice-inline" role="status">
              <Icon name="info" size={16} className="notice-icon" />
              <span>{message}</span>
            </div>
          )}

          {seeds.length === 0 ? (
            <div className="empty-state breeding-empty">
              <div className="empty-icon" aria-hidden="true">
                <Icon name="dna" size={30} />
              </div>
              <h3>{t ? "Список семян пуст" : "No seeds yet"}</h3>
              <p>
                {t
                  ? "Введи гены семян, которые у тебя есть. Гены показываются на растении при наведении в игре."
                  : "Enter the genes of seeds you own. Genes are shown on the plant when you look at it in game."}
              </p>
              <button
                type="button"
                className="ghost-button breeding-example"
                onClick={loadExample}
              >
                {t ? "Заполнить примером" : "Load example"}
              </button>
            </div>
          ) : (
            <div className="seed-list">
              {seeds.map((seed, index) => {
                const score = scorePlant(seed);
                const deficit = genesToIdeal(seed);
                const isBest = score === bestOwnScore;
                return (
                  <div
                    className={`seed-card ${isBest ? "seed-card-best" : ""}`}
                    key={`${seed}-${index}`}
                  >
                    <span className="seed-index num">#{index + 1}</span>
                    <GeneRow genes={seed} size="md" />
                    <span className="seed-score num" title={t ? "Оценка" : "Score"}>
                      {score}
                    </span>
                    <span
                      className={`seed-deficit ${deficit === 0 ? "seed-ideal" : ""}`}
                    >
                      {deficit === 0
                        ? t
                          ? "идеал"
                          : "ideal"
                        : t
                          ? `−${deficit} до цели`
                          : `${deficit} to goal`}
                    </span>
                    <button
                      type="button"
                      className="remove-button"
                      onClick={() => removeSeed(index)}
                      aria-label={
                        t ? `Удалить семя ${seed}` : `Remove seed ${seed}`
                      }
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="breeding-control-panel">
          <div className="panel breeding-options">
            <h2>{t ? "Параметры поиска" : "Search options"}</h2>

            <button
              type="button"
              className={`switch-row ${allowClones ? "switch-row-on" : ""}`}
              aria-pressed={allowClones}
              onClick={() => {
                setAllowClones((v) => !v);
                setPlans(null);
              }}
            >
              <span className="switch-box" aria-hidden="true">
                {allowClones && <Icon name="check" size={13} />}
              </span>
              <span>
                <strong>{t ? "Клонирование доступно" : "Cloning available"}</strong>
                <small>
                  {t
                    ? "Один и тот же генотип можно высаживать несколько раз (черенки)."
                    : "The same genotype can be planted multiple times (cuttings)."}
                </small>
              </span>
            </button>

            <p className="detail-hint">
              {allowClones
                ? t
                  ? "Поиск учитывает любые сочетания твоих генотипов, включая повторы. Выключи клонирование, если у тебя есть только реальные семена из списка."
                  : "Search considers any combination of your genotypes, including repeats. Turn cloning off if you only have the actual seeds listed."
                : t
                  ? "В схеме будут использованы только реальные семена из списка — каждое не больше одного раза."
                  : "The layout will only use the actual seeds listed — each at most once."}
            </p>

            <button
              type="button"
              className="primary-button breeding-search-button"
              onClick={searchPlans}
              disabled={seeds.length === 0 || (!allowClones && seeds.length < 2)}
            >
              <Icon name="search" size={16} />
              {t ? "Подобрать схему" : "Find a layout"}
            </button>

            {!allowClones && seeds.length < 2 && seeds.length === 1 && (
              <p className="detail-hint">
                {t
                  ? "Для скрещивания без клонирования нужно минимум 2 семени."
                  : "Breeding without cloning requires at least 2 seeds."}
              </p>
            )}
          </div>

          <div className="panel breeding-tips">
            <h2>{t ? "Как это работает" : "How it works"}</h2>
            <ol className="tips-list">
              <li>
                {t
                  ? "Плантатор — сетка 3×3. Растение в центре опыляется соседями сверху, снизу, слева и справа."
                  : "A planter is a 3×3 grid. The center plant is pollinated by its top, bottom, left and right neighbors."}
              </li>
              <li>
                {t
                  ? "Каждый сосед голосует своим геном в каждом слоте; одинаковые гены складывают вес."
                  : "Each neighbor votes with its gene in every slot; identical genes add their weights."}
              </li>
              <li>
                {t
                  ? "Соседи побеждают, только если их вес строго больше веса гена центра."
                  : "Neighbors win only if their weight is strictly greater than the center gene's weight."}
              </li>
              <li>
                {t
                  ? "Цель — клон GGGYYY: 3 гена роста и 3 гена урожая (75 очков)."
                  : "The goal is the GGGYYY clone: 3 growth and 3 yield genes (75 points)."}
              </li>
            </ol>
          </div>
        </div>
      </div>

      {plans !== null && lastSearched && (
        <div className="breeding-results">
          <div className="section-heading">
            <div>
              <h2>{t ? "Результат подбора" : "Breeding result"}</h2>
              <span>
                {lastSearched.clones
                  ? t
                    ? `Клонирование вкл · генотипов: ${lastSearched.distinct}`
                    : `Cloning on · genotypes: ${lastSearched.distinct}`
                  : t
                    ? `Без клонирования · семян: ${lastSearched.count}`
                    : `No cloning · seeds: ${lastSearched.count}`}
              </span>
            </div>
            <span className="live-label">
              <span className="status-dot" aria-hidden="true" />
              {t ? "ПЛАН ГОТОВ" : "PLAN READY"}
            </span>
          </div>

          {!bestPlan ? (
            <div className="empty-state">
              <div className="empty-icon" aria-hidden="true">
                <Icon name="dna" size={30} />
              </div>
              <h3>{t ? "Недостаточно семян" : "Not enough seeds"}</h3>
              <p>
                {t
                  ? "Для скрещивания без клонирования нужно минимум 2 семени в списке."
                  : "Breeding without cloning needs at least 2 seeds in the list."}
              </p>
            </div>
          ) : (
            <>
              <div className="panel breeding-plan-card">
                <div className="breeding-grid-wrap">
                  <div className="breeding-block-title">
                    <span className="eyebrow">{t ? "СХЕМА ПОСАДКИ" : "PLANTING LAYOUT"}</span>
                    <h3>{t ? "Плантатор 3×3" : "3×3 planter"}</h3>
                  </div>
                  <PlantGrid plan={bestPlan} language={language} />
                  <p className="detail-hint">
                    {t
                      ? "Угловые клетки можно оставить пустыми или засадить любыми другими семенами — на потомство в центре они не влияют."
                      : "Corner cells can stay empty or hold any other seeds — they do not affect the center offspring."}
                  </p>
                </div>

                <div className="breeding-offspring">
                  <div className="breeding-block-title">
                    <span className="eyebrow">{t ? "ПОТОМСТВО ЦЕНТРА" : "CENTER OFFSPRING"}</span>
                    <h3>{t ? "Новое семя" : "New seed"}</h3>
                  </div>

                  <div className="offspring-genes">
                    <GeneRow genes={bestPlan.offspring} size="lg" />
                  </div>

                  <div className="offspring-stats">
                    <div>
                      <span>{t ? "Оценка" : "Score"}</span>
                      <strong className="num">
                        {bestPlan.score}
                        <small> / 75</small>
                      </strong>
                    </div>
                    <div>
                      <span>{t ? "Прирост" : "Gain"}</span>
                      <strong
                        className={`num ${bestPlan.gain > 0 ? "gain-positive" : ""}`}
                      >
                        {bestPlan.gain > 0 ? `+${bestPlan.gain}` : bestPlan.gain}
                      </strong>
                    </div>
                    <div>
                      <span>{t ? "До GGGYYY" : "To GGGYYY"}</span>
                      <strong className="num">
                        {bestPlan.deficit === 0
                          ? t
                            ? "готово"
                            : "done"
                          : `−${bestPlan.deficit}`}
                      </strong>
                    </div>
                  </div>

                  {counts && (
                    <div className="offspring-counts">
                      {GENES.map((g) => (
                        <span className="count-pill" key={g}>
                          <GeneBadge gene={g} size="sm" />
                          <span className="num">× {counts[g]}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="offspring-actions">
                    <button
                      type="button"
                      className="primary-button"
                      onClick={() => {
                        addSeed(bestPlan.offspring);
                        setPlans(null);
                      }}
                      disabled={seeds.length >= MAX_SEEDS}
                    >
                      <Icon name="plus" size={16} />
                      {t ? "Добавить потомка в семена" : "Add offspring to seeds"}
                    </button>
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => {
                        setInput(bestPlan.offspring);
                        setMessage("");
                      }}
                    >
                      {t ? "Вставить в поле ввода" : "Put into input"}
                    </button>
                  </div>

                  {bestPlan.offspring === IDEAL_PLANT && (
                    <div className="ideal-banner" role="status">
                      <Icon name="crown" size={16} />
                      {t
                        ? "Получен идеальный клон GGGYYY — цель достигнута!"
                        : "The ideal GGGYYY clone is ready — goal reached!"}
                    </div>
                  )}
                  {idealReached && bestPlan.offspring !== IDEAL_PLANT && (
                    <p className="detail-hint">
                      {t
                        ? "В списке уже есть GGGYYY — можно просто клонировать его черенками."
                        : "You already have GGGYYY in the list — just clone it with cuttings."}
                    </p>
                  )}
                </div>
              </div>

              <div className="panel breeding-breakdown">
                <div className="section-heading">
                  <div>
                    <h2>{t ? "Разбор по слотам" : "Slot-by-slot breakdown"}</h2>
                    <span>
                      {t
                        ? "Как гены центра и соседей дали такой результат"
                        : "How center and neighbor genes produced this result"}
                    </span>
                  </div>
                </div>
                <SlotBreakdown plan={bestPlan} language={language} />
              </div>

              {otherPlans.length > 0 && (
                <div className="breeding-alternatives">
                  <div className="section-heading">
                    <div>
                      <h2>{t ? "Другие варианты" : "Other options"}</h2>
                      <span>
                        {t
                          ? "Альтернативные потомки из твоего набора семян"
                          : "Alternative offspring from your seed pool"}
                      </span>
                    </div>
                  </div>
                  <div className="alt-grid">
                    {otherPlans.map((plan) => (
                      <div className="alt-card" key={plan.offspring}>
                        <GeneRow genes={plan.offspring} size="sm" />
                        <span className="alt-score num">
                          {t ? "Оценка" : "Score"}: <strong>{plan.score}</strong>
                          {plan.gain > 0 && (
                            <em className="gain-positive"> (+{plan.gain})</em>
                          )}
                        </span>
                        <span className="alt-plan">
                          {t ? "Центр" : "Center"}: {plan.center} ·{" "}
                          {t ? "соседи" : "neighbors"}: {plan.neighbors.join(" ")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="notice" role="note">
        <Icon name="info" size={16} className="notice-icon" />
        <span>
          {t
            ? "Гены вводятся вручную: распознавание скриншота пока не подключено. Расчёт основан на модели генетики Rust с весами G/Y/H = 3 и W/X = 5; потомство каждого растения зависит только от его собственных генов и ортогональных соседей."
            : "Genes are entered manually: screenshot recognition is not connected yet. The calculation uses the Rust genetics model with weights G/Y/H = 3 and W/X = 5; each plant's offspring depends only on its own genes and orthogonal neighbors."}
        </span>
      </div>
    </section>
  );
}
