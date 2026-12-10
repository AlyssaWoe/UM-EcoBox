package ecobox;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.SecureRandom;

/**
 * Persistent memory for Ask EcoBox, stored in plain .txt files:
 *   chat_sessions.txt  one conversation per line (owner, title, compressed summary)
 *   chat_messages.txt  one message per line (status OK / STOPPED / REPLACED / ...)
 *   memory_notes.txt   notes the student asked EcoBox to remember
 *   tool_audit.txt     append-only log of every tool call (who, what, result)
 *
 * Data lives in plain arrays with counters (no java.util collections). Every
 * public method is synchronized, so the web threads and a streaming reply
 * never write at the same time, and each save replaces the file atomically
 * (write to .tmp, then move) so a crash cannot leave half a file.
 *
 * Every lookup takes the user id from the login session, so one student can
 * never read or change another student's conversations or notes.
 */
public class ChatMemoryStore {
    public static final String SESSIONS_FILE = "chat_sessions.txt";
    public static final String MESSAGES_FILE = "chat_messages.txt";
    public static final String NOTES_FILE = "memory_notes.txt";
    public static final String AUDIT_FILE = "tool_audit.txt";

    public static final int MAX_SESSIONS = 1000;
    public static final int MAX_MESSAGES = 6000;
    public static final int MAX_NOTES = 2000;
    public static final int MAX_NOTES_PER_USER = 40;
    public static final int MAX_SESSIONS_PER_USER = 30;

    private final ChatSession[] sessions = new ChatSession[MAX_SESSIONS];
    private int sessionCount;
    private final ChatMessage[] messages = new ChatMessage[MAX_MESSAGES];
    private int messageCount;
    private final MemoryNote[] notes = new MemoryNote[MAX_NOTES];
    private int noteCount;

    private final SecureRandom random = new SecureRandom();

    // ------------------------------------------------------------ load / save

    public synchronized void load() {
        sessionCount = 0;
        messageCount = 0;
        noteCount = 0;
        String[] lines = readLines(SESSIONS_FILE);
        for (int i = 0; i < lines.length && sessionCount < MAX_SESSIONS; i++) {
            ChatSession s = ChatSession.fromFileLine(lines[i]);
            if (s != null) {
                sessions[sessionCount++] = s;
            }
        }
        boolean repaired = false;
        lines = readLines(MESSAGES_FILE);
        for (int i = 0; i < lines.length && messageCount < MAX_MESSAGES; i++) {
            ChatMessage m = ChatMessage.fromFileLine(lines[i]);
            if (m != null) {
                // A reply that was still streaming when the program stopped is kept as "stopped".
                if (ChatMessage.STATUS_STREAMING.equals(m.getStatus())) {
                    m.setStatus(ChatMessage.STATUS_STOPPED);
                    repaired = true;
                }
                messages[messageCount++] = m;
            }
        }
        lines = readLines(NOTES_FILE);
        for (int i = 0; i < lines.length && noteCount < MAX_NOTES; i++) {
            MemoryNote n = MemoryNote.fromFileLine(lines[i]);
            if (n != null) {
                notes[noteCount++] = n;
            }
        }
        if (repaired) {
            saveMessages();
        }
    }

    private void saveSessions() {
        String[] lines = new String[sessionCount];
        for (int i = 0; i < sessionCount; i++) {
            lines[i] = sessions[i].toFileLine();
        }
        writeAtomically(SESSIONS_FILE, lines);
    }

    private void saveMessages() {
        String[] lines = new String[messageCount];
        for (int i = 0; i < messageCount; i++) {
            lines[i] = messages[i].toFileLine();
        }
        writeAtomically(MESSAGES_FILE, lines);
    }

    private void saveNotes() {
        String[] lines = new String[noteCount];
        for (int i = 0; i < noteCount; i++) {
            lines[i] = notes[i].toFileLine();
        }
        writeAtomically(NOTES_FILE, lines);
    }

    // --------------------------------------------------------------- sessions

    public synchronized ChatSession createSession(String userId, String title) {
        // Keep each student's history bounded: drop their oldest conversation first.
        if (countSessionsOf(userId) >= MAX_SESSIONS_PER_USER) {
            ChatSession oldest = null;
            for (int i = 0; i < sessionCount; i++) {
                if (sessions[i].getUserId().equals(userId)
                        && (oldest == null || sessions[i].getUpdatedAt() < oldest.getUpdatedAt())) {
                    oldest = sessions[i];
                }
            }
            if (oldest != null) {
                removeSession(oldest.getSessionId());
            }
        }
        if (sessionCount >= MAX_SESSIONS) {
            removeSession(sessions[0].getSessionId());
        }
        long now = EcoBoxManager.nowSeconds();
        ChatSession s = new ChatSession(newId("S"), userId, title, now, now, "", 0);
        sessions[sessionCount++] = s;
        saveSessions();
        return s;
    }

    /** The session, only if it belongs to this user. */
    public synchronized ChatSession findSession(String sessionId, String userId) {
        if (sessionId == null || userId == null) {
            return null;
        }
        for (int i = 0; i < sessionCount; i++) {
            if (sessions[i].getSessionId().equals(sessionId)) {
                return sessions[i].getUserId().equals(userId) ? sessions[i] : null;
            }
        }
        return null;
    }

    /** This user's sessions, most recent first (insertion sort). */
    public synchronized ChatSession[] listSessions(String userId) {
        ChatSession[] mine = new ChatSession[countSessionsOf(userId)];
        int n = 0;
        for (int i = 0; i < sessionCount; i++) {
            if (sessions[i].getUserId().equals(userId)) {
                mine[n++] = sessions[i];
            }
        }
        for (int i = 1; i < n; i++) {
            ChatSession key = mine[i];
            int j = i - 1;
            while (j >= 0 && mine[j].getUpdatedAt() < key.getUpdatedAt()) {
                mine[j + 1] = mine[j];
                j--;
            }
            mine[j + 1] = key;
        }
        return mine;
    }

    public synchronized void saveSession(ChatSession session) {
        session.touch(EcoBoxManager.nowSeconds());
        saveSessions();
    }

    public synchronized boolean deleteSession(String sessionId, String userId) {
        if (findSession(sessionId, userId) == null) {
            return false;
        }
        removeSession(sessionId);
        return true;
    }

    private void removeSession(String sessionId) {
        int w = 0;
        for (int i = 0; i < sessionCount; i++) {
            if (!sessions[i].getSessionId().equals(sessionId)) {
                sessions[w++] = sessions[i];
            }
        }
        for (int i = w; i < sessionCount; i++) {
            sessions[i] = null;
        }
        sessionCount = w;
        w = 0;
        for (int i = 0; i < messageCount; i++) {
            if (!messages[i].getSessionId().equals(sessionId)) {
                messages[w++] = messages[i];
            }
        }
        for (int i = w; i < messageCount; i++) {
            messages[i] = null;
        }
        messageCount = w;
        saveSessions();
        saveMessages();
    }

    private int countSessionsOf(String userId) {
        int n = 0;
        for (int i = 0; i < sessionCount; i++) {
            if (sessions[i].getUserId().equals(userId)) {
                n++;
            }
        }
        return n;
    }

    // --------------------------------------------------------------- messages

    public synchronized ChatMessage addMessage(String sessionId, String userId, String role, String status,
                                               String content) {
        if (messageCount >= MAX_MESSAGES) {
            makeRoomForMessage();
        }
        ChatMessage m = new ChatMessage(newId("M"), sessionId, userId, role, status,
                EcoBoxManager.nowSeconds(), content, "[]", "");
        messages[messageCount++] = m;
        saveMessages();
        return m;
    }

    /** Persists changes made to a message object (content, status, cards). */
    public synchronized void saveMessage(ChatMessage message) {
        saveMessages();
    }

    /** Live (not replaced) messages of a session, oldest first. */
    public synchronized ChatMessage[] liveMessages(String sessionId) {
        int n = 0;
        for (int i = 0; i < messageCount; i++) {
            if (messages[i].getSessionId().equals(sessionId) && messages[i].isLive()) {
                n++;
            }
        }
        ChatMessage[] out = new ChatMessage[n];
        int k = 0;
        for (int i = 0; i < messageCount; i++) {
            if (messages[i].getSessionId().equals(sessionId) && messages[i].isLive()) {
                out[k++] = messages[i];
            }
        }
        return out;
    }

    /** Frees space: replaced replies go first, then the oldest messages. */
    private void makeRoomForMessage() {
        int w = 0;
        for (int i = 0; i < messageCount; i++) {
            if (messages[i].isLive()) {
                messages[w++] = messages[i];
            }
        }
        int removed = messageCount - w;
        messageCount = w;
        if (removed < MAX_MESSAGES / 10) {
            int drop = MAX_MESSAGES / 10;
            for (int i = drop; i < messageCount; i++) {
                messages[i - drop] = messages[i];
            }
            messageCount -= drop;
        }
        for (int i = messageCount; i < MAX_MESSAGES; i++) {
            messages[i] = null;
        }
    }

    // ------------------------------------------------------------------ notes

    public synchronized MemoryNote addNote(String userId, String kind, String text) {
        int mine = 0;
        int oldestIndex = -1;
        for (int i = 0; i < noteCount; i++) {
            if (notes[i].getUserId().equals(userId)) {
                mine++;
                if (oldestIndex < 0) {
                    oldestIndex = i;
                }
            }
        }
        if (mine >= MAX_NOTES_PER_USER && oldestIndex >= 0) {
            removeNoteAt(oldestIndex);
        }
        if (noteCount >= MAX_NOTES) {
            removeNoteAt(0);
        }
        MemoryNote n = new MemoryNote(newId("N"), userId, EcoBoxManager.nowSeconds(), kind, text);
        notes[noteCount++] = n;
        saveNotes();
        return n;
    }

    public synchronized MemoryNote[] notesFor(String userId) {
        int n = 0;
        for (int i = 0; i < noteCount; i++) {
            if (notes[i].getUserId().equals(userId)) {
                n++;
            }
        }
        MemoryNote[] out = new MemoryNote[n];
        int k = 0;
        for (int i = noteCount - 1; i >= 0; i--) { // newest first
            if (notes[i].getUserId().equals(userId)) {
                out[k++] = notes[i];
            }
        }
        return out;
    }

    /** The user's notes most related to the query (keyword overlap), best first. */
    public synchronized MemoryNote[] searchNotes(String userId, String query, int limit) {
        MemoryNote[] mine = notesFor(userId);
        String[] words = TextMatch.words(query);
        int[] scores = new int[mine.length];
        for (int i = 0; i < mine.length; i++) {
            scores[i] = TextMatch.score(words, mine[i].getText() + " " + mine[i].getKind());
        }
        // Insertion sort by score, high to low, keeping the two arrays aligned.
        for (int i = 1; i < mine.length; i++) {
            MemoryNote key = mine[i];
            int keyScore = scores[i];
            int j = i - 1;
            while (j >= 0 && scores[j] < keyScore) {
                mine[j + 1] = mine[j];
                scores[j + 1] = scores[j];
                j--;
            }
            mine[j + 1] = key;
            scores[j + 1] = keyScore;
        }
        int n = 0;
        while (n < mine.length && n < limit && scores[n] > 0) {
            n++;
        }
        MemoryNote[] out = new MemoryNote[n];
        for (int i = 0; i < n; i++) {
            out[i] = mine[i];
        }
        return out;
    }

    public synchronized boolean deleteNote(String noteId, String userId) {
        for (int i = 0; i < noteCount; i++) {
            if (notes[i].getNoteId().equals(noteId) && notes[i].getUserId().equals(userId)) {
                removeNoteAt(i);
                saveNotes();
                return true;
            }
        }
        return false;
    }

    private void removeNoteAt(int index) {
        for (int i = index + 1; i < noteCount; i++) {
            notes[i - 1] = notes[i];
        }
        notes[--noteCount] = null;
    }

    // ------------------------------------------------------------------ audit

    /** One line per tool call: time | user | session | tool | ok | detail. */
    public synchronized void audit(String userId, String sessionId, String tool, boolean ok, String detail) {
        try (PrintWriter writer = new PrintWriter(new OutputStreamWriter(
                new FileOutputStream(AUDIT_FILE, true), StandardCharsets.UTF_8))) {
            writer.println(TxtCodec.join(new String[] {String.valueOf(EcoBoxManager.nowSeconds()), userId,
                    sessionId, tool, ok ? "OK" : "FAIL", detail.length() > 300 ? detail.substring(0, 300) : detail}));
        } catch (IOException e) {
            System.out.println("[memory] Could not write " + AUDIT_FILE + ": " + e.getMessage());
        }
    }

    // ---------------------------------------------------------------- helpers

    public synchronized String newId(String prefix) {
        byte[] bytes = new byte[9];
        random.nextBytes(bytes);
        StringBuilder sb = new StringBuilder(prefix).append('-');
        for (int i = 0; i < bytes.length; i++) {
            sb.append(Character.forDigit((bytes[i] >> 4) & 0xF, 16)).append(Character.forDigit(bytes[i] & 0xF, 16));
        }
        return sb.toString();
    }

    private static String[] readLines(String fileName) {
        File file = new File(fileName);
        if (!file.exists()) {
            return new String[0];
        }
        String[] lines = new String[64];
        int count = 0;
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                new FileInputStream(file), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.trim().isEmpty()) {
                    continue;
                }
                if (count == lines.length) {
                    String[] bigger = new String[lines.length * 2];
                    for (int i = 0; i < count; i++) {
                        bigger[i] = lines[i];
                    }
                    lines = bigger;
                }
                lines[count++] = line;
            }
        } catch (IOException e) {
            System.out.println("[memory] Could not read " + fileName + ": " + e.getMessage());
        }
        String[] out = new String[count];
        for (int i = 0; i < count; i++) {
            out[i] = lines[i];
        }
        return out;
    }

    private static void writeAtomically(String fileName, String[] lines) {
        File target = new File(fileName);
        File temp = new File(fileName + ".tmp");
        try (PrintWriter writer = new PrintWriter(new OutputStreamWriter(
                new FileOutputStream(temp), StandardCharsets.UTF_8))) {
            for (int i = 0; i < lines.length; i++) {
                writer.println(lines[i]);
            }
        } catch (IOException e) {
            System.out.println("[memory] Could not write " + fileName + ": " + e.getMessage());
            return;
        }
        try {
            Files.move(temp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING,
                    StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException e) {
            try {
                Files.move(temp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING);
            } catch (IOException again) {
                System.out.println("[memory] Could not replace " + fileName + ": " + again.getMessage());
            }
        }
    }
}
