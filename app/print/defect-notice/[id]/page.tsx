import { notFound, redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { complianceEnabled } from "@/lib/compliance/facts"
import { FORM_5 } from "@/lib/compliance/prescribed"
import { formatCurrency } from "@/lib/utils"
import type { DefectNotice, Profile, Vehicle } from "@/lib/types"
import { PrintBar } from "../../print-bar"

// Form 5 (Act s 55, Regs r 13).
export default async function DefectNoticePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>()
  if (!profile || !complianceEnabled(profile)) notFound()
  const { data: notice } = await supabase.from("defect_notices").select("*").eq("id", id).eq("user_id", user.id).maybeSingle<DefectNotice>()
  if (!notice) notFound()
  const { data: v } = await supabase.from("vehicles").select("*").eq("id", notice.vehicle_id).single<Vehicle>()
  if (!v) notFound()

  return (
    <main className="mx-auto max-w-[190mm] bg-white text-black p-8 print:p-0 text-[11pt] leading-snug">
      <PrintBar back="/dashboard/compliance" note={`Affixed ${notice.affixed_on}. Keep it on the car; the buyer signs a copy at or before the sale and keeps a signed copy.`} />
      <p className="text-center">{FORM_5.act}</p>
      <h1 className="text-center text-lg font-bold mt-1">{FORM_5.title}</h1>

      <dl className="mt-6 space-y-1">
        <div><dt className="inline font-semibold">Make and model of motor car: </dt><dd className="inline">{[v.year, v.make, v.model, v.variant].filter(Boolean).join(" ")}</dd></div>
        <div><dt className="inline font-semibold">Registration number (if applicable): </dt><dd className="inline">{v.registered ? v.rego : ""}</dd></div>
        <div><dt className="inline font-semibold">Vehicle identification number, or if vehicle identification number is not reasonably ascertainable, any other number by which the motor car may be identified: </dt><dd className="inline">{v.vin || v.engine_number}</dd></div>
        <div><dt className="inline font-semibold">Trading name and LMCT No.: </dt><dd className="inline">{profile.dealer_name}, LMCT {profile.lmct}</dd></div>
      </dl>

      <table className="w-full mt-6 border-collapse border border-black">
        <thead>
          <tr><th className="border border-black p-2 text-left">Description of defect</th><th className="border border-black p-2 text-left w-1/3">Estimate of fair cost of repairing or making good</th></tr>
        </thead>
        <tbody>
          {notice.defects.map((d, i) => (
            <tr key={i}><td className="border border-black p-2">{d.description}</td><td className="border border-black p-2">{formatCurrency(d.estimate)}</td></tr>
          ))}
        </tbody>
      </table>

      <p className="mt-4 font-bold">{FORM_5.notWarranted}</p>

      <section className="mt-8 grid grid-cols-2 gap-8">
        <div><div className="border-b border-black h-10" /><p>Signature of purchaser:</p></div>
        <div><div className="border-b border-black h-10" /><p>Signature of motor car trader:</p></div>
      </section>
      <p className="mt-4">Licence or LMCT No.: {profile.lmct}</p>

      <section className="mt-6 text-[9.5pt]">
        <p className="font-semibold">Notes:</p>
        <p>This notice will only have effect if—</p>
        {FORM_5.notes.map(n => <p key={n} className="pl-4">{n}</p>)}
      </section>
    </main>
  )
}
