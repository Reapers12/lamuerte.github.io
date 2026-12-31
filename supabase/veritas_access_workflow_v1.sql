-- VERITAS access workflow v1
-- 1) Rejected requests disappear from the owner's active access queue.
-- 2) The user may resubmit their own rejected application using the RPC below.
-- 3) Blocked accounts remain blocked; this is account-level enforcement.

CREATE OR REPLACE FUNCTION public.owner_list_account_requests()
RETURNS TABLE(
  user_id uuid,
  nickname text,
  avatar text,
  role text,
  approval_status text,
  registered_at timestamptz,
  approved_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_site_owner() THEN
    RAISE EXCEPTION 'Only the site owner can view registration requests';
  END IF;

  RETURN QUERY
  SELECT p.id, p.nickname, p.avatar, p.role,
         p.approval_status, p.registered_at, p.approved_at
  FROM public.profiles p
  WHERE p.approval_status IN ('pending','approved','blocked')
  ORDER BY
    CASE p.approval_status
      WHEN 'pending' THEN 0
      WHEN 'blocked' THEN 1
      WHEN 'approved' THEN 2
      ELSE 3
    END,
    p.registered_at DESC NULLS LAST;
END;
$$;

CREATE OR REPLACE FUNCTION public.resubmit_own_registration()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Необходимо войти в аккаунт';
  END IF;

  UPDATE public.profiles
     SET approval_status = 'pending',
         role = NULL,
         approved_at = NULL
   WHERE id = v_user_id
     AND approval_status = 'rejected';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Повторная подача доступна только для отклонённой заявки';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.resubmit_own_registration() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resubmit_own_registration() TO authenticated;
