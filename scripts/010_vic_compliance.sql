-- 010 — Victorian compliance: dealings book, sale contracts, defect notices,
-- staff register, and the vehicle facts the Motor Car Traders Act needs.
--
-- Records the Act requires kept (s 83A, 6 years; 7 for the VicRoads dealer
-- agreement) cannot be deleted: no delete policies, and triggers refuse DELETE.
-- Dealings book entries are write-once: a blank field may be filled in later
-- (a VicRoads notice date, say), but a recorded value never changes. Mistakes
-- are fixed with a correction entry.
--
-- Idempotent. Run after 009.

-- ─── profiles: feature switch ──────────────────────────────────────────
-- 'off' hides the module, 'test' shows it to founder accounts only,
-- 'live' shows it to the dealer.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS vic_compliance TEXT NOT NULL DEFAULT 'off';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_vic_compliance_chk') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_vic_compliance_chk CHECK (vic_compliance IN ('off', 'test', 'live'));
  END IF;
END $$;

-- ─── vehicles: facts the forms and checks need ─────────────────────────
ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS built_date             TEXT,
  ADD COLUMN IF NOT EXISTS compliance_date        TEXT,
  ADD COLUMN IF NOT EXISTS vehicle_category       TEXT,
  ADD COLUMN IF NOT EXISTS engine_number          TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS duty_class             TEXT NOT NULL DEFAULT 'passenger',
  ADD COLUMN IF NOT EXISTS odometer_unit          TEXT NOT NULL DEFAULT 'km',
  ADD COLUMN IF NOT EXISTS registered             BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS owned_by_dealer        BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS written_off            TEXT NOT NULL DEFAULT 'no',
  ADD COLUMN IF NOT EXISTS written_off_reported_on DATE,
  ADD COLUMN IF NOT EXISTS ppsr_searched_on       DATE,
  ADD COLUMN IF NOT EXISTS ppsr_certificate       TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ppsr_clear             BOOLEAN,
  ADD COLUMN IF NOT EXISTS is_import              BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sev_number             TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rav_entry_on           DATE,
  ADD COLUMN IF NOT EXISTS window_notice_on       DATE,
  ADD COLUMN IF NOT EXISTS transfer_to_dealer_on  DATE;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vehicles_vic_chk') THEN
    ALTER TABLE public.vehicles ADD CONSTRAINT vehicles_vic_chk CHECK (
      (built_date IS NULL OR built_date ~ '^\d{4}-\d{2}(-\d{2})?$')
      AND (compliance_date IS NULL OR compliance_date ~ '^\d{4}-\d{2}(-\d{2})?$')
      AND duty_class IN ('passenger', 'green_passenger', 'non_passenger')
      AND odometer_unit IN ('km', 'miles')
      AND written_off IN ('no', 'statutory', 'repairable')
    );
  END IF;
END $$;

-- ─── shared guards ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.refuse_delete()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% records must be kept and cannot be deleted', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END $$;

-- Allows a NULL column to be filled; refuses any change to a recorded value.
CREATE OR REPLACE FUNCTION public.fill_only()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  old_row JSONB := to_jsonb(OLD);
  new_row JSONB := to_jsonb(NEW);
  k TEXT;
BEGIN
  FOR k IN SELECT jsonb_object_keys(old_row) LOOP
    IF old_row -> k <> 'null'::jsonb AND old_row -> k IS DISTINCT FROM new_row -> k THEN
      RAISE EXCEPTION '%.% is already recorded and cannot be changed; add a correction entry', TG_TABLE_NAME, k
        USING ERRCODE = 'restrict_violation';
    END IF;
  END LOOP;
  RETURN NEW;
END $$;

-- ─── dealings book (Act s 35, Regs r 9, Form 2) ────────────────────────
CREATE TABLE IF NOT EXISTS public.dealings_book (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_no            INTEGER NOT NULL,
  kind                TEXT NOT NULL CHECK (kind IN ('acquisition', 'disposal', 'correction')),
  vehicle_id          UUID REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  acquisition_id      UUID REFERENCES public.dealings_book(id),
  corrects_id         UUID REFERENCES public.dealings_book(id),
  premises            TEXT NOT NULL,
  recorded_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Acquisition details
  rego_or_stock_no    TEXT,
  stock_number        TEXT,
  make_model          TEXT,
  vehicle_type        TEXT,
  built_date          TEXT,
  compliance_date     TEXT,
  vin                 TEXT,
  acquired_on         DATE,
  odometer            INTEGER,
  odometer_unit       TEXT CHECK (odometer_unit IN ('km', 'miles')),
  from_name           TEXT,
  from_address        TEXT,
  from_abn            TEXT,
  from_is_auction     BOOLEAN,
  from_date_of_birth  DATE,
  security_held_by    TEXT,
  security_paid_out   NUMERIC(12,2),
  security_paid_on    DATE,
  signed_by           TEXT,
  signed_document_ref TEXT,

  -- Disposal details
  sold_to_name        TEXT,
  sold_to_address     TEXT,
  delivered_on        DATE,
  rwc_number          TEXT,
  rwc_issued_on       DATE,
  vicroads_acquisition_notice_on DATE,
  vicroads_disposal_notice_on    DATE,
  rego_cancelled_on   DATE,

  -- Correction
  reason              TEXT,
  changes             JSONB,

  UNIQUE (user_id, entry_no),
  CHECK (kind <> 'acquisition' OR (vehicle_id IS NOT NULL AND make_model IS NOT NULL AND acquired_on IS NOT NULL
                                   AND odometer IS NOT NULL AND from_name IS NOT NULL AND from_address IS NOT NULL
                                   AND (vin IS NOT NULL OR rego_or_stock_no IS NOT NULL))),
  CHECK (kind <> 'disposal' OR (acquisition_id IS NOT NULL AND sold_to_name IS NOT NULL AND delivered_on IS NOT NULL
                                AND odometer IS NOT NULL)),
  CHECK (kind <> 'correction' OR (corrects_id IS NOT NULL AND reason IS NOT NULL AND changes IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS dealings_book_vehicle_idx ON public.dealings_book (vehicle_id);

CREATE OR REPLACE FUNCTION public.next_entry_no()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(TG_TABLE_NAME || NEW.user_id::text));
  IF TG_TABLE_NAME = 'dealings_book' THEN
    SELECT COALESCE(MAX(entry_no), 0) + 1 INTO NEW.entry_no FROM public.dealings_book WHERE user_id = NEW.user_id;
  ELSE
    SELECT COALESCE(MAX(serial_no), 0) + 1 INTO NEW.serial_no FROM public.sale_contracts WHERE user_id = NEW.user_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS dealings_book_number ON public.dealings_book;
CREATE TRIGGER dealings_book_number BEFORE INSERT ON public.dealings_book
  FOR EACH ROW EXECUTE FUNCTION public.next_entry_no();
DROP TRIGGER IF EXISTS dealings_book_fill_only ON public.dealings_book;
CREATE TRIGGER dealings_book_fill_only BEFORE UPDATE ON public.dealings_book
  FOR EACH ROW EXECUTE FUNCTION public.fill_only();
DROP TRIGGER IF EXISTS dealings_book_keep ON public.dealings_book;
CREATE TRIGGER dealings_book_keep BEFORE DELETE ON public.dealings_book
  FOR EACH ROW EXECUTE FUNCTION public.refuse_delete();

ALTER TABLE public.dealings_book ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "dealings_select_own" ON public.dealings_book;
CREATE POLICY "dealings_select_own" ON public.dealings_book FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "dealings_insert_own" ON public.dealings_book;
CREATE POLICY "dealings_insert_own" ON public.dealings_book FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "dealings_update_own" ON public.dealings_book;
CREATE POLICY "dealings_update_own" ON public.dealings_book FOR UPDATE USING (auth.uid() = user_id);

-- ─── defect notices (Act s 55, Form 5) ─────────────────────────────────
-- Write-once. A changed list is a new notice, affixed again.
CREATE TABLE IF NOT EXISTS public.defect_notices (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  vehicle_id  UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  defects     JSONB NOT NULL CHECK (jsonb_typeof(defects) = 'array' AND jsonb_array_length(defects) > 0),
  affixed_on  DATE NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS defect_notices_fill_only ON public.defect_notices;
CREATE TRIGGER defect_notices_fill_only BEFORE UPDATE ON public.defect_notices
  FOR EACH ROW EXECUTE FUNCTION public.fill_only();
DROP TRIGGER IF EXISTS defect_notices_keep ON public.defect_notices;
CREATE TRIGGER defect_notices_keep BEFORE DELETE ON public.defect_notices
  FOR EACH ROW EXECUTE FUNCTION public.refuse_delete();

ALTER TABLE public.defect_notices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "defect_notices_select_own" ON public.defect_notices;
CREATE POLICY "defect_notices_select_own" ON public.defect_notices FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "defect_notices_insert_own" ON public.defect_notices;
CREATE POLICY "defect_notices_insert_own" ON public.defect_notices FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ─── sale contracts (Act s 41, Regs Sch 2) ─────────────────────────────
CREATE TABLE IF NOT EXISTS public.sale_contracts (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  serial_no               INTEGER NOT NULL,
  vehicle_id              UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  customer_id             UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  sale_id                 UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  defect_notice_id        UUID REFERENCES public.defect_notices(id),
  status                  TEXT NOT NULL DEFAULT 'draft'
                          CHECK (status IN ('draft', 'signed', 'delivered', 'cooled_off', 'terminated')),

  -- Particulars (1) to (9), frozen once signed
  negotiated_by           TEXT NOT NULL DEFAULT '',
  buyer_type              TEXT NOT NULL DEFAULT 'individual'
                          CHECK (buyer_type IN ('individual', 'body_corporate', 'trader', 'employee')),
  buyer_name              TEXT NOT NULL DEFAULT '',
  buyer_address           TEXT NOT NULL DEFAULT '',
  buyer_date_of_birth     DATE,
  buyer_email             TEXT NOT NULL DEFAULT '',
  buyer_phone             TEXT NOT NULL DEFAULT '',
  vehicle_description     TEXT NOT NULL DEFAULT '',
  rego                    TEXT NOT NULL DEFAULT '',
  vin                     TEXT NOT NULL DEFAULT '',
  price                   NUMERIC(12,2),
  other_charges           NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_terms           TEXT NOT NULL DEFAULT '',
  deposit                 NUMERIC(12,2) NOT NULL DEFAULT 0,
  trade_in_description    TEXT NOT NULL DEFAULT '',
  trade_in_allowance      NUMERIC(12,2) NOT NULL DEFAULT 0,
  trade_in_payout         NUMERIC(12,2) NOT NULL DEFAULT 0,
  trade_in_financier      TEXT NOT NULL DEFAULT '',
  transfer_fee            NUMERIC(12,2),
  duty                    NUMERIC(12,2),
  registration_amount     NUMERIC(12,2) NOT NULL DEFAULT 0,
  charges_paid_by         TEXT NOT NULL DEFAULT 'purchaser' CHECK (charges_paid_by IN ('trader', 'purchaser')),
  odometer_at_signing     INTEGER,
  odometer_unit           TEXT NOT NULL DEFAULT 'km' CHECK (odometer_unit IN ('km', 'miles')),
  odometer_believed_true  BOOLEAN,
  lmct                    TEXT NOT NULL DEFAULT '',
  warranty_applies        BOOLEAN NOT NULL DEFAULT false,
  promises                TEXT NOT NULL DEFAULT '',
  finance_required        BOOLEAN NOT NULL DEFAULT false,
  finance_lender          TEXT NOT NULL DEFAULT '',
  finance_amount          NUMERIC(12,2),
  finance_type            TEXT NOT NULL DEFAULT '',
  finance_by              DATE,
  delivery_date           DATE,
  forfeit_amount          NUMERIC(12,2) NOT NULL DEFAULT 0,

  -- Events after signing
  signed_at               TIMESTAMPTZ,
  cooling_off_ends_on     DATE,
  copy_given_at           TIMESTAMPTZ,
  rwc_number              TEXT NOT NULL DEFAULT '',
  rwc_issued_on           DATE,
  delivered_on            DATE,
  trade_in_delivered_on   DATE,
  trade_in_payout_paid_on DATE,
  duty_paid_on            DATE,
  vicroads_lodged_on      DATE,
  terminated_on           DATE,
  termination_reason      TEXT NOT NULL DEFAULT '',
  refund_amount           NUMERIC(12,2),
  refund_paid_on          DATE,

  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (user_id, serial_no),
  CHECK (price IS NULL OR forfeit_amount <= ROUND(price * 0.05, 2)),
  CHECK (status = 'draft' OR signed_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS sale_contracts_vehicle_idx ON public.sale_contracts (vehicle_id);

DROP TRIGGER IF EXISTS sale_contracts_number ON public.sale_contracts;
CREATE TRIGGER sale_contracts_number BEFORE INSERT ON public.sale_contracts
  FOR EACH ROW EXECUTE FUNCTION public.next_entry_no();

-- Once signed, only the event columns may change.
CREATE OR REPLACE FUNCTION public.freeze_signed_contract()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  events TEXT[] := ARRAY[
    'status', 'cooling_off_ends_on', 'copy_given_at', 'rwc_number', 'rwc_issued_on', 'delivered_on',
    'trade_in_delivered_on', 'trade_in_payout_paid_on', 'duty_paid_on', 'vicroads_lodged_on',
    'terminated_on', 'termination_reason', 'refund_amount', 'refund_paid_on', 'sale_id', 'updated_at'
  ];
BEGIN
  NEW.updated_at := NOW();
  IF OLD.signed_at IS NOT NULL AND (to_jsonb(OLD) - events) IS DISTINCT FROM (to_jsonb(NEW) - events) THEN
    RAISE EXCEPTION 'Contract % is signed; its particulars cannot change', OLD.serial_no
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS sale_contracts_freeze ON public.sale_contracts;
CREATE TRIGGER sale_contracts_freeze BEFORE UPDATE ON public.sale_contracts
  FOR EACH ROW EXECUTE FUNCTION public.freeze_signed_contract();
DROP TRIGGER IF EXISTS sale_contracts_keep ON public.sale_contracts;
CREATE TRIGGER sale_contracts_keep BEFORE DELETE ON public.sale_contracts
  FOR EACH ROW EXECUTE FUNCTION public.refuse_delete();

ALTER TABLE public.sale_contracts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "contracts_select_own" ON public.sale_contracts;
CREATE POLICY "contracts_select_own" ON public.sale_contracts FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "contracts_insert_own" ON public.sale_contracts;
CREATE POLICY "contracts_insert_own" ON public.sale_contracts FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "contracts_update_own" ON public.sale_contracts;
CREATE POLICY "contracts_update_own" ON public.sale_contracts FOR UPDATE USING (auth.uid() = user_id);

-- ─── staff register (Act s 35A, Form 3) ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.staff_register (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name                   TEXT NOT NULL,
  position               TEXT NOT NULL DEFAULT '',
  sells_cars             BOOLEAN NOT NULL DEFAULT true,
  starts_on              DATE NOT NULL,
  ends_on                DATE,
  form3_signed_on        DATE,
  police_check_issued_on DATE,
  police_check_given_on  DATE,
  police_check_ref       TEXT NOT NULL DEFAULT '',
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS staff_register_keep ON public.staff_register;
CREATE TRIGGER staff_register_keep BEFORE DELETE ON public.staff_register
  FOR EACH ROW EXECUTE FUNCTION public.refuse_delete();

ALTER TABLE public.staff_register ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "staff_select_own" ON public.staff_register;
CREATE POLICY "staff_select_own" ON public.staff_register FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "staff_insert_own" ON public.staff_register;
CREATE POLICY "staff_insert_own" ON public.staff_register FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "staff_update_own" ON public.staff_register;
CREATE POLICY "staff_update_own" ON public.staff_register FOR UPDATE USING (auth.uid() = user_id);

-- ─── sales: records are kept, not deleted ──────────────────────────────
DROP POLICY IF EXISTS "sales_delete_own" ON public.sales;
