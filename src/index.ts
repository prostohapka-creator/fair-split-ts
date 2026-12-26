export interface Share {
  participant: string
  weight: number
}

export interface Expense {
  id: string
  title: string
  /** Amount in minor currency units (e.g. cents) to avoid floating-point drift. */
  amountCents: number
  currency: string
  paidBy: string
  shares: Share[]
  date?: string
}

export interface Settlement {
  from: string
  to: string
  amountCents: number
}

/**
 * Splits an integer amount in cents across participants proportionally to weights.
 * Any remainder cents are distributed deterministically to the first N participants
 * so the sum of individual shares always equals `amountCents`.
 */
export function splitAmountCents(
  amountCents: number,
  shares: Share[],
): Map<string, number> {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new Error('amountCents must be a non-negative integer')
  }
  if (shares.length === 0) {
    throw new Error('shares must contain at least one participant')
  }

  const totalWeight = shares.reduce((sum, s) => {
    if (s.weight <= 0 || !Number.isFinite(s.weight)) {
      throw new Error(`Invalid share weight for ${s.participant}`)
    }
    return sum + s.weight
  }, 0)

  const result = new Map<string, number>()
  let allocated = 0

  for (const share of shares) {
    const exact = Math.floor((amountCents * share.weight) / totalWeight)
    result.set(share.participant, (result.get(share.participant) ?? 0) + exact)
    allocated += exact
  }

  let remainder = amountCents - allocated
  let idx = 0
  while (remainder > 0) {
    const participant = shares[idx % shares.length].participant
    result.set(participant, (result.get(participant) ?? 0) + 1)
    remainder -= 1
    idx += 1
  }

  return result
}

/**
 * Computes net balance in cents for each participant.
 * Positive balance = should receive money; negative = owes money.
 */
export function calculateBalances(expenses: Expense[]): Map<string, number> {
  const balances = new Map<string, number>()

  for (const expense of expenses) {
    balances.set(
      expense.paidBy,
      (balances.get(expense.paidBy) ?? 0) + expense.amountCents,
    )

    const split = splitAmountCents(expense.amountCents, expense.shares)
    for (const [participant, owed] of split.entries()) {
      balances.set(participant, (balances.get(participant) ?? 0) - owed)
    }
  }

  return balances
}

/**
 * Greedy settlement simplifier: matches largest debtor with largest creditor
 * to reduce the number of transfers required to settle all balances.
 */
export function simplifyDebts(balances: Map<string, number>): Settlement[] {
  const debtors: Array<{ name: string; amount: number }> = []
  const creditors: Array<{ name: string; amount: number }> = []

  for (const [name, balance] of balances.entries()) {
    if (balance < 0) {
      debtors.push({ name, amount: -balance })
    } else if (balance > 0) {
      creditors.push({ name, amount: balance })
    }
  }

  debtors.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
  creditors.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))

  const settlements: Settlement[] = []
  let i = 0
  let j = 0

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]
    const creditor = creditors[j]
    const transfer = Math.min(debtor.amount, creditor.amount)

    if (transfer > 0) {
      settlements.push({
        from: debtor.name,
        to: creditor.name,
        amountCents: transfer,
      })
    }

    debtor.amount -= transfer
    creditor.amount -= transfer

    if (debtor.amount === 0) i += 1
    if (creditor.amount === 0) j += 1
  }

  return settlements
}

export function formatCents(amountCents: number, currency: string): string {
  const sign = amountCents < 0 ? '-' : ''
  const abs = Math.abs(amountCents)
  const major = Math.floor(abs / 100)
  const minor = String(abs % 100).padStart(2, '0')
  return `${sign}${major}.${minor} ${currency}`
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

export function exportSettlementsToCsv(
  settlements: Settlement[],
  currency: string,
): string {
  const header = '"From","To","Amount","Currency"'
  const rows = settlements.map((s) => {
    const major = (s.amountCents / 100).toFixed(2)
    return [
      escapeCsvCell(s.from),
      escapeCsvCell(s.to),
      escapeCsvCell(major),
      escapeCsvCell(currency),
    ].join(',')
  })
  return [header, ...rows].join('\n')
}
