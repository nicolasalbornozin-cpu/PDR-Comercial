begin;

create table public.password_recovery_devices (
  user_id uuid not null references public.profiles(id) on delete cascade,
  proof_hash text not null check (proof_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  primary key (user_id, proof_hash)
);

alter table public.password_recovery_devices enable row level security;
revoke all on public.password_recovery_devices from public, anon, authenticated;
grant select, insert, update, delete on public.password_recovery_devices to service_role;

alter table public.password_reset_requests
  add column device_proof_hash text check (device_proof_hash ~ '^[0-9a-f]{64}$'),
  add column consumed_at timestamptz;

commit;
