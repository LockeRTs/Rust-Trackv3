export const GENES = ["G", "Y", "H", "W", "X"] as const;
export type Gene = (typeof GENES)[number];

/** Вес гена при голосовании соседей: G/Y/H — 3, W/X — 5. */
export const GENE_WEIGHT: Record<Gene, number> = {
  G: 3,
  Y: 3,
  H: 3,
  W: 5,
  X: 5,
};

export const IDEAL_PLANT = "GGGYYY";

export function isGene(value: string): value is Gene {
  return (GENES as readonly string[]).includes(value);
}

export function isValidPlant(value: string): boolean {
  return /^[GYHWX]{6}$/.test(value);
}

export function normalizePlantInput(value: string): string {
  return value.toUpperCase().replace(/[^GYHWX]/g, "").slice(0, 6);
}

export function countGenes(plant: string): Record<Gene, number> {
  const counts: Record<Gene, number> = { G: 0, Y: 0, H: 0, W: 0, X: 0 };
  for (const ch of plant) {
    if (isGene(ch)) counts[ch] += 1;
  }
  return counts;
}

/**
 * Оценка растения (та же логика, что в rustbreeder):
 * G и Y — по 10, H — 2, W и X — 0, плюс бонус 5 за баланс min(G, Y).
 * Идеальный клон GGGYYY даёт 75 очков.
 */
export function scorePlant(plant: string): number {
  const c = countGenes(plant);
  return c.G * 10 + c.Y * 10 + c.H * 2 + Math.min(c.G, c.Y) * 5;
}

/** Сколько генов не хватает до идеала GGGYYY (дефицит G и Y). */
export function genesToIdeal(plant: string): number {
  const c = countGenes(plant);
  return Math.max(0, 3 - c.G) + Math.max(0, 3 - c.Y);
}

export type SlotResult = {
  gene: Gene;
  /** Ген соседей с максимальным суммарным весом. */
  neighborGene: Gene;
  neighborWeight: number;
  centerWeight: number;
  changed: boolean;
  /** Сколько соседей проголосовало за победивший ген. */
  neighborVotes: number;
};

/**
 * Один слот гена. Соседи «голосуют» своими генами (вес 3 или 5),
 * побеждает самый тяжёлый ген; он заменяет ген центра, только если строго тяжелее.
 */
export function breedSlot(center: Gene, neighbors: Gene[]): SlotResult {
  const weights: Record<Gene, number> = { G: 0, Y: 0, H: 0, W: 0, X: 0 };
  const votes: Record<Gene, number> = { G: 0, Y: 0, H: 0, W: 0, X: 0 };
  for (const gene of neighbors) {
    weights[gene] += GENE_WEIGHT[gene];
    votes[gene] += 1;
  }

  let neighborGene: Gene = "G";
  let bestWeight = -1;
  for (const gene of GENES) {
    if (weights[gene] > bestWeight) {
      bestWeight = weights[gene];
      neighborGene = gene;
    }
  }

  const centerWeight = GENE_WEIGHT[center];
  const changed = bestWeight > centerWeight;
  return {
    gene: changed ? neighborGene : center,
    neighborGene,
    neighborWeight: bestWeight,
    centerWeight,
    changed,
    neighborVotes: votes[neighborGene],
  };
}

/** Потомок центрального растения от соседей (гены не переходят между слотами). */
export function breed(center: string, neighbors: string[]): string {
  let offspring = "";
  for (let slot = 0; slot < 6; slot += 1) {
    const centerGene = center[slot] as Gene;
    const neighborGenes = neighbors.map((n) => n[slot] as Gene);
    offspring += breedSlot(centerGene, neighborGenes).gene;
  }
  return offspring;
}

export type BreedingPlan = {
  center: string;
  neighbors: string[];
  offspring: string;
  score: number;
  gain: number;
  deficit: number;
};

function comparePlans(a: BreedingPlan, b: BreedingPlan): number {
  if (b.score !== a.score) return b.score - a.score;
  if (a.deficit !== b.deficit) return a.deficit - b.deficit;
  if (a.neighbors.length !== b.neighbors.length) {
    return a.neighbors.length - b.neighbors.length;
  }
  return a.offspring.localeCompare(b.offspring);
}

/**
 * Ищет лучшие схемы посадки для одного поколения.
 * center + до 4 ортогональных соседей; остальные клетки плантатора на потомство не влияют.
 *
 * allowClones = true: каждый уникальный генотип можно клонировать (повторять).
 * allowClones = false: используются только реально добавленные семена (без повторов).
 */
export function findBestPlans(
  seeds: string[],
  allowClones: boolean,
  limit = 3
): BreedingPlan[] {
  const valid = seeds.filter(isValidPlant);
  if (valid.length === 0) return [];

  const bestOwnScore = Math.max(...valid.map(scorePlant));
  const byOffspring = new Map<string, BreedingPlan>();

  function consider(center: string, neighbors: string[]) {
    const offspring = breed(center, neighbors);
    const score = scorePlant(offspring);
    const plan: BreedingPlan = {
      center,
      neighbors: [...neighbors],
      offspring,
      score,
      gain: score - bestOwnScore,
      deficit: genesToIdeal(offspring),
    };
    const existing = byOffspring.get(offspring);
    if (!existing || comparePlans(plan, existing) < 0) {
      byOffspring.set(offspring, plan);
    }
  }

  if (allowClones) {
    const types = [...new Set(valid)];
    const maxNeighbors = Math.min(4, types.length === 1 ? 4 : 4);

    for (const center of types) {
      const picked: string[] = [];
      const walk = (start: number) => {
        if (picked.length >= 1) {
          consider(center, picked);
        }
        if (picked.length === maxNeighbors) return;
        for (let i = start; i < types.length; i += 1) {
          picked.push(types[i]);
          walk(i);
          picked.pop();
        }
      };
      walk(0);
    }
  } else {
    if (valid.length < 2) return [];
    const maxNeighbors = Math.min(4, valid.length - 1);
    const picked: string[] = [];

    const walkNeighbors = (
      centerIndex: number,
      start: number,
      need: number
    ) => {
      if (picked.length === need) {
        consider(valid[centerIndex], picked);
        return;
      }
      for (let i = start; i < valid.length; i += 1) {
        if (i === centerIndex) continue;
        picked.push(valid[i]);
        walkNeighbors(centerIndex, i + 1, need);
        picked.pop();
      }
    };

    for (let centerIndex = 0; centerIndex < valid.length; centerIndex += 1) {
      for (let need = 1; need <= maxNeighbors; need += 1) {
        picked.length = 0;
        walkNeighbors(centerIndex, 0, need);
      }
    }
  }

  return [...byOffspring.values()].sort(comparePlans).slice(0, limit);
}
