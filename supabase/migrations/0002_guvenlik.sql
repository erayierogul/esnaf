-- acik_ay yalnızca RLS içinde, giriş yapmış oyuncu için
revoke execute on function public.acik_ay(uuid) from public, anon;
grant execute on function public.acik_ay(uuid) to authenticated;
-- ay kapanışı artık tek fonksiyonun /oyun/ay-kapat yolunda
select vault.update_secret((select id from vault.secrets where name='ay_kapat_url'), 'https://nlasomeygxxyblckjznm.supabase.co/functions/v1/oyun/ay-kapat');
