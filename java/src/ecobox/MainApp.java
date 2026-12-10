package ecobox;

import java.io.IOException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Scanner;

/**
 * Entry point. Loads the .txt data, starts the optional web bridge, then runs
 * a complete Scanner text menu for students and admins. Invalid input is
 * re-prompted instead of crashing.
 */
public class MainApp {
    private static final Scanner INPUT = new Scanner(System.in);
    private static final DateTimeFormatter STAMP =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm 'MYT'").withZone(ZoneId.of("Asia/Kuala_Lumpur"));
    private static final int DEFAULT_PORT = 8765;
    private static final String DIVIDER = "------------------------------------------------------------";

    public static void main(String[] args) {
        boolean apiOnly = false;
        boolean openBrowser = false;
        boolean remindersOnly = false;
        int port = DEFAULT_PORT;
        String configuredPort = FileStorageManager.readConfigValue("PORT");
        if (!configuredPort.isEmpty()) {
            port = parsePort(configuredPort, port);
        }
        for (int i = 0; i < args.length; i++) {
            if ("--api-only".equalsIgnoreCase(args[i]) || "--web".equalsIgnoreCase(args[i])) {
                apiOnly = true;
            } else if ("--open".equalsIgnoreCase(args[i])) {
                openBrowser = true;
            } else if ("--reminders".equalsIgnoreCase(args[i])) {
                remindersOnly = true;
            } else if ("--port".equalsIgnoreCase(args[i]) && i + 1 < args.length) {
                port = parsePort(args[i + 1], port);
                i++;
            }
        }

        EcoBoxManager manager = new EcoBoxManager();
        manager.load();
        if (manager.seedIfEmpty()) {
            System.out.println("First run: demo users, stalls, containers and records were created.");
        }
        manager.startBorrowEmailDelivery();
        int blocked = manager.checkOverdueAccounts();
        if (blocked > 0) {
            System.out.println(blocked + " account(s) were auto-blocked for overdue returns.");
        }

        // One-shot mode for Task Scheduler: send today's reminders and exit.
        if (remindersOnly) {
            if (!manager.getMailHelper().isConfigured()) {
                System.out.println("[reminders] Email is not configured. Add SMTP_USER and SMTP_APP_PASSWORD.");
                return;
            }
            int sent = manager.sendDueRemindersAutomatically();
            System.out.println("[reminders] " + sent + " reminder email(s) sent.");
            return;
        }

        // Try the configured port, then the next nine, so a busy port never stops the demo.
        WebServerBridge bridge = null;
        for (int attempt = 0; attempt < 10 && bridge == null; attempt++) {
            WebServerBridge candidate = new WebServerBridge(manager, port + attempt);
            try {
                candidate.start();
                bridge = candidate;
            } catch (IOException e) {
                System.out.println("Port " + (port + attempt) + " is busy, trying the next one...");
            }
        }
        boolean apiStarted = bridge != null;
        if (apiStarted) {
            String url = "http://localhost:" + bridge.getPort();
            if (bridge.hasWebsite()) {
                System.out.println("Web GUI running at " + url + "  (same data as this console)");
            } else {
                System.out.println("Web API running at " + url + "/api/health");
                System.out.println("Build the website once (ai-studio-app: npm run build) to get the GUI on this port.");
            }
            if (openBrowser) {
                openInBrowser(url);
            }
        } else {
            System.out.println("Web GUI could not start (no free port from " + port
                    + "). Console mode still works.");
        }

        if (apiOnly) {
            if (!apiStarted) {
                System.exit(1);
            }
            runApiOnly(manager, bridge);
            return;
        }

        // Console menu mode also gets the daily email job, so closing the
        // browser but keeping this window open still sends reminders.
        startReminderThread(manager);

        try {
            mainMenu(manager);
        } finally {
            if (bridge != null) {
                bridge.stop();
            }
            INPUT.close();
        }
    }

    private static int parsePort(String text, int fallback) {
        try {
            int value = Integer.parseInt(text.trim());
            return value > 0 && value < 65536 ? value : fallback;
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    /** Opens the GUI in the default browser (used by the one-click launcher). */
    private static void openInBrowser(String url) {
        try {
            if (java.awt.Desktop.isDesktopSupported()
                    && java.awt.Desktop.getDesktop().isSupported(java.awt.Desktop.Action.BROWSE)) {
                java.awt.Desktop.getDesktop().browse(java.net.URI.create(url));
            }
        } catch (Exception e) {
            System.out.println("Open " + url + " in your browser.");
        }
    }

    /**
     * Headless mode used by the desktop launcher and the web GUI: keeps the
     * JSON API alive, re-runs the day-10 overdue sweep every minute, and sends
     * the day's reminder emails once (AUTO_EMAIL=on in config.txt).
     */
    private static void runApiOnly(EcoBoxManager manager, WebServerBridge bridge) {
        System.out.println("Web mode. Open http://localhost:" + bridge.getPort() + " in your browser.");
        System.out.println("Press Ctrl+C to stop.");
        try {
            while (true) {
                Thread.sleep(60_000L);
                try {
                    manager.startBorrowEmailDelivery();
                    manager.checkOverdueAccounts();
                    maybeSendDailyReminders(manager);
                } catch (RuntimeException e) {
                    System.out.println("[reminders] Automatic job failed; the website remains available and the next minute will retry.");
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            bridge.stop();
        }
    }

    /**
     * Background version of the daily job for the console mode: sweeps overdue
     * accounts and sends today's reminders once, without blocking the menu.
     */
    private static void startReminderThread(final EcoBoxManager manager) {
        Thread worker = new Thread(() -> {
            while (true) {
                try {
                    Thread.sleep(60_000L);
                    synchronized (manager) {
                        manager.startBorrowEmailDelivery();
                        manager.checkOverdueAccounts();
                        maybeSendDailyReminders(manager);
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return;
                } catch (RuntimeException e) {
                    System.out.println("[reminders] automatic job failed: " + e.getMessage());
                }
            }
        }, "ecobox-daily-reminders");
        worker.setDaemon(true);
        worker.start();
    }

    /** Checks after the Malaysia-time send hour; the persisted record/day log prevents duplicates. */
    static void maybeSendDailyReminders(EcoBoxManager manager) {
        String mode = FileStorageManager.readConfigValue("AUTO_EMAIL").trim();
        if (!"on".equalsIgnoreCase(mode) && !"true".equalsIgnoreCase(mode)) {
            return;
        }
        int hour = 9;
        String hourText = FileStorageManager.readConfigValue("AUTO_EMAIL_HOUR").trim();
        if (!hourText.isEmpty()) {
            try {
                hour = Math.max(0, Math.min(23, Integer.parseInt(hourText)));
            } catch (NumberFormatException ignored) {
                // keep the default hour
            }
        }
        java.time.ZonedDateTime now = java.time.ZonedDateTime.now(java.time.ZoneId.of("Asia/Kuala_Lumpur"));
        if (now.getHour() < hour) return;
        int sent = manager.sendDueRemindersAutomatically();
        if (sent > 0) {
            System.out.println("[reminders] " + sent + " reminder email(s) sent automatically.");
        }
    }

    // ------------------------------------------------------------- main menu

    private static void mainMenu(EcoBoxManager manager) {
        boolean running = true;
        while (running) {
            System.out.println();
            System.out.println("========== UM EcoBox ==========");
            System.out.println("1. Student login");
            System.out.println("2. Admin login");
            System.out.println("3. Public programme info and stall stock");
            System.out.println("4. Register a new student account");
            System.out.println("0. Exit");
            int choice = readInt("Choose: ");
            switch (choice) {
                case 1:
                    loginStudent(manager);
                    break;
                case 2:
                    loginAdmin(manager);
                    break;
                case 3:
                    printPublicInfo(manager);
                    break;
                case 4:
                    registerFlow(manager);
                    break;
                case 0:
                    System.out.println("Goodbye. All data is saved in .txt files.");
                    running = false;
                    break;
                default:
                    System.out.println("Unknown option.");
                    break;
            }
        }
    }

    private static void loginStudent(EcoBoxManager manager) {
        String email = readText("UM email (e.g. u2301234@siswa.um.edu.my): ");
        String password = readText("Password (demo accounts: ecobox123): ");
        try {
            User user = manager.login(email, password);
            if (!(user instanceof Student)) {
                System.out.println("That is an admin account. Use option 2.");
                return;
            }
            studentMenu(manager, (Student) user);
        } catch (InvalidLoginException e) {
            System.out.println("Login failed: " + e.getMessage());
        }
    }

    private static void loginAdmin(EcoBoxManager manager) {
        String email = readText("Admin email (e.g. admin@um.edu.my): ");
        String password = readText("Password (demo: ecobox123): ");
        try {
            User user = manager.login(email, password);
            if (!(user instanceof Admin)) {
                System.out.println("That is a student account. Use option 1.");
                return;
            }
            adminMenu(manager, (Admin) user);
        } catch (InvalidLoginException e) {
            System.out.println("Login failed: " + e.getMessage());
        }
    }

    private static void registerFlow(EcoBoxManager manager) {
        String name = readText("Full name: ");
        String email = readText("UM student email (...@siswa.um.edu.my): ");
        String kkCode = readText("Residential college (KK1-KK13; KK9/KK13 have no hub): ");
        String password = readText("Choose a password (6+ characters): ");
        try {
            Student student = manager.registerStudent(name, email, kkCode, password);
            System.out.println("Account " + student.getUserId() + " created. You can log in now.");
        } catch (InvalidInputException e) {
            System.out.println("Cannot register: " + e.getMessage());
        }
    }

    // ---------------------------------------------------------- student menu

    private static void studentMenu(EcoBoxManager manager, Student student) {
        boolean running = true;
        while (running) {
            System.out.println();
            System.out.println(DIVIDER);
            System.out.println(student.getDashboardInfo());
            if (!student.canBorrow()) {
                System.out.println("ACCOUNT BLOCKED - contact PIC: " + manager.getPicContact());
                System.out.println("Return the container to the PIC to be unblocked.");
            }
            System.out.println(DIVIDER);
            System.out.println("1. Borrow a container");
            System.out.println("2. Return a container (photo check)");
            System.out.println("3. Ask the EcoBox AI assistant");
            System.out.println("4. My borrow history");
            System.out.println("0. Logout");
            int choice = readInt("Choose: ");
            switch (choice) {
                case 1:
                    borrowFlow(manager, student);
                    break;
                case 2:
                    returnFlow(manager, student);
                    break;
                case 3:
                    aiRouteFlow(manager, student);
                    break;
                case 4:
                    printHistory(manager, student);
                    break;
                case 0:
                    running = false;
                    break;
                default:
                    System.out.println("Unknown option.");
                    break;
            }
        }
    }

    private static void borrowFlow(EcoBoxManager manager, Student student) {
        if (!student.canBorrow()) {
            System.out.println("Borrow blocked. Account " + student.getUserId()
                    + " is BLOCKED. Contact the PIC at " + manager.getPicContact() + ".");
            return;
        }
        System.out.println("Stalls:");
        for (int i = 0; i < manager.getLocationCount(); i++) {
            LocationNode l = manager.getLocation(i);
            System.out.println("  " + l.getLocId() + " - " + l.getName()
                    + " (" + l.getZone() + ", stock " + l.getAvailableStock() + ")");
        }
        String locId = readText("Borrow hub id (e.g. LOC-KK1): ");
        String containerId = readText("Container id printed on the lid (e.g. KK2-01): ");
        try {
            BorrowRecord record = manager.borrow(student.getEmail(), containerId, locId);
            System.out.println("Borrowed " + record.getContainerId() + " at "
                    + formatTime(record.getBorrowTime()) + ". Due by "
                    + formatTime(record.getDueTime()) + ".");
        } catch (AccountBlockedException e) {
            System.out.println("Blocked: " + e.getMessage());
        } catch (ContainerUnavailableException e) {
            System.out.println("Cannot borrow: " + e.getMessage());
        } catch (BorrowLimitException e) {
            System.out.println("Limit reached: " + e.getMessage());
        } catch (InvalidInputException e) {
            System.out.println("Cannot borrow: " + e.getMessage());
        }
    }

    private static void returnFlow(EcoBoxManager manager, Student student) {
        if (!student.canBorrow()) {
            System.out.println("Self-return blocked. Return the container to the PIC at "
                    + manager.getPicContact() + " to be unblocked.");
            return;
        }
        BorrowRecord[] mine = manager.getStudentRecords(student.getUserId());
        boolean anyOpen = false;
        System.out.println("Open borrows:");
        for (int i = 0; i < mine.length; i++) {
            if (mine[i].isOpen()) {
                anyOpen = true;
                System.out.println("  " + mine[i].getContainerId()
                        + " from " + mine[i].getBorrowLocId()
                        + " since " + formatTime(mine[i].getBorrowTime())
                        + " (due " + formatTime(mine[i].getDueTime()) + ")");
            }
        }
        if (!anyOpen) {
            System.out.println("  none");
            return;
        }
        String containerId = readText("Container id being returned: ");
        System.out.println("Return point:");
        for (int i = 0; i < manager.getLocationCount(); i++) {
            LocationNode l = manager.getLocation(i);
            System.out.println("  " + l.getLocId() + " - " + l.getName());
        }
        String locId = readText("Return location id (e.g. LOC-KK2): ");
        String photoPath = readText("Path to a fresh camera JPEG of the container: ");
        try {
            java.nio.file.Path imagePath = java.nio.file.Path.of(photoPath);
            if (java.nio.file.Files.size(imagePath) > 3_000_000) throw new InvalidReturnPhotoException("Use a JPEG smaller than 3 MB.");
            EcoBoxManager.ReturnReceipt receipt = manager.returnContainer(student.getEmail(), containerId, locId, java.nio.file.Files.readAllBytes(imagePath));
            BorrowRecord record = receipt.record;
            System.out.println("Image check mode: " + JsonValue.parse(receipt.verification).getString("mode", "unknown"));
            boolean onTime = record.getReturnTime() <= record.getDueTime();
            System.out.println("Returned " + record.getContainerId() + " at "
                    + formatTime(record.getReturnTime()) + ".");
            if (onTime) {
                System.out.println("On time: +" + EcoBoxManager.POINTS_PER_RETURN
                        + " points, +" + EcoBoxManager.GRAMS_PER_CYCLE + " g plastic saved.");
            } else {
                System.out.println("Late return: no points awarded.");
            }
        } catch (AccountBlockedException e) {
            System.out.println("Blocked: " + e.getMessage());
        } catch (InvalidReturnPhotoException e) {
            System.out.println("Photo rejected: " + e.getMessage());
        } catch (InvalidInputException e) {
            System.out.println("Cannot return: " + e.getMessage());
        } catch (EcoBoxException e) {
            System.out.println("Image service unavailable: " + e.getMessage());
        } catch (IOException | RuntimeException e) {
            System.out.println("Could not read the photo. Take a JPEG and try again.");
        }
    }

    private static void aiRouteFlow(EcoBoxManager manager, Student student) {
        System.out.println("Examples: Where can I get a box?  When is my box due?  How can I cut more plastic?");
        String question = readText("Your question: ");
        try {
            String reply = manager.askAssistant(student, question, 0, 0, false);
            System.out.println();
            System.out.println("AI assistant:");
            System.out.println(reply);
            System.out.println("(Saved to ai_log.txt)");
        } catch (AIServiceException e) {
            System.out.println("AI service offline (" + e.getMessage() + ") - answering from live data:");
            System.out.println(manager.answerOffline(student, question, 0, 0, false));
        } catch (InvalidInputException e) {
            System.out.println(e.getMessage());
        }
    }

    private static void printHistory(EcoBoxManager manager, Student student) {
        BorrowRecord[] mine = manager.getStudentRecords(student.getUserId());
        if (mine.length == 0) {
            System.out.println("No records yet.");
            return;
        }
        System.out.printf("%-8s %-10s %-8s %-8s %-16s %-16s %s%n",
                "Record", "Container", "From", "To", "Borrowed", "Returned", "Status");
        for (int i = 0; i < mine.length; i++) {
            BorrowRecord r = mine[i];
            System.out.printf("%-8s %-10s %-8s %-8s %-16s %-16s %s%n",
                    r.getRecordId(), r.getContainerId(), r.getBorrowLocId(),
                    r.getReturnLocId(), formatTime(r.getBorrowTime()),
                    formatTime(r.getReturnTime()), r.getStatus());
        }
    }

    // ------------------------------------------------------------ admin menu

    private static void adminMenu(EcoBoxManager manager, Admin admin) {
        boolean running = true;
        while (running) {
            System.out.println();
            System.out.println(DIVIDER);
            System.out.println(admin.getDashboardInfo());
            System.out.println(DIVIDER);
            System.out.println("1. Pending returns");
            System.out.println("2. Run overdue check now");
            System.out.println("3. Blocked accounts");
            System.out.println("4. Confirm PIC return and unblock a student");
            System.out.println("5. Export ESG report (esg_report.txt)");
            System.out.println("6. Export map data (map_data.json)");
            System.out.println("7. AI sustainability summary");
            System.out.println("0. Logout");
            int choice = readInt("Choose: ");
            switch (choice) {
                case 1:
                    printPending(manager);
                    break;
                case 2: {
                    int blocked = manager.checkOverdueAccounts();
                    System.out.println(blocked + " new account(s) blocked.");
                    break;
                }
                case 3:
                    printBlocked(manager);
                    break;
                case 4:
                    unblockFlow(manager, admin);
                    break;
                case 5: {
                    manager.exportEsgReport();
                    System.out.println("Report written to esg_report.txt");
                    break;
                }
                case 6: {
                    manager.exportMapData();
                    System.out.println("Map payload written to map_data.json");
                    break;
                }
                case 7: {
                    try {
                        System.out.println(manager.askSustainabilitySummary());
                        System.out.println("(Saved to ai_log.txt)");
                    } catch (AIServiceException e) {
                        System.out.println("AI service offline (" + e.getMessage() + ") - summary from live data:");
                        System.out.println(manager.summaryOffline());
                    }
                    break;
                }
                case 0:
                    running = false;
                    break;
                default:
                    System.out.println("Unknown option.");
                    break;
            }
        }
    }

    private static void printPending(EcoBoxManager manager) {
        BorrowRecord[] open = manager.getOpenRecords();
        if (open.length == 0) {
            System.out.println("No containers are currently out.");
            return;
        }
        long now = System.currentTimeMillis() / 1000L;
        for (int i = 0; i < open.length; i++) {
            BorrowRecord r = open[i];
            long hoursOut = (now - r.getBorrowTime()) / 3600L;
            User u = manager.findUserById(r.getUserId());
            String name = u == null ? r.getUserId() : u.getName();
            System.out.println("  " + r.getContainerId() + " | " + name
                    + " | from " + r.getBorrowLocId()
                    + " | " + hoursOut + " h out"
                    + (now > r.getDueTime() ? "  <-- OVERDUE" : ""));
        }
    }

    private static void printBlocked(EcoBoxManager manager) {
        Student[] blocked = manager.getBlockedStudents();
        if (blocked.length == 0) {
            System.out.println("No blocked accounts.");
            return;
        }
        for (int i = 0; i < blocked.length; i++) {
            System.out.println("  " + blocked[i].getUserId() + " | " + blocked[i].getName()
                    + " | " + blocked[i].getKkCode() + " | " + blocked[i].getEmail());
        }
    }

    private static void unblockFlow(EcoBoxManager manager, Admin admin) {
        printBlocked(manager);
        String studentEmail = readText("Student email to unblock: ");
        String returnHub = readText("Receiving hub id (e.g. LOC-KK2): ");
        try {
            BorrowRecord closed = manager.unblockStudent(admin.getEmail(), studentEmail, returnHub);
            if (closed == null) {
                System.out.println("Account set to ACTIVE. No open record was found to close.");
            } else {
                System.out.println("Closed " + closed.getContainerId()
                        + ", container freed, account ACTIVE (no points awarded).");
            }
        } catch (InvalidInputException e) {
            System.out.println("Cannot unblock: " + e.getMessage());
        }
    }

    // ---------------------------------------------------------------- public

    private static void printPublicInfo(EcoBoxManager manager) {
        System.out.println();
        System.out.println("UM EcoBox - reusable container programme");
        System.out.println(DIVIDER);
        System.out.println("Deposit is paid and refunded offline at a participating KK hub.");
        System.out.println("Return window: 3 days (72 hours). Blocked on day 10 if still out.");
        System.out.println("Reminder emails: day 1-3. Overdue warnings: daily from day 4 to day 10.");
        System.out.println("On-time return: +10 points and 30 g plastic saved.");
        System.out.println("Return requires a live photo (one unique photo per return).");
        System.out.println("PIC contact: " + manager.getPicContact());
        System.out.println();
        System.out.println("Stall stock now:");
        System.out.print(manager.buildStockListText());
        System.out.println("Completed cycles: " + manager.countCompletedCycles()
                + " | Plastic saved: " + manager.countTotalPlasticG() + " g");
        System.out.println("Blocked accounts: " + manager.getBlockedStudents().length);
    }

    // --------------------------------------------------------------- helpers

    private static String formatTime(long epochSeconds) {
        if (epochSeconds <= 0) {
            return "-";
        }
        return STAMP.format(Instant.ofEpochSecond(epochSeconds));
    }

    private static int readInt(String label) {
        while (true) {
            System.out.print(label);
            if (!INPUT.hasNextLine()) return 0;
            String line = INPUT.nextLine().trim();
            try {
                return Integer.parseInt(line);
            } catch (NumberFormatException e) {
                System.out.println("Please enter a number.");
            }
        }
    }

    private static String readText(String label) {
        while (true) {
            System.out.print(label);
            if (!INPUT.hasNextLine()) return "";
            String line = INPUT.nextLine().trim();
            if (!line.isEmpty()) {
                return line;
            }
            System.out.println("Input cannot be empty.");
        }
    }
}
