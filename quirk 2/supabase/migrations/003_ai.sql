alter table questions add column if not exists verify_notes text;
grant execute on function ensure_daily(date) to service_role;
