-- SmartGym Supabase Schema & Seed
-- Paste this entire file into Supabase SQL Editor and run once (idempotent).

create extension if not exists pgcrypto;

-- 1. User Profiles
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  age integer not null check (age > 0 and age < 120),
  gender text not null check (gender in ('male', 'female')),
  weight_kg numeric(5,2) not null check (weight_kg > 20 and weight_kg < 400),
  height_cm numeric(5,2) not null check (height_cm > 50 and height_cm < 260),
  fitness_level text not null default 'medium' check (fitness_level in ('easy', 'medium', 'intermediate')),
  fitness_goal text not null default 'healthy' check (fitness_goal in ('gain', 'lose', 'healthy')),
  activity_level text not null default 'moderate' check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  dietary_preferences text[] not null default '{}',
  home_equipments text[] not null default '{}',
  nutrition_prediction jsonb,
  daily_calorie_target integer not null default 2000,
  protein_target_g integer not null default 120,
  carbs_target_g integer not null default 220,
  fat_target_g integer not null default 65,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Food Catalog (Curated Indonesian Meals)
create table if not exists public.food_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  meal_slot text not null check (meal_slot in ('breakfast', 'lunch', 'dinner')),
  calories integer not null,
  protein_g integer not null,
  carbs_g integer not null,
  fat_g integer not null,
  portion_label text not null,
  ingredients text[] not null default '{}',
  tags text[] not null default '{}',
  prep_note text not null default '',
  image_url text
);

alter table public.food_catalog add column if not exists image_url text;

-- 3. Daily Meal Plans
create table if not exists public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_date date not null,
  nutrition_mode text not null,
  target_calories integer not null,
  total_calories integer not null,
  meals jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, plan_date)
);

-- 4. Weekly Workout Schedules
create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  date date not null,
  title text not null,
  focus_muscle text,
  status text not null default 'pending' check (status in ('pending', 'completed', 'rest')),
  location_mode text not null default 'home' check (location_mode in ('home', 'gym')),
  raw_exercises jsonb not null default '[]'::jsonb,
  exercises jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

-- 5. Workout Histories (Feedback loop for Workout AI)
create table if not exists public.workout_histories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  schedule_id uuid references public.schedules(id) on delete set null,
  focus_muscle text not null,
  location_mode text not null default 'home' check (location_mode in ('home', 'gym')),
  completed_at date not null,
  notes text,
  created_at timestamptz not null default now()
);

-- 6. Weight Logs
create table if not exists public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  logged_date date not null,
  weight_kg numeric(5,2) not null check (weight_kg > 20 and weight_kg < 400),
  created_at timestamptz not null default now(),
  unique (user_id, logged_date)
);

-- Row Level Security
alter table public.user_profiles enable row level security;
alter table public.food_catalog enable row level security;
alter table public.meal_plans enable row level security;
alter table public.schedules enable row level security;
alter table public.workout_histories enable row level security;
alter table public.weight_logs enable row level security;

drop policy if exists "user_profiles_own_all" on public.user_profiles;
create policy "user_profiles_own_all" on public.user_profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "meal_plans_own_all" on public.meal_plans;
create policy "meal_plans_own_all" on public.meal_plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "schedules_own_all" on public.schedules;
create policy "schedules_own_all" on public.schedules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "workout_histories_own_all" on public.workout_histories;
create policy "workout_histories_own_all" on public.workout_histories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "weight_logs_own_all" on public.weight_logs;
create policy "weight_logs_own_all" on public.weight_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "food_catalog_read_all" on public.food_catalog;
create policy "food_catalog_read_all" on public.food_catalog
  for select to authenticated, anon using (true);

-- Seed: 45 Curated Indonesian Meals (15 breakfast, 15 lunch, 15 dinner)
insert into public.food_catalog (name, meal_slot, calories, protein_g, carbs_g, fat_g, portion_label, ingredients, tags, prep_note, image_url)
values
  -- BREAKFAST (15)
  ('Oatmeal Pisang & Telur Rebus', 'breakfast', 420, 22, 56, 11, '1 mangkuk + 2 telur (~280g)', array['rolled oats', 'pisang ambon', 'telur ayam', 'kayu manis'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'budget_friendly'], 'Seduh oat dengan air panas, sajikan bersama irisan pisang dan telur rebus.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Oatmeal.jpg/330px-Oatmeal.jpg'),
  ('Nasi Uduk Putih & Telur Balado', 'breakfast', 510, 20, 62, 19, '1 porsi (~290g)', array['beras', 'santan encer', 'telur ayam', 'cabai merah', 'timun'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'budget_friendly'], 'Pilih nasi uduk porsi sedang, kurangi kuah santan berlebih.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Nasi_uduk_netherlands.jpg/330px-Nasi_uduk_netherlands.jpg'),
  ('Roti Gandum Telur Orak-arik & Tomat', 'breakfast', 390, 21, 44, 14, '2 lembar roti + 2 telur (~220g)', array['roti gandum', 'telur ayam', 'tomat segar', 'lada hitam'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'budget_friendly'], 'Masak telur orak-arik dengan sedikit minyak zaitun atau teflon anti lengket.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/20/Scrambed_eggs.jpg/330px-Scrambed_eggs.jpg'),
  ('Bubur Ayam Kampung Tanpa Kerupuk', 'breakfast', 430, 24, 58, 10, '1 mangkuk (~350g)', array['beras', 'dada ayam suwir', 'seledri', 'bawang goreng', 'kedelai'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein', 'budget_friendly'], 'Tambah porsi ayam suwir, batasi kecap dan minyak bawang.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Bubur_ayam_chicken_porridge.JPG/330px-Bubur_ayam_chicken_porridge.JPG'),
  ('Omelet Tahu Bayam & Ubi Kukus', 'breakfast', 370, 20, 42, 12, '1 piring (~280g)', array['telur ayam', 'tahu putih', 'bayam', 'ubi jalar'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'low_carb', 'budget_friendly'], 'Kukus ubi 15 menit, dadar telur bersama tahu hancur dan bayam.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/Frittata02.jpg/330px-Frittata02.jpg'),
  ('Smoothie Pisang Yogurt & Chia', 'breakfast', 380, 18, 52, 10, '1 gelas besar (~350ml)', array['pisang', 'yogurt plain', 'chia seed', 'madu'], array['halal', 'vegetarian', 'nut_free', 'seafood_free'], 'Blender semua bahan dengan es batu untuk sarapan praktis.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0c/Kiwi_Smoothie.jpg/330px-Kiwi_Smoothie.jpg'),
  ('Nasi Goreng Merah Ayam & Timun', 'breakfast', 540, 26, 68, 17, '1 piring (~300g)', array['beras merah', 'dada ayam', 'telur', 'bawang putih', 'timun'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein'], 'Gunakan beras merah dan 1 sdt minyak untuk tumisan.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Nasi_Goreng_Kampung_%2811967588375%29.jpg/330px-Nasi_Goreng_Kampung_%2811967588375%29.jpg'),
  ('Tempe Mendoan Panggang & Telur Dadar', 'breakfast', 360, 23, 24, 18, '1 porsi (~220g)', array['tempe', 'telur ayam', 'daun bawang', 'ketumbar'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'low_carb', 'high_protein', 'budget_friendly'], 'Panggang tempe di airfryer atau teflon agar rendah minyak.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Mendoan.jpg/330px-Mendoan.jpg'),
  ('Lontong Sayur Labu & Putih Telur', 'breakfast', 410, 19, 60, 9, '1 mangkuk (~320g)', array['lontong', 'labu siam', 'putih telur', 'tempe'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'budget_friendly'], 'Ambil kuah sayur secukupnya dan lengkapi dengan telur rebus.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Lontong_sayur_without_spoon.JPG/330px-Lontong_sayur_without_spoon.JPG'),
  ('Overnight Oats Susu Kedelai & Kacang Tanah', 'breakfast', 460, 20, 58, 16, '1 jar (~300g)', array['oatmeal', 'susu kedelai', 'selai kacang', 'pisang'], array['halal', 'vegetarian', 'dairy_free', 'seafood_free', 'budget_friendly'], 'Rendam oat dalam susu kedelai semalaman di kulkas.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/da/Dorset_Cereals_muesli.jpg/330px-Dorset_Cereals_muesli.jpg'),
  ('Nasi Putih, Orak-arik Telur & Tumis Kangkung', 'breakfast', 470, 21, 61, 15, '1 porsi (~300g)', array['nasi putih', 'telur ayam', 'kangkung', 'bawang putih'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'budget_friendly'], 'Menu cepat anak kos dengan kombinasi karbo, protein, dan serat.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/Kangkungblacan.jpg/330px-Kangkungblacan.jpg'),
  ('Sandwich Tuna & Selada Roti Gandum', 'breakfast', 410, 29, 43, 12, '2 lapis roti (~230g)', array['roti gandum', 'ikan tuna kaleng air', 'selada', 'tomat', 'perasan lemon'], array['halal', 'dairy_free', 'nut_free', 'high_protein'], 'Tiriskan tuna dalam air, campur lada dan perasan jeruk nipis.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/Tuna_fish_sandwiches_for_the_National_School_Lunch_Program.jpg/330px-Tuna_fish_sandwiches_for_the_National_School_Lunch_Program.jpg'),
  ('Pancake Pisang Oat Tinggi Protein', 'breakfast', 440, 24, 58, 11, '3 keping (~240g)', array['pisang', 'oat halus', 'telur ayam', 'putih telur'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein', 'budget_friendly'], 'Haluskan bahan dan panggang di teflon tanpa mentega berlebih.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Foodiesfeed.com_pouring-honey-on-pancakes-with-walnuts.jpg/330px-Foodiesfeed.com_pouring-honey-on-pancakes-with-walnuts.jpg'),
  ('Nasi Kuning Ayam Suwir & Tempe Kering', 'breakfast', 560, 27, 70, 18, '1 porsi (~310g)', array['beras', 'kunyit', 'dada ayam', 'tempe', 'timun'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein'], 'Cocok untuk kebutuhan kalori maintenance atau surplus.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/Nasi_Kuning_Ibu_Sulastri.jpg/330px-Nasi_Kuning_Ibu_Sulastri.jpg'),
  ('Tahu Kukus Telur & Alpukat Segar', 'breakfast', 350, 20, 16, 23, '1 piring (~250g)', array['tahu sutera', 'telur rebus', 'alpukat', 'kecap asin'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'low_carb', 'high_protein'], 'Pilihan sarapan rendah karbohidrat dan kaya lemak sehat.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/Japanese_SilkyTofu_%28Kinugoshi_Tofu%29.JPG/330px-Japanese_SilkyTofu_%28Kinugoshi_Tofu%29.JPG'),

  -- LUNCH (15)
  ('Nasi Merah, Dada Ayam Panggang & Tumis Brokoli', 'lunch', 560, 44, 62, 13, '1 porsi (~380g)', array['beras merah', 'dada ayam', 'brokoli', 'bawang putih', 'kecap manis'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein'], 'Panggang ayam dengan bumbu bawang putih ketumbar, kukus atau tumis brokoli sebentar.', 'https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg'),
  ('Nasi Putih, Ikan Kembung Bakar & Sayur Asem', 'lunch', 550, 36, 66, 14, '1 porsi (~400g)', array['nasi putih', 'ikan kembung', 'labu siam', 'kacang panjang', 'asam jawa'], array['halal', 'dairy_free', 'nut_free', 'high_protein', 'budget_friendly'], 'Ikan kembung kaya omega-3 lokal yang terjangkau.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Sayur_asem_vegetable_soup.jpg/330px-Sayur_asem_vegetable_soup.jpg'),
  ('Gado-Gado Sayur, Tahu, Tempe & Telur Rebus', 'lunch', 520, 24, 54, 22, '1 porsi (~370g)', array['kangkung', 'tauge', 'tahu', 'tempe', 'telur rebus', 'bumbu kacang'], array['halal', 'vegetarian', 'dairy_free', 'seafood_free', 'budget_friendly'], 'Minta bumbu kacang dipisah agar takaran kalori lebih terkontrol.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a2/Gado_gado.jpg/330px-Gado_gado.jpg'),
  ('Nasi Putih, Soto Ayam Lamongan Tanpa Kulit', 'lunch', 510, 34, 64, 12, '1 mangkuk + nasi (~420g)', array['nasi putih', 'dada ayam', 'soun', 'kol', 'telur rebus', 'kunyit'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein', 'budget_friendly'], 'Sisihkan kulit ayam dan koya berlebih untuk menjaga asupan lemak.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/05/Soto_ayam.JPG/330px-Soto_ayam.JPG'),
  ('Nasi Merah, Rendang Daging Sapi Lean & Daun Singkong', 'lunch', 640, 38, 66, 23, '1 porsi (~360g)', array['beras merah', 'daging sapi has dalam', 'santan', 'daun singkong'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein'], 'Pilih potongan has dalam dan batasi kuah minyak rendang.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/Rendang_daging_sapi_asli_Padang.JPG/330px-Rendang_daging_sapi_asli_Padang.JPG'),
  ('Kentang Panggang, Steak Tempe Lada Hitam & Buncis', 'lunch', 490, 24, 60, 16, '1 porsi (~350g)', array['kentang', 'tempe', 'buncis', 'lada hitam', 'bawang bombay'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'budget_friendly'], 'Potong tempe tebal, panggang dan siram saus lada hitam.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Tempeh_%288681605421%29.jpg/330px-Tempeh_%288681605421%29.jpg'),
  ('Nasi Putih, Pepes Ikan Tongkol & Tumis Taoge Tahu', 'lunch', 530, 39, 64, 12, '1 porsi (~390g)', array['nasi putih', 'ikan tongkol', 'daun kemangi', 'tahu', 'tauge'], array['halal', 'dairy_free', 'nut_free', 'high_protein', 'budget_friendly'], 'Pepes tanpa minyak berlebih, tinggi protein dan segar.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Pepes_ikan_emas_%28pais_lauk_mas%29_Sunda.jpg/330px-Pepes_ikan_emas_%28pais_lauk_mas%29_Sunda.jpg'),
  ('Ayam Bakar Taliwang, Plecing Kangkung & Nasi', 'lunch', 580, 40, 65, 16, '1 porsi (~380g)', array['nasi putih', 'ayam kampung', 'kangkung', 'tomat', 'cabai'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein'], 'Gunakan bagian dada atau paha tanpa kulit.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/Ayam_bakar_khas_Taliwang_2.JPG/330px-Ayam_bakar_khas_Taliwang_2.JPG'),
  ('Salad Bowl Quinoa/Nasi Merah, Edamame & Tahu Panggang', 'lunch', 470, 26, 56, 15, '1 mangkuk (~340g)', array['beras merah', 'edamame', 'tahu putih', 'wortel', 'timun'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free'], 'Siram dengan saus wijen sangrai atau kecap jahe.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/BuddhaBowlLot.jpg/330px-BuddhaBowlLot.jpg'),
  ('Nasi Putih, Udang Tumis Bawang Putih & Brokoli', 'lunch', 500, 35, 62, 11, '1 porsi (~350g)', array['nasi putih', 'udang kupas', 'brokoli', 'bawang putih'], array['halal', 'dairy_free', 'nut_free', 'high_protein'], 'Tumis cepat udang dan brokoli agar tekstur tetap renyah.', 'https://www.themealdb.com/images/media/meals/1529445434.jpg'),
  ('Sup Daging Sapi Sayuran & Nasi Merah', 'lunch', 570, 36, 63, 18, '1 mangkuk + nasi (~430g)', array['beras merah', 'daging sapi tanpa lemak', 'wortel', 'kentang', 'daun bawang'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein'], 'Kaldu bening mengenyangkan dan mudah dicerna sebelum latihan sore.', 'https://www.themealdb.com/images/media/meals/pbzcrx1763765096.jpg'),
  ('Nasi Putih, Ayam Teriyaki Rumahan & Pakcoy', 'lunch', 610, 38, 74, 15, '1 porsi (~380g)', array['nasi putih', 'dada ayam', 'pakcoy', 'kecap asin', 'jahe'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein'], 'Tambahkan porsi nasi bila target kalori harian sedang surplus.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/22nd_June_2012_Teriyaki_Duck.jpg/330px-22nd_June_2012_Teriyaki_Duck.jpg'),
  ('Tumis Tahu Tempe Kecap, Capcay & Nasi Merah', 'lunch', 520, 25, 68, 15, '1 porsi (~390g)', array['beras merah', 'tahu', 'tempe', 'sawi hijau', 'wortel', 'kembang kol'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'budget_friendly'], 'Lengkap serat nabati dan protein nabati seimbang.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/13/Cap_Cai.JPG/330px-Cap_Cai.JPG'),
  ('Salad Ayam Panggang, Alpukat & Telur Rebus (Low Carb)', 'lunch', 430, 38, 15, 24, '1 mangkuk besar (~320g)', array['dada ayam', 'telur rebus', 'alpukat', 'selada romaine', 'tomat ceri'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'low_carb', 'high_protein'], 'Pilihan makan siang rendah karbohidrat namun tetap tinggi protein.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Cobb_salad%2C_15_October_2010.jpg/330px-Cobb_salad%2C_15_October_2010.jpg'),
  ('Nasi Putih, Pindang Patin & Lalapan', 'lunch', 540, 33, 64, 16, '1 porsi (~400g)', array['nasi putih', 'ikan patin', 'serai', 'kunyit', 'timun', 'kemangi'], array['halal', 'dairy_free', 'nut_free', 'high_protein'], 'Kuah pindang segar dengan lemak ikan yang sehat.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6b/Pindang_Patin_Palembang_2.jpg/500px-Pindang_Patin_Palembang_2.jpg'),

  -- DINNER (15)
  ('Dada Ayam Rebus Bumbu Kecap, Tempe & Sayur Bening Bayam', 'dinner', 430, 41, 36, 12, '1 porsi (~360g)', array['dada ayam', 'tempe', 'bayam', 'jagung manis', 'bawang merah'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein', 'budget_friendly'], 'Makan malam ringan namun tinggi protein untuk pemulihan otot.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Sayur_bening_bayam_jagung.JPG/330px-Sayur_bening_bayam_jagung.JPG'),
  ('Pepes Tahu Jamur & Ubi Rebus', 'dinner', 390, 20, 52, 11, '1 porsi (~330g)', array['tahu putih', 'jamur tiram', 'ubi jalar', 'daun kemangi'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'budget_friendly'], 'Kukus pepes tahu jamur dengan kemangi agar harum tanpa minyak.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/28/Tahu_isi_goreng_plus_cabe_rawit.jpg/330px-Tahu_isi_goreng_plus_cabe_rawit.jpg'),
  ('Ikan Nila Bakar, Lalapan & Sambal Tomat', 'dinner', 410, 37, 32, 13, '1 porsi + nasi sedikit (~340g)', array['ikan nila', 'nasi putih setengah porsi', 'timun', 'kol', 'tomat'], array['halal', 'dairy_free', 'nut_free', 'high_protein', 'budget_friendly'], 'Gunakan sambal tomat segar sebagai pengganti sambal goreng minyak.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/ff/Gurame_bakar_kecap_1.JPG/330px-Gurame_bakar_kecap_1.JPG'),
  ('Sup Krim Jagung Ayam & Putih Telur', 'dinner', 400, 32, 42, 10, '1 mangkuk (~380g)', array['dada ayam', 'jagung manis', 'putih telur', 'wortel', 'maizena'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein'], 'Tanpa krim susu, tekstur kental didapat dari jagung halus dan maizena.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/Corn_soup.jpg/330px-Corn_soup.jpg'),
  ('Tumis Brokoli Daging Sapi & Nasi Merah Setengah', 'dinner', 490, 35, 44, 18, '1 porsi (~340g)', array['daging sapi', 'brokoli', 'beras merah', 'saus tiram', 'bawang putih'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein'], 'Porsi nasi setengah agar energi malam tidak berlebih.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Beef_and_broccoli_stir_fry.jpg/330px-Beef_and_broccoli_stir_fry.jpg'),
  ('Tahu Telur Panggang Kuah Kecap & Tauge', 'dinner', 420, 24, 38, 18, '1 porsi (~320g)', array['tahu putih', 'telur ayam', 'tauge', 'kecap manis', 'seledri'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'budget_friendly'], 'Panggang tahu telur tanpa digoreng deep-fry.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/Tahu_Campur_2.jpg/330px-Tahu_Campur_2.jpg'),
  ('Sup Ikan Kakap Bening & Kentang Rebus', 'dinner', 420, 36, 40, 11, '1 mangkuk (~380g)', array['ikan kakap', 'kentang', 'tomat', 'daun bawang', 'jahe'], array['halal', 'dairy_free', 'nut_free', 'high_protein'], 'Menu makan malam hangat yang rendah lemak jenuh.', 'https://www.themealdb.com/images/media/meals/7n8su21699013057.jpg'),
  ('Ayam Suwir Kemangi, Tahu Kukus & Nasi Putih', 'dinner', 520, 38, 58, 13, '1 porsi (~360g)', array['dada ayam', 'daun kemangi', 'tahu putih', 'nasi putih', 'cabai'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein', 'budget_friendly'], 'Aroma kemangi meningkatkan selera makan tanpa tambahan saus berat.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/Ayam_penyet.JPG/330px-Ayam_penyet.JPG'),
  ('Capcay Kuah Seafood / Ayam & Telur Puyuh', 'dinner', 440, 30, 38, 17, '1 porsi (~380g)', array['dada ayam', 'wortel', 'sawi putih', 'jagung muda', 'telur puyuh'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein'], 'Versi tanpa seafood agar aman untuk yang alergi makanan laut.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/Chopsueywithrice.jpg/330px-Chopsueywithrice.jpg'),
  ('Tempe Bacem Panggang, Urab Sayur & Nasi Merah', 'dinner', 470, 22, 60, 15, '1 porsi (~360g)', array['tempe', 'kacang panjang', 'bayam', 'kelapa parut muda', 'beras merah'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'budget_friendly'], 'Urab segar memberi serat tinggi menjelang istirahat.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d7/Urap.JPG/330px-Urap.JPG'),
  ('Omelet Putih Telur Jamur & Salad Timun Tomat', 'dinner', 320, 28, 14, 16, '1 piring (~280g)', array['putih telur', 'telur utuh', 'jamur kancing', 'timun', 'tomat'], array['halal', 'vegetarian', 'dairy_free', 'nut_free', 'seafood_free', 'low_carb', 'high_protein'], 'Ideal untuk mode defisit kalori atau makan malam larut.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/FoodOmelete.jpg/330px-FoodOmelete.jpg'),
  ('Nasi Putih, Lele Bakar & Sambal Terasi Segar', 'dinner', 510, 31, 56, 17, '1 porsi (~350g)', array['ikan lele', 'nasi putih', 'timun', 'tomat', 'kemangi'], array['halal', 'dairy_free', 'nut_free', 'budget_friendly'], 'Pilih lele bakar bukan lele goreng untuk memangkas minyak.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Pecel_Lele_1.JPG/330px-Pecel_Lele_1.JPG'),
  ('Sate Dada Ayam Bumbu Kecap & Lontong Setengah', 'dinner', 480, 36, 48, 14, '10 tusuk + lontong (~310g)', array['dada ayam', 'lontong', 'kecap manis', 'bawang merah', 'tomat'], array['halal', 'dairy_free', 'nut_free', 'seafood_free', 'high_protein'], 'Gunakan sambal kecap bawang merah alih-alih bumbu kacang berat.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8b/Sate_ayam-1.JPG/330px-Sate_ayam-1.JPG'),
  ('Tumis Buncis Tahu Putih & Ikan Salmon/Tuna Panggang', 'dinner', 460, 38, 18, 24, '1 piring (~300g)', array['ikan tuna fillet', 'buncis', 'tahu putih', 'bawang putih'], array['halal', 'dairy_free', 'nut_free', 'low_carb', 'high_protein'], 'Tinggi protein dan omega-3 tanpa nasi.', 'https://www.themealdb.com/images/media/meals/xxyupu1468262513.jpg'),
  ('Nasi Merah, Ayam Kung Pao Kacang Mede & Paprika', 'dinner', 590, 37, 62, 20, '1 porsi (~370g)', array['beras merah', 'dada ayam', 'kacang mede', 'paprika', 'daun bawang'], array['halal', 'dairy_free', 'seafood_free', 'high_protein'], 'Cocok untuk surplus kalori dengan tambahan lemak baik dari kacang mede.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/Kung-pao-shanghai.jpg/330px-Kung-pao-shanghai.jpg')
on conflict (name) do update set
  meal_slot = excluded.meal_slot,
  calories = excluded.calories,
  protein_g = excluded.protein_g,
  carbs_g = excluded.carbs_g,
  fat_g = excluded.fat_g,
  portion_label = excluded.portion_label,
  ingredients = excluded.ingredients,
  tags = excluded.tags,
  prep_note = excluded.prep_note,
  image_url = excluded.image_url;
