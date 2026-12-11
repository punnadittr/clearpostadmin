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

drop index if exists idx_case_ai_overviews_upgrade_queue;
create index if not exists idx_case_ai_overviews_upgrade_queue
    on public.case_ai_overviews (upgrade_next_retry_at)
    where status = 'ready' and (meta->>'model') in ('gemini-3.8-flash', 'gemini-3.5-flash-lite');

create index if not exists idx_case_ai_overviews_pending_queue
    on public.case_ai_overviews (updated_at, created_at)
    where status = 'pending' and job_token is null;

create index if not exists idx_case_ai_overviews_active_slots
    on public.case_ai_overviews (updated_at)
    where status = 'processing' or (status = 'pending' and job_token is not null);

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

create or replace function private.drain_case_ai_overview_queue(p_max_concurrent integer default 2)
    returns integer
    language plpgsql
    security definer
    set search_path = ''
as $$
declare
    v_active integer := 0;
    v_slots integer := 0;
    v_dispatched integer := 0;
begin
    if current_setting('app.ai_queue_dispatch', true) = '1' then
        return 0;
    end if;

    perform pg_advisory_xact_lock(hashtext('case_ai_overviews_dispatch_queue'));

    select count(*)::integer
    into v_active
    from public.case_ai_overviews
    where (status = 'processing' and updated_at >= now() - interval '4 minutes')
       or (status = 'pending' and job_token is not null and updated_at >= now() - interval '4 minutes')
       or (status = 'ready' and upgrade_status in ('pending', 'processing') and coalesce(upgrade_updated_at, updated_at) >= now() - interval '4 minutes');

    v_slots := greatest(0, p_max_concurrent - v_active);
    if v_slots = 0 then
        return 0;
    end if;

    perform set_config('app.ai_queue_dispatch', '1', true);

    with next_jobs as (
        select case_type, case_id
        from public.case_ai_overviews
        where status = 'pending'
          and job_token is null
        order by updated_at asc, created_at asc
        limit v_slots
        for update skip locked
    )
    update public.case_ai_overviews c
    set job_token = gen_random_uuid(),
        updated_at = now()
    from next_jobs
    where c.case_type = next_jobs.case_type
      and c.case_id = next_jobs.case_id;

    get diagnostics v_dispatched = row_count;
    perform set_config('app.ai_queue_dispatch', '0', true);
    return v_dispatched;
exception
    when others then
        perform set_config('app.ai_queue_dispatch', '0', true);
        raise;
end;
$$;

revoke all on function private.drain_case_ai_overview_queue(integer) from public, anon, authenticated;

create or replace function private.prepare_case_ai_overview_job()
    returns trigger
    language plpgsql
    security definer
    set search_path = ''
as $$
declare
    v_next_retry integer;
begin
    if current_setting('app.ai_queue_dispatch', true) = '1' then
        return new;
    end if;

    if new.status = 'ready' then
        new.retry_count := 0;
        new.next_retry_at := null;

        if (new.meta->>'model') in ('gemini-3.8-flash', 'gemini-3.5-flash-lite') then
            if tg_op = 'INSERT'
               or old.status is distinct from 'ready'
               or (old.meta->>'model') is distinct from (new.meta->>'model') then
                new.upgrade_status := null;
                new.upgrade_token := null;
                new.upgrade_attempts := 0;
                new.upgrade_next_retry_at := now() + interval '30 minutes';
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
        new.job_token := null;
        new.upgrade_status := null;
        new.upgrade_token := null;
        new.upgrade_next_retry_at := null;
        new.upgrade_updated_at := null;

        if coalesce(new.error_message, '') ~ '(ไม่พบข้อมูลเคส|GEMINI_API_KEY|คีย์ Gemini API ไม่ถูกต้อง)' then
            new.next_retry_at := null;
        else
            v_next_retry := coalesce(case when tg_op = 'UPDATE' then old.retry_count else 0 end, 0) + 1;
            new.retry_count := v_next_retry;
            if coalesce(new.error_message, '') ~ 'เกินโควต้า' then
                new.next_retry_at := case v_next_retry
                    when 1 then now() + interval '15 minutes'
                    when 2 then now() + interval '30 minutes'
                    when 3 then now() + interval '60 minutes'
                    when 4 then now() + interval '180 minutes'
                    when 5 then now() + interval '360 minutes'
                    else null
                end;
            else
                new.next_retry_at := case v_next_retry
                    when 1 then now() + interval '2 minutes'
                    when 2 then now() + interval '5 minutes'
                    when 3 then now() + interval '15 minutes'
                    when 4 then now() + interval '30 minutes'
                    when 5 then now() + interval '60 minutes'
                    else null
                end;
            end if;
        end if;
    elsif new.status = 'pending' and (
        tg_op = 'INSERT'
        or old.status is distinct from 'pending'
        or old.updated_at is distinct from new.updated_at
    ) then
        new.job_token := null;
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
    elsif current_setting('app.ai_queue_dispatch', true) is distinct from '1'
       and (
           (new.status = 'pending' and new.job_token is null)
           or (tg_op = 'UPDATE' and old.status in ('pending', 'processing') and new.status in ('ready', 'failed'))
           or (tg_op = 'UPDATE' and old.upgrade_status in ('pending', 'processing') and new.upgrade_status is null)
       ) then
        perform private.drain_case_ai_overview_queue(2);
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
           or ((status = 'processing' or (status = 'pending' and job_token is not null)) and updated_at < now() - interval '4 minutes' and retry_count < 5)
        order by coalesce(next_retry_at, updated_at) asc
        limit 2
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
    perform private.drain_case_ai_overview_queue(2);
    return v_retried;
end;
$$;

revoke all on function private.retry_failed_case_ai_overviews() from public, anon, authenticated;

select cron.schedule(
    'retry-failed-case-ai-overviews',
    '* * * * *',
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
    v_active integer := 0;
    v_slots integer := 0;
begin
    perform pg_advisory_xact_lock(hashtext('case_ai_overviews_dispatch_queue'));
    perform private.drain_case_ai_overview_queue(2);

    if exists (
        select 1
        from public.case_ai_overviews
        where status = 'pending'
          and job_token is null
    ) then
        return 0;
    end if;

    select count(*)::integer
    into v_active
    from public.case_ai_overviews
    where (status = 'processing' and updated_at >= now() - interval '4 minutes')
       or (status = 'pending' and job_token is not null and updated_at >= now() - interval '4 minutes')
       or (status = 'ready' and upgrade_status in ('pending', 'processing') and coalesce(upgrade_updated_at, updated_at) >= now() - interval '4 minutes');

    if v_active > 0 then
        return 0;
    end if;

    v_slots := 1;

    with due as (
        select case_type, case_id, upgrade_status
        from public.case_ai_overviews
        where status = 'ready'
          and (meta->>'model') in ('gemini-3.8-flash', 'gemini-3.5-flash-lite')
          and upgrade_attempts < 6
          and (
              (upgrade_status is null and upgrade_next_retry_at is not null and upgrade_next_retry_at <= now())
              or (upgrade_status in ('pending', 'processing') and coalesce(upgrade_updated_at, updated_at) < now() - interval '4 minutes')
          )
        order by
            case when (meta->>'model') = 'gemini-3.5-flash-lite' then 0 else 1 end asc,
            coalesce(upgrade_next_retry_at, upgrade_updated_at, updated_at) asc
        limit v_slots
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
    '*/15 * * * *',
    'select private.upgrade_fallback_case_ai_overviews();'
);
