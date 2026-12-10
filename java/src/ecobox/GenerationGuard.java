package ecobox;

/**
 * Keeps generation safe under concurrency:
 *  - one reply at a time per conversation (a second request gets "busy")
 *  - Stop finds the running reply of a conversation and cancels it
 *  - a simple per-user rate limit (requests per minute)
 * Uses parallel arrays with counters, guarded by synchronized methods.
 */
public class GenerationGuard {
    public static final int MAX_RUNNING = 100;
    public static final int MAX_TRACKED_USERS = 500;
    public static final int REQUESTS_PER_MINUTE = 15;

    private final String[] runningSessions = new String[MAX_RUNNING];
    private final AgentSink[] runningSinks = new AgentSink[MAX_RUNNING];
    private int runningCount;

    private final String[] rateUsers = new String[MAX_TRACKED_USERS];
    private final long[] rateWindowStart = new long[MAX_TRACKED_USERS];
    private final int[] rateHits = new int[MAX_TRACKED_USERS];
    private int rateCount;

    /** Registers a running reply; false when this conversation already has one. */
    public synchronized boolean begin(String sessionId, AgentSink sink) {
        for (int i = 0; i < runningCount; i++) {
            if (runningSessions[i].equals(sessionId)) {
                return false;
            }
        }
        if (runningCount >= MAX_RUNNING) {
            return false;
        }
        runningSessions[runningCount] = sessionId;
        runningSinks[runningCount] = sink;
        runningCount++;
        return true;
    }

    public synchronized void end(String sessionId) {
        for (int i = 0; i < runningCount; i++) {
            if (runningSessions[i].equals(sessionId)) {
                runningSessions[i] = runningSessions[runningCount - 1];
                runningSinks[i] = runningSinks[runningCount - 1];
                runningSessions[runningCount - 1] = null;
                runningSinks[runningCount - 1] = null;
                runningCount--;
                return;
            }
        }
    }

    /** Asks the running reply of this conversation to stop. Ownership is checked by the caller. */
    public synchronized boolean stop(String sessionId) {
        for (int i = 0; i < runningCount; i++) {
            if (runningSessions[i].equals(sessionId)) {
                runningSinks[i].requestStop();
                return true;
            }
        }
        return false;
    }

    /** True when the user is under the per-minute limit (and counts this request). */
    public synchronized boolean allow(String userId) {
        long now = EcoBoxManager.nowSeconds();
        int index = -1;
        for (int i = 0; i < rateCount; i++) {
            if (rateUsers[i].equals(userId)) {
                index = i;
                break;
            }
        }
        if (index < 0) {
            if (rateCount >= MAX_TRACKED_USERS) {
                rateCount = 0; // forget old windows rather than block everyone
            }
            index = rateCount++;
            rateUsers[index] = userId;
            rateWindowStart[index] = now;
            rateHits[index] = 0;
        }
        if (now - rateWindowStart[index] >= 60) {
            rateWindowStart[index] = now;
            rateHits[index] = 0;
        }
        if (rateHits[index] >= REQUESTS_PER_MINUTE) {
            return false;
        }
        rateHits[index]++;
        return true;
    }
}
