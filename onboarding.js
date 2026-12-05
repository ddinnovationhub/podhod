'use strict';
/* =========================================================
   Онбординг: приветствие, тур с подсветкой и мигающими
   стрелками, инструкция «Как подключить ИИ».
   ========================================================= */
const ONB_KEY = 'podhod.onb';
const onbDone = () => { try { return !!localStorage.getItem(ONB_KEY); } catch { return true; } };
const onbMark = () => { try { localStorage.setItem(ONB_KEY, String(Date.now())); } catch {} };

/* ---------------- Приветствие (4 экрана) ---------------- */
const ONB_STEPS = 4;
function onbBody(m) {
  const k = m.step || 0;
  if (m.pre) return onbPre(m);
  const dots = `<div class="onb-dots">${Array.from({ length: ONB_STEPS }, (_, i) => `<i class="${i === k ? 'on' : ''}"></i>`).join('')}</div>`;
  const nav = (next, nextLbl) => `<div class="onb-nav">${k ? `<button class="btn ghost" data-action="onb-step" data-v="${k - 1}">${tr('Назад', 'Back')}</button>` : '<span></span>'}${next}</div>`;
  const pages = [
    () => `<div class="onb-hero">🏋️</div><h2 class="onb-h">${tr('Добро пожаловать в «Подход»', 'Welcome to Podhod')}</h2>
      <p class="muted onb-p">${tr('Дневник силовых тренировок, который сам подсказывает веса и следит за прогрессом. Всё работает офлайн.', 'A strength-training diary that suggests your weights and tracks your progress. Works offline.')}</p>
      <ul class="onb-list">
        <li><span>📋</span><div><b>${tr('Программа', 'Program')}</b><br>${tr('упражнения, подходы, диапазон повторов', 'exercises, sets, rep ranges')}</div></li>
        <li><span>✅</span><div><b>${tr('Тренировка', 'Workout')}</b><br>${tr('отмечаете подходы — таймер отдыха запускается сам', 'check off sets — the rest timer starts by itself')}</div></li>
        <li><span>📈</span><div><b>${tr('Прогресс', 'Progress')}</b><br>${tr('рекорды, календарь, плато и подсказка разгрузки', 'records, calendar, plateaus and deload hints')}</div></li>
        <li><span>🤖</span><div><b>${tr('ИИ-тренер', 'AI coach')}</b><br>${tr('разбор тренировок и недели, брифинг перед занятием', 'workout and weekly reviews, pre-workout briefing')}</div></li>
      </ul>${dots}${nav(`<button class="btn primary" data-action="onb-step" data-v="1">${tr('Далее', 'Next')}</button>`)}`,
    () => `<div class="onb-hero">📈</div><h2 class="onb-h">${tr('Как растут веса', 'How weights go up')}</h2>
      <p class="muted onb-p">${tr('В программе вы задаёте диапазон повторов, например 8–12, и шаг веса, например 2,5 кг.', 'In your program you set a rep range, e.g. 8–12, and a weight step, e.g. 2.5 kg.')}</p>
      <div class="onb-flow">
        <div><b>60 × 8</b><span>${tr('добавляем повторы', 'add reps')}</span></div><i>→</i>
        <div><b>60 × 12</b><span>${tr('все подходы на верхней границе', 'all sets at the top')}</span></div><i>→</i>
        <div class="up"><b>62,5 × 8</b><span>${tr('+ шаг веса', '+ weight step')}</span></div>
      </div>
      <p class="muted onb-p">${tr('Цель на каждый подход приложение подставит само — серым в полях. Перед тренировкой откройте «Брифинг»: там написано, где добавить вес, а где держать.', 'The app fills in the target for each set (grey in the fields). Before a workout open “Briefing” — it tells you where to add weight and where to hold.')}</p>
      <p class="muted onb-p">${tr('Ошиблись при вводе? Любую тренировку можно исправить в «Истории» → ✏️.', 'Made a typo? Any workout can be fixed in History → ✏️.')}</p>
      ${dots}${nav(`<button class="btn primary" data-action="onb-step" data-v="2">${tr('Далее', 'Next')}</button>`)}`,
    () => `<div class="onb-hero">🤖</div><h2 class="onb-h">${tr('Подключите ИИ — один из трёх способов', 'Connect AI — pick one of three ways')}</h2>
      <button class="onb-opt" data-action="aihelp" data-sec="key"><span class="n">1</span><div><b>${tr('Ключ OpenAI в приложении', 'OpenAI key in the app')}</b><br><span class="muted small">${tr('Разбор каждой тренировки, цели на следующий раз, обзор недели, брифинг — прямо здесь.', 'A review of every workout, next-time targets, weekly review and briefing — right here.')}</span></div>${ICON.chev}</button>
      <button class="onb-opt" data-action="aihelp" data-sec="mcp"><span class="n">2</span><div><b>${tr('ChatGPT или Claude (коннектор MCP)', 'ChatGPT or Claude (MCP connector)')}</b><br><span class="muted small">${tr('Спрашивайте про свои тренировки в своём чате. Нужен вход в облако.', 'Ask about your training in your own chat. Requires a cloud account.')}</span></div>${ICON.chev}</button>
      <button class="onb-opt" data-action="aihelp" data-sec="file"><span class="n">3</span><div><b>${tr('Нет ни того, ни другого? Файл', 'Neither? Use a file')}</b><br><span class="muted small">${tr('Выгрузите дневник в файл, прикрепите в любой ИИ-чат и попросите консультацию.', 'Export your diary to a file, attach it in any AI chat and ask for advice.')}</span></div>${ICON.chev}</button>
      <p class="muted small onb-p">${tr('Можно пропустить — без ИИ приложение тоже считает цели и прогресс. Инструкция всегда есть в Настройках.', 'You can skip this — the app calculates targets and progress without AI too. The guide is always in Settings.')}</p>
      ${dots}${nav(`<button class="btn primary" data-action="onb-step" data-v="3">${tr('Далее', 'Next')}</button>`)}`,
    () => `<div class="onb-hero">👆</div><h2 class="onb-h">${tr('Покажу, где что', 'Let me show you around')}</h2>
      <p class="muted onb-p">${tr('Короткий тур: мигающие стрелки укажут на главные кнопки. Займёт полминуты.', 'A short tour: blinking arrows will point at the main buttons. Takes half a minute.')}</p>
      ${dots}
      <button class="btn primary block xl" data-action="onb-tour">${tr('Показать', 'Show me')}</button>
      <div class="spacer"></div>
      <div class="onb-last"><button class="btn ghost" data-action="onb-step" data-v="2">${tr('Назад', 'Back')}</button><button class="btn ghost" data-action="onb-done">${tr('Разберусь сам', 'Skip the tour')}</button></div>`,
  ];
  return pages[Math.min(k, ONB_STEPS - 1)]();
}

/* ---------------- Первый запуск: язык → имя → аккаунт ---------------- */
const onbCloud = () => typeof CLOUD_ON !== 'undefined' && CLOUD_ON && typeof cloud !== 'undefined';
function onbNextPre(m) { // следующий предварительный шаг (или приветствие)
  const order = ['lang', 'name', 'acct'].filter(p => p !== 'acct' || (onbCloud() && !cloud.session));
  m.pre = order[order.indexOf(m.pre) + 1] || null; m.step = 0;
}
function onbPre(m) {
  if (m.pre === 'lang') return `<div class="onb-hero">🌍</div><h2 class="onb-h">Выберите язык<br><span class="muted" style="font-weight:600">Choose your language</span></h2>
    <div class="onb-langs">${[['ru', '🇷🇺', 'Русский'], ['en', '🇬🇧', 'English']].map(([v, f, l]) => `<button class="btn block ${lang() === v ? 'primary' : ''}" data-action="onb-lang" data-v="${v}"><span>${f}</span> ${l}</button>`).join('')}</div>
    <p class="muted small onb-p" style="text-align:center">Можно сменить в Настройках · You can change it in Settings</p>`;
  if (m.pre === 'name') return `<div class="onb-hero">👋</div><h2 class="onb-h">${tr('Как вас зовут?', 'What’s your name?')}</h2>
    <p class="muted onb-p" style="text-align:center">${tr('Чтобы приложение обращалось к вам по имени. Имя остаётся у вас и не отправляется ИИ.', 'So the app can greet you by name. It stays with you and is never sent to the AI.')}</p>
    <label class="field"><input class="input" id="onb-name" autocomplete="given-name" autocapitalize="words" placeholder="${tr('Имя', 'Name')}" value="${esc(data.settings.name || '')}" style="font-size:20px;text-align:center"></label>
    <button class="btn primary block xl" data-action="onb-name">${tr('Далее', 'Next')}</button>
    <div class="btn-row" style="justify-content:center"><button class="btn sm ghost" data-action="onb-skip">${tr('Пропустить', 'Skip')}</button></div>`;
  const signup = cloud.mode !== 'login', nm = data.settings.name;
  return `<div class="onb-hero">☁️</div><h2 class="onb-h">${nm ? tr(`${esc(nm)}, создадим аккаунт?`, `${esc(nm)}, create an account?`) : tr('Создадим аккаунт?', 'Create an account?')}</h2>
    <ul class="onb-list">
      <li><span>💾</span><div>${tr('тренировки сохраняются в облако и не пропадут при смене телефона', 'workouts are saved to the cloud and survive a phone change')}</div></li>
      <li><span>💻</span><div>${tr('те же данные на телефоне и компьютере', 'the same data on your phone and computer')}</div></li>
      <li><span>🔑</span><div>${tr('ключ OpenAI вводится один раз — и появляется на всех устройствах', 'enter the OpenAI key once — it appears on all your devices')}</div></li>
    </ul>
    ${cloud.error ? `<div class="note" style="margin-bottom:12px">${esc(cloud.error)}</div>` : ''}
    <label class="field"><span>Email</span><input class="input" id="cloud-email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" placeholder="you@example.com" value="${esc(cloud.lastEmail || '')}"></label>
    <label class="field"><span>${tr('Пароль', 'Password')}${signup ? tr(' (минимум 6 символов)', ' (at least 6 characters)') : ''}</span><input class="input" id="cloud-pass" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}"></label>
    <button class="btn primary block" data-action="cloud-${signup ? 'signup' : 'login'}">${signup ? tr('Создать аккаунт', 'Create account') : tr('Войти', 'Sign in')}</button>
    <div class="btn-row" style="justify-content:space-between"><button class="btn sm ghost" data-action="cloud-mode">${signup ? tr('Уже есть аккаунт? Войти', 'Have an account? Sign in') : tr('Нет аккаунта? Создать', 'No account? Create one')}</button><button class="btn sm ghost" data-action="onb-skip">${tr('Позже', 'Later')}</button></div>`;
}
// Вызывается из cloud.js после успешного входа/регистрации
function onbAfterLogin() {
  const top = ui.modals[ui.modals.length - 1];
  if (top?.type !== 'onb' || top.pre !== 'acct') return;
  if (data.programs.length || data.workouts.length) { ui.modals = []; render(); toast(tr('С возвращением! Данные загружены ☁️', 'Welcome back! Your data is loaded ☁️')); return; }
  top.pre = null; top.step = 0; renderModal();
}

/* ---------------- Инструкция «Как подключить ИИ» ---------------- */
function aihelpBody(m) {
  const mcp = typeof MCP_URL !== 'undefined' ? MCP_URL : '';
  const signed = typeof cloud !== 'undefined' && !!cloud.session;
  const hasKey = !!data.settings.apiKey;
  const sec = (id, n, title, sub, body) => `<section class="aih ${m.sec === id ? 'open' : ''}" id="aih-${id}">
    <button class="aih-head" data-action="aih-toggle" data-sec="${id}"><span class="n">${n}</span><div class="grow"><b>${title}</b><br><span class="muted small">${sub}</span></div>${ICON.chev}</button>
    <div class="aih-body">${body}</div></section>`;
  return `<p class="muted" style="margin:-4px 0 14px">${tr('Выберите один способ — любой из них превращает «Подход» в дневник с личным тренером.', 'Pick one way — any of them turns Podhod into a diary with a personal coach.')}</p>
    ${sec('key', 1, tr('Ключ OpenAI в приложении', 'OpenAI key in the app') + (hasKey ? ' ✓' : ''), tr('Самый удобный: всё работает внутри приложения', 'The most convenient: everything works inside the app'), `
      <ol class="steps">
        <li>${tr('Откройте <b>platform.openai.com</b> и войдите (аккаунт ChatGPT подходит).', 'Open <b>platform.openai.com</b> and sign in (a ChatGPT account works).')}</li>
        <li>${tr('<b>Billing</b> → пополните баланс (от $5). Разбор одной тренировки стоит доли цента.', '<b>Billing</b> → add credit (from $5). One workout review costs a fraction of a cent.')}</li>
        <li>${tr('<b>API keys</b> → <b>Create new secret key</b> → скопируйте ключ (начинается с sk-).', '<b>API keys</b> → <b>Create new secret key</b> → copy the key (starts with sk-).')}</li>
        <li>${tr('Здесь: Настройки → «ИИ-анализ (OpenAI)» → вставьте ключ → «Проверить ключ».', 'Here: Settings → “AI analysis (OpenAI)” → paste the key → “Check key”.')}</li>
      </ol>
      <p class="muted small">${tr('Ключ хранится только на этом телефоне: в облако и в экспорт он не попадает. Подписка ChatGPT Plus и баланс API — разные вещи.', 'The key stays on this phone only: it never goes to the cloud or to exports. A ChatGPT Plus subscription and API credit are separate things.')}</p>
      <button class="btn primary block" data-action="onb-goto" data-sel="#s-key">${tr('Вставить ключ', 'Paste the key')}</button>`)}
    ${sec('mcp', 2, tr('ChatGPT или Claude (MCP)', 'ChatGPT or Claude (MCP)'), tr('Спрашивайте в своём чате; доступ только на чтение', 'Ask in your own chat; read-only access'), `
      <ol class="steps">
        <li>${signed ? tr('Облако подключено ✓', 'Cloud is connected ✓') : tr('Настройки → «Облако» → создайте аккаунт или войдите. ИИ читает данные из облака.', 'Settings → “Cloud” → create an account or sign in. The AI reads your data from the cloud.')}</li>
        <li>${tr('Скопируйте адрес сервера:', 'Copy the server URL:')}${mcp ? `<input class="input" readonly value="${esc(mcp)}" style="font-size:12px;margin:8px 0" onfocus="this.select()"><button class="btn sm" data-action="cloud-copy-mcp">${tr('Копировать адрес', 'Copy URL')}</button>` : ` <i>${tr('облако не настроено', 'cloud is not configured')}</i>`}</li>
        <li><b>ChatGPT</b> ${tr('(в браузере, chatgpt.com): Настройки → <b>Plugins</b> / <b>Apps</b> → <b>Add custom MCP server</b> → вставьте адрес → подключить.', '(in a browser, chatgpt.com): Settings → <b>Plugins</b> / <b>Apps</b> → <b>Add custom MCP server</b> → paste the URL → connect.')}</li>
        <li><b>Claude</b> ${tr('(claude.ai): Настройки → <b>Connectors</b> → <b>Add custom connector</b> → вставьте адрес.', '(claude.ai): Settings → <b>Connectors</b> → <b>Add custom connector</b> → paste the URL.')}</li>
        <li>${tr('Откроется страница «Подхода»: войдите тем же email и паролем → «Разрешить доступ».', 'A Podhod page opens: sign in with the same email and password → “Allow access”.')}</li>
        <li>${tr('Спросите в чате: «Проанализируй мои тренировки за месяц и скажи, где добавить вес».', 'Ask in the chat: “Analyze my last month of workouts and tell me where to add weight”.')}</li>
      </ol>
      <p class="muted small">${tr('Отключить доступ можно в Настройках → «ИИ-ассистенты». Пишите в чате на нужном языке — ассистент ответит на нём же.', 'Revoke access any time in Settings → “AI assistants”. Write in the chat in your language — the assistant will reply in it.')}</p>
      ${signed ? '' : `<button class="btn block" data-action="onb-goto" data-sel="#cloud-email">${tr('Войти в облако', 'Sign in to the cloud')}</button>`}`)}
    ${sec('file', 3, tr('Без ключа и MCP: файл в любой ИИ-чат', 'No key or MCP: a file for any AI chat'), tr('ChatGPT, Claude, Gemini, DeepSeek — бесплатные версии тоже подойдут', 'ChatGPT, Claude, Gemini, DeepSeek — free plans work too'), `
      <ol class="steps">
        <li>${tr('Нажмите «Экспорт для ИИ» → «Скачать файл». На телефоне можно сразу отправить его в приложение ChatGPT или Claude.', 'Tap “Export for AI” → “Download file”. On a phone you can share it straight to the ChatGPT or Claude app.')}</li>
        <li>${tr('В ИИ-чате прикрепите файл скрепкой 📎.', 'In the AI chat attach the file with 📎.')}</li>
        <li>${tr('Вставьте готовый запрос («Скопировать запрос») и отправьте. Или «Скопировать всё одним текстом» — тогда файл не нужен.', 'Paste the ready prompt (“Copy prompt”) and send. Or use “Copy everything as one text” — then no file is needed.')}</li>
      </ol>
      <button class="btn ai block" data-action="ai-export">${ICON.spark} ${tr('Экспорт для ИИ', 'Export for AI')}</button>`)}`;
}

Object.assign(modalViews, {
  onb(m) { return { title: m.pre === 'lang' ? 'Язык · Language' : m.pre === 'acct' ? tr('Аккаунт', 'Account') : tr('Знакомство', 'Welcome'), body: onbBody(m) }; },
  aihelp(m) {
    return { title: tr('Как подключить ИИ', 'How to connect AI'), full: true, body: aihelpBody(m),
      after() { if (m.sec && !m.scrolled) { m.scrolled = true; setTimeout(() => document.getElementById('aih-' + m.sec)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60); } } };
  },
});

function helpSection() {
  return `<div class="sec">${tr('Помощь', 'Help')}</div><div class="card help-card">
    <button class="row" data-action="aihelp"><span class="h-ic">🤖</span><div class="grow"><div class="title">${tr('Как подключить ИИ', 'How to connect AI')}</div><div class="sub">${tr('Ключ OpenAI, ChatGPT/Claude или файл', 'OpenAI key, ChatGPT/Claude or a file')}</div></div>${ICON.chev}</button>
    <button class="row" data-action="ai-export"><span class="h-ic">📄</span><div class="grow"><div class="title">${tr('Экспорт для ИИ-чата', 'Export for an AI chat')}</div><div class="sub">${tr('Файл + готовый запрос', 'File + ready-made prompt')}</div></div>${ICON.chev}</button>
    <button class="row" data-action="onb-help"><span class="h-ic">🎓</span><div class="grow"><div class="title">${tr('Пройти обучение заново', 'Replay the tutorial')}</div><div class="sub">${tr('Знакомство и тур по кнопкам', 'Intro and a tour of the buttons')}</div></div>${ICON.chev}</button>
  </div>`;
}

/* ---------------- Тур: подсветка + мигающая стрелка ---------------- */
const TOUR = [
  { tab: 'today', sel: '.hero [data-action=new-prog], .hero [data-action=start]', t: ['Начните здесь', 'Start here'], d: ['Создайте программу (или возьмите шаблон во вкладке «Программа») — или сразу начните свободную тренировку.', 'Create a program (or use a template on the Program tab) — or start a free workout right away.'] },
  { tab: 'today', sel: '.brief-link', optional: true, t: ['Брифинг', 'Briefing'], d: ['Перед тренировкой: какой вес взять в каждом упражнении, где добавить, где держать, есть ли плато.', 'Before a workout: what weight to use, where to add, where to hold, any plateaus.'] },
  { tab: 'today', sel: '.tab[data-tab=program]', t: ['Программа', 'Program'], d: ['Дни, упражнения, подходы, диапазон повторов и шаг веса. Программ может быть несколько.', 'Days, exercises, sets, rep range and weight step. You can have several programs.'] },
  { tab: 'today', sel: '.tab[data-tab=history]', t: ['История', 'History'], d: ['Все тренировки. Откройте любую и нажмите ✏️, чтобы исправить вес, повторы, дату или добавить упражнение.', 'All workouts. Open any and tap ✏️ to fix weights, reps, the date or add an exercise.'] },
  { tab: 'today', sel: '.tab[data-tab=progress]', t: ['Прогресс', 'Progress'], d: ['Календарь и серия недель, рекорды, плато, итоги и ИИ-разбор недели.', 'Calendar and weekly streak, records, plateaus, weekly stats and AI review.'] },
  { tab: 'settings', sel: '#s-key', box: '.card', t: ['Способ 1: ключ OpenAI', 'Option 1: OpenAI key'], d: ['Вставьте ключ — и после каждой тренировки будет разбор ИИ и цели на следующий раз.', 'Paste a key and every workout gets an AI review and next-time targets.'] },
  { tab: 'settings', sel: '[data-action=cloud-copy-mcp]', box: '.card', optional: true, t: ['Способ 2: ChatGPT / Claude', 'Option 2: ChatGPT / Claude'], d: ['Скопируйте этот адрес и добавьте его в чате как коннектор (MCP). Нужен вход в облако.', 'Copy this URL and add it in the chat as a connector (MCP). Requires a cloud sign-in.'] },
  { tab: 'settings', sel: '.help-card [data-action=ai-export]', t: ['Способ 3: файл', 'Option 3: a file'], d: ['Нет ключа и MCP? Выгрузите дневник и спросите любой ИИ-чат — запрос уже готов.', 'No key or MCP? Export your diary and ask any AI chat — the prompt is ready.'] },
  { tab: 'settings', sel: '.help-card [data-action=aihelp]', t: ['Пошаговая инструкция', 'Step-by-step guide'], d: ['Здесь подробно, как подключить ИИ. Обучение можно пройти заново тут же.', 'The detailed guide to connecting AI lives here. You can replay the tutorial right below.'] },
];
const tour = { on: false, i: 0, el: null, box: null };
const ARROW = '<svg viewBox="0 0 40 48" aria-hidden="true"><path d="M20 46V6M6 20L20 6l14 14"/></svg>';
function tourDom() {
  let r = document.getElementById('tour');
  if (r) return r;
  r = document.createElement('div'); r.id = 'tour'; r.className = 'tour';
  r.innerHTML = `<div class="tour-block" data-tour="block"></div><div class="tour-spot" data-tour="spot"></div><div class="tour-arrow">${ARROW}</div>
    <div class="tour-tip" role="dialog" aria-live="polite"><div class="tour-n"></div><b class="tour-t"></b><p class="tour-d"></p>
    <div class="tour-btns"><button class="btn ghost sm" data-tour="skip"></button><button class="btn primary sm" data-tour="next"></button></div></div>`;
  document.body.appendChild(r);
  r.addEventListener('click', e => {
    const k = e.target.closest('[data-tour]')?.dataset.tour;
    if (k === 'next' || k === 'spot') tourGo(tour.i + 1);
    else if (k === 'skip') tourEnd(false);
  });
  return r;
}
function tourStart() {
  ui.modals = []; renderModal();
  clearInterval(tour.timer); tour.timer = setInterval(tourPlace, 200); // догоняем прокрутку/анимации (iOS)
  tour.on = true; document.body.classList.add('touring'); tourDom();
  tourGo(0);
}
function tourGo(i) {
  if (i >= TOUR.length) return tourEnd(true);
  const st = TOUR[i];
  if (st.tab && ui.tab !== st.tab) { ui.tab = st.tab; ui.modals = []; render(); }
  // Только видимый на экране элемент (в карусели — карточка, которая сейчас по центру)
  const el = [...document.querySelectorAll(st.sel)].find(x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left >= -2 && r.right <= innerWidth + 2; });
  if (!el) { if (st.optional || i < TOUR.length - 1) return tourGo(i + 1); return tourEnd(true); }
  tour.i = i; tour.el = el; tour.box = st.box ? el.closest(st.box) || el : el;
  // Прокрутить так, чтобы над целью осталось место для подсказки
  const main = document.getElementById('main');
  if (tour.box.closest('#main')) { const b = tour.box.getBoundingClientRect(); main.scrollTop += b.top - Math.min(innerHeight * 0.42, Math.max(innerHeight - b.height - 120, 80)); }
  const r = tourDom();
  r.querySelector('.tour-n').textContent = `${i + 1} / ${TOUR.length}`;
  r.querySelector('.tour-t').textContent = tr(...st.t);
  r.querySelector('.tour-d').textContent = tr(...st.d);
  r.querySelector('[data-tour=skip]').textContent = tr('Пропустить', 'Skip');
  r.querySelector('[data-tour=next]').textContent = i === TOUR.length - 1 ? tr('Готово', 'Done') : tr('Далее', 'Next');
  r.classList.remove('show'); void r.offsetWidth; r.classList.add('show');
  ext('haptic', 'light');
  requestAnimationFrame(() => requestAnimationFrame(tourPlace));
}
function tourPlace() {
  if (!tour.on || !tour.box) return;
  const r = document.getElementById('tour'), b = tour.box.getBoundingClientRect(), pad = 6;
  const W = innerWidth, H = innerHeight;
  Object.assign(r.querySelector('.tour-spot').style, { left: b.left - pad + 'px', top: b.top - pad + 'px', width: b.width + pad * 2 + 'px', height: b.height + pad * 2 + 'px' });
  const arrow = r.querySelector('.tour-arrow'), tip = r.querySelector('.tour-tip');
  const cx = Math.min(W - 30, Math.max(30, b.left + b.width / 2));
  const below = H - b.bottom > b.top; // подсказку ставим туда, где больше места
  arrow.classList.toggle('down', !below);
  arrow.style.left = cx - 20 + 'px';
  const tw = Math.min(W - 32, 420); tip.style.width = tw + 'px';
  tip.style.left = Math.min(W - 16 - tw, Math.max(16, cx - tw / 2)) + 'px';
  const th = tip.offsetHeight || 180, safeT = 12, safeB = 12;
  if (below) { arrow.style.top = b.bottom + pad + 6 + 'px'; tip.style.top = Math.min(H - safeB - th, b.bottom + pad + 60) + 'px'; }
  else { arrow.style.top = b.top - pad - 54 + 'px'; tip.style.top = Math.max(safeT, b.top - pad - 58 - th) + 'px'; }
  tip.style.bottom = 'auto';
}
function tourEnd(done) {
  tour.on = false; tour.el = tour.box = null; onbMark(); clearInterval(tour.timer);
  document.body.classList.remove('touring');
  document.getElementById('tour')?.remove();
  ui.tab = 'today'; ui.modals = []; render(); $('#main').scrollTo(0, 0);
  if (done) { toast(tr('Готово! Удачной тренировки 💪', 'All set! Have a great workout 💪')); ext('haptic', 'success'); }
}
addEventListener('resize', () => tour.on && tourPlace());
document.addEventListener('scroll', () => tour.on && tourPlace(), true);

/* ---------------- События ---------------- */
function gotoSettings(sel) {
  ui.modals = []; ui.tab = 'settings'; render();
  setTimeout(() => {
    const el = document.querySelector(sel) || document.querySelector('[data-action^=cloud-]');
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const box = el.closest('.card') || el; box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash');
    if (el.matches('input')) setTimeout(() => el.focus({ preventScroll: true }), 350);
  }, 60);
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const top = ui.modals[ui.modals.length - 1];
  switch (el.dataset.action) {
    case 'onb-step': if (top?.type === 'onb') { top.step = +el.dataset.v; renderModal(); ext('haptic', 'light'); } break;
    case 'onb-lang': data.settings.lang = el.dataset.v; save(); applyTheme(); applyStaticText(); render(); if (top?.type === 'onb') { onbNextPre(top); renderModal(); } ext('haptic', 'light'); break;
    case 'onb-name': { const v = (document.getElementById('onb-name')?.value || '').trim(); if (!v) { toast(tr('Введите имя или нажмите «Пропустить»', 'Enter a name or tap “Skip”')); break; }
      data.settings.name = v; save(); render(); if (top?.type === 'onb') { onbNextPre(top); renderModal(); } break; }
    case 'onb-skip': if (top?.type === 'onb') { if (typeof cloud !== 'undefined') cloud.error = ''; onbNextPre(top); renderModal(); } break;
    case 'onb-tour': tourStart(); break;
    case 'onb-done': onbMark(); ui.modals = []; render(); break;
    case 'onb-help': onbMark(); ui.modals = []; openModal({ type: 'onb', step: 0 }); break;
    case 'aihelp': openModal({ type: 'aihelp', sec: el.dataset.sec || (data.settings.apiKey ? '' : 'key') }); break;
    case 'aih-toggle': if (top?.type === 'aihelp') { top.sec = top.sec === el.dataset.sec ? '' : el.dataset.sec; renderModal(); } break;
    case 'onb-goto': gotoSettings(el.dataset.sel); break;
  }
});

// Новый пользователь (нет ни программ, ни тренировок) — показать знакомство один раз.
// В автотестах (navigator.webdriver) — только по ?onb=1.
if (!onbDone() && !data.workouts.length && !data.programs.length && !data.active && (!navigator.webdriver || /[?&]onb=1/.test(location.search))) {
  onbMark();
  const m = { type: 'onb', step: 0, pre: 'lang' };
  if (data.settings.lang) onbNextPre(m);
  openModal(m);
}
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'onb-name') { e.preventDefault(); document.querySelector('[data-action=onb-name]')?.click(); } });
