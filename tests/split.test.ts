import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  calculateBalances,
  exportSettlementsToCsv,
  formatCents,
  simplifyDebts,
  splitAmountCents,
  type Expense,
} from '../src/index.ts'

describe('splitAmountCents', () => {
  it('splits evenly and distributes remainder cents deterministically', () => {
    const split = splitAmountCents(1000, [
      { participant: 'Alice', weight: 1 },
      { participant: 'Bob', weight: 1 },
      { participant: 'Carol', weight: 1 },
    ])

    assert.equal(split.get('Alice'), 334)
    assert.equal(split.get('Bob'), 333)
    assert.equal(split.get('Carol'), 333)
  })

  it('supports weighted shares', () => {
    const split = splitAmountCents(1200, [
      { participant: 'Alice', weight: 2 },
      { participant: 'Bob', weight: 1 },
    ])

    assert.equal(split.get('Alice'), 800)
    assert.equal(split.get('Bob'), 400)
  })

  it('rejects negative or non-integer amounts', () => {
    assert.throws(() =>
      splitAmountCents(12.5, [{ participant: 'Alice', weight: 1 }]),
    )
    assert.throws(() =>
      splitAmountCents(-100, [{ participant: 'Alice', weight: 1 }]),
    )
  })
})

describe('calculateBalances & simplifyDebts', () => {
  it('reduces multi-person expenses to minimal transfers', () => {
    const expenses: Expense[] = [
      {
        id: '1',
        title: 'Hotel',
        amountCents: 9000,
        currency: 'EUR',
        paidBy: 'Alice',
        shares: [
          { participant: 'Alice', weight: 1 },
          { participant: 'Bob', weight: 1 },
          { participant: 'Carol', weight: 1 },
        ],
      },
      {
        id: '2',
        title: 'Dinner',
        amountCents: 3000,
        currency: 'EUR',
        paidBy: 'Bob',
        shares: [
          { participant: 'Alice', weight: 1 },
          { participant: 'Bob', weight: 1 },
          { participant: 'Carol', weight: 1 },
        ],
      },
    ]

    const balances = calculateBalances(expenses)
    assert.equal(balances.get('Alice'), 5000)
    assert.equal(balances.get('Bob'), -1000)
    assert.equal(balances.get('Carol'), -4000)

    const settlements = simplifyDebts(balances)
    assert.deepEqual(settlements, [
      { from: 'Carol', to: 'Alice', amountCents: 4000 },
      { from: 'Bob', to: 'Alice', amountCents: 1000 },
    ])
  })
})

describe('formatting and CSV export', () => {
  it('formats cents cleanly', () => {
    assert.equal(formatCents(1205, 'USD'), '12.05 USD')
    assert.equal(formatCents(-50, 'EUR'), '-0.50 EUR')
  })

  it('escapes formula injection in CSV export', () => {
    const csv = exportSettlementsToCsv(
      [{ from: '=Bob', to: 'Alice', amountCents: 1550 }],
      'USD',
    )
    const lines = csv.split('\n')
    assert.equal(lines[0], '"From","To","Amount","Currency"')
    assert.equal(lines[1], `"'=Bob","Alice","15.50","USD"`)
  })
})
