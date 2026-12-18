"use client"

import Link from "next/link"

export function PrintBar({ back, note }: { back: string; note: string }) {
  return (
    <div className="print:hidden mb-6 rounded-md border border-neutral-300 bg-neutral-50 p-4 text-sm flex flex-wrap items-center gap-3">
      <button onClick={() => window.print()} className="rounded bg-black px-3 py-1.5 text-white">Print</button>
      <span className="text-neutral-600">{note}</span>
      <Link href={back} className="ml-auto underline">Back</Link>
    </div>
  )
}
