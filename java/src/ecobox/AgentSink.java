package ecobox;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * The streaming connection to the browser. Each event is one JSON object on
 * its own line (NDJSON), flushed immediately so the chat renders while the
 * reply is being written.
 *
 * The reply stops when the student presses Stop (requestStop, from the
 * /api/agent/stop route) or closes the connection (a write fails).
 */
public class AgentSink {
    private final OutputStream out;
    private volatile boolean broken;
    private volatile boolean stopRequested;

    public AgentSink(OutputStream out) {
        this.out = out;
    }

    /** Sends one event; returns false once the browser has gone away. */
    public synchronized boolean send(String json) {
        if (broken) {
            return false;
        }
        try {
            out.write((json + "\n").getBytes(StandardCharsets.UTF_8));
            out.flush();
            return true;
        } catch (IOException e) {
            broken = true;
            return false;
        }
    }

    public void requestStop() {
        stopRequested = true;
    }

    public boolean isStopRequested() {
        return stopRequested;
    }

    /** True when the reply should stop: Stop was pressed or the browser disconnected. */
    public boolean isCancelled() {
        return stopRequested || broken;
    }
}
