/* =========================================================
   ALI RAJA | parent.js
   Protected Parent Portal (role === 'parent' only):
   - Read-only student study reports, exam history, weak subjects/chapters
   - Set daily study targets & mock exam rules
   - Reset student (ali.raja) password (Argon2id)
   - Manage active student sessions
   - Verify chapter syllabus status / PYQ importance & import questions
   ========================================================= */

(function (global) {
  'use strict';

  function buildGeminiKeysListHtml(geminiKeys, esc) {
    if (!Array.isArray(geminiKeys) || geminiKeys.length === 0) {
      return '<p class="small-note" style="margin:0;">No extra parent Gemini keys added yet. Add backup keys above so AI never stops on quota limits.</p>';
    }
    return `
      <div class="stack" style="gap:8px;">
        ${geminiKeys.map((k) => {
          const badgeCls = k.status === 'rate_limited' ? 'badge-danger' : (k.status === 'warning' ? 'badge-warning' : 'badge-success');
          const badgeLabel = k.status === 'rate_limited' ? 'Limit Reached (Cooldown)' : (k.status === 'warning' ? 'Warning' : 'Active');
          return `
            <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <div class="row-wrap" style="gap:8px;">
                  <strong>${esc(k.label)}</strong>
                  <code>${esc(k.maskedKey)}</code>
                  <span class="badge ${badgeCls}">${badgeLabel}</span>
                </div>
                ${k.lastError ? `<div class="small-note" style="color:var(--danger-text);margin-top:4px;">Last error: ${esc(k.lastError)}</div>` : ''}
              </div>
              <button type="button" class="btn btn-danger btn-sm" data-rem-gkey="${esc(k.id)}">Remove</button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  async function renderParentDashboard(container) {
    if (!global.ARAuth.isParent()) {
      global.ARAuth.renderAuthGate(container, {
        defaultUsername: 'parent',
        onAuthenticated: () => global.ARApp.restartApp()
      });
      return;
    }

    const [settings, subjects, questions, attempts, mockExams, studyLogs, mistakes, chapterStates, chapterTests, dailyChapterExams, pyqPapersList] = await Promise.all([
      global.ARStorage.getSettings(),
      global.ARStorage.getSubjects(),
      global.ARStorage.getQuestions(),
      global.ARStorage.getAllAttempts(),
      global.ARStorage.getAllMockResults(),
      global.ARStorage.getAllStudyLogs(),
      global.ARStorage.getAllMistakes(),
      global.ARStorage.getAllChapterStates(),
      global.ARStorage.getChapterTestResults(),
      global.ARStorage.getDailyChapterExamResults(),
      global.ARStorage.getPyqPapers ? global.ARStorage.getPyqPapers() : []
    ]);
    const pyqYears = global.ARApp?.PYQ_YEARS || [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
    const pyqByYear = new Map((pyqPapersList || []).map((p) => [Number(p.year), p]));
    const selectedPyqYear = Number(global._parentPyqYear) >= 2016 && Number(global._parentPyqYear) <= 2026 ? Number(global._parentPyqYear) : 2026;

    let serverMeta = { sessions: [], studyPlan: null, recentAiLogs: [], geminiKeys: [], envGeminiKeyConfigured: false };
    if (navigator.onLine) {
      try {
        serverMeta = await global.ARApi.getParentOverview();
      } catch (_err) {}
    }

    const allChapterEntries = subjects.flatMap((s) => (s.chapters || []).map((c) => ({
      ...c,
      subjectName: s.shortName || s.name
    })));
    const selectedMediaChapterId = global._parentMediaChapterId && allChapterEntries.some((c) => c.id === global._parentMediaChapterId)
      ? global._parentMediaChapterId
      : (allChapterEntries[0]?.id || '');

    const esc = global.ARAnalytics.escapeHtml;
    const summary = global.ARAnalytics.computeDashboardSummary({
      subjects, questions, attempts, mockExams, studyLogs, mistakes, settings, chapterStates, chapterTests, dailyChapterExams
    });
    const dailyMission = global.ARSchedule?.getDailyFourChapterMission
      ? await global.ARSchedule.getDailyFourChapterMission(subjects, summary.chapterStats)
      : null;

    const last7 = [];
    let weeklyQuestions = 0;
    let weeklySeconds = 0;
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = global.ARStorage.todayKey(d);
      const found = studyLogs.find((l) => l.dateKey === key) || { questionsPracticed: 0, seconds: 0, mockTestsCompleted: 0 };
      weeklyQuestions += found.questionsPracticed || 0;
      weeklySeconds += found.seconds || 0;
      last7.push({
        dayLabel: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
        questionsPracticed: found.questionsPracticed || 0,
        seconds: found.seconds || 0,
        mockTestsCompleted: found.mockTestsCompleted || 0
      });
    }

    const weakSubjects = summary.subjectStats
      .filter((s) => s.attempted > 0 && s.accuracy < 75)
      .sort((a, b) => a.accuracy - b.accuracy);
    const weakChapters = Object.values(summary.chapterStats)
      .filter((c) => c.attemptsCount > 0 && c.accuracy < 75)
      .sort((a, b) => a.accuracy - b.accuracy);

    const subBarItems = summary.subjectStats.map((s) => ({
      name: s.shortName || s.name,
      percentage: s.accuracy !== null ? s.accuracy : 0
    }));

    container.innerHTML = `
      <div class="page-header">
        <div>
          <span class="badge badge-navy">Parent Monitoring &amp; Control Portal</span>
          <h1 class="page-title" style="margin-top:6px;">${esc(settings.studentName)} — Study Report</h1>
          <p class="page-subtitle">Read-only examination results &amp; live progress monitoring. Last login: ${serverMeta.student?.lastLoginAt ? new Date(serverMeta.student.lastLoginAt).toLocaleString() : '—'}</p>
        </div>
        <div class="row-wrap par-no-print">
          <button type="button" class="btn btn-primary btn-sm" id="par-print-report">Print / Save PDF Report</button>
          <button type="button" class="btn btn-secondary btn-sm" id="par-refresh-btn">Refresh</button>
          <button type="button" class="btn btn-danger btn-sm" id="par-logout-btn">Sign Out</button>
        </div>
      </div>

      ${(() => {
        const missingVidChs = allChapterEntries.filter((c) => !Array.isArray(c.youtubeVideos) || c.youtubeVideos.length < 3).length;
        return missingVidChs > 0 ? `
          <div class="notice-banner par-no-print" style="margin-bottom:18px;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <strong>${missingVidChs} Chapter(s) Need JMI/AMU YouTube Videos:</strong>
              <span>1-click mein saare chapters ke liye best 3 One-Shot / Full Chapter videos save karein (aap baad mein koi bhi video edit kar sakte hain).</span>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="par-banner-autofill-all" ${!navigator.onLine ? 'disabled' : ''}>
              Auto-Fill 3 Videos Now (${missingVidChs} Ch)
            </button>
          </div>
        ` : '';
      })()}

      <div class="grid-4" style="margin-bottom:20px;">
        <div class="stat-tile">
          <div class="stat-label">Syllabus Done</div>
          <div class="stat-val">${summary.chaptersCompleted}/${summary.totalChapters}</div>
          <div class="stat-hint">${summary.overallPrepPct}% overall (5 sections/ch)</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Time Spent</div>
          <div class="stat-val">${global.ARTimer.formatHumanDuration(summary.totalStudyMinutes * 60)}</div>
          <div class="stat-hint">Today: ${summary.todayMinutes}m • 7d: ${global.ARTimer.formatHumanDuration(weeklySeconds)}</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Questions Attempted</div>
          <div class="stat-val">${summary.totalQuestionsPracticed}</div>
          <div class="stat-hint">${summary.averageAccuracy}% accuracy • 7d: ${weeklyQuestions} Qs</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Latest Test</div>
          <div class="stat-val" style="font-size:${summary.latestMock ? '1.12rem' : '1.3rem'};">
            ${summary.latestMock ? `${summary.latestMock.score}/${summary.latestMock.maxScore} (${summary.latestMock.percentage}%)` : '—'}
          </div>
          <div class="stat-hint">${mockExams.length} mocks • ${summary.totalMistakes} pending mistakes</div>
        </div>
      </div>

      ${dailyMission ? `
        <div class="card card-sky" style="margin-bottom:20px;">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
            <div>
              <h2 class="section-heading" style="margin:0;">Ali&rsquo;s Daily 4-Chapter Mission (${dailyMission.completedCount}/4 Completed Today)</h2>
              <p class="small-note" style="margin:4px 0 0;">Sequential rollover: Maths (Old&rarr;New), Science (Old&rarr;New), SST (History&rarr;Geography&rarr;Civics&rarr;Exploring), English (Grammar&rarr;Supplementary).</p>
            </div>
            <span class="badge ${dailyMission.completedCount >= 4 ? 'badge-success' : 'badge-navy'}">${dailyMission.completedCount}/4 Done</span>
          </div>
          <div class="grid-2" style="gap:10px;">
            ${dailyMission.items.map((item) => `
              <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                <div>
                  <div class="small-note" style="font-weight:700;">${esc(item.label)} &bull; ${esc(item.chapter?.subjectName || '')} (${item.trackCompletedCount}/${item.trackTotalChapters})</div>
                  <strong style="color:var(--navy-900);">${esc(item.chapter?.title || '—')}</strong>
                  <div class="small-note">${item.completed ? 'All 5/5 sections done ✓' : `${item.sectionsCompletedCount}/5 done • Left: ${esc(item.missing.join(', '))}`}</div>
                </div>
                <span class="badge ${item.completed ? 'badge-success' : 'badge-warning'}">${item.completed ? 'Done ✓' : `${item.sectionsCompletedCount}/5`}</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="grid-2" style="margin-bottom:20px;">
        <div class="card card-sky">
          <h2 class="section-heading">Weekly Study Activity (Last 7 Days)</h2>
          <div class="table-wrap" style="background:var(--white);">
            <table class="data-table">
              <thead><tr><th>Day</th><th>Questions</th><th>Study Time</th><th>Mocks</th></tr></thead>
              <tbody>
                ${last7.map((d) => `
                  <tr>
                    <td>${esc(d.dayLabel)}</td>
                    <td><strong>${d.questionsPracticed}</strong></td>
                    <td>${global.ARTimer.formatHumanDuration(d.seconds)}</td>
                    <td>${d.mockTestsCompleted}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h2 class="section-heading">Subject Accuracy &amp; Weak Areas</h2>
          ${summary.totalQuestionsPracticed > 0
            ? global.ARAnalytics.renderBarList(subBarItems, 'percentage', 'name')
            : '<p class="small-note">No practice or exam attempts yet.</p>'}
          <div style="margin-top:14px;">
            <strong class="small-note">Weak Subjects (&lt;75%):</strong>
            <div class="row-wrap" style="margin-top:6px;gap:6px;">
              ${weakSubjects.length ? weakSubjects.map((s) => `<span class="badge badge-warning">${esc(s.shortName)}: ${s.accuracy}%</span>`).join('') : '<span class="small-note">None flagged</span>'}
            </div>
          </div>
          <div style="margin-top:12px;">
            <strong class="small-note">Weak Chapters (&lt;75%):</strong>
            <div class="row-wrap" style="margin-top:6px;gap:6px;">
              ${weakChapters.length ? weakChapters.slice(0, 6).map((c) => `<span class="badge badge-danger">${esc(c.title)} (${c.accuracy}%)</span>`).join('') : '<span class="small-note">None flagged</span>'}
            </div>
          </div>
        </div>
      </div>

      <div class="grid-2 par-no-print" style="margin-bottom:20px;">
        <div class="card">
          <h2 class="section-heading">Set Daily Study Targets &amp; Assigned Chapters</h2>
          <form id="par-targets-form" class="form-grid">
            <div class="form-field">
              <label class="form-label" for="pt-qgoal">Daily Question Target</label>
              <input id="pt-qgoal" type="number" min="5" max="300" class="input" value="${settings.dailyQuestionGoal}" required>
            </div>
            <div class="form-field">
              <label class="form-label" for="pt-mgoal">Daily Minutes Target</label>
              <input id="pt-mgoal" type="number" min="10" max="480" class="input" value="${settings.dailyMinutesGoal || 45}" required>
            </div>
            <div class="form-field form-field-full">
              <label class="form-label" for="pt-note">Today's Study Focus Note for Ali</label>
              <input id="pt-note" type="text" class="input" maxlength="250" value="${esc(serverMeta.studyPlan?.focusNote || '')}" placeholder="e.g. Complete Linear Equations Notes + 25 Qs">
            </div>
            <div class="form-field form-field-full">
              <div class="row-wrap" style="justify-content:space-between;">
                <label class="form-label" style="margin:0;">Assign Today&rsquo;s Chapters (Max 6)</label>
                <span class="small-note" id="pt-assigned-count">${(serverMeta.studyPlan?.targetChapterIds || []).length} / 6 selected</span>
              </div>
              <input id="pt-assigned-search" type="search" class="input" placeholder="Search chapter to assign..." style="margin:6px 0;">
              <div id="pt-assigned-chs" class="par-assign-box">
                ${allChapterEntries.map((c) => {
                  const isAssigned = (serverMeta.studyPlan?.targetChapterIds || []).includes(c.id);
                  return `
                    <label data-assign-label="${esc(`${c.subjectName} ${c.title}`.toLowerCase())}">
                      <input type="checkbox" data-assign-ch value="${esc(c.id)}" ${isAssigned ? 'checked' : ''}>
                      <span><strong>${esc(c.subjectName)}:</strong> ${esc(c.title)}</span>
                    </label>
                  `;
                }).join('')}
              </div>
            </div>
            <div class="form-field">
              <label class="form-label" for="pt-mockq">Mock Questions</label>
              <input id="pt-mockq" type="number" min="10" max="200" class="input" value="${settings.examTotalQuestions}" required>
            </div>
            <div class="form-field">
              <label class="form-label" for="pt-mockmin">Mock Duration (Min)</label>
              <input id="pt-mockmin" type="number" min="10" max="240" class="input" value="${settings.examDurationMinutes}" required>
            </div>
            <div class="form-field form-field-full">
              <button type="submit" class="btn btn-primary" ${!navigator.onLine ? 'disabled' : ''}>Save Daily Targets &amp; Assigned Chapters</button>
            </div>
          </form>
        </div>

        <div class="card">
          <h2 class="section-heading">Student Security &amp; Session Management</h2>
          <form id="par-reset-pw-form" class="stack" style="gap:10px;margin-bottom:18px;">
            <div class="form-field">
              <label class="form-label" for="par-stu-pw">Reset Student Password (<code>ali.raja</code>)</label>
              <input id="par-stu-pw" type="password" minlength="8" class="input" required placeholder="New password (min 8 characters)">
            </div>
            <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>Update Student Password &amp; Sign Out Old Sessions</button>
          </form>

          <h3 style="margin:0 0 8px;font-size:0.95rem;color:var(--navy-900);">Active Student Sessions (${(serverMeta.sessions || []).length})</h3>
          ${(serverMeta.sessions || []).length > 0 ? `
            <div class="stack" style="gap:8px;">
              ${serverMeta.sessions.map((s) => `
                <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <div>
                    <div class="small-note"><strong>${esc((s.userAgent || '').slice(0, 55))}</strong></div>
                    <div class="small-note">Last active: ${new Date(s.lastSeenAt).toLocaleString()}</div>
                  </div>
                  <button type="button" class="btn btn-danger btn-sm" data-revoke-sess="${esc(s.sessionId)}">Revoke</button>
                </div>
              `).join('')}
            </div>
          ` : '<p class="small-note">No active student sessions on server.</p>'}
        </div>
      </div>

      <div class="card" style="margin-bottom:20px;">
        <h2 class="section-heading">Mock Examination History (Read-Only)</h2>
        ${mockExams.length > 0 ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Date</th><th>Title</th><th>Score</th><th>Accuracy</th><th>Time</th></tr></thead>
              <tbody>
                ${mockExams.slice(0, 15).map((m) => `
                  <tr>
                    <td>${new Date(m.submittedAt).toLocaleString()}</td>
                    <td>${esc(m.title)}</td>
                    <td><strong>${m.score}/${m.maxScore} (${m.percentage}%)</strong></td>
                    <td>${m.accuracy}%</td>
                    <td>${global.ARTimer.formatHumanDuration(m.timeUsedSec)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<p class="small-note">No mock examinations completed yet.</p>'}
      </div>

      <div class="card par-no-print" id="par-media-manager" style="margin-bottom:20px;">
        <h2 class="section-heading">Chapter Videos (YouTube), NCERT PDF &amp; Pre-Generate</h2>
        <p class="small-note" style="margin-top:0;">
          Add up to <strong>3 YouTube video links</strong> per chapter, upload the chapter&rsquo;s <strong>NCERT PDF</strong>, leave a guidance note for Ali, or pre-generate AI Notes &amp; 25+ Vocabulary.
        </p>

        <div class="form-field" style="margin-bottom:12px;">
          <label class="form-label" for="par-media-ch">Select Chapter</label>
          <select id="par-media-ch" class="select">
            ${allChapterEntries.map((c) => {
              const vCount = Array.isArray(c.youtubeVideos) ? c.youtubeVideos.length : 0;
              const pdfTag = c.ncertPdf ? ' • PDF ✓' : '';
              const vidTag = vCount > 0 ? ` • ${vCount} Video${vCount > 1 ? 's' : ''}` : '';
              return `<option value="${esc(c.id)}" ${c.id === selectedMediaChapterId ? 'selected' : ''}>${esc(c.subjectName)} — ${esc(c.title)}${vidTag}${pdfTag}</option>`;
            }).join('')}
          </select>
        </div>

        <div class="card card-compact card-sky" style="margin-bottom:14px;">
          <label class="form-label" for="par-ch-note">Parent Guidance Note for Ali (shown inside this chapter)</label>
          <div class="row-wrap" style="gap:8px;align-items:center;">
            <input id="par-ch-note" type="text" maxlength="400" class="input" style="flex:1;min-width:220px;" placeholder="e.g. Revise NCERT tables on page 5 first, then attempt 25 Qs">
            <button type="button" class="btn btn-secondary btn-sm" id="par-ch-note-save" ${!navigator.onLine ? 'disabled' : ''}>Save Note</button>
          </div>
        </div>

        <div class="grid-2" style="align-items:start;">
          <form id="par-videos-form" class="card card-sky stack" style="gap:10px;">
            <div class="row-wrap" style="justify-content:space-between;gap:8px;">
              <strong style="color:var(--navy-900);">YouTube Videos (Max 3)</strong>
              <span class="badge badge-navy" id="par-vid-count-badge">0 / 3</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="par-yt-autofill-one" ${!navigator.onLine ? 'disabled' : ''}>
              Auto-Find Best 3 JMI/AMU 1-Shot Videos
            </button>
            ${[0, 1, 2].map((slot) => `
              <div class="card card-compact stack" style="gap:6px;background:var(--white);">
                <div class="small-note" style="font-weight:700;color:var(--navy-900);">Video #${slot + 1}</div>
                <input type="text" class="input" id="par-yt-title-${slot}" maxlength="140" placeholder="Video title (e.g. Part ${slot + 1}: Concept Explanation)">
                <input type="url" class="input" id="par-yt-url-${slot}" placeholder="https://www.youtube.com/watch?v=... or youtu.be/...">
              </div>
            `).join('')}
            <div class="row-wrap" style="justify-content:space-between;">
              <button type="button" class="btn btn-danger btn-sm" id="par-yt-clear" ${!navigator.onLine ? 'disabled' : ''}>Clear All Videos</button>
              <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>Save Chapter Videos</button>
            </div>
          </form>

          <div class="card card-sky stack" style="gap:12px;">
            <div class="row-wrap" style="justify-content:space-between;">
              <strong style="color:var(--navy-900);">NCERT Book PDF</strong>
              <span class="badge badge-neutral" id="par-pdf-status-badge">No PDF</span>
            </div>
            <div id="par-pdf-current-info" class="small-note">No NCERT PDF uploaded for this chapter yet.</div>
            <div class="form-field">
              <label class="form-label" for="par-pdf-file">Upload Chapter NCERT PDF (max 25 MB)</label>
              <input id="par-pdf-file" type="file" accept="application/pdf,.pdf" class="input" style="padding:8px;">
            </div>
            <div id="par-pdf-progress-wrap" class="hidden">
              <div class="small-note" id="par-pdf-progress-text" style="margin-bottom:4px;">Uploading PDF...</div>
              <div class="progress-track"><div class="progress-fill" id="par-pdf-progress-bar" style="width:0%;"></div></div>
            </div>
            <div class="row-wrap" style="justify-content:space-between;">
              <button type="button" class="btn btn-danger btn-sm" id="par-pdf-delete" disabled>Remove PDF</button>
              <button type="button" class="btn btn-primary btn-sm" id="par-pdf-upload" ${!navigator.onLine ? 'disabled' : ''}>Upload NCERT PDF</button>
            </div>
            <div style="border-top:1px solid var(--border-light);padding-top:10px;">
              <div class="small-note" style="margin-bottom:8px;">Pre-warm AI Notes &amp; 25+ Vocab words from the uploaded PDF so Ali gets instant access:</div>
              <button type="button" class="btn btn-secondary btn-sm" id="par-pregen-ch" style="width:100%;" disabled>
                Pre-Generate AI Notes &amp; 25+ Vocab
              </button>
              <div id="par-pregen-status" class="small-note" style="margin-top:6px;"></div>
            </div>
          </div>
        </div>

        <div class="card card-sky stack" style="gap:12px;margin-top:14px;">
          <div class="row-wrap" style="justify-content:space-between;align-items:center;gap:8px;">
            <div>
              <strong style="color:var(--navy-900);">Bulk Upload Multiple Chapter PDFs (1 Subject Together)</strong>
              <div class="small-note">Ek sath ek subject ki saari NCERT PDFs (e.g. Science Old, Curiosity, Civics, English) select karein — app khud chapter number/name se match kar dega!</div>
            </div>
            <a href="https://ncert.nic.in/textbook.php" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Download Official NCERT PDFs &nearr;</a>
          </div>
          <div class="form-grid">
            <div class="form-field">
              <label class="form-label" for="par-bulk-pdf-sub">Target Subject</label>
              <select id="par-bulk-pdf-sub" class="select" style="background:var(--white);">
                ${subjects.map((s) => {
                  const missing = (s.chapters || []).filter((c) => !(c.ncertPdf && c.ncertPdf.uploadId)).length;
                  return `<option value="${esc(s.id)}">${esc(s.name)} (${missing} missing / ${(s.chapters || []).length})</option>`;
                }).join('')}
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="par-pdf-bulk-files">Select Multiple PDF Files Together</label>
              <input id="par-pdf-bulk-files" type="file" multiple accept="application/pdf,.pdf" class="input" style="padding:8px;background:var(--white);">
            </div>
          </div>
          <div id="par-pdf-bulk-preview" class="hidden stack" style="gap:8px;"></div>
          <div id="par-pdf-bulk-prog-wrap" class="hidden">
            <div class="small-note" id="par-pdf-bulk-prog-text" style="margin-bottom:4px;">Preparing bulk upload...</div>
            <div class="progress-track"><div class="progress-fill" id="par-pdf-bulk-prog-bar" style="width:0%;"></div></div>
          </div>
        </div>
      </div>

      <div class="card par-no-print" style="margin-bottom:20px;">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
          <div>
            <h2 class="section-heading" style="margin:0;">110-Chapter PDF &amp; Video Checklist</h2>
            <p class="small-note" style="margin:4px 0 0;">
              PDF Ready: <strong>${allChapterEntries.filter((c) => c.ncertPdf && c.ncertPdf.uploadId).length}/${allChapterEntries.length}</strong> •
              Video Added: <strong>${allChapterEntries.filter((c) => Array.isArray(c.youtubeVideos) && c.youtubeVideos.length > 0).length}/${allChapterEntries.length}</strong> •
              Both Ready: <strong>${allChapterEntries.filter((c) => c.ncertPdf && c.ncertPdf.uploadId && Array.isArray(c.youtubeVideos) && c.youtubeVideos.length > 0).length}/${allChapterEntries.length}</strong>
            </p>
          </div>
          <div class="row-wrap" style="gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" id="par-yt-autofill-all" ${!navigator.onLine ? 'disabled' : ''}>
              Auto-Fill Best 3 JMI/AMU Videos (Missing Chapters)
            </button>
            <input id="par-chk-search" type="search" class="input" style="max-width:220px;" placeholder="Filter chapters...">
          </div>
        </div>
        <div id="par-yt-bulk-wrap" class="card card-compact card-sky hidden" style="margin-bottom:12px;">
          <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px;">
            <span class="small-note" id="par-yt-bulk-text" style="font-weight:700;color:var(--navy-900);">Searching best JMI/AMU 1-Shot YouTube videos...</span>
            <button type="button" class="btn btn-danger btn-sm" id="par-yt-bulk-stop">Stop</button>
          </div>
          <div class="progress-track"><div class="progress-fill" id="par-yt-bulk-bar" style="width:0%;"></div></div>
        </div>
        <div class="row-wrap" style="gap:6px;margin-bottom:12px;">
          <button type="button" class="filter-chip active" data-chk-filter="all">All (${allChapterEntries.length})</button>
          <button type="button" class="filter-chip" data-chk-filter="missing-pdf">Missing PDF (${allChapterEntries.filter((c) => !(c.ncertPdf && c.ncertPdf.uploadId)).length})</button>
          <button type="button" class="filter-chip" data-chk-filter="missing-video">Missing Video (${allChapterEntries.filter((c) => !(Array.isArray(c.youtubeVideos) && c.youtubeVideos.length > 0)).length})</button>
          <button type="button" class="filter-chip" data-chk-filter="ready">Ready ✓ (${allChapterEntries.filter((c) => c.ncertPdf && c.ncertPdf.uploadId && Array.isArray(c.youtubeVideos) && c.youtubeVideos.length > 0).length})</button>
        </div>
        <div class="checklist-table-wrap">
          <table class="data-table">
            <thead><tr><th>Chapter</th><th>NCERT PDF</th><th>Videos</th><th>Action</th></tr></thead>
            <tbody id="par-chk-tbody">
              ${allChapterEntries.map((c) => {
                const hasPdf = !!(c.ncertPdf && c.ncertPdf.uploadId);
                const vCount = Array.isArray(c.youtubeVideos) ? c.youtubeVideos.length : 0;
                return `
                  <tr data-chk-row data-has-pdf="${hasPdf}" data-has-vid="${vCount > 0}" data-chk-text="${esc(`${c.subjectName} ${c.title}`.toLowerCase())}">
                    <td><strong>${esc(c.title)}</strong><div class="small-note">${esc(c.subjectName)}</div></td>
                    <td><span class="badge ${hasPdf ? 'badge-success' : 'badge-warning'}">${hasPdf ? 'PDF ✓' : 'Missing'}</span></td>
                    <td><span class="badge ${vCount > 0 ? 'badge-sky' : 'badge-neutral'}">${vCount} / 3</span></td>
                    <td><button type="button" class="btn btn-secondary btn-sm" data-jump-media="${esc(c.id)}">Manage &rarr;</button></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card par-no-print" style="margin-bottom:20px;">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
          <div>
            <h2 class="section-heading" style="margin:0;">Gemini AI API Keys (Auto-Fallback Pool)</h2>
            <p class="small-note" style="margin:4px 0 0;">
              Load-balanced automatically across active keys. When one key hits its limit, the next active key answers seamlessly.
            </p>
          </div>
          <span class="badge badge-sky" id="par-gem-active-badge">
            ${(serverMeta.geminiKeys || []).filter((k) => k.status !== 'rate_limited').length} Active / ${(serverMeta.geminiKeys || []).length} Saved${serverMeta.envGeminiKeyConfigured ? ' + Env' : ''}
          </span>
        </div>

        <form id="par-gemini-add-form" class="form-grid" style="margin-bottom:16px;">
          <div class="form-field">
            <label class="form-label" for="par-gem-label">Key Label (Optional)</label>
            <input id="par-gem-label" type="text" class="input" maxlength="60" placeholder="e.g. Backup Key 1">
          </div>
          <div class="form-field">
            <label class="form-label" for="par-gem-keys">Gemini API Key(s) — one or multiple lines</label>
            <textarea id="par-gem-keys" class="textarea" style="min-height:48px;" placeholder="AIzaSy... (paste 1 key or multiple keys separated by new lines)" required></textarea>
          </div>
          <div class="form-field form-field-full row-wrap" style="justify-content:space-between;gap:8px;">
            <div class="row-wrap" style="gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm" id="par-gem-reset-cd" ${(serverMeta.geminiKeys || []).length === 0 || !navigator.onLine ? 'disabled' : ''}>
                Reset Cooldowns
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="par-gem-test-all" ${((serverMeta.geminiKeys || []).length === 0 && !serverMeta.envGeminiKeyConfigured) || !navigator.onLine ? 'disabled' : ''}>
                Test All Keys Live
              </button>
            </div>
            <button type="submit" class="btn btn-primary btn-sm" ${!navigator.onLine ? 'disabled' : ''}>
              Add Gemini API Key(s)
            </button>
          </div>
        </form>
        <div id="par-gem-test-results" class="hidden" style="margin-bottom:14px;"></div>

        <div id="par-gem-keys-list">
          ${buildGeminiKeysListHtml(serverMeta.geminiKeys || [], esc)}
        </div>
      </div>

      <div class="card par-no-print card-sky" id="par-push-section" style="margin-bottom:20px;">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:8px;">
          <div>
            <h2 class="section-heading" style="margin:0;">Ali&rsquo;s iPad Study Alerts (Background Push &amp; Timetable Check)</h2>
            <p class="small-note" style="margin:4px 0 0;">
              Ali ke iPad par Student login se <strong>Profile &rarr; Enable iPad Background Alerts</strong> ya Timetable modal mein alerts ON karein. Yahan se aap kabhi bhi test alert ya live timetable reminder bhej sakte hain.
            </p>
          </div>
          <span class="badge badge-neutral" id="par-push-devices-badge">Checking devices...</span>
        </div>
        <div class="row-wrap" style="gap:8px;">
          <button type="button" class="btn btn-primary btn-sm" id="par-push-tick" ${!navigator.onLine ? 'disabled' : ''}>Check Timetable &amp; Remind Ali Now</button>
          <button type="button" class="btn btn-secondary btn-sm" id="par-push-test" ${!navigator.onLine ? 'disabled' : ''}>Send Test Alert to iPad</button>
        </div>
        <div id="par-push-feedback" class="small-note" style="margin-top:8px;"></div>
      </div>

      <div class="card par-no-print" id="par-pyq-section" style="margin-bottom:20px;">
        <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;">
          <div>
            <h2 class="section-heading" style="margin:0;">Previous 10 Years Question Papers (2016–2026) — 3D Square Shelf</h2>
            <p class="small-note" style="margin:4px 0 0;">
              Har saal (2016 se 2026 tak) ka JMI Question Paper PDF upload karein. Select ya upload karte hi <strong>PDF ka 1st page 3D square preview</strong> mein dikhega!
            </p>
          </div>
          <span class="badge badge-navy">${pyqByYear.size} / ${pyqYears.length} Uploaded</span>
        </div>

        <div class="pyq-square-grid par-pyq-grid" style="margin-bottom:18px;">
          ${pyqYears.map((yr) => {
            const pMeta = pyqByYear.get(yr);
            const isSel = yr === selectedPyqYear;
            return `
              <button type="button" class="pyq-square-card ${isSel ? 'is-selected' : ''} ${pMeta ? 'is-uploaded' : ''}" data-par-pyq-pick="${yr}">
                <div class="pyq-sq-head">
                  <strong class="pyq-sq-year">${yr}</strong>
                  <span class="badge ${pMeta ? 'badge-success' : 'badge-neutral'}">${pMeta ? 'PDF ✓' : 'Empty'}</span>
                </div>
                ${global.ARApp.buildPyq3dBookHtml(yr, pMeta, esc)}
                <div class="pyq-sq-foot small-note">${pMeta ? esc(pMeta.fileName || `JMI_${yr}.pdf`) : 'Click to upload PDF'}</div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="grid-2 card card-sky" style="align-items:center;">
          <div class="stack" style="gap:10px;">
            <div class="row-wrap" style="justify-content:space-between;">
              <label class="form-label" for="par-pyq-year" style="margin:0;">Selected Year Paper</label>
              <span class="badge badge-neutral" id="par-pyq-badge">Checking...</span>
            </div>
            <select id="par-pyq-year" class="select">
              ${pyqYears.map((yr) => `
                <option value="${yr}" ${yr === selectedPyqYear ? 'selected' : ''}>JMI Class 9 Paper — ${yr}${pyqByYear.has(yr) ? ' (PDF ✓)' : ''}</option>
              `).join('')}
            </select>
            <div id="par-pyq-info" class="small-note">Select a year above and choose a PDF file.</div>
            <div class="form-field">
              <label class="form-label" for="par-pyq-file">Choose Question Paper PDF (max 25 MB)</label>
              <input id="par-pyq-file" type="file" accept="application/pdf,.pdf" class="input" style="padding:8px;background:var(--white);">
            </div>
            <div id="par-pyq-prog-wrap" class="hidden">
              <div class="small-note" id="par-pyq-prog-text" style="margin-bottom:4px;">Uploading PDF...</div>
              <div class="progress-track"><div class="progress-fill" id="par-pyq-prog-bar" style="width:0%;"></div></div>
            </div>
            <div class="row-wrap" style="gap:8px;justify-content:space-between;">
              <div class="row-wrap" style="gap:8px;">
                <button type="button" class="btn btn-danger btn-sm" id="par-pyq-delete" disabled>Remove</button>
                <button type="button" class="btn btn-secondary btn-sm" id="par-pyq-view" disabled>Read PDF</button>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="par-pyq-upload" ${!navigator.onLine ? 'disabled' : ''}>Upload Paper PDF</button>
            </div>
          </div>

          <div class="stack" style="align-items:center;gap:8px;padding:10px;">
            <div class="small-note" style="font-weight:700;color:var(--navy-900);">Live 3D PDF First-Page Preview</div>
            <div id="par-pyq-live-3d" class="par-pyq-3d-host"></div>
          </div>
        </div>
      </div>

      <div class="card par-no-print" style="margin-bottom:20px;">
        <h2 class="section-heading">Syllabus Book Cover Photo (A4 Size)</h2>
        <p class="small-note" style="margin-top:0;">
          Change any syllabus book’s cover photo on the student shelf. Any A4 or regular image is automatically fitted to crisp A4 portrait size (210:297) without upload errors.
        </p>
        <div class="grid-2" style="align-items:start;">
          <div class="stack" style="gap:12px;">
            <div class="form-field">
              <label class="form-label" for="par-cover-sub">Select Syllabus / Subject</label>
              <select id="par-cover-sub" class="select">
                ${subjects.map((s) => `
                  <option value="${esc(s.id)}" ${s.id === (global._parentCoverSubjectId || subjects[0]?.id) ? 'selected' : ''}>
                    ${esc(s.name)}${s.coverImage ? ' (Custom Cover ✓)' : ''}
                  </option>
                `).join('')}
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="par-cover-file">Upload A4 Cover Image (JPG, PNG, WebP)</label>
              <input id="par-cover-file" type="file" accept="image/*" class="input" style="padding:8px;">
            </div>
            <div class="row-wrap" style="justify-content:space-between;">
              <button type="button" class="btn btn-secondary btn-sm" id="par-cover-reset" ${!navigator.onLine ? 'disabled' : ''}>Reset Default Cover</button>
              <button type="button" class="btn btn-primary btn-sm" id="par-cover-upload" ${!navigator.onLine ? 'disabled' : ''}>Save A4 Cover Photo</button>
            </div>
          </div>

          <div class="card card-sky" style="display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px;">
            <div class="small-note" style="font-weight:700;color:var(--navy-900);">Live A4 Cover Preview</div>
            <div id="par-cover-preview" class="par-cover-preview-box"></div>
          </div>
        </div>
      </div>

      <div class="card par-no-print">
        <h2 class="section-heading">Syllabus Weightage &amp; Question Bank</h2>
        <p class="small-note" style="margin-top:0;">Configure verified JMI chapter importance (never assumed equal) or export a full backup.</p>
        <div class="row-wrap" style="gap:10px;margin-bottom:14px;">
          <select id="par-imp-ch" class="select" style="max-width:340px;">
            ${subjects.flatMap((s) => (s.chapters || []).map((c) => `<option value="${esc(c.id)}">${esc(s.shortName || s.name)} — ${esc(c.title)} (${esc(c.examImportance || 'unverified')})</option>`)).join('')}
          </select>
          <select id="par-imp-val" class="select" style="max-width:180px;">
            <option value="unverified">Unverified</option>
            <option value="high">High (PYQ)</option>
            <option value="moderate">Moderate (PYQ)</option>
            <option value="low">Low (PYQ)</option>
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="par-imp-save" ${!navigator.onLine ? 'disabled' : ''}>Save Importance</button>
          <button type="button" class="btn btn-secondary btn-sm" id="par-export-backup">Export JSON Backup</button>
        </div>
      </div>
    `;

    container.querySelector('#par-print-report')?.addEventListener('click', () => {
      global.print();
    });

    container.querySelector('#par-banner-autofill-all')?.addEventListener('click', () => {
      const bulkBtn = container.querySelector('#par-yt-autofill-all');
      if (bulkBtn) {
        container.querySelector('#par-yt-bulk-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        bulkBtn.click();
      }
    });

    container.querySelector('#par-refresh-btn').addEventListener('click', async () => {
      await global.ARStorage.hydrateFromServer();
      renderParentDashboard(container);
    });

    container.querySelector('#par-logout-btn').addEventListener('click', async () => {
      await global.ARAuth.logout();
      global.ARApp.restartApp();
    });

    const assignChecks = [...container.querySelectorAll('[data-assign-ch]')];
    const assignCountEl = container.querySelector('#pt-assigned-count');
    const updateAssignCount = () => {
      const checked = assignChecks.filter((c) => c.checked).length;
      if (assignCountEl) assignCountEl.textContent = `${checked} / 6 selected`;
    };
    assignChecks.forEach((chk) => chk.addEventListener('change', () => {
      if (chk.checked && assignChecks.filter((c) => c.checked).length > 6) {
        chk.checked = false;
        global.ARApp.showToast('Assign up to 6 chapters for today.', 'warning');
      }
      updateAssignCount();
    }));
    container.querySelector('#pt-assigned-search')?.addEventListener('input', (ev) => {
      const q = ev.target.value.trim().toLowerCase();
      container.querySelectorAll('[data-assign-label]').forEach((lbl) => {
        lbl.hidden = q.length > 0 && !lbl.getAttribute('data-assign-label').includes(q);
      });
    });

    container.querySelector('#par-targets-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const targetChapterIds = assignChecks.filter((c) => c.checked).map((c) => c.value).slice(0, 6);
      try {
        const res = await global.ARApi.parentAction('set_targets', {
          dailyQuestionGoal: Number(container.querySelector('#pt-qgoal').value),
          dailyMinutesGoal: Number(container.querySelector('#pt-mgoal').value),
          focusNote: container.querySelector('#pt-note').value,
          targetChapterIds,
          examTotalQuestions: Number(container.querySelector('#pt-mockq').value),
          examDurationMinutes: Number(container.querySelector('#pt-mockmin').value)
        });
        if (res.settings) await global.ARStorage.saveSettings(res.settings);
        global.ARApp.showToast('Daily targets & assigned chapters saved for Ali Raja!', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not update targets.', 'danger');
      }
    });

    container.querySelector('#par-reset-pw-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const newPassword = container.querySelector('#par-stu-pw').value;
      try {
        await global.ARApi.parentAction('reset_student_password', { newPassword, revokeSessions: true });
        global.ARApp.showToast('Student password reset securely!', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Password reset failed.', 'danger');
      }
    });

    container.querySelectorAll('[data-revoke-sess]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await global.ARApi.parentAction('revoke_session', { sessionId: btn.getAttribute('data-revoke-sess') });
        global.ARApp.showToast('Student session revoked.', 'success');
        renderParentDashboard(container);
      });
    });

    function encodeBytesToBase64(uint8Arr) {
      let binary = '';
      const sliceSize = 8192;
      for (let i = 0; i < uint8Arr.length; i += sliceSize) {
        const slice = uint8Arr.subarray(i, i + sliceSize);
        binary += String.fromCharCode.apply(null, slice);
      }
      return btoa(binary);
    }

    const mediaChapterSelect = container.querySelector('#par-media-ch');
    function syncMediaEditorForChapter(chId) {
      global._parentMediaChapterId = chId;
      const ch = allChapterEntries.find((c) => c.id === chId) || {};
      const noteInput = container.querySelector('#par-ch-note');
      if (noteInput) noteInput.value = ch.parentNote || '';
      const pregenBtn = container.querySelector('#par-pregen-ch');
      const pregenStatus = container.querySelector('#par-pregen-status');
      if (pregenStatus) pregenStatus.textContent = '';
      if (pregenBtn) pregenBtn.disabled = !(ch.ncertPdf && ch.ncertPdf.uploadId && navigator.onLine);
      const vids = Array.isArray(ch.youtubeVideos) ? ch.youtubeVideos.slice(0, 3) : [];
      const countBadge = container.querySelector('#par-vid-count-badge');
      if (countBadge) countBadge.textContent = `${vids.length} / 3`;
      [0, 1, 2].forEach((slot) => {
        const titleEl = container.querySelector(`#par-yt-title-${slot}`);
        const urlEl = container.querySelector(`#par-yt-url-${slot}`);
        if (titleEl) titleEl.value = vids[slot]?.title || '';
        if (urlEl) urlEl.value = vids[slot]?.url || '';
      });

      const pdfBadge = container.querySelector('#par-pdf-status-badge');
      const pdfInfo = container.querySelector('#par-pdf-current-info');
      const pdfDelBtn = container.querySelector('#par-pdf-delete');
      if (ch.ncertPdf && ch.ncertPdf.uploadId) {
        const sizeMb = (Number(ch.ncertPdf.fileSize || 0) / (1024 * 1024)).toFixed(2);
        if (pdfBadge) {
          pdfBadge.className = 'badge badge-success';
          pdfBadge.textContent = 'PDF Uploaded';
        }
        if (pdfInfo) {
          pdfInfo.innerHTML = `<strong>${esc(ch.ncertPdf.fileName)}</strong> (${sizeMb} MB) • Uploaded ${ch.ncertPdf.uploadedAt ? new Date(ch.ncertPdf.uploadedAt).toLocaleString() : ''}`;
        }
        if (pdfDelBtn) pdfDelBtn.disabled = !navigator.onLine;
      } else {
        if (pdfBadge) {
          pdfBadge.className = 'badge badge-neutral';
          pdfBadge.textContent = 'No PDF';
        }
        if (pdfInfo) pdfInfo.textContent = 'No NCERT PDF uploaded for this chapter yet.';
        if (pdfDelBtn) pdfDelBtn.disabled = true;
      }
    }

    if (mediaChapterSelect) {
      syncMediaEditorForChapter(mediaChapterSelect.value);
      mediaChapterSelect.addEventListener('change', () => syncMediaEditorForChapter(mediaChapterSelect.value));
    }

    container.querySelector('#par-ch-note-save')?.addEventListener('click', async () => {
      const chapterId = mediaChapterSelect?.value;
      const parentNote = container.querySelector('#par-ch-note')?.value.trim() || '';
      if (!chapterId) return;
      try {
        await global.ARApi.parentAction('update_chapter_meta', { chapterId, parentNote });
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast('Parent guidance note saved!', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not save chapter note.', 'danger');
      }
    });

    container.querySelector('#par-pregen-ch')?.addEventListener('click', async () => {
      const chapterId = mediaChapterSelect?.value;
      if (!chapterId) return;
      const btn = container.querySelector('#par-pregen-ch');
      const statusEl = container.querySelector('#par-pregen-status');
      btn.disabled = true;
      if (statusEl) statusEl.textContent = 'Generating AI Notes from NCERT PDF...';
      try {
        await global.ARApi.aiRequest({ action: 'notes', chapterId });
        if (statusEl) statusEl.textContent = 'Notes ready ✓ Now generating 25+ NCERT Vocabulary words...';
        await global.ARApi.aiRequest({ action: 'vocabulary', chapterId });
        await global.ARStorage.hydrateFromServer();
        if (statusEl) statusEl.textContent = 'AI Notes & 25+ Vocabulary pre-generated and saved ✓';
        global.ARApp.showToast('Chapter AI Notes & Vocabulary pre-generated!', 'success');
      } catch (err) {
        if (statusEl) statusEl.textContent = `Failed: ${err.message || 'Could not pre-generate.'}`;
        global.ARApp.showToast(err.message || 'Pre-generation failed.', 'danger');
      } finally {
        btn.disabled = !navigator.onLine;
      }
    });

    let activeChkFilter = 'all';
    const applyChecklistFilters = () => {
      const q = (container.querySelector('#par-chk-search')?.value || '').trim().toLowerCase();
      container.querySelectorAll('[data-chk-row]').forEach((row) => {
        const hasPdf = row.getAttribute('data-has-pdf') === 'true';
        const hasVid = row.getAttribute('data-has-vid') === 'true';
        const textMatch = !q || (row.getAttribute('data-chk-text') || '').includes(q);
        let filterMatch = true;
        if (activeChkFilter === 'missing-pdf') filterMatch = !hasPdf;
        else if (activeChkFilter === 'missing-video') filterMatch = !hasVid;
        else if (activeChkFilter === 'ready') filterMatch = hasPdf && hasVid;
        row.hidden = !(textMatch && filterMatch);
      });
    };
    container.querySelector('#par-chk-search')?.addEventListener('input', applyChecklistFilters);
    container.querySelectorAll('[data-chk-filter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeChkFilter = chip.getAttribute('data-chk-filter') || 'all';
        container.querySelectorAll('[data-chk-filter]').forEach((b) => b.classList.toggle('active', b === chip));
        applyChecklistFilters();
      });
    });
    container.querySelectorAll('[data-jump-media]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chId = btn.getAttribute('data-jump-media');
        if (mediaChapterSelect && chId) {
          mediaChapterSelect.value = chId;
          syncMediaEditorForChapter(chId);
          container.querySelector('#par-media-manager')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });

    container.querySelector('#par-yt-autofill-one')?.addEventListener('click', async () => {
      const chapterId = mediaChapterSelect?.value;
      if (!chapterId) return;
      const btn = container.querySelector('#par-yt-autofill-one');
      btn.disabled = true;
      btn.textContent = 'Finding top 3 JMI/AMU 1-Shot videos...';
      try {
        const res = await global.ARApi.parentAction('autofill_chapter_videos', { chapterId, save: true });
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast(`Added ${(res.videos || []).length} best 1-Shot video(s)! Aap kisi ko bhi edit kar sakte hain.`, 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not auto-find YouTube videos.', 'danger');
        btn.disabled = !navigator.onLine;
        btn.textContent = 'Auto-Find Best 3 JMI/AMU 1-Shot Videos';
      }
    });

    container.querySelector('#par-yt-autofill-all')?.addEventListener('click', async () => {
      const targetChapters = allChapterEntries.filter((c) => !Array.isArray(c.youtubeVideos) || c.youtubeVideos.length < 3);
      if (targetChapters.length === 0) {
        global.ARApp.showToast('All 110 chapters already have 3 videos!', 'success');
        return;
      }
      const startBtn = container.querySelector('#par-yt-autofill-all');
      const wrap = container.querySelector('#par-yt-bulk-wrap');
      const txt = container.querySelector('#par-yt-bulk-text');
      const bar = container.querySelector('#par-yt-bulk-bar');
      const stopBtn = container.querySelector('#par-yt-bulk-stop');
      let stopRequested = false;

      if (startBtn) startBtn.disabled = true;
      wrap?.classList.remove('hidden');
      stopBtn?.addEventListener('click', () => {
        stopRequested = true;
        if (txt) txt.textContent = 'Stopping after current batch...';
      }, { once: true });

      let processed = 0;
      let updatedChapters = 0;
      try {
        for (let i = 0; i < targetChapters.length; i += 3) {
          if (stopRequested) break;
          const batch = targetChapters.slice(i, i + 3);
          if (txt) {
            txt.textContent = `Finding JMI/AMU 1-Shot videos: ${processed}/${targetChapters.length} (${batch[0].title})...`;
          }
          const res = await global.ARApi.parentAction('autofill_batch_videos', {
            chapterIds: batch.map((c) => c.id)
          });
          processed += batch.length;
          updatedChapters += Number(res.updatedCount || 0);
          if (bar) bar.style.width = `${Math.round((processed / targetChapters.length) * 100)}%`;
        }
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast(`Auto-filled best 1-Shot videos for ${updatedChapters} chapter(s)!`, updatedChapters > 0 ? 'success' : 'warning');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Auto-fill paused due to network error.', 'danger');
        if (startBtn) startBtn.disabled = !navigator.onLine;
      }
    });

    container.querySelector('#par-videos-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const chapterId = mediaChapterSelect?.value;
      if (!chapterId) return;
      const videos = [0, 1, 2].map((slot) => ({
        title: container.querySelector(`#par-yt-title-${slot}`)?.value.trim() || '',
        url: container.querySelector(`#par-yt-url-${slot}`)?.value.trim() || ''
      })).filter((v) => v.url);

      try {
        await global.ARApi.parentAction('set_chapter_videos', { chapterId, videos });
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast(`Saved ${videos.length} video(s) for chapter!`, 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not save chapter videos.', 'danger');
      }
    });

    container.querySelector('#par-yt-clear')?.addEventListener('click', async () => {
      const chapterId = mediaChapterSelect?.value;
      if (!chapterId) return;
      try {
        await global.ARApi.parentAction('set_chapter_videos', { chapterId, videos: [] });
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast('Chapter videos cleared.', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not clear videos.', 'danger');
      }
    });

    async function uploadSingleChapterPdf(chapterId, file, onProgress = () => {}) {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const chunkSize = 1500 * 1024; // 1.5 MB per chunk -> ~2 MB base64 JSON
      const totalChunks = Math.max(1, Math.ceil(bytes.length / chunkSize));
      const uploadId = `pdf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

      for (let idx = 0; idx < totalChunks; idx++) {
        const start = idx * chunkSize;
        const end = Math.min(bytes.length, start + chunkSize);
        const chunkBytes = bytes.subarray(start, end);
        const dataBase64 = encodeBytesToBase64(chunkBytes);
        onProgress(idx + 1, totalChunks);

        await global.ARApi.parentAction('upload_chapter_pdf_chunk', {
          chapterId,
          uploadId,
          fileName: file.name,
          fileSize: file.size,
          chunkIndex: idx,
          totalChunks,
          dataBase64
        });
      }
      await global.ARStorage.deleteChapterPdf(chapterId);
    }

    container.querySelector('#par-pdf-upload')?.addEventListener('click', async () => {
      const chapterId = mediaChapterSelect?.value;
      const fileInput = container.querySelector('#par-pdf-file');
      const file = fileInput?.files?.[0];
      if (!chapterId || !file) {
        global.ARApp.showToast('Choose a PDF file first.', 'warning');
        return;
      }
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
        global.ARApp.showToast('Please select a valid .pdf file.', 'warning');
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        global.ARApp.showToast('PDF size must be 25 MB or less.', 'warning');
        return;
      }

      const uploadBtn = container.querySelector('#par-pdf-upload');
      const progWrap = container.querySelector('#par-pdf-progress-wrap');
      const progText = container.querySelector('#par-pdf-progress-text');
      const progBar = container.querySelector('#par-pdf-progress-bar');

      uploadBtn.disabled = true;
      progWrap?.classList.remove('hidden');

      try {
        await uploadSingleChapterPdf(chapterId, file, (done, total) => {
          if (progText) progText.textContent = `Uploading part ${done} of ${total}...`;
          if (progBar) progBar.style.width = `${Math.round((done / total) * 100)}%`;
        });
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast('NCERT Chapter PDF uploaded!', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'PDF upload failed.', 'danger');
        uploadBtn.disabled = false;
      }
    });

    const bulkSubSelect = container.querySelector('#par-bulk-pdf-sub');
    const bulkFilesInput = container.querySelector('#par-pdf-bulk-files');
    const bulkPreviewBox = container.querySelector('#par-pdf-bulk-preview');
    let bulkSelectedFiles = [];

    function extractOrderHint(fileName) {
      const base = String(fileName || '').replace(/\.pdf$/i, '');
      const ncertCode = base.match(/(?:^|[^\d])(?:1|2|3|4|5|6|7|8)(\d{2})(?:[^\d]|$)/);
      if (ncertCode) return Number(ncertCode[1]);
      const chMatch = base.match(/(?:ch(?:apter)?[\s_-]*|^)(\d{1,2})/i);
      if (chMatch) return Number(chMatch[1]);
      const anyNum = base.match(/(\d{1,2})/);
      return anyNum ? Number(anyNum[1]) : null;
    }

    function autoMatchChapterForFile(file, subChapters, idx) {
      if (!subChapters.length) return '';
      const baseLower = file.name.replace(/\.pdf$/i, '').toLowerCase();
      // 1. Word match with chapter title
      let bestWordScore = 0;
      let bestWordCh = null;
      for (const ch of subChapters) {
        const words = ch.title.replace(/^Chapter\s+\d+\s*:\s*/i, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
        const hits = words.filter((w) => baseLower.includes(w)).length;
        if (hits > bestWordScore) {
          bestWordScore = hits;
          bestWordCh = ch;
        }
      }
      if (bestWordCh && bestWordScore >= 1) return bestWordCh.id;

      // 2. Chapter order number match (e.g. hesc103.pdf -> order 3, ch05.pdf -> order 5)
      const hintNum = extractOrderHint(file.name);
      if (hintNum && hintNum >= 1 && hintNum <= subChapters.length) {
        return subChapters[hintNum - 1].id;
      }
      return subChapters[Math.min(idx, subChapters.length - 1)].id;
    }

    function renderBulkPreview() {
      if (!bulkPreviewBox) return;
      if (bulkSelectedFiles.length === 0) {
        bulkPreviewBox.classList.add('hidden');
        bulkPreviewBox.innerHTML = '';
        return;
      }
      const subId = bulkSubSelect?.value;
      const sub = subjects.find((s) => s.id === subId) || subjects[0];
      const subChapters = sub?.chapters || [];

      bulkPreviewBox.classList.remove('hidden');
      bulkPreviewBox.innerHTML = `
        <div class="checklist-table-wrap" style="background:var(--white);max-height:240px;">
          <table class="data-table">
            <thead><tr><th>Selected PDF File</th><th>Matched Chapter</th></tr></thead>
            <tbody>
              ${bulkSelectedFiles.map((f, idx) => {
                const matchedId = autoMatchChapterForFile(f, subChapters, idx);
                return `
                  <tr>
                    <td>
                      <strong>${esc(f.name)}</strong>
                      <div class="small-note">${(f.size / (1024 * 1024)).toFixed(2)} MB</div>
                    </td>
                    <td>
                      <select class="select" data-bulk-map-idx="${idx}" style="font-size:0.84rem;padding:6px 8px;">
                        ${allChapterEntries.map((c) => `
                          <option value="${esc(c.id)}" ${c.id === matchedId ? 'selected' : ''}>${esc(c.subjectName)} — ${esc(c.title)}</option>
                        `).join('')}
                      </select>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="row-wrap" style="justify-content:flex-end;">
          <button type="button" class="btn btn-primary btn-sm" id="par-pdf-bulk-start" ${!navigator.onLine ? 'disabled' : ''}>
            Upload All ${bulkSelectedFiles.length} PDF(s)
          </button>
        </div>
      `;

      bulkPreviewBox.querySelector('#par-pdf-bulk-start')?.addEventListener('click', async () => {
        const startBtn = bulkPreviewBox.querySelector('#par-pdf-bulk-start');
        const pWrap = container.querySelector('#par-pdf-bulk-prog-wrap');
        const pText = container.querySelector('#par-pdf-bulk-prog-text');
        const pBar = container.querySelector('#par-pdf-bulk-prog-bar');
        startBtn.disabled = true;
        pWrap?.classList.remove('hidden');

        const pairs = bulkSelectedFiles.map((file, idx) => ({
          file,
          chapterId: bulkPreviewBox.querySelector(`[data-bulk-map-idx="${idx}"]`)?.value || ''
        })).filter((p) => p.chapterId && (/\.pdf$/i.test(p.file.name) || p.file.type === 'application/pdf') && p.file.size <= 25 * 1024 * 1024);

        let uploaded = 0;
        try {
          for (const pair of pairs) {
            await uploadSingleChapterPdf(pair.chapterId, pair.file, (done, total) => {
              if (pText) pText.textContent = `Uploading ${uploaded + 1}/${pairs.length}: ${pair.file.name} (${done}/${total})...`;
            });
            uploaded += 1;
            if (pBar) pBar.style.width = `${Math.round((uploaded / pairs.length) * 100)}%`;
          }
          await global.ARStorage.hydrateFromServer();
          global.ARApp.showToast(`Uploaded ${uploaded} chapter PDF(s) successfully!`, 'success');
          renderParentDashboard(container);
        } catch (err) {
          global.ARApp.showToast(err.message || `Uploaded ${uploaded} PDFs before error.`, 'danger');
          startBtn.disabled = !navigator.onLine;
        }
      });
    }

    bulkFilesInput?.addEventListener('change', () => {
      bulkSelectedFiles = [...(bulkFilesInput.files || [])]
        .filter((f) => (/\.pdf$/i.test(f.name) || f.type === 'application/pdf'))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      renderBulkPreview();
    });
    bulkSubSelect?.addEventListener('change', renderBulkPreview);

    container.querySelector('#par-pdf-delete')?.addEventListener('click', async () => {
      const chapterId = mediaChapterSelect?.value;
      if (!chapterId) return;
      const ok = await global.ARApp.confirmDialog('Remove NCERT PDF?', 'Delete the uploaded NCERT PDF for this chapter?', 'Remove');
      if (!ok) return;
      try {
        await global.ARApi.parentAction('delete_chapter_pdf', { chapterId });
        await global.ARStorage.deleteChapterPdf(chapterId);
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast('NCERT PDF removed.', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not remove PDF.', 'danger');
      }
    });

    container.querySelector('#par-gemini-add-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const label = container.querySelector('#par-gem-label')?.value.trim() || '';
      const keysText = container.querySelector('#par-gem-keys')?.value.trim() || '';
      try {
        const res = await global.ARApi.parentAction('add_gemini_keys', { label, keysText });
        global.ARApp.showToast(`Added ${res.addedCount || 0} Gemini API key(s)!`, 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not add Gemini API key(s).', 'danger');
      }
    });

    function bindRemoveGeminiKeyButtons() {
      container.querySelectorAll('[data-rem-gkey]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await global.ARApi.parentAction('remove_gemini_key', { keyId: btn.getAttribute('data-rem-gkey') });
            global.ARApp.showToast('Gemini API key removed.', 'success');
            renderParentDashboard(container);
          } catch (err) {
            global.ARApp.showToast(err.message || 'Could not remove key.', 'danger');
          }
        });
      });
    }
    bindRemoveGeminiKeyButtons();

    container.querySelector('#par-gem-reset-cd')?.addEventListener('click', async () => {
      try {
        await global.ARApi.parentAction('reset_gemini_cooldowns', {});
        global.ARApp.showToast('All Gemini key cooldowns reset.', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not reset cooldowns.', 'danger');
      }
    });

    container.querySelector('#par-gem-test-all')?.addEventListener('click', async () => {
      const btn = container.querySelector('#par-gem-test-all');
      const box = container.querySelector('#par-gem-test-results');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Testing Keys Live...';
      }
      if (box) {
        box.classList.remove('hidden');
        box.innerHTML = '<div class="notice-banner is-info">Testing saved Gemini API keys (in small batches)...</div>';
      }
      try {
        const res = await global.ARApi.parentAction('test_gemini_keys', {});
        const list = Array.isArray(res.results) ? res.results : [];
        if (Array.isArray(res.geminiKeys)) {
          const listEl = container.querySelector('#par-gem-keys-list');
          const badgeEl = container.querySelector('#par-gem-active-badge');
          if (listEl) {
            listEl.innerHTML = buildGeminiKeysListHtml(res.geminiKeys, esc);
            bindRemoveGeminiKeyButtons();
          }
          if (badgeEl) {
            badgeEl.textContent = `${res.geminiKeys.filter((k) => k.status !== 'rate_limited').length} Active / ${res.geminiKeys.length} Saved${serverMeta.envGeminiKeyConfigured ? ' + Env' : ''}`;
          }
        }
        if (box) {
          box.innerHTML = `
            <div class="card card-compact card-sky">
              <div style="font-weight:700;color:var(--navy-900);margin-bottom:8px;">
                Live API Health Check: ${res.healthyCount || 0} / ${res.totalTested || list.length} Keys Healthy
              </div>
              <div class="stack" style="gap:6px;">
                ${list.map((r) => `
                  <div class="row-wrap" style="justify-content:space-between;gap:8px;padding:6px 8px;background:var(--white);border-radius:6px;border:1px solid var(--border-light);">
                    <div><strong>${esc(r.label)}</strong> <code>${esc(r.maskedKey)}</code></div>
                    <span class="badge ${r.ok ? 'badge-success' : (r.transientError ? 'badge-warning' : 'badge-danger')}">${r.ok ? 'Healthy ✓' : esc((r.error || 'Error').slice(0, 60))}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }
        global.ARApp.showToast(`Tested ${res.totalTested || list.length} keys: ${res.healthyCount || 0} healthy!`, (res.healthyCount || 0) > 0 ? 'success' : 'warning');
      } catch (err) {
        if (box) box.innerHTML = `<div class="notice-banner is-warning">${esc(err.message || 'Could not test keys.')}</div>`;
        global.ARApp.showToast(err.message || 'Key test failed.', 'danger');
      } finally {
        if (btn) {
          btn.disabled = !navigator.onLine;
          btn.textContent = 'Test All Keys Live';
        }
      }
    });

    (async () => {
      const badgeEl = container.querySelector('#par-push-devices-badge');
      const tickBtn = container.querySelector('#par-push-tick');
      const testBtn = container.querySelector('#par-push-test');
      const feedbackEl = container.querySelector('#par-push-feedback');
      if (navigator.onLine && badgeEl) {
        try {
          const st = await global.ARApi.getPushStatus();
          const cnt = Number(st?.subscribedDevices) || 0;
          badgeEl.className = `badge ${cnt > 0 ? 'badge-success' : 'badge-warning'}`;
          badgeEl.textContent = cnt > 0 ? `${cnt} iPad / Device Subscribed` : 'No Device Subscribed Yet';
        } catch (_err) {
          badgeEl.textContent = 'Status Unavailable';
        }
      }
      tickBtn?.addEventListener('click', async () => {
        tickBtn.disabled = true;
        try {
          const res = await global.ARApi.triggerPushTick();
          if (feedbackEl) {
            feedbackEl.textContent = res.sent > 0
              ? `Sent reminder for slot "${res.slot}" (stage ${(res.stage || 0) + 1}) to ${res.sent} device(s).`
              : `Checked timetable (${res.slot || 'off-hours'}): ${res.skipped || 'no alert needed right now'}.`;
          }
          global.ARApp.showToast(res.sent > 0 ? 'Reminder sent to Ali’s iPad!' : `Checked: ${res.skipped || 'No reminder needed'}`, res.sent > 0 ? 'success' : 'info');
        } catch (err) {
          global.ARApp.showToast(err.message || 'Could not run timetable push check.', 'danger');
        } finally {
          tickBtn.disabled = !navigator.onLine;
        }
      });
      testBtn?.addEventListener('click', async () => {
        testBtn.disabled = true;
        try {
          const res = await global.ARApi.sendTestPush();
          if (feedbackEl) feedbackEl.textContent = `Test alert delivered to ${res.sent || 0} device(s).`;
          global.ARApp.showToast(`Test alert sent to ${res.sent || 0} device(s)!`, 'success');
        } catch (err) {
          if (feedbackEl) feedbackEl.textContent = err.message || 'Could not send test alert.';
          global.ARApp.showToast(err.message || 'Test alert failed.', 'warning');
        } finally {
          testBtn.disabled = !navigator.onLine;
        }
      });
    })();

    async function processImageToA4DataUrl(file) {
      const targetW = 700;
      const targetH = 990; // Exact 210:297 A4 portrait ratio
      let imgSource;
      let objectUrl = null;
      if (typeof global.createImageBitmap === 'function') {
        imgSource = await global.createImageBitmap(file);
      } else {
        objectUrl = URL.createObjectURL(file);
        imgSource = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('Could not decode selected image.'));
          img.src = objectUrl;
        });
      }

      try {
        const srcW = imgSource.width || imgSource.naturalWidth;
        const srcH = imgSource.height || imgSource.naturalHeight;
        if (!srcW || !srcH) throw new Error('Invalid image dimensions.');

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);

        // Cover crop cleanly preserving aspect ratio (1:1 edge-to-edge for A4 photos)
        const scale = Math.max(targetW / srcW, targetH / srcH);
        const drawW = srcW * scale;
        const drawH = srcH * scale;
        const dx = (targetW - drawW) / 2;
        const dy = (targetH - drawH) / 2;
        ctx.drawImage(imgSource, dx, dy, drawW, drawH);

        let dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        if (dataUrl.length > 650 * 1024) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
        return dataUrl;
      } finally {
        if (imgSource && typeof imgSource.close === 'function') imgSource.close();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }
    }

    const pyqYearSelect = container.querySelector('#par-pyq-year');
    const pyqLive3dHost = container.querySelector('#par-pyq-live-3d');
    const pyqFileInput = container.querySelector('#par-pyq-file');
    let pendingPyqPreviewUrl = null;
    let pendingPyqBlobUrl = null;

    function syncPyqEditor(yearVal) {
      const yr = Number(yearVal);
      global._parentPyqYear = yr;
      const meta = pyqByYear.get(yr) || null;
      const badgeEl = container.querySelector('#par-pyq-badge');
      const infoEl = container.querySelector('#par-pyq-info');
      const delBtn = container.querySelector('#par-pyq-delete');
      const viewBtn = container.querySelector('#par-pyq-view');

      container.querySelectorAll('[data-par-pyq-pick]').forEach((btn) => {
        btn.classList.toggle('is-selected', Number(btn.getAttribute('data-par-pyq-pick')) === yr);
      });

      if (meta && meta.uploadId) {
        const sizeMb = (Number(meta.fileSize || 0) / (1024 * 1024)).toFixed(2);
        if (badgeEl) {
          badgeEl.className = 'badge badge-success';
          badgeEl.textContent = `${yr} PDF ✓`;
        }
        if (infoEl) infoEl.innerHTML = `<strong>${esc(meta.fileName)}</strong> (${sizeMb} MB) • Uploaded ${meta.uploadedAt ? new Date(meta.uploadedAt).toLocaleDateString() : ''}`;
        if (delBtn) delBtn.disabled = !navigator.onLine;
        if (viewBtn) viewBtn.disabled = false;
      } else {
        if (badgeEl) {
          badgeEl.className = 'badge badge-neutral';
          badgeEl.textContent = 'Not Uploaded';
        }
        if (infoEl) infoEl.textContent = `No Question Paper uploaded for JMI ${yr} yet.`;
        if (delBtn) delBtn.disabled = true;
        if (viewBtn) viewBtn.disabled = true;
      }

      if (pyqLive3dHost) {
        pyqLive3dHost.innerHTML = global.ARApp.buildPyq3dBookHtml(yr, meta, esc);
      }
    }

    if (pyqYearSelect) {
      syncPyqEditor(pyqYearSelect.value);
      pyqYearSelect.addEventListener('change', () => {
        pendingPyqPreviewUrl = null;
        if (pendingPyqBlobUrl) {
          try { URL.revokeObjectURL(pendingPyqBlobUrl); } catch (_e) {}
          pendingPyqBlobUrl = null;
        }
        syncPyqEditor(pyqYearSelect.value);
      });
    }

    container.querySelectorAll('[data-par-pyq-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const yr = btn.getAttribute('data-par-pyq-pick');
        if (pyqYearSelect && yr) {
          pyqYearSelect.value = yr;
          syncPyqEditor(yr);
        }
      });
    });

    pyqFileInput?.addEventListener('change', async () => {
      const file = pyqFileInput.files?.[0];
      const yr = Number(pyqYearSelect?.value || 2026);
      if (!file || !pyqLive3dHost) return;
      pendingPyqPreviewUrl = null;
      if (pendingPyqBlobUrl) {
        try { URL.revokeObjectURL(pendingPyqBlobUrl); } catch (_e) {}
        pendingPyqBlobUrl = null;
      }
      if (file.size <= 25 * 1024 * 1024) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          pendingPyqBlobUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
          pyqLive3dHost.innerHTML = global.ARApp.buildPyq3dBookHtml(yr, { liveBlobPdfUrl: pendingPyqBlobUrl }, esc);
          const renderedUrl = await global.ARApp.renderPdfFirstPagePreview(bytes);
          if (renderedUrl) {
            pendingPyqPreviewUrl = renderedUrl;
            pyqLive3dHost.innerHTML = global.ARApp.buildPyq3dBookHtml(yr, { livePreviewUrl: renderedUrl }, esc);
          }
        } catch (_err) {}
      }
    });

    container.querySelector('#par-pyq-view')?.addEventListener('click', () => {
      const yr = Number(pyqYearSelect?.value);
      const meta = pyqByYear.get(yr);
      if (meta) global.ARApp.openPyqPdfReaderDialog(yr, meta);
    });

    container.querySelector('#par-pyq-upload')?.addEventListener('click', async () => {
      const yr = Number(pyqYearSelect?.value);
      const file = pyqFileInput?.files?.[0];
      if (!yr || !file) {
        global.ARApp.showToast('Choose a Question Paper PDF first.', 'warning');
        return;
      }
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
        global.ARApp.showToast('Please choose a valid .pdf file.', 'warning');
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        global.ARApp.showToast('PDF size must be 25 MB or less.', 'warning');
        return;
      }

      const upBtn = container.querySelector('#par-pyq-upload');
      const progWrap = container.querySelector('#par-pyq-prog-wrap');
      const progText = container.querySelector('#par-pyq-prog-text');
      const progBar = container.querySelector('#par-pyq-prog-bar');
      upBtn.disabled = true;
      progWrap?.classList.remove('hidden');

      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!pendingPyqPreviewUrl) {
          if (progText) progText.textContent = 'Rendering 3D First Page preview...';
          pendingPyqPreviewUrl = await global.ARApp.renderPdfFirstPagePreview(bytes);
        }
        const chunkSize = 1500 * 1024;
        const totalChunks = Math.max(1, Math.ceil(bytes.length / chunkSize));
        const uploadId = `pyq_${yr}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

        for (let idx = 0; idx < totalChunks; idx++) {
          const start = idx * chunkSize;
          const end = Math.min(bytes.length, start + chunkSize);
          const dataBase64 = encodeBytesToBase64(bytes.subarray(start, end));
          if (progText) progText.textContent = `Uploading JMI ${yr} Paper: part ${idx + 1}/${totalChunks}...`;
          if (progBar) progBar.style.width = `${Math.round(((idx + 1) / totalChunks) * 100)}%`;

          await global.ARApi.parentAction('upload_pyq_pdf_chunk', {
            year: yr,
            uploadId,
            fileName: file.name,
            fileSize: file.size,
            chunkIndex: idx,
            totalChunks,
            dataBase64,
            ...(idx === totalChunks - 1 && pendingPyqPreviewUrl ? { coverPreviewDataUrl: pendingPyqPreviewUrl } : {})
          });
        }

        await global.ARStorage.deletePyqPdf(yr);
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast(`JMI ${yr} Question Paper uploaded with 3D cover!`, 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not upload PYQ PDF.', 'danger');
        upBtn.disabled = !navigator.onLine;
      }
    });

    container.querySelector('#par-pyq-delete')?.addEventListener('click', async () => {
      const yr = Number(pyqYearSelect?.value);
      const ok = await global.ARApp.confirmDialog(`Remove JMI ${yr} Paper?`, `Delete uploaded Question Paper PDF for ${yr}?`, 'Remove');
      if (!ok) return;
      try {
        await global.ARApi.parentAction('delete_pyq_pdf', { year: yr });
        await global.ARStorage.deletePyqPdf(yr);
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast(`Removed JMI ${yr} Paper PDF.`, 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not remove PYQ PDF.', 'danger');
      }
    });

    const coverSubSelect = container.querySelector('#par-cover-sub');
    const coverPreviewEl = container.querySelector('#par-cover-preview');
    const coverResetBtn = container.querySelector('#par-cover-reset');

    function syncCoverPreview(subId) {
      global._parentCoverSubjectId = subId;
      const sub = subjects.find((s) => s.id === subId);
      if (!coverPreviewEl || !sub) return;
      if (sub.coverImage) {
        coverPreviewEl.innerHTML = `<img src="${esc(sub.coverImage)}" alt="${esc(sub.name)} A4 cover" class="par-cover-preview-img">`;
        if (coverResetBtn) coverResetBtn.disabled = !navigator.onLine;
      } else {
        coverPreviewEl.innerHTML = `<div class="par-cover-preview-empty">${esc(sub.shortName || sub.name)}<br><span>Default Book Cover</span></div>`;
        if (coverResetBtn) coverResetBtn.disabled = true;
      }
    }

    if (coverSubSelect) {
      syncCoverPreview(coverSubSelect.value);
      coverSubSelect.addEventListener('change', () => syncCoverPreview(coverSubSelect.value));
    }

    container.querySelector('#par-cover-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !coverPreviewEl) return;
      try {
        const previewDataUrl = await processImageToA4DataUrl(file);
        coverPreviewEl.innerHTML = `<img src="${previewDataUrl}" alt="A4 cover preview" class="par-cover-preview-img">`;
      } catch (_err) {}
    });

    container.querySelector('#par-cover-upload')?.addEventListener('click', async () => {
      const subjectId = coverSubSelect?.value;
      const file = container.querySelector('#par-cover-file')?.files?.[0];
      if (!subjectId || !file) {
        global.ARApp.showToast('Please select an image first.', 'warning');
        return;
      }
      if (!file.type.startsWith('image/')) {
        global.ARApp.showToast('Please choose a valid image file (JPG, PNG, WebP).', 'warning');
        return;
      }
      const btn = container.querySelector('#par-cover-upload');
      btn.disabled = true;
      btn.textContent = 'Processing A4 Cover...';
      try {
        const coverImage = await processImageToA4DataUrl(file);
        await global.ARApi.parentAction('set_subject_cover', { subjectId, coverImage });
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast('A4 Syllabus cover updated!', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not upload cover photo.', 'danger');
        btn.disabled = false;
        btn.textContent = 'Save A4 Cover Photo';
      }
    });

    container.querySelector('#par-cover-reset')?.addEventListener('click', async () => {
      const subjectId = coverSubSelect?.value;
      if (!subjectId) return;
      try {
        await global.ARApi.parentAction('reset_subject_cover', { subjectId });
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast('Reverted to default book cover.', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not reset cover.', 'danger');
      }
    });

    container.querySelector('#par-imp-save')?.addEventListener('click', async () => {
      const chapterId = container.querySelector('#par-imp-ch').value;
      const examImportance = container.querySelector('#par-imp-val').value;
      try {
        await global.ARApi.parentAction('update_chapter_meta', { chapterId, examImportance });
        await global.ARStorage.hydrateFromServer();
        global.ARApp.showToast('Chapter importance updated!', 'success');
        renderParentDashboard(container);
      } catch (err) {
        global.ARApp.showToast(err.message || 'Could not update chapter importance.', 'danger');
      }
    });

    container.querySelector('#par-export-backup')?.addEventListener('click', async () => {
      const backup = await global.ARStorage.exportFullBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ali-raja-backup-${global.ARStorage.todayKey()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      global.ARApp.showToast('Full JSON backup downloaded.', 'success');
    });
  }

  global.ARParent = { renderParentDashboard };
})(window);
