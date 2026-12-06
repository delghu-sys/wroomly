-- 051: tell the website the moment public data changes, so its cached pages
-- never show an edit, a takedown or a suspension late.
--
-- The public pages (home, listing pages, profiles, neighborhood/building/guide
-- pages) are now served from Next.js's cache instead of being rebuilt on every
-- visit. Each cached piece is labelled with tags (`listings`, `listing:<id>`,
-- `user:<id>`). This trigger sends the affected tags to /api/revalidate after
-- every change, and the site throws those cached pieces away at once.
--
-- It lives in the database, not in the app, because hosts edit their listings
-- straight from the browser to Supabase: the database is the one place that
-- sees every change (host edits, photo changes, admin takedowns, suspensions,
-- imports, Stripe), including ones added later.
--
-- Safety:
--   * The request is sent asynchronously by pg_net after the change; a failed
--     or slow request can never block or roll back anybody's save.
--   * The shared secret is read from Supabase Vault (name: revalidate_secret),
--     never written in this public repo. With no secret stored, the trigger
--     does nothing, and the pages fall back to refreshing hourly.
--   * The route only accepts a known set of tag shapes, so even a leaked
--     secret can do no more than make the site rebuild a page early.

create extension if not exists pg_net with schema extensions;

create or replace function public.notify_site_of_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  secret text;
  tags text[];
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;

  if tg_table_name = 'listings' then
    tags := array['listings', 'listing:' || r.id::text];

  elsif tg_table_name in ('listing_images', 'listing_amenities', 'swap_preferences') then
    tags := array['listings', 'listing:' || r.listing_id::text];

  elsif tg_table_name = 'users' then
    -- Only what visitors can see (or whether they can see it at all). A user
    -- changing their email or phone, or a login timestamp, refreshes nothing.
    if tg_op = 'UPDATE' and
      (old.full_name, old.avatar_url, old.university, old.bio, old.instagram_handle,
       old.is_verified, old.user_type, old.is_suspended)
      is not distinct from
      (new.full_name, new.avatar_url, new.university, new.bio, new.instagram_handle,
       new.is_verified, new.user_type, new.is_suspended)
    then
      return null;
    end if;
    -- Their profile, and every listing card and page that shows them as host.
    tags := array['listings', 'user:' || r.id::text];

  elsif tg_table_name = 'reviews' then
    tags := array['user:' || r.reviewee_id::text];

  elsif tg_table_name = 'user_photos' then
    tags := array['user:' || r.user_id::text];

  else
    return null;
  end if;

  select decrypted_secret into secret
  from vault.decrypted_secrets
  where name = 'revalidate_secret'
  limit 1;

  if secret is null then
    return null;
  end if;

  begin
    perform net.http_post(
      url := 'https://wroomly.app/api/revalidate',
      body := jsonb_build_object('tags', to_jsonb(tags)),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || secret
      ),
      timeout_milliseconds := 5000
    );
  exception when others then
    -- Never let a cache refresh break the write that caused it.
    raise warning 'notify_site_of_change: %', sqlerrm;
  end;

  return null;
end;
$$;

revoke all on function public.notify_site_of_change() from public, anon, authenticated;

drop trigger if exists notify_site_of_change on public.listings;
create trigger notify_site_of_change
  after insert or update or delete on public.listings
  for each row execute function public.notify_site_of_change();

drop trigger if exists notify_site_of_change on public.listing_images;
create trigger notify_site_of_change
  after insert or update or delete on public.listing_images
  for each row execute function public.notify_site_of_change();

drop trigger if exists notify_site_of_change on public.listing_amenities;
create trigger notify_site_of_change
  after insert or update or delete on public.listing_amenities
  for each row execute function public.notify_site_of_change();

drop trigger if exists notify_site_of_change on public.swap_preferences;
create trigger notify_site_of_change
  after insert or update or delete on public.swap_preferences
  for each row execute function public.notify_site_of_change();

drop trigger if exists notify_site_of_change on public.users;
create trigger notify_site_of_change
  after insert or update or delete on public.users
  for each row execute function public.notify_site_of_change();

drop trigger if exists notify_site_of_change on public.reviews;
create trigger notify_site_of_change
  after insert or update or delete on public.reviews
  for each row execute function public.notify_site_of_change();

drop trigger if exists notify_site_of_change on public.user_photos;
create trigger notify_site_of_change
  after insert or update or delete on public.user_photos
  for each row execute function public.notify_site_of_change();
