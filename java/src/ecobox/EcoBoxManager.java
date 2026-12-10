package ecobox;

/**
 * Core controller. Owns every object in fixed-size plain arrays plus a manual
 * counter per array (no ArrayList / HashMap anywhere). All business rules for
 * accounts, borrowing, returning, blocking, stall ranking, the KK league,
 * reports and the AI assistant live here. Both the console menu (MainApp) and
 * the web GUI (WebServerBridge) call these methods, so there is one source of
 * truth.
 */
public class EcoBoxManager {
    public static final int MAX_USERS = 200;
    public static final int MAX_CONTAINERS = 300;
    public static final int MAX_LOCATIONS = 50;
    public static final int MAX_RECORDS = 1000;
    public static final int MAX_COLLEGES = 30;

    public static final long BORROW_HOURS = 72;
    public static final long BLOCK_AFTER_HOURS = 240;
    /** One reminder email per day on loan days 1-3 (the 3-day window). */
    public static final int[] REMINDER_DAYS = {1, 2, 3};
    /** One overdue warning per day from day 4; day 10 is the final warning before the block. */
    public static final int[] WARNING_DAYS = {4, 5, 6, 7, 8, 9, 10};
    public static final int FINAL_WARNING_DAY = 10;
    public static final int MAX_REMINDER_LOG = 4000;
    public static final String HUB_LOCATION_ID = "LOC-KK1";
    public static final String HUB_LOCATION_NAME = "KK1 EcoBox hub";
    public static final String HUB_ZONE = "KK1";
    /** Novi Kafe's real OpenStreetMap position, next to Kompleks Perdanasiswa. */
    public static final double HUB_LATITUDE = 3.1174119;
    public static final double HUB_LONGITUDE = 101.6593829;
    /** The hub is drawn as a college marker with the KPS code, in its own colour. */
    public static final String HUB_COLLEGE_CODE = "KK1";
    public static final int POINTS_PER_RETURN = 10;
    public static final int GRAMS_PER_CYCLE = 30;
    public static final int DEPOSIT_RM = 5;
    /** Set to 15 for production; 0 keeps the class demo fast. */
    public static final long COOLDOWN_MINUTES = 0;

    /** Walking speed (metres per minute) and detour factor for walk estimates. */
    public static final double WALK_M_PER_MIN = 80.0;
    public static final double DETOUR_FACTOR = 1.25;

    public static final String STUDENT_EMAIL_DOMAIN = "@siswa.um.edu.my";

    private final User[] users = new User[MAX_USERS];
    private int userCount = 0;

    private final Container[] containers = new Container[MAX_CONTAINERS];
    private int containerCount = 0;

    private final LocationNode[] locations = new LocationNode[MAX_LOCATIONS];
    private int locationCount = 0;

    private final BorrowRecord[] records = new BorrowRecord[MAX_RECORDS];
    private int recordCount = 0;

    private final College[] colleges = new College[MAX_COLLEGES];
    private int collegeCount = 0;

    private final FileStorageManager storage = new FileStorageManager(this);
    private final AIHelper aiHelper = new AIHelper(storage);
    private final MailHelper mailHelper = new MailHelper();
    private final BorrowEmailOutbox borrowEmails = new BorrowEmailOutbox(mailHelper);
    private final StudentPreferences preferences = new StudentPreferences();

    /** "recordId|dayKey" entries already emailed (plain array, no collections). */
    private final String[] reminderLog = new String[MAX_REMINDER_LOG];
    private int reminderLogCount = 0;

    // ---------------------------------------------------------------- startup

    /** Loads every .txt data file back into the arrays. */
    public void load() {
        storage.loadAll();
        if (collegeCount == 0) seedColleges();
        if (userCount > 0 || containerCount > 0 || locationCount > 0 || recordCount > 0) {
            initializeKkNetwork();
            KkDataMigration.reconcile(this);
        }
        // Recover a confirmation if a crash occurred between committing a loan and queuing its email.
        for (int i = 0; i < recordCount; i++) {
            if (records[i].isOpen()) {
                User u = findUserById(records[i].getUserId());
                if (u instanceof Student) borrowEmails.enqueue((Student) u, records[i]);
            }
        }
    }

    /** Rewrites every data file after a state change. */
    public void save() {
        storage.saveAll();
    }

    /**
     * Creates a small demo campus on the very first run so the evaluator can
     * log in immediately. Existing data is never overwritten.
     */
    public boolean seedIfEmpty() {
        if (userCount > 0 || containerCount > 0 || locationCount > 0 || recordCount > 0) return false;
        if (collegeCount == 0) seedColleges();
        addUser(new Admin("A001", "Recycle Club PIC", "admin@um.edu.my", "COMMITTEE", "Committee PIC", "+6011-63108100", null));
        addUser(new Student("U001", "Wu Xinyi", "u2301234@siswa.um.edu.my", "KK1", 0, 0, 0, Student.STATUS_ACTIVE, null));
        addUser(new Student("U002", "Ali Rahman", "u2305678@siswa.um.edu.my", "KK9", 0, 0, 0, Student.STATUS_ACTIVE, null));
        addUser(new Student("U003", "Mei Ling", "u2309999@siswa.um.edu.my", "KK13", 0, 0, 0, Student.STATUS_ACTIVE, null));
        initializeKkNetwork();
        save();
        return true;
    }

    /**
     * The 13 UM residential colleges plus a participating KK hub, with real OpenStreetMap
     * positions and pilot borrow/return numbers. Seeds only when colleges.txt
     * is empty, so the map layer survives upgrades without duplicating rows.
     */
    private void seedColleges() {
        if (collegeCount > 0) return;
        addCollege(new College("KK1", "Kolej Kediaman Pertama (KK1)", 3.1174119, 101.6593829, 0, 0, true));
        addCollege(new College("KK2", "Kolej Kediaman Tuanku Bahiyah (KK2)", 3.1176356, 101.6572283, 0, 0, true));
        addCollege(new College("KK3", "Kolej Kediaman Tuanku Kurshiah (KK3)", 3.1240943, 101.6504647, 0, 0, true));
        addCollege(new College("KK4", "Kolej Kediaman Bestari (KK4)", 3.1250431, 101.6493967, 0, 0, true));
        addCollege(new College("KK5", "Kolej Kediaman Dayasari (KK5)", 3.1275159, 101.6585124, 0, 0, true));
        addCollege(new College("KK6", "Kolej Kediaman Ibnu Sina (KK6)", 3.1150023, 101.6550284, 0, 0, true));
        addCollege(new College("KK7", "Kolej Kediaman Za'ba (KK7)", 3.1262029, 101.6506193, 0, 0, true));
        addCollege(new College("KK8", "Kolej Kediaman Kinabalu (KK8)", 3.1298951, 101.649322, 0, 0, true));
        addCollege(new College("KK9", "Kolej Kediaman Tun Syed Zahiruddin (KK9)", 3.1211905, 101.6454484, 0, 0, false));
        addCollege(new College("KK10", "Kolej Kediaman Tun Ahmad Zaidi (KK10)", 3.1311017, 101.6503828, 0, 0, true));
        addCollege(new College("KK11", "Kolej Kediaman Raja Ungku Aziz (KK11)", 3.1295165, 101.6608715, 0, 0, true));
        addCollege(new College("KK12", "Kolej Kediaman Raja Dr. Nazrin Shah (KK12)", 3.1254031, 101.6606876, 0, 0, true));
        addCollege(new College("KK13", "Kolej Kediaman Ke-13 (KK13)", 3.1203465, 101.6402973, 0, 0, false));
    }


    /** One-time upgrade preserves accounts/history and assigns inventory to eleven KK hubs. */
    private synchronized void initializeKkNetwork() {
        boolean first = !new java.io.File("schema_version.txt").isFile();
        if (first) {
            try {
                java.nio.file.Path backup = java.nio.file.Path.of("migration_backup_v21");
                java.nio.file.Files.createDirectories(backup);
                String[] files = {"users.txt", "containers.txt", "locations.txt", "colleges.txt", "records.txt"};
                for (int i = 0; i < files.length; i++) if (java.nio.file.Files.isRegularFile(java.nio.file.Path.of(files[i]))) {
                    java.nio.file.Files.copy(java.nio.file.Path.of(files[i]), backup.resolve(files[i]), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
                }
            } catch (java.io.IOException e) { throw new IllegalStateException("Cannot back up legacy data; migration stopped.", e); }
        }
        // Remove the old KPS map category, retaining historical location/record identifiers.
        int kept = 0;
        for (int i = 0; i < collegeCount; i++) if (colleges[i].getCode().matches("KK(?:[1-9]|1[0-3])")) colleges[kept++] = colleges[i];
        collegeCount = kept;
        for (int i = 0; i < userCount; i++) if (users[i] instanceof Student && findCollege(users[i].getKkCode()) == null) users[i].setKkCode("UNASSIGNED");
        for (int i = 0; i < collegeCount; i++) {
            College c = colleges[i];
            if (!c.isHub()) continue;
            if (findLocationById("LOC-" + c.getCode()) == null) addLocation(new LocationNode("LOC-" + c.getCode(), c.getCode() + " EcoBox hub", c.getCode(), c.getLatitude(), c.getLongitude(), 0, "08:00-20:00"));
        }
        for (int i = 0; i < containerCount; i++) {
            LocationNode current = findLocationById(containers[i].getHubLocId());
            if (current == null || !current.isParticipating()) {
                LocationNode best = null;
                int smallest = Integer.MAX_VALUE;
                for (int j = 0; j < locationCount; j++) if (locations[j].isParticipating()) {
                    int n = availableAt(locations[j].getLocId());
                    if (n < smallest) { best = locations[j]; smallest = n; }
                }
                if (best != null) containers[i].setHubLocId(best.getLocId());
            }
        }
        if (first) {
            int initial = 10;
            try { initial = Math.max(0, Math.min(20, Integer.parseInt(RuntimeEnv.value("INITIAL_KK_STOCK", "10")))); } catch (NumberFormatException ignored) { }
            for (int i = 0; i < locationCount; i++) if (locations[i].isParticipating()) {
                // The initial allocation includes boxes already on loan.
                while (activeAt(locations[i].getLocId()) < initial && containerCount < MAX_CONTAINERS) addInventory(locations[i]);
            }
        }
        syncHubStock();
        save();
        try { java.nio.file.Files.writeString(java.nio.file.Path.of("schema_version.txt"), "2\n"); }
        catch (java.io.IOException e) { throw new IllegalStateException("Cannot save data migration version.", e); }
    }

    private int availableAt(String hub) {
        int n = 0;
        for (int i = 0; i < containerCount; i++) if (containers[i].isAvailable() && hub.equals(containers[i].getHubLocId())) n++;
        return n;
    }

    private int activeAt(String hub) {
        int n = 0;
        for (int i = 0; i < containerCount; i++) if (hub.equals(containers[i].getHubLocId())
                && !Container.STATUS_WITHDRAWN.equals(containers[i].getStatus())) n++;
        return n;
    }

    void retainKkHubs() {
        int kept = 0;
        for (int i = 0; i < locationCount; i++) if (locations[i].isParticipating()) locations[kept++] = locations[i];
        locationCount = kept;
        syncHubStock();
    }

    public int countStudentReturns(String userId) {
        int count = 0;
        for (int i = 0; i < recordCount; i++) if (records[i].getUserId().equals(userId) && records[i].isCompletedReturn()) count++;
        return count;
    }

    public int countStudentBorrows(String userId) {
        int count = 0;
        for (int i = 0; i < recordCount; i++) if (records[i].getUserId().equals(userId) && !records[i].isArchived()) count++;
        return count;
    }

    private void syncHubStock() {
        for (int i = 0; i < locationCount; i++) locations[i].setAvailableStock(locations[i].isParticipating() ? availableAt(locations[i].getLocId()) : 0);
    }

    private void addInventory(LocationNode hub) {
        int number = 1;
        String id;
        do { id = hub.getZone() + "-" + (number < 10 ? "0" : "") + number++; } while (findContainerById(id) != null);
        addContainer(new Container(id, Container.STATUS_AVAILABLE, 0, hub.getLocId()));
    }

    /** An administrator adjusts available stock without deleting history or checked-out boxes. */
    public synchronized void setHubStock(String adminEmail, String locId, int desired) throws InvalidInputException {
        if (findAdminByEmail(adminEmail) == null) throw new InvalidInputException("Committee access required.");
        LocationNode hub = findLocationById(locId);
        if (hub == null || !hub.isParticipating()) throw new InvalidInputException("Choose a participating KK hub.");
        if (desired < 0 || desired > 100) throw new InvalidInputException("Stock must be between 0 and 100.");
        int current = availableAt(locId);
        int withdrawn = 0;
        for (int i = 0; i < containerCount; i++) if (locId.equals(containers[i].getHubLocId()) && Container.STATUS_WITHDRAWN.equals(containers[i].getStatus())) withdrawn++;
        if (containerCount + Math.max(0, desired - current - withdrawn) > MAX_CONTAINERS) throw new InvalidInputException("Inventory capacity reached.");
        for (int i = 0; i < containerCount && current > desired; i++) if (containers[i].isAvailable() && locId.equals(containers[i].getHubLocId())) {
            containers[i].setStatus(Container.STATUS_WITHDRAWN); current--;
        }
        for (int i = 0; i < containerCount && current < desired; i++) if (Container.STATUS_WITHDRAWN.equals(containers[i].getStatus()) && locId.equals(containers[i].getHubLocId())) {
            containers[i].setStatus(Container.STATUS_AVAILABLE); current++;
        }
        while (current < desired) { addInventory(hub); current++; }
        syncHubStock(); save();
    }

    public synchronized void updateStudentCollege(Student student, String code) throws InvalidInputException {
        String clean = code == null ? "" : code.trim().toUpperCase();
        if (findCollege(clean) == null) throw new InvalidInputException("Choose a residential college from KK1 to KK13.");
        student.setKkCode(clean); save();
    }

    public BorrowEmailOutbox getBorrowEmails() { return borrowEmails; }

    public StudentPreferences getPreferences() { return preferences; }
    /** Shared text-file store used by authenticated profile endpoints. */
    public FileStorageManager getStorage() { return storage; }

    /** A worker keeps slow email servers away from the borrow API response. */
    public void startBorrowEmailDelivery() {
        Thread worker = new Thread(() -> borrowEmails.deliverPending(), "ecobox-borrow-email");
        worker.setDaemon(true); worker.start();
    }

    // ---------------------------------------------------------------- lookups

    public User findUserById(String userId) {
        for (int i = 0; i < userCount; i++) {
            if (users[i].getUserId().equalsIgnoreCase(userId)) {
                return users[i];
            }
        }
        return null;
    }

    public User findUserByEmail(String email) {
        if (email == null) {
            return null;
        }
        String wanted = email.trim();
        for (int i = 0; i < userCount; i++) {
            if (users[i].getEmail().equalsIgnoreCase(wanted)) {
                return users[i];
            }
        }
        return null;
    }

    public Student findStudentByEmail(String email) {
        User user = findUserByEmail(email);
        if (user instanceof Student) {
            return (Student) user;
        }
        return null;
    }

    public Admin findAdminByEmail(String email) {
        User user = findUserByEmail(email);
        if (user instanceof Admin) {
            return (Admin) user;
        }
        return null;
    }

    public Container findContainerById(String containerId) {
        for (int i = 0; i < containerCount; i++) {
            if (containers[i].getContainerId().equalsIgnoreCase(containerId)) {
                return containers[i];
            }
        }
        return null;
    }

    public LocationNode findLocationById(String locId) {
        if (locId == null) {
            return null;
        }
        for (int i = 0; i < locationCount; i++) {
            if (locations[i].getLocId().equalsIgnoreCase(locId.trim())) {
                return locations[i];
            }
        }
        return null;
    }

    /** Finds the student's still-open record for one container, or null. */
    public BorrowRecord findOpenRecord(String userId, String containerId) {
        for (int i = 0; i < recordCount; i++) {
            BorrowRecord r = records[i];
            if (r.isOpen()
                    && r.getUserId().equalsIgnoreCase(userId)
                    && r.getContainerId().equalsIgnoreCase(containerId)) {
                return r;
            }
        }
        return null;
    }

    /** The student's one open record (a student may hold one box), or null. */
    public BorrowRecord findOpenRecordForUser(String userId) {
        for (int i = 0; i < recordCount; i++) {
            if (records[i].isOpen() && records[i].getUserId().equalsIgnoreCase(userId)) {
                return records[i];
            }
        }
        return null;
    }

    public boolean hasOpenRecord(String userId) {
        return findOpenRecordForUser(userId) != null;
    }

    /** Anti-cheat: a photo code may only be used once across all records. */
    private boolean isDuplicatePhotoHash(String hash) {
        for (int i = 0; i < recordCount; i++) {
            String existing = records[i].getPhotoHash();
            if (existing != null && existing.equalsIgnoreCase(hash)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Turns what a student types into the container code written on the lid:
     * Accepts complete KK codes such as KK1-01. Legacy and number-only codes are retired.
     */
    public static String normalizeContainerId(String raw) {
        if (raw == null) {
            return "";
        }
        String text = raw.trim().toUpperCase();
        java.util.regex.Matcher kk = java.util.regex.Pattern.compile("KK(1[0-3]|[1-9])\\s*-\\s*([0-9]{1,4})").matcher(text);
        if (kk.matches()) {
            String serial = kk.group(2);
            return "KK" + kk.group(1) + "-" + (serial.length() < 2 ? "0" : "") + serial;
        }
        return "";
    }

    // --------------------------------------------------------------- accounts

    /** Checks an email/password pair and returns the matching account. */
    public User login(String email, String password) throws InvalidLoginException {
        if (email == null || email.trim().isEmpty() || password == null || password.isEmpty()) {
            throw new InvalidLoginException("Enter your UM email and password.");
        }
        User user = findUserByEmail(email);
        if (user == null || !user.checkPassword(password)) {
            throw new InvalidLoginException("That email and password do not match an EcoBox account.");
        }
        return user;
    }

    /**
     * Creates a new student account. Only UM student emails are accepted and
     * one email can only register once.
     */
    public synchronized Student registerStudent(String name, String email, String kkCode, String password)
            throws InvalidInputException {
        String cleanName = name == null ? "" : name.trim();
        String cleanEmail = email == null ? "" : email.trim().toLowerCase();
        String cleanCollege = kkCode == null ? "" : kkCode.trim().toUpperCase();
        if (cleanName.length() < 2) {
            throw new InvalidInputException("Please enter your full name.");
        }
        if (!cleanEmail.endsWith(STUDENT_EMAIL_DOMAIN) || cleanEmail.length() <= STUDENT_EMAIL_DOMAIN.length()) {
            throw new InvalidInputException("Use your UM student email (ending in " + STUDENT_EMAIL_DOMAIN + ").");
        }
        if (findCollege(cleanCollege) == null || !cleanCollege.matches("KK(?:[1-9]|1[0-3])")) {
            throw new InvalidInputException("Choose your residential college (KK1–KK13).");
        }
        if (password == null || password.length() < 6) {
            throw new InvalidInputException("Password must be at least 6 characters.");
        }
        if (containsSeparator(cleanName) || containsSeparator(cleanCollege) || !cleanEmail.matches("[^\\s|@]+@siswa\\.um\\.edu\\.my")) {
            throw new InvalidInputException("Name and residential college cannot contain the | character.");
        }
        if (findUserByEmail(cleanEmail) != null) {
            throw new InvalidInputException("An account with this email already exists. Log in instead.");
        }
        if (userCount >= MAX_USERS) {
            throw new InvalidInputException("The programme is full (" + MAX_USERS + " accounts).");
        }
        Student student = new Student(nextStudentId(), cleanName, cleanEmail, cleanCollege,
                0, 0, 0, Student.STATUS_ACTIVE, User.hashPassword(cleanEmail, password));
        addUser(student);
        save();
        return student;
    }

    private String nextStudentId() {
        int highest = 0;
        for (int i = 0; i < userCount; i++) {
            String id = users[i].getUserId();
            if (id.startsWith("U")) {
                try {
                    int n = Integer.parseInt(id.substring(1));
                    if (n > highest) {
                        highest = n;
                    }
                } catch (NumberFormatException e) {
                    // ignore ids that are not U + number
                }
            }
        }
        String digits = String.valueOf(highest + 1);
        while (digits.length() < 3) {
            digits = "0" + digits;
        }
        return "U" + digits;
    }

    private static boolean containsSeparator(String text) {
        return text.indexOf('|') >= 0 || text.indexOf('\n') >= 0 || text.indexOf('\r') >= 0;
    }

    // ---------------------------------------------------------------- actions

    /**
     * Starts a borrow. A blocked student, a busy container or a second open
     * borrow is rejected with a typed exception, never a crash.
     */
    public synchronized BorrowRecord borrow(String email, String containerId, String locId)
            throws AccountBlockedException, ContainerUnavailableException,
            BorrowLimitException, InvalidInputException {
        Student student = findStudentByEmail(email);
        if (student == null) {
            throw new InvalidInputException("No student account found for " + email + ".");
        }
        if (!student.canBorrow()) {
            throw new AccountBlockedException("Your account is blocked because a box is more than "
                    + BLOCK_AFTER_HOURS + " hours overdue. Return it to the PIC (" + getPicContact()
                    + ") to unlock borrowing.");
        }
        if (findCollege(student.getKkCode()) == null) throw new InvalidInputException("Choose your residential college in Profile before borrowing.");
        BorrowRecord open = findOpenRecordForUser(student.getUserId());
        if (open != null) {
            throw new BorrowLimitException("You are already holding " + open.getContainerId()
                    + ". Return it before borrowing another box.");
        }
        String boxId = normalizeContainerId(containerId);
        if (boxId.isEmpty()) {
            throw new InvalidInputException("Type the full container code printed on the lid, e.g. KK2-01.");
        }
        Container container = findContainerById(boxId);
        if (container == null) {
            throw new ContainerUnavailableException(boxId + " is not an EcoBox code. Check the lid and try again.");
        }
        if (!container.isAvailable()) {
            throw new ContainerUnavailableException(boxId + " is already checked out to someone else. Ask the stall for another box.");
        }
        LocationNode location = findLocationById(locId);
        if (location == null || !location.isParticipating()) throw new InvalidInputException("Choose a participating KK hub. KK9 and KK13 have no hubs.");
        if (location.getAvailableStock() <= 0) throw new ContainerUnavailableException("This hub has no available containers.");
        if (!location.getLocId().equals(container.getHubLocId())) throw new ContainerUnavailableException("This container is at another hub. Check the code at your selected counter.");
        if (recordCount >= MAX_RECORDS) throw new InvalidInputException("Borrowing record capacity reached. Contact the committee.");

        long now = nowSeconds();
        BorrowRecord record = new BorrowRecord("REC-" + (recordCount + 101),
                student.getUserId(), container.getContainerId(), location.getLocId(), "-",
                now, now + BORROW_HOURS * 3600L, 0, "-", BorrowRecord.STATUS_BORROWING);
        addRecord(record);
        container.setStatus(Container.STATUS_IN_USE);
        location.adjustStock(-1);
        bumpCollege(student.getKkCode(), true);
        save();
        borrowEmails.enqueue(student, record);
        startBorrowEmailDelivery();
        return record;
    }

    /**
     * Completes a return after the student supplies a live photo hash.
     * A duplicate hash, a missing hash or a blocked account is rejected.
     * When containerId is empty the student's one open box is used.
     */
    /** One checked return, including the disclosure of mock or live vision mode. */
    public static final class ReturnReceipt {
        public final BorrowRecord record;
        public final String verification;
        public ReturnReceipt(BorrowRecord record, String verification) { this.record = record; this.verification = verification; }
    }

    /** All GUI and Scanner returns require image checking before any loan/stock mutation. */
    public synchronized ReturnReceipt returnContainer(String email, String containerId, String locId, byte[] photo) throws EcoBoxException {
        Student student = findStudentByEmail(email);
        if (student == null) throw new InvalidInputException("No student account found.");
        checkOverdueAccounts();
        if (!student.canBorrow()) throw new AccountBlockedException("Return through the committee to reactivate borrowing.");
        BorrowRecord pending = findOpenRecordForUser(student.getUserId());
        if (pending == null || (containerId != null && !containerId.isBlank() && !pending.getContainerId().equals(normalizeContainerId(containerId)))) throw new InvalidInputException("You have no matching container to return.");
        LocationNode hub = findLocationById(locId);
        if (hub == null || !hub.isParticipating()) throw new InvalidInputException("Choose a participating KK return hub.");
        if (photo == null) throw new InvalidReturnPhotoException("A clear camera photo is required.");
        String hash = ReturnPhotoCheck.fingerprint(photo);
        if (isDuplicatePhotoHash(hash)) throw new InvalidReturnPhotoException("This photo was already used. Take a new photo.");
        String verification = ReturnPhotoCheck.check(aiHelper, photo);
        if (!FileStorageManager.saveReturnPhoto(pending.getRecordId(), photo)) throw new InvalidReturnPhotoException("Photo storage failed. No return was recorded; please retry.");
        BorrowRecord completed = completeReturn(email, containerId, locId, hash);
        storage.appendReturnCheck(completed.getRecordId(), verification);
        return new ReturnReceipt(completed, verification);
    }

    private synchronized BorrowRecord completeReturn(String email, String containerId,
                                        String returnLocId, String photoHash)
            throws AccountBlockedException, InvalidReturnPhotoException, InvalidInputException {
        Student student = findStudentByEmail(email);
        if (student == null) {
            throw new InvalidInputException("No student account found for " + email + ".");
        }
        if (Student.STATUS_BLOCKED.equals(student.getStatus())) {
            throw new AccountBlockedException("Your account is blocked. Hand the box to the PIC ("
                    + getPicContact() + ") so they can confirm the return and unblock you.");
        }
        BorrowRecord record;
        if (containerId == null || containerId.trim().isEmpty()) {
            record = findOpenRecordForUser(student.getUserId());
        } else {
            record = findOpenRecord(student.getUserId(), normalizeContainerId(containerId));
        }
        if (record == null) {
            throw new InvalidInputException("You have no box checked out right now.");
        }
        if (photoHash == null || photoHash.trim().isEmpty() || "-".equals(photoHash.trim())) {
            throw new InvalidReturnPhotoException("Take a live photo of the box at the return stall first.");
        }
        String hash = photoHash.trim();
        if (isDuplicatePhotoHash(hash)) {
            throw new InvalidReturnPhotoException("This photo was already used for another return. Take a new one.");
        }
        long now = nowSeconds();
        if (COOLDOWN_MINUTES > 0 && now - record.getBorrowTime() < COOLDOWN_MINUTES * 60) {
            throw new InvalidReturnPhotoException("Wait " + COOLDOWN_MINUTES
                    + " minutes after borrowing before returning.");
        }

        LocationNode location = findLocationById(returnLocId);
        if (location == null || !location.isParticipating()) throw new InvalidInputException("Return at a participating KK hub. KK9 and KK13 have no return hubs.");

        boolean onTime = now <= record.getDueTime();
        record.markReturned(now, location.getLocId(), hash);

        Container container = findContainerById(record.getContainerId());
        if (container != null) {
            container.setStatus(Container.STATUS_AVAILABLE);
            container.setHubLocId(location.getLocId());
            container.incrementCycles();
        }
        location.adjustStock(1);
        bumpCollege(student.getKkCode(), false);

        student.addCycle(GRAMS_PER_CYCLE);
        if (onTime) student.addPoints(POINTS_PER_RETURN);
        save();
        return record;
    }

    /** Blocks every student whose borrow is past the day-10 limit. */
    public synchronized int checkOverdueAccounts() {
        long now = nowSeconds();
        int newlyBlocked = 0;
        for (int i = 0; i < recordCount; i++) {
            BorrowRecord record = records[i];
            if (!record.isBlockingOverdue(now)) {
                continue;
            }
            User user = findUserById(record.getUserId());
            if (user instanceof Student) {
                Student student = (Student) user;
                if (student.canBorrow()) {
                    student.setStatus(Student.STATUS_BLOCKED);
                    newlyBlocked++;
                }
            }
        }
        if (newlyBlocked > 0) {
            save();
        }
        return newlyBlocked;
    }

    /**
     * Admin confirms the box came back to the PIC: the overdue record is
     * closed without points, the container is freed and the student is ACTIVE.
     */
    public synchronized BorrowRecord unblockStudent(String adminEmail, String studentEmail) throws InvalidInputException {
        return unblockStudent(adminEmail, studentEmail, "");
    }

    /** Committee returns may be received at a different participating hub. */
    public synchronized BorrowRecord unblockStudent(String adminEmail, String studentEmail, String returnLocId) throws InvalidInputException {
        Admin admin = findAdminByEmail(adminEmail);
        if (admin == null) {
            throw new InvalidInputException("Admin account not found for " + adminEmail + ".");
        }
        Student student = findStudentByEmail(studentEmail);
        if (student == null) {
            throw new InvalidInputException("Student account not found for " + studentEmail + ".");
        }
        if (!Student.STATUS_BLOCKED.equals(student.getStatus())) {
            throw new InvalidInputException(student.getName() + " is not blocked.");
        }
        BorrowRecord target = findOpenRecordForUser(student.getUserId());

        LocationNode destination = null;
        boolean selectedHub = returnLocId != null && !returnLocId.isBlank();
        if (selectedHub) {
            destination = findLocationById(returnLocId);
            if (destination == null || !destination.isParticipating()) throw new InvalidInputException("Choose a participating KK return hub.");
        } else if (target != null) {
            destination = findLocationById(target.getBorrowLocId());
            if (destination == null || !destination.isParticipating()) destination = findLocationById(HUB_LOCATION_ID);
        }

        long now = nowSeconds();
        if (target != null) {
            target.markOverdueResolved(now, selectedHub ? destination.getLocId() : "PIC-" + admin.getUserId());
            student.addCycle(GRAMS_PER_CYCLE);
            bumpCollege(student.getKkCode(), false);
            Container container = findContainerById(target.getContainerId());
            if (container != null) {
                container.setStatus(Container.STATUS_AVAILABLE);
                container.setHubLocId(destination.getLocId());
                destination.adjustStock(1);
                container.incrementCycles();
            }
        }
        student.setStatus(Student.STATUS_ACTIVE);
        save();
        return target;
    }

    // -------------------------------------------------------------- reminders

    public MailHelper getMailHelper() {
        return mailHelper;
    }

    /** True when this record/day pair already had its email recorded. */
    public boolean isReminderLogged(String recordId, int loanDay) {
        String prefix = recordId + "|" + loanDay + "|";
        for (int i = 0; i < reminderLogCount; i++) {
            if (reminderLog[i] != null && reminderLog[i].startsWith(prefix)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Builds today's reminder for every open borrow that has not been emailed
     * yet, oldest first.
     *
     * One email per calendar day of the loan, starting the day after borrowing:
     * a friendly reminder on days 1-3, an overdue warning from day 4, and the
     * final warning on day 10 when the account blocks. Missed days are skipped
     * rather than sent as a burst, and the loan keeps producing one email a day
     * until the box comes back.
     */
    public Reminder[] buildReminderQueue() {
        long now = nowSeconds();
        Reminder[] out = new Reminder[Math.max(1, recordCount)];
        int n = 0;
        for (int i = 0; i < recordCount; i++) {
            BorrowRecord record = records[i];
            if (!record.isOpen()) {
                continue;
            }
            User user = findUserById(record.getUserId());
            if (!(user instanceof Student)) {
                continue;
            }
            Student student = (Student) user;
            long elapsedDays = (now - record.getBorrowTime()) / 86400L;
            if (!preferences.remindersEnabled(student.getUserId())) continue;
            if (elapsedDays < 1) {
                continue;
            }
            int day = (int) Math.min(elapsedDays, 3650L);
            if (!isReminderLogged(record.getRecordId(), day)) {
                boolean warning = day > BORROW_HOURS / 24L;
                out[n++] = buildReminder(record, student, day, warning);
            }
        }
        // Insertion sort on scheduledAt, oldest first.
        for (int i = 1; i < n; i++) {
            Reminder key = out[i];
            int j = i - 1;
            while (j >= 0 && out[j].getScheduledAt() > key.getScheduledAt()) {
                out[j + 1] = out[j];
                j--;
            }
            out[j + 1] = key;
        }
        Reminder[] trimmed = new Reminder[n];
        System.arraycopy(out, 0, trimmed, 0, n);
        return trimmed;
    }

    /** One reminder using the persisted deadline and the current multi-hub rules. */
    private Reminder buildReminder(BorrowRecord record, Student student, int loanDay, boolean warning) {
        int windowDays = (int) (BORROW_HOURS / 24L);
        boolean finalWarning = warning && loanDay >= FINAL_WARNING_DAY;
        String kind = !warning ? Reminder.KIND_REMINDER
                : (finalWarning ? Reminder.KIND_FINAL_WARNING : Reminder.KIND_WARNING);
        int overdueDays = Math.max(0, loanDay - windowDays);
        String dueDate = CalendarHelper.dueLabel(record.getDueTime());
        String subject;
        StringBuilder body = new StringBuilder("Hi ").append(student.getName()).append(",\n\n");
        if (!warning) {
            subject = "[UM EcoBox] Return reminder: " + record.getContainerId();
            body.append("Reminder to return EcoBox ").append(record.getContainerId()).append('.');
            if (nowSeconds() > record.getDueTime()) body.append(" Your exact return deadline has passed. Late returns do not earn points.");
            else body.append("\nReturn within 3 days of borrowing to earn 10 points.");
        } else if (finalWarning) {
            subject = "[UM EcoBox] Final warning: container " + record.getContainerId()
                    + " is " + overdueDays + " days overdue";
            body.append("This is the final warning that EcoBox ").append(record.getContainerId())
                    .append(" is ").append(overdueDays).append(" days overdue.")
                    .append("\nYour account is blocked from day ").append(FINAL_WARNING_DAY)
                    .append(". Hand the container to the committee at any participating KK hub to confirm the return and unblock your account.");
        } else {
            subject = "[UM EcoBox] Container " + record.getContainerId() + " is "
                    + overdueDays + (overdueDays == 1 ? " day" : " days") + " overdue";
            body.append("EcoBox ").append(record.getContainerId()).append(" is ").append(overdueDays)
                    .append(overdueDays == 1 ? " day" : " days").append(" overdue.")
                    .append("\nAccounts are blocked on day ").append(FINAL_WARNING_DAY)
                    .append(" if the container is still out.");
        }
        body.append("\n\nExact return deadline: ").append(dueDate)
                .append("\nRinse the container and return it to any participating KK hub during that hub's opening hours. KK9 and KK13 do not have hubs.")
                .append("\nCollect your RM5 deposit at the counter.")
                .append("\n\nAdd the due date to Google Calendar:\n").append(CalendarHelper.googleUrl(record))
                .append("\n\nRePACK / UM EcoBox");
        return new Reminder(record.getRecordId(), record.getUserId(), student.getName(), student.getEmail(),
                record.getContainerId(), loanDay, kind, subject, body.toString(),
                record.getBorrowTime() + loanDay * 86400L, overdueDays);
    }

    /** Sends one queued reminder through the email service and records it. */
    public Reminder sendReminderEmail(String adminEmail, String recordId, int loanDay)
            throws InvalidInputException, MailServiceException {
        Reminder target = requireQueuedReminder(adminEmail, recordId, loanDay);
        mailHelper.send(target.getEmail(), target.getSubject(), target.getBody());
        markReminderSent(target);
        return target;
    }

    /** Records a reminder the admin sent from their own mail app. */
    public Reminder markReminderHandled(String adminEmail, String recordId, int loanDay)
            throws InvalidInputException {
        Reminder target = requireQueuedReminder(adminEmail, recordId, loanDay);
        markReminderSent(target);
        return target;
    }

    private Reminder requireQueuedReminder(String adminEmail, String recordId, int loanDay)
            throws InvalidInputException {
        Admin admin = findAdminByEmail(adminEmail);
        if (admin == null) {
            throw new InvalidInputException("Admin account not found for " + adminEmail + ".");
        }
        Reminder[] queue = buildReminderQueue();
        for (int i = 0; i < queue.length; i++) {
            if (queue[i].getRecordId().equalsIgnoreCase(recordId)
                    && queue[i].getLoanDay() == loanDay) {
                return queue[i];
            }
        }
        throw new InvalidInputException("That reminder is no longer due for this record.");
    }

    /** Every due reminder for one email address, oldest first. */
    private Reminder[] queueForEmail(String email) {
        Reminder[] queue = buildReminderQueue();
        Reminder[] out = new Reminder[queue.length];
        int n = 0;
        for (int i = 0; i < queue.length; i++) {
            if (queue[i].getEmail().equalsIgnoreCase(email)) {
                out[n++] = queue[i];
            }
        }
        Reminder[] trimmed = new Reminder[n];
        System.arraycopy(out, 0, trimmed, 0, n);
        return trimmed;
    }

    /** One subject for one student, whether they have a single update or several. */
    private static String stackedSubject(Reminder[] items) {
        if (items.length == 1) {
            return items[0].getSubject();
        }
        return "[UM EcoBox] " + items.length + " updates about your borrowed box";
    }

    /** One email for one student: consecutive reminders are stacked, not repeated. */
    private static String stackedBody(Reminder[] items) {
        if (items.length == 1) {
            return items[0].getBody();
        }
        StringBuilder body = new StringBuilder();
        body.append("Hi ").append(items[0].getStudentName()).append(",\n\n");
        body.append("You have ").append(items.length)
                .append(" updates about your EcoBox loan. Please read them together:\n");
        for (int i = 0; i < items.length; i++) {
            body.append("\n").append(i + 1).append(". Day ").append(items[i].getLoanDay())
                    .append(" · ").append(kindLabel(items[i].getKind())).append(": ")
                    .append(stripSubjectPrefix(items[i].getSubject()));
        }
        body.append("\n\nReturn the box to any participating KK hub during that hub's opening hours. KK9 and KK13 have no hubs.")
                .append("\nAccounts are blocked on day ").append(FINAL_WARNING_DAY)
                .append(" if the box is still out.")
                .append("\n\nThank you!\nRePACK / UM EcoBox");
        return body.toString();
    }

    private static String kindLabel(String kind) {
        if (Reminder.KIND_FINAL_WARNING.equals(kind)) {
            return "final warning";
        }
        return Reminder.KIND_WARNING.equals(kind) ? "overdue warning" : "reminder";
    }

    private static String stripSubjectPrefix(String subject) {
        String text = subject == null ? "" : subject;
        String prefix = "[UM EcoBox] ";
        if (text.startsWith(prefix)) {
            text = text.substring(prefix.length());
        }
        String warningPrefix = "Final warning: ";
        if (text.regionMatches(true, 0, warningPrefix, 0, warningPrefix.length())) {
            text = text.substring(warningPrefix.length());
        }
        return text;
    }

    /**
     * Sends one email per student for every reminder the schedule has reached.
     * Several reminders for the same student are stacked into that one email,
     * and each item is recorded so it is never sent twice. Used by the daily
     * job when RESEND_API_KEY and EMAIL_FROM are configured. Returns the number
     * of emails sent.
     */
    public synchronized int sendDueRemindersAutomatically() {
        if (!mailHelper.isConfigured()) {
            return 0;
        }
        Reminder[] queue = buildReminderQueue();
        boolean[] grouped = new boolean[queue.length];
        int sent = 0;
        for (int i = 0; i < queue.length; i++) {
            if (grouped[i]) {
                continue;
            }
            Reminder[] group = new Reminder[queue.length];
            int n = 0;
            for (int j = i; j < queue.length; j++) {
                if (!grouped[j] && queue[j].getEmail().equalsIgnoreCase(queue[i].getEmail())) {
                    grouped[j] = true;
                    group[n++] = queue[j];
                }
            }
            Reminder[] items = new Reminder[n];
            System.arraycopy(group, 0, items, 0, n);
            try {
                mailHelper.send(items[0].getEmail(), stackedSubject(items), stackedBody(items));
                for (int k = 0; k < n; k++) {
                    markReminderSent(items[k]);
                }
                sent++;
            } catch (MailServiceException e) {
                System.out.println("[reminders] " + items[0].getEmail() + ": " + e.getMessage());
                break;
            }
        }
        return sent;
    }

    /** Sends one stacked email for a single student and records every item. */
    public Reminder[] sendStackedReminderEmail(String adminEmail, String studentEmail)
            throws InvalidInputException, MailServiceException {
        Admin admin = findAdminByEmail(adminEmail);
        if (admin == null) {
            throw new InvalidInputException("Admin account not found for " + adminEmail + ".");
        }
        String target = studentEmail == null ? "" : studentEmail.trim();
        Reminder[] group = queueForEmail(target);
        if (group.length == 0) {
            throw new InvalidInputException("No reminder is due for that student.");
        }
        mailHelper.send(group[0].getEmail(), stackedSubject(group), stackedBody(group));
        for (int i = 0; i < group.length; i++) {
            markReminderSent(group[i]);
        }
        return group;
    }

    private void markReminderSent(Reminder reminder) {
        if (reminderLogCount >= MAX_REMINDER_LOG) {
            return;
        }
        reminderLog[reminderLogCount++] = reminder.getRecordId() + "|" + reminder.getLoanDay()
                + "|" + java.time.LocalDateTime.now().withNano(0)
                + "|" + reminder.getEmail() + "|" + reminder.getKind();
        save();
    }

    // ---------------------------------------------------------------- queries

    /** Returns the student's records ordered newest first. */
    public BorrowRecord[] getStudentRecords(String userId) {
        BorrowRecord[] out = new BorrowRecord[recordCount];
        int n = 0;
        for (int i = 0; i < recordCount; i++) {
            if (records[i].getUserId().equalsIgnoreCase(userId)) {
                out[n++] = records[i];
            }
        }
        // Insertion sort by borrow time, newest first.
        for (int i = 1; i < n; i++) {
            BorrowRecord key = out[i];
            int j = i - 1;
            while (j >= 0 && out[j].getBorrowTime() < key.getBorrowTime()) {
                out[j + 1] = out[j];
                j--;
            }
            out[j + 1] = key;
        }
        BorrowRecord[] trimmed = new BorrowRecord[n];
        System.arraycopy(out, 0, trimmed, 0, n);
        return trimmed;
    }

    public BorrowRecord[] getOpenRecords() {
        BorrowRecord[] out = new BorrowRecord[recordCount];
        int n = 0;
        for (int i = 0; i < recordCount; i++) {
            if (records[i].isOpen()) {
                out[n++] = records[i];
            }
        }
        BorrowRecord[] trimmed = new BorrowRecord[n];
        System.arraycopy(out, 0, trimmed, 0, n);
        return trimmed;
    }

    /** Count overdue open loans from their saved deadline, never from a 24-hour display threshold. */
    public int countOverdueRecords() {
        int count = 0; long now = nowSeconds();
        for (int i = 0; i < recordCount; i++) if (records[i].isOpen() && now > records[i].getDueTime()) count++;
        return count;
    }

    public Student[] getBlockedStudents() {
        Student[] out = new Student[userCount];
        int n = 0;
        for (int i = 0; i < userCount; i++) {
            if (users[i] instanceof Student) {
                Student s = (Student) users[i];
                if (Student.STATUS_BLOCKED.equals(s.getStatus())) {
                    out[n++] = s;
                }
            }
        }
        Student[] trimmed = new Student[n];
        System.arraycopy(out, 0, trimmed, 0, n);
        return trimmed;
    }

    public int countCompletedCycles() {
        int total = 0;
        for (int i = 0; i < recordCount; i++) {
            if (records[i].isCompletedReturn()) {
                total++;
            }
        }
        return total;
    }

    public int countOnTimeReturns() {
        int total = 0;
        for (int i = 0; i < recordCount; i++) {
            if (records[i].isOnTimeReturn()) {
                total++;
            }
        }
        return total;
    }

    public int countTotalPlasticG() {
        return countCompletedCycles() * GRAMS_PER_CYCLE;
    }

    public int countAvailableContainers() {
        int n = 0;
        for (int i = 0; i < containerCount; i++) {
            if (containers[i].isAvailable()) {
                n++;
            }
        }
        return n;
    }

    /** Current inventory includes borrowed boxes, but excludes retired stock kept for history. */
    public int countActiveContainers() {
        int n = 0;
        for (int i = 0; i < containerCount; i++) if (!Container.STATUS_WITHDRAWN.equals(containers[i].getStatus())) n++;
        return n;
    }

    public int countStudents() {
        int n = 0;
        for (int i = 0; i < userCount; i++) {
            if (users[i] instanceof Student) {
                n++;
            }
        }
        return n;
    }

    public int countByStatus(String status) {
        int n = 0;
        for (int i = 0; i < userCount; i++) {
            if (users[i] instanceof Student
                    && status.equals(((Student) users[i]).getStatus())) {
                n++;
            }
        }
        return n;
    }

    /** Total boxes currently waiting at stalls (sum of stall stock). */
    public int countStockAtStalls() {
        int n = 0;
        for (int i = 0; i < locationCount; i++) {
            n += locations[i].getAvailableStock();
        }
        return n;
    }

    /**
     * Consecutive on-time returns counted back from the student's most recent
     * finished record. A late or PIC-resolved return breaks the streak.
     */
    public int countOnTimeStreak(String userId) {
        BorrowRecord[] mine = getStudentRecords(userId);
        int streak = 0;
        for (int i = 0; i < mine.length; i++) {
            if (mine[i].isOpen() || mine[i].isArchived()) {
                continue;
            }
            if (mine[i].isOnTimeReturn()) {
                streak++;
            } else {
                break;
            }
        }
        return streak;
    }

    public String getPicContact() {
        for (int i = 0; i < userCount; i++) {
            if (users[i] instanceof Admin) {
                return ((Admin) users[i]).getPhoneContact();
            }
        }
        return "+60XXXXXXXXX";
    }

    /** Direct WhatsApp contact uses the same PIC number displayed by the website. */
    public String getPicWhatsAppUrl() {
        return "https://wa.me/" + getPicContact().replaceAll("[^0-9]", "");
    }

    public AIHelper getAiHelper() {
        return aiHelper;
    }

    // ------------------------------------------------------------ geography

    /** Great-circle distance in metres between two coordinates (haversine). */
    public static double distanceMeters(double lat1, double lng1, double lat2, double lng2) {
        double r = 6371000.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    /** Estimated walking metres along paths (straight line x detour factor). */
    public static int walkingMeters(double straightMeters) {
        return (int) Math.round(straightMeters * DETOUR_FACTOR);
    }

    /** Estimated walking minutes for a walking distance, at least 1. */
    public static int walkingMinutes(int walkingMeters) {
        int minutes = (int) Math.ceil(walkingMeters / WALK_M_PER_MIN);
        return Math.max(1, minutes);
    }

    /**
     * Every stall sorted nearest-first from (lat, lng) with insertion sort on
     * two parallel arrays (stalls and their distances).
     */
    public LocationNode[] getLocationsByDistance(double lat, double lng) {
        LocationNode[] sorted = copyLocations();
        double[] dist = new double[sorted.length];
        for (int i = 0; i < sorted.length; i++) dist[i] = distanceMeters(lat, lng, sorted[i].getLatitude(), sorted[i].getLongitude());
        for (int i = 1; i < sorted.length; i++) {
            LocationNode key = sorted[i]; double d = dist[i]; int j = i - 1;
            while (j >= 0 && dist[j] > d) { sorted[j + 1] = sorted[j]; dist[j + 1] = dist[j]; j--; }
            sorted[j + 1] = key; dist[j + 1] = d;
        }
        return sorted;
    }

    /** Nearest stall; when needStock is true only stalls with boxes count. */
    public LocationNode findNearestLocation(double lat, double lng, boolean needStock) {
        LocationNode[] sorted = getLocationsByDistance(lat, lng);
        for (int i = 0; i < sorted.length; i++) {
            if (!needStock || sorted[i].getAvailableStock() > 0) {
                return sorted[i];
            }
        }
        return null;
    }

    /** Stall with the most boxes in stock (used when we do not know where the student is). */
    public LocationNode findBestStockedLocation() {
        LocationNode best = null;
        for (int i = 0; i < locationCount; i++) {
            if (locations[i].isParticipating() && (best == null || locations[i].getAvailableStock() > best.getAvailableStock())) {
                best = locations[i];
            }
        }
        return best;
    }

    // ---------------------------------------------------------- KK league

    /**
     * Includes every residential college, then groups students' on-time returns
     * using three parallel arrays and sorts highest first. Returns how many rows
     * were filled; names[], returns[] and members[] must be MAX_USERS long.
     */
    public int buildKkLeague(String[] names, int[] returns, int[] members) {
        int count = CampusPlaces.collegeCount();
        for (int i = 0; i < count; i++) {
            names[i] = CampusPlaces.collegeShort(i);
            returns[i] = 0;
            members[i] = 0;
        }
        for (int i = 0; i < userCount; i++) {
            if (!(users[i] instanceof Student)) {
                continue;
            }
            String kkCode = leagueKkName(users[i].getKkCode());
            int index = -1;
            for (int k = 0; k < count; k++) {
                if (names[k].equalsIgnoreCase(kkCode)) {
                    index = k;
                    break;
                }
            }
            if (index < 0) continue;
            members[index]++;
            for (int r = 0; r < recordCount; r++) {
                if (records[r].getUserId().equalsIgnoreCase(users[i].getUserId())
                        && records[r].isOnTimeReturn()) {
                    returns[index]++;
                }
            }
        }
        // Insertion sort, highest returns first, keeping the three arrays aligned.
        for (int i = 1; i < count; i++) {
            String keyName = names[i];
            int keyReturns = returns[i];
            int keyMembers = members[i];
            int j = i - 1;
            while (j >= 0 && returns[j] < keyReturns) {
                names[j + 1] = names[j];
                returns[j + 1] = returns[j];
                members[j + 1] = members[j];
                j--;
            }
            names[j + 1] = keyName;
            returns[j + 1] = keyReturns;
            members[j + 1] = keyMembers;
        }
        return count;
    }

    /** Uses the campus name for known aliases and preserves residential college names. */
    private static String leagueKkName(String code) { return code; }

    /** 1-based league position of the student's kkCode, or 0 if unknown. */
    public int getKkRank(Student student) {
        String[] names = new String[MAX_USERS];
        int[] returns = new int[MAX_USERS];
        int[] members = new int[MAX_USERS];
        int count = buildKkLeague(names, returns, members);
        String kkCode = leagueKkName(student.getKkCode());
        for (int i = 0; i < count; i++) {
            if (names[i].equalsIgnoreCase(kkCode)) {
                return i + 1;
            }
        }
        return 0;
    }

    /**
     * Borrowed, returned and member counts for every kkCode in the campus
     * table, in table order. Records are joined to the student's kkCode, so
     * the map counts what the TXT files actually recorded, per kkCode.
     * Arrays must be CampusPlaces.collegeCount() long.
     */
    public void buildKkActivity(int[] borrowed, int[] returned, int[] members) {
        int n = CampusPlaces.collegeCount();
        for (int i = 0; i < n && i < borrowed.length && i < returned.length && i < members.length; i++) {
            borrowed[i] = 0;
            returned[i] = 0;
            members[i] = 0;
        }
        for (int u = 0; u < userCount; u++) {
            if (!(users[u] instanceof Student)) {
                continue;
            }
            int f = CampusPlaces.matchCollege(users[u].getKkCode());
            if (f < 0 || f >= borrowed.length || f >= returned.length || f >= members.length) {
                continue;
            }
            members[f]++;
            for (int r = 0; r < recordCount; r++) {
                if (records[r].isArchived() || !records[r].getUserId().equalsIgnoreCase(users[u].getUserId())) {
                    continue;
                }
                borrowed[f]++;
                if (records[r].isCompletedReturn()) {
                    returned[f]++;
                }
            }
        }
    }

    /** 1–3 for participating KK hubs with the most activity; 0 for non-hubs and the rest. */
    public int[] kkRanks(int[] borrowed, int[] returned) {
        int n = Math.min(CampusPlaces.collegeCount(), Math.min(borrowed.length, returned.length));
        int[] ranks = new int[n];
        for (int rank = 1; rank <= 3; rank++) {
            int best = -1;
            for (int i = 0; i < n; i++) {
                College college = findCollege(CampusPlaces.collegeShort(i));
                if (ranks[i] != 0 || college == null || !college.isHub()) {
                    continue;
                }
                int score = borrowed[i] + returned[i];
                if (score == 0) {
                    continue;
                }
                if (best < 0) {
                    best = i;
                    continue;
                }
                int bestScore = borrowed[best] + returned[best];
                if (score > bestScore || (score == bestScore && borrowed[i] > borrowed[best])) {
                    best = i;
                }
            }
            if (best < 0) {
                break;
            }
            ranks[best] = rank;
        }
        return ranks;
    }

    // ---------------------------------------------------------------- reports

    /** Map payload for the web map: locations, league and journeys. */
    public String buildMapDataJson() {
        StringBuilder sb = new StringBuilder("{");
        sb.append("\"generatedAt\":").append(nowSeconds()).append(',');
        sb.append("\"locations\":[");
        for (int i = 0; i < locationCount; i++) {
            LocationNode l = locations[i];
            if (i > 0) {
                sb.append(',');
            }
            sb.append('{')
                    .append(Json.field("locId", l.getLocId())).append(',')
                    .append(Json.field("name", l.getName())).append(',')
                    .append(Json.field("zone", l.getZone())).append(',')
                    .append(Json.field("lat", l.getLatitude())).append(',')
                    .append(Json.field("lng", l.getLongitude())).append(',')
                    .append(Json.field("availableStock", l.getAvailableStock()))
                    .append('}');
        }
        sb.append("],\"journeys\":[");
        boolean first = true;
        for (int i = 0; i < recordCount; i++) {
            BorrowRecord r = records[i];
            if (!BorrowRecord.STATUS_RETURNED.equals(r.getStatus())) {
                continue;
            }
            LocationNode from = findLocationById(r.getBorrowLocId());
            LocationNode to = findLocationById(r.getReturnLocId());
            if (from == null || to == null) {
                continue;
            }
            if (!first) {
                sb.append(',');
            }
            first = false;
            sb.append('{')
                    .append(Json.field("recordId", r.getRecordId())).append(',')
                    .append(Json.field("fromLocId", from.getLocId())).append(',')
                    .append(Json.field("toLocId", to.getLocId())).append(',')
                    .append(Json.field("borrowTime", r.getBorrowTime()))
                    .append('}');
        }
        sb.append("]}");
        return sb.toString();
    }

    /** Writes esg_report.txt and returns its text content, led by an AI summary. */
    public String exportEsgReport() {
        int cycles = countCompletedCycles();
        int plastic = countTotalPlasticG();
        int onTime = countOnTimeReturns();
        long rate = cycles == 0 ? 0 : Math.round(onTime * 100.0 / cycles);
        BorrowRecord[] openLoans = getOpenRecords();
        long now = System.currentTimeMillis() / 1000L;
        StringBuilder facts = new StringBuilder();
        facts.append("Completed container cycles : ").append(cycles).append('\n');
        facts.append("On-time returns            : ").append(onTime).append(" (").append(rate).append("%)\n");
        facts.append("Single-use boxes avoided   : ").append(cycles).append('\n');
        facts.append("Plastic saved (grams)      : ").append(plastic).append('\n');
        facts.append("Plastic saved (kilograms)  : ").append(String.format(java.util.Locale.ROOT, "%.2f", plastic / 1000.0)).append('\n');
        facts.append("Plastic estimate basis     : ").append(GRAMS_PER_CYCLE).append(" g per completed cycle\n");
        facts.append("Students registered        : ").append(countStudents()).append('\n');
        facts.append("Students ACTIVE            : ").append(countByStatus(Student.STATUS_ACTIVE)).append('\n');
        facts.append("Students BLOCKED           : ").append(countByStatus(Student.STATUS_BLOCKED)).append('\n');
        facts.append("Open borrows               : ").append(openLoans.length).append("\n\n");
        facts.append("College / Residential College league (on-time returns)\n");
        String[] names = new String[MAX_USERS];
        int[] returns = new int[MAX_USERS];
        int[] members = new int[MAX_USERS];
        int count = buildKkLeague(names, returns, members);
        for (int i = 0; i < count; i++) {
            facts.append("  ").append(i + 1).append(". ").append(names[i]).append(": ")
                    .append(returns[i]).append(" on-time returns, ")
                    .append(returns[i] * GRAMS_PER_CYCLE).append(" g estimated plastic avoided, ")
                    .append(members[i]).append(members[i] == 1 ? " student\n" : " students\n");
        }
        facts.append("\nStall stock\n");
        for (int i = 0; i < locationCount; i++) {
            LocationNode l = locations[i];
            facts.append("  ").append(l.getLocId()).append(' ').append(l.getName())
                    .append(": ").append(l.getAvailableStock()).append(" boxes\n");
        }
        facts.append("\nPer-container lifecycle\n");
        for (int i = 0; i < containerCount; i++) {
            Container c = containers[i];
            facts.append("  ").append(c.getContainerId())
                    .append(" -> ").append(c.getStatus())
                    .append(", cycles=").append(c.getTotalCycles()).append('\n');
        }
        String summary = writeReportSummary(facts.toString());
        StringBuilder sb = new StringBuilder();
        sb.append("UM EcoBox - Campus Sustainability Report\n");
        sb.append("Generated: ").append(formatReportTime(now)).append("\n");
        sb.append("------------------------------------------\n");
        sb.append("EXECUTIVE SUMMARY\n");
        sb.append(summary).append("\n\n");
        sb.append("------------------------------------------\n");
        sb.append(facts);
        // Borrower names belong in the admin export, outside the AI summary input.
        sb.append("\nOpen loans\n");
        if (openLoans.length == 0) {
            sb.append("No open loans.\n");
        }
        for (BorrowRecord loan : openLoans) {
            User borrower = findUserById(loan.getUserId());
            sb.append(loan.getContainerId())
                    .append(" | Borrower: ").append(borrower == null ? loan.getUserId() : borrower.getName())
                    .append(" | Due: ").append(formatReportTime(loan.getDueTime()))
                    .append(" | Status: ").append(now > loan.getDueTime() ? "Overdue" : "On loan")
                    .append('\n');
        }
        String content = sb.toString();
        storage.writeReport("esg_report.txt", content);
        return content;
    }

    /** Formats report dates in Malaysia time, including on computers in other time zones. */
    private static String formatReportTime(long epochSeconds) {
        return java.time.Instant.ofEpochSecond(epochSeconds)
                .atZone(java.time.ZoneId.of("Asia/Kuala_Lumpur"))
                .format(java.time.format.DateTimeFormatter.ofPattern("dd MMM yyyy, h:mm a", java.util.Locale.ENGLISH))
                + " MYT";
    }

    /**
     * Asks the AI model for the report's opening summary, using only the figures
     * already in the report. When the key is missing or the service fails, the
     * deterministic offline summary (same numbers) is used, so the export never
     * breaks and the report says which one wrote it.
     */
    private String writeReportSummary(String factsText) {
        String prompt = "You are the reporting assistant for UM EcoBox, a reusable-lunchbox programme at "
                + "Universiti Malaya. Write a four-sentence executive summary for the student committee and "
                + "sponsors. Plain text, no markdown, at most 110 words. Use only the numbers in the report "
                + "below and never invent a figure. Finish with one practical next step.\n\nREPORT DATA\n"
                + factsText;
        try {
            return aiHelper.ask(prompt);
        } catch (AIServiceException e) {
            return summaryOffline() + "\n(Offline summary; AI unavailable: " + e.getMessage() + ")";
        }
    }

    /** Exports map_data.json consumed by the web map. */
    public String exportMapData() {
        String json = buildMapDataJson();
        storage.writeReport("map_data.json", json);
        return json;
    }

    /** Human-readable stock summary used in AI prompts and fallbacks. */
    public String buildStockListText() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < locationCount; i++) {
            LocationNode l = locations[i];
            sb.append("- ").append(l.getName())
                    .append(" (").append(l.getZone()).append(", open ").append(l.getOpenHours()).append("), ")
                    .append(l.getAvailableStock()).append(" boxes available\n");
        }
        return sb.toString();
    }

    // ------------------------------------------------------------ AI assistant

    /**
     * Builds the facts the assistant is allowed to use: programme rules, live
     * stall stock, and (for a student) their box, deadline and impact. The
     * same facts feed the online AI and the offline fallback, so both answers
     * agree with the real data.
     */
    public String buildAssistantContext(User user, double lat, double lng, boolean hasLocation) {
        long now = nowSeconds();
        StringBuilder sb = new StringBuilder();
        sb.append("PROGRAMME RULES\n");
        sb.append("- Borrow a reusable container at the ").append(HUB_LOCATION_NAME)
                .append(" hub; pay an RM").append(DEPOSIT_RM)
                .append(" deposit offline (cash or Touch 'n Go) at the counter. The website never handles money.\n");
        sb.append("- Return to the ").append(HUB_LOCATION_NAME).append(" hub within ")
                .append(BORROW_HOURS).append(" hours (3 days) with a live photo of the container. ")
                .append("The deposit is refunded at the counter.\n");
        sb.append("- The system emails a reminder on loan day 1, 2 and 3, then an overdue warning ")
                .append("on day 4, 7 and a final warning on day 10.\n");
        sb.append("- On-time return: +").append(POINTS_PER_RETURN).append(" points and ")
                .append(GRAMS_PER_CYCLE).append(" g single-use plastic avoided. Late return: no points.\n");
        sb.append("- After ").append(BLOCK_AFTER_HOURS)
                .append(" hours (day 10) the account is blocked until the PIC confirms the return. PIC phone: ")
                .append(getPicContact()).append("\n");
        sb.append("- One container per student at a time. Each return photo can be used only once.\n\n");

        sb.append("PILOT HUB (live stock)\n");
        LocationNode[] stalls = hasLocation ? getLocationsByDistance(lat, lng) : copyLocations();
        for (int i = 0; i < stalls.length; i++) {
            LocationNode l = stalls[i];
            sb.append("- ").append(l.getName()).append(" [").append(l.getZone()).append("] ")
                    .append(l.getAvailableStock()).append(" boxes, open ").append(l.getOpenHours());
            if (hasLocation) {
                int walkM = walkingMeters(distanceMeters(lat, lng, l.getLatitude(), l.getLongitude()));
                sb.append(", about ").append(walkingMinutes(walkM)).append(" min walk (")
                        .append(walkM).append(" m)");
            }
            sb.append('\n');
        }
        if (!hasLocation) {
            sb.append("(The student's location is unknown.)\n");
        }

        if (user instanceof Student) {
            Student s = (Student) user;
            sb.append("\nTHE STUDENT\n");
            sb.append("- Name: ").append(s.getName()).append(", kkCode/college: ").append(s.getKkCode()).append('\n');
            sb.append("- Account: ").append(s.getStatus()).append('\n');
            BorrowRecord open = findOpenRecordForUser(s.getUserId());
            if (open == null) {
                sb.append("- Not holding a box right now.\n");
            } else {
                LocationNode from = findLocationById(open.getBorrowLocId());
                long left = open.getDueTime() - now;
                sb.append("- Holding ").append(open.getContainerId()).append(" borrowed at ")
                        .append(from == null ? open.getBorrowLocId() : from.getName()).append(". ");
                if (left > 0) {
                    sb.append("Due in ").append(formatDuration(left)).append(".\n");
                } else {
                    sb.append("OVERDUE by ").append(formatDuration(-left))
                            .append(" (blocks at ").append(BLOCK_AFTER_HOURS).append(" h).\n");
                }
            }
            sb.append("- Points: ").append(s.getRewardPoints()).append(" (level ").append(s.getTierName());
            if (s.getPointsToNextTier() > 0) {
                sb.append(", ").append(s.getPointsToNextTier()).append(" points to the next level");
            }
            sb.append(")\n");
            sb.append("- Boxes reused on time: ").append(s.getTotalCycles()).append(", plastic avoided: ")
                    .append(s.getPlasticSavedG()).append(" g, current on-time streak: ")
                    .append(countOnTimeStreak(s.getUserId())).append('\n');
            int rank = getKkRank(s);
            if (rank > 0) {
                sb.append("- College league position: #").append(rank).append('\n');
            }
        }
        return sb.toString();
    }

    /** Sends the question plus live context to the AI service. */
    public String askAssistant(User user, String question, double lat, double lng, boolean hasLocation)
            throws AIServiceException, InvalidInputException {
        String q = question == null ? "" : question.trim();
        if (q.isEmpty()) {
            throw new InvalidInputException("Type a question first.");
        }
        if (q.length() > 500) {
            throw new InvalidInputException("Keep your question under 500 characters.");
        }
        String prompt = "You are EcoBox, the friendly assistant of Universiti Malaya's reusable lunchbox "
                + "programme. Answer the student's question using ONLY the facts below. "
                + "Be concrete: name stalls, minutes and deadlines. Reply in plain text, at most 90 words, "
                + "no markdown. If the question is unrelated to EcoBox, campus food or cutting waste, "
                + "say in one sentence what you can help with.\n\n"
                + buildAssistantContext(user, lat, lng, hasLocation)
                + "\nQUESTION: " + q;
        return aiHelper.ask(prompt);
    }

    /**
     * Rule-based answer used when the AI service is unavailable. It reads the
     * same live data, so the student still gets a correct, specific reply.
     */
    public String answerOffline(User user, String question, double lat, double lng, boolean hasLocation) {
        String q = question == null ? "" : question.toLowerCase();
        Student s = (user instanceof Student) ? (Student) user : null;
        BorrowRecord open = s == null ? null : findOpenRecordForUser(s.getUserId());
        long now = nowSeconds();

        if (s != null && Student.STATUS_BLOCKED.equals(s.getStatus())
                && (q.contains("block") || q.contains("borrow") || q.contains("why") || q.contains("can't") || q.contains("cannot"))) {
            return "Your account is blocked because a box passed the " + BLOCK_AFTER_HOURS
                    + "-hour limit. Bring the box to the PIC (" + getPicContact()
                    + "). Once they confirm it, your account is unlocked straight away. No points are given for that box.";
        }

        if (containsAny(q, new String[] {"tip", "reduce", "footprint", "waste", "greener", "sustainab", "plastic", "impact", "environment"})) {
            StringBuilder sb = new StringBuilder();
            if (s != null) {
                sb.append("So far you've kept ").append(s.getPlasticSavedG()).append(" g of single-use packaging out of the bin. ");
            }
            sb.append("Three easy wins: borrow an EcoBox for every takeaway lunch (5 lunches a week = ")
                    .append(5 * GRAMS_PER_CYCLE).append(" g a week, about ")
                    .append(String.format("%.1f", 5 * GRAMS_PER_CYCLE * 14 / 1000.0))
                    .append(" kg a semester); say no to plastic cutlery and straws at the counter; refill a bottle instead of buying drinks in plastic.");
            return sb.toString();
        }

        if (containsAny(q, new String[] {"return", "due", "deadline", "late", "drop", "how long", "time left"})) {
            if (open == null) {
                return "You aren't holding a container right now, so there is nothing to return. "
                        + "When you do borrow one, you have " + BORROW_HOURS + " hours (3 days) and return it to the "
                        + HUB_LOCATION_NAME + " hub.";
            }
            long left = open.getDueTime() - now;
            String when = left > 0 ? "It's due in " + formatDuration(left) + "."
                    : "It's overdue by " + formatDuration(-left) + ", so return it now (no points, but it avoids a block at "
                    + BLOCK_AFTER_HOURS + " h).";
            LocationNode target = hasLocation ? findNearestLocation(lat, lng, false) : findLocationById(open.getBorrowLocId());
            String where = target == null ? "" : " Nearest return point: " + target.getName()
                    + (hasLocation ? ", about " + walkingMinutes(walkingMeters(distanceMeters(lat, lng,
                    target.getLatitude(), target.getLongitude()))) + " min away" : "")
                    + " (open " + target.getOpenHours() + ").";
            return "You're holding " + open.getContainerId() + ". " + when + where
                    + " Take a live photo of the box at the stall to finish the return.";
        }

        if (containsAny(q, new String[] {"point", "level", "tier", "rank", "league", "reward", "streak", "score"})) {
            if (s == null) {
                return "Students earn " + POINTS_PER_RETURN + " points for every on-time return and climb from Seedling to Rainforest.";
            }
            int rank = getKkRank(s);
            return "You have " + s.getRewardPoints() + " points (" + s.getTierName() + ")"
                    + (s.getPointsToNextTier() > 0 ? ", " + s.getPointsToNextTier() + " to the next level" : "")
                    + ". On-time streak: " + countOnTimeStreak(s.getUserId()) + ". "
                    + (rank > 0 ? s.getKkCode() + " is #" + rank + " in the KK league. " : "")
                    + "Each on-time return adds " + POINTS_PER_RETURN + " points.";
        }

        if (containsAny(q, new String[] {"deposit", "refund", "money", "pay", "tng", "touch", "cash", "rm"})) {
            return "The RM" + DEPOSIT_RM + " deposit is paid at the stall counter (cash or Touch 'n Go) when you borrow, "
                    + "and refunded at the counter when you return. EcoBox never takes payments online.";
        }

        if (containsAny(q, new String[] {"photo", "camera", "picture", "snap"})) {
            return "At the return stall, open Return and take a live photo of the box on the counter. "
                    + "Each photo can only be used once, and screenshots or downloaded images are not accepted.";
        }

        if (containsAny(q, new String[] {"hour", "open", "close"})) {
            return "Hub hours:\n" + buildStockListText().trim();
        }

        if (containsAny(q, new String[] {"borrow", "where", "get", "nearest", "stock", "available", "pick", "lunch", "box"})) {
            if (open != null) {
                return "You're already holding " + open.getContainerId()
                        + ". Return it first (one box per student), then you can borrow again.";
            }
            LocationNode best = hasLocation ? findNearestLocation(lat, lng, true) : findBestStockedLocation();
            if (best == null || best.getAvailableStock() == 0) {
                return "The " + HUB_LOCATION_NAME + " hub is out of containers right now. Check back soon, as returns refill the hub during the day.";
            }
            StringBuilder sb = new StringBuilder();
            if (hasLocation) {
                int walkM = walkingMeters(distanceMeters(lat, lng, best.getLatitude(), best.getLongitude()));
                sb.append("Pick-up point: ").append(best.getName()).append(", about ")
                        .append(walkingMinutes(walkM)).append(" min walk, ");
            } else {
                sb.append("Pick-up point: ").append(best.getName()).append(", ");
            }
            sb.append(best.getAvailableStock()).append(" containers, open ").append(best.getOpenHours()).append(". ");
            sb.append("Ask for an EcoBox, pay the RM").append(DEPOSIT_RM)
                    .append(" deposit, then tap Borrow and type the code on the lid.");
            return sb.toString();
        }

        StringBuilder sb = new StringBuilder("I can help you find a stall with boxes, check your deadline, explain the deposit and photo rules, or show your impact. ");
        if (open != null) {
            long left = open.getDueTime() - now;
            sb.append("Right now you're holding ").append(open.getContainerId())
                    .append(left > 0 ? ", due in " + formatDuration(left) + "." : ", which is overdue.");
        } else if (s != null) {
            sb.append("You're not holding a box. Try: \"Where can I get a box?\"");
        }
        return sb.toString();
    }

    /** AI sustainability summary for the admin dashboard, also logged. */
    public String askSustainabilitySummary() throws AIServiceException {
        String prompt = "Write a 3-sentence ESG update for the UM EcoBox campus programme for the "
                + "student committee. Plain text, no markdown. Use only these numbers. "
                + "Completed cycles: " + countCompletedCycles()
                + ", on-time returns: " + countOnTimeReturns()
                + ", plastic saved: " + countTotalPlasticG() + " grams, "
                + "registered students: " + countStudents()
                + ", blocked students: " + countByStatus(Student.STATUS_BLOCKED)
                + ", open borrows: " + getOpenRecords().length
                + ", boxes waiting at stalls: " + countStockAtStalls() + ".";
        return aiHelper.ask(prompt);
    }

    /** Offline version of the ESG summary built from the same numbers. */
    public String summaryOffline() {
        int cycles = countCompletedCycles();
        int onTime = countOnTimeReturns();
        int rate = cycles == 0 ? 0 : (int) Math.round(onTime * 100.0 / cycles);
        String[] names = new String[MAX_USERS];
        int[] returns = new int[MAX_USERS];
        int[] members = new int[MAX_USERS];
        int count = buildKkLeague(names, returns, members);
        String leader = count > 0 && returns[0] > 0 ? " " + names[0] + " leads the KK league." : "";
        return "EcoBox completed " + cycles + " reuse cycles, with " + onTime + " on-time returns (" + rate
                + "%) and an estimated " + countTotalPlasticG() + " g of plastic avoided." + leader
                + " Boxes still on loan: " + getOpenRecords().length + ". Accounts needing committee follow-up: "
                + countByStatus(Student.STATUS_BLOCKED) + ".";
    }

    private static boolean containsAny(String text, String[] words) {
        for (int i = 0; i < words.length; i++) {
            if (text.contains(words[i])) {
                return true;
            }
        }
        return false;
    }

    /** "5 h 12 min" style text for a number of seconds. */
    public static String formatDuration(long seconds) {
        long minutes = Math.max(0, seconds) / 60;
        long hours = minutes / 60;
        long rest = minutes % 60;
        if (hours == 0) {
            return rest + " min";
        }
        return hours + " h " + rest + " min";
    }

    private LocationNode[] copyLocations() {
        LocationNode[] copy = new LocationNode[getLocationCount()];
        for (int i = 0; i < copy.length; i++) copy[i] = getLocation(i);
        return copy;
    }

    // ---------------------------------------------------------------- storage

    public void addUser(User user) {
        if (userCount < MAX_USERS) {
            users[userCount++] = user;
        }
    }

    public void addContainer(Container container) {
        if (containerCount < MAX_CONTAINERS) {
            containers[containerCount++] = container;
        }
    }

    public void addLocation(LocationNode location) {
        if (locationCount < MAX_LOCATIONS) {
            locations[locationCount++] = location;
        }
    }

    public void addRecord(BorrowRecord record) {
        if (recordCount < MAX_RECORDS) {
            records[recordCount++] = record;
        }
    }

    public void addCollege(College college) {
        if (collegeCount < MAX_COLLEGES && college != null) {
            colleges[collegeCount++] = college;
        }
    }

    public int getCollegeCount() {
        return collegeCount;
    }

    public College getCollege(int index) {
        return colleges[index];
    }

    public College findCollege(String code) {
        if (code == null) {
            return null;
        }
        for (int i = 0; i < collegeCount; i++) {
            if (colleges[i].getCode().equalsIgnoreCase(code.trim())) {
                return colleges[i];
            }
        }
        return null;
    }

    /** Adds one to the hub's borrowed/returned pilot counters. */
    private void bumpCollege(String code, boolean borrow) {
        College college = findCollege(code);
        if (college == null) {
            return;
        }
        if (borrow) {
            college.recordBorrow();
        } else {
            college.recordReturn();
        }
    }

    /**
     * Ranks the residential colleges by borrowed+returned (the hub is skipped).
     * The result is parallel to the college array: 1, 2 or 3 for the top three,
     * 0 for everyone else. Used to draw a different crown for each place.
     */
    public int[] collegeRanks() {
        int[] ranks = new int[collegeCount];
        for (int place = 1; place <= 3; place++) {
            int best = -1;
            for (int i = 0; i < collegeCount; i++) {
                if (colleges[i].isHub() || ranks[i] != 0) {
                    continue;
                }
                if (best == -1 || outranks(colleges[i], colleges[best])) {
                    best = i;
                }
            }
            if (best >= 0) {
                ranks[best] = place;
            }
        }
        return ranks;
    }

    private static boolean outranks(College a, College b) {
        if (a.score() != b.score()) {
            return a.score() > b.score();
        }
        if (a.getBorrowed() != b.getBorrowed()) {
            return a.getBorrowed() > b.getBorrowed();
        }
        return a.getCode().compareTo(b.getCode()) < 0;
    }

    public int getUserCount() {
        return userCount;
    }

    public User getUser(int index) {
        return users[index];
    }

    public int getContainerCount() {
        return containerCount;
    }

    public Container getContainer(int index) {
        return containers[index];
    }

    public int getLocationCount() {
        int count = 0;
        for (int i = 0; i < locationCount; i++) if (locations[i].isParticipating()) count++;
        return count;
    }
    public int getStoredLocationCount() { return locationCount; }
    public LocationNode getStoredLocation(int index) { return locations[index]; }

    public LocationNode getLocation(int index) {
        for (int i = 0, n = 0; i < locationCount; i++) if (locations[i].isParticipating()) {
            if (n++ == index) return locations[i];
        }
        throw new IndexOutOfBoundsException("Unknown hub index.");
    }

    public int getRecordCount() {
        return recordCount;
    }

    public BorrowRecord getRecord(int index) {
        return records[index];
    }

    public int getReminderLogCount() {
        return reminderLogCount;
    }

    public String getReminderLogEntry(int index) {
        return reminderLog[index];
    }

    /** Restores one "recordId|loanDay|stamp|email|kind" line from reminders_log.txt. */
    public void addReminderLogLine(String line) {
        if (line != null && !line.trim().isEmpty() && reminderLogCount < MAX_REMINDER_LOG) {
            reminderLog[reminderLogCount++] = line.trim();
        }
    }

    public static long nowSeconds() {
        return System.currentTimeMillis() / 1000L;
    }
}
