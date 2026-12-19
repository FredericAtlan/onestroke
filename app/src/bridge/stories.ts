// Three sentences per story, by scenario id. No amounts: figures come from the engine.
type Story = readonly [string, string, string];
export type Question = "well" | "default" | "cheat";

const S: Record<string, readonly [Question, ...Story]> = {
  F1: ["well", "An owner hires a builder and names a site manager to judge the work.", "The price is held safely before the first brick, and the builder puts up a bond.", "The builder says the job is done, the site manager agrees, and the money goes to the builder."],
  F2: ["well", "A small job: the owner and the builder agree without a site manager.", "The price is still held safely while the work is done.", "The owner checks the work himself and pays."],
  F3: ["default", "The builder takes the job and then never shows up.", "The deadline passes with nothing declared.", "An automatic timer, with no power over amounts, sends the money and the bond back to the owner."],
  F4: ["default", "The builder disappears and the automatic timer is switched off too.", "The owner is not stuck: the date written in the order still applies.", "He releases the refund himself."],
  F5: ["well", "The builder needs more time and the owner agrees to push the deadline.", "At the old date, a stranger tries to trigger the refund and is turned away.", "The work is finished within the new date and paid in full, without penalty."],
  F6: ["default", "The builder finishes, but late.", "Each period of delay takes a share of the price, as written when both signed.", "The site manager approves, the builder is paid the price minus the penalty, and the owner gets the penalty back."],
  F7: ["well", "A supplier delivers materials for the job and wants to be sure of being paid.", "His share is written into the order, and he signs it too.", "One approval pays the builder and the supplier at the same moment."],
  F8: ["well", "The owner wants a short warranty after the work.", "A small part of the price is kept back when the work is approved.", "If no defect is reported, anyone can release it to the builder when the warranty ends."],
  F9: ["default", "A swimming pool is built in five stages, each with its own order.", "The builder never delivers the third stage, so that money returns to the owner.", "A second builder takes over the stage and the pool is finished."],
  F10: ["default", "Owner, builder and site manager sign the whole plan at once.", "The stages finish on time, then late, then later still.", "Each stage carries its own penalty, and the owner gets the penalties back."],
  F11: ["well", "The builder needs cash to buy materials before starting.", "An advance written in the order leaves as soon as the owner signs.", "The rest is paid when the site manager approves."],
  F12: ["well", "The work is good except for a few finishing touches.", "The site manager approves most of it, and the rest of the money and of the bond stays held safely.", "Once the touches are done he lifts his reservations: the balance is then paid like any approval, after the contest period if one was signed."],
  F13: ["well", "The site manager leaves the project midway.", "Owner and builder both sign to appoint a new one.", "The former manager can no longer approve anything, and the new one does."],
  F14: ["default", "A plan of three stages is signed, and the builder declares each one after every penalty period.", "On each stage the penalty stops at the ceiling they had signed.", "The site manager approves what remains of each stage, and each side receives its share."],
  D1: ["cheat", "A stranger tries to approve the work in place of the site manager.", "Then the builder tries to approve his own work.", "Both are turned away and not a cent moves."],
  D2: ["cheat", "Two fake approvals are attempted on a finished job.", "Then the real site manager approves, and the builder is paid.", "Trying to approve a second time pays nothing more."],
  D3: ["default", "Two orders share the same final date.", "One is declared just before it, the other just after.", "The first is paid, the second is refused and refunded: the date is the date."],
  D4: ["default", "The service that usually presses the timer is down.", "A complete stranger presses it instead.", "The result is exactly the same, because the contract alone decides who receives the money."],
  D5: ["default", "The automatic timer runs out of fee money and cannot send anything.", "The held money does not move and stays safe.", "Someone else presses the timer and the owner is refunded."],
  D6: ["default", "Twenty-five orders miss the same deadline at once.", "Five unrelated people share the work of releasing them.", "Every single order is refunded by its own transaction, with no queue to unblock."],
  D7: ["default", "The owner contests the approval of the work.", "The money stays held safely while they talk.", "Owner and builder both sign a split, and it is applied at once."],
  D8: ["default", "The owner contests an approved job and no agreement is ever signed.", "Pressing the timer too soon does nothing.", "After the waiting period, the site manager's approval applies and the builder is paid."],
  D9: ["default", "The site manager refuses the work.", "Owner and builder do not reach an agreement.", "After the waiting period the refusal applies: the owner gets the money back, and the builder's bond."],
  D9B: ["default", "The builder declares the job done and the site manager never answers.", "The waiting period runs out in silence.", "Each side takes back its own money: nobody is punished for a referee who vanished."],
  D10: ["cheat", "Someone presses the timer before the date.", "Later it is pressed again after the money has already moved.", "The first attempt is refused and the second does nothing: nobody can be paid twice."],
  D11: ["cheat", "The owner changes his mind while the work is under way.", "He tries to take back the money that is held safely.", "He is turned away: only the signed rules can move it."],
  D12: ["default", "The builder receives an advance larger than his bond and disappears.", "The owner recovers what is still held, plus the bond.", "The rest is lost, a risk the screen shows before anyone signs."],
  D13: ["default", "The site manager approves most of the work and keeps reservations.", "Nobody ever comes back to finish.", "After the waiting period the reserved part returns to the owner, with its share of the bond."],
  D14: ["cheat", "The owner tries to swap the site manager on his own.", "Then the builder tries the same.", "Both are refused: changing the referee takes both signatures."],
  D15: ["default", "A defect appears during the warranty.", "The site manager reports it and the retention already held at that moment is frozen.", "Without a repair or an agreement, it goes back to the owner."],
  C1: ["well", "A gardener is paid for his time, up to a ceiling set aside by the owner.", "He checks in regularly and the pay grows second by second.", "He is paid up to the ceiling, with a small part released after the warranty."],
  C2: ["default", "The worker stops checking in.", "Time stops counting at the end of his last check-in.", "The owner stops the job: the worker is paid what he covered, not a second more, and the rest comes back."],
  C3: ["default", "The first worker leaves halfway.", "The owner stops the job, takes back what was not earned and hires a second worker with it.", "Each worker is paid for their own time."],
  C4: ["default", "The owner ends a time-paid job before the ceiling.", "What is already earned belongs to the worker.", "Everything else returns to the owner."],
  C5: ["default", "The owner pauses the job and forgets about it.", "Past the allowed pause, the worker may stop it himself.", "He gets what he had earned and the owner the rest."],
  C6: ["cheat", "The wrong people try to check in, to withdraw and to stop the job.", "Each attempt is turned away.", "Only the person entitled to each action can do it."],
  B1: ["well", "Three businesses owe each other in a circle and none has cash.", "Each records what it owes.", "The circle cancels itself out: every invoice is settled without any money."],
  B2: ["well", "Two businesses owe each other almost the same amount.", "Only one of them brings cash, just the difference.", "Both invoices are settled."],
  B3: ["well", "Five timber firms owe each other 46,000 in chains and put only 11,000 of cash into the circle.", "Paying everything or nothing settles nothing, and paying the largest first settles little.", "A matching program finds the set of invoices that can be settled together, and the contract checks it."],
  B4: ["well", "After the first round some invoices are still stuck.", "A financier advances cash for exactly the missing links.", "The next round settles all of them. The financier is repaid only from the borrowers' later surpluses, and can lose the amount drawn."],
  B5: ["well", "A workshop does a job for a haulier who only has to pay thirty days later.", "Once the work is accepted the invoice exists, and the workshop sells it to a financier at a discount.", "The workshop is paid early; the financier is paid if and when the haulier pays, here at the next round. The discount is a test price, not a market price."],
  B6: ["default", "A trader does not pay his invoice on time.", "The creditor claims from the guarantee fund the members feed.", "He is paid, and the trader may not buy on credit until he pays the fund back."],
  B7: ["cheat", "A matching program proposes to pay invoices the debtor cannot cover.", "The contract recomputes every balance and refuses.", "Only what can really be paid is settled."],
  B8: ["cheat", "Two matching programs compete on the same round.", "The better proposal replaces the other.", "Coming back with the worse one is refused."],
  B9: ["default", "A round opens and no matching program answers.", "Nothing moves during the window.", "The round ends and the debts remain, ready for the next one."],
  B10: ["cheat", "A debtor tries to take his cash out while a round is being settled.", "The contract holds it until the round ends.", "Nobody can empty the pot under the others' feet."],
  B11: ["cheat", "A creditor invents an invoice against another business.", "He cannot sign for the debtor.", "The fake debt never exists."],
  B12: ["default", "A member is excluded while he still owes money.", "He can no longer take new commitments.", "He still pays what he owes and settles his affairs."],
  L1: ["well", "A builder owes his sawmill, which owes its haulier.", "The owner approves the builder's work on credit: that approval becomes a debt.", "The owner pays in once, and a single netting transaction clears the whole chain at once."],
  L2: ["well", "The haulier also owes the owner for another job.", "The approved work closes the loop.", "Every invoice is settled without any money at all."],
  L3: ["default", "The same chain, but the site manager refuses the work.", "No debt is created for the job.", "The other invoices stay open: nobody can pay them, and a matching program that tries anyway is refused."],
};

export function story(id: string): { question: Question; sentences: Story } | undefined {
  const found = S[id];
  return found && { question: found[0], sentences: [found[1], found[2], found[3]] };
}

export const QUESTIONS: { key: Question; label: string }[] = [
  { key: "well", label: "All goes well" },
  { key: "default", label: "Someone defaults" },
  { key: "cheat", label: "Someone cheats" },
];

const WHY: Record<string, string> = {
  propose_order: "The terms are written down before any work starts, so nobody can quietly change them later.",
  sign_order: "From this signature the price is held safely: neither side can pull it back alone.",
  sign_plan: "Every stage is agreed and set aside at once, with its own deadline and penalty.",
  declare_delivery: "Lateness is measured at this moment, so a slow approval never penalises whoever did the work.",
  validate: "Only the named site manager can do this. He judges the work and never touches the money. Every approval, a lifting of reservations included, has its own contest period.",
  accept: "The payer can always approve the work and pay himself.",
  reject: "A refusal moves nothing yet. It records the site manager's last word.",
  contest: "A contest holds the money until both agree, or the waiting period ends.",
  settle: "Two signatures can end any disagreement at once.",
  execute: "Anyone can do this once the date has passed. The contract alone decides who receives what.",
  extend: "Only the payer can grant more time, and it costs the builder nothing.",
  replace_foreman: "Changing the referee takes both sides.",
  flag_defect: "During the warranty the site manager can freeze the retention already held at that moment. What is held back afterwards is not frozen.",
  clear_defect: "Once the defect is fixed, the site manager releases the freeze.",
  open_stream: "The ceiling is set aside first, so the worker knows the money exists.",
  check_in: "Time counts only while it is covered by a check-in.",
  withdraw: "Money that is earned or free can be taken out by its owner, and only by him.",
  stop: "Stopping splits the money on the spot: earned to the worker, the rest back to the owner.",
  pause: "A pause freezes the meter, but only for a limited time.",
  resume: "The meter starts again from this moment.",
  deposit: "Cash put into the circle can cover what invoices do not cancel.",
  register_debt: "Only the debtor can record a debt, so nobody can invent one against you.",
  close_round: "The list of invoices is frozen so everyone computes on the same facts.",
  propose: "Anyone may suggest which invoices to settle. The contract checks it and keeps only a better one.",
  finalize: "The best proposal is applied in one go: every invoice in it is paid whole, or none is.",
  offer_line: "An advance is aimed at one precise invoice chain, not handed out as free cash.",
  accept_line: "Borrowing takes the borrower's own signature.",
  offer_claim: "An invoice can be sold, at a price its holder chooses.",
  buy_claim: "The buyer now holds the invoice and the seller has his cash.",
  contribute: "Members feed a common fund that protects them against unpaid invoices.",
  claim_guarantee: "After the grace period the creditor may ask the fund to pay.",
  approve_claim: "The circle manager checks the claim before the fund pays, within a fixed cap.",
  reimburse: "Paying the fund back restores the right to buy on credit.",
  remove_member: "Leaving the circle never erases what is owed.",
  take_back: "A member who leaves takes back their contribution. A lender leaves only what is drawn on their credit lines, until it is repaid.",
};

export function why(kind: string, fn?: string, label = ""): string {
  if (fn === "sign_order" && /on credit/i.test(label)) return "On credit nothing is set aside: approving the work will create a debt of the buyer.";
  if (fn === "accept" && /invoice .* recorded/i.test(label)) return "Accepting the work records the invoice: the buyer now owes it on the due date.";
  if (fn === "finalize" && /nobody proposed|nothing settled/i.test(label)) return "With no valid proposal the round simply ends: every invoice stays as it was.";
  if (fn === "close_round" && /everyone is solvent|loop cancels|is paid|all invoices are settled/i.test(label)) {
    return "Every balance can be covered, so closing the round settles all the invoices at once.";
  }
  if (kind === "checked") return "The app reads the chain to confirm the state before going on.";
  return (fn && WHY[fn]) || "This is one of the signed rules of the order.";
}
