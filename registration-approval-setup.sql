-- La Muerte: owner-controlled registration approval
-- Applied to project drumwcypxzwmwmtozrhd on 2026-12-27.
-- This file documents the database layer used by admin.html and the Edge Function.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

ALTER TABLE public.profiles ALTER COLUMN role DROP NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN role DROP DEFAULT;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.profiles'::regclass
      AND conname='profiles_approval_status_check'
  ) THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_approval_status_check
      CHECK (approval_status IN ('pending','approved','rejected','blocked'));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.profiles (id,nickname,role,balance,contracts,approval_status)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'nickname', split_part(NEW.email,'@',1)),
    NULL, 0, 0, 'pending'
  ) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_site_owner()
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT COALESCE(auth.uid()='658c61b2-0c08-4b76-9ac7-c9fb1261e5f3'::uuid,false);
$$;
REVOKE ALL ON FUNCTION public.is_site_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_site_owner() TO authenticated;

CREATE OR REPLACE FUNCTION public.has_site_access()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id=auth.uid() AND p.approval_status='approved'
      AND p.role IS NOT NULL AND btrim(p.role)<>''
  );
$$;
REVOKE ALL ON FUNCTION public.has_site_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_site_access() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id=auth.uid() AND p.approval_status='approved'
      AND p.role IN ('Глава семьи','Администратор','Заместитель главы','Глава','Заместитель')
  );
$$;

CREATE OR REPLACE FUNCTION public.protect_profile_access_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_site_owner() THEN
    IF NEW.approval_status IS DISTINCT FROM OLD.approval_status
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
      RAISE EXCEPTION 'Only the site owner can change account approval status';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role AND NOT (
      public.is_admin() AND OLD.approval_status='approved' AND NEW.approval_status='approved'
    ) THEN
      RAISE EXCEPTION 'Only the site owner can assign a role to an unapproved account';
    END IF;
    IF (NEW.balance IS DISTINCT FROM OLD.balance
        OR NEW.contracts IS DISTINCT FROM OLD.contracts
        OR NEW.tokens IS DISTINCT FROM OLD.tokens
        OR NEW.admin_notes IS DISTINCT FROM OLD.admin_notes
        OR NEW.last_token_claim IS DISTINCT FROM OLD.last_token_claim
        OR NEW.registered_at IS DISTINCT FROM OLD.registered_at
        OR NEW.id IS DISTINCT FROM OLD.id) AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Administrative profile fields require an administrator';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS protect_profile_access_fields ON public.profiles;
CREATE TRIGGER protect_profile_access_fields BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_access_fields();

DO $$ DECLARE t record; BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity
      AND c.relname NOT IN ('profiles','family_applications')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS approval_gate_anon ON public.%I',t.relname);
    EXECUTE format('DROP POLICY IF EXISTS approval_gate_authenticated ON public.%I',t.relname);
    EXECUTE format('CREATE POLICY approval_gate_anon ON public.%I AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false)',t.relname);
    EXECUTE format('CREATE POLICY approval_gate_authenticated ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.has_site_access()) WITH CHECK (public.has_site_access())',t.relname);
  END LOOP;
END $$;

DROP POLICY IF EXISTS approval_gate_profiles_anon ON public.profiles;
DROP POLICY IF EXISTS approval_gate_profiles_select ON public.profiles;
DROP POLICY IF EXISTS approval_gate_profiles_insert ON public.profiles;
DROP POLICY IF EXISTS approval_gate_profiles_update ON public.profiles;
DROP POLICY IF EXISTS approval_gate_profiles_delete ON public.profiles;
CREATE POLICY approval_gate_profiles_anon ON public.profiles AS RESTRICTIVE FOR ALL TO anon USING(false) WITH CHECK(false);
CREATE POLICY approval_gate_profiles_select ON public.profiles AS RESTRICTIVE FOR SELECT TO authenticated
  USING (id=auth.uid() OR public.is_site_owner() OR (public.has_site_access() AND approval_status='approved'));
CREATE POLICY approval_gate_profiles_insert ON public.profiles AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (id=auth.uid() AND approval_status='pending' AND role IS NULL AND approved_at IS NULL);
CREATE POLICY approval_gate_profiles_update ON public.profiles AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (id=auth.uid() OR public.is_site_owner() OR (public.has_site_access() AND public.is_admin()))
  WITH CHECK (id=auth.uid() OR public.is_site_owner() OR (public.has_site_access() AND public.is_admin()));
CREATE POLICY approval_gate_profiles_delete ON public.profiles AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.is_site_owner());

DROP POLICY IF EXISTS approval_gate_family_anon_select ON public.family_applications;
DROP POLICY IF EXISTS approval_gate_family_anon_update ON public.family_applications;
DROP POLICY IF EXISTS approval_gate_family_anon_delete ON public.family_applications;
DROP POLICY IF EXISTS approval_gate_family_auth ON public.family_applications;
CREATE POLICY approval_gate_family_anon_select ON public.family_applications AS RESTRICTIVE FOR SELECT TO anon USING(false);
CREATE POLICY approval_gate_family_anon_update ON public.family_applications AS RESTRICTIVE FOR UPDATE TO anon USING(false) WITH CHECK(false);
CREATE POLICY approval_gate_family_anon_delete ON public.family_applications AS RESTRICTIVE FOR DELETE TO anon USING(false);
CREATE POLICY approval_gate_family_auth ON public.family_applications AS RESTRICTIVE FOR ALL TO authenticated
  USING(public.has_site_access()) WITH CHECK(public.has_site_access());

CREATE OR REPLACE FUNCTION public.owner_list_account_requests()
RETURNS TABLE(user_id uuid,nickname text,avatar text,role text,approval_status text,registered_at timestamptz,approved_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_site_owner() THEN RAISE EXCEPTION 'Only the site owner can view registration requests'; END IF;
  RETURN QUERY SELECT p.id,p.nickname,p.avatar,p.role,p.approval_status,p.registered_at,p.approved_at
    FROM public.profiles p ORDER BY CASE p.approval_status WHEN 'pending' THEN 0 WHEN 'rejected' THEN 1 WHEN 'blocked' THEN 2 ELSE 3 END,p.registered_at DESC NULLS LAST;
END;
$$;
REVOKE ALL ON FUNCTION public.owner_list_account_requests() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.owner_list_account_requests() TO authenticated;

CREATE OR REPLACE FUNCTION public.owner_set_account_access(p_user_id uuid,p_status text,p_role text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_site_owner() THEN RAISE EXCEPTION 'Only the site owner can manage account access'; END IF;
  IF p_user_id='658c61b2-0c08-4b76-9ac7-c9fb1261e5f3'::uuid THEN RAISE EXCEPTION 'The site owner account cannot be changed here'; END IF;
  IF p_status NOT IN ('approved','rejected','blocked','pending') THEN RAISE EXCEPTION 'Invalid approval status'; END IF;
  UPDATE public.profiles SET approval_status=p_status,
    role=CASE WHEN p_status='approved' THEN COALESCE(NULLIF(btrim(p_role),''),'Новичок') ELSE NULL END,
    approved_at=CASE WHEN p_status='approved' THEN now() ELSE NULL END
  WHERE id=p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.owner_set_account_access(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.owner_set_account_access(uuid,text,text) TO authenticated;
