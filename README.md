# ALI RAJA | JMI Class 9 Entrance Preparation 2027

A responsive, offline-capable Progressive Web Application (PWA) built with HTML5, CSS3, Vanilla JavaScript, IndexedDB, Web App Manifest, and Service Worker for Jamia Millia Islamia (JMI) Class 9 Entrance Examination 2027 preparation.

---

## 1. Master Reference Syllabus (10 Independent Sections, 110 Chapters/Topics)

Preserved verbatim from the **Meer Academic Press JMI and AMU Entrance Guide 2027–28** without merging Old NCERT and New NCERT:

1. **Mathematics - Old NCERT** (16 chapters)
2. **Mathematics - Ganita Prakash New NCERT** (14 chapters)
3. **Science - Old NCERT** (13 chapters)
4. **Science - Curiosity New NCERT** (13 chapters)
5. **English Grammar** (15 topics)
6. **History - Our Pasts III** (8 chapters)
7. **Geography - Resources and Development** (6 chapters)
8. **Civics - Social and Political Life III** (8 chapters)
9. **Exploring Society New NCERT** (7 chapters)
10. **Supplementary Notes - English and Science** (10 topics)

Every single one of the **110 chapters/topics** has a dedicated Chapter Page with **5 tabs**:
- **Notes** (book notes + page reference + personal saved notes)
- **Important Concepts**
- **MCQ Practice** (with difficulty filter, instant explanations, and retry)
- **Chapter Test** (scored chapter assessment with performance history)
- **Revision** (chapter completion checklist + pending mistakes + revised toggle)

> **Syllabus & Exam Frequency Notice:** The supplied book contents serve as the reference syllabus for this application and are not proof of the official JMI 2027 syllabus. Exam importance/frequency is marked `Unverified` by default and should be updated by the Administrator based on verified previous-year papers or official JMI notifications.

---

## 2. Project Structure

```text
/
├── index.html
├── manifest.json
├── sw.js
├── vercel.json
├── css/
│   ├── style.css
│   └── responsive.css
├── js/
│   ├── app.js
│   ├── storage.js
│   ├── timer.js
│   ├── analytics.js
│   ├── dashboard.js
│   ├── practice.js
│   ├── examination.js
│   ├── results.js
│   ├── mistakes.js
│   ├── daily.js
│   ├── parent.js
│   └── admin.js
├── data/
│   ├── subjects.json       # 10 sections, 110 exact chapters/topics
│   └── questions.json      # 124 validated demonstration MCQs across all 10 sections
└── assets/
    ├── favicon.svg
    ├── logo.png
    ├── icon-180.png
    ├── icon-192.png
    └── icon-512.png
```

---

## 3. Installation Instructions for iPad & iPhone (Safari)

1. Open the deployed HTTPS URL in **Safari**.
2. Wait a few seconds for the page to finish loading so the Service Worker caches all app files and questions for offline use.
3. Tap **Share** (square with upward arrow) $\rightarrow$ **Add to Home Screen** $\rightarrow$ **Add**.
4. Launch **ALI RAJA** from your Home Screen for standalone full-screen operation.

---

## 4. Vercel Deployment Instructions

1. Push this repository to GitHub (`https://github.com/Sain8757/ALI_RAJA-.git`) or import it directly in Vercel.
2. In **Vercel Dashboard**: **Add New... > Project** $\rightarrow$ select the repository $\rightarrow$ Framework Preset: **Other** $\rightarrow$ Output Directory: `.` $\rightarrow$ **Deploy**.

---

## 5. Parent Dashboard & Local Storage Notes

- **Initial Parent PIN:** `2027` (stored locally as a salted SHA-256 hash; change inside **Parent > Change Parent PIN**).
- Local browser PIN protection is a device-level privacy guard, not server-side authentication. Export periodic backups from **Admin > Backup & Restore**, as clearing browser website data removes local progress.

---

## 6. Testing Checklist

- [x] Validate 10 sections, 110 exact chapters, and 124 MCQs (`subjects.json` + `questions.json`).
- [x] Syntax-check all JS modules and `sw.js`.
- [ ] Verify PWA install & offline mode on iPad Safari, iPhone Safari, Desktop Chrome, and Desktop Safari.
- [ ] Verify 100-question Mock Exam countdown timer, refresh recovery, and submission analytics.
- [ ] Verify Chapter Pages (Notes, Important Concepts, MCQ Practice, Chapter Test, Revision) and Admin JSON Import/Export.
