-- Migration: Add curated food photo URLs to existing food_catalog table
-- Paste and run once in Supabase SQL Editor.

alter table public.food_catalog add column if not exists image_url text;

update public.food_catalog as f
set image_url = v.image_url
from (values
  ('Oatmeal Pisang & Telur Rebus', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Oatmeal.jpg/330px-Oatmeal.jpg'),
  ('Nasi Uduk Putih & Telur Balado', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Nasi_uduk_netherlands.jpg/330px-Nasi_uduk_netherlands.jpg'),
  ('Roti Gandum Telur Orak-arik & Tomat', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/20/Scrambed_eggs.jpg/330px-Scrambed_eggs.jpg'),
  ('Bubur Ayam Kampung Tanpa Kerupuk', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Bubur_ayam_chicken_porridge.JPG/330px-Bubur_ayam_chicken_porridge.JPG'),
  ('Omelet Tahu Bayam & Ubi Kukus', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/Frittata02.jpg/330px-Frittata02.jpg'),
  ('Smoothie Pisang Yogurt & Chia', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0c/Kiwi_Smoothie.jpg/330px-Kiwi_Smoothie.jpg'),
  ('Nasi Goreng Merah Ayam & Timun', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Nasi_Goreng_Kampung_%2811967588375%29.jpg/330px-Nasi_Goreng_Kampung_%2811967588375%29.jpg'),
  ('Tempe Mendoan Panggang & Telur Dadar', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Mendoan.jpg/330px-Mendoan.jpg'),
  ('Lontong Sayur Labu & Putih Telur', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Lontong_sayur_without_spoon.JPG/330px-Lontong_sayur_without_spoon.JPG'),
  ('Overnight Oats Susu Kedelai & Kacang Tanah', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/da/Dorset_Cereals_muesli.jpg/330px-Dorset_Cereals_muesli.jpg'),
  ('Nasi Putih, Orak-arik Telur & Tumis Kangkung', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/Kangkungblacan.jpg/330px-Kangkungblacan.jpg'),
  ('Sandwich Tuna & Selada Roti Gandum', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/Tuna_fish_sandwiches_for_the_National_School_Lunch_Program.jpg/330px-Tuna_fish_sandwiches_for_the_National_School_Lunch_Program.jpg'),
  ('Pancake Pisang Oat Tinggi Protein', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Foodiesfeed.com_pouring-honey-on-pancakes-with-walnuts.jpg/330px-Foodiesfeed.com_pouring-honey-on-pancakes-with-walnuts.jpg'),
  ('Nasi Kuning Ayam Suwir & Tempe Kering', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/Nasi_Kuning_Ibu_Sulastri.jpg/330px-Nasi_Kuning_Ibu_Sulastri.jpg'),
  ('Tahu Kukus Telur & Alpukat Segar', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/Japanese_SilkyTofu_%28Kinugoshi_Tofu%29.JPG/330px-Japanese_SilkyTofu_%28Kinugoshi_Tofu%29.JPG'),
  ('Nasi Merah, Dada Ayam Panggang & Tumis Brokoli', 'https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg'),
  ('Nasi Putih, Ikan Kembung Bakar & Sayur Asem', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Sayur_asem_vegetable_soup.jpg/330px-Sayur_asem_vegetable_soup.jpg'),
  ('Gado-Gado Sayur, Tahu, Tempe & Telur Rebus', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a2/Gado_gado.jpg/330px-Gado_gado.jpg'),
  ('Nasi Putih, Soto Ayam Lamongan Tanpa Kulit', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/05/Soto_ayam.JPG/330px-Soto_ayam.JPG'),
  ('Nasi Merah, Rendang Daging Sapi Lean & Daun Singkong', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/Rendang_daging_sapi_asli_Padang.JPG/330px-Rendang_daging_sapi_asli_Padang.JPG'),
  ('Kentang Panggang, Steak Tempe Lada Hitam & Buncis', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Tempeh_%288681605421%29.jpg/330px-Tempeh_%288681605421%29.jpg'),
  ('Nasi Putih, Pepes Ikan Tongkol & Tumis Taoge Tahu', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Pepes_ikan_emas_%28pais_lauk_mas%29_Sunda.jpg/330px-Pepes_ikan_emas_%28pais_lauk_mas%29_Sunda.jpg'),
  ('Ayam Bakar Taliwang, Plecing Kangkung & Nasi', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/Ayam_bakar_khas_Taliwang_2.JPG/330px-Ayam_bakar_khas_Taliwang_2.JPG'),
  ('Salad Bowl Quinoa/Nasi Merah, Edamame & Tahu Panggang', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/BuddhaBowlLot.jpg/330px-BuddhaBowlLot.jpg'),
  ('Nasi Putih, Udang Tumis Bawang Putih & Brokoli', 'https://www.themealdb.com/images/media/meals/1529445434.jpg'),
  ('Sup Daging Sapi Sayuran & Nasi Merah', 'https://www.themealdb.com/images/media/meals/pbzcrx1763765096.jpg'),
  ('Nasi Putih, Ayam Teriyaki Rumahan & Pakcoy', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/22nd_June_2012_Teriyaki_Duck.jpg/330px-22nd_June_2012_Teriyaki_Duck.jpg'),
  ('Tumis Tahu Tempe Kecap, Capcay & Nasi Merah', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/13/Cap_Cai.JPG/330px-Cap_Cai.JPG'),
  ('Salad Ayam Panggang, Alpukat & Telur Rebus (Low Carb)', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Cobb_salad%2C_15_October_2010.jpg/330px-Cobb_salad%2C_15_October_2010.jpg'),
  ('Nasi Putih, Pindang Patin & Lalapan', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6b/Pindang_Patin_Palembang_2.jpg/500px-Pindang_Patin_Palembang_2.jpg'),
  ('Dada Ayam Rebus Bumbu Kecap, Tempe & Sayur Bening Bayam', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Sayur_bening_bayam_jagung.JPG/330px-Sayur_bening_bayam_jagung.JPG'),
  ('Pepes Tahu Jamur & Ubi Rebus', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/28/Tahu_isi_goreng_plus_cabe_rawit.jpg/330px-Tahu_isi_goreng_plus_cabe_rawit.jpg'),
  ('Ikan Nila Bakar, Lalapan & Sambal Tomat', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/ff/Gurame_bakar_kecap_1.JPG/330px-Gurame_bakar_kecap_1.JPG'),
  ('Sup Krim Jagung Ayam & Putih Telur', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/Corn_soup.jpg/330px-Corn_soup.jpg'),
  ('Tumis Brokoli Daging Sapi & Nasi Merah Setengah', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Beef_and_broccoli_stir_fry.jpg/330px-Beef_and_broccoli_stir_fry.jpg'),
  ('Tahu Telur Panggang Kuah Kecap & Tauge', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/Tahu_Campur_2.jpg/330px-Tahu_Campur_2.jpg'),
  ('Sup Ikan Kakap Bening & Kentang Rebus', 'https://www.themealdb.com/images/media/meals/7n8su21699013057.jpg'),
  ('Ayam Suwir Kemangi, Tahu Kukus & Nasi Putih', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/Ayam_penyet.JPG/330px-Ayam_penyet.JPG'),
  ('Capcay Kuah Seafood / Ayam & Telur Puyuh', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/Chopsueywithrice.jpg/330px-Chopsueywithrice.jpg'),
  ('Tempe Bacem Panggang, Urab Sayur & Nasi Merah', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d7/Urap.JPG/330px-Urap.JPG'),
  ('Omelet Putih Telur Jamur & Salad Timun Tomat', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/FoodOmelete.jpg/330px-FoodOmelete.jpg'),
  ('Nasi Putih, Lele Bakar & Sambal Terasi Segar', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Pecel_Lele_1.JPG/330px-Pecel_Lele_1.JPG'),
  ('Sate Dada Ayam Bumbu Kecap & Lontong Setengah', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8b/Sate_ayam-1.JPG/330px-Sate_ayam-1.JPG'),
  ('Tumis Buncis Tahu Putih & Ikan Salmon/Tuna Panggang', 'https://www.themealdb.com/images/media/meals/xxyupu1468262513.jpg'),
  ('Nasi Merah, Ayam Kung Pao Kacang Mede & Paprika', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/Kung-pao-shanghai.jpg/330px-Kung-pao-shanghai.jpg')
) as v(name, image_url)
where f.name = v.name;
