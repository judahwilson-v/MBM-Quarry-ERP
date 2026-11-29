-- Phase 3 additive schema evolution for R5-01 (archival), R5-02 (customer advances),
-- R5-03 3c (sale voiding without deletion), F05 (actor attribution),
-- R5-07 (high-value threshold setting), and R5-09 (single-quarry site lock).
-- Strictly additive; preserves all existing tables, columns, rows, and 9hg security boundaries.

ALTER TABLE public.outgoing_sales
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS void_change_request_id TEXT,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_outgoing_sales_voided_at ON public.outgoing_sales (voided_at);
CREATE INDEX IF NOT EXISTS idx_outgoing_sales_archived_at ON public.outgoing_sales (archived_at);

ALTER TABLE public.party_collections
  ADD COLUMN IF NOT EXISTS advance_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS refund_amount DOUBLE PRECISION NOT NULL DEFAULT 0;

ALTER TABLE public.financial_events
  ADD COLUMN IF NOT EXISTS actor_user_id TEXT,
  ADD COLUMN IF NOT EXISTS actor_name TEXT;

ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS actor_user_id TEXT,
  ADD COLUMN IF NOT EXISTS actor_name TEXT;

ALTER TABLE public.global_settings
  ADD COLUMN IF NOT EXISTS high_value_approval_threshold DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS quarry_site_id TEXT DEFAULT 'palakkad-main';

-- Extend column-level allowlist on public.global_settings for authenticated
-- sync role (matching 9hg safe columns) while continuing to forbid admin_pin and delete_pin.
-- Note: PostgreSQL requires the column list on EACH privilege separately.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT SELECT (high_value_approval_threshold, quarry_site_id), INSERT (high_value_approval_threshold, quarry_site_id), UPDATE (high_value_approval_threshold, quarry_site_id) ON public.global_settings TO authenticated';
  END IF;
END $$;
