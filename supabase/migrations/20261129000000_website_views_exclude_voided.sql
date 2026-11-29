-- Exclude compensatingly voided outgoing sales (R5-03) from the Owner Dashboard
-- read view while preserving every existing view column, security_barrier flag,
-- and RLS / role isolation. Strictly additive/idempotent view update.

CREATE OR REPLACE VIEW public.website_outgoing_sales
WITH (security_barrier = true, security_invoker = false) AS
SELECT
  id,
  sale_date,
  book_number,
  page_number,
  serial_number,
  party_name,
  vehicle_number,
  material_name,
  qty,
  final_amount,
  remaining_credit
FROM public.outgoing_sales
WHERE EXISTS (
  SELECT 1
  FROM public.website_approver_principals p
  WHERE p.supabase_user_id = auth.uid()
    AND p.active
)
AND NOT public.mbm_is_sync_principal()
AND voided_at IS NULL;

REVOKE ALL ON public.website_outgoing_sales FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.website_outgoing_sales TO authenticated;
