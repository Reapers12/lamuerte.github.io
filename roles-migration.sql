-- LA MUERTE: миграция на новую иерархию из 9 ролей
-- Выполнять в Supabase SQL Editor один раз после Deploy файлов сайта.
-- Старые значения ролей приводятся к новым названиям.
-- Старые ранги автомобилей 1..6 сдвигаются на +2, чтобы сохранить прежние требования
-- для Новичка..Главы семьи после добавления двух нижних рангов.

BEGIN;

UPDATE public.profiles
SET role = CASE role
    WHEN 'Глава' THEN 'Глава семьи'
    WHEN 'Заместитель' THEN 'Заместитель главы'
    WHEN 'Кровь Семьи' THEN 'Кровь семьи'
    ELSE role
END
WHERE role IN ('Глава', 'Заместитель', 'Кровь Семьи');

-- Старое значение "Боец" не сопоставляется автоматически:
-- сначала проверьте, есть ли такие профили, и вручную решите, в какую новую роль их перенести.

UPDATE public.cars
SET min_rank = min_rank + 2
WHERE min_rank BETWEEN 1 AND 6;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND role IN ('Глава семьи', 'Администратор', 'Заместитель главы')
    );
$function$;

CREATE OR REPLACE FUNCTION public.admin_change_user_role(
    p_user_id uuid,
    p_new_role text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $function$
DECLARE
    v_actor_id uuid := auth.uid();
    v_actor_role text;
    v_old_role text;
    v_saved_role text;
BEGIN
    IF v_actor_id IS NULL THEN
        RAISE EXCEPTION 'Требуется авторизация';
    END IF;

    SELECT role INTO v_actor_role
    FROM public.profiles
    WHERE id = v_actor_id;

    IF v_actor_role NOT IN ('Администратор', 'Глава семьи', 'Заместитель главы') THEN
        RAISE EXCEPTION 'Недостаточно прав для изменения ролей';
    END IF;

    IF p_new_role NOT IN (
        'Гость',
        'Друг семьи',
        'Новичок',
        'Стажер',
        'Кровь семьи',
        'Доверенный',
        'Заместитель главы',
        'Глава семьи',
        'Администратор'
    ) THEN
        RAISE EXCEPTION 'Недопустимая роль: %', p_new_role;
    END IF;

    -- Назначать роль Администратора может только действующий Администратор.
    IF p_new_role = 'Администратор' AND v_actor_role <> 'Администратор' THEN
        RAISE EXCEPTION 'Назначать Администратора может только Администратор';
    END IF;

    SELECT role INTO v_old_role
    FROM public.profiles
    WHERE id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Пользователь не найден';
    END IF;

    UPDATE public.profiles
    SET role = p_new_role
    WHERE id = p_user_id
    RETURNING role INTO v_saved_role;

    RETURN jsonb_build_object(
        'success', true,
        'user_id', p_user_id,
        'old_role', v_old_role,
        'new_role', v_saved_role
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_change_user_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_change_user_role(uuid, text) TO authenticated;

-- Обновляем политики заявок на выплаты, чтобы новые названия управляющих ролей
-- продолжали иметь прежние права доступа.
DROP POLICY IF EXISTS "Admins can view all money payout requests" ON public.money_payout_requests;
CREATE POLICY "Admins can view all money payout requests"
ON public.money_payout_requests
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('Администратор', 'Глава семьи', 'Заместитель главы')
    )
);

DROP POLICY IF EXISTS "Admins can update money payout requests" ON public.money_payout_requests;
CREATE POLICY "Admins can update money payout requests"
ON public.money_payout_requests
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('Администратор', 'Глава семьи', 'Заместитель главы')
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('Администратор', 'Глава семьи', 'Заместитель главы')
    )
);

COMMIT;

-- Контроль после миграции:
-- SELECT role, COUNT(*) FROM public.profiles GROUP BY role ORDER BY role;
-- SELECT min_rank, COUNT(*) FROM public.cars GROUP BY min_rank ORDER BY min_rank;
