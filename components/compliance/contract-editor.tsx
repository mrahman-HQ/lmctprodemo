"use client"

import { useState, useTransition, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { formatCurrency } from "@/lib/utils"
import type { Deadline } from "@/lib/compliance/deal"
import type { Finding } from "@/lib/compliance/gates"
import type { SaleContract } from "@/lib/types"
import {
  coolOff, deliverContract, recordEvent, recordRefundPaid, saveDraft, signContract, terminateContract,
  type ActionResult, type DraftInput,
} from "@/app/dashboard/compliance/contracts/actions"

interface Props {
  contract: SaleContract
  today: string
  missing: string[]
  readiness: Finding[]
  deadlines: Deadline[]
  maxForfeit: number | null
  retention: number | null
  odometerNow: number
  registered: boolean
}

const str = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v))
const selectClass = "w-full h-9 rounded-md border border-border bg-transparent px-2 text-sm"

function Findings({ items }: { items: Finding[] }) {
  if (!items.length) return null
  return (
    <ul className="space-y-1">
      {items.map(f => (
        <li key={f.code} className="flex items-start gap-2 text-sm">
          <Badge variant={f.level === "block" ? "destructive" : "secondary"} className="shrink-0">{f.level === "block" ? "Blocks" : "Check"}</Badge>
          <span>{f.message} <span className="text-muted-foreground">({f.source})</span></span>
        </li>
      ))}
    </ul>
  )
}

function useAction() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [findings, setFindings] = useState<Finding[]>([])
  function act(fn: () => Promise<ActionResult>, ok: string) {
    start(async () => {
      const r = await fn()
      setFindings(r.findings ?? [])
      if (r.error) toast.error(r.error)
      else {
        toast.success(ok)
        router.refresh()
      }
    })
  }
  return { pending, findings, act }
}

function Row({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>
}

export function ContractEditor(p: Props) {
  const c = p.contract
  const { pending, findings, act } = useAction()
  const [d, setD] = useState<DraftInput>({
    negotiated_by: c.negotiated_by,
    buyer_type: c.buyer_type,
    buyer_name: c.buyer_name,
    buyer_address: c.buyer_address,
    buyer_date_of_birth: c.buyer_date_of_birth ?? "",
    buyer_email: c.buyer_email,
    buyer_phone: c.buyer_phone,
    vehicle_description: c.vehicle_description,
    price: str(c.price),
    other_charges: str(c.other_charges),
    payment_terms: c.payment_terms,
    deposit: str(c.deposit),
    trade_in_description: c.trade_in_description,
    trade_in_allowance: str(c.trade_in_allowance),
    trade_in_payout: str(c.trade_in_payout),
    trade_in_financier: c.trade_in_financier,
    registration_amount: str(c.registration_amount),
    charges_paid_by: c.charges_paid_by,
    odometer_at_signing: str(c.odometer_at_signing),
    odometer_believed_true: c.odometer_believed_true === null ? "" : c.odometer_believed_true ? "yes" : "no",
    promises: c.promises,
    finance_required: c.finance_required,
    finance_lender: c.finance_lender,
    finance_amount: str(c.finance_amount),
    finance_type: c.finance_type,
    finance_by: c.finance_by ?? "",
    delivery_date: c.delivery_date ?? "",
    forfeit_amount: str(c.forfeit_amount),
  })
  const set = (k: keyof DraftInput) => (e: { target: { value: string } }) => setD(prev => ({ ...prev, [k]: e.target.value }))
  const draft = c.status === "draft"

  // Called as a function, not rendered as a component, so inputs keep focus while typing.
  const field = ({ k, label, type = "text", hint }: { k: keyof DraftInput; label: string; type?: string; hint?: string }) => (
    <div className="space-y-1">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} type={type} value={d[k] as string} onChange={set(k)} disabled={!draft} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-4 flex flex-wrap items-center gap-3 text-sm">
          <Badge variant="outline" className="capitalize">{c.status.replace("_", " ")}</Badge>
          {c.price !== null && <span>Price {formatCurrency(c.price)}</span>}
          {c.duty !== null && <span>Duty {formatCurrency(c.duty)}</span>}
          {c.transfer_fee !== null && <span>Transfer fee {formatCurrency(c.transfer_fee)}</span>}
          <span>Warranty: {c.warranty_applies ? "Yes" : "No"}</span>
          {c.signed_at && <span>Signed {c.signed_at.slice(0, 10)}</span>}
          {c.cooling_off_ends_on && <span>Cooling-off ends {c.cooling_off_ends_on}</span>}
          {c.delivered_on && <span>Delivered {c.delivered_on}</span>}
        </CardContent>
      </Card>

      <Findings items={findings} />

      <Card>
        <CardHeader><CardTitle className="text-base">Particulars {draft ? "" : "(locked once signed)"}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Row>
            {field({ k: "negotiated_by", label: "(1) Trader, or employee who negotiated" })}
            <div className="space-y-1">
              <Label htmlFor="buyer_type">Buyer is</Label>
              <select id="buyer_type" className={selectClass} value={d.buyer_type} onChange={set("buyer_type")} disabled={!draft}>
                <option value="individual">A private person</option>
                <option value="body_corporate">A company (no cooling-off)</option>
                <option value="employee">Our employee (no warranty)</option>
                <option value="trader">A licensed trader (no Schedule 2 terms)</option>
              </select>
            </div>
          </Row>
          <Row>
            {field({ k: "buyer_name", label: "Buyer name" })}
            {field({ k: "buyer_date_of_birth", label: "Buyer date of birth", type: "date", hint: "Under 18 cannot buy (s 37)" })}
          </Row>
          {field({ k: "buyer_address", label: "Buyer address" })}
          <Row>
            {field({ k: "buyer_email", label: "Buyer email", type: "email" })}
            {field({ k: "buyer_phone", label: "Buyer phone" })}
          </Row>
          {field({ k: "vehicle_description", label: "(2) Description of the car" })}
          <p className="text-sm text-muted-foreground">(3) {c.rego ? `Registration ${c.rego}` : `VIN ${c.vin || "missing, add it in Stock"}`}</p>
          <Row>
            {field({ k: "price", label: "(4) Price ($)", type: "number" })}
            {field({ k: "other_charges", label: "Other charges ($)", type: "number" })}
          </Row>
          <Row>
            {field({ k: "deposit", label: "Deposit paid ($)", type: "number" })}
            {field({ k: "payment_terms", label: "When and how the balance is paid" })}
          </Row>
          <Row>
            {field({ k: "trade_in_description", label: "Trade-in (car and rego)" })}
            {field({ k: "trade_in_allowance", label: "Trade-in allowance ($)", type: "number" })}
          </Row>
          <Row>
            {field({ k: "trade_in_payout", label: "Trade-in payout we pay ($)", type: "number", hint: "Paid within 28 days of the trade-in arriving" })}
            {field({ k: "trade_in_financier", label: "Trade-in financier" })}
          </Row>
          <Row>
            {field({ k: "registration_amount", label: "(5) Registration amount ($)", type: "number", hint: "Transfer fee and duty are worked out on save" })}
            <div className="space-y-1">
              <Label htmlFor="charges_paid_by">Transfer fee, duty and rego paid by</Label>
              <select id="charges_paid_by" className={selectClass} value={d.charges_paid_by} onChange={set("charges_paid_by")} disabled={!draft}>
                <option value="purchaser">Purchaser</option>
                <option value="trader">Trader</option>
              </select>
            </div>
          </Row>
          <Row>
            {field({ k: "odometer_at_signing", label: `(6) Odometer at signing (${c.odometer_unit})`, type: "number" })}
            <div className="space-y-1">
              <Label htmlFor="odometer_believed_true">(7) We believe the reading is true</Label>
              <select id="odometer_believed_true" className={selectClass} value={d.odometer_believed_true} onChange={set("odometer_believed_true")} disabled={!draft}>
                <option value="">Choose</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </div>
          </Row>
          <p className="text-sm text-muted-foreground">(8) LMCT {c.lmct || "missing, add it in Settings"} · (9) Serial number {c.serial_no}</p>
          <Row>
            {field({ k: "delivery_date", label: "Agreed delivery date", type: "date" })}
            {field({ k: "forfeit_amount", label: "Forfeit if the buyer defaults ($)", type: "number", hint: p.maxForfeit ? `No more than ${formatCurrency(p.maxForfeit)} (5%)` : undefined })}
          </Row>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={d.finance_required} disabled={!draft} onChange={e => setD(prev => ({ ...prev, finance_required: e.target.checked }))} />
            Subject to finance
          </label>
          {d.finance_required && (
            <Row>
              {field({ k: "finance_lender", label: "Credit provider" })}
              {field({ k: "finance_amount", label: "Amount ($)", type: "number" })}
              {field({ k: "finance_type", label: "Type of finance" })}
              {field({ k: "finance_by", label: "Approval needed by", type: "date" })}
            </Row>
          )}
          <div className="space-y-1">
            <Label htmlFor="promises">Promises made to the buyer</Label>
            <Textarea id="promises" value={d.promises} onChange={set("promises")} disabled={!draft} placeholder="Repairs, parts to fit, registration, duty or insurance we arrange. Every promise must be written here (r 25)." />
          </div>
          {draft && (
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Button variant="outline" disabled={pending} onClick={() => act(() => saveDraft(c.id, d), "Draft saved")}>Save draft</Button>
              <Button disabled={pending} onClick={() => act(() => signContract(c.id), "Contract signed")}>Mark as signed by both</Button>
              {p.missing.length > 0 && <span className="text-sm text-destructive">Missing: {p.missing.join(", ")}</span>}
            </div>
          )}
          {draft && <p className="text-xs text-muted-foreground">Save the draft, print it, have both parties sign, then mark it signed. Signing locks the particulars and starts the cooling-off clock.</p>}
        </CardContent>
      </Card>

      {c.status === "signed" && <SignedActions {...p} pending={pending} act={act} />}

      {c.status === "delivered" && (
        <Card>
          <CardHeader><CardTitle className="text-base">After delivery</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            {([
              ["vicroads_lodged_on", "Transfer lodged with VicRoads (within 14 days)", c.vicroads_lodged_on],
              ["duty_paid_on", "Duty paid", c.duty_paid_on],
              ...(c.trade_in_payout > 0 ? [["trade_in_payout_paid_on", `Trade-in payout of ${formatCurrency(c.trade_in_payout)} paid to ${c.trade_in_financier || "the financier"}`, c.trade_in_payout_paid_on]] : []),
              ...(!c.copy_given_at ? [["copy_given_at", "Signed copy given to buyer", null]] : []),
            ] as ["vicroads_lodged_on" | "duty_paid_on" | "trade_in_payout_paid_on" | "copy_given_at", string, string | null][]).map(([key, label, value]) => (
              <div key={key} className="flex flex-wrap items-end justify-between gap-3">
                <span>{label}: {value ? <span className="text-muted-foreground">{value}</span> : <span className="text-destructive">not yet</span>}</span>
                {!value && <DateAction label="On" today={p.today} pending={pending} onSave={v => act(() => recordEvent(c.id, key, v), "Recorded")} />}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {(c.status === "cooled_off" || c.status === "terminated") && (
        <Card>
          <CardHeader><CardTitle className="text-base">Ended</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>{c.termination_reason} on {c.terminated_on}.</p>
            {c.refund_amount !== null && <p>Refund owed: {formatCurrency(c.refund_amount)}{c.refund_paid_on ? `, paid ${c.refund_paid_on}` : ""}. Return any trade-in.</p>}
            {!c.refund_paid_on && c.refund_amount !== null && (
              <DateAction label="Refund paid on" today={p.today} pending={pending} onSave={v => act(() => recordRefundPaid(c.id, v), "Refund recorded")} />
            )}
          </CardContent>
        </Card>
      )}

      {p.deadlines.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Deadlines</CardTitle></CardHeader>
          <CardContent>
            <ul className="text-sm space-y-1">
              {p.deadlines.map(x => <li key={x.code} className={x.dueOn < p.today ? "text-destructive" : ""}>{x.dueOn} · {x.title} <span className="text-muted-foreground">({x.source})</span></li>)}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function DateAction({ label, today, pending, onSave, extra }: { label: string; today: string; pending: boolean; onSave: (v: string, extra: string) => void; extra?: string }) {
  const [v, setV] = useState(today)
  const [x, setX] = useState("")
  return (
    <div className="flex flex-wrap items-end gap-2">
      {extra && (
        <div className="space-y-1">
          <Label>{extra}</Label>
          <Input value={x} onChange={e => setX(e.target.value)} className="w-44" />
        </div>
      )}
      <div className="space-y-1">
        <Label>{label}</Label>
        <Input type="date" value={v} onChange={e => setV(e.target.value)} className="w-44" />
      </div>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => onSave(v, x)}>Save</Button>
    </div>
  )
}

function SignedActions({ contract: c, today, readiness, retention, odometerNow, registered, pending, act }: Props & {
  pending: boolean; act: (fn: () => Promise<ActionResult>, ok: string) => void
}) {
  const [deliveredOn, setDeliveredOn] = useState(today)
  const [odo, setOdo] = useState(String(c.odometer_at_signing ?? odometerNow))
  const [reason, setReason] = useState("")
  const [refund, setRefund] = useState(String(c.deposit))
  const steps: [string, string | null, ReactNode][] = [
    ["Signed copy given to buyer", c.copy_given_at?.slice(0, 10) ?? null,
      <Button key="copy" size="sm" variant="outline" disabled={pending} onClick={() => act(() => recordEvent(c.id, "copy_given_at", today), "Recorded")}>Given now</Button>],
    ...(registered && c.buyer_type !== "trader" ? [["Roadworthy certificate", c.rwc_issued_on ? `${c.rwc_number}, issued ${c.rwc_issued_on}` : null,
      <DateAction key="rwc" label="Issued on" extra="Certificate number" today={today} pending={pending} onSave={(v, n) => act(() => recordEvent(c.id, "rwc_issued_on", v, n), "Roadworthy recorded")} />] as [string, string | null, ReactNode]] : []),
    ...(c.trade_in_description ? [["Trade-in received", c.trade_in_delivered_on,
      <DateAction key="ti" label="Received on" today={today} pending={pending} onSave={v => act(() => recordEvent(c.id, "trade_in_delivered_on", v), "Recorded")} />] as [string, string | null, ReactNode]] : []),
  ]

  return (
    <>
      <Card>
        <CardHeader><CardTitle className="text-base">Before delivery</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {steps.map(([label, value, control]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span>{label}: {value ? <span className="text-muted-foreground">{value}</span> : <span className="text-destructive">not yet</span>}</span>
              {!value && control}
            </div>
          ))}
          <Findings items={readiness} />
          <div className="flex flex-wrap items-end gap-2 pt-2 border-t border-border">
            <div className="space-y-1">
              <Label htmlFor="delivered_on">Delivered on</Label>
              <Input id="delivered_on" type="date" value={deliveredOn} onChange={e => setDeliveredOn(e.target.value)} className="w-44" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="odo">Odometer at delivery</Label>
              <Input id="odo" type="number" value={odo} onChange={e => setOdo(e.target.value)} className="w-36" />
            </div>
            <Button disabled={pending} onClick={() => act(() => deliverContract(c.id, deliveredOn, Number(odo)), "Delivered. Dealings book and sales updated")}>Record delivery</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">If the deal ends</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          {c.cooling_off_ends_on && (
            <div className="space-y-2">
              <p>Buyer cooled off in writing by {c.cooling_off_ends_on}: refund everything except {retention ? formatCurrency(retention) : "$100 or 1%"} and return any trade-in.</p>
              <DateAction label="Written notice received" today={today} pending={pending} onSave={v => act(() => coolOff(c.id, v), "Cooling-off recorded")} />
            </div>
          )}
          <div className="space-y-2 border-t border-border pt-3">
            <p>Ended under clause 1(3), 3 or 5 of the contract (finance refused, late delivery, breach).</p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1 grow">
                <Label htmlFor="reason">Reason, as in the written notice</Label>
                <Input id="reason" value={reason} onChange={e => setReason(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="refund">Refund ($)</Label>
                <Input id="refund" type="number" value={refund} onChange={e => setRefund(e.target.value)} className="w-32" />
              </div>
              <Button variant="destructive" size="sm" disabled={pending} onClick={() => act(() => terminateContract(c.id, today, reason, Number(refund)), "Contract ended")}>End contract</Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  )
}
