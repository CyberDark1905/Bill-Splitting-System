// All money values are integer sen (RM12.50 === 1250) to avoid floating-point errors.

export interface Friend {
  id: string
  name: string
}

export interface Item {
  id: string
  name: string
  /** Line total in sen (e.g. "3x Teh Ais RM9.00" → 900) */
  priceSen: number
  qty: number
  /** Friend ids. More than one means the item is shared equally. */
  assignees: string[]
}

export interface Charge {
  id: string
  /** e.g. "Service 10%", "SST 6%", "Discount", "Rounding" */
  label: string
  /** Negative for discounts */
  amountSen: number
  /**
   * When set (e.g. 10 for "Service 10%"), amountSen is kept equal to this percent of the
   * items total and recalculates whenever items change. null/undefined = fixed amount.
   */
  percent?: number | null
  /** Friend ids who share this charge equally. Defaults to every participant. */
  sharedBy: string[]
}

export interface Bill {
  id: string
  title: string
  /** ISO date string (yyyy-mm-dd) */
  date: string
  /** Snapshot of the people on this bill, so history survives renaming/deleting saved friends. */
  participants: Friend[]
  /** Who paid the whole bill (usually you). */
  payerId: string | null
  items: Item[]
  charges: Charge[]
  /** Optional total printed on the receipt, used to double-check the maths. */
  receiptTotalSen: number | null
  /** friendId → has paid you back */
  paid: Record<string, boolean>
  /** Include the payer's own line, labelled "(me)", in the copy text. */
  includePayerInText: boolean
  createdAt: number
}
