-- LA MUERTE: giveaway history with multiple winners
-- Run this migration in Supabase SQL Editor AFTER the giveaway_winners
-- table and finish_expired_giveaways() have been installed.

CREATE OR REPLACE FUNCTION public.get_giveaways_with_winners()
RETURNS TABLE (
    id uuid,
    title text,
    fund bigint,
    prizes jsonb,
    rules text,
    organizer_id uuid,
    organizer_name text,
    created_at timestamptz,
    end_at timestamptz,
    status text,
    cancelled_at timestamptz,
    winner_id uuid,
    winner_nick text,
    finished_at timestamptz,
    participant_count bigint,
    joined_by_me boolean,
    winners jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
    SELECT
        g.id,
        g.title,
        g.fund,
        g.prizes,
        g.rules,
        g.organizer_id,
        g.organizer_name,
        g.created_at,
        g.end_at,
        g.status,
        g.cancelled_at,
        g.winner_id,
        g.winner_nick,
        g.finished_at,
        (
            SELECT count(*)::bigint
            FROM public.giveaway_entries e
            WHERE e.giveaway_id = g.id
        ) AS participant_count,
        EXISTS (
            SELECT 1
            FROM public.giveaway_entries e
            WHERE e.giveaway_id = g.id
              AND e.user_id = auth.uid()
        ) AS joined_by_me,
        COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'place', w.place,
                        'user_id', w.user_id,
                        'nickname', w.nickname,
                        'prize_amount', w.prize_amount
                    )
                    ORDER BY w.place
                )
                FROM public.giveaway_winners w
                WHERE w.giveaway_id = g.id
            ),
            '[]'::jsonb
        ) AS winners
    FROM public.giveaways g
    WHERE auth.uid() IS NOT NULL
    ORDER BY
        CASE
            WHEN g.status = 'active' AND g.end_at > now() THEN 0
            ELSE 1
        END,
        g.created_at DESC;
$function$;

GRANT EXECUTE ON FUNCTION public.get_giveaways_with_winners()
TO authenticated;
