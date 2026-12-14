-- ============================================================
-- Emo-Tion — إعداد قاعدة البيانات في Supabase
-- الصقي هذا الملف كامل في: Supabase Dashboard > SQL Editor > Run
-- ============================================================

-- الملفات الشخصية للطالبات
create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    display_name text,
    created_at timestamptz not null default now()
);

-- نتائج اختبار تحديد المستوى
create table if not exists public.quiz_results (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    level text not null,
    scores jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

-- ألوان عجلة العروض
create table if not exists public.wheel_results (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    color text not null,
    created_at timestamptz not null default now()
);

-- طلبات التسجيل
create table if not exists public.bookings (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    name text not null,
    phone text not null,
    level text,
    created_at timestamptz not null default now()
);

-- ============================================================
-- Row Level Security: كل طالبة تشوف وتضيف صفوفها هي بس
-- ============================================================
alter table public.profiles      enable row level security;
alter table public.quiz_results  enable row level security;
alter table public.wheel_results enable row level security;
alter table public.bookings      enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
    for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
    for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
    for update using (auth.uid() = id) with check (auth.uid() = id);

-- quiz_results
drop policy if exists "quiz_results_select_own" on public.quiz_results;
create policy "quiz_results_select_own" on public.quiz_results
    for select using (auth.uid() = user_id);

drop policy if exists "quiz_results_insert_own" on public.quiz_results;
create policy "quiz_results_insert_own" on public.quiz_results
    for insert with check (auth.uid() = user_id);

-- wheel_results
drop policy if exists "wheel_results_select_own" on public.wheel_results;
create policy "wheel_results_select_own" on public.wheel_results
    for select using (auth.uid() = user_id);

drop policy if exists "wheel_results_insert_own" on public.wheel_results;
create policy "wheel_results_insert_own" on public.wheel_results
    for insert with check (auth.uid() = user_id);

-- bookings
drop policy if exists "bookings_select_own" on public.bookings;
create policy "bookings_select_own" on public.bookings
    for select using (auth.uid() = user_id);

drop policy if exists "bookings_insert_own" on public.bookings;
create policy "bookings_insert_own" on public.bookings
    for insert with check (auth.uid() = user_id);

-- ملاحظة: صف الـ profile ينشأ تلقائيًا من الموقع (auth.js) بعد التسجيل/الدخول،
-- فما تحتاجين trigger إضافي.
