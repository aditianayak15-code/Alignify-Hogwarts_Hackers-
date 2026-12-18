-- Row-level security check for the shared project room.
-- Run it in the Supabase SQL editor (or psql). It creates three throwaway users,
-- acts as each of them, raises an error at the first wrong result, and rolls everything back.
-- Expected output: a single row "all room checks passed".

begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@test.invalid'),
  ('00000000-0000-0000-0000-0000000000b2', 'client@test.invalid'),
  ('00000000-0000-0000-0000-0000000000c3', 'stranger@test.invalid');

create or replace function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end $$;

create or replace function pg_temp.expect(label text, got bigint, want bigint) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception 'FAILED: % (got %, expected %)', label, got, want; end if;
end $$;

-- the freelancer sets up a project, shares two questions, locks two private answers and makes an invite
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
insert into public.projects (id, title, data) values ('p-rls-test', 'Cafe website', '{"secret":"rate"}');
insert into public.project_shared (project_id, title, questions) values ('p-rls-test', 'Cafe website', '[{"i":"deadline"},{"i":"pages"}]');
insert into public.dev_answers (project_id, question_id, answer) values ('p-rls-test', 'deadline', '15 Jan'), ('p-rls-test', 'pages', '5 pages');
insert into public.invites (code, project_id) values ('testcode123456', 'p-rls-test');
select pg_temp.expect('owner sees own project', (select count(*) from public.projects where id = 'p-rls-test'), 1);

-- a stranger sees nothing
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
select pg_temp.expect('stranger sees project', (select count(*) from public.projects where id = 'p-rls-test'), 0);
select pg_temp.expect('stranger sees shared part', (select count(*) from public.project_shared where project_id = 'p-rls-test'), 0);
select pg_temp.expect('stranger sees private answers', (select count(*) from public.dev_answers where project_id = 'p-rls-test'), 0);
select pg_temp.expect('stranger sees invites', (select count(*) from public.invites where project_id = 'p-rls-test'), 0);

-- the client joins with the invite
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect('join returns the project', (select count(*) from (select public.join_project('testcode123456', 'Riya') as p) j where j.p = 'p-rls-test'), 1);
select pg_temp.expect('client cannot read the private project', (select count(*) from public.projects where id = 'p-rls-test'), 0);
select pg_temp.expect('client reads the shared part', (select count(*) from public.project_shared where project_id = 'p-rls-test'), 1);
select pg_temp.expect('client sees no private answer before answering', (select count(*) from public.dev_answers where project_id = 'p-rls-test'), 0);

insert into public.client_answers (project_id, question_id, option, text) values ('p-rls-test', 'deadline', 0, 'End of January');
select pg_temp.expect('client sees only the answer to the question they answered', (select count(*) from public.dev_answers where project_id = 'p-rls-test'), 1);
select pg_temp.expect('that answer is the deadline', (select count(*) from public.dev_answers where project_id = 'p-rls-test' and question_id = 'deadline'), 1);

insert into public.client_answers (project_id, question_id, undecided) values ('p-rls-test', 'pages', true);
select pg_temp.expect('"not decided yet" does not reveal the private answer', (select count(*) from public.dev_answers where question_id = 'pages'), 0);

insert into public.confirmations (project_id, kind, ref, decision, display_name) values ('p-rls-test', 'agreement', '1', 'yes', 'Riya');
select pg_temp.expect('client sees the join event', (select count(*) from public.events where project_id = 'p-rls-test' and type = 'joined'), 1);

-- the freelancer reads the client's answer and confirmation, but cannot change the client's words
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect('owner reads client answers', (select count(*) from public.client_answers where project_id = 'p-rls-test'), 2);
update public.client_answers set text = 'Edited by freelancer' where project_id = 'p-rls-test';
select pg_temp.expect('owner could not edit the client answer', (select count(*) from public.client_answers where text = 'Edited by freelancer'), 0);
select pg_temp.expect('owner reads the confirmation', (select count(*) from public.confirmations where project_id = 'p-rls-test'), 1);
select pg_temp.expect('owner sees the member', (select count(*) from public.project_members where project_id = 'p-rls-test' and display_name = 'Riya'), 1);

-- a revoked invite cannot be used by anyone new
update public.invites set revoked_at = now() where code = 'testcode123456';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000c3');
do $$ begin
  perform public.join_project('testcode123456', 'Intruder');
  raise exception 'FAILED: a revoked invite was accepted';
exception when others then
  if sqlerrm like 'FAILED%' then raise; end if;
end $$;
select pg_temp.expect('stranger still outside after revoked invite', (select count(*) from public.project_shared where project_id = 'p-rls-test'), 0);

select 'all room checks passed' as result;
rollback;
