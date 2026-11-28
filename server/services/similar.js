/**
 * Пошук схожих авто методом k найближчих сусідів (k-NN).
 * Відстань між авто a і b:
 *   d = √( ((Ya − Yb)/5)² + ((La − Lb)/100)² + ((Pa − Pb)/Pa)² ) + Δкузов + Δмарка
 * де Y — рік, L — пробіг (тис. км), P — ціна.
 * Нормування робить внесок кожної ознаки співставним.
 */
export function distance(a, b) {
  const dy = (Number(a.year) - Number(b.year)) / 5;
  const dl = (Number(a.mileage) - Number(b.mileage)) / 100;
  const dp = (Number(a.price) - Number(b.price)) / Math.max(Number(a.price), 1);
  let d = Math.sqrt(dy * dy + dl * dl + dp * dp);
  if (a.bodyType !== b.bodyType) d += 0.5;
  if (a.brandId !== b.brandId) d += 0.2;
  return d;
}

export function findSimilar(target, candidates, k = 4) {
  return candidates
    .filter((c) => c.id !== target.id)
    .map((c) => ({ item: c, d: distance(target, c) }))
    .sort((x, y) => x.d - y.d)
    .slice(0, k)
    .map((x) => ({ ...x.item, similarity: Math.round(100 / (1 + x.d)) }));
}
