/**
 * Fee and tax engine. Works out what a transaction costs, from config/product.yaml only.
 *
 * With today's config every fee is zero and the e-levy rule is switched off (it was repealed
 * from 2 April 2025), so charges come out as zero. A future fee or levy is a config change,
 * not a code change.
 */
import { applyBasisPoints, Pesewas } from '../common/money';
import type { ChargeableType, ProductConfig } from '../config/product-config';

export interface TaxLine {
  code: string;
  description: string;
  amountPesewas: Pesewas;
}

export interface Charges {
  feePesewas: Pesewas;
  taxes: TaxLine[];
  totalTaxPesewas: Pesewas;
  /** What the payer is charged in total: amount + fee + tax. */
  totalDebitPesewas: Pesewas;
}

export interface ChargeContext {
  /**
   * How much of this type the payer has already sent today, for taxes with a daily
   * exempt allowance (the old e-levy exempted the first GH¢100 per day).
   */
  alreadySentTodayPesewas?: Pesewas;
}

export function calculateFee(config: ProductConfig, type: ChargeableType, amount: Pesewas): Pesewas {
  const rule = config.fees[type];
  let fee = rule.flatPesewas + applyBasisPoints(amount, rule.basisPoints);
  if (fee < rule.minPesewas) fee = rule.minPesewas;
  if (rule.maxPesewas > 0n && fee > rule.maxPesewas) fee = rule.maxPesewas;
  return fee;
}

export function calculateTaxes(
  config: ProductConfig,
  type: ChargeableType,
  amount: Pesewas,
  context: ChargeContext = {},
): TaxLine[] {
  const sentToday = context.alreadySentTodayPesewas ?? 0n;
  const lines: TaxLine[] = [];
  for (const rule of config.tax.rules) {
    if (!rule.enabled || rule.basisPoints === 0 || !rule.appliesTo.includes(type)) continue;
    // Only the part of the amount above the daily exempt allowance is taxed.
    const exemptLeft = rule.exemptDailyPesewas > sentToday ? rule.exemptDailyPesewas - sentToday : 0n;
    const taxable = amount > exemptLeft ? amount - exemptLeft : 0n;
    const tax = applyBasisPoints(taxable, rule.basisPoints);
    if (tax > 0n) lines.push({ code: rule.code, description: rule.description, amountPesewas: tax });
  }
  return lines;
}

export function calculateCharges(
  config: ProductConfig,
  type: ChargeableType,
  amount: Pesewas,
  context: ChargeContext = {},
): Charges {
  const feePesewas = calculateFee(config, type, amount);
  const taxes = calculateTaxes(config, type, amount, context);
  const totalTaxPesewas = taxes.reduce((sum, t) => sum + t.amountPesewas, 0n);
  return {
    feePesewas,
    taxes,
    totalTaxPesewas,
    totalDebitPesewas: amount + feePesewas + totalTaxPesewas,
  };
}
