-- Persistent AI Overview storage and automatic background generation triggers.
create extension if not exists pg_net with schema extensions;

create table if not exists public.case_ai_overviews (
    case_type text not null check (case_type in ('submission', 'suvarnabhumi')),
    case_id text not null check (char_length(btrim(case_id)) between 1 and 64),
    status text not null default 'pending' check (status in ('pending', 'processing', 'ready', 'failed')),
    overview jsonb,
    meta jsonb,
    error_message text,
    job_token uuid,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (case_type, case_id)
);

alter table public.case_ai_overviews enable row level security;

revoke all on public.case_ai_overviews from public, anon, authenticated;
grant select (case_type, case_id, status, overview, meta, error_message, created_at, updated_at) on public.case_ai_overviews to authenticated;
grant insert (case_type, case_id, status, error_message, updated_at) on public.case_ai_overviews to authenticated;
grant update (case_type, case_id, status, error_message, updated_at) on public.case_ai_overviews to authenticated;

drop policy if exists case_ai_overviews_admin_select on public.case_ai_overviews;
create policy case_ai_overviews_admin_select
    on public.case_ai_overviews
    for select
    to authenticated
    using ((select public.can_read_suvarnabhumi_requests()));

drop policy if exists case_ai_overviews_admin_insert on public.case_ai_overviews;
create policy case_ai_overviews_admin_insert
    on public.case_ai_overviews
    for insert
    to authenticated
    with check ((select public.can_read_suvarnabhumi_requests()));

drop policy if exists case_ai_overviews_admin_update on public.case_ai_overviews;
create policy case_ai_overviews_admin_update
    on public.case_ai_overviews
    for update
    to authenticated
    using ((select public.can_read_suvarnabhumi_requests()))
    with check ((select public.can_read_suvarnabhumi_requests()));

create or replace function private.prepare_case_ai_overview_job()
    returns trigger
    language plpgsql
    security definer
    set search_path = ''
as $$
begin
    if new.status = 'pending' and (
        tg_op = 'INSERT'
        or old.status is distinct from 'pending'
        or new.job_token is null
        or old.updated_at is distinct from new.updated_at
    ) then
        new.job_token := gen_random_uuid();
        new.error_message := null;
        new.updated_at := now();
    end if;
    return new;
end;
$$;

revoke all on function private.prepare_case_ai_overview_job() from public, anon, authenticated;

create or replace function private.dispatch_case_ai_overview_job()
    returns trigger
    language plpgsql
    security definer
    set search_path = ''
as $$
begin
    if new.status = 'pending'
       and new.job_token is not null
       and (tg_op = 'INSERT' or old.job_token is distinct from new.job_token) then
        perform net.http_post(
            url := 'https://kxyhvogyxocxmozqqsok.supabase.co/functions/v1/generate-case-ai-overview',
            headers := jsonb_build_object('Content-Type', 'application/json'),
            body := jsonb_build_object(
                'case_type', new.case_type,
                'case_id', new.case_id,
                'job_token', new.job_token::text
            ),
            timeout_milliseconds := 10000
        );
    end if;
    return new;
exception
    when others then
        raise warning 'dispatch_case_ai_overview_job failed for %/%: %', new.case_type, new.case_id, sqlerrm;
        return new;
end;
$$;

revoke all on function private.dispatch_case_ai_overview_job() from public, anon, authenticated;

drop trigger if exists trg_case_ai_overviews_prepare on public.case_ai_overviews;
create trigger trg_case_ai_overviews_prepare
    before insert or update on public.case_ai_overviews
    for each row
    execute function private.prepare_case_ai_overview_job();

drop trigger if exists trg_case_ai_overviews_dispatch on public.case_ai_overviews;
create trigger trg_case_ai_overviews_dispatch
    after insert or update on public.case_ai_overviews
    for each row
    execute function private.dispatch_case_ai_overview_job();

create or replace function private.enqueue_case_ai_overview()
    returns trigger
    language plpgsql
    security definer
    set search_path = ''
as $$
declare
    v_case_type text := tg_argv[0];
    v_case_id text := new.id::text;
begin
    insert into public.case_ai_overviews (
        case_type,
        case_id,
        status,
        error_message,
        updated_at
    )
    values (
        v_case_type,
        v_case_id,
        'pending',
        null,
        now()
    )
    on conflict (case_type, case_id) do update
        set status = 'pending',
            error_message = null,
            updated_at = now();

    return new;
exception
    when others then
        raise warning 'enqueue_case_ai_overview failed for %/%: %', v_case_type, v_case_id, sqlerrm;
        return new;
end;
$$;

revoke all on function private.enqueue_case_ai_overview() from public, anon, authenticated;

drop trigger if exists trg_form_submissions_ai_overview on public.form_submissions;
create trigger trg_form_submissions_ai_overview
    after insert on public.form_submissions
    for each row
    execute function private.enqueue_case_ai_overview('submission');

drop trigger if exists trg_suvarnabhumi_ai_overview on public.suvarnabhumi_clearance_requests;
create trigger trg_suvarnabhumi_ai_overview
    after insert on public.suvarnabhumi_clearance_requests
    for each row
    execute function private.enqueue_case_ai_overview('suvarnabhumi');
