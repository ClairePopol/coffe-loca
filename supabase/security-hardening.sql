-- Security hardening (2026-12-04). Safe to re-run.
--
-- Supabase gives the `anon` role (visitors who are not logged in) EXECUTE on every new function in `public`.
-- These SECURITY DEFINER functions already check the caller's role inside, but there is no reason for a
-- logged-out visitor to be able to call them at all, so that access is removed (defense in depth).
--
-- Kept on purpose:
--   * can_manage_store(): the "Read store products" policy (anon + authenticated) calls it, so visitors
--     need EXECUTE or the public store would come back empty.
--   * authenticated keeps EXECUTE where the app calls the function after login; each one checks the role.

revoke execute on function public.award_points(uuid, integer) from anon;
revoke execute on function public.award_stamp(uuid) from anon;
revoke execute on function public.set_member_role(uuid, text) from anon;
revoke execute on function public.can_manage_coffee() from anon;
revoke execute on function public.is_admin_or_owner() from anon;

-- Trigger-only function (creates the profile row for a new auth user): nobody needs to call it through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
