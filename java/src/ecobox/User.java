package ecobox;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/**
 * Abstract parent class for everyone who can log in to the EcoBox system.
 * Student and Admin extend this class and override the abstract methods
 * below, so the rest of the program can treat every account as a User
 * while each role behaves differently (polymorphism).
 */
public abstract class User {
    /** Password every seeded demo account starts with. */
    public static final String DEFAULT_PASSWORD = "ecobox123";

    protected String userId;
    protected String name;
    protected String email;
    protected String kkCode;
    protected String passwordHash;

    /** Creates a user with the shared fields every account needs. */
    public User(String userId, String name, String email, String kkCode, String passwordHash) {
        this.userId = userId;
        this.name = name;
        this.email = email;
        this.kkCode = kkCode;
        if (passwordHash == null || passwordHash.trim().isEmpty() || "-".equals(passwordHash.trim())) {
            // Older users.txt lines have no hash column: fall back to the demo password.
            this.passwordHash = hashPassword(email, DEFAULT_PASSWORD);
        } else {
            this.passwordHash = passwordHash.trim();
        }
    }

    public String getUserId() {
        return userId;
    }

    public String getName() {
        return name;
    }

    public String getEmail() {
        return email;
    }

    public String getKkCode() {
        return kkCode;
    }

    /** A migrated account must choose a real KK before borrowing. */
    public void setKkCode(String code) { this.kkCode = code; }

    /** True when the typed password hashes to the stored hash. */
    public boolean checkPassword(String password) {
        return password != null && passwordHash.equals(hashPassword(email, password));
    }

    /**
     * SHA-256 of "email-lowercase:password" as hex. Passwords are never
     * stored in plain text inside users.txt.
     */
    public static String hashPassword(String email, String password) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            String salted = (email == null ? "" : email.trim().toLowerCase()) + ":" + password;
            byte[] bytes = digest.digest(salted.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (int i = 0; i < bytes.length; i++) {
                String part = Integer.toHexString(bytes[i] & 0xff);
                if (part.length() == 1) {
                    hex.append('0');
                }
                hex.append(part);
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException e) {
            // SHA-256 ships with every JDK, so this cannot happen in practice.
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    /** File tag used by FileStorageManager, e.g. STUDENT or ADMIN. */
    public abstract String getRole();

    /** Text shown after login; students and admins format it differently. */
    public abstract String getDashboardInfo();

    /** Students may borrow while ACTIVE; admins never borrow containers. */
    public abstract boolean canBorrow();

    /** Page the web GUI opens after login: /student or /admin. */
    public abstract String getHomePath();

    /** One pipe-delimited line written to users.txt. */
    public abstract String toFileLine();
}
