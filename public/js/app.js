/* ==========================================================================
   Zones of Genius — Main Application JavaScript
   ========================================================================== */

// ---------- State ----------
let currentUser = null;    // { id, email, mode }
let currentView = 'home';
let selectedMode = null;   // 'deep_dive' or 'daily'
let saveTimers = {};       // debounce timers per zone
let summaryData = null;    // cached summary
let dailyProgress = [];    // array of { day_number, responded_at }
let dailyQuestions = [];   // loaded from server or fallback
let dailyResponsesCache = {}; // { day_number: content }
let viewingDay = null;     // which day is currently shown
let customInsights = [];   // array of { question, answer }

// Daily questions fallback (matches server-side daily-questions.js)
const DAILY_QUESTIONS_FALLBACK = [
  { day: 1, question: "What's something you did recently where time just disappeared — what were you doing, and how were you doing it?" },
  { day: 2, question: "What did you put off this week — and what did you do instead?" },
  { day: 3, question: "What did someone thank you for recently that you were quietly a little tired of being asked to do?" },
  { day: 4, question: "What have you been doing out of habit or obligation that used to feel meaningful but doesn't anymore?" },
  { day: 5, question: "When did you last feel most like yourself at work? What was actually happening — the task, the context, the people?" },
  { day: 6, question: "What's something you're known for that you'd quietly like to do less of?" },
  { day: 7, question: "What would you immediately stop doing if you could — and what's actually kept you from stopping?" },
  { day: 8, question: "What do you find yourself thinking or doing even when no one's asking, even when there's no obvious reason?" },
  { day: 9, question: "Looking back at today: what gave you energy, and what cost you energy? (Name 3 of each.)" },
  { day: 10, question: "Same question, but go back further. Think about a role or project you loved. What specifically was energizing about it?" },
  { day: 11, question: "What's something you've gotten better at not because you tried, but because you were just drawn to it?" },
  { day: 12, question: "What condition, when it's missing, makes everything harder — in the work itself, or in how you're working?" },
  { day: 13, question: "What identity or role have you been carrying that may not belong in what's next?" },
  { day: 14, question: "What surprised you over these two weeks? What kept coming up that you want to pay attention to?" },
];


// ---------- Initialization ----------
document.addEventListener('DOMContentLoaded', async () => {
  // Check for magic link token in URL
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');

  if (token) {
    showView('verify');
    await verifyToken(token);
    return;
  }

  // Check existing session
  await checkAuth();

  // Handle hash-based routing
  handleRoute();
});

window.addEventListener('hashchange', handleRoute);


// ---------- Routing ----------
function handleRoute() {
  const hash = window.location.hash.replace('#', '') || 'home';
  const validViews = ['home', 'deep-dive', 'daily', 'results', 'about'];
  if (validViews.includes(hash)) {
    showView(hash);
  }
}


// ---------- View Switching ----------
function showView(view) {
  // Deactivate all views
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));

  // Activate target view
  const target = document.getElementById('view-' + view);
  if (target) {
    target.classList.add('active');
    currentView = view;
    window.location.hash = view === 'home' ? '' : view;
    window.scrollTo(0, 0);
  }

  // View-specific initialization
  if (view === 'deep-dive' && currentUser) {
    loadResponses();
  } else if (view === 'daily' && currentUser) {
    loadDailyProgress();
  } else if (view === 'results' && currentUser) {
    loadSummary();
  }
}


// ---------- Auth: Magic Link ----------
async function sendMagicLink(email, mode) {
  try {
    const res = await fetch('/auth/send-magic-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, mode }),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Failed to send magic link');
    }

    return data;
  } catch (err) {
    showToast(err.message, 'error');
    throw err;
  }
}

function handleHeroBegin() {
  const emailInput = document.getElementById('heroEmail');
  const email = emailInput.value.trim();

  if (!email || !isValidEmail(email)) {
    showToast('Please enter a valid email address', 'error');
    emailInput.focus();
    return;
  }

  const mode = selectedMode || 'deep_dive';
  sendMagicLinkAndShowMessage(email, mode);
}

async function sendMagicLinkAndShowMessage(email, mode) {
  const signupInner = document.querySelector('.email-signup-inner');
  const msgEl = document.getElementById('heroAuthMessage');
  const emailDisplay = document.getElementById('sentEmailDisplay');

  try {
    await sendMagicLink(email, mode);

    // Show success message
    if (signupInner) signupInner.style.display = 'none';
    if (emailDisplay) emailDisplay.textContent = email;
    if (msgEl) msgEl.style.display = 'block';
  } catch (err) {
    // Error already shown via toast
  }
}

function selectMode(mode) {
  selectedMode = mode;

  // Toggle active state on mode cards
  document.querySelectorAll('.mode-card').forEach(card => {
    card.classList.toggle('active', card.dataset.mode === mode);
  });

  // Scroll to email input
  scrollToEmail();
}


// ---------- Auth: Token Verification ----------
async function verifyToken(token) {
  const msgEl = document.getElementById('verifyMessage');

  try {
    const res = await fetch('/auth/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Invalid or expired link');
    }

    // Session cookie is set by the server response
    currentUser = data.user;
    document.body.classList.add('logged-in');

    // Clear token from URL
    window.history.replaceState({}, '', '/');

    // Show success then route to the right view
    if (msgEl) {
      msgEl.querySelector('.icon').textContent = '✓';
      msgEl.querySelector('h2').textContent = 'You\'re in!';
      msgEl.querySelector('p').textContent = 'Redirecting you now...';
    }

    setTimeout(() => {
      if (currentUser.mode === 'daily') {
        showView('daily');
      } else {
        showView('deep-dive');
      }
    }, 1000);

  } catch (err) {
    if (msgEl) {
      msgEl.querySelector('.icon').textContent = '✗';
      msgEl.querySelector('h2').textContent = 'Link expired';
      msgEl.querySelector('p').innerHTML = 'This magic link has expired or was already used. <br><a href="/" style="color:var(--forest); text-decoration:underline;">Go back and try again</a>';
    }
  }
}


// ---------- Auth: Session Check ----------
async function checkAuth() {
  try {
    const res = await fetch('/auth/me');
    if (res.ok) {
      const data = await res.json();
      currentUser = data.user;
      document.body.classList.add('logged-in');
    } else {
      currentUser = null;
      document.body.classList.remove('logged-in');
    }
  } catch (err) {
    currentUser = null;
    document.body.classList.remove('logged-in');
  }
}

function resumeSession() {
  if (!currentUser) return;

  if (currentUser.mode === 'daily') {
    showView('daily');
  } else {
    showView('deep-dive');
  }
}


// ---------- Deep Dive: Load Responses ----------
async function loadResponses() {
  if (!currentUser) return;

  try {
    const res = await fetch('/api/get-responses');
    if (!res.ok) return;

    const data = await res.json();
    const responses = data.responses || [];

    responses.forEach(r => {
      if (r.source === 'deep_dive') {
        const textarea = document.getElementById('textarea-' + r.zone);
        if (textarea && !textarea.value) {
          textarea.value = r.content;
        }
      }
    });
  } catch (err) {
    console.error('Failed to load responses:', err);
  }
}


// ---------- Deep Dive: Auto-Save ----------
document.querySelectorAll('.zone-textarea[data-zone]').forEach(textarea => {
  textarea.addEventListener('input', () => {
    const zone = textarea.dataset.zone;
    const statusEl = document.getElementById('save-status-' + zone);

    // Show saving indicator
    if (statusEl) {
      statusEl.textContent = 'Typing...';
      statusEl.className = 'save-status';
    }

    // Debounce: save 1.5s after user stops typing
    clearTimeout(saveTimers[zone]);
    saveTimers[zone] = setTimeout(() => {
      saveZoneResponse(zone, textarea.value);
    }, 1500);
  });
});

async function saveZoneResponse(zone, content) {
  const statusEl = document.getElementById('save-status-' + zone);

  if (statusEl) {
    statusEl.textContent = 'Saving...';
    statusEl.className = 'save-status saving';
  }

  try {
    const res = await fetch('/api/save-response', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ zone, content, source: 'deep_dive' }),
    });

    if (!res.ok) throw new Error('Save failed');

    if (statusEl) {
      statusEl.textContent = 'Saved ✓';
      statusEl.className = 'save-status saved';
      setTimeout(() => { statusEl.textContent = ''; }, 3000);
    }
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = 'Save failed — will retry';
      statusEl.className = 'save-status';
    }
    console.error('Save error:', err);
  }
}


// ---------- Generate Summary ----------
async function generateSummary() {
  if (!currentUser) {
    showToast('Please sign in first', 'error');
    return;
  }

  showLoading('Analyzing your reflections...');

  try {
    // Determine summary type based on mode
    const summaryType = currentUser.mode === 'daily' ? 'final' : 'intermediate';

    const res = await fetch('/api/generate-summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: summaryType }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to generate summary');
    }

    const data = await res.json();
    summaryData = data.summary || data;
    renderSummary(summaryData);
    hideLoading();
    showView('results');
    showToast('Your zones map is ready!', 'success');

  } catch (err) {
    hideLoading();
    showToast(err.message, 'error');
  }
}


// ---------- Render Summary ----------
function renderSummary(summary) {
  if (!summary) return;

  // Parse zones_map (could be JSON string or object)
  let zonesMap = summary.zones_map;
  if (typeof zonesMap === 'string') {
    try { zonesMap = JSON.parse(zonesMap); } catch (e) { zonesMap = {}; }
  }

  // Render genius statement
  const geniusStatementEl = document.getElementById('geniusStatement');
  if (geniusStatementEl) {
    const statement = zonesMap.genius_statement || summary.genius_statement;
    if (statement) {
      geniusStatementEl.textContent = statement;
      geniusStatementEl.style.display = 'block';
    } else {
      geniusStatementEl.style.display = 'none';
    }
  }

  // Render each zone's activities
  const zones = ['genius', 'excellence', 'competence', 'incompetence'];
  zones.forEach(zone => {
    const listEl = document.getElementById('map' + capitalize(zone));
    if (!listEl) return;

    listEl.innerHTML = '';
    const items = zonesMap[zone] || [];
    if (items.length === 0) {
      listEl.innerHTML = '<li style="opacity:0.5">No items identified yet</li>';
    } else {
      items.forEach(item => {
        const li = document.createElement('li');
        li.textContent = item;
        listEl.appendChild(li);
      });
    }
  });

  // Render narrative
  const narrativeEl = document.getElementById('narrativeText');
  if (narrativeEl && summary.narrative) {
    const paragraphs = summary.narrative.split('\n\n');
    narrativeEl.innerHTML = markdownToHtml(summary.narrative);
  }
}

async function loadSummary() {
  if (summaryData) {
    renderSummary(summaryData);
    return;
  }

  try {
    const res = await fetch('/api/get-summary');
    if (res.ok) {
      const data = await res.json();
      if (data.summary) {
        summaryData = data.summary;
        renderSummary(summaryData);
      }
    }
  } catch (err) {
    console.error('Failed to load summary:', err);
  }
}


// ---------- Daily Mode ----------
async function loadDailyProgress() {
  if (!currentUser) return;

  try {
    const res = await fetch('/api/get-daily-progress');
    if (!res.ok) return;

    const data = await res.json();
    // Backend returns { days: [...], current_day, completed, total }
    // where each day has { day_number, zone, question, started_at, responded_at }
    dailyProgress = data.days || [];
    // Extract questions from the enriched days data
    dailyQuestions = (data.days || []).map(d => ({ day: d.day_number, question: d.question }));
    if (dailyQuestions.length === 0) dailyQuestions = DAILY_QUESTIONS_FALLBACK;

    renderDailyView();
  } catch (err) {
    console.error('Failed to load daily progress:', err);
    dailyQuestions = DAILY_QUESTIONS_FALLBACK;
    renderDailyView();
  }
}

async function renderDailyView() {
  const completedDays = dailyProgress.filter(p => p.responded_at).map(p => p.day_number);
  const nextDay = Math.min(Math.max(...completedDays, 0) + 1, 15);
  const totalDays = 14;

  // Update progress bar
  const progressBar = document.getElementById('topProgressBar');
  if (progressBar) {
    progressBar.style.width = ((completedDays.length / totalDays) * 100) + '%';
  }

  // Progress label
  const progressLabel = document.getElementById('progressLabel');
  if (progressLabel) {
    progressLabel.textContent = completedDays.length + ' of ' + totalDays + ' days completed';
  }

  // Cache existing responses
  await loadDailyResponsesCache();

  // Set default viewing day to first unanswered day
  if (!viewingDay) {
    const firstUnanswered = Array.from({length: 14}, (_, i) => i + 1).find(d => !completedDays.includes(d));
    viewingDay = firstUnanswered || totalDays;
  }

  // Progress dots
  renderProgressDots(completedDays, viewingDay, totalDays);

  // Show the viewing day
  showDay(viewingDay);
}

function renderProgressDots(completedDays, activeDay, totalDays) {
  const container = document.getElementById('progressDots');
  if (!container) return;

  container.innerHTML = '';
  for (let i = 1; i <= totalDays; i++) {
    const dot = document.createElement('div');
    dot.className = 'progress-dot';
    dot.textContent = i;

    if (completedDays.includes(i)) {
      dot.classList.add('completed');
      dot.innerHTML = '✓';
    }
    if (i === activeDay) {
      dot.classList.add('current');
    } else if (!completedDays.includes(i)) {
      dot.classList.add('future');
    }

    dot.onclick = () => navigateToDay(i);
    container.appendChild(dot);
  }
}

function navigateToDay(day) {
  viewingDay = day;
  const completedDays = dailyProgress.filter(p => p.responded_at).map(p => p.day_number);
  renderProgressDots(completedDays, day, 14);
  showDay(day);
}

function showDay(day) {
  const questionCard = document.getElementById('dailyQuestionCard');
  const completedEl = document.getElementById('dailyCompleted');
  const switchPrompt = document.querySelector('.switch-mode-prompt');
  const ackEl = document.getElementById('dailyAcknowledgment');

  // Day label
  const dayLabel = document.getElementById('dailyDayLabel');
  if (dayLabel) {
    dayLabel.textContent = 'Day ' + day + ' of 14';
  }

  // Hide acknowledgment
  if (ackEl) ackEl.style.display = 'none';

  // Always show the card
  if (questionCard) questionCard.style.display = 'block';
  if (completedEl) completedEl.style.display = 'none';
  if (switchPrompt) switchPrompt.style.display = 'block';

  // Load question
  const q = dailyQuestions.find(q => q.day === day);
  const questionText = document.getElementById('dailyQuestionText');
  if (questionText && q) {
    questionText.textContent = 'Day ' + day + ': ' + q.question;
  }

  // Load existing response if any
  const textarea = document.getElementById('dailyTextarea');
  if (textarea) {
    textarea.value = dailyResponsesCache[day] || '';
  }

  // Reset buttons
  resetDailyButtons();

  // Determine button state based on day and completion
  const completedDays = dailyProgress.filter(p => p.responded_at).map(p => p.day_number);
  const responseCount = completedDays.length;
  const dayIsCompleted = completedDays.includes(day);

  if (dayIsCompleted) {
    if (day === 14) {
      showDay14PostSaveButtons(responseCount);
    } else {
      showNextDayButton(day + 1);
    }
  }
}

function resetDailyButtons() {
  const saveBtn = document.getElementById('dailySaveBtn');
  const nextBtn = document.getElementById('dailyNextBtn');
  const analyzeBtn = document.getElementById('dailyAnalyzeBtn');
  const keepGoingBtn = document.getElementById('dailyKeepGoingBtn');
  const helpText = document.getElementById('dailyHelpText');

  if (saveBtn) {
    saveBtn.className = 'btn-primary';
    saveBtn.style.display = 'inline-flex';
  }
  if (nextBtn) nextBtn.style.display = 'none';
  if (analyzeBtn) analyzeBtn.style.display = 'none';
  if (keepGoingBtn) keepGoingBtn.style.display = 'none';
  if (helpText) helpText.style.display = 'none';
}

function showNextDayButton(nextDay) {
  const saveBtn = document.getElementById('dailySaveBtn');
  const nextBtn = document.getElementById('dailyNextBtn');
  const nextDayNum = document.getElementById('nextDayNum');

  if (saveBtn) saveBtn.className = 'btn-secondary-save';
  if (nextBtn && nextDayNum) {
    nextDayNum.textContent = nextDay;
    nextBtn.style.display = 'inline-flex';
  }
}

function showDay14PostSaveButtons(responseCount) {
  const saveBtn = document.getElementById('dailySaveBtn');
  const analyzeBtn = document.getElementById('dailyAnalyzeBtn');
  const keepGoingBtn = document.getElementById('dailyKeepGoingBtn');
  const helpText = document.getElementById('dailyHelpText');

  // Demote Save to secondary
  if (saveBtn) saveBtn.className = 'btn-secondary-save';

  if (responseCount >= 3) {
    // Show Analyze as primary
    if (analyzeBtn) analyzeBtn.style.display = 'inline-flex';
  } else {
    // Not enough responses — nudge them to do more
    if (keepGoingBtn) keepGoingBtn.style.display = 'inline-flex';
    if (helpText) {
      helpText.textContent = 'Your results are best when you have at least three days of responses — tackle a few more questions now.';
      helpText.style.display = 'block';
    }
  }
}

function goToNextDay() {
  const nextDay = viewingDay + 1;
  if (nextDay <= 14) {
    navigateToDay(nextDay);
  }
}

function goToNextUnanswered() {
  const completedDays = dailyProgress.filter(p => p.responded_at).map(p => p.day_number);
  for (let i = 1; i <= 14; i++) {
    if (!completedDays.includes(i)) {
      navigateToDay(i);
      return;
    }
  }
  // All done — go to day 1
  navigateToDay(1);
}

async function loadDailyResponsesCache() {
  try {
    const res = await fetch('/api/get-responses');
    if (!res.ok) return;

    const data = await res.json();
    dailyResponsesCache = {};
    (data.responses || [])
      .filter(r => r.source && r.source.startsWith('daily_day_'))
      .forEach(r => {
        const dayNum = parseInt(r.source.replace('daily_day_', ''));
        dailyResponsesCache[dayNum] = r.content;
      });
  } catch (err) {
    console.error('Failed to load daily responses:', err);
  }
}

async function saveDailyResponse() {
  const textarea = document.getElementById('dailyTextarea');
  const content = textarea ? textarea.value.trim() : '';

  if (!content) {
    showToast('Write something before saving', 'error');
    return;
  }

  const day = viewingDay;
  const btn = document.getElementById('dailySaveBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = 'Saving... ';
  }

  try {
    const res = await fetch('/api/save-daily-response', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day_number: day, content }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to save');
    }

    const result = await res.json();

    // Show acknowledgment if available
    const ackEl = document.getElementById('dailyAcknowledgment');
    if (ackEl && result.acknowledgment) {
      ackEl.textContent = result.acknowledgment;
      ackEl.style.display = 'block';
    }

    // Update cache
    dailyResponsesCache[day] = content;

    showToast('Day ' + day + ' saved!', 'success');

    // Reload progress to update dots
    await loadDailyProgress();

    // Show appropriate next action
    if (day < 14) {
      showNextDayButton(day + 1);
    } else {
      const responseCount = dailyProgress.filter(p => p.responded_at).length;
      showDay14PostSaveButtons(responseCount);
    }

  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = 'Save Response <span>→</span>';
    }
  }
}

function switchToDeepDive() {
  showView('deep-dive');
  showToast('Switched to Deep Dive — your Daily Reflection responses are saved', 'success');
}

function switchToDaily() {
  // Reset viewingDay so renderDailyView picks the first unanswered day
  viewingDay = null;
  showView('daily');
  showToast('Switched to Daily Reflection — your Deep Dive responses are saved', 'success');
}


// ---------- Custom Insights ----------
async function generateCustomInsight() {
  const input = document.getElementById('customInsightInput');
  const prompt = input ? input.value.trim() : '';

  if (!prompt) {
    showToast('Type a question first', 'error');
    return;
  }

  if (!currentUser) {
    showToast('Please sign in first', 'error');
    return;
  }

  showLoading('Generating insight...');

  try {
    const res = await fetch('/api/generate-insight', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to generate insight');
    }

    const data = await res.json();
    customInsights.push({ question: prompt, answer: data.insight });
    renderCustomInsights();
    input.value = '';
    hideLoading();
    showToast('Insight generated!', 'success');

  } catch (err) {
    hideLoading();
    showToast(err.message, 'error');
  }
}

function renderCustomInsights() {
  const container = document.getElementById('customInsightsResults');
  if (!container) return;

  container.innerHTML = '';
  customInsights.forEach(item => {
    const div = document.createElement('div');
    div.className = 'custom-insight-result';

    div.innerHTML = `
      <div class="insight-question">${escapeHtml(item.question)}</div>
      <div class="insight-answer">${markdownToHtml(item.answer)}</div>
    `;
    container.appendChild(div);
  });
}


// ---------- Export ----------
function downloadMarkdown() {
  if (!summaryData) {
    showToast('No summary to download yet', 'error');
    return;
  }

  let zonesMap = summaryData.zones_map;
  if (typeof zonesMap === 'string') {
    try { zonesMap = JSON.parse(zonesMap); } catch (e) { zonesMap = {}; }
  }

  let md = '# My Zones of Genius\n\n';
  md += '_Generated on ' + new Date().toLocaleDateString() + '_\n\n';

  // Genius statement
  const statement = zonesMap.genius_statement || summaryData.genius_statement;
  if (statement) {
    md += '> **' + statement + '**\n\n';
  }

  md += '---\n\n';

  const zoneNames = {
    genius: 'Zone of Genius',
    excellence: 'Zone of Excellence',
    competence: 'Zone of Competence',
    incompetence: 'Zone of Incompetence',
  };

  for (const [zone, label] of Object.entries(zoneNames)) {
    md += '## ' + label + '\n\n';
    const items = zonesMap[zone] || [];
    if (items.length) {
      items.forEach(item => { md += '- ' + item + '\n'; });
    } else {
      md += '_No items identified_\n';
    }
    md += '\n';
  }

  md += '---\n\n';
  md += '## Summary\n\n';
  md += (summaryData.narrative || '') + '\n';

  // Custom insights
  if (customInsights.length > 0) {
    md += '\n---\n\n';
    md += '## Additional Insights\n\n';
    customInsights.forEach(item => {
      md += '### ' + item.question + '\n\n';
      md += item.answer + '\n\n';
    });
  }

  const blob = new Blob([md], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'zones-of-genius.md';
  a.click();
  URL.revokeObjectURL(url);
  showToast('Markdown downloaded', 'success');
}

function printPDF() {
  if (!summaryData) {
    showToast('No summary to print yet', 'error');
    return;
  }
  // Show results view and trigger print
  showView('results');
  setTimeout(() => window.print(), 300);
}


// ---------- UI Helpers ----------
function showLoading(message) {
  const overlay = document.getElementById('loadingOverlay');
  const msgEl = document.getElementById('loadingMessage');
  if (msgEl) msgEl.textContent = message || 'Loading...';
  if (overlay) overlay.classList.add('active');
}

function hideLoading() {
  const overlay = document.getElementById('loadingOverlay');
  if (overlay) overlay.classList.remove('active');
}

function showToast(message, type) {
  const toast = document.getElementById('toast');
  if (!toast) return;

  toast.textContent = message;
  toast.className = 'toast' + (type ? ' ' + type : '');

  // Trigger reflow for animation
  void toast.offsetWidth;
  toast.classList.add('show');

  setTimeout(() => {
    toast.classList.remove('show');
  }, 3500);
}

function scrollToEmail() {
  const input = document.getElementById('heroEmail');
  if (input) {
    if (currentView !== 'home') showView('home');
    setTimeout(() => {
      input.scrollIntoView({ behavior: 'smooth', block: 'center' });
      input.focus();
    }, 100);
  }
}

function scrollToMode() {
  const section = document.getElementById('modeSection');
  if (section) {
    const navHeight = document.querySelector('nav').offsetHeight;
    const top = section.getBoundingClientRect().top + window.scrollY - navHeight;
    window.scrollTo({ top, behavior: 'smooth' });
  }
}

function scrollToFramework() {
  const section = document.getElementById('frameworkSection');
  if (section) {
    const navHeight = document.querySelector('nav').offsetHeight;
    const top = section.getBoundingClientRect().top + window.scrollY - navHeight;
    window.scrollTo({ top, behavior: 'smooth' });
  }
}


// ---------- Utility Functions ----------
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function truncate(str, len) {
  return str.length > len ? str.substring(0, len) + '...' : str;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function markdownToHtml(md) {
  // Split into blocks by double newline
  const blocks = md.split(/\n\n+/);
  let html = '';

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;

    // Check if it's a list (lines starting with - or *)
    const lines = trimmed.split('\n');
    const isList = lines.every(l => /^\s*[-*]\s/.test(l));

    if (isList) {
      html += '<ul>' + lines.map(l => {
        const content = l.replace(/^\s*[-*]\s+/, '');
        return '<li>' + inlineMarkdown(escapeHtml(content)) + '</li>';
      }).join('') + '</ul>';
    } else {
      // Check for heading
      const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)/);
      if (headingMatch) {
        const level = headingMatch[1].length + 1; // bump down one level since we're inside a section
        html += `<h${level}>${inlineMarkdown(escapeHtml(headingMatch[2]))}</h${level}>`;
      } else {
        // Regular paragraph — handle single newlines as line breaks
        const paraHtml = lines.map(l => inlineMarkdown(escapeHtml(l))).join('<br>');
        html += '<p>' + paraHtml + '</p>';
      }
    }
  }

  return html;
}

function inlineMarkdown(str) {
  // Bold+italic
  str = str.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Bold
  str = str.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Italic
  str = str.replace(/\*(.+?)\*/g, '<em>$1</em>');
  return str;
}
