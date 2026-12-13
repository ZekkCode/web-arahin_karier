-- Add editable Manual Payment / QRIS instructions to private Admin Integration Settings
-- Safe, additive, idempotent migration (run after 202612130001_admin_integration_settings.sql)

alter table public.admin_integration_settings
  add column if not exists manual_payment_instructions text not null default '';
