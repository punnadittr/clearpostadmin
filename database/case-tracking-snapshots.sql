-- Cached live shipment tracking snapshots shared between AI Overview and Admin UI.
create table if not exists public.case_tracking_snapshots (
    case_type text not null check (case_type in ('submission', 'suvarnabhumi')),
    case_id text not null check (char_length(btrim(case_id)) between 1 and 64),
    tracking_number text not null check (char_length(btrim(tracking_number)) between 1 and 128),
    provider text not null check (provider in ('trackingmore', 'ship24', 'none')),
    carrier_code text,
    carrier_label text not null,
    status text not null check (status in (
        'pending', 'in_transit', 'out_for_delivery', 'customs_hold',
        'exception', 'delivered', 'not_found', 'unconfigured', 'error'
    )),
    snapshot jsonb not null,
    error_message text,
    fetched_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (case_type, case_id)
);

alter table public.case_tracking_snapshots enable row level security;

revoke all on public.case_tracking_snapshots from public, anon, authenticated;
grant select, insert, update on public.case_tracking_snapshots to authenticated;

drop policy if exists case_tracking_snapshots_admin_select on public.case_tracking_snapshots;
create policy case_tracking_snapshots_admin_select
    on public.case_tracking_snapshots
    for select
    to authenticated
    using ((select public.can_read_suvarnabhumi_requests()));

drop policy if exists case_tracking_snapshots_admin_insert on public.case_tracking_snapshots;
create policy case_tracking_snapshots_admin_insert
    on public.case_tracking_snapshots
    for insert
    to authenticated
    with check ((select public.can_read_suvarnabhumi_requests()));

drop policy if exists case_tracking_snapshots_admin_update on public.case_tracking_snapshots;
create policy case_tracking_snapshots_admin_update
    on public.case_tracking_snapshots
    for update
    to authenticated
    using ((select public.can_read_suvarnabhumi_requests()))
    with check ((select public.can_read_suvarnabhumi_requests()));
