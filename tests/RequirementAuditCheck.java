package ecobox;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/** Focused assignment regressions. Run only in the Python runner's isolated directory. */
public final class RequirementAuditCheck {
    private static int checks;

    private static void check(boolean value, String label) {
        if (!value) throw new AssertionError(label);
        checks++;
        System.out.println("PASS: " + label);
    }

    /** Proves both text and streaming calls pass through the required String entry point. */
    private static final class CountingAI extends AIHelper {
        int calls;
        CountingAI(FileStorageManager storage) { super(storage); }
        @Override public String ask(String prompt) throws AIServiceException { calls++; return super.ask(prompt); }
    }

    /** Makes the scheduler's repeated same-day checks observable without sending mail. */
    private static final class CountingManager extends EcoBoxManager {
        int calls;
        @Override public synchronized int sendDueRemindersAutomatically() { return ++calls == 1 ? 0 : 1; }
    }

    public static void main(String[] args) throws Exception {
        String endpoint = args[0];
        Files.writeString(Path.of(".env"), "EXTERNAL_SERVICES_MODE=live\nGEMINI_API_KEY=audit-placeholder\nAI_MODEL=fixture\nAI_API_URL=" + endpoint + "\n");
        EcoBoxManager manager = new EcoBoxManager();
        manager.load(); manager.seedIfEmpty();
        CountingAI ai = new CountingAI(new FileStorageManager(manager));
        check("plain reply".equals(ai.ask("plain")), "String ask parses an actual text reply");
        boolean failed = false;
        try { ai.ask("null-content"); } catch (AIServiceException expected) { failed = true; }
        check(failed, "Null AI content throws AIServiceException instead of displaying a JSON field name");
        check(JsonValue.parse("{\"containsContainer\":true} trailing").isNull(), "Malformed JSON with trailing data is rejected");
        AIHelper.Listener listener = new AIHelper.Listener() {
            public boolean onText(String text) { return true; }
            public boolean isCancelled() { return false; }
        };
        int before = ai.calls;
        AIHelper.Turn whole = ai.ask("[{\"role\":\"user\",\"content\":\"whole\"}]", null, listener);
        check(ai.calls == before + 1 && "whole JSON reply".equals(whole.text.toString()), "Tool-enabled requests route through String ask and accept JSON-only providers");
        check(Files.readString(Path.of("ai_log.txt")).contains("whole JSON reply"), "JSON-only AI replies are saved to ai_log.txt");
        AIHelper.Turn stopped = ai.ask("[{\"role\":\"user\",\"content\":\"stop\"}]", null, new AIHelper.Listener() {
            public boolean onText(String text) { return false; }
            public boolean isCancelled() { return false; }
        });
        check(stopped.cancelled && Files.readString(Path.of("ai_log.txt")).contains("partial reply"), "Stopped streaming text is logged as well as shown");
        failed = false;
        try { ai.ask("[{\"role\":\"user\",\"content\":\"empty\"}]", null, listener); } catch (AIServiceException expected) { failed = true; }
        check(failed, "Empty streaming replies trigger a clear service fallback");
        Files.writeString(Path.of(".env"), "EXTERNAL_SERVICES_MODE=live\nGEMINI_API_KEY=audit-placeholder\nAI_API_URL=invalid endpoint\n");
        failed = false;
        try { new AIHelper(new FileStorageManager(manager)).ask("Hello"); } catch (AIServiceException expected) { failed = true; }
        check(failed, "Invalid AI endpoint configuration produces the required service exception");
        Files.writeString(Path.of(".env"), "EXTERNAL_SERVICES_MODE=live\nGEMINI_API_KEY=\n");
        failed = false;
        try { new AIHelper(new FileStorageManager(manager)).ask("Hello"); } catch (AIServiceException expected) { failed = true; }
        check(failed && manager.countActiveContainers() == 110, "Missing AI key throws the required exception while application data remains usable");

        long now = EcoBoxManager.nowSeconds();
        int[] days = {1, 2, 3, 4, 9, 10, 11};
        for (int i = 0; i < days.length; i++) {
            int day = days[i]; String id = "AUDIT-" + day;
            manager.addUser(new Student(id, "Audit Student " + day, "audit" + day + "@siswa.um.edu.my", "KK9", 0, 0, 0,
                    day >= 10 ? Student.STATUS_BLOCKED : Student.STATUS_ACTIVE, null));
            Container box = manager.findContainerById("KK1-0" + (i + 1));
            box.setStatus(Container.STATUS_IN_USE);
            manager.findLocationById("LOC-KK1").adjustStock(-1);
            long borrowed = now - day * 86400L - 60;
            manager.addRecord(new BorrowRecord(id, id, box.getContainerId(), "LOC-KK1", "-", borrowed,
                    borrowed + 72 * 3600L, 0, "-", BorrowRecord.STATUS_BORROWING));
        }
        Reminder[] queue = manager.buildReminderQueue();
        check(queue.length == days.length, "Daily reminders cover loan days 1-3, overdue days 4-9 and day 10 onwards");
        check(manager.countOverdueRecords() == 5, "Overdue totals use the saved 72-hour deadline and exclude day-1 and day-2 loans");
        boolean valid = true;
        for (Reminder reminder : queue) {
            BorrowRecord loan = null;
            for (int i = 0; i < manager.getRecordCount(); i++) if (manager.getRecord(i).getRecordId().equals(reminder.getRecordId())) loan = manager.getRecord(i);
            String body = reminder.getBody();
            valid &= body.contains(CalendarHelper.dueLabel(loan.getDueTime())) && body.contains("Google Calendar")
                    && body.contains("any participating KK hub") && !body.contains("Perdanasiswa") && !body.contains("GreenStride");
        }
        check(valid, "Every reminder has the exact MYT deadline, calendar option and current multi-KK instructions");
        for (Reminder reminder : queue) if (reminder.getLoanDay() == 3) check(reminder.getBody().contains("Late returns do not earn points")
                && !reminder.getBody().contains("earn 10 points"), "A reminder after the exact deadline does not promise on-time points");
        manager.getPreferences().setReminders("AUDIT-1", false);
        check(manager.buildReminderQueue().length == days.length - 1 && !new StudentPreferences().remindersEnabled("AUDIT-1"), "Email opt-out changes the reminder queue and persists to a text file");
        BorrowRecord optedOut = manager.findOpenRecordForUser("AUDIT-1");
        manager.getBorrowEmails().enqueue((Student) manager.findUserById("AUDIT-1"), optedOut);
        check("PENDING".equals(manager.getBorrowEmails().status("AUDIT-1")), "Borrow confirmations remain automatic when daily reminders are disabled");
        Files.writeString(Path.of("config.txt"), "AUTO_EMAIL=on\nAUTO_EMAIL_HOUR=0\nOSM_ROUTING=off\n");
        CountingManager counter = new CountingManager();
        MainApp.maybeSendDailyReminders(counter); MainApp.maybeSendDailyReminders(counter);
        check(counter.calls == 2, "Scheduler retries failures and discovers newly due reminders on the same day");
        Files.writeString(Path.of("config.txt"), "AUTO_EMAIL=off\nAUTO_EMAIL_HOUR=0\nOSM_ROUTING=off\n");
        MainApp.maybeSendDailyReminders(counter);
        check(counter.calls == 2, "Disabling automatic reminders is respected");

        failed = false;
        try { manager.unblockStudent("admin@um.edu.my", "audit11@siswa.um.edu.my", "LOC-KK9"); } catch (InvalidInputException expected) { failed = true; }
        check(failed && manager.findOpenRecordForUser("AUDIT-11") != null, "A committee return rejects non-hub KK9 without closing the loan");
        BorrowRecord returned = manager.unblockStudent("admin@um.edu.my", "audit11@siswa.um.edu.my", "LOC-KK2");
        check("LOC-KK2".equals(returned.getReturnLocId()) && "LOC-KK2".equals(manager.findContainerById(returned.getContainerId()).getHubLocId())
                && ((Student) manager.findUserById("AUDIT-11")).getRewardPoints() == 0, "Cross-hub committee return records the receiving hub, restores inventory and awards no points");
        manager.save();
        Files.writeString(Path.of(".env"), "EXTERNAL_SERVICES_MODE=mock\n");
        System.out.println("TOTAL: " + checks);
    }
}
