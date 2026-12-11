-- Persistent AI Overview storage and automatic background generation triggers.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table if not exists public.case_ai_overviews (
    case_type text not null check (case_type in ('submission', 'suvarnabhumi')),
    case_id text not null check (char_length(btrim(case_id)) between 1 and 64),
    status text not null default 'pending' check (status in ('pending', 'processing', 'ready', 'failed')),
    overview jsonb,
    meta jsonb,
    error_message text,
    job_token uuid,
    retry_count integer not null default 0,
    next_retry_at timestamptz,
    upgrade_token uuid,
    upgrade_status text check (upgrade_status is null or upgrade_status in ('pending', 'processing')),
    upgrade_next_retry_at timestamptz,
    upgrade_attempts integer not null default 0,
    upgrade_updated_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (case_type, case_id)
);

create index if not exists idx_case_ai_overviews_retry_queue
    on public.case_ai_overviews (next_retry_at)
    where status in ('failed', 'processing', 'pending');

create index if not exists idx_case_ai_overviews_upgrade_queue
    on public.case_ai_overviews (upgrade_next_retry_at)
    where status = 'ready' and (meta->>'model') = 'gemini-3.8-flash';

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
declare
    v_next_retry integer;
begin
    if new.status = 'ready' then
        new.retry_count := 0;
        new.next_retry_at := null;

        if (new.meta->>'model') = 'gemini-3.8-flash' then
            if tg_op = 'INSERT'
               or old.status is distinct from 'ready'
               or (old.meta->>'model') is distinct from 'gemini-3.8-flash' then
                new.upgrade_status := null;
                new.upgrade_token := null;
                new.upgrade_attempts := 0;
                new.upgrade_next_retry_at := now() + interval '5 minutes';
                new.upgrade_updated_at := null;
            end if;
        else
            new.upgrade_status := null;
            new.upgrade_token := null;
            new.upgrade_attempts := 0;
            new.upgrade_next_retry_at := null;
            new.upgrade_updated_at := null;
        end if;
    elsif new.status = 'failed' and (tg_op = 'INSERT' or old.status is distinct from 'failed') then
        new.upgrade_status := null;
        new.upgrade_token := null;
        new.upgrade_next_retry_at := null;
        new.upgrade_updated_at := null;

        if coalesce(new.error_message, '') ~ '(ไม่พบข้อมูลเคส|GEMINI_API_KEY|คีย์ Gemini API ไม่ถูกต้อง)' then
            new.next_retry_at := null;
        else
            v_next_retry := coalesce(case when tg_op = 'UPDATE' then old.retry_count else 0 end, 0) + 1;
            new.retry_count := v_next_retry;
            new.next_retry_at := case v_next_retry
                when 1 then now() + interval '2 minutes'
                when 2 then now() + interval '5 minutes'
                when 3 then now() + interval '15 minutes'
                when 4 then now() + interval '30 minutes'
                when 5 then now() + interval '60 minutes'
                else null
            end;
        end if;
    elsif new.status = 'pending' and (
        tg_op = 'INSERT'
        or old.status is distinct from 'pending'
        or new.job_token is null
        or old.updated_at is distinct from new.updated_at
    ) then
        new.job_token := gen_random_uuid();
        new.error_message := null;
        new.updated_at := now();
        new.next_retry_at := null;
        new.upgrade_status := null;
        new.upgrade_token := null;
        new.upgrade_next_retry_at := null;
        new.upgrade_updated_at := null;
        if current_setting('app.ai_retry_source', true) is distinct from 'cron' then
            new.retry_count := 0;
            new.upgrade_attempts := 0;
        end if;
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
    elsif new.status = 'ready'
       and new.upgrade_status = 'pending'
       and new.upgrade_token is not null
       and (tg_op = 'INSERT' or old.upgrade_token is distinct from new.upgrade_token) then
        perform net.http_post(
            url := 'https://kxyhvogyxocxmozqqsok.supabase.co/functions/v1/generate-case-ai-overview',
            headers := jsonb_build_object('Content-Type', 'application/json'),
            body := jsonb_build_object(
                'case_type', new.case_type,
                'case_id', new.case_id,
                'job_token', new.upgrade_token::text,
                'mode', 'upgrade'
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

create or replace function private.retry_failed_case_ai_overviews()
    returns integer
    language plpgsql
    security definer
    set search_path = ''
as $$
declare
    v_retried integer := 0;
begin
    perform set_config('app.ai_retry_source', 'cron', true);

    with due as (
        select case_type, case_id, status
        from public.case_ai_overviews
        where (status = 'failed' and next_retry_at is not null and next_retry_at <= now() and retry_count <= 5)
           or (status in ('processing', 'pending') and updated_at < now() - interval '4 minutes' and retry_count < 5)
        order by coalesce(next_retry_at, updated_at) asc
        limit 3
        for update skip locked
    )
    update public.case_ai_overviews c
    set status = 'pending',
        retry_count = case when due.status in ('processing', 'pending') then c.retry_count + 1 else c.retry_count end,
        error_message = null,
        next_retry_at = null,
        updated_at = now()
    from due
    where c.case_type = due.case_type
      and c.case_id = due.case_id;

    get diagnostics v_retried = row_count;
    return v_retried;
end;
$$;

revoke all on function private.retry_failed_case_ai_overviews() from public, anon, authenticated;

select cron.schedule(
    'retry-failed-case-ai-overviews',
    '*/2 * * * *',
    'select private.retry_failed_case_ai_overviews();'
);

create or replace function private.upgrade_fallback_case_ai_overviews()
    returns integer
    language plpgsql
    security definer
    set search_path = ''
as $$
declare
    v_queued integer := 0;
begin
    with due as (
        select case_type, case_id, upgrade_status
        from public.case_ai_overviews
        where status = 'ready'
          and (meta->>'model') = 'gemini-3.8-flash'
          and (
              (upgrade_status is null and upgrade_next_retry_at is not null and upgrade_next_retry_at <= now())
              or (upgrade_status in ('pending', 'processing') and coalesce(upgrade_updated_at, updated_at) < now() - interval '4 minutes')
          )
        order by coalesce(upgrade_next_retry_at, upgrade_updated_at, updated_at) asc
        limit 2
        for update skip locked
    )
    update public.case_ai_overviews c
    set upgrade_status = 'pending',
        upgrade_token = gen_random_uuid(),
        upgrade_next_retry_at = null,
        upgrade_updated_at = now(),
        upgrade_attempts = case
            when due.upgrade_status in ('pending', 'processing') then c.upgrade_attempts + 1
            else c.upgrade_attempts
        end
    from due
    where c.case_type = due.case_type
      and c.case_id = due.case_id;

    get diagnostics v_queued = row_count;
    return v_queued;
end;
$$;

revoke all on function private.upgrade_fallback_case_ai_overviews() from public, anon, authenticated;

select cron.schedule(
    'upgrade-38-flash-to-hydrogen-high',
    '*/5 * * * *',
    'select private.upgrade_fallback_case_ai_overviews();'
);
