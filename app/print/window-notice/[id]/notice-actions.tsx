"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"

export function NoticeActions({ vehicleId, affixedOn, problems, today }: {
  vehicleId: string; affixedOn: string | null; problems: string[]; today: string
}) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  async function markAffixed() {
    setSaving(true)
    const { error } = await createClient().from("vehicles").update({ window_notice_on: today }).eq("id", vehicleId)
    setSaving(false)
    if (error) return toast.error(error.message)
    toast.success("Window notice recorded as affixed")
    router.refresh()
  }

  return (
    <div className="print:hidden mb-6 rounded-md border border-neutral-300 bg-neutral-50 p-4 text-sm space-y-2">
      {problems.length > 0 && (
        <ul className="list-disc pl-5 text-red-700">{problems.map(p => <li key={p}>{p}</li>)}</ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => window.print()} className="rounded bg-black px-3 py-1.5 text-white">Print</button>
        <button onClick={markAffixed} disabled={saving || problems.length > 0} className="rounded border border-black px-3 py-1.5 disabled:opacity-40">
          {affixedOn ? `Affixed ${affixedOn} · record again today` : "Record as affixed today"}
        </button>
        <Link href="/dashboard/compliance" className="ml-auto underline">Back to compliance</Link>
      </div>
      <p className="text-neutral-600">Print this page on its own and keep the copy the buyer signs (Act s 52(6)). Reprint and re-affix whenever the price or details change.</p>
    </div>
  )
}
