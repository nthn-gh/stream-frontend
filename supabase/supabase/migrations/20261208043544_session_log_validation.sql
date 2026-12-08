alter table public.session_logs
  add column validation_status text,
  add column validation_reason text;

alter table public.session_logs
  add constraint session_logs_validation_status_ck
    check (validation_status is null or validation_status in ('supported', 'limited', 'unavailable')),
  add constraint session_logs_validation_pair_ck
    check ((validation_status is null and validation_reason is null)
        or (validation_status is not null and validation_reason is not null));

comment on column public.session_logs.validation_status is
  'App rule-check status at session completion; null means legacy/unassessed, not supported.';
comment on column public.session_logs.validation_reason is
  'Primary app rule-check reason code; not an independent clinical accuracy verdict.';