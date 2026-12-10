package ecobox;

import java.security.SecureRandom;

/**
 * Keeps track of who is logged in to the web GUI. A login creates a random
 * token; the browser sends it back on every request so the server knows the
 * user without trusting an email typed into the request.
 *
 * Stored in three parallel plain arrays with one counter (no collections).
 * Sessions live in memory only, so restarting the program logs everyone out.
 */
public class SessionStore {
    public static final int MAX_SESSIONS = 500;
    /** Sessions expire after 7 days without activity. */
    public static final long SESSION_SECONDS = 7L * 24 * 3600;

    private final String[] tokens = new String[MAX_SESSIONS];
    private final String[] userIds = new String[MAX_SESSIONS];
    private final long[] lastSeen = new long[MAX_SESSIONS];
    private int sessionCount = 0;

    private final SecureRandom random = new SecureRandom();

    /** Creates a session for the user and returns its token. */
    public String create(String userId) {
        String token = newToken();
        int slot;
        if (sessionCount < MAX_SESSIONS) {
            slot = sessionCount;
            sessionCount++;
        } else {
            slot = oldestSlot();
        }
        tokens[slot] = token;
        userIds[slot] = userId;
        lastSeen[slot] = EcoBoxManager.nowSeconds();
        return token;
    }

    /** Returns the user id for a valid token, or null when unknown or expired. */
    public String findUserId(String token) {
        if (token == null || token.isEmpty()) {
            return null;
        }
        long now = EcoBoxManager.nowSeconds();
        for (int i = 0; i < sessionCount; i++) {
            if (token.equals(tokens[i])) {
                if (now - lastSeen[i] > SESSION_SECONDS) {
                    removeAt(i);
                    return null;
                }
                lastSeen[i] = now;
                return userIds[i];
            }
        }
        return null;
    }

    /** Logs a token out. */
    public void remove(String token) {
        for (int i = 0; i < sessionCount; i++) {
            if (tokens[i] != null && tokens[i].equals(token)) {
                removeAt(i);
                return;
            }
        }
    }

    public int getSessionCount() {
        return sessionCount;
    }

    /** Removes one slot by moving the last session into it. */
    private void removeAt(int index) {
        int last = sessionCount - 1;
        tokens[index] = tokens[last];
        userIds[index] = userIds[last];
        lastSeen[index] = lastSeen[last];
        tokens[last] = null;
        userIds[last] = null;
        lastSeen[last] = 0;
        sessionCount--;
    }

    private int oldestSlot() {
        int oldest = 0;
        for (int i = 1; i < sessionCount; i++) {
            if (lastSeen[i] < lastSeen[oldest]) {
                oldest = i;
            }
        }
        return oldest;
    }

    private String newToken() {
        byte[] bytes = new byte[24];
        random.nextBytes(bytes);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < bytes.length; i++) {
            String part = Integer.toHexString(bytes[i] & 0xff);
            if (part.length() == 1) {
                sb.append('0');
            }
            sb.append(part);
        }
        return sb.toString();
    }
}
