"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { melbourneToday, type IsoDate } from "@/lib/compliance/dates"
import { coolingOffRetention, isUnder18, maxForfeit } from "@/lib/compliance/deal"
import {
  acquisitionFor, complianceEnabled, contractDeliveryFindings, contractMissing, coolingOffFor,
  stockFactsFor, vehicleDescription, warrantyFor,
} from "@/lib/compliance/facts"
import { stockFindings, type Finding } from "@/lib/compliance/gates"
import { driveAwayPrice } from "@/lib/compliance/pricing"
import type { BuyerType, Customer, DealingsEntry, Profile, SaleContract, Vehicle } from "@/lib/types"

export type ActionResult = { error?: string; findings?: Finding[]; id?: string }

const DATE = /^\d{4}-\d{2}-\d{2}$/

async function context(contractId?: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Not signed in")
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>()
  if (!profile || !complianceEnabled(profile)) throw new Error("Compliance is not switched on for this account")
  let contract: SaleContract | null = null
  if (contractId) {
    const { data } = await supabase.from("sale_contracts").select("*").eq("id", contractId).eq("user_id", user.id).maybeSingle<SaleContract>()
    if (!data) throw new Error("Contract not found")
    contract = data
  }
  return { supabase, user, profile, contract }
}

async function loadVehicle(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, vehicleId: string) {
  const [{ data: vehicle }, { data: entries }] = await Promise.all([
    supabase.from("vehicles").select("*").eq("id", vehicleId).eq("user_id", userId).maybeSingle<Vehicle>(),
    supabase.from("dealings_book").select("*").eq("vehicle_id", vehicleId).eq("user_id", userId),
  ])
  if (!vehicle) throw new Error("Car not found")
  return { vehicle, entries: (entries ?? []) as DealingsEntry[] }
}

function money(n: number) {
  return Math.round(n * 100) / 100
}

function done(id?: string): ActionResult {
  revalidatePath("/dashboard/compliance", "layout")
  revalidatePath(`/print/contract/${id}`)
  return { id }
}

async function run(fn: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await fn()
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong" }
  }
}

export async function createContract(vehicleId: string, customerId: string | null): Promise<ActionResult> {
  return run(async () => {
    const { supabase, user, profile } = await context()
    const { vehicle } = await loadVehicle(supabase, user.id, vehicleId)
    if (vehicle.status === "Sold") throw new Error("This car is already sold")
    let customer: Customer | null = null
    if (customerId) {
      const { data } = await supabase.from("customers").select("*").eq("id", customerId).eq("user_id", user.id).maybeSingle<Customer>()
      customer = data
    }
    const today = melbourneToday()
    const price = driveAwayPrice(vehicle.price, vehicle.duty_class, today)
    const { data, error } = await supabase.from("sale_contracts").insert({
      user_id: user.id,
      vehicle_id: vehicle.id,
      customer_id: customer?.id ?? null,
      negotiated_by: profile.dealer_name,
      buyer_name: customer?.name ?? "",
      buyer_address: customer?.address ?? "",
      buyer_date_of_birth: customer?.date_of_birth ?? null,
      buyer_email: customer?.email ?? "",
      buyer_phone: customer?.phone ?? "",
      vehicle_description: vehicleDescription(vehicle),
      rego: vehicle.registered ? vehicle.rego : "",
      vin: vehicle.vin,
      price: vehicle.price || null,
      transfer_fee: price.transferFee,
      duty: price.duty,
      odometer_at_signing: vehicle.odometer || null,
      odometer_unit: vehicle.odometer_unit,
      lmct: profile.lmct,
      warranty_applies: warrantyFor(vehicle, today).applies,
    }).select("id").single()
    if (error) throw new Error(error.message)
    return done(data.id)
  })
}

const BUYER_TYPES: BuyerType[] = ["individual", "body_corporate", "trader", "employee"]

export interface DraftInput {
  negotiated_by: string
  buyer_type: BuyerType
  buyer_name: string
  buyer_address: string
  buyer_date_of_birth: string
  buyer_email: string
  buyer_phone: string
  vehicle_description: string
  price: string
  other_charges: string
  payment_terms: string
  deposit: string
  trade_in_description: string
  trade_in_allowance: string
  trade_in_payout: string
  trade_in_financier: string
  registration_amount: string
  charges_paid_by: "trader" | "purchaser"
  odometer_at_signing: string
  odometer_believed_true: "" | "yes" | "no"
  promises: string
  finance_required: boolean
  finance_lender: string
  finance_amount: string
  finance_type: string
  finance_by: string
  delivery_date: string
  forfeit_amount: string
}

const num = (s: string) => (s.trim() === "" ? null : Number(s))

// The Act forbids clauses letting the trader end the contract without cause (s 44)
// or limiting the warranty (s 56).
const FORBIDDEN = [/terminat\w*\s+(this|the)\s+(contract|agreement)\s+(at any time|for any reason|without (cause|reason))/i, /no warranty|warranty (is )?(excluded|void)|sold as is/i]

export async function saveDraft(id: string, d: DraftInput): Promise<ActionResult> {
  return run(async () => {
    const { supabase, user, contract } = await context(id)
    if (!contract || contract.status !== "draft") throw new Error("Only a draft can be edited")
    if (!BUYER_TYPES.includes(d.buyer_type)) throw new Error("Unknown buyer type")
    for (const f of [d.buyer_date_of_birth, d.finance_by, d.delivery_date]) {
      if (f && !DATE.test(f)) throw new Error("Dates must be YYYY-MM-DD")
    }
    if (FORBIDDEN.some(r => r.test(d.promises))) {
      throw new Error("The written promises contain a clause the Act does not allow (ending the contract without cause, or limiting the warranty)")
    }
    const { vehicle } = await loadVehicle(supabase, user.id, contract.vehicle_id)
    const today = melbourneToday()
    const price = num(d.price)
    const registration = num(d.registration_amount) ?? 0
    const charges = price ? driveAwayPrice(price, vehicle.duty_class, today, registration) : null
    const forfeit = num(d.forfeit_amount) ?? 0
    if (price && forfeit > maxForfeit(price)) throw new Error(`Forfeit cannot exceed 5% of the price (${maxForfeit(price)})`)

    const { error } = await supabase.from("sale_contracts").update({
      negotiated_by: d.negotiated_by.trim(),
      buyer_type: d.buyer_type,
      buyer_name: d.buyer_name.trim(),
      buyer_address: d.buyer_address.trim(),
      buyer_date_of_birth: d.buyer_date_of_birth || null,
      buyer_email: d.buyer_email.trim(),
      buyer_phone: d.buyer_phone.trim(),
      vehicle_description: d.vehicle_description.trim(),
      price,
      other_charges: num(d.other_charges) ?? 0,
      payment_terms: d.payment_terms.trim(),
      deposit: num(d.deposit) ?? 0,
      trade_in_description: d.trade_in_description.trim(),
      trade_in_allowance: num(d.trade_in_allowance) ?? 0,
      trade_in_payout: num(d.trade_in_payout) ?? 0,
      trade_in_financier: d.trade_in_financier.trim(),
      transfer_fee: charges?.transferFee ?? null,
      duty: charges?.duty ?? null,
      registration_amount: registration,
      charges_paid_by: d.charges_paid_by === "trader" ? "trader" : "purchaser",
      odometer_at_signing: num(d.odometer_at_signing),
      odometer_believed_true: d.odometer_believed_true === "" ? null : d.odometer_believed_true === "yes",
      rego: vehicle.registered ? vehicle.rego : "",
      vin: vehicle.vin,
      warranty_applies: warrantyFor(vehicle, today, d.buyer_type).applies,
      promises: d.promises.trim(),
      finance_required: d.finance_required,
      finance_lender: d.finance_required ? d.finance_lender.trim() : "",
      finance_amount: d.finance_required ? num(d.finance_amount) : null,
      finance_type: d.finance_required ? d.finance_type.trim() : "",
      finance_by: d.finance_required && d.finance_by ? d.finance_by : null,
      delivery_date: d.delivery_date || null,
      forfeit_amount: forfeit,
    }).eq("id", id)
    if (error) throw new Error(error.message)
    return done(id)
  })
}

export async function signContract(id: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase, user, contract } = await context(id)
    if (!contract || contract.status !== "draft") throw new Error("Only a draft can be signed")
    const { vehicle, entries } = await loadVehicle(supabase, user.id, contract.vehicle_id)
    const today = melbourneToday()
    const findings: Finding[] = []
    const missing = contract.buyer_type === "trader" ? [] : contractMissing(contract)
    if (!contract.buyer_name) missing.unshift("buyer name")
    if (missing.length) findings.push({ code: "contract_incomplete", level: "block", message: `Contract is missing: ${missing.join(", ")}`, source: "Act s 41; Regs Sch 2" })
    if (isUnder18(contract.buyer_date_of_birth, today)) findings.push({ code: "buyer_under_18", level: "block", message: "Buyer is under 18", source: "Act s 37" })
    findings.push(...stockFindings(stockFactsFor(vehicle, entries), today)
      .filter(f => f.level === "block" && !(f.code === "no_window_notice" && contract.buyer_type === "trader")))
    if (findings.length) return { error: "This contract cannot be signed yet", findings }

    const cooling = coolingOffFor(contract, vehicle, today)
    const { error } = await supabase.from("sale_contracts").update({
      status: "signed",
      signed_at: new Date().toISOString(),
      cooling_off_ends_on: cooling.applies ? cooling.endsOn : null,
    }).eq("id", id)
    if (error) throw new Error(error.message)
    await supabase.from("vehicles").update({ status: "Reserved" }).eq("id", vehicle.id)
    return done(id)
  })
}

const EVENT_FIELDS = {
  copy_given_at: "timestamp",
  rwc_issued_on: "date",
  trade_in_delivered_on: "date",
  trade_in_payout_paid_on: "date",
  duty_paid_on: "date",
  vicroads_lodged_on: "date",
} as const

export async function recordEvent(id: string, field: keyof typeof EVENT_FIELDS, value: string, rwcNumber?: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase, contract } = await context(id)
    if (!contract || contract.status === "draft") throw new Error("Sign the contract first")
    if (!(field in EVENT_FIELDS)) throw new Error("Unknown field")
    if (EVENT_FIELDS[field] === "date" && !DATE.test(value)) throw new Error("Enter a date")
    if (field === "rwc_issued_on" && !rwcNumber?.trim()) throw new Error("Enter the roadworthy certificate number")
    const patch: Record<string, string> = { [field]: EVENT_FIELDS[field] === "timestamp" ? new Date().toISOString() : value }
    if (field === "rwc_issued_on") patch.rwc_number = rwcNumber!.trim()
    const { error } = await supabase.from("sale_contracts").update(patch).eq("id", id)
    if (error) throw new Error(error.message)
    return done(id)
  })
}

export async function deliverContract(id: string, deliveredOn: IsoDate, odometer: number): Promise<ActionResult> {
  return run(async () => {
    const { supabase, user, contract } = await context(id)
    if (!contract || contract.status !== "signed") throw new Error("Only a signed contract can be delivered")
    if (!DATE.test(deliveredOn) || deliveredOn > melbourneToday()) throw new Error("Delivery date cannot be in the future")
    if (!Number.isFinite(odometer) || odometer < (contract.odometer_at_signing ?? 0)) throw new Error("Odometer at delivery cannot be lower than at signing")
    const { vehicle, entries } = await loadVehicle(supabase, user.id, contract.vehicle_id)
    const findings = contractDeliveryFindings(contract, vehicle, entries, deliveredOn, melbourneToday())
    const blocks = findings.filter(f => f.level === "block")
    if (blocks.length) return { error: "This car cannot be delivered yet", findings: blocks }

    const acq = acquisitionFor(vehicle.id, entries)!
    const { error: bookError } = await supabase.from("dealings_book").insert({
      user_id: user.id,
      kind: "disposal",
      acquisition_id: acq.id,
      vehicle_id: vehicle.id,
      premises: acq.premises,
      make_model: acq.make_model,
      vin: acq.vin,
      rego_or_stock_no: acq.rego_or_stock_no,
      odometer,
      odometer_unit: acq.odometer_unit,
      sold_to_name: contract.buyer_name,
      sold_to_address: contract.buyer_address,
      delivered_on: deliveredOn,
      rwc_number: contract.rwc_number || null,
      rwc_issued_on: contract.rwc_issued_on,
    })
    if (bookError) throw new Error(`Dealings book: ${bookError.message}`)

    const price = contract.price ?? 0
    const totalCost = vehicle.purchase_price + vehicle.recon_cost + vehicle.other_cost
    const { data: sale, error: saleError } = await supabase.from("sales").insert({
      user_id: user.id,
      vehicle_id: vehicle.id,
      customer_id: contract.customer_id,
      make: vehicle.make,
      model: vehicle.model,
      year: vehicle.year,
      rego: vehicle.rego,
      sale_price: price,
      total_cost: totalCost,
      profit: money(price - totalCost),
      margin: price ? money(((price - totalCost) / price) * 100) : 0,
      buyer_name: contract.buyer_name,
      buyer_email: contract.buyer_email,
      buyer_phone: contract.buyer_phone,
      buyer_address: contract.buyer_address,
      sale_date: deliveredOn,
      status: "Completed",
      notes: `Contract ${contract.serial_no}`,
      deposit_amount: contract.deposit,
      warranty_type: contract.warranty_applies ? "statutory" : "none",
      warranty_months: contract.warranty_applies ? 3 : 0,
    }).select("id").single()
    if (saleError) throw new Error(`Sale record: ${saleError.message}`)

    const { error } = await supabase.from("sale_contracts").update({
      status: "delivered",
      delivered_on: deliveredOn,
      sale_id: sale.id,
    }).eq("id", id)
    if (error) throw new Error(error.message)
    await supabase.from("vehicles").update({ status: "Sold" }).eq("id", vehicle.id)
    return done(id)
  })
}

export async function coolOff(id: string, noticeOn: IsoDate): Promise<ActionResult> {
  return run(async () => {
    const { supabase, contract } = await context(id)
    if (!contract || contract.status !== "signed") throw new Error("Only a signed, undelivered contract can be cooled off")
    if (!contract.cooling_off_ends_on) throw new Error("Cooling-off does not apply to this contract")
    if (!DATE.test(noticeOn) || noticeOn > contract.cooling_off_ends_on) throw new Error(`Cooling-off ended on ${contract.cooling_off_ends_on}`)
    const retained = Math.min(contract.deposit, coolingOffRetention(contract.price ?? 0))
    const { error } = await supabase.from("sale_contracts").update({
      status: "cooled_off",
      terminated_on: noticeOn,
      termination_reason: "Buyer gave written notice within the cooling-off period (Act s 43)",
      refund_amount: money(contract.deposit - retained),
    }).eq("id", id)
    if (error) throw new Error(error.message)
    await supabase.from("vehicles").update({ status: "Available" }).eq("id", contract.vehicle_id)
    return done(id)
  })
}

export async function terminateContract(id: string, on: IsoDate, reason: string, refund: number): Promise<ActionResult> {
  return run(async () => {
    const { supabase, contract } = await context(id)
    if (!contract || contract.status !== "signed") throw new Error("Only a signed, undelivered contract can be ended here")
    if (!DATE.test(on)) throw new Error("Enter a date")
    if (!reason.trim()) throw new Error("Give the reason, as written in the notice")
    if (!Number.isFinite(refund) || refund < 0 || refund > contract.deposit) throw new Error("Refund must be between 0 and the deposit paid")
    const { error } = await supabase.from("sale_contracts").update({
      status: "terminated",
      terminated_on: on,
      termination_reason: reason.trim(),
      refund_amount: money(refund),
    }).eq("id", id)
    if (error) throw new Error(error.message)
    await supabase.from("vehicles").update({ status: "Available" }).eq("id", contract.vehicle_id)
    return done(id)
  })
}

export async function recordRefundPaid(id: string, on: IsoDate): Promise<ActionResult> {
  return run(async () => {
    const { supabase, contract } = await context(id)
    if (!contract || !["cooled_off", "terminated"].includes(contract.status)) throw new Error("No refund is owed on this contract")
    if (!DATE.test(on)) throw new Error("Enter a date")
    const { error } = await supabase.from("sale_contracts").update({ refund_paid_on: on }).eq("id", id)
    if (error) throw new Error(error.message)
    return done(id)
  })
}
