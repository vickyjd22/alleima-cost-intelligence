import Decimal from 'decimal.js';
import type { ProductivityTable, RateCard, Routing, StandardCostResult, Warning, Working } from './types';
import { materialCost } from './materialCost';
import { conversionCost } from './conversionCost';
import { f, r4, working } from './working';

export interface StandardCostInput {
  routing: Routing;
  tables: Record<string, ProductivityTable>;
  cards: Record<string, RateCard>;
}

/**
 * Standard cost per kg of finished product (slide 115 "Sum Std conversion cost and std material cost").
 * Pure and deterministic: the same inputs always give the same result, and every figure
 * carries a Working record for the "Show the working" panel.
 */
export function standardCost(input: StandardCostInput): StandardCostResult {
  const warnings: Warning[] = [];
  const material = materialCost(input.routing.materials, warnings);
  const conversion = conversionCost(input.routing.ops, input.tables, input.cards, warnings);
  const variable = r4(new Decimal(material.variable).plus(conversion.variable));
  const fixed = r4(new Decimal(material.fixed).plus(conversion.fixed));
  const total = r4(new Decimal(material.total).plus(conversion.total));
  const totalWorking = working(
    'std-total', 'Standard cost per kg', 'standard material cost + standard conversion cost',
    `${f(material.total)} + ${f(conversion.total)} = ${f(total)}`, total, 'per kg output',
    [
      { name: 'Standard material cost', value: material.total },
      { name: 'Standard conversion cost', value: conversion.total },
      { name: 'Variable part', value: variable },
      { name: 'Fixed part', value: fixed },
    ],
    'Slide 115 · Sum Std conversion cost and std material cost; Manual §7.1',
  );
  const convWorking = working(
    'conv-total', 'Standard conversion cost', 'sum of operation costs (variable + fixed)',
    `${f(conversion.variable)} + ${f(conversion.fixed)} = ${f(conversion.total)}`, conversion.total, 'per kg output',
    [{ name: 'Operations charged', value: conversion.ops.filter((o) => o.op.charged).length }],
    'Slide 115 · Sum Std conversion cost; Manual §15.1',
  );
  const workings: Working[] = [totalWorking, material.working, convWorking, ...material.lines.map((l) => l.working), ...conversion.ops.map((o) => o.working)];
  return {
    productId: input.routing.productId,
    routingVersion: input.routing.version,
    material, conversion, variable, fixed, total,
    totalYieldPct: material.totalYieldPct,
    warnings, workings,
  };
}

export const hasErrors = (r: StandardCostResult): boolean => r.warnings.some((w) => w.level === 'error');
