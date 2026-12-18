import { notFound, redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { melbourneToday } from "@/lib/compliance/dates"
import { acquisitionFor, complianceEnabled, pricesFor, warrantyFor } from "@/lib/compliance/facts"
import { needsWindowNotice } from "@/lib/compliance/gates"
import { formatCurrency } from "@/lib/utils"
import type { DealingsEntry, Profile, Vehicle } from "@/lib/types"
import { FORM_4 } from "@/lib/compliance/prescribed"
import { NoticeActions } from "./notice-actions"

// Form 4 (Regs r 11): a standalone page, nothing else printed with it.
export default async function WindowNoticePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>()
  if (!complianceEnabled(profile)) notFound()

  const [{ data: vehicle }, { data: entries }] = await Promise.all([
    supabase.from("vehicles").select("*").eq("id", id).eq("user_id", user.id).maybeSingle<Vehicle>(),
    supabase.from("dealings_book").select("*").eq("vehicle_id", id).eq("user_id", user.id),
  ])
  if (!vehicle || !profile) notFound()

  const today = melbourneToday()
  const acq = acquisitionFor(vehicle.id, (entries ?? []) as DealingsEntry[])
  const warranty = warrantyFor(vehicle, today)
  const price = pricesFor(vehicle, today)
  const builtYear = Number((vehicle.built_date || vehicle.compliance_date || String(vehicle.year)).slice(0, 4))
  const problems = [
    !acq && "No dealings book acquisition entry, so item B has no recorded odometer reading.",
    !profile.lmct && "No LMCT number in Settings.",
    !vehicle.price && "No cash price on the car.",
    !vehicle.vin && "No VIN on the car.",
    !needsWindowNotice(vehicle.vehicle_category, builtYear) && "This vehicle does not need a window notice (commercial vehicle or built before 1943).",
  ].filter(Boolean) as string[]

  const t = FORM_4.items
  const rows: [string, string, string][] = [
    ["A", t.A, `${profile.dealer_name}, ${profile.address}`],
    ["B", t.B, acq?.odometer != null ? `${acq.odometer.toLocaleString()} ${acq.odometer_unit}` : ""],
    ["C", t.C, `${formatCurrency(price.cashPrice)}. The cash price does not include transfer fees or duty. Sold ${vehicle.registered ? "with" : "without"} registration.`],
    ["D", t.D, formatCurrency(price.driveAway)],
    ["E", t.E, vehicle.built_date ?? ""],
    ["F", t.F, vehicle.compliance_date ?? ""],
    ["G", t.G, [vehicle.year, vehicle.make, vehicle.model, vehicle.variant].filter(Boolean).join(" ")],
    ["H", t.H, vehicle.registered ? vehicle.rego : ""],
    ["I", t.I, vehicle.vin],
    ["J", t.J, vehicle.vin ? "" : vehicle.engine_number],
    ["K", t.K, vehicle.written_off === "no" ? "Not entered on a written-off vehicles register" : `Entered on a written-off vehicles register (${vehicle.written_off} write-off)`],
  ]

  return (
    <main className="mx-auto max-w-[190mm] bg-white text-black p-8 print:p-0 text-[11pt] leading-snug">
      <NoticeActions vehicleId={vehicle.id} affixedOn={vehicle.window_notice_on} problems={problems} today={today} />

      <p className="text-center">Motor Car Traders Act 1986 · Form 4</p>

      <section className="mt-4 border-2 border-black p-4">
        <h2 className="font-bold">{FORM_4.partA}</h2>
        <p className="mt-2 font-semibold">Warranty Information</p>
        <p>{FORM_4.question}</p>
        <p className="mt-1 text-lg font-bold">{warranty.applies ? "☒ Yes   ☐ No" : "☐ Yes   ☒ No"}</p>
        <p className="mt-2 font-semibold">Please note</p>
        {FORM_4.pleaseNote.map(n => <p key={n} className="mt-1 text-[10pt]">{n}</p>)}
      </section>

      <section className="mt-4 border-2 border-black p-4">
        <h2 className="font-bold">{FORM_4.partB}</h2>
        <table className="w-full mt-2 border-collapse">
          <tbody>
            {rows.map(([item, label, value]) => (
              <tr key={item} className="border-t border-black/40">
                <td className="py-1.5 pr-2 align-top font-bold w-6">{item}.</td>
                <td className="py-1.5 pr-4 align-top w-1/2 text-[9.5pt]">{label}</td>
                <td className="py-1.5 align-top font-medium">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mt-6 space-y-6">
        <p>Signature of motor car trader: ______________________________</p>
        <p>LMCT No.: <span className="font-bold">{profile.lmct}</span></p>
        <p>Signature of purchaser: ______________________________</p>
      </section>

      <p className="mt-6 text-center text-lg font-bold">{FORM_4.affix}</p>
      <p className="mt-2 text-[9pt]">{FORM_4.note}</p>
    </main>
  )
}
