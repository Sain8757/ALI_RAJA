'use strict';

const { GoogleGenAI } = require('@google/genai');
const { getRequiredEnv, getOptionalEnv } = require('./env');
const { generateOpaqueToken } = require('./security');
const { validateQuestionInput } = require('./validation');

function getGeminiClient() {
  const apiKey = getRequiredEnv('GEMINI_API_KEY');
  const model = getOptionalEnv('GEMINI_MODEL', 'gemini-2.5-flash');
  return {
    ai: new GoogleGenAI({ apiKey }),
    model
  };
}

function parseJsonSafe(rawText) {
  if (!rawText) return null;
  let cleaned = String(rawText).trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch (_err) {
    const firstBrace = cleaned.indexOf('{');
    const firstBracket = cleaned.indexOf('[');
    const start = firstBrace === -1 ? firstBracket : (firstBracket === -1 ? firstBrace : Math.min(firstBrace, firstBracket));
    if (start >= 0) {
      const endBrace = cleaned.lastIndexOf('}');
      const endBracket = cleaned.lastIndexOf(']');
      const end = Math.max(endBrace, endBracket);
      if (end > start) {
        try {
          return JSON.parse(cleaned.slice(start, end + 1));
        } catch (_inner) {
          return null;
        }
      }
    }
    return null;
  }
}

async function logAiUsage(db, entry) {
  try {
    await db.collection('aiUsageLogs').insertOne({
      logId: `ailog_${generateOpaqueToken(10)}`,
      userId: entry.userId,
      role: entry.role || 'student',
      feature: entry.feature,
      chapterId: entry.chapterId || null,
      model: entry.model || getOptionalEnv('GEMINI_MODEL', 'gemini-2.5-flash'),
      promptTokens: entry.promptTokens || 0,
      outputTokens: entry.outputTokens || 0,
      status: entry.status || 'success',
      latencyMs: entry.latencyMs || 0,
      errorMessage: entry.errorMessage || null,
      createdAt: new Date()
    });
  } catch (_err) {
    // Do not block primary workflow if usage logging fails
  }
}

async function callGeminiJson({ db, userId, role, feature, chapterId, systemInstruction, prompt }) {
  const { ai, model } = getGeminiClient();
  const start = Date.now();
  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        temperature: 0.45
      }
    });
    const text = typeof response.text === 'string' ? response.text : '';
    const parsed = parseJsonSafe(text);
    const usage = response.usageMetadata || {};
    await logAiUsage(db, {
      userId,
      role,
      feature,
      chapterId,
      model,
      promptTokens: usage.promptTokenCount || 0,
      outputTokens: usage.candidatesTokenCount || 0,
      status: parsed ? 'success' : 'parse_error',
      latencyMs: Date.now() - start
    });
    if (!parsed) {
      throw new Error('AI returned an invalid response format.');
    }
    return { parsed, model };
  } catch (err) {
    await logAiUsage(db, {
      userId,
      role,
      feature,
      chapterId,
      model,
      status: 'error',
      latencyMs: Date.now() - start,
      errorMessage: String(err.message || 'Unknown Gemini error').slice(0, 240)
    });
    throw err;
  }
}

async function callGeminiText({ db, userId, role, feature, chapterId, systemInstruction, prompt }) {
  const { ai, model } = getGeminiClient();
  const start = Date.now();
  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.5
      }
    });
    const text = typeof response.text === 'string' ? response.text.trim() : '';
    const usage = response.usageMetadata || {};
    await logAiUsage(db, {
      userId,
      role,
      feature,
      chapterId,
      model,
      promptTokens: usage.promptTokenCount || 0,
      outputTokens: usage.candidatesTokenCount || 0,
      status: text ? 'success' : 'empty',
      latencyMs: Date.now() - start
    });
    if (!text) {
      throw new Error('AI returned an empty response.');
    }
    return { text, model };
  } catch (err) {
    await logAiUsage(db, {
      userId,
      role,
      feature,
      chapterId,
      model,
      status: 'error',
      latencyMs: Date.now() - start,
      errorMessage: String(err.message || 'Unknown Gemini error').slice(0, 240)
    });
    throw err;
  }
}

const TEACHER_SYSTEM = [
  'You are an expert, child-friendly Class 8 NCERT and JMI Class 9 Entrance Teacher helping student Ali Raja.',
  'Use the supplied syllabus chapter, textbook notes, and verified concepts as the primary reference.',
  'Never fabricate official JMI 2027 notification details or fake syllabus claims.',
  'Keep explanations accurate, crystal clear, encouraging, and structured for a Class 8 student.'
].join(' ');

async function generateChapterNotes({ db, userId, role, section, chapter }) {
  const prompt = `
Create comprehensive, accurate study notes for JMI Class 9 Entrance preparation based strictly on this chapter:
Section: ${section.name}
Chapter: ${chapter.title} (Book Code: ${chapter.bookCode || ''}, Pages: ${chapter.pages || 'N/A'})
Reference Summary: ${chapter.notes || chapter.introduction || ''}
Reference Concepts: ${(chapter.importantConcepts || []).join(' | ')}

Return a JSON object with EXACT keys:
{
  "shortNotes": "Concise 4-6 sentence overview",
  "detailedNotes": ["Paragraph 1...", "Paragraph 2...", "Paragraph 3..."],
  "bulletPoints": ["Point 1", "Point 2", "... (6 to 10 crisp bullets)"],
  "easyHindiExplanation": ["आसान हिंदी बिंदु 1 (Simple Devanagari Hindi with key English terms in brackets)", "... (4 to 6 points)"],
  "importantDefinitions": [{"term": "...", "definition": "..."}],
  "importantConcepts": ["Concept 1", "Concept 2", "..."],
  "examples": [{"title": "...", "problem": "...", "solution": "..."}],
  "formulas": [{"name": "...", "formula": "...", "explanation": "..."}],
  "examOrientedPoints": ["High-yield JMI entrance tip 1", "..."],
  "lastMinuteRevision": ["Quick 1-line recall point 1", "..."],
  "glossaryWords": [
    {
      "word": "difficult word from this chapter",
      "englishMeaning": "clear student-friendly English meaning",
      "hindiMeaning": "सरल हिंदी अर्थ",
      "hindiDefinition": "आसान हिंदी परिभाषा",
      "exampleSentence": "Short educational example sentence",
      "pronunciation": "phonetic guide e.g. reh-shuh-nuhl"
    }
  ]
}
Include 8 to 12 glossaryWords directly relevant to the chapter. Ensure JSON is valid.`;

  const { parsed, model } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'chapter_notes',
    chapterId: chapter.id,
    systemInstruction: TEACHER_SYSTEM,
    prompt
  });

  const now = new Date();
  const contentDoc = {
    id: `ainotes_${chapter.id}`,
    chapterId: chapter.id,
    subjectId: section.id,
    type: 'notes',
    content: {
      shortNotes: String(parsed.shortNotes || ''),
      detailedNotes: Array.isArray(parsed.detailedNotes) ? parsed.detailedNotes.map(String) : [],
      bulletPoints: Array.isArray(parsed.bulletPoints) ? parsed.bulletPoints.map(String) : [],
      easyHindiExplanation: Array.isArray(parsed.easyHindiExplanation) ? parsed.easyHindiExplanation.map(String) : [],
      importantDefinitions: Array.isArray(parsed.importantDefinitions) ? parsed.importantDefinitions : [],
      importantConcepts: Array.isArray(parsed.importantConcepts) ? parsed.importantConcepts.map(String) : [],
      examples: Array.isArray(parsed.examples) ? parsed.examples : [],
      formulas: Array.isArray(parsed.formulas) ? parsed.formulas : [],
      examOrientedPoints: Array.isArray(parsed.examOrientedPoints) ? parsed.examOrientedPoints.map(String) : [],
      lastMinuteRevision: Array.isArray(parsed.lastMinuteRevision) ? parsed.lastMinuteRevision.map(String) : []
    },
    model,
    promptVersion: 'v1',
    userId,
    createdAt: now,
    updatedAt: now
  };

  await db.collection('aiContent').updateOne(
    { id: contentDoc.id },
    { $set: contentDoc },
    { upsert: true }
  );

  // Store extracted glossary words in vocabulary collection
  const rawGlossary = Array.isArray(parsed.glossaryWords) ? parsed.glossaryWords : [];
  if (rawGlossary.length > 0) {
    await upsertGlossaryWords(db, section.id, chapter.id, rawGlossary);
  }

  return contentDoc;
}

async function upsertGlossaryWords(db, subjectId, chapterId, words) {
  const now = new Date();
  const ops = [];
  for (const w of words) {
    const cleanWord = String(w.word || '').trim();
    if (!cleanWord) continue;
    const wordSlug = cleanWord.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const wordId = `vocab_${chapterId}_${wordSlug}`;
    ops.push({
      updateOne: {
        filter: { wordId },
        update: {
          $setOnInsert: {
            wordId,
            chapterId,
            subjectId,
            word: cleanWord,
            englishMeaning: String(w.englishMeaning || '').trim(),
            hindiMeaning: String(w.hindiMeaning || '').trim(),
            hindiDefinition: String(w.hindiDefinition || '').trim(),
            exampleSentence: String(w.exampleSentence || '').trim(),
            pronunciation: String(w.pronunciation || '').trim(),
            isWordOfDay: false,
            savedByUsers: [],
            favouriteByUsers: [],
            masteredByUsers: [],
            createdAt: now
          }
        },
        upsert: true
      }
    });
  }
  if (ops.length > 0) {
    await db.collection('vocabulary').bulkWrite(ops, { ordered: false }).catch(() => {});
  }
}

async function generateChapterVocabulary({ db, userId, role, section, chapter, existingWords = [] }) {
  const prompt = `
Generate 12 important, student-friendly vocabulary / key terminology entries for:
Section: ${section.name}
Chapter: ${chapter.title}
Reference Notes: ${chapter.notes || chapter.introduction || ''}
Avoid repeating these existing words: ${existingWords.slice(0, 25).join(', ')}

Return JSON:
{
  "words": [
    {
      "word": "Term or difficult English word",
      "englishMeaning": "Clear English meaning for Class 8",
      "hindiMeaning": "सरल हिंदी शब्द/अर्थ",
      "hindiDefinition": "आसान हिंदी में 1 वाक्य की परिभाषा",
      "exampleSentence": "Simple educational example sentence",
      "pronunciation": "easy phonetic pronunciation"
    }
  ]
}`;

  const { parsed } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'chapter_vocabulary',
    chapterId: chapter.id,
    systemInstruction: TEACHER_SYSTEM,
    prompt
  });

  const words = Array.isArray(parsed.words) ? parsed.words : [];
  await upsertGlossaryWords(db, section.id, chapter.id, words);
  return db.collection('vocabulary').find({ chapterId: chapter.id }).toArray();
}

async function generateChapterMcqs({
  db,
  userId,
  role,
  section,
  chapter,
  count = 20,
  distribution = null,
  avoidQuestions = [],
  targetTopics = []
}) {
  const cappedCount = Math.min(25, Math.max(1, Number(count) || 10));
  const distText = distribution
    ? `Difficulty split: Easy=${distribution.Easy || 0}, Moderate=${distribution.Moderate || 0}, Hard=${distribution.Hard || 0}. Match these counts exactly and label each question with its requested difficulty. Easy means direct recall or one step; Moderate means a familiar application or two steps; Hard means multi-step reasoning using Class 8 concepts only.`
    : 'Include a balanced mix of Easy, Moderate, and Hard conceptual and application-based questions.';

  const prompt = `
Generate ${cappedCount} unique, accurate Class 8 NCERT / JMI Class 9 Entrance MCQs for:
Student level: A student who has completed Class 8. Keep every concept, calculation, vocabulary word, and expected method within Class 8. Do not use Class 9 or higher concepts.
Section: ${section.name}
Chapter: ${chapter.title}
Reference Notes: ${chapter.notes || chapter.introduction || ''}
Key Concepts: ${(chapter.importantConcepts || []).join(' | ')}
${targetTopics.length > 0 ? `Prioritize these weak/target topics: ${targetTopics.join(', ')}` : ''}
${distText}
${avoidQuestions.length > 0 ? `Do NOT repeat or closely paraphrase these recent questions:\n- ${avoidQuestions.slice(0, 30).join('\n- ')}` : ''}

Return JSON:
{
  "questions": [
    {
      "topic": "Specific sub-topic",
      "difficulty": "Easy" | "Moderate" | "Hard",
      "type": "conceptual" | "application" | "factual",
      "question": "Clear unambiguous MCQ question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Step-by-step simple explanation",
      "concept": "1-sentence key concept takeaway"
    }
  ]
}`;

  const { parsed, model } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'mcq_generation',
    chapterId: chapter.id,
    systemInstruction: TEACHER_SYSTEM,
    prompt
  });

  const rawList = Array.isArray(parsed.questions) ? parsed.questions : [];
  const validSubs = new Set([section.id]);
  const validChs = new Set([chapter.id]);
  const existingSet = new Set(avoidQuestions.map((t) => String(t).trim().toLowerCase()));
  const inserted = [];
  const now = new Date();

  for (const raw of rawList) {
    const check = validateQuestionInput({
      ...raw,
      id: `aiq-${chapter.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      subjectId: section.id,
      chapterId: chapter.id,
      source: `Gemini AI (${model})`
    }, validSubs, validChs);

    if (!check.valid) continue;
    const norm = check.question.question.toLowerCase();
    if (existingSet.has(norm)) continue;
    existingSet.add(norm);

    const doc = {
      ...check.question,
      questionId: check.question.id,
      isAIGenerated: true,
      verified: true,
      createdBy: userId,
      createdAt: now
    };
    await db.collection('questions').updateOne({ id: doc.id }, { $setOnInsert: doc }, { upsert: true });
    inserted.push(doc);
  }

  return inserted;
}

async function generateMistakeRemediation({ db, userId, role, section, chapter, mistake }) {
  const prompt = `
A student (Ali Raja) answered a question incorrectly. Help them master the underlying concept and generate 10 fresh reassessment questions (NOT repeating the original question).

Section: ${section ? section.name : mistake.subject}
Chapter: ${chapter ? chapter.title : mistake.chapter}
Original Question: ${mistake.question}
Options: ${(mistake.options || []).map((o, i) => `${['A', 'B', 'C', 'D'][i]}. ${o}`).join(' | ')}
Student Selected: ${mistake.lastSelectedIndex !== undefined && mistake.options?.[mistake.lastSelectedIndex] ? mistake.options[mistake.lastSelectedIndex] : 'Unknown'}
Correct Answer: ${mistake.options?.[mistake.correctIndex] || ''}

Return JSON:
{
  "underlyingConcept": "Exact concept name",
  "simpleMistakeExplanation": "Warm, simple explanation of why the wrong option is a common trap and how to solve correctly",
  "revisionNotes": ["Bullet 1", "Bullet 2", "Bullet 3", "Bullet 4"],
  "recommendedTopic": "Topic name to revise",
  "reassessmentQuestions": [
    {
      "topic": "Same underlying concept",
      "difficulty": "Easy" | "Moderate" | "Hard",
      "type": "conceptual" | "application",
      "question": "Fresh question testing the same concept differently",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Clear explanation",
      "concept": "Takeaway"
    }
  ]
}
Provide 10 fresh reassessmentQuestions.`;

  const { parsed, model } = await callGeminiJson({
    db,
    userId,
    role,
    feature: 'mistake_remediation',
    chapterId: mistake.chapter,
    systemInstruction: TEACHER_SYSTEM,
    prompt
  });

  const validSubs = new Set([mistake.subject]);
  const validChs = new Set([mistake.chapter]);
  const origNorm = String(mistake.question || '').trim().toLowerCase();
  const freshQuestions = [];
  const now = new Date();

  for (const raw of Array.isArray(parsed.reassessmentQuestions) ? parsed.reassessmentQuestions : []) {
    const check = validateQuestionInput({
      ...raw,
      id: `reassess-${mistake.chapter}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      subjectId: mistake.subject,
      chapterId: mistake.chapter,
      type: 'mistake_remediation',
      source: `Gemini Remediation (${model})`
    }, validSubs, validChs);

    if (!check.valid) continue;
    if (check.question.question.trim().toLowerCase() === origNorm) continue;

    const doc = {
      ...check.question,
      questionId: check.question.id,
      isAIGenerated: true,
      verified: true,
      createdBy: userId,
      createdAt: now
    };
    await db.collection('questions').updateOne({ id: doc.id }, { $setOnInsert: doc }, { upsert: true });
    freshQuestions.push(doc);
  }

  return {
    underlyingConcept: String(parsed.underlyingConcept || mistake.topic || 'Core Concept'),
    simpleMistakeExplanation: String(parsed.simpleMistakeExplanation || mistake.explanation || ''),
    revisionNotes: Array.isArray(parsed.revisionNotes) ? parsed.revisionNotes.map(String) : [],
    recommendedTopic: String(parsed.recommendedTopic || mistake.topic || ''),
    reassessmentQuestions: freshQuestions,
    model
  };
}

async function askStudyBuddy({ db, userId, role, section, chapter, action, userMessage, mistakeContext }) {
  const actionMap = {
    explain_chapter: 'Explain this chapter simply from basics with real-life examples suitable for Class 8.',
    explain_hindi: 'Explain the key ideas of this chapter in very easy, friendly Hindi (Devanagari script with key English NCERT terms in brackets).',
    give_example: 'Give 2 clear step-by-step solved examples from this chapter.',
    ask_questions: 'Ask Ali Raja 3 short interactive check-yourself questions (without giving the answer immediately, put answers under a short "Check Your Answers" section at the bottom).',
    explain_wrong_answer: 'Explain why the wrong answer was incorrect and walk step-by-step to the correct answer kindly.',
    revision_notes: 'Give crisp last-minute revision bullet notes and formulas/definitions for this chapter.'
  };

  const directive = actionMap[action] || 'Answer the student’s syllabus doubt clearly and concisely.';
  const contextParts = [
    section ? `Section: ${section.name}` : '',
    chapter ? `Chapter: ${chapter.title}\nReference Notes: ${chapter.notes || ''}\nKey Concepts: ${(chapter.importantConcepts || []).join(' | ')}` : '',
    mistakeContext ? `Wrong Answer Context: Question="${mistakeContext.question}", Student chose="${mistakeContext.chosen}", Correct="${mistakeContext.correct}"` : '',
    userMessage ? `Student Question: ${userMessage}` : ''
  ].filter(Boolean).join('\n\n');

  const prompt = `${directive}\n\n${contextParts}\n\nKeep the response age-appropriate, encouraging, structured with clean headings or bullet points, and strictly aligned to the NCERT / JMI Class 9 entrance syllabus.`;

  return callGeminiText({
    db,
    userId,
    role,
    feature: 'study_buddy',
    chapterId: chapter ? chapter.id : null,
    systemInstruction: TEACHER_SYSTEM,
    prompt
  });
}

module.exports = {
  generateChapterNotes,
  generateChapterVocabulary,
  generateChapterMcqs,
  generateMistakeRemediation,
  askStudyBuddy
};
