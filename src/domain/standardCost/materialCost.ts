import Decimal from 'decimal.js';
import type { MaterialLine, MaterialLineResult, MaterialResult, Warning } from './types';
import { f, r4, working } from './working';

const SRC = 'Slide 115 · Material cost calculation; Manual §7.1, §14.2';

/**
 * Standard material cost per kg of finished output (slide 115):
 *   line cost  = cost per kg x (kg of the item per 100 kg output / 100)
 *   scrap return enters with a negative sign (credit at its own standard cost)
 *   net        = sum(ingoing lines) - scrap return credit
 *   total yield = 100 / ingoing kg per 100 kg output
 */
export function materialCost(lines: MaterialLine[], warnings: Warning[] = []): MaterialResult {
  const results: MaterialLineResult[] = lines.map((l) => {
    const sign = l.kind === 'scrapReturn' ? -1 : 1;
    const factor = new Decimal(l.kgPer100).div(100);
    const v = new Decimal(l.varPerKg).mul(factor).mul(sign);
    const fx = new Decimal(l.fixedPerKg).mul(factor).mul(sign);
    const total = v.plus(fx);
    return {
      line: l,
      varCost: r4(v), fixedCost: r4(fx), totalCost: r4(total),
      working: working(
        `mat-${l.id}`,
        `${l.kind === 'scrapReturn' ? 'Scrap return credit' : 'Ingoing product'} ${l.itemCode}`,
        `cost per kg x kg per 100 kg output / 100${l.kind === 'scrapReturn' ? ' x (-1 credit)' : ''}`,
        `(${f(l.varPerKg)} + ${f(l.fixedPerKg)}) x ${f(l.kgPer100)} / 100${sign < 0 ? ' x -1' : ''} = ${f(r4(total))}`,
        r4(total), 'per kg output',
        [
          { name: 'Variable cost per kg', value: l.varPerKg },
          { name: 'Fixed cost per kg', value: l.fixedPerKg },
          { name: 'kg per 100 kg output', value: l.kgPer100 },
        ],
        SRC,
      ),
    };
  });

  const ingoing = lines.filter((l) => l.kind === 'ingoing');
  const kgIn = ingoing.reduce((s, l) => s.plus(l.kgPer100), new Decimal(0));
  if (ingoing.length === 0) warnings.push({ level: 'error', code: 'MAT-01', message: 'No ingoing product defined: material cost cannot be calculated.' });
  if (kgIn.gt(0) && kgIn.lt(100)) warnings.push({ level: 'error', code: 'MAT-02', message: `Ingoing kg per 100 kg output is ${kgIn.toString()} (< 100): yield above 100% is not possible.` });
  const scrapKg = lines.filter((l) => l.kind === 'scrapReturn').reduce((s, l) => s.plus(l.kgPer100), new Decimal(0));
  if (kgIn.gt(0) && scrapKg.gt(kgIn.minus(100))) warnings.push({ level: 'warn', code: 'MAT-03', message: `Scrap return (${scrapKg.toString()} kg) exceeds the ingoing loss (${kgIn.minus(100).toString()} kg per 100 kg output).` });

  const sum = (k: 'varCost' | 'fixedCost' | 'totalCost'): number =>
    r4(results.reduce((s, r) => s.plus(r[k]), new Decimal(0)));
  const gross = r4(results.filter((r) => r.line.kind === 'ingoing').reduce((s, r) => s.plus(r.totalCost), new Decimal(0)));
  const total = sum('totalCost');
  const yieldPct = kgIn.gt(0) ? r4(new Decimal(100).div(kgIn).mul(100)) : 0;
  return {
    lines: results, variable: sum('varCost'), fixed: sum('fixedCost'), total, gross, totalYieldPct: yieldPct,
    working: working(
      'mat-total', 'Standard material cost', 'sum(ingoing lines) - scrap return credit',
      `${f(gross)} - ${f(r4(gross - total))} = ${f(total)}`, total, 'per kg output',
      [{ name: 'Ingoing kg per 100 kg output', value: kgIn.toString() }, { name: 'Total yield %', value: f(yieldPct) }],
      SRC,
    ),
  };
}
