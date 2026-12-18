import { notFound, redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { complianceEnabled } from "@/lib/compliance/facts"
import { SCHEDULE_2 } from "@/lib/compliance/prescribed"
import { formatCurrency } from "@/lib/utils"
import type { Profile, SaleContract } from "@/lib/types"
import { PrintBar } from "../../print-bar"

const money = (n: number | null) => (n === null ? "" : formatCurrency(n))

// Regs r 23 and Schedule 2: the prescribed agreement for a used car sale.
export default async function ContractPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>()
  if (!profile || !complianceEnabled(profile)) notFound()
  const { data: c } = await supabase.from("sale_contracts").select("*").eq("id", id).eq("user_id", user.id).maybeSingle<SaleContract>()
  if (!c) notFound()

  const s = SCHEDULE_2
  const tradeInNet = c.trade_in_allowance - c.trade_in_payout
  const charges = (c.transfer_fee ?? 0) + (c.duty ?? 0) + c.registration_amount
  const total = (c.price ?? 0) + c.other_charges + (c.charges_paid_by === "purchaser" ? charges : 0)
  const particulars: [string, string][] = [
    [s.particulars[0], c.negotiated_by],
    [s.particulars[1], c.vehicle_description],
    [s.particulars[2], c.rego ? `Registration ${c.rego}` : `VIN ${c.vin}`],
    [s.particulars[3], [
      `Price ${money(c.price)}`,
      c.other_charges ? `Other charges ${money(c.other_charges)}` : "",
      `Deposit paid ${money(c.deposit)}`,
      c.payment_terms,
      c.trade_in_description ? `Trade-in: ${c.trade_in_description}, allowance ${money(c.trade_in_allowance)}${c.trade_in_payout ? `, less payout ${money(c.trade_in_payout)} to ${c.trade_in_financier}, net ${money(tradeInNet)}` : ""}` : "",
    ].filter(Boolean).join(". ")],
    [s.particulars[4], `Transfer fee ${money(c.transfer_fee)}, duty ${money(c.duty)}${c.registration_amount ? `, registration ${money(c.registration_amount)}` : ""}, paid by the ${c.charges_paid_by}`],
    [s.particulars[5], c.odometer_at_signing !== null ? `${c.odometer_at_signing.toLocaleString()} ${c.odometer_unit}` : ""],
    [s.particulars[6], c.odometer_believed_true === null ? "" : c.odometer_believed_true ? "The trader believes the recorded distance is true" : "The trader does NOT believe the recorded distance is true"],
    [s.particulars[7], `LMCT ${c.lmct}`],
    [s.particulars[8], String(c.serial_no)],
  ]

  return (
    <main className="mx-auto max-w-[190mm] bg-white text-black p-8 print:p-0 text-[10pt] leading-snug">
      <PrintBar back={`/dashboard/compliance/contracts/${c.id}`} note={c.status === "draft" ? "Draft: print, have both parties sign, then mark it signed." : "Give the buyer a signed copy at the time of sale (Act s 41(2)(b))."} />

      <header className="flex justify-between gap-4 border-b border-black pb-2">
        <div>
          <p className="font-bold text-[12pt]">{profile.dealer_name}</p>
          <p>{profile.address}</p>
          <p>LMCT {profile.lmct}{profile.abn ? ` · ABN ${profile.abn}` : ""}</p>
        </div>
        <div className="text-right">
          <p className="font-bold text-[12pt]">Agreement for the sale of a used motor car</p>
          <p>Serial number {c.serial_no}</p>
        </div>
      </header>

      {c.buyer_type !== "trader" && (
        <section className="mt-3 border-2 border-black p-3">
          <h2 className="text-center font-bold">{s.coolingOff.heading}</h2>
          <p className="text-center">{s.coolingOff.act}</p>
          {s.coolingOff.body.map(t => <p key={t} className="mt-1">{t}</p>)}
          <p className="mt-1 font-semibold">{s.coolingOff.exceptionsHeading}</p>
          <ul className="list-disc pl-6">{s.coolingOff.exceptions.map(t => <li key={t}>{t}</li>)}</ul>
          <p className="mt-2 text-center font-bold">{s.coolingOff.warning}</p>
        </section>
      )}

      <section className="mt-3">
        <h2 className="font-bold">Purchaser</h2>
        <p>{c.buyer_name}, {c.buyer_address}{c.buyer_phone ? ` · ${c.buyer_phone}` : ""}{c.buyer_email ? ` · ${c.buyer_email}` : ""}</p>
      </section>

      <section className="mt-3">
        <h2 className="font-bold">A. Particulars</h2>
        <table className="w-full border-collapse">
          <tbody>
            {particulars.map(([label, value], i) => (
              <tr key={i} className="border-t border-black/40 align-top">
                <td className="py-1 pr-2 w-6">({i + 1})</td>
                <td className="py-1 pr-3 w-[45%] text-[8.5pt]">{label}</td>
                <td className="py-1 font-medium">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 font-semibold">Total payable by the purchaser: {money(total)}{tradeInNet ? `, less net trade-in ${money(tradeInNet)}` : ""}</p>
        {c.delivery_date && <p>Delivery date: {c.delivery_date}</p>}
        {c.finance_required && <p>Subject to finance: {money(c.finance_amount)} of {c.finance_type} from {c.finance_lender}, approval by {c.finance_by}.</p>}
        <p>Amount forfeited if the agreement is lawfully terminated for the purchaser&apos;s breach (clause 5(1)): {money(c.forfeit_amount)}</p>
      </section>

      <section className="mt-3">
        <h2 className="font-bold">Promises made to the purchaser</h2>
        <p className="whitespace-pre-wrap">{c.promises || "None"}</p>
      </section>

      {c.buyer_type !== "trader" && (
        <>
          <section className="mt-3 break-inside-avoid">
            <h2 className="font-bold">B. Warranty Information</h2>
            <p className="font-semibold">{s.warranty.heading}</p>
            <p>{s.warranty.intro}</p>
            <p className="mt-1">{s.warranty.question}</p>
            <p className="font-bold">{c.warranty_applies ? "☒ Yes   ☐ No" : "☐ Yes   ☒ No"}</p>
            <p className="mt-1 font-semibold">{s.warranty.coveredHeading}</p>
            {s.warranty.covered.map(t => <p key={t}>{t}</p>)}
            <p className="mt-1 font-semibold">{s.warranty.notCoveredHeading}</p>
            <p>{s.warranty.notCovered}</p>
            <p className="mt-1 font-semibold">{s.warranty.aclHeading}</p>
            <p>{s.warranty.acl}</p>
          </section>

          <section className="mt-3">
            <h2 className="font-bold">C. Terms and conditions</h2>
            {s.terms.map(t => (
              <div key={t.heading} className="mt-1 break-inside-avoid">
                <p className="font-semibold">{t.heading}</p>
                {t.clauses.map(x => <p key={x}>{x}</p>)}
              </div>
            ))}
            <p className="mt-2 italic">{s.note}</p>
          </section>
        </>
      )}

      <section className="mt-6 grid grid-cols-2 gap-8 break-inside-avoid">
        <div>
          <div className="border-b border-black h-10" />
          <p>Signed for the motor car trader · Date</p>
        </div>
        <div>
          <div className="border-b border-black h-10" />
          <p>Signed by the purchaser · Date</p>
        </div>
      </section>
    </main>
  )
}
