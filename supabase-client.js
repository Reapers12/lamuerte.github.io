// supabase-client.js — единая инициализация Supabase с обработкой ошибок
// Использование: import { supabase, safeQuery, showToast } from './supabase-client.js';

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://drumwcypxzwmwmtozrhd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_LUAvDl9YpoCe6ordyuPttQ_tVLal6QY';

let supabase;
try {
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
} catch (err) {
  console.error('[Supabase] Не удалось создать клиент:', err);
  showToast('⚠️ Нет связи с сервером. Проверьте интернет.', 'error', 10000);
}

// === Универсальный toast (если ещё нет на странице) ===
export function showToast(message, type = 'error', duration = 5000) {
  // Если на странице есть свой toast — используем его
  if (window.toast) return window.toast(message, type, duration);

  // Иначе — минимальный свой
  let container = document.getElementById('globalToast');
  if (!container) {
    container = document.createElement('div');
    container.id = 'globalToast';
    container.style.cssText = `
      position: fixed; top: 1rem; right: 1rem; z-index: 99999;
      display: flex; flex-direction: column; gap: 0.5rem; pointer-events: none;
    `;
    document.body.appendChild(container);
  }
  const colors = {
    error: '#c0392b', success: '#2e7d32', info: '#3498db'
  };
  const icons = { error: '❌', success: '✅', info: 'ℹ️' };
  const el = document.createElement('div');
  el.style.cssText = `
    background: #fff; color: #1a1a1a;
    padding: 0.8rem 1rem; border-radius: 8px;
    border-left: 4px solid ${colors[type] || colors.info};
    box-shadow: 0 4px 15px rgba(0,0,0,0.15);
    font-family: 'Overpass', sans-serif; font-size: 0.9rem; font-weight: 600;
    min-width: 240px; pointer-events: auto; cursor: pointer;
  `;
  el.textContent = `${icons[type] || ''} ${message}`;
  container.appendChild(el);
  setTimeout(() => el.remove(), duration);
}

// === Обёртка для запросов с обработкой ошибок ===
export async function safeQuery(promise, fallbackMessage = 'Ошибка запроса') {
  try {
    const result = await promise;
    if (result.error) throw result.error;
    return { data: result.data, error: null };
  } catch (err) {
    console.error('[Supabase Query Error]', err);
    let msg = fallbackMessage;
    if (err.message) {
      if (err.message.includes('JWT') || err.message.includes('token')) {
        msg = 'Сессия истекла. Войдите заново.';
        setTimeout(() => window.location.href = 'login.html', 2000);
      } else if (err.message.includes('network') || err.message.includes('Failed to fetch')) {
        msg = 'Нет связи с сервером. Проверьте интернет.';
      } else {
        msg = err.message;
      }
    }
    showToast(msg, 'error');
    return { data: null, error: err };
  }
}

export { supabase };