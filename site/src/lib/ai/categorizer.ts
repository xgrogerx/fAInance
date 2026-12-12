/**
 * Автокатегории: наивный Байес по буквенным n-граммам описания операции.
 * Та же идея, что в Python-прототипе (HashingVectorizer + MultinomialNB):
 * модель учится на истории операций и на исправлениях пользователя (они весят больше).
 */
import type { CategoryId, Correction, Transaction } from "../types";

const CORRECTION_WEIGHT = 5;

function ngrams(text: string): string[] {
  const out: string[] = [];
  for (const word of text.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, " ").split(" ").filter(Boolean)) {
    if (/^\d+$/.test(word)) continue; // номера чеков ничего не говорят о категории
    const w = ` ${word} `;
    for (let n = 2; n <= 4; n++) for (let i = 0; i + n <= w.length; i++) out.push(w.slice(i, i + n));
  }
  return out;
}

export class NaiveBayes {
  private counts = new Map<CategoryId, Map<string, number>>();
  private totals = new Map<CategoryId, number>();
  private docs = new Map<CategoryId, number>();
  private vocab = new Set<string>();
  private nDocs = 0;

  learn(text: string, cat: CategoryId, weight = 1) {
    const grams = ngrams(text);
    const c = this.counts.get(cat) ?? new Map<string, number>();
    for (const g of grams) {
      c.set(g, (c.get(g) ?? 0) + weight);
      this.vocab.add(g);
    }
    this.counts.set(cat, c);
    this.totals.set(cat, (this.totals.get(cat) ?? 0) + grams.length * weight);
    this.docs.set(cat, (this.docs.get(cat) ?? 0) + weight);
    this.nDocs += weight;
  }

  predict(text: string): { category: CategoryId; confidence: number } | null {
    if (!this.nDocs) return null;
    const grams = ngrams(text);
    const V = this.vocab.size;
    const scores: [CategoryId, number][] = [];
    for (const [cat, c] of this.counts) {
      let s = Math.log((this.docs.get(cat) ?? 0) / this.nDocs);
      const total = this.totals.get(cat) ?? 0;
      for (const g of grams) s += Math.log(((c.get(g) ?? 0) + 1) / (total + V)); // сглаживание Лапласа
      scores.push([cat, s]);
    }
    const max = Math.max(...scores.map((x) => x[1]));
    const exp = scores.map(([c, s]) => [c, Math.exp(s - max)] as const);
    const sum = exp.reduce((a, x) => a + x[1], 0);
    const [category, best] = exp.reduce((a, x) => (x[1] > a[1] ? x : a));
    return { category, confidence: best / sum };
  }
}

export function trainCategorizer(transactions: Transaction[], corrections: Correction[]): NaiveBayes {
  const nb = new NaiveBayes();
  for (const t of transactions) if (!t.needsReview) nb.learn(t.description, t.category);
  for (const c of corrections) nb.learn(c.description, c.category, CORRECTION_WEIGHT);
  return nb;
}
