-- LA MUERTE: история одобренных контрактов
-- Выполнить один раз в Supabase SQL Editor ДО публикации обновлённого admin.html.

ALTER TABLE public.payout_requests
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS approved_by_nick text;

CREATE INDEX IF NOT EXISTS idx_payout_requests_approved_history
  ON public.payout_requests (approved_at DESC)
  WHERE status = 'approved';

-- Восстанавливаем сведения об уже одобренных заявках
-- из журнала действий администрации, если соответствующая запись есть.
UPDATE public.payout_requests AS pr
SET
  approved_at = COALESCE(
    pr.approved_at,
    (
      SELECT al.created_at
      FROM public.admin_logs AS al
      WHERE al.action = 'payout_approve'
        AND al.details ->> 'request_id' = pr.id::text
      ORDER BY al.created_at DESC
      LIMIT 1
    )
  ),
  approved_by = COALESCE(
    pr.approved_by,
    (
      SELECT al.admin_id
      FROM public.admin_logs AS al
      WHERE al.action = 'payout_approve'
        AND al.details ->> 'request_id' = pr.id::text
      ORDER BY al.created_at DESC
      LIMIT 1
    )
  ),
  approved_by_nick = COALESCE(
    pr.approved_by_nick,
    (
      SELECT al.admin_nick
      FROM public.admin_logs AS al
      WHERE al.action = 'payout_approve'
        AND al.details ->> 'request_id' = pr.id::text
      ORDER BY al.created_at DESC
      LIMIT 1
    )
  )
WHERE pr.status = 'approved';
