import { test } from "node:test"
import assert from "node:assert/strict"
import { addMonths, manufactureDate } from "./dates.ts"
import { driveAwayPrice, motorVehicleDuty } from "./pricing.ts"
import { statutoryWarranty, warrantyPeriod, type WarrantyInput } from "./warranty.ts"
import { coolingOff, coolingOffRetention, dealDeadlines, isUnder18, maxForfeit, stockDeadlines } from "./deal.ts"
import {
  deliveryFindings, listingFindings, missingParticulars, needsWindowNotice, stockFindings,
  type ContractParticulars, type SaleFacts, type StockFacts,
} from "./gates.ts"

const ON = "2026-12-18"

test("duty applies the band rate to the whole value, per $200 or part", () => {
  assert.equal(motorVehicleDuty(15_000, "passenger", ON), 630)
  assert.equal(motorVehicleDuty(45_000, "passenger", ON), 1_890)
  assert.equal(motorVehicleDuty(120_000, "passenger", ON), 8_400)
  assert.equal(motorVehicleDuty(80_800, "passenger", ON), 3_393.6)
  assert.equal(motorVehicleDuty(81_000, "passenger", ON), 4_212)
  assert.equal(motorVehicleDuty(15_001, "passenger", ON), 638.4)
  assert.equal(motorVehicleDuty(120_000, "green_passenger", ON), 5_040)
  assert.equal(motorVehicleDuty(0, "passenger", ON), 0)
})

test("drive-away price adds duty and the transfer fee", () => {
  assert.deepEqual(driveAwayPrice(15_000, "passenger", ON), {
    cashPrice: 15_000, duty: 630, transferFee: 47.5, registration: 0, driveAway: 15_677.5,
  })
})

test("rates before the first recorded year are refused", () => {
  assert.throws(() => motorVehicleDuty(10_000, "passenger", "2025-06-30"))
})

test("month-only build dates count from the first of the next month", () => {
  assert.equal(manufactureDate("2016-12"), "2017-01-01")
  assert.equal(manufactureDate("2016-12-31"), "2016-12-31")
  assert.equal(addMonths("2026-11-30", 3), "2027-02-28")
})

const base: WarrantyInput = {
  builtDate: "2018-05", complianceDate: null, saleDate: ON, odometer: 90_000, odometerUnit: "km",
  category: "MA", isMotorcycle: false, buyerType: "individual", buyerHeldThreeMonths: false, publicAuction: false,
}

test("statutory warranty: age and kilometre limits", () => {
  assert.equal(statutoryWarranty(base).applies, true)
  assert.equal(statutoryWarranty({ ...base, builtDate: "2016-12" }).applies, true)
  assert.equal(statutoryWarranty({ ...base, builtDate: "2016-11" }).applies, false)
  assert.equal(statutoryWarranty({ ...base, odometer: 159_999 }).applies, true)
  assert.equal(statutoryWarranty({ ...base, odometer: 160_000 }).applies, false)
  assert.equal(statutoryWarranty({ ...base, odometer: 100_000, odometerUnit: "miles" }).applies, false)
  assert.equal(statutoryWarranty({ ...base, builtDate: null, complianceDate: "2019-03-01" }).applies, true)
  assert.equal(statutoryWarranty({ ...base, builtDate: null }).applies, false)
})

test("statutory warranty: excluded buyers and vehicles", () => {
  for (const change of [
    { category: "NA" }, { category: "md" }, { buyerType: "trader" as const }, { buyerType: "employee" as const },
    { isMotorcycle: true }, { buyerHeldThreeMonths: true }, { publicAuction: true },
  ]) {
    assert.equal(statutoryWarranty({ ...base, ...change }).applies, false, JSON.stringify(change))
  }
  assert.equal(statutoryWarranty({ ...base, buyerType: "body_corporate" }).applies, true)
})

test("warranty period runs 3 months from the day after delivery, extended by repair days", () => {
  assert.deepEqual(warrantyPeriod(ON, 50_000), { endsOn: "2027-03-19", endsAtKm: 55_000 })
  assert.equal(warrantyPeriod(ON, 50_000, 5).endsOn, "2027-03-24")
})

test("cooling-off skips weekends and public holidays", () => {
  assert.equal(coolingOff("2026-03-02", "individual", "MA", false).endsOn, "2026-03-05")
  assert.equal(coolingOff("2026-12-24", "individual", "MA", false).endsOn, "2026-12-31")
  assert.equal(coolingOff("2026-09-23", "individual", "MA", false).endsOn, "2026-09-29")
  assert.equal(coolingOff("2026-10-30", "individual", "MA", false).endsOn, "2026-11-05")
})

test("cooling-off flags an unannounced Grand Final eve", () => {
  const r = coolingOff("2027-09-22", "individual", "MA", false)
  assert.equal(r.uncertain, true)
  assert.equal(coolingOff("2026-09-23", "individual", "MA", false).uncertain, false)
  assert.equal(coolingOff("2029-03-05", "individual", "MA", false).uncertain, true)
})

test("cooling-off does not apply to traders, companies, commercial vehicles or auctions", () => {
  assert.equal(coolingOff(ON, "trader", "MA", false).applies, false)
  assert.equal(coolingOff(ON, "body_corporate", "MA", false).applies, false)
  assert.equal(coolingOff(ON, "individual", "NB", false).applies, false)
  assert.equal(coolingOff(ON, "individual", "MA", true).applies, false)
  assert.equal(coolingOff(ON, "employee", "MA", false).applies, true)
})

test("money limits", () => {
  assert.equal(coolingOffRetention(5_000), 100)
  assert.equal(coolingOffRetention(25_000), 250)
  assert.equal(maxForfeit(20_000), 1_000)
})

test("under-18 check", () => {
  assert.equal(isUnder18("2008-12-19", ON), true)
  assert.equal(isUnder18("2008-12-18", ON), false)
  assert.equal(isUnder18(null, ON), null)
})

test("deal deadlines", () => {
  const d = dealDeadlines({
    signedOn: "2026-12-01", deliveryDateAgreed: null, deliveredOn: "2026-12-04", registered: true,
    buyerType: "individual", tradeInDeliveredOn: "2026-12-04", tradeInPayout: 8_000, roadworthyIssuedOn: "2026-11-20",
  })
  const due = Object.fromEntries(d.map(x => [x.code, x.dueOn]))
  assert.equal(due.vicroads_lodge, "2026-12-18")
  assert.equal(due.trade_in_payout, "2027-01-01")
  assert.equal(due.rescission_window, "2027-03-01")
  assert.equal(due.roadworthy_expiry, undefined)
  const late = dealDeadlines({
    signedOn: "2026-12-01", deliveryDateAgreed: "2026-12-10", deliveredOn: null, registered: true,
    buyerType: "trader", tradeInDeliveredOn: null, tradeInPayout: 0, roadworthyIssuedOn: null,
  })
  assert.deepEqual(late.map(x => x.code), ["late_delivery", "rescission_window"])
  const stock = stockDeadlines("2026-12-10", true, true)
  assert.equal(stock.find(x => x.code === "written_off_report")?.dueOn, "2026-12-17")
  assert.equal(stock.find(x => x.code === "transfer_to_dealer")?.dueOn, "2026-12-24")
})

test("window notice requirement", () => {
  assert.equal(needsWindowNotice("MA", 2018), true)
  assert.equal(needsWindowNotice("NA", 2018), true)
  assert.equal(needsWindowNotice("MD", 2018), false)
  assert.equal(needsWindowNotice("MA", 1940), false)
  assert.equal(needsWindowNotice("MA", 2000), true)
})

const cleanStock: StockFacts = {
  hasAcquisitionEntry: true, acquisitionSigned: true, ownedByDealer: true, sellerDateOfBirth: "1980-01-01",
  acquiredOn: "2026-12-01", category: "MA", builtYear: 2019, windowNoticeOn: "2026-12-02",
  ppsrSearchedOn: "2026-12-01", ppsrClear: true, writtenOff: "no", writtenOffReportedOn: null,
  isImport: false, ravEntryOn: null, registered: true,
}

test("stock gate passes a clean car and blocks each failure", () => {
  assert.deepEqual(stockFindings(cleanStock, ON), [])
  const codes = (s: Partial<StockFacts>) => stockFindings({ ...cleanStock, ...s }, ON).map(f => `${f.code}:${f.level}`)
  assert.deepEqual(codes({ hasAcquisitionEntry: false }), ["no_dealings_entry:block"])
  assert.deepEqual(codes({ acquisitionSigned: false }), ["dealings_unsigned:block"])
  assert.deepEqual(codes({ ownedByDealer: false }), ["consignment:block"])
  assert.deepEqual(codes({ sellerDateOfBirth: "2010-01-01" }), ["seller_under_18:block"])
  assert.deepEqual(codes({ windowNoticeOn: null }), ["no_window_notice:block"])
  assert.deepEqual(codes({ ppsrClear: false }), ["ppsr_encumbered:block"])
  assert.deepEqual(codes({ ppsrClear: null, ppsrSearchedOn: null }), ["ppsr_missing:warn"])
  assert.deepEqual(codes({ writtenOff: "repairable" }), ["written_off_unreported:block"])
  assert.deepEqual(codes({ writtenOff: "repairable", acquiredOn: "2026-12-15" }), ["written_off_unreported:warn"])
  assert.deepEqual(codes({ isImport: true }), ["not_on_rav:block"])
})

const particulars: ContractParticulars = {
  traderOrEmployeeName: "Sam", vehicleDescription: "2019 Toyota Alphard", regoOrVin: "1AB2CD", price: 45_000,
  paymentTerms: "Balance on delivery", transferFeeAndDuty: 1_937.5, odometerAtSigning: 61_000,
  odometerBelievedTrue: true, lmct: "12713", serialNo: 1,
}

test("contract particulars", () => {
  assert.deepEqual(missingParticulars(particulars), [])
  assert.deepEqual(missingParticulars({ ...particulars, serialNo: null, odometerBelievedTrue: null }), [
    "whether the odometer is believed true", "agreement serial number",
  ])
})

const sale: SaleFacts = {
  buyerType: "individual", buyerDateOfBirth: "1990-05-05", signedOn: "2026-12-14", deliveryOn: ON,
  roadworthyIssuedOn: "2026-12-10", coolingOffEndsOn: "2026-12-17", missingParticulars: [],
}

test("delivery gate", () => {
  assert.deepEqual(deliveryFindings(cleanStock, sale, ON), [])
  const codes = (s: Partial<SaleFacts>, st: Partial<StockFacts> = {}) =>
    deliveryFindings({ ...cleanStock, ...st }, { ...sale, ...s }, ON).map(f => f.code)
  assert.deepEqual(codes({ roadworthyIssuedOn: null }), ["no_roadworthy"])
  assert.deepEqual(codes({ roadworthyIssuedOn: "2026-11-17" }), ["roadworthy_stale"])
  assert.deepEqual(codes({ roadworthyIssuedOn: "2026-11-18" }), [])
  assert.deepEqual(codes({ roadworthyIssuedOn: "2026-12-19" }), ["roadworthy_stale"])
  assert.deepEqual(codes({ roadworthyIssuedOn: null }, { registered: false }), [])
  assert.deepEqual(codes({ buyerDateOfBirth: "2010-01-01" }), ["buyer_under_18"])
  assert.deepEqual(codes({ buyerDateOfBirth: null }), ["buyer_dob_missing"])
  assert.deepEqual(codes({ coolingOffEndsOn: ON }), ["delivery_in_cooling_off"])
  assert.deepEqual(codes({ missingParticulars: ["price"] }), ["contract_incomplete"])
  assert.deepEqual(codes({ buyerType: "trader", roadworthyIssuedOn: null, missingParticulars: ["price"] }, { windowNoticeOn: null }), [])
})

test("advertising checks", () => {
  const ok = { text: "2019 Toyota Alphard $45,990 drive away. Rego 1AB-2CD. LMCT 12713", lmct: "12713", driveAwayPrice: 45_990, rego: "1AB2CD", vin: "", registered: true }
  assert.deepEqual(listingFindings(ok), [])
  assert.deepEqual(listingFindings({ ...ok, text: "Alphard rego 1AB2CD" }).map(f => f.code), ["ad_no_lmct"])
  assert.deepEqual(listingFindings({ ...ok, text: "Alphard LMCT 12713" }).map(f => f.code), ["ad_no_identifier"])
  assert.deepEqual(listingFindings({ ...ok, driveAwayPrice: null }).map(f => f.code), ["ad_no_price"])
  assert.deepEqual(listingFindings({ ...ok, registered: false, vin: "AYH30-0012345", text: "LMCT 12713 VIN AYH300012345" }), [])
})
