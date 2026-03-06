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

  // If a mode was selected already, use it; otherwise default to deep_dive
  const mode = selectedMode || 'deep_dive';
  sendMagicLinkAndShowMessage(email, mode);
}

async function sendMagicLinkAndShowMessage(email, mode) {
  const ctaEl = document.getElementById('heroCta');
  const msgEl = document.getElementById('heroAuthMessage');
  const emailDisplay = document.getElementById('sentEmailDisplay');

  try {
    await sendMagicLink(email, mode);

    // Show success message
    if (ctaEl) ctaEl.style.display = 'none';
    if (emailDisplay) emailDisplay.textContent = email;
    if (msgEl) msgEl.style.display = 'block';
    const heroNote = document.querySelector('.hero-note');
    if (heroNote) heroNote.style.display = 'none';
  } catch (err) {
    // Error already shown via toast
  }
}

function selectMode(mode) {
  selectedMode = mode;
  const emailInput = document.getElementById('heroEmail');
  const email = emailInput ? emailInput.value.trim() : '';

  if (email && isValidEmail(email)) {
    sendMagicLinkAndShowMessage(email, mode);
  } else {
    scrollToEmail();
    showToast('Enter your email, then we\'ll start the ' + (mode === 'deep_dive' ? 'Deep Dive' : 'Daily Reflection'), 'info');
  }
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
    narrativeEl.innerHTML = paragraphs.map(p => '<p>' + escapeHtml(p) + '</p>').join('');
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

function renderDailyView() {
  const completedDays = dailyProgress.filter(p => p.responded_at).map(p => p.day_number);
  const currentDay = completedDays.length + 1;
  const totalDays = 14;

  // Update progress bar
  const progressBar = document.getElementById('topProgressBar');
  if (progressBar) {
    progressBar.style.width = ((completedDays.length / totalDays) * 100) + '%';
  }

  // Day label
  const dayLabel = document.getElementById('dailyDayLabel');
  if (dayLabel) {
    if (currentDay > totalDays) {
      dayLabel.textContent = 'All 14 days complete!';
    } else {
      dayLabel.textContent = 'Day ' + currentDay + ' of ' + totalDays;
    }
  }

  // Progress dots
  renderProgressDots(completedDays, currentDay, totalDays);

  // Current question or completed state
  const questionCard = document.getElementById('dailyQuestionCard');
  const completedEl = document.getElementById('dailyCompleted');

  if (currentDay > totalDays) {
    if (questionCard) questionCard.style.display = 'none';
    if (completedEl) completedEl.style.display = 'block';
  } else {
    if (questionCard) questionCard.style.display = 'block';
    if (completedEl) completedEl.style.display = 'none';

    const q = dailyQuestions.find(q => q.day === currentDay);
    const questionText = document.getElementById('dailyQuestionText');
    if (questionText && q) {
      questionText.textContent = q.question;
    }

    const textarea = document.getElementById('dailyTextarea');
    if (textarea) textarea.value = '';
  }

  // Progress label
  const progressLabel = document.getElementById('progressLabel');
  if (progressLabel) {
    progressLabel.textContent = completedDays.length + ' of ' + totalDays + ' days completed';
  }

  // Past responses
  renderPastResponses(completedDays);
}

function renderProgressDots(completedDays, currentDay, totalDays) {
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
    } else if (i === currentDay) {
      dot.classList.add('current');
    } else {
      dot.classList.add('future');
    }

    container.appendChild(dot);
  }
}

async function renderPastResponses(completedDays) {
  const container = document.getElementById('pastResponsesList');
  const section = document.getElementById('pastResponses');
  if (!container) return;

  if (completedDays.length === 0) {
    if (section) section.style.display = 'none';
    return;
  }

  if (section) section.style.display = 'block';
  container.innerHTML = '';

  // Fetch past responses
  try {
    const res = await fetch('/api/get-responses');
    if (!res.ok) return;

    const data = await res.json();
    const dailyResponses = (data.responses || [])
      .filter(r => r.source && r.source.startsWith('daily_day_'))
      .sort((a, b) => {
        const dayA = parseInt(a.source.replace('daily_day_', ''));
        const dayB = parseInt(b.source.replace('daily_day_', ''));
        return dayB - dayA;
      });

    dailyResponses.forEach(r => {
      const dayNum = parseInt(r.source.replace('daily_day_', ''));
      const q = dailyQuestions.find(q => q.day === dayNum);

      const item = document.createElement('div');
      item.className = 'past-response-item';
      item.innerHTML = `
        <div class="past-response-header" onclick="this.parentElement.classList.toggle('open')">
          <span>Day ${dayNum}: ${q ? truncate(q.question, 50) : 'Response'}</span>
          <span class="chevron">▼</span>
        </div>
        <div class="past-response-body">${escapeHtml(r.content)}</div>
      `;
      container.appendChild(item);
    });
  } catch (err) {
    console.error('Failed to load past responses:', err);
  }
}

async function saveDailyResponse() {
  const textarea = document.getElementById('dailyTextarea');
  const content = textarea ? textarea.value.trim() : '';

  if (!content) {
    showToast('Write something before saving', 'error');
    return;
  }

  const completedDays = dailyProgress.filter(p => p.responded_at).length;
  const currentDay = completedDays + 1;

  const btn = document.getElementById('dailySaveBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = 'Saving... ';
  }

  try {
    const res = await fetch('/api/save-daily-response', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day_number: currentDay, content }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to save');
    }

    showToast('Day ' + currentDay + ' saved!', 'success');

    // Reload progress
    await loadDailyProgress();

  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = 'Save Response <span>→</span>';
    }
  }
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

    const paragraphs = item.answer.split('\n\n')
      .map(p => '<p>' + escapeHtml(p) + '</p>')
      .join('');

    div.innerHTML = `
      <div class="insight-question">${escapeHtml(item.question)}</div>
      <div class="insight-answer">${paragraphs}</div>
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
    // Make sure we're on home view
    if (currentView !== 'home') showView('home');
    setTimeout(() => {
      input.scrollIntoView({ behavior: 'smooth', block: 'center' });
      input.focus();
    }, 100);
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
