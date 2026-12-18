"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { VicComplianceMode } from "@/lib/types"

const MODES: { value: VicComplianceMode; label: string; detail: string }[] = [
  { value: "off", label: "Off", detail: "Hidden." },
  { value: "test", label: "Test", detail: "Visible to founder accounts only." },
  { value: "live", label: "Live", detail: "Visible to everyone on this account." },
]

export function ComplianceSwitch({ userId, mode }: { userId: string; mode: VicComplianceMode }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  async function change(next: VicComplianceMode) {
    setSaving(true)
    const { error } = await createClient().from("profiles").update({ vic_compliance: next }).eq("id", userId)
    setSaving(false)
    if (error) return toast.error(error.message)
    toast.success(`Victorian compliance is ${next}`)
    router.refresh()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Victorian compliance</CardTitle>
        <CardDescription>Dealings book, window notices, sale contracts, defect notices and staff register under the Motor Car Traders Act 1986.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {MODES.map(m => (
          <button
            key={m.value}
            disabled={saving}
            onClick={() => change(m.value)}
            className={`rounded-md border px-3 py-2 text-left text-sm ${mode === m.value ? "border-primary bg-secondary" : "border-border hover:bg-secondary/60"}`}
          >
            <div className="font-medium">{m.label}</div>
            <div className="text-xs text-muted-foreground">{m.detail}</div>
          </button>
        ))}
      </CardContent>
    </Card>
  )
}
