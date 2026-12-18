-- Move the policy helpers out of the public API schema so they cannot be called over REST.
create schema if not exists private;
grant usage on schema private to authenticated;
alter function public.is_owner(text) set schema private;
alter function public.is_member(text) set schema private;
