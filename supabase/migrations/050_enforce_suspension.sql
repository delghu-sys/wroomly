-- 050: a suspended account can no longer do anything, and nobody can
-- interact with it.
--
-- Until now `users.is_suspended` was only checked by the Next.js middleware,
-- which guards the app's own pages. The database policies never looked at it,
-- so a suspended user with a still-valid session could keep writing straight
-- to the API (send messages, re-activate an archived listing), other people
-- could keep messaging them, and their active listings stayed public.
--
-- Every policy below is the existing one with a suspension check added; the
-- original conditions are unchanged.

create or replace function public.is_user_suspended(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_suspended from public.users where id = uid), false)
$$;

revoke all on function public.is_user_suspended(uuid) from public;
grant execute on function public.is_user_suspended(uuid) to anon, authenticated, service_role;

-- Listings: a suspended host's listings are not public, and a suspended host
-- cannot edit (or re-activate) them.
drop policy if exists "Anyone can view active listings" on public.listings;
create policy "Anyone can view active listings" on public.listings
  for select using (
    ((status = 'active'::listing_status) and not public.is_user_suspended(supplier_id))
    or (supplier_id = auth.uid())
    or (closed_with = auth.uid())
    or exists (
      select 1 from public.transactions
      where transactions.listing_id = listings.id
        and transactions.payer_id = auth.uid()
        and transactions.status = 'succeeded'::transaction_status
    )
  );

drop policy if exists "Suppliers can update own listings" on public.listings;
create policy "Suppliers can update own listings" on public.listings
  for update
  using (auth.uid() = supplier_id and not public.is_user_suspended(auth.uid()))
  with check (auth.uid() = supplier_id and not public.is_user_suspended(auth.uid()));

drop policy if exists "Suppliers can insert own listings" on public.listings;
create policy "Suppliers can insert own listings" on public.listings
  for insert
  with check (
    auth.uid() = supplier_id
    and status = any (array['draft'::listing_status, 'pending_review'::listing_status])
    and not public.is_user_suspended(auth.uid())
  );

-- Messages: nobody can send into a conversation where either side is
-- suspended.
drop policy if exists "Participants can send messages in their conversations" on public.messages;
create policy "Participants can send messages in their conversations" on public.messages
  for insert
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (c.supplier_id = auth.uid() or c.consumer_id = auth.uid())
        and not public.is_user_suspended(c.supplier_id)
        and not public.is_user_suspended(c.consumer_id)
    )
  );

-- Conversations and inquiries: none can be started by, or with, a suspended
-- account.
drop policy if exists "Consumer can create own conversation" on public.conversations;
create policy "Consumer can create own conversation" on public.conversations
  for insert
  with check (
    auth.uid() = consumer_id
    and not public.is_user_suspended(consumer_id)
    and not public.is_user_suspended(supplier_id)
  );

drop policy if exists "Consumers can insert inquiries" on public.inquiries;
create policy "Consumers can insert inquiries" on public.inquiries
  for insert
  with check (
    auth.uid() = consumer_id
    and recent_inquiry_count(auth.uid()) < 15
    and not public.is_user_suspended(auth.uid())
    and not exists (
      select 1 from public.listings l
      where l.id = inquiries.listing_id and public.is_user_suspended(l.supplier_id)
    )
  );

-- Profile: a suspended user cannot edit their profile either.
drop policy if exists "Users can update own profile" on public.users;
create policy "Users can update own profile" on public.users
  for update
  using (auth.uid() = id and not public.is_user_suspended(auth.uid()))
  with check (auth.uid() = id and not public.is_user_suspended(auth.uid()));
