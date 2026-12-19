-- Alignify one-step setup for a new Supabase project.
-- Run this whole file once in the Supabase SQL Editor.

-- Alignify shared project room.
-- The freelancer owns a project. Clients join through an invite and only ever see
-- the shared part. Client answers, confirmations and approvals are written by the
-- client and can never be edited by the freelancer. The freelancer's private answers
-- become visible to a client only for questions that client has answered.

create table public.projects (
  id text primary key check (char_length(id) between 3 and 80),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Untitled project' check (char_length(title) <= 200),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_shared (
  project_id text primary key references public.projects(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 200),
  developer_name text not null default '' check (char_length(developer_name) <= 80),
  questions jsonb not null default '[]'::jsonb,
  agreement jsonb not null default '[]'::jsonb,
  milestones jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.project_members (
  project_id text not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'client' check (role in ('client')),
  display_name text not null default '' check (char_length(display_name) <= 80),
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table public.invites (
  code text primary key check (char_length(code) between 12 and 64),
  project_id text not null references public.projects(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  revoked_at timestamptz
);

create table public.client_answers (
  project_id text not null references public.projects(id) on delete cascade,
  question_id text not null check (char_length(question_id) <= 80),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  option integer not null default -1,
  text text not null default '' check (char_length(text) <= 1000),
  undecided boolean not null default false,
  answered_at timestamptz not null default now(),
  primary key (project_id, question_id, user_id)
);

create table public.dev_answers (
  project_id text not null references public.projects(id) on delete cascade,
  question_id text not null check (char_length(question_id) <= 80),
  answer text not null check (char_length(answer) <= 1000),
  locked_at timestamptz not null default now(),
  primary key (project_id, question_id)
);

create table public.confirmations (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references public.projects(id) on delete cascade,
  kind text not null check (kind in ('agreement', 'milestone')),
  ref text not null check (char_length(ref) <= 80),
  decision text not null check (decision in ('yes', 'question', 'approve', 'changes')),
  note text check (char_length(note) <= 1000),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  at timestamptz not null default now()
);

create table public.events (
  id bigint generated always as identity primary key,
  project_id text not null references public.projects(id) on delete cascade,
  actor_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  actor_role text not null check (actor_role in ('freelancer', 'client')),
  type text not null check (char_length(type) <= 40),
  summary text not null check (char_length(summary) <= 500),
  at timestamptz not null default now()
);

create index on public.projects (owner_id, updated_at desc);
create index on public.project_members (user_id);
create index on public.invites (project_id);
create index on public.client_answers (project_id);
create index on public.confirmations (project_id, at);
create index on public.events (project_id, at);

-- helpers (security definer so policies don't recurse through RLS)
create or replace function public.is_owner(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.projects where id = p and owner_id = auth.uid());
$$;

create or replace function public.is_member(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.project_members where project_id = p and user_id = auth.uid());
$$;

alter table public.projects enable row level security;
alter table public.project_shared enable row level security;
alter table public.project_members enable row level security;
alter table public.invites enable row level security;
alter table public.client_answers enable row level security;
alter table public.dev_answers enable row level security;
alter table public.confirmations enable row level security;
alter table public.events enable row level security;

-- projects: only the owner, ever
create policy "owner reads own projects" on public.projects for select to authenticated using (owner_id = (select auth.uid()));
create policy "owner creates projects" on public.projects for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "owner updates projects" on public.projects for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owner deletes projects" on public.projects for delete to authenticated using (owner_id = (select auth.uid()));

-- shared part: owner writes, owner and members read
create policy "owner or member reads shared" on public.project_shared for select to authenticated using (public.is_owner(project_id) or public.is_member(project_id));
create policy "owner writes shared" on public.project_shared for insert to authenticated with check (public.is_owner(project_id));
create policy "owner updates shared" on public.project_shared for update to authenticated using (public.is_owner(project_id)) with check (public.is_owner(project_id));

-- members: joining only through join_project(); owner can see and remove
create policy "owner or self reads members" on public.project_members for select to authenticated using (user_id = (select auth.uid()) or public.is_owner(project_id));
create policy "owner removes members" on public.project_members for delete to authenticated using (public.is_owner(project_id));

-- invites: owner only
create policy "owner reads invites" on public.invites for select to authenticated using (public.is_owner(project_id));
create policy "owner creates invites" on public.invites for insert to authenticated with check (public.is_owner(project_id) and created_by = (select auth.uid()));
create policy "owner revokes invites" on public.invites for update to authenticated using (public.is_owner(project_id)) with check (public.is_owner(project_id));

-- client answers: written only by that client; the freelancer can read but never change them
create policy "client or owner reads answers" on public.client_answers for select to authenticated using (user_id = (select auth.uid()) or public.is_owner(project_id));
create policy "client writes own answers" on public.client_answers for insert to authenticated with check (user_id = (select auth.uid()) and public.is_member(project_id));
create policy "client updates own answers" on public.client_answers for update to authenticated using (user_id = (select auth.uid()) and public.is_member(project_id)) with check (user_id = (select auth.uid()) and public.is_member(project_id));

-- freelancer's private answers: owner only, and a client sees one only after answering that question
create policy "owner manages dev answers" on public.dev_answers for all to authenticated using (public.is_owner(project_id)) with check (public.is_owner(project_id));
create policy "client sees dev answer after answering" on public.dev_answers for select to authenticated using (
  public.is_member(project_id) and exists (
    select 1 from public.client_answers ca
    where ca.project_id = dev_answers.project_id and ca.question_id = dev_answers.question_id
      and ca.user_id = (select auth.uid()) and ca.undecided = false and ca.text <> ''
  )
);

-- confirmations: append-only, written by the client themselves
create policy "member adds own confirmation" on public.confirmations for insert to authenticated with check (user_id = (select auth.uid()) and public.is_member(project_id));
create policy "owner or author reads confirmations" on public.confirmations for select to authenticated using (user_id = (select auth.uid()) or public.is_owner(project_id));

-- events: append-only history, readable by everyone in the project
create policy "people in the project read events" on public.events for select to authenticated using (public.is_owner(project_id) or public.is_member(project_id));
create policy "people in the project add events" on public.events for insert to authenticated with check (
  actor_id = (select auth.uid()) and (
    (actor_role = 'freelancer' and public.is_owner(project_id)) or
    (actor_role = 'client' and public.is_member(project_id))
  )
);

-- joining a project with an invite code
create or replace function public.join_project(invite_code text, name text default '')
returns text language plpgsql security definer set search_path = public as $$
declare
  inv public.invites%rowtype;
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into inv from public.invites where code = invite_code;
  if not found then raise exception 'This invite link is not valid' using errcode = 'P0002'; end if;
  if inv.revoked_at is not null then raise exception 'This invite link was cancelled by the freelancer' using errcode = 'P0001'; end if;
  if inv.expires_at < now() then raise exception 'This invite link has expired. Ask the freelancer for a new one' using errcode = 'P0001'; end if;
  if exists (select 1 from public.projects where id = inv.project_id and owner_id = me) then
    return inv.project_id; -- the freelancer opening their own invite
  end if;
  insert into public.project_members (project_id, user_id, display_name)
  values (inv.project_id, me, left(coalesce(nullif(trim(name), ''), ''), 80))
  on conflict (project_id, user_id) do update set display_name = case when excluded.display_name <> '' then excluded.display_name else project_members.display_name end;
  if not exists (select 1 from public.events where project_id = inv.project_id and actor_id = me and type = 'joined') then
    insert into public.events (project_id, actor_id, actor_role, type, summary)
    values (inv.project_id, me, 'client', 'joined', coalesce(nullif(trim(name), ''), 'The client') || ' joined the project room');
  end if;
  return inv.project_id;
end;
$$;

revoke all on function public.join_project(text, text) from public, anon;
grant execute on function public.join_project(text, text) to authenticated;
revoke all on function public.is_owner(text) from public, anon;
revoke all on function public.is_member(text) from public, anon;
grant execute on function public.is_owner(text) to authenticated;
grant execute on function public.is_member(text) to authenticated;

-- keep updated_at honest
create or replace function public.touch() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end; $$;
create trigger projects_touch before update on public.projects for each row execute function public.touch();
create trigger shared_touch before update on public.project_shared for each row execute function public.touch();

-- live updates
alter publication supabase_realtime add table public.project_shared, public.client_answers, public.confirmations, public.events, public.dev_answers, public.project_members;


-- Move the policy helpers out of the public API schema so they cannot be called over REST.
create schema if not exists private;
grant usage on schema private to authenticated;
alter function public.is_owner(text) set schema private;
alter function public.is_member(text) set schema private;
