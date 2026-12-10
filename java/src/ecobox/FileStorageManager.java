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
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

/**
 * Reads and writes every .txt data file for the system.
 *
 * File formats (pipe separated, UTF-8):
 *   users.txt      STUDENT|userId|name|email|kkCode|points|plasticG|cycles|status|passwordHash
 *                  ADMIN|userId|name|email|kkCode|adminRole|phone|passwordHash
 *                  (passwordHash is optional: older lines get the demo password)
 *   containers.txt containerId|status|totalCycles|hubLocId
 *   locations.txt  locId|name|zone|lat|lng|availableStock|openHours
 *   colleges.txt   code|name|lat|lng|borrowed|returned|hub
 *   records.txt    recordId|userId|containerId|borrowLoc|returnLoc|borrowTime|dueTime|returnTime|photoHash|status
 *   reminders_log.txt recordId|loanDay|sentAt|email|kind   (one line per email already handled)
 *   student_preferences.txt userId|emailUpdates (owned by StudentPreferences; default true)
 *   profile_settings.txt userId|displayName|photoDataUrl|productUpdates|publicImpact|compactView
 *                  (TxtCodec-escaped fields; the image is stored as base64 text)
 *   config.txt     private KEY=value settings, including GEMINI_API_KEY; never submitted
 *   ../.env        ignored backend-only Gemini/Gmail credentials; never submitted
 *   ai_log.txt     [timestamp] PROMPT | REPLY
 *   esg_report.txt generated report
 *   map_data.json  generated map payload for the web 3D view
 *   return_photos/REC-xxx.jpg  photo uploaded with each return (admin gallery)
 */
public class FileStorageManager {
    public static final String USERS_FILE = "users.txt";
    public static final String CONTAINERS_FILE = "containers.txt";
    public static final String LOCATIONS_FILE = "locations.txt";
    public static final String COLLEGES_FILE = "colleges.txt";
    public static final String RECORDS_FILE = "records.txt";
    public static final String REMINDERS_FILE = "reminders_log.txt";
    public static final String AI_LOG_FILE = "ai_log.txt";
    public static final String PROFILES_FILE = "profile_settings.txt";
    /** Return photos the student uploaded, one JPEG per returned record. */
    public static final String RETURN_PHOTO_DIR = "return_photos";

    private static final DateTimeFormatter LOG_STAMP =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final EcoBoxManager manager;
    private final String[][] profiles = new String[EcoBoxManager.MAX_USERS][6];
    private int profileCount = 0;

    public FileStorageManager(EcoBoxManager manager) {
        this.manager = manager;
    }

    /** The JPEG for one returned record, or null when the id is not safe. */
    public static File returnPhotoFile(String recordId) {
        if (recordId == null || recordId.trim().isEmpty()) {
            return null;
        }
        String id = recordId.trim();
        for (int i = 0; i < id.length(); i++) {
            char c = id.charAt(i);
            boolean safe = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')
                    || (c >= '0' && c <= '9') || c == '-' || c == '_';
            if (!safe) {
                return null;
            }
        }
        return new File(RETURN_PHOTO_DIR, id + ".jpg");
    }

    /** Saves the photo the student sent with a return; false when it cannot be written. */
    public static boolean saveReturnPhoto(String recordId, byte[] jpeg) {
        File file = returnPhotoFile(recordId);
        if (file == null || jpeg == null || jpeg.length == 0) {
            return false;
        }
        File dir = file.getParentFile();
        if (dir != null && !dir.exists() && !dir.mkdirs()) {
            return false;
        }
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(jpeg);
            return true;
        } catch (IOException e) {
            System.out.println("[photos] could not save " + recordId + ": " + e.getMessage());
            return false;
        }
    }

    /** True when that returned record has an uploaded photo on disk. */
    public static boolean hasReturnPhoto(String recordId) {
        File file = returnPhotoFile(recordId);
        return file != null && file.isFile();
    }

    /** Loads every data file if it exists. Missing files are skipped. */
    public void loadAll() {
        loadUsers();
        loadContainers();
        loadLocations();
        loadColleges();
        loadRecords();
        loadReminderLog();
        loadProfiles();
    }

    /** Reloads account profile rows using the same escaped UTF-8 text convention as preferences. */
    private void loadProfiles() {
        profileCount = 0;
        try (BufferedReader reader = openReader(PROFILES_FILE)) {
            if (reader == null) return;
            String line;
            while ((line = reader.readLine()) != null) {
                String[] row = TxtCodec.split(line);
                if (row.length != 6 || manager.findUserById(row[0]) == null) continue;
                try { validateProfile(row); } catch (InvalidInputException e) { continue; }
                int index = profileIndex(row[0]);
                if (index < 0) {
                    if (profileCount == profiles.length) continue;
                    index = profileCount++;
                }
                profiles[index] = row;
            }
        } catch (IOException e) {
            throw new IllegalStateException("Could not reload profile settings.", e);
        }
    }

    private int profileIndex(String userId) {
        for (int i = 0; i < profileCount; i++) if (profiles[i][0].equals(userId)) return i;
        return -1;
    }

    /** Returns only this account's persisted profile; reminder preferences keep their existing store. */
    public String profileJson(User user) {
        int index = profileIndex(user.getUserId());
        String[] row = index < 0 ? new String[]{user.getUserId(), user.getName(), "", "false", "true", "false"} : profiles[index];
        return "{\"ok\":true," + Json.field("stored", index >= 0) + ",\"profile\":{" 
                + Json.field("displayName", row[1]) + "," + Json.field("photoDataUrl", row[2]) + ","
                + Json.field("emailUpdates", manager.getPreferences().remindersEnabled(user.getUserId())) + ","
                + Json.field("productUpdates", Boolean.parseBoolean(row[3])) + ","
                + Json.field("publicImpact", Boolean.parseBoolean(row[4])) + ","
                + Json.field("compactView", Boolean.parseBoolean(row[5])) + "}}";
    }

    /** Saves before updating the arrays, so a failed write is never reported as a saved profile. */
    public void saveProfile(User user, String displayName, String photo, String productUpdates,
                            String publicImpact, String compactView) throws InvalidInputException {
        String[] row = {user.getUserId(), displayName.trim(), photo, productUpdates, publicImpact, compactView};
        validateProfile(row);
        int index = profileIndex(user.getUserId());
        if (index < 0) index = profileCount;
        if (index >= profiles.length) throw new InvalidInputException("Profile capacity reached.");
        StringBuilder text = new StringBuilder();
        for (int i = 0; i < profileCount; i++) text.append(TxtCodec.join(i == index ? row : profiles[i])).append('\n');
        if (index == profileCount) text.append(TxtCodec.join(row)).append('\n');
        try {
            Path temporary = Path.of(PROFILES_FILE + ".tmp");
            Files.writeString(temporary, text, StandardCharsets.UTF_8);
            Files.move(temporary, Path.of(PROFILES_FILE), StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) { throw new InvalidInputException("Could not save profile settings. Please retry."); }
        profiles[index] = row;
        if (index == profileCount) profileCount++;
    }

    /** Accepts the same image types and 1.5 MB limit as the existing profile form. */
    private static void validateProfile(String[] row) throws InvalidInputException {
        if (row[1].length() > 120) throw new InvalidInputException("Display name must be 120 characters or fewer.");
        for (int i = 3; i < 6; i++) {
            if (!("true".equals(row[i]) || "false".equals(row[i]))) throw new InvalidInputException("Invalid profile preference.");
        }
        if (row[2].isEmpty()) return;
        int comma = row[2].indexOf(',');
        if (row[2].length() > 2_000_100 || comma < 0
                || !row[2].substring(0, comma).matches("data:image/(jpeg|png|webp|gif);base64")) {
            throw new InvalidInputException("Choose a JPG, PNG, WEBP or GIF profile photo smaller than 1.5 MB.");
        }
        try {
            int size = java.util.Base64.getDecoder().decode(row[2].substring(comma + 1)).length;
            if (size == 0 || size > 1_500_000) throw new IllegalArgumentException();
        } catch (IllegalArgumentException e) { throw new InvalidInputException("The profile photo is invalid or too large."); }
    }

    /** Rewrites every data file from the current arrays. */
    public void saveAll() {
        saveUsers();
        saveContainers();
        saveLocations();
        saveColleges();
        saveRecords();
        saveReminderLog();
    }

    private void loadUsers() {
        try (BufferedReader reader = openReader(USERS_FILE)) {
            if (reader == null) {
                return;
            }
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.trim().isEmpty()) {
                    continue;
                }
                String[] p = line.split("\\|", -1);
                if ("STUDENT".equals(p[0]) && p.length >= 9) {
                    manager.addUser(new Student(p[1], p[2], p[3], p[4],
                            parseInt(p[5]), parseInt(p[6]), parseInt(p[7]), p[8],
                            p.length >= 10 ? p[9] : null));
                } else if ("ADMIN".equals(p[0]) && p.length >= 7) {
                    manager.addUser(new Admin(p[1], p[2], p[3], p[4], p[5], p[6],
                            p.length >= 8 ? p[7] : null));
                }
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not read " + USERS_FILE + ": " + e.getMessage());
        }
    }

    private void loadContainers() {
        try (BufferedReader reader = openReader(CONTAINERS_FILE)) {
            if (reader == null) {
                return;
            }
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.trim().isEmpty()) {
                    continue;
                }
                String[] p = line.split("\\|", -1);
                if (p.length >= 3) {
                    manager.addContainer(new Container(p[0], p[1], parseInt(p[2]), p.length > 3 ? p[3] : ""));
                }
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not read " + CONTAINERS_FILE + ": " + e.getMessage());
        }
    }

    private void loadLocations() {
        try (BufferedReader reader = openReader(LOCATIONS_FILE)) {
            if (reader == null) {
                return;
            }
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.trim().isEmpty()) {
                    continue;
                }
                String[] p = line.split("\\|", -1);
                if (p.length >= 6) {
                    manager.addLocation(new LocationNode(p[0], p[1], p[2],
                            parseDouble(p[3]), parseDouble(p[4]), parseInt(p[5]),
                            p.length >= 7 ? p[6] : null));
                }
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not read " + LOCATIONS_FILE + ": " + e.getMessage());
        }
    }

    private void loadColleges() {
        try (BufferedReader reader = openReader(COLLEGES_FILE)) {
            if (reader == null) {
                return;
            }
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.trim().isEmpty()) {
                    continue;
                }
                String[] p = line.split("\\|", -1);
                if (p.length >= 7) {
                    manager.addCollege(new College(p[0], p[1], parseDouble(p[2]), parseDouble(p[3]),
                            parseInt(p[4]), parseInt(p[5]), "1".equals(p[6].trim())));
                }
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not read " + COLLEGES_FILE + ": " + e.getMessage());
        }
    }

    private void loadRecords() {
        try (BufferedReader reader = openReader(RECORDS_FILE)) {
            if (reader == null) {
                return;
            }
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.trim().isEmpty()) {
                    continue;
                }
                String[] p = line.split("\\|", -1);
                if (p.length >= 10) {
                    manager.addRecord(new BorrowRecord(p[0], p[1], p[2], p[3], p[4],
                            parseLong(p[5]), parseLong(p[6]), parseLong(p[7]), p[8], p[9]));
                }
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not read " + RECORDS_FILE + ": " + e.getMessage());
        }
    }

    private void loadReminderLog() {
        try (BufferedReader reader = openReader(REMINDERS_FILE)) {
            if (reader == null) {
                return;
            }
            String line;
            while ((line = reader.readLine()) != null) {
                manager.addReminderLogLine(line);
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not read " + REMINDERS_FILE + ": " + e.getMessage());
        }
    }

    private void saveReminderLog() {
        try (PrintWriter writer = openWriter(REMINDERS_FILE)) {
            for (int i = 0; i < manager.getReminderLogCount(); i++) {
                writer.println(manager.getReminderLogEntry(i));
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not write " + REMINDERS_FILE + ": " + e.getMessage());
        }
    }

    private void saveUsers() {
        try (PrintWriter writer = openWriter(USERS_FILE)) {
            for (int i = 0; i < manager.getUserCount(); i++) {
                writer.println(manager.getUser(i).toFileLine());
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not write " + USERS_FILE + ": " + e.getMessage());
        }
    }

    private void saveContainers() {
        try (PrintWriter writer = openWriter(CONTAINERS_FILE)) {
            for (int i = 0; i < manager.getContainerCount(); i++) {
                writer.println(manager.getContainer(i).toFileLine());
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not write " + CONTAINERS_FILE + ": " + e.getMessage());
        }
    }

    private void saveLocations() {
        try (PrintWriter writer = openWriter(LOCATIONS_FILE)) {
            for (int i = 0; i < manager.getStoredLocationCount(); i++) {
                writer.println(manager.getStoredLocation(i).toFileLine());
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not write " + LOCATIONS_FILE + ": " + e.getMessage());
        }
    }

    /** Public so the manager can persist a freshly seeded college list on upgrade. */
    public void saveColleges() {
        try (PrintWriter writer = openWriter(COLLEGES_FILE)) {
            for (int i = 0; i < manager.getCollegeCount(); i++) {
                writer.println(manager.getCollege(i).toFileLine());
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not write " + COLLEGES_FILE + ": " + e.getMessage());
        }
    }

    private void saveRecords() {
        try (PrintWriter writer = openWriter(RECORDS_FILE)) {
            for (int i = 0; i < manager.getRecordCount(); i++) {
                writer.println(manager.getRecord(i).toFileLine());
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not write " + RECORDS_FILE + ": " + e.getMessage());
        }
    }

    /** Appends one AI question/answer pair to ai_log.txt. */
    public void appendAiLog(String prompt, String reply) {
        try (PrintWriter writer = openAppender(AI_LOG_FILE)) {
            writer.println("[" + LocalDateTime.now().format(LOG_STAMP) + "] "
                    + oneLine(prompt) + " | " + oneLine(reply));
        } catch (IOException e) {
            System.out.println("[storage] Could not write " + AI_LOG_FILE + ": " + e.getMessage());
        }
    }

    /**
     * Reads one KEY=value line from config.txt (e.g. MAPS_API_KEY), or
     * returns an empty string when the file or key is missing.
     */
    public static String readConfigValue(String wantedKey) {
        String env = RuntimeEnv.get(wantedKey);
        if (!env.isEmpty()) return env;
        return readConfigValueFrom("config.txt", wantedKey);
    }

    /**
     * Reads a secret only from the backend environment or ignored local .env.
     * No fallback to config.txt or smtp.local.txt is permitted.
     */
    public static String readSecret(String wantedKey) {
        return RuntimeEnv.get(wantedKey);
    }

    private static String readConfigValueFrom(String fileName, String wantedKey) {
        try (BufferedReader reader = openReader(fileName)) {
            if (reader == null) {
                return "";
            }
            String line;
            while ((line = reader.readLine()) != null) {
                line = line.trim();
                if (line.isEmpty() || line.startsWith("#")) {
                    continue;
                }
                int eq = line.indexOf('=');
                if (eq > 0 && line.substring(0, eq).trim().equalsIgnoreCase(wantedKey)) {
                    return line.substring(eq + 1).trim();
                }
            }
        } catch (IOException e) {
            System.out.println("[storage] Could not read " + fileName + ": " + e.getMessage());
        }
        return "";
    }

    /** Keeps the photo decision associated with its return, without recording image bytes. */
    public void appendReturnCheck(String recordId, String verification) {
        try (PrintWriter writer = openAppender("return_checks.txt")) {
            writer.println(TxtCodec.join(new String[]{recordId, String.valueOf(EcoBoxManager.nowSeconds()), verification}));
        } catch (IOException e) { System.out.println("[photos] Could not write return check audit."); }
    }

    /** Writes a generated report (esg_report.txt, map_data.json, ...). */
    public void writeReport(String fileName, String content) {
        try (PrintWriter writer = openWriter(fileName)) {
            writer.print(content);
        } catch (IOException e) {
            System.out.println("[storage] Could not write " + fileName + ": " + e.getMessage());
        }
    }

    private static BufferedReader openReader(String fileName) throws IOException {
        File file = new File(fileName);
        if (!file.exists()) {
            return null;
        }
        return new BufferedReader(new InputStreamReader(
                new FileInputStream(file), StandardCharsets.UTF_8));
    }

    private static PrintWriter openWriter(String fileName) throws IOException {
        return new PrintWriter(new OutputStreamWriter(
                new FileOutputStream(fileName), StandardCharsets.UTF_8));
    }

    private static PrintWriter openAppender(String fileName) throws IOException {
        return new PrintWriter(new OutputStreamWriter(
                new FileOutputStream(fileName, true), StandardCharsets.UTF_8));
    }

    private static int parseInt(String text) {
        try {
            return Integer.parseInt(text.trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static long parseLong(String text) {
        try {
            return Long.parseLong(text.trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static double parseDouble(String text) {
        try {
            return Double.parseDouble(text.trim());
        } catch (NumberFormatException e) {
            return 0.0;
        }
    }

    private static String oneLine(String text) {
        if (text == null) {
            return "";
        }
        return text.replace("\r", " ").replace("\n", " ");
    }
}
