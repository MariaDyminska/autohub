import { round } from './valuation.js';

/**
 * КРЕДИТНИЙ КАЛЬКУЛЯТОР (ануїтетна схема).
 *
 *  S  — сума кредиту = ціна − перший внесок
 *  i  — місячна ставка = r / 12 / 100
 *  n  — строк у місяцях
 *  A  = S · i / (1 − (1 + i)^(−n))     — щомісячний платіж
 *  K  = S · c / 100                     — разова комісія банку
 *  П  = A·n + K − S                     — переплата
 *  Якщо r = 0 (розстрочка): A = S / n.
 */
export function annuityPayment(principal, annualRate, months) {
  if (principal <= 0) return 0;
  const i = annualRate / 12 / 100;
  if (i === 0) return principal / months;
  return (principal * i) / (1 - (1 + i) ** -months);
}

/** Перевіряє, чи підходять умови програмі. Повертає список причин відмови. */
export function checkEligibility(program, { price, downPayment, term }) {
  const reasons = [];
  const downPct = price > 0 ? (downPayment / price) * 100 : 0;
  if (downPct < program.minDownPct) reasons.push(`перший внесок від ${program.minDownPct} %`);
  if (term > program.maxTermMonths) reasons.push(`строк до ${program.maxTermMonths} міс.`);
  if (price - downPayment < program.minAmount) reasons.push(`сума кредиту від $${program.minAmount}`);
  return reasons;
}

export function calculateCredit(program, { price, downPayment, term }) {
  const principal = Math.max(0, price - downPayment);
  const monthly = annuityPayment(principal, program.rate, term);
  const commission = (principal * program.commissionPct) / 100;
  const totalPaid = monthly * term + commission;
  const reasons = checkEligibility(program, { price, downPayment, term });
  return {
    programId: program.id,
    bank: program.bank,
    name: program.name,
    rate: program.rate,
    term,
    downPayment: round(downPayment),
    principal: round(principal),
    monthly: round(monthly, 2),
    commission: round(commission, 2),
    totalPaid: round(totalPaid, 2),
    overpayment: round(totalPaid - principal, 2),
    eligible: reasons.length === 0,
    reasons,
  };
}

/** Порівняння всіх активних програм, найвигідніші (з найменшою переплатою) — першими. */
export function compareCredits(programs, params) {
  return programs
    .filter((p) => p.active)
    .map((p) => calculateCredit(p, params))
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.overpayment - b.overpayment);
}

/** Графік платежів: для кожного місяця — частина тіла кредиту, відсотки та залишок. */
export function paymentSchedule(principal, annualRate, months) {
  const i = annualRate / 12 / 100;
  const payment = annuityPayment(principal, annualRate, months);
  const rows = [];
  let balance = principal;
  for (let m = 1; m <= months; m += 1) {
    const interest = balance * i;
    let body = payment - interest;
    if (m === months) body = balance; // останній платіж закриває залишок
    balance = Math.max(0, balance - body);
    rows.push({ month: m, payment: round(body + interest, 2), interest: round(interest, 2), principal: round(body, 2), balance: round(balance, 2) });
  }
  return rows;
}
