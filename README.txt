LA MUERTE — PATCH PUSH NOTIFICATIONS

Файлы для замены:
1) profile.html — корневой profile.html сайта.
2) sw.js — корневой /sw.js сайта.
3) supabase/functions/send-push/index.ts — исходник Edge Function send-push.

Важно:
- tables.html не изменялся: в предоставленной версии уже есть создание серверного напоминания.
- После публикации sw.js обновите сайт/перезагрузите страницу на ПК, чтобы браузер активировал новую версию Service Worker.
- После замены index.ts нужно задеплоить Edge Function send-push.
- Требуемые Secrets: PUSH_CRON_SECRET, SUPABASE_URL, SUPABASE_SECRET_KEYS, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.
- Этот патч не меняет Android-приложение и функцию smart-processor.

Что исправлено:
- Настройки профиля и сервер теперь используют одинаковое значение по умолчанию: если настроек ещё нет, оба канала выключены.
- При сохранении переключателя явно записываются оба флага android_enabled и desktop_enabled.
- Desktop Web Push не зависит от Android/FCM: отсутствие или ошибка VAPID/desktop не блокирует попытку Android-отправки.
- Включённый канал без зарегистрированного устройства не отмечается как успешно отправленный; напоминание остаётся для повторной обработки.
- Service Worker безопасно разбирает payload, показывает уведомление и открывает URL сайта при клике.
