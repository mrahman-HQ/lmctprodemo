import Link from "next/link"
import { notFound } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { ContractEditor } from "@/components/compliance/contract-editor"
import { melbourneToday } from "@/lib/compliance/dates"
import { coolingOffRetention, dealDeadlines, maxForfeit } from "@/lib/compliance/deal"
import { complianceEnabled, contractDeliveryFindings, contractMissing } from "@/lib/compliance/facts"
import type { DealingsEntry, Profile, SaleContract, Vehicle } from "@/lib/types"

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>()
  if (!complianceEnabled(profile)) notFound()

  const { data: contract } = await supabase.from("sale_contracts").select("*").eq("id", id).eq("user_id", user.id).maybeSingle<SaleContract>()
  if (!contract) notFound()
  const [{ data: vehicle }, { data: entries }] = await Promise.all([
    supabase.from("vehicles").select("*").eq("id", contract.vehicle_id).single<Vehicle>(),
    supabase.from("dealings_book").select("*").eq("vehicle_id", contract.vehicle_id).eq("user_id", user.id),
  ])
  if (!vehicle) notFound()

  const today = melbourneToday()
  const readiness = contract.status === "draft" || contract.status === "signed"
    ? contractDeliveryFindings(contract, vehicle, (entries ?? []) as DealingsEntry[], today, today)
    : []
  const deadlines = contract.signed_at
    ? dealDeadlines({
        signedOn: contract.signed_at.slice(0, 10),
        deliveryDateAgreed: contract.delivery_date,
        deliveredOn: contract.delivered_on,
        registered: vehicle.registered,
        buyerType: contract.buyer_type,
        tradeInDeliveredOn: contract.trade_in_delivered_on,
        tradeInPayout: contract.trade_in_payout,
        roadworthyIssuedOn: contract.rwc_issued_on,
      })
    : []

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/dashboard/compliance" className="text-sm text-muted-foreground hover:underline">Compliance</Link>
          <h1 className="text-2xl font-bold">Contract {contract.serial_no}</h1>
          <p className="text-muted-foreground">{contract.vehicle_description}</p>
        </div>
        <Link href={`/print/contract/${contract.id}`} className="text-sm underline">Print contract</Link>
      </div>
      <ContractEditor
        contract={contract}
        today={today}
        missing={contract.status === "draft" ? contractMissing(contract) : []}
        readiness={readiness}
        deadlines={deadlines}
        maxForfeit={contract.price ? maxForfeit(contract.price) : null}
        retention={contract.price ? coolingOffRetention(contract.price) : null}
        odometerNow={vehicle.odometer}
        registered={vehicle.registered}
      />
    </div>
  )
}
