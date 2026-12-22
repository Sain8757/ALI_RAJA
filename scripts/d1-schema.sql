-- Cloudflare D1 Schema for ALI RAJA (JMI Class 9 Entrance 2027)
-- Run with: wrangler d1 execute <DB_NAME> --file=scripts/d1-schema.sql
-- Or automatically applied on first connection / npm run migrate:d1

CREATE TABLE IF NOT EXISTS col_users (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_sessions (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_subjects (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_chapters (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_questions (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_aiContent (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_examAttempts (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_studentProgress (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_vocabulary (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_studyPlans (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_achievements (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_aiUsageLogs (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_chapterPdfChunks (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS col_pyqPdfChunks (
  doc_key TEXT PRIMARY KEY,
  doc_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0
);
