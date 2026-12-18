"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatCurrency } from "@/lib/utils"
import type { Finding } from "@/lib/compliance/gates"
import type { TodoItem } from "@/lib/compliance/facts"
import type { DealingsEntry, OdometerUnit, SaleContract, StaffMember } from "@/lib/types"
import { createContract } from "@/app/dashboard/compliance/contracts/actions"

interface VehicleOption {
  id: string
  title: string
  vin: string
  rego: string
  odometer: number
  unit: OdometerUnit
  builtDate: string | null
  complianceDate: string | null
  body: string
  stockNumber: string
  acquiredOn: string
}

interface Props {
  userId: string
  today: string
  premises: string
  todos: TodoItem[]
  stock: { id: string; title: string; stockNumber: string; findings: Finding[]; defectNotices: { id: string; affixed_on: string; count: number }[] }[]
  staffFindings: Finding[]
  vehicles: VehicleOption[]
  entries: DealingsEntry[]
  contracts: (SaleContract & { missing: string[] })[]
  staff: StaffMember[]
  customers: { id: string; name: string }[]
  sellable: { id: string; title: string }[]
}

const blank = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v.trim() : null)

function useSave(onDone: () => void) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  async function save(table: string, row: Record<string, unknown>, ok: string) {
    setSaving(true)
    const { error } = await createClient().from(table).insert(row)
    setSaving(false)
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success(ok)
    onDone()
    router.refresh()
  }
  return { saving, save }
}

function Field({ label, name, type = "text", required, defaultValue, hint }: {
  label: string; name: string; type?: string; required?: boolean; defaultValue?: string | number; hint?: string
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={name}>{label}{required && " *"}</Label>
      <Input id={name} name={name} type={type} required={required} defaultValue={defaultValue} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function FindingRow({ f }: { f: Finding }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      <Badge variant={f.level === "block" ? "destructive" : "secondary"} className="shrink-0">
        {f.level === "block" ? "Blocks sale" : "Check"}
      </Badge>
      <span>{f.message} <span className="text-muted-foreground">({f.source})</span></span>
    </li>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground py-6 text-center">{children}</p>
}

export function ComplianceBoard(p: Props) {
  const blocked = p.stock.filter(s => s.findings.some(f => f.level === "block")).length
  const overdue = p.todos.filter(t => t.overdue).length

  return (
    <Tabs defaultValue="todo" className="space-y-4">
      <TabsList className="flex-wrap h-auto">
        <TabsTrigger value="todo">To do {p.todos.length > 0 && `(${p.todos.length})`}</TabsTrigger>
        <TabsTrigger value="stock">Stock checks {blocked > 0 && `(${blocked} blocked)`}</TabsTrigger>
        <TabsTrigger value="dealings">Dealings book</TabsTrigger>
        <TabsTrigger value="contracts">Contracts</TabsTrigger>
        <TabsTrigger value="staff">Staff</TabsTrigger>
      </TabsList>

      <TabsContent value="todo">
        <Card>
          <CardHeader><CardTitle className="text-base">Deadlines {overdue > 0 && <Badge variant="destructive" className="ml-2">{overdue} overdue</Badge>}</CardTitle></CardHeader>
          <CardContent>
            {p.todos.length === 0 && p.staffFindings.length === 0 ? <Empty>Nothing due.</Empty> : (
              <ul className="divide-y divide-border">
                {p.todos.map(t => (
                  <li key={`${t.subject}-${t.code}`} className="py-2 flex items-start justify-between gap-4 text-sm">
                    <div>
                      <div className="font-medium">{t.title}</div>
                      <div className="text-muted-foreground">{t.subject} · {t.source}</div>
                    </div>
                    <span className={t.overdue ? "text-destructive font-medium shrink-0" : "shrink-0"}>{t.dueOn}</span>
                  </li>
                ))}
                {p.staffFindings.map(f => <li key={f.message} className="py-2"><ul><FindingRow f={f} /></ul></li>)}
              </ul>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="stock" className="space-y-3">
        {p.stock.length === 0 && <Empty>No cars in stock.</Empty>}
        {p.stock.map(s => (
          <Card key={s.id}>
            <CardContent className="pt-4 space-y-2">
              <div className="flex items-center justify-between gap-4">
                <div className="font-medium">{s.title} {s.stockNumber && <span className="text-muted-foreground text-sm">#{s.stockNumber}</span>}</div>
                <div className="flex gap-2">
                  <DefectNoticeDialog userId={p.userId} today={p.today} vehicleId={s.id} title={s.title} />
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/print/window-notice/${s.id}`}>Window notice</Link>
                  </Button>
                </div>
              </div>
              {s.defectNotices.length > 0 && (
                <p className="text-sm">Defect notices: {s.defectNotices.map(n => (
                  <Link key={n.id} href={`/print/defect-notice/${n.id}`} className="underline mr-2">{n.affixed_on} ({n.count})</Link>
                ))}</p>
              )}
              {s.findings.length === 0
                ? <p className="text-sm text-muted-foreground">Ready to advertise and sell.</p>
                : <ul className="space-y-1">{s.findings.map(f => <FindingRow key={f.code} f={f} />)}</ul>}
            </CardContent>
          </Card>
        ))}
      </TabsContent>

      <TabsContent value="dealings">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Dealings book</CardTitle>
            <AcquisitionDialog {...p} />
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground mb-3">
              Entries cannot be changed or deleted once saved. Blank fields can be filled in later. Kept for 6 years (Act s 83A).
            </p>
            {p.entries.length === 0 ? <Empty>No entries yet.</Empty> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr><th className="py-1 pr-3">No.</th><th className="pr-3">Kind</th><th className="pr-3">Car</th><th className="pr-3">Date</th><th className="pr-3">Odometer</th><th className="pr-3">From / to</th><th className="pr-3">Signed</th><th /></tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {p.entries.map(e => {
                      const disposed = p.entries.some(d => d.kind === "disposal" && d.acquisition_id === e.id)
                      return (
                        <tr key={e.id}>
                          <td className="py-2 pr-3">{e.entry_no}</td>
                          <td className="pr-3 capitalize">{e.kind}</td>
                          <td className="pr-3">{e.make_model ?? "—"} <span className="text-muted-foreground">{e.vin ?? e.rego_or_stock_no ?? ""}</span></td>
                          <td className="pr-3">{e.acquired_on ?? e.delivered_on ?? e.recorded_at.slice(0, 10)}</td>
                          <td className="pr-3">{e.odometer?.toLocaleString() ?? "—"} {e.odometer_unit ?? ""}</td>
                          <td className="pr-3">{e.from_name ?? e.sold_to_name ?? e.reason ?? "—"}</td>
                          <td className="pr-3">{e.kind === "acquisition" ? (e.signed_by ? e.signed_by : <Badge variant="destructive">No</Badge>) : ""}</td>
                          <td className="flex gap-1 py-1">
                            <FillDialog table="dealings_book" id={e.id} title={`Entry ${e.entry_no}`} row={e as unknown as Record<string, unknown>} fields={e.kind === "acquisition" ? ACQUISITION_FILLS : e.kind === "disposal" ? DISPOSAL_FILLS : []} />
                            {e.kind === "acquisition" && !disposed && <DisposalDialog userId={p.userId} premises={e.premises} acquisition={e} />}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="contracts">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Sale contracts</CardTitle>
            <NewContractDialog cars={p.sellable} customers={p.customers} />
          </CardHeader>
          <CardContent>
            {p.contracts.length === 0 ? <Empty>No contracts yet.</Empty> : (
              <ul className="divide-y divide-border text-sm">
                {p.contracts.map(c => (
                  <li key={c.id} className="py-2 space-y-1">
                    <div className="flex justify-between gap-4">
                      <Link href={`/dashboard/compliance/contracts/${c.id}`} className="font-medium hover:underline">No. {c.serial_no} · {c.buyer_name || "No buyer"} · {c.vehicle_description}</Link>
                      <Badge variant="outline" className="capitalize">{c.status.replace("_", " ")}</Badge>
                    </div>
                    <div className="text-muted-foreground">
                      {c.price !== null && formatCurrency(c.price)}
                      {c.cooling_off_ends_on && ` · cooling-off ends ${c.cooling_off_ends_on}`}
                      {c.delivered_on && ` · delivered ${c.delivered_on}`}
                    </div>
                    {c.missing.length > 0 && <p className="text-destructive">Missing: {c.missing.join(", ")}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="staff">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Staff register</CardTitle>
            <StaffDialog userId={p.userId} today={p.today} />
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground mb-3">
              Everyone who sells cars needs a signed Form 3 and a police check (Act s 35A).
            </p>
            {p.staff.length === 0 ? <Empty>No staff recorded.</Empty> : (
              <ul className="divide-y divide-border text-sm">
                {p.staff.map(s => (
                  <li key={s.id} className="py-2 flex justify-between gap-4">
                    <span><span className="font-medium">{s.name}</span> {s.position && `· ${s.position}`} · from {s.starts_on}{s.ends_on && ` to ${s.ends_on}`}</span>
                    <span className="flex items-center gap-2 text-muted-foreground">
                      Form 3 {s.form3_signed_on ?? "missing"} · police check {s.police_check_given_on ?? "missing"}
                      <FillDialog table="staff_register" id={s.id} title={s.name} row={s as unknown as Record<string, unknown>} fields={STAFF_FILLS} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  )
}

function AcquisitionDialog({ userId, premises, vehicles, entries, today }: Props) {
  const [open, setOpen] = useState(false)
  const recorded = new Set(entries.filter(e => e.kind === "acquisition").map(e => e.vehicle_id))
  const options = vehicles.filter(v => !recorded.has(v.id))
  const [vehicleId, setVehicleId] = useState("")
  const v = options.find(o => o.id === vehicleId)
  const { saving, save } = useSave(() => setOpen(false))

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!v) return
    const f = new FormData(e.currentTarget)
    save("dealings_book", {
      user_id: userId,
      kind: "acquisition",
      vehicle_id: v.id,
      premises: blank(f.get("premises")),
      rego_or_stock_no: v.rego || v.stockNumber || null,
      stock_number: v.stockNumber || null,
      make_model: v.title,
      vehicle_type: v.body || null,
      built_date: v.builtDate,
      compliance_date: v.complianceDate,
      vin: v.vin || null,
      acquired_on: blank(f.get("acquired_on")),
      odometer: Number(f.get("odometer")),
      odometer_unit: v.unit,
      from_name: blank(f.get("from_name")),
      from_address: blank(f.get("from_address")),
      from_abn: blank(f.get("from_abn")),
      from_is_auction: f.get("from_is_auction") === "on",
      from_date_of_birth: blank(f.get("from_date_of_birth")),
      security_held_by: blank(f.get("security_held_by")),
      signed_by: blank(f.get("signed_by")),
      signed_document_ref: blank(f.get("signed_document_ref")),
    }, "Acquisition recorded")
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm">Record acquisition</Button></DialogTrigger>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Record acquisition</DialogTitle></DialogHeader>
        {options.length === 0 ? <Empty>Every car in stock already has an acquisition entry. Add the car in Stock first.</Empty> : (
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="vehicle">Car *</Label>
              <select id="vehicle" required value={vehicleId} onChange={e => setVehicleId(e.target.value)} className="w-full h-9 rounded-md border border-border bg-transparent px-2 text-sm">
                <option value="">Choose a car</option>
                {options.map(o => <option key={o.id} value={o.id}>{o.title} {o.vin || o.rego}</option>)}
              </select>
              {v && !v.vin && !v.rego && <p className="text-xs text-destructive">Add the VIN or rego to this car in Stock first.</p>}
            </div>
            <Field label="Premises" name="premises" required defaultValue={premises} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date acquired" name="acquired_on" type="date" required defaultValue={v?.acquiredOn ?? today} />
              <Field label={`Odometer (${v?.unit ?? "km"})`} name="odometer" type="number" required defaultValue={v?.odometer} />
            </div>
            <Field label="Bought from (name)" name="from_name" required />
            <Field label="Their address" name="from_address" required />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Their ABN" name="from_abn" />
              <Field label="Their date of birth" name="from_date_of_birth" type="date" hint="Private sellers; under 18 blocks the sale" />
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="from_is_auction" /> Bought at auction</label>
            <Field label="Finance owing to" name="security_held_by" hint="Leave blank if PPSR is clear" />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Seller signed as" name="signed_by" hint="Name on the signed slip" />
              <Field label="Signed slip reference" name="signed_document_ref" hint="Can be added later" />
            </div>
            <Button type="submit" disabled={saving || !v || (!v.vin && !v.rego)} className="w-full">{saving ? "Saving" : "Save entry"}</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function DisposalDialog({ userId, premises, acquisition }: { userId: string; premises: string; acquisition: DealingsEntry }) {
  const [open, setOpen] = useState(false)
  const { saving, save } = useSave(() => setOpen(false))

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    save("dealings_book", {
      user_id: userId,
      kind: "disposal",
      acquisition_id: acquisition.id,
      vehicle_id: acquisition.vehicle_id,
      premises,
      make_model: acquisition.make_model,
      vin: acquisition.vin,
      rego_or_stock_no: acquisition.rego_or_stock_no,
      odometer: Number(f.get("odometer")),
      odometer_unit: acquisition.odometer_unit,
      sold_to_name: blank(f.get("sold_to_name")),
      sold_to_address: blank(f.get("sold_to_address")),
      delivered_on: blank(f.get("delivered_on")),
      rwc_number: blank(f.get("rwc_number")),
      rwc_issued_on: blank(f.get("rwc_issued_on")),
    }, "Disposal recorded")
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline">Record sale</Button></DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Record disposal · entry {acquisition.entry_no}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <Field label="Sold to (name)" name="sold_to_name" required />
          <Field label="Their address" name="sold_to_address" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Delivered on" name="delivered_on" type="date" required />
            <Field label={`Odometer (${acquisition.odometer_unit ?? "km"})`} name="odometer" type="number" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Roadworthy number" name="rwc_number" />
            <Field label="Roadworthy issued" name="rwc_issued_on" type="date" />
          </div>
          <Button type="submit" disabled={saving} className="w-full">{saving ? "Saving" : "Save entry"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function StaffDialog({ userId, today }: { userId: string; today: string }) {
  const [open, setOpen] = useState(false)
  const { saving, save } = useSave(() => setOpen(false))

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    save("staff_register", {
      user_id: userId,
      name: blank(f.get("name")),
      position: blank(f.get("position")) ?? "",
      starts_on: blank(f.get("starts_on")),
      form3_signed_on: blank(f.get("form3_signed_on")),
      police_check_issued_on: blank(f.get("police_check_issued_on")),
      police_check_given_on: blank(f.get("police_check_given_on")),
      police_check_ref: blank(f.get("police_check_ref")) ?? "",
    }, "Staff member added")
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm">Add staff</Button></DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Add staff member</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name" name="name" required />
            <Field label="Position" name="position" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date" name="starts_on" type="date" required defaultValue={today} />
            <Field label="Form 3 signed" name="form3_signed_on" type="date" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Police check issued" name="police_check_issued_on" type="date" />
            <Field label="Police check given to you" name="police_check_given_on" type="date" />
          </div>
          <Field label="Police check reference" name="police_check_ref" />
          <Button type="submit" disabled={saving} className="w-full">{saving ? "Saving" : "Add"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function NewContractDialog({ cars, customers }: { cars: { id: string; title: string }[]; customers: { id: string; name: string }[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [car, setCar] = useState("")
  const [customer, setCustomer] = useState("")
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSaving(true)
    const r = await createContract(car, customer || null)
    setSaving(false)
    if (r.error || !r.id) return toast.error(r.error ?? "Could not create the contract")
    router.push(`/dashboard/compliance/contracts/${r.id}`)
  }

  const selectClass = "w-full h-9 rounded-md border border-border bg-transparent px-2 text-sm"
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm">New contract</Button></DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>New sale contract</DialogTitle></DialogHeader>
        {cars.length === 0 ? <Empty>No unsold cars in stock.</Empty> : (
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="car">Car *</Label>
              <select id="car" required value={car} onChange={e => setCar(e.target.value)} className={selectClass}>
                <option value="">Choose a car</option>
                {cars.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="customer">Buyer</Label>
              <select id="customer" value={customer} onChange={e => setCustomer(e.target.value)} className={selectClass}>
                <option value="">Enter the buyer on the contract</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <p className="text-xs text-muted-foreground">The contract number is given now and is never reused. Price, duty, transfer fee and warranty are filled from the car.</p>
            <Button type="submit" disabled={saving || !car} className="w-full">{saving ? "Creating" : "Create draft"}</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function DefectNoticeDialog({ userId, today, vehicleId, title }: { userId: string; today: string; vehicleId: string; title: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState([{ description: "", estimate: "" }])
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const defects = rows.filter(r => r.description.trim()).map(r => ({ description: r.description.trim(), estimate: Number(r.estimate) || 0 }))
    if (!defects.length) return toast.error("List at least one defect")
    if (defects.some(d => d.estimate <= 0)) return toast.error("Each defect needs a fair repair estimate")
    setSaving(true)
    const { data, error } = await createClient().from("defect_notices")
      .insert({ user_id: userId, vehicle_id: vehicleId, defects, affixed_on: today }).select("id").single()
    setSaving(false)
    if (error) return toast.error(error.message)
    setOpen(false)
    router.push(`/print/defect-notice/${data.id}`)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline">Defect notice</Button></DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Form 5 defect notice · {title}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <p className="text-xs text-muted-foreground">Listed defects are not covered by the statutory warranty only if the notice stays on the car, the buyer signs a copy at or before the sale, gets a signed copy, and the estimate is fair. A saved notice cannot be changed; make a new one if the list changes.</p>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_8rem] gap-2">
              <Input placeholder="Defect" value={r.description} onChange={e => setRows(rows.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} />
              <Input placeholder="Estimate $" type="number" value={r.estimate} onChange={e => setRows(rows.map((x, j) => j === i ? { ...x, estimate: e.target.value } : x))} />
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => setRows([...rows, { description: "", estimate: "" }])}>Add a line</Button>
          <Button type="submit" disabled={saving} className="w-full">{saving ? "Saving" : "Save and print"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

type FillField = { key: string; label: string; type?: "date" | "text" }

const ACQUISITION_FILLS: FillField[] = [
  { key: "signed_by", label: "Seller signed as" },
  { key: "signed_document_ref", label: "Signed slip reference" },
  { key: "vicroads_acquisition_notice_on", label: "VicRoads acquisition notice", type: "date" },
  { key: "security_paid_on", label: "Finance paid out on", type: "date" },
]
const DISPOSAL_FILLS: FillField[] = [
  { key: "sold_to_address", label: "Buyer address" },
  { key: "rwc_number", label: "Roadworthy number" },
  { key: "rwc_issued_on", label: "Roadworthy issued", type: "date" },
  { key: "vicroads_disposal_notice_on", label: "VicRoads disposal notice", type: "date" },
  { key: "rego_cancelled_on", label: "Registration cancelled", type: "date" },
]
const STAFF_FILLS: FillField[] = [
  { key: "form3_signed_on", label: "Form 3 signed", type: "date" },
  { key: "police_check_issued_on", label: "Police check issued", type: "date" },
  { key: "police_check_given_on", label: "Police check given to you", type: "date" },
  { key: "police_check_ref", label: "Police check reference" },
  { key: "ends_on", label: "Finished working on", type: "date" },
]

// Fills blank fields only. Recorded dealings book values cannot change (database trigger).
function FillDialog({ table, id, title, row, fields }: { table: string; id: string; title: string; row: Record<string, unknown>; fields: FillField[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const blanks = fields.filter(f => row[f.key] === null || row[f.key] === "")
  if (!blanks.length) return null

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const patch = Object.fromEntries(blanks.map(b => [b.key, blank(f.get(b.key))]).filter(([, v]) => v !== null))
    if (!Object.keys(patch).length) return setOpen(false)
    setSaving(true)
    const { error } = await createClient().from(table).update(patch).eq("id", id)
    setSaving(false)
    if (error) return toast.error(error.message)
    toast.success("Saved")
    setOpen(false)
    router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="ghost">Fill in</Button></DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          {blanks.map(b => <Field key={b.key} label={b.label} name={b.key} type={b.type ?? "text"} />)}
          <Button type="submit" disabled={saving} className="w-full">{saving ? "Saving" : "Save"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
