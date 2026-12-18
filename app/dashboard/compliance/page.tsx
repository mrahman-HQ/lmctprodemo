import { notFound } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { ComplianceBoard } from "@/components/compliance/compliance-board"
import { melbourneToday } from "@/lib/compliance/dates"
import {
  complianceEnabled, contractMissing, contractTodos, staffFindings, vehicleDescription, vehicleFindings, vehicleTodos,
} from "@/lib/compliance/facts"
import type { DealingsEntry, Profile, SaleContract, StaffMember, Vehicle } from "@/lib/types"

export default async function CompliancePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>()
  if (!complianceEnabled(profile)) notFound()

  const [vehiclesRes, dealingsRes, contractsRes, staffRes, customersRes, noticesRes] = await Promise.all([
    supabase.from("vehicles").select("*").eq("user_id", user.id).order("acquisition_date", { ascending: false }),
    supabase.from("dealings_book").select("*").eq("user_id", user.id).order("entry_no", { ascending: false }),
    supabase.from("sale_contracts").select("*").eq("user_id", user.id).order("serial_no", { ascending: false }),
    supabase.from("staff_register").select("*").eq("user_id", user.id).order("starts_on", { ascending: false }),
    supabase.from("customers").select("id, name").eq("user_id", user.id).order("name"),
    supabase.from("defect_notices").select("id, vehicle_id, affixed_on, defects").eq("user_id", user.id).order("created_at", { ascending: false }),
  ])
  const failed = [vehiclesRes, dealingsRes, contractsRes, staffRes, customersRes, noticesRes].find(r => r.error)
  if (failed?.error) throw new Error(`Compliance data could not be loaded: ${failed.error.message}`)

  const today = melbourneToday()
  const vehicles = (vehiclesRes.data ?? []) as Vehicle[]
  const entries = (dealingsRes.data ?? []) as DealingsEntry[]
  const contracts = (contractsRes.data ?? []) as SaleContract[]
  const staff = (staffRes.data ?? []) as StaffMember[]
  const byId = new Map(vehicles.map(v => [v.id, v]))
  const inStock = vehicles.filter(v => v.status !== "Sold")

  const stock = inStock.map(v => ({
    id: v.id,
    title: vehicleDescription(v),
    stockNumber: v.stock_number,
    findings: vehicleFindings(v, entries, today),
    defectNotices: (noticesRes.data ?? [])
      .filter(n => n.vehicle_id === v.id)
      .map(n => ({ id: n.id as string, affixed_on: n.affixed_on as string, count: (n.defects as unknown[]).length })),
  }))
  const todos = [
    ...inStock.flatMap(v => vehicleTodos(v, entries, today)),
    ...contracts.filter(c => c.status !== "draft").flatMap(c => contractTodos(c, byId.get(c.vehicle_id), today)),
  ]
    .filter(t => !t.done)
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Compliance</h1>
        <p className="text-muted-foreground">
          Motor Car Traders Act records and checks for LMCT {profile?.lmct || "(add your LMCT number in Settings)"}
          {profile?.vic_compliance === "test" && " · Test mode, visible to founder accounts only"}
        </p>
      </div>
      <ComplianceBoard
        userId={user.id}
        today={today}
        premises={profile?.address ?? ""}
        todos={todos}
        stock={stock}
        staffFindings={staff.flatMap(s => staffFindings(s, today))}
        vehicles={vehicles.map(v => ({ id: v.id, title: vehicleDescription(v), vin: v.vin, rego: v.rego, odometer: v.odometer, unit: v.odometer_unit, builtDate: v.built_date, complianceDate: v.compliance_date, body: v.body, stockNumber: v.stock_number, acquiredOn: v.acquisition_date }))}
        entries={entries}
        contracts={contracts.map(c => ({ ...c, missing: c.status === "draft" ? contractMissing(c) : [] }))}
        staff={staff}
        customers={customersRes.data ?? []}
        sellable={inStock.filter(v => !contracts.some(c => c.vehicle_id === v.id && (c.status === "draft" || c.status === "signed"))).map(v => ({ id: v.id, title: vehicleDescription(v) }))}
      />
    </div>
  )
}
