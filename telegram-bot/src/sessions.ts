import type { UserSession, BotState } from "./types.js";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

const SESSION_FILE = path.join(os.tmpdir(), "jastiper-bot-sessions.json");

// In-memory sessions
const sessions = new Map<number, UserSession>();

// Load sessions from file on startup
function loadFromFile() {
  try {
    if (fs.existsSync(SESSION_FILE)) {
      const data = JSON.parse(fs.readFileSync(SESSION_FILE, "utf-8")) as Record<string, UserSession>;
      for (const [chatIdStr, session] of Object.entries(data)) {
        sessions.set(Number(chatIdStr), session);
      }
      console.log(`📁 Loaded ${sessions.size} sessions from disk`);
    }
  } catch (err) {
    console.error("Failed to load sessions:", err);
  }
}

// Save sessions to file
function saveToFile() {
  try {
    const data: Record<number, UserSession> = {};
    for (const [chatId, session] of sessions) {
      data[chatId] = session;
    }
    fs.writeFileSync(SESSION_FILE, JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Failed to save sessions:", err);
  }
}

// Load on module init
loadFromFile();

export function getSession(chatId: number): UserSession {
  if (!sessions.has(chatId)) {
    sessions.set(chatId, { state: { stage: "idle" }, chatId });
  }
  return sessions.get(chatId)!;
}

export function updateSession(chatId: number, state: BotState): void {
  const session = getSession(chatId);
  session.state = state;
  saveToFile(); // Persist after every update
}

export function resetSession(chatId: number): void {
  sessions.set(chatId, { state: { stage: "idle" }, chatId });
  saveToFile();
}

export function deleteSession(chatId: number): void {
  sessions.delete(chatId);
  saveToFile();
}
