import type { Sheets } from '../ui/Host';
import { DetailsForm } from './details';
import { Check, NewDebt, Pay, Receive, Settle, Transfer } from './pay';
import { BasketForm, CardForm, GoalForm, JobForm, Payday, SalaryForm } from './plan';
import { Update } from './update';
import { Cats, CardView, GoalView, How, Order, Restore, TxView } from './view';
import { WhatIf } from './whatif';

/** `read`: only shows things, so hidden amounts stay hidden there. */
export const SHEETS: Sheets = {
  pay: { C: Pay },
  in: { C: Receive },
  move: { C: Transfer },
  what: { C: WhatIf },
  settle: { C: Settle },
  debt: { C: NewDebt },
  check: { C: Check },
  basket: { C: BasketForm },
  job: { C: JobForm },
  goal: { C: GoalForm },
  cardx: { C: CardForm },
  details: { C: DetailsForm },
  salary: { C: SalaryForm },
  payday: { C: Payday },
  how: { C: How, read: true },
  card: { C: CardView, read: true },
  goalv: { C: GoalView, read: true },
  txv: { C: TxView, read: true },
  cats: { C: Cats },
  order: { C: Order },
  restore: { C: Restore },
  update: { C: Update },
};
