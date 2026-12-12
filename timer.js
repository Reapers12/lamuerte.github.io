<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Таблицы Кулинарии — La Muerte</title>
  <link href="https://fonts.googleapis.com/css2?family=Overpass:wght@300;400;600;700;800&display=swap" rel="stylesheet">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    :root {
      --bg: #f4f4f7; --panel: rgba(255, 255, 255, 0.92); --border: #e0e0e6;
      --text: #1a1a1a; --muted: #666; --accent: #c0392b; --gold: #b8860b; --green: #2e7d32; --blue: #3498db;
      --bg-image: none; --bg-overlay: rgba(255, 255, 255, 0.9);
    }
    html.dark {
      --bg: #0a0a0a; --panel: rgba(17, 17, 17, 0.95); --border: #222;
      --text: #eaeaea; --muted: #999; --gold: #d4af37; --green: #4caf50;
      --bg-image: url('https://images.unsplash.com/photo-1478760329108-5c3ed9d495a0?auto=format&fit=crop&w=1920&q=80');
      --bg-overlay: rgba(0, 0, 0, 0.85);
    }
    html, body { transition: background 0.4s ease, color 0.4s ease; }
    body { font-family: 'Overpass', sans-serif; background: var(--bg-image) center/cover no-repeat fixed; background-color: var(--bg); color: var(--text); line-height: 1.6; min-height: 100vh; position: relative; }
    body::before { content: ""; position: fixed; inset: 0; background: var(--bg-overlay); z-index: -1; pointer-events: none; }

    header { background: var(--panel); backdrop-filter: blur(8px); border-bottom: 1px solid var(--border); padding: 1rem 2rem; display: flex; justify-content: space-between; align-items: center; position: sticky; top: 0; z-index: 100; flex-wrap: wrap; gap: 1rem; }
    header .logo { display: flex; align-items: center; gap: 0.6rem; font-weight: 800; font-size: 1.25rem; letter-spacing: 3px; color: var(--text); text-decoration: none; }
    header .logo img { height: 35px; border-radius: 4px; }
    header .logo span { color: var(--accent); }
    .header-right { display: flex; align-items: center; justify-content: flex-end; gap: 0.5rem; flex: 1; flex-wrap: wrap; }
    nav { display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem; }
    nav a { position: relative; color: var(--muted); text-decoration: none; font-size: 0.95rem; font-weight: 500; padding: 0.35rem 0.75rem; border-radius: 6px; overflow: hidden; white-space: nowrap; transition: 0.2s; }
    nav a:hover { color: var(--text); background: rgba(192, 57, 43, 0.08); }
    nav a.active { color: var(--text); background: rgba(192, 57, 43, 0.14); }
    .profile-btn { color: var(--gold) !important; font-weight: 700 !important; margin-left: 0.5rem; border-left: 1px solid var(--border); padding-left: 1rem !important; border-radius: 0 !important; }
    
    .theme-btn { background: transparent; border: 1px solid var(--border); border-radius: 50%; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--muted); transition: 0.3s; flex-shrink: 0; margin-left: 0.5rem; }
    .theme-btn:hover { color: var(--gold); border-color: var(--gold); }
    .theme-btn svg { width: 16px; height: 16px; }
    .theme-btn .icon-moon { display: none; }
    html.dark .theme-btn .icon-sun { display: none; }
    html.dark .theme-btn .icon-moon { display: block; }

    .page-hero { padding: 4rem 2rem 2rem; text-align: center; position: relative; }
    .page-hero h1 { font-size: clamp(1.75rem, 4.5vw, 2.5rem); font-weight: 800; color: var(--text); margin-bottom: 0.75rem; }
    .page-hero p { color: var(--muted); font-size: 0.95rem; max-width: 640px; margin: 0 auto; }

    section.block { padding: 0.4rem 2rem; max-width: 1400px; margin: 0 auto; }
    .accordion { max-width: 1300px; margin: 0 auto 0.8rem; }
    .accordion-header { font-weight: 700; font-size: 1.1rem; color: var(--text); display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.8rem 1.2rem; background: var(--panel); border: 1px solid var(--border); border-left: 4px solid var(--accent); border-radius: 8px; cursor: pointer; transition: 0.2s; user-select: none; }
    .accordion-header:hover { border-color: var(--accent); transform: translateX(4px); background: rgba(192, 57, 43, 0.05); }
    .accordion-header .header-left { display: flex; align-items: center; gap: 0.8rem; }
    .accordion-header .icon { font-size: 1.4rem; }
    .accordion-header .arrow { font-size: 1rem; color: var(--accent); transition: transform 0.3s ease; }
    .accordion-header.active .arrow { transform: rotate(180deg); }
    .accordion-header.active { border-bottom-left-radius: 0; border-bottom-right-radius: 0; background: rgba(192, 57, 43, 0.08); }
    
    .accordion-content { overflow: hidden; height: 0; transition: height 0.3s ease; border: 1px solid var(--border); border-top: none; border-radius: 0 0 8px 8px; background: var(--panel); }
    .accordion-content.open { display: block; }

    .table-wrapper { overflow-x: auto; }
    .cook-table { width: 100%; border-collapse: collapse; min-width: 1200px; font-size: 0.8rem; }
    .cook-table thead { background: rgba(192, 57, 43, 0.1); border-bottom: 1px solid var(--border); }
    .cook-table thead th { font-weight: 700; font-size: 0.7rem; text-transform: uppercase; color: var(--muted); padding: 0.75rem 0.5rem; text-align: center; white-space: nowrap; border-right: 1px solid var(--border); vertical-align: middle; }
    .cook-table thead th:last-child { border-right: none; }
    .cook-table tbody tr { border-bottom: 1px solid var(--border); transition: background 0.2s; }
    .cook-table tbody tr:hover { background: rgba(192, 57, 43, 0.05); }
    .cook-table tbody td { padding: 0.6rem 0.5rem; vertical-align: middle; border-right: 1px solid var(--border); color: var(--text); font-size: 0.8rem; line-height: 1.4; text-align: center; }
    .cook-table tbody td:last-child { border-right: none; }
    
    .name-cell { font-weight: 700; color: var(--text); text-align: left !important; min-width: 150px; }
    .craft-cell { color: var(--muted); text-align: left !important; min-width: 180px; font-size: 0.75rem; }
    .bonus-cell { color: var(--accent); font-weight: 600; font-size: 0.75rem; text-align: left !important; max-width: 200px; }

    .btn-timer-start {
      background: var(--accent); color: #fff; border: none; border-radius: 4px;
      padding: 0.3rem 0.6rem; font-weight: 700; font-family: inherit; font-size: 0.75rem;
      cursor: pointer; transition: 0.2s; white-space: nowrap;
    }
    .btn-timer-start:hover { background: #a93226; transform: scale(1.05); }

    .back-block { text-align: center; padding: 1.5rem 2rem 3rem; display: flex; justify-content: center; gap: 1rem; flex-wrap: wrap; }
    .btn-back { display: inline-block; padding: 0.7rem 1.5rem; background: transparent; color: var(--text); border: 1px solid var(--border); border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 0.9rem; transition: 0.2s; }
    .btn-back:hover { border-color: var(--accent); color: var(--accent); transform: translateY(-2px); }

    /* Стили для таймера */
    #timerWidget {
      position: fixed; bottom: 1.5rem; right: 1.5rem; width: 320px;
      background: var(--panel); border: 1px solid var(--border); border-radius: 12px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.5); z-index: 1000; overflow: hidden;
      display: none; flex-direction: column; transition: 0.3s;
    }
    #timerWidget.active { display: flex; }
    .timer-header { background: var(--accent); color: #fff; padding: 0.8rem 1rem; font-weight: 700; display: flex; justify-content: space-between; align-items: center; cursor: pointer; }
    .timer-header span { display: flex; align-items: center; gap: 0.5rem; }
    .timer-header .close-btn { background: rgba(0,0,0,0.2); border: none; color: #fff; width: 24px; height: 24px; border-radius: 4px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: 0.2s; }
    .timer-header .close-btn:hover { background: rgba(0,0,0,0.4); }
    .timer-body { padding: 1rem; display: flex; flex-direction: column; gap: 0.8rem; }
    .timer-dish-info { display: flex; align-items: center; gap: 0.8rem; }
    .timer-dish-img { width: 50px; height: 50px; background: var(--bg); border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; }
    .timer-dish-name { font-weight: 800; font-size: 1rem; color: var(--text); }
    .timer-dish-sub { font-size: 0.8rem; color: var(--muted); }
    .timer-time-display { font-size: 2rem; font-weight: 800; color: var(--text); margin: 0.5rem 0; text-align: center; font-variant-numeric: tabular-nums; }
    .timer-time-display.finished { color: var(--accent); animation: pulse 1s infinite; }
    @keyframes pulse { 0% { opacity: 1; } 50% { opacity: 0.5; } 100% { opacity: 1; } }
    .timer-progress-bar { width: 100%; height: 6px; background: var(--border); border-radius: 3px; overflow: hidden; }
    .timer-progress-fill { height: 100%; background: var(--green); width: 100%; transition: width 1s linear; }
    .timer-footer { font-size: 0.8rem; color: var(--muted); text-align: center; }
    #timerWidget.collapsed .timer-body { display: none; }
    #timerWidget.collapsed { width: 250px; }

    @media (max-width: 850px) { header { flex-direction: column; align-items: flex-start; } .header-right { width: 100%; justify-content: space-between; } #timerWidget { width: calc(100% - 2rem); bottom: 1rem; right: 1rem; left: 1rem; } }
  </style>
</head>
<body>
  <header>
    <a href="index.html" class="logo">
      <img src="https://drumwcypxzwmwmtozrhd.supabase.co/storage/v1/object/public/avatars/a_0c7adb8d6d924a1c553c4dc6f6b243a1.webp" alt="Icon">
      <span>LA <span style="color: var(--accent);">MUERTE</span></span>
    </a>
    <div class="header-right">
      <nav>
        <a href="index.html">Главная</a>
        <a href="family.html">Правила</a>
        <a href="transport.html">О транспорте</a>
        <a href="contracts.html">Контракты</a>
        <a href="tables.html" class="active">Таблицы</a>
        <a href="profile.html" class="profile-btn">👤 Личный кабинет</a>
      </nav>
      <button class="theme-btn" id="themeToggle" title="Сменить тему">
        <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
        <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
      </button>
    </div>
  </header>

  <section class="page-hero">
    <h1>Таблицы Кулинарии</h1>
    <p>Выберите категорию блюд, чтобы раскрыть список рецептов.</p>
  </section>

  <div id="tablesContainer"></div>

  <!-- Виджет таймера -->
  <div id="timerWidget">
    <div class="timer-header" onclick="toggleTimerCollapse()">
      <span>⏱ <span id="timerWidgetTitle">Таймер</span></span>
      <button class="close-btn" onclick="closeTimer(event)">×</button>
    </div>
    <div class="timer-body">
      <div class="timer-dish-info">
        <div class="timer-dish-img" id="timerDishImg">🍲</div>
        <div>
          <div class="timer-dish-name" id="timerDishName">Название блюда</div>
          <div class="timer-dish-sub" id="timerDishSub">Кухня La Muerte</div>
        </div>
      </div>
      <div class="timer-time-display" id="timerDisplay">00:00:00</div>
      <div class="timer-progress-bar">
        <div class="timer-progress-fill" id="timerProgress"></div>
      </div>
      <div class="timer-footer" id="timerFooter">Окончание в: --:--</div>
    </div>
  </div>

  <div class="back-block">
    <a href="index.html" class="btn-back">← Вернуться на главную</a>
  </div>

  <!-- ПОДКЛЮЧАЕМ ФАЙЛ ТАЙМЕРА -->
  <script src="timer.js"></script>

  <script>
    // Здесь остается только логика генерации таблиц и аккордеонов
    const categories = [
      // ... ВАШ МАССИВ С ДАННЫМИ РЕЦЕПТОВ ...
      // (Вставьте сюда ваш огромный массив categories из предыдущего файла)
    ];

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

    function buildTables() {
      const container = document.getElementById('tablesContainer');
      let html = '';
      categories.forEach((cat) => {
        let rowsHtml = '';
        cat.rows.forEach(row => {
          const timeSec1 = parseTimeToSeconds(row.time1);
          rowsHtml += `
            <tr>
              <td class="name-cell">${row.name}</td>
              <td class="craft-cell">${row.craft}</td>
              <td style="color: var(--blue); font-weight: 700;">${row.food}</td>
              <td>${row.exp1}</td>
              <td>${row.exp2}</td>
              <td>${row.exp3}</td>
              <td style="color: var(--gold); font-weight: 700;">${row.time1}</td>
              <td style="color: var(--gold); font-weight: 700;">${row.time2}</td>
              <td style="color: var(--gold); font-weight: 700;">${row.time3}</td>
              <td class="bonus-cell">${row.bonus}</td>
              <td><button class="btn-timer-start" onclick="startTimer('${row.name}', ${timeSec1}, '🍲')">⏱</button></td>
            </tr>
          `;
        });
        html += `
          <section class="block">
            <div class="accordion">
              <div class="accordion-header" onclick="toggleAccordion(this)">
                <div class="header-left"><span class="icon">${cat.icon}</span><span>${cat.title}</span></div>
                <span class="arrow">▼</span>
              </div>
              <div class="accordion-content">
                <div class="table-wrapper">
                  <table class="cook-table">
                    <thead>
                      <tr>
                        <th style="min-width: 150px;">Название рецепта</th>
                        <th style="min-width: 200px;">Что нужно для крафта</th>
                        <th>🍴 Еда</th>
                        <th>⭐ Опыт (1)</th>
                        <th>⭐ Опыт (2)</th>
                        <th>⭐ Опыт (3)</th>
                        <th>⏱ Время (1)</th>
                        <th>⏱ Время (2)</th>
                        <th>⏱ Время (3)</th>
                        <th style="min-width: 150px;">Бонус</th>
                        <th>Действие</th>
                      </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        `;
      });
      container.innerHTML = html;
    }

    buildTables();
    
    setTimeout(() => {
      const firstHeader = document.querySelector('.accordion-header');
      if (firstHeader) toggleAccordion(firstHeader);
    }, 100);

    document.getElementById('themeToggle').addEventListener('click', () => {
      document.documentElement.classList.toggle('dark');
      localStorage.setItem('theme', document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    });

    window.toggleAccordion = function(header) {
      header.classList.toggle('active');
      const content = header.nextElementSibling;
      if (content.classList.contains('open')) {
        content.style.height = content.scrollHeight + 'px';
        void content.offsetHeight;
        content.style.height = '0px';
        content.classList.remove('open');
      } else {
        content.classList.add('open');
        content.style.height = content.scrollHeight + 'px';
      }
    }
  </script>
</body>
</html>
