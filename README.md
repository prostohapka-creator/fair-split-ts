# fair-split-ts

Zero-dependency TypeScript library for splitting shared group expenses in integer minor units (cents) and minimizing settlement transfers.

## Features
- Exact integer-cent splitting with deterministic remainder distribution (no floating-point drift)
- Weighted and equal shares
- Greedy debt simplification (minimum-transfer settlement)
- Safe CSV export with spreadsheet formula-injection protection

## Quick Start

```bash
npm install
npm test
npm run check-types
```

## Example

```ts
import { calculateBalances, simplifyDebts, formatCents } from './src/index.js'

const balances = calculateBalances([
  {
    id: '1',
    title: 'Trip groceries',
    amountCents: 6000,
    currency: 'EUR',
    paidBy: 'Alice',
    shares: [
      { participant: 'Alice', weight: 1 },
      { participant: 'Bob', weight: 1 },
      { participant: 'Carol', weight: 1 },
    ],
  },
])

for (const s of simplifyDebts(balances)) {
  console.log(`${s.from} -> ${s.to}: ${formatCents(s.amountCents, 'EUR')}`)
}
```

## License
MIT
