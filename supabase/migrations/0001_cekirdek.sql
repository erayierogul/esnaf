-- Esnaf Simülasyonu: online çekirdek şema
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  ad text not null check (char_length(ad) between 2 and 24),
  gorunum jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.seasons (
  id serial primary key,
  ad text not null,
  ay int not null default 0 check (ay between 0 and 36),
  aktif boolean not null default true,
  kapaniyor boolean not null default false,
  son_kapanis timestamptz,
  created_at timestamptz not null default now()
);
create unique index seasons_tek_aktif on public.seasons (aktif) where aktif;

create table public.streets (
  id text primary key,
  ad text not null,
  mahalle text not null,
  sira int not null
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  season_id int not null references public.seasons(id),
  owner uuid not null references auth.users(id) on delete cascade,
  street_id text not null references public.streets(id),
  yer_id text not null,
  ad text not null check (char_length(ad) between 2 and 32),
  is_turu text not null check (is_turu in ('kafe','firin','berber','bakkal','bufe')),
  gorunum jsonb not null default '{}'::jsonb,
  ozet jsonb not null default '{}'::jsonb,   -- herkese açık özet (itibar, müşteri, bitti)
  durum jsonb not null,                      -- tam şirket durumu, yalnızca sahibi okur
  created_at timestamptz not null default now(),
  unique (season_id, street_id, yer_id),
  unique (season_id, owner)
);
create index companies_sokak on public.companies (season_id, street_id);

create table public.decisions (
  company_id uuid not null references public.companies(id) on delete cascade,
  ay int not null,
  kararlar jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (company_id, ay)
);

-- Güvenlik
alter table public.profiles enable row level security;
alter table public.seasons enable row level security;
alter table public.streets enable row level security;
alter table public.companies enable row level security;
alter table public.decisions enable row level security;

create policy "profiller herkese açık" on public.profiles for select using (true);
create policy "kendi profilini yaz" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "kendi profilini güncelle" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "sezonlar açık" on public.seasons for select using (true);
create policy "sokaklar açık" on public.streets for select using (true);

-- Şirketler: satırlar herkese görünür ama 'durum' sütunu gizli (sütun izni yok)
create policy "şirketler açık" on public.companies for select using (true);
create policy "görünümü sahibi değiştirir" on public.companies for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
revoke all on public.companies from anon, authenticated;
grant select (id, season_id, owner, street_id, yer_id, ad, is_turu, gorunum, ozet, created_at) on public.companies to anon, authenticated;
grant update (gorunum) on public.companies to authenticated;

-- Kararlar: yalnızca sahibi, yalnızca açık ay için
create or replace function public.acik_ay(cid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select s.ay + 1 from public.companies c join public.seasons s on s.id = c.season_id
  where c.id = cid and c.owner = auth.uid() and s.aktif and not s.kapaniyor
$$;
create policy "kendi kararını oku" on public.decisions for select to authenticated
  using (exists (select 1 from public.companies c where c.id = company_id and c.owner = (select auth.uid())));
create policy "açık aya karar yaz" on public.decisions for insert to authenticated
  with check (ay = public.acik_ay(company_id));
create policy "açık ayın kararını güncelle" on public.decisions for update to authenticated
  using (ay = public.acik_ay(company_id)) with check (ay = public.acik_ay(company_id));
revoke all on public.decisions from anon;
grant select, insert, update on public.decisions to authenticated;

-- Sahibin tam durumu
create or replace function public.benim_sirketim() returns table (id uuid, street_id text, yer_id text, ad text, is_turu text, gorunum jsonb, durum jsonb, sezon_ay int)
language sql stable security definer set search_path = '' as $$
  select c.id, c.street_id, c.yer_id, c.ad, c.is_turu, c.gorunum, c.durum, s.ay
  from public.companies c join public.seasons s on s.id = c.season_id
  where c.owner = auth.uid() and s.aktif
$$;
revoke execute on function public.benim_sirketim() from public, anon;
grant execute on function public.benim_sirketim() to authenticated;

-- Gece ay kapanışı: sır kasada (vault) durur, fonksiyon servis anahtarıyla doğrular
select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'ay_kapat_sirri');
select vault.create_secret('https://nlasomeygxxyblckjznm.supabase.co/functions/v1/ay-kapat', 'ay_kapat_url');

create or replace function public.ay_kapat_sirri_dogru(sir text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'ay_kapat_sirri' and decrypted_secret = sir)
$$;
revoke execute on function public.ay_kapat_sirri_dogru(text) from public, anon, authenticated;
grant execute on function public.ay_kapat_sirri_dogru(text) to service_role;

-- Sezon kilidi: aynı anda iki kapanış olmasın
create or replace function public.sezon_kilitle() returns table (id int, ay int)
language sql security definer set search_path = '' as $$
  update public.seasons set kapaniyor = true
  where aktif and not kapaniyor and ay < 36
  returning seasons.id, seasons.ay
$$;
revoke execute on function public.sezon_kilitle() from public, anon, authenticated;
grant execute on function public.sezon_kilitle() to service_role;

-- 03:00 İstanbul = 00:00 UTC
select cron.schedule('ay-kapat', '0 0 * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'ay_kapat_url'),
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-ay-kapat-sirri', (select decrypted_secret from vault.decrypted_secrets where name = 'ay_kapat_sirri')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$$);

-- Başlangıç verisi: Bahçelievler'de 8 sokak, ilk sezon
insert into public.streets (id, ad, mahalle, sira) values
  ('bahcelievler-1', '1. Cadde', 'Bahçelievler', 1),
  ('bahcelievler-2', 'Aşkabat Caddesi', 'Bahçelievler', 2),
  ('bahcelievler-3', '7. Cadde', 'Bahçelievler', 3),
  ('bahcelievler-4', 'Azerbaycan Caddesi', 'Bahçelievler', 4),
  ('bahcelievler-5', '3. Cadde', 'Bahçelievler', 5),
  ('bahcelievler-6', '5. Cadde', 'Bahçelievler', 6),
  ('bahcelievler-7', '9. Cadde', 'Bahçelievler', 7),
  ('bahcelievler-8', '11. Cadde', 'Bahçelievler', 8);
insert into public.seasons (ad, ay) values ('1. Sezon', 0);
