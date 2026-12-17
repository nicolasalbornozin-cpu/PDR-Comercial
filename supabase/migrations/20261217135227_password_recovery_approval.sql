begin;

alter table public.password_reset_requests
  add column notice_id uuid unique,
  add column approved_at timestamptz;

-- Recovery receipts are only read through the Edge Function.
revoke select, update on public.password_reset_requests from authenticated;

commit;
