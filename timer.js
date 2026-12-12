// ==========================================
// ЛОГИКА УНИВЕРСАЛЬНОГО ТАЙМЕРА С ВЫБОРОМ КОЛИЧЕСТВА
// ==========================================

let timerInterval = null;
let currentTimer = null;

function loadSavedTimer() {
  const saved = localStorage.getItem('culinary_timer');
  if (!saved) return;
  
  currentTimer = JSON.parse(saved);
  
  if (Date.now() > currentTimer.endTime) {
    showFinishedState(currentTimer.name, currentTimer.emoji);
  } else {
    restoreTimerUI(currentTimer);
  }
  startTimerTick();
}

// Теперь функция принимает время для 1, 2 и 3 блюд
window.startTimer = function(dishName, time1Str, time2Str, time3Str, emoji) {
  if (currentTimer && Date.now() < currentTimer.endTime) {
    if (!confirm('У вас уже запущен таймер. Заменить его новым?')) return;
  }

  // Спрашиваем у пользователя, сколько он хочет готовить
  let choice = prompt(`Сколько порций "${dishName}" вы хотите приготовить?\n1. Одна порция (${time1Str})\n2. Две порции (${time2Str})\n3. Три порции (${time3Str})`, "1");
  
  if (choice === null) return; // Нажал "Отмена"
  
  let durationSeconds = 0;
  let chosenTimeText = '';

  if (choice.trim() === '1') {
    durationSeconds = parseTimeToSeconds(time1Str);
    chosenTimeText = time1Str;
  } else if (choice.trim() === '2') {
    durationSeconds = parseTimeToSeconds(time2Str);
    chosenTimeText = time2Str;
  } else if (choice.trim() === '3') {
    durationSeconds = parseTimeToSeconds(time3Str);
    chosenTimeText = time3Str;
  } else {
    alert('Неверный ввод. Введите 1, 2 или 3.');
    return;
  }

  const endTime = Date.now() + (durationSeconds * 1000);
  currentTimer = { 
    name: dishName, 
    emoji: emoji, 
    duration: durationSeconds, 
    endTime: endTime,
    timeText: chosenTimeText
  };
  
  localStorage.setItem('culinary_timer', JSON.stringify(currentTimer));
  
  restoreTimerUI(currentTimer);
  startTimerTick();
};

function parseTimeToSeconds(timeStr) {
  let seconds = 0;
  const daysMatch = timeStr.match(/(\d+)\s*(день|дня|дней)/i);
  const hoursMatch = timeStr.match(/(\d+)\s*(час|часа|часов)/i);
  const minsMatch = timeStr.match(/(\d+)\s*(минут|минуты|минута)/i);

  if (daysMatch) seconds += parseInt(daysMatch[1]) * 24 * 60 * 60;
  if (hoursMatch) seconds += parseInt(hoursMatch[1]) * 60 * 60;
  if (minsMatch) seconds += parseInt(minsMatch[1]) * 60;
  return seconds;
}

function restoreTimerUI(timer) {
  const widget = document.getElementById('timerWidget');
  if (!widget) return;
  
  widget.classList.add('active');
  widget.classList.remove('collapsed');
  
  document.getElementById('timerWidgetTitle').textContent = 'Готовка...';
  document.getElementById('timerDishName').textContent = timer.name;
  document.getElementById('timerDishSub').textContent = 'Кухня La Muerte';
  document.getElementById('timerDishImg').textContent = timer.emoji || '🍲';
  document.getElementById('timerDisplay').classList.remove('finished');
  
  updateTimerDisplay();
}

function startTimerTick() {
  if (timerInterval) clearInterval(timerInterval);
  
  timerInterval = setInterval(() => {
    if (!currentTimer) return;
    const now = Date.now();
    const remaining = currentTimer.endTime - now;
    
    if (remaining <= 0) {
      clearInterval(timerInterval);
      showFinishedState(currentTimer.name, currentTimer.emoji);
      try {
        const audio = new Audio('https://actions.google.com/sounds/v1/alarms/beep_short.ogg');
        audio.play();
      } catch(e) {}
    } else {
      updateTimerDisplay();
    }
  }, 1000);
}

function updateTimerDisplay() {
  if (!currentTimer) return;
  const now = Date.now();
  const remainingMs = currentTimer.endTime - now;
  const totalSeconds = Math.floor(remainingMs / 1000);
  
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  
  const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  document.getElementById('timerDisplay').textContent = timeStr;

  const endTimeDate = new Date(currentTimer.endTime);
  const endTimeStr = endTimeDate.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  const isToday = endTimeDate.getDate() === today.getDate() && endTimeDate.getMonth() === today.getMonth();
  const dayStr = isToday ? 'Сегодня' : 'Завтра';
  
  document.getElementById('timerFooter').textContent = `Окончание в ${dayStr}, ${endTimeStr}`;

  const percent = Math.max(0, (remainingMs / (currentTimer.duration * 1000)) * 100);
  const fill = document.getElementById('timerProgress');
  fill.style.width = `${percent}%`;
  fill.style.background = percent < 10 ? 'var(--accent)' : 'var(--green)';
}

function showFinishedState(dishName, emoji) {
  const widget = document.getElementById('timerWidget');
  if (!widget) return;
  
  widget.classList.add('active');
  widget.classList.remove('collapsed');
  
  document.getElementById('timerWidgetTitle').textContent = 'Готово!';
  document.getElementById('timerDishName').textContent = dishName;
  document.getElementById('timerDishSub').textContent = 'Можно забирать!';
  document.getElementById('timerDishImg').textContent = emoji || '🍲';
  
  const display = document.getElementById('timerDisplay');
  display.textContent = '00:00:00';
  display.classList.add('finished');
  
  document.getElementById('timerProgress').style.width = '0%';
  document.getElementById('timerFooter').textContent = 'Кулинария завершена!';
}

window.toggleTimerCollapse = function() {
  const widget = document.getElementById('timerWidget');
  if (widget) widget.classList.toggle('collapsed');
}

window.closeTimer = function(e) {
  if (e) e.stopPropagation();
  if (confirm('Вы уверены, что хотите закрыть таймер? Прогресс будет потерян.')) {
    clearInterval(timerInterval);
    currentTimer = null;
    localStorage.removeItem('culinary_timer');
    document.getElementById('timerWidget').classList.remove('active');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadSavedTimer();
});
