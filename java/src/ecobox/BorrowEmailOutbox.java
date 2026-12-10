package ecobox;

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

/** Durable borrowing-confirmation queue. Failed deliveries retry without undoing a loan. */
public final class BorrowEmailOutbox {
    private static final Path FILE = Path.of("borrow_email_outbox.txt");
    private final String[][] rows = new String[EcoBoxManager.MAX_RECORDS][8];
    private int count;
    private final MailHelper mail;

    public BorrowEmailOutbox(MailHelper mail) {
        this.mail = mail;
        if (Files.isRegularFile(FILE)) {
            try (BufferedReader r = Files.newBufferedReader(FILE, StandardCharsets.UTF_8)) {
                String line;
                while ((line = r.readLine()) != null && count < rows.length) {
                    String[] fields = TxtCodec.split(line);
                    if (fields.length == 8) {
                        if ("SENDING".equals(fields[4])) fields[4] = "PENDING";
                        rows[count++] = fields;
                    }
                }
            } catch (IOException e) { throw new IllegalStateException("Cannot read borrowing email queue.", e); }
        }
    }

    public synchronized void enqueue(Student s, BorrowRecord record) {
        int existing = -1;
        for (int i = 0; i < count; i++) if (rows[i][0].equals(record.getRecordId())) { existing = i; break; }
        if (existing >= 0 && !"PENDING".equals(rows[existing][4])) return;
        if (existing < 0 && count >= rows.length) throw new IllegalStateException("Borrowing email queue is full.");
        String subject = "EcoBox borrowed: " + record.getContainerId() + " - return due " + CalendarHelper.dueLabel(record.getDueTime());
        String body = "Hello " + s.getName() + ",\n\nYou borrowed " + record.getContainerId() + ".\n"
                + "Exact return deadline: " + CalendarHelper.dueLabel(record.getDueTime()) + "\n"
                + "Return to any participating KK hub (KK9 and KK13 do not have hubs).\n"
                + "Add the exact due date to Google Calendar:\n" + CalendarHelper.googleUrl(record) + "\n\n"
                + "You can also download an .ics calendar event from My box.\n"
                + "Return on time for 10 points and collect your RM5 deposit at the counter.\n\nRePACK / UM EcoBox";
        if (existing >= 0) {
            // A migrated open loan keeps delivery state/backoff, with its current KK code.
            rows[existing][2] = subject; rows[existing][3] = body;
        } else rows[count++] = new String[]{record.getRecordId(), s.getEmail(), subject, body, "PENDING", "0", "0", ""};
        persist();
    }

    /** A local mock writes an inspectable text email and never contacts an SMTP server. */
    public int deliverPending() {
        int sent = 0;
        for (int i = 0; ; i++) {
            String[] r;
            synchronized (this) {
                if (i >= count) break;
                r = rows[i];
                if (!"PENDING".equals(r[4]) || TxtCodec.toLong(r[6]) > EcoBoxManager.nowSeconds()) continue;
                r[4] = "SENDING";
                persist();
            }
            try {
                mail.send(r[1], r[2], r[3]);
                synchronized (this) { r[4] = RuntimeEnv.mock() ? "MOCK" : "SENT"; r[7] = ""; }
                sent++;
            } catch (MailServiceException e) {
                synchronized (this) {
                    r[4] = "PENDING";
                    long attempts = TxtCodec.toLong(r[5]) + 1;
                    r[5] = String.valueOf(attempts);
                    r[6] = String.valueOf(EcoBoxManager.nowSeconds() + Math.min(3600, 30 * attempts));
                    r[7] = "Delivery failed; retry queued. Check backend mail configuration.";
                }
            }
            synchronized (this) { persist(); }
        }
        return sent;
    }

    public synchronized String status(String recordId) {
        for (int i = 0; i < count; i++) if (rows[i][0].equals(recordId)) return rows[i][4];
        return "NOT_QUEUED";
    }

    /** Replace one text file atomically so a restart retains pending work. */
    private void persist() {
        StringBuilder text = new StringBuilder();
        for (int i = 0; i < count; i++) text.append(TxtCodec.join(rows[i])).append('\n');
        try {
            Path temp = Path.of(FILE + ".tmp");
            Files.writeString(temp, text, StandardCharsets.UTF_8);
            // Windows readers/virus scanners can briefly hold the destination open.
            for (int attempt = 0; ; attempt++) {
                try {
                    Files.move(temp, FILE, StandardCopyOption.REPLACE_EXISTING);
                    break;
                } catch (IOException e) {
                    if (attempt >= 7) throw e;
                    try { Thread.sleep(15L * (attempt + 1)); }
                    catch (InterruptedException interrupted) {
                        Thread.currentThread().interrupt();
                        throw new IOException("Email queue save interrupted.", interrupted);
                    }
                }
            }
        } catch (IOException e) { throw new IllegalStateException("Cannot save borrowing email queue.", e); }
    }
}
