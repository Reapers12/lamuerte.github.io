
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'https://esm.sh/web-push@3.6.7';

const log = (message: string, data?: unknown) =>
  console.log(`[SEND-PUSH] ${message}`, data ?? '');

function getEventPreferenceKey(reminder: any): string | null {
  const category = String(reminder.category || 'general').toLowerCase();
  const dedupeKey = String(reminder.dedupe_key || '').toLowerCase();
  const content = `${reminder.title || ''} ${reminder.body || ''}`.toLowerCase();

  if (category === 'general') return null;
  if (category === 'speedup_ready') return 'speedup_ready';
  if (category === 'courier_ready') return 'courier_ready';
  if (category === 'casino_token_ready') return 'casino_token_ready';
  if (category === 'cooking_speedup') return 'cooking_ready';

  const isSoonReminder = dedupeKey.endsWith('-soon') ||
    /осталось не более 5 минут|скоро завершится|через 5 минут/.test(content);

  if (isSoonReminder || ['timer_soon', 'cooking_soon', 'workshop_soon', 'speedup_soon'].includes(category)) {
    return 'timer_soon';
  }

  if (category === 'workshop_ready' || category === 'craft_ready') {
    return 'workshop_ready';
  }

  if (category === 'cooking_ready') {
    if (dedupeKey.startsWith('workshop-') || /крафт|мастерск/.test(content)) {
      return 'workshop_ready';
    }
    return 'cooking_ready';
  }

  const directKeys = new Set([
    'giveaway_created', 'giveaway_won', 'giveaway_winners',
    'admin_announcement', 'admin_personal', 'admin_important',
    'new_device_login', 'password_changed', 'security_settings_changed',
    'two_factor_changed', 'contract_paid', 'contract_accepted',
    'contract_rejected', 'contract_ready', 'cooking_ready', 'workshop_ready', 'timer_soon', 'speedup_ready',
    'timer_adjusted', 'courier_ready', 'casino_token_ready'
  ]);

  return directKeys.has(category) ? category : null;
}


async function processContractCycleNotifications(supabase: any) {
  // Cron send-push уже работает каждые 30 секунд; используем его как worker КД.
  const { data: expiredCount, error: expiryError } = await supabase.rpc(
    'process_expired_contract_cycles'
  );
  if (expiryError) {
    log('Contract cooldown expiry processing failed', expiryError.message);
    return;
  }
  if (Number(expiredCount || 0) > 0) {
    log('Contract cooldowns completed', { count: Number(expiredCount) });
  }

  const { data: events, error: claimError } = await supabase.rpc(
    'claim_contract_cycle_events',
    { p_limit: 5 }
  );
  if (claimError) {
    log('Contract cycle event claim failed', claimError.message);
    return;
  }
  if (!events?.length) return;

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id')
    .limit(10000);
  if (profilesError) {
    log('Could not load profiles for contract-ready notifications', profilesError.message);
    for (const event of events) {
      await supabase.rpc('finish_contract_cycle_event', {
        p_event_id: event.event_id,
        p_status: 'failed',
        p_error: profilesError.message
      });
    }
    return;
  }

  const webhookUrl = Deno.env.get('DISCORD_LAMUERTE_WEBHOOK')?.trim();

  for (const event of events) {
    try {
      // Анонсируем категорию, а не отдельный ресурс внутри неё:
      // Олово/Серебро -> «Металлургия», и аналогично для остальных категорий.
      const categoryName = String(event.category || 'Контракты').trim().slice(0, 180);
      const cycleNumber = Number(event.cycle_number || 1);
      const dedupeKey = `contract-ready-${event.contract_id}-${cycleNumber}`;
      const { data: pushCount, error: pushError } = await supabase.rpc(
        'enqueue_contract_cycle_push_reminders',
        {
          p_contract_id: event.contract_id,
          p_cycle_number: cycleNumber,
          // Параметр оставлен для совместимости с текущей SQL-сигнатурой.
          p_contract_name: categoryName
        }
      );
      if (pushError) throw new Error(`Push queue: ${pushError.message}`);


      if (!webhookUrl) {
        throw new Error('DISCORD_LAMUERTE_WEBHOOK is not configured for send-push');
      }

      const eventKey = `contract_ready:${event.contract_id}:${cycleNumber}`;
      const { data: claimed, error: discordClaimError } = await supabase.rpc(
        'claim_discord_notification',
        {
          p_event_key: eventKey,
          p_event_type: 'contract_ready',
          p_record_id: event.contract_id
        }
      );
      if (discordClaimError) throw new Error(`Discord claim: ${discordClaimError.message}`);

      if (claimed) {
        const response = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: 'LA MUERTE',
            embeds: [{
              title: `⏱️ Категория «${categoryName}» снова доступна!`,
              color: 0x2ecc71,
              description: `Контракты категории **«${categoryName}»** снова можно активировать.\nВремя КД завершилось.`,
              fields: [
                { name: 'Категория', value: categoryName || '—', inline: true },
                { name: 'Цикл', value: String(cycleNumber), inline: true }
              ],
              footer: { text: 'LA MUERTE • Автоматический контроль КД' },
              timestamp: new Date().toISOString()
            }],
            allowed_mentions: { parse: [] }
          }),
          signal: AbortSignal.timeout(12000)
        });

        if (!response.ok) {
          const responseText = (await response.text()).slice(0, 1200);
          await supabase.rpc('finish_discord_notification', {
            p_event_key: eventKey,
            p_status: 'failed',
            p_http_status: response.status,
            p_error: responseText || `Discord HTTP ${response.status}`
          });
          throw new Error(`Discord HTTP ${response.status}: ${responseText}`);
        }

        await supabase.rpc('finish_discord_notification', {
          p_event_key: eventKey,
          p_status: 'sent',
          p_http_status: response.status,
          p_error: null
        });
      } else {
        const { data: priorLog, error: logError } = await supabase
          .from('discord_notification_log')
          .select('status')
          .eq('event_key', eventKey)
          .maybeSingle();
        if (logError) throw new Error(`Discord log lookup: ${logError.message}`);
        if (priorLog?.status !== 'sent') {
          throw new Error('Discord notification is already being processed; retrying later');
        }
      }

      const { error: finishError } = await supabase.rpc('finish_contract_cycle_event', {
        p_event_id: event.event_id,
        p_status: 'sent',
        p_error: null
      });
      if (finishError) throw new Error(`Could not finish contract cycle event: ${finishError.message}`);

      log('Contract category ready notification completed', {
        category: categoryName,
        cycle: cycleNumber,
        push_recipients: Number(pushCount || 0)
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await supabase.rpc('finish_contract_cycle_event', {
        p_event_id: event.event_id,
        p_status: 'failed',
        p_error: message.slice(0, 1800)
      });
      log('Contract category ready notification failed; will retry', {
        category: event.category,
        cycle: event.cycle_number,
        error: message
      });
    }
  }
}


Deno.serve(async (req: Request) => {
  const startedAt = Date.now();

  if (req.method !== 'POST') {
    return Response.json(
      { success: false, error: 'Method not allowed' },
      { status: 405 }
    );
  }

  const cronSecret = Deno.env.get('PUSH_CRON_SECRET')?.trim();
  const providedSecret = req.headers.get('x-cron-secret')?.trim();

  if (!cronSecret || !providedSecret || cronSecret !== providedSecret) {
    log('Unauthorized request');
    return Response.json(
      { success: false, error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const rawKeys = Deno.env.get('SUPABASE_SECRET_KEYS');

  if (!supabaseUrl || !rawKeys) {
    return Response.json(
      { success: false, error: 'Supabase configuration missing' },
      { status: 500 }
    );
  }

  let serviceKey: string;

  try {
    const parsed = JSON.parse(rawKeys);
    serviceKey = parsed.default;

    if (typeof serviceKey !== 'string' || !serviceKey.startsWith('sb_secret_')) {
      throw new Error('Invalid Supabase secret key');
    }
  } catch (error) {
    log('Supabase key configuration error', String(error));
    return Response.json(
      { success: false, error: 'Invalid Supabase secret key configuration' },
      { status: 500 }
    );
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY');

  let vapidReady = false;

  if (vapidPublic && vapidPrivate) {
    try {
      webpush.setVapidDetails(
        'mailto:admin@example.com',
        vapidPublic,
        vapidPrivate
      );
      vapidReady = true;
      log('VAPID initialized');
    } catch (error) {
      log('VAPID initialization failed', String(error));
    }
  } else {
    log('VAPID keys missing');
  }

  // Сначала обрабатываем истёкшие КД контрактов. Ошибка этого блока
  // не останавливает обычные уведомления La Muerte.
  try {
    await processContractCycleNotifications(supabase);
  } catch (contractCycleError) {
    log('Contract cycle worker failed unexpectedly', String(contractCycleError));
  }

  const { data: reminders, error: claimError } = await supabase.rpc(
    'claim_push_reminders',
    { p_limit: 50 }
  );

  if (claimError) {
    log('Reminder claim failed', claimError.message);
    return Response.json(
      { success: false, error: claimError.message },
      { status: 500 }
    );
  }

  let desktopSent = 0;
  let androidSent = 0;
  let telegramSent = 0;
  let failed = 0;
  let remindersCompleted = 0;

  if (!reminders?.length) {
    return Response.json({
      success: true,
      message: 'No reminders',
      desktop_sent: 0,
      android_sent: 0,
      telegram_sent: 0,
      failed: 0,
      reminders_processed: 0,
      reminders_completed: 0,
      execution_ms: Date.now() - startedAt
    });
  }

  // Проверяем только окончательные результаты.
  // FAILED не блокирует следующую попытку.

  const hasDelivery = async (
    reminderId: string,
    channel: 'desktop' | 'android' | 'telegram',
    targetKey: string
  ) => {
    const { data, error } = await supabase
      .from('push_reminder_deliveries')
      .select('outcome')
      .eq('reminder_id', reminderId)
      .eq('channel', channel)
      .eq('target_key', targetKey)
      .maybeSingle();

    if (error) throw error;

    return data?.outcome === 'sent' || data?.outcome === 'skipped';
  };

  // Создаём или обновляем историю доставки.

  const recordDelivery = async (
    reminderId: string,
    channel: 'desktop' | 'android' | 'telegram',
    targetKey: string,
    outcome: 'sent' | 'skipped' | 'failed',
    details: {
      error_code?: string | null;
      error_message?: string | null;
      http_status?: number | null;
    } = {}
  ) => {
    const { error } = await supabase
      .from('push_reminder_deliveries')
      .upsert(
        {
          reminder_id: reminderId,
          channel,
          target_key: targetKey,
          outcome,
          error_code: details.error_code ?? null,
          error_message: details.error_message ?? null,
          http_status: details.http_status ?? null
        },
        {
          onConflict: 'reminder_id,channel,target_key',
          ignoreDuplicates: false
        }
      );

    if (error) throw error;
  };

  for (const reminder of reminders) {
    let retry = false;
    const reminderId = reminder.id as string;

    try {
      log('Processing reminder', {
        id: reminderId,
        user_id: reminder.user_id,
        category: reminder.category
      });

      const { data: prefs, error: prefsError } = await supabase
        .from('notification_preferences')
        .select('android_enabled, desktop_enabled, telegram_enabled, event_preferences')
        .eq('user_id', reminder.user_id)
        .maybeSingle();

      if (prefsError) throw prefsError;

      const desktopEnabled = prefs?.desktop_enabled === true;
      const androidEnabled = prefs?.android_enabled === true;
      const telegramEnabled = prefs?.telegram_enabled === true;
      const eventKey = getEventPreferenceKey(reminder);

      const eventPrefs = prefs?.event_preferences &&
        typeof prefs.event_preferences === 'object'
        ? prefs.event_preferences
        : {};

      const category = String(reminder.category || 'general').toLowerCase();

      const eventEnabled = category === 'general'
        ? true
        : Boolean(eventKey && (
          Object.prototype.hasOwnProperty.call(eventPrefs, eventKey)
            ? eventPrefs[eventKey] === true
            : ['timer_adjusted', 'courier_ready', 'casino_token_ready'].includes(eventKey)
        ));

      log('Preferences', {
        desktop_enabled: desktopEnabled,
        android_enabled: androidEnabled,
        telegram_enabled: telegramEnabled,
        event_preference: eventKey,
        event_enabled: eventEnabled,
        reminder_category: category
      });

      // Центр уведомлений сайта.

      const { error: centerError } = await supabase
        .from('notifications')
        .upsert(
          {
            user_id: reminder.user_id,
            push_reminder_id: reminderId,
            title: reminder.title || 'La Muerte',
            body: reminder.body || '',
            link: reminder.link || null,
            is_read: false
          },
          { onConflict: 'user_id,push_reminder_id', ignoreDuplicates: true }
        );

      if (centerError) {
        throw new Error(`Notification center: ${centerError.message}`);
      }

      if (!eventEnabled) {
        await recordDelivery(
          reminderId,
          'desktop',
          'preference-disabled',
          'skipped'
        );

        await recordDelivery(
          reminderId,
          'android',
          'preference-disabled',
          'skipped'
        );

        await recordDelivery(
          reminderId,
          'telegram',
          'preference-disabled',
          'skipped'
        );
      } else {

        // DESKTOP

        if (!desktopEnabled) {
          await recordDelivery(
            reminderId,
            'desktop',
            'channel-disabled',
            'skipped'
          );
        } else {
          const { data: subs, error: subsError } = await supabase
            .from('push_subscriptions')
            .select('id, endpoint, p256dh, auth')
            .eq('user_id', reminder.user_id)
            .eq('device_type', 'desktop');

          if (subsError) {
            throw new Error(`Desktop subscriptions: ${subsError.message}`);
          }

          if (!subs?.length) {
            await recordDelivery(
              reminderId,
              'desktop',
              'no-subscription',
              'skipped'
            );
          } else {
            for (const sub of subs) {
              const targetKey = String(sub.id);

              if (await hasDelivery(reminderId, 'desktop', targetKey)) {
                continue;
              }

              try {
                if (!vapidReady) {
                  throw new Error('VAPID keys are not configured');
                }

                if (!sub.endpoint || !sub.p256dh || !sub.auth) {
                  throw new Error('Incomplete desktop subscription');
                }

                await webpush.sendNotification(
                  {
                    endpoint: sub.endpoint,
                    keys: {
                      p256dh: sub.p256dh,
                      auth: sub.auth
                    }
                  },
                  JSON.stringify({
                    title: reminder.title || 'La Muerte',
                    body: reminder.body || '',
                    url: '/'
                  }),
                  { TTL: 3600, urgency: 'high' }
                );

                await recordDelivery(
                  reminderId,
                  'desktop',
                  targetKey,
                  'sent'
                );

                desktopSent++;

                log('DESKTOP PUSH SUCCESS', {
                  reminder_id: reminderId,
                  subscription_id: sub.id
                });

              } catch (error) {
                const pushError = error as {
                  statusCode?: number;
                  message?: string;
                  body?: string;
                };

                const status = pushError.statusCode ?? null;
                const message = pushError.message ?? String(error);
                const errorBody = pushError.body ?? '';

                log('DESKTOP PUSH FAILED', {
                  reminder_id: reminderId,
                  subscription_id: sub.id,
                  status,
                  message,
                  response_body: String(errorBody).slice(0, 1500)
                });

                if (status === 404 || status === 410) {
                  const { error: deleteError } = await supabase
                    .from('push_subscriptions')
                    .delete()
                    .eq('id', sub.id);

                  if (deleteError) {
                    await recordDelivery(
                      reminderId,
                      'desktop',
                      targetKey,
                      'failed',
                      {
                        error_code: 'SUBSCRIPTION_DELETE_FAILED',
                        error_message: deleteError.message,
                        http_status: status
                      }
                    );

                    retry = true;
                    failed++;
                  } else {
                    await recordDelivery(
                      reminderId,
                      'desktop',
                      targetKey,
                      'skipped',
                      {
                        error_code: 'SUBSCRIPTION_EXPIRED',
                        error_message: message,
                        http_status: status
                      }
                    );
                  }
                } else {
                  await recordDelivery(
                    reminderId,
                    'desktop',
                    targetKey,
                    'failed',
                    {
                      error_code: status ? `HTTP_${status}` : 'WEB_PUSH_ERROR',
                      error_message: `${message}; ${errorBody}`.slice(0, 1500),
                      http_status: status
                    }
                  );

                  retry = true;
                  failed++;
                }
              }
            }
          }
        }

        // ANDROID

        if (!androidEnabled) {
          await recordDelivery(
            reminderId,
            'android',
            'channel-disabled',
            'skipped'
          );
        } else {
          const { data: devices, error: devicesError } = await supabase
            .from('android_push_devices')
            .select('id, fcm_token')
            .eq('user_id', reminder.user_id)
            .eq('enabled', true);

          if (devicesError) {
            throw new Error(`Android devices: ${devicesError.message}`);
          }

          if (!devices?.length) {
            await recordDelivery(
              reminderId,
              'android',
              'no-device',
              'skipped'
            );
          } else {
            for (const device of devices) {
              const targetKey = String(device.id);

              if (await hasDelivery(reminderId, 'android', targetKey)) {
                continue;
              }

              try {
                if (!device.fcm_token) {
                  throw new Error('Empty FCM token');
                }

                const response = await fetch(
                  `${supabaseUrl}/functions/v1/smart-processor`,
                  {
                    method: 'POST',
                    headers: {
                      apikey: serviceKey,
                      'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                      token: device.fcm_token,
                      title: reminder.title || 'La Muerte',
                      body: reminder.body || '',
                      reminder_id: reminderId
                    })
                  }
                );

                const responseText = await response.text();
                let result: any = {};

                try {
                  result = responseText ? JSON.parse(responseText) : {};
                } catch {
                  throw new Error(
                    `smart-processor returned non-JSON: ${responseText.slice(0, 300)}`
                  );
                }

                if (!response.ok || result.success !== true) {
                  const invalidToken = result?.result?.error?.details?.some(
                    (detail: { errorCode?: string }) =>
                      detail.errorCode === 'UNREGISTERED'
                  );

                  if (invalidToken) {
                    const { error: deleteError } = await supabase
                      .from('android_push_devices')
                      .delete()
                      .eq('id', device.id);

                    if (deleteError) throw deleteError;

                    await recordDelivery(
                      reminderId,
                      'android',
                      targetKey,
                      'skipped',
                      {
                        error_code: 'FCM_UNREGISTERED',
                        error_message: responseText.slice(0, 1000),
                        http_status: response.status
                      }
                    );
                  } else {
                    await recordDelivery(
                      reminderId,
                      'android',
                      targetKey,
                      'failed',
                      {
                        error_code: `FCM_${response.status}`,
                        error_message: responseText.slice(0, 1000),
                        http_status: response.status
                      }
                    );

                    retry = true;
                    failed++;

                    log('ANDROID FCM FAILED', {
                      reminder_id: reminderId,
                      device_id: device.id,
                      status: response.status,
                      message: responseText.slice(0, 500)
                    });
                  }
                } else {
                  await recordDelivery(
                    reminderId,
                    'android',
                    targetKey,
                    'sent'
                  );

                  androidSent++;

                  log('ANDROID PUSH SUCCESS', {
                    reminder_id: reminderId,
                    device_id: device.id
                  });
                }

              } catch (error) {
                const message = String(error);

                await recordDelivery(
                  reminderId,
                  'android',
                  targetKey,
                  'failed',
                  {
                    error_code: 'ANDROID_PUSH_ERROR',
                    error_message: message.slice(0, 1000)
                  }
                );

                retry = true;
                failed++;

                log('ANDROID PUSH FAILED', {
                  reminder_id: reminderId,
                  device_id: device.id,
                  error: message
                });
              }
            }
          }
        } // Закрываем Android-ветку: Telegram не должен зависеть от Android.

        // TELEGRAM

        if (!telegramEnabled) {
          await recordDelivery(
            reminderId,
            'telegram',
            'channel-disabled',
            'skipped'
          );
        } else {
          const { data: connection, error: connectionError } = await supabase
            .from('telegram_connections')
            .select('chat_id')
            .eq('user_id', reminder.user_id)
            .maybeSingle();

          if (connectionError) {
            throw new Error(`Telegram connection lookup: ${connectionError.message}`);
          }

          if (!connection?.chat_id) {
            await recordDelivery(
              reminderId,
              'telegram',
              'no-connection',
              'skipped'
            );
          } else {
            const targetKey = String(connection.chat_id);

            if (!(await hasDelivery(reminderId, 'telegram', targetKey))) {
              try {
                const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN')?.trim();
                if (!botToken) {
                  throw new Error('TELEGRAM_BOT_TOKEN is not configured');
                }

                const telegramResponse = await fetch(
                  `https://api.telegram.org/bot${botToken}/sendMessage`,
                  {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      chat_id: connection.chat_id,
                      text: `${reminder.title || '💀 La Muerte'}\n\n${reminder.body || ''}`,
                      disable_web_page_preview: true,
                      ...(String(reminder.category || '').toLowerCase() === 'speedup_ready'
                        ? {
                            reply_markup: {
                              inline_keyboard: [[
                                {
                                  text: '⚡ Ускорить блюдо',
                                  callback_data: 'lm_speedup_cooking_v1'
                                }
                              ]]
                            }
                          }
                        : {})
                    })
                  }
                );

                const telegramText = await telegramResponse.text();
                let telegramResult: any = {};
                try {
                  telegramResult = telegramText ? JSON.parse(telegramText) : {};
                } catch {
                  throw new Error(`Telegram returned non-JSON: ${telegramText.slice(0, 500)}`);
                }

                if (!telegramResponse.ok || telegramResult.ok !== true) {
                  const description = String(
                    telegramResult.description || telegramText || 'Unknown Telegram API error'
                  ).slice(0, 1000);

                  await recordDelivery(
                    reminderId,
                    'telegram',
                    targetKey,
                    'failed',
                    {
                      error_code: `TELEGRAM_${telegramResponse.status}`,
                      error_message: description,
                      http_status: telegramResponse.status
                    }
                  );

                  retry = true;
                  failed++;
                  log('TELEGRAM SEND FAILED', {
                    reminder_id: reminderId,
                    chat_id: targetKey,
                    status: telegramResponse.status,
                    description
                  });
                } else {
                  await recordDelivery(
                    reminderId,
                    'telegram',
                    targetKey,
                    'sent'
                  );
                  telegramSent++;
                  log('TELEGRAM SEND SUCCESS', {
                    reminder_id: reminderId,
                    chat_id: targetKey,
                    message_id: telegramResult.result?.message_id ?? null
                  });
                }
              } catch (error) {
                const message = String(error);
                await recordDelivery(
                  reminderId,
                  'telegram',
                  targetKey,
                  'failed',
                  {
                    error_code: 'TELEGRAM_SEND_ERROR',
                    error_message: message.slice(0, 1000)
                  }
                );
                retry = true;
                failed++;
                log('TELEGRAM SEND ERROR', {
                  reminder_id: reminderId,
                  chat_id: targetKey,
                  error: message
                });
              }
            }
          }
        }

      }

      // Завершаем напоминание только при отсутствии временных ошибок.

      if (!retry) {
        const { error: completeError } = await supabase
          .from('push_reminders')
          .update({
            sent: true,
            processing_until: null
          })
          .eq('id', reminderId);

        if (completeError) throw completeError;

        remindersCompleted++;

        log('Reminder marked as sent', reminderId);
      } else {
        await supabase
          .from('push_reminders')
          .update({ processing_until: null })
          .eq('id', reminderId);

        log(
          'Reminder remains pending; successful targets will not be resent',
          reminderId
        );
      }

    } catch (error) {
      failed++;

      let errorDetails: unknown;
      if (error instanceof Error) {
        errorDetails = {
          name: error.name,
          message: error.message,
          stack: error.stack
        };
      } else {
        try {
          errorDetails = JSON.parse(JSON.stringify(error));
        } catch {
          errorDetails = String(error);
        }
      }

      log('REMINDER PROCESSING ERROR', {
        reminder_id: reminderId,
        error: errorDetails
      });

      await supabase
        .from('push_reminders')
        .update({ processing_until: null })
        .eq('id', reminderId);
    }
  }

  const result = {
    success: failed === 0,
    desktop_sent: desktopSent,
    android_sent: androidSent,
    telegram_sent: telegramSent,
    failed,
    reminders_processed: reminders.length,
    reminders_completed: remindersCompleted,
    execution_ms: Date.now() - startedAt
  };

  log('PUSH RESULT', result);

  return Response.json(result, {
    status: failed ? 207 : 200
  });
});
