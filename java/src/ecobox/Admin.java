package ecobox;

/**
 * A committee admin / person-in-charge (PIC). Admins never borrow containers;
 * they track overdue accounts, unblock students and export reports.
 */
public class Admin extends User {
    private String adminRole;
    private String phoneContact;

    public Admin(String userId, String name, String email, String kkCode,
                 String adminRole, String phoneContact, String passwordHash) {
        super(userId, name, email, kkCode, passwordHash);
        this.adminRole = adminRole;
        this.phoneContact = phoneContact;
    }

    public String getAdminRole() {
        return adminRole;
    }

    public String getPhoneContact() {
        return phoneContact;
    }

    @Override
    public String getRole() {
        return "ADMIN";
    }

    @Override
    public String getDashboardInfo() {
        return "Admin: " + name
                + " | Role: " + adminRole
                + " | PIC phone: " + phoneContact;
    }

    @Override
    public boolean canBorrow() {
        // Admins manage inventory; they are not allowed to borrow containers.
        return false;
    }

    @Override
    public String getHomePath() {
        return "/admin";
    }

    @Override
    public String toFileLine() {
        return getRole() + "|" + userId + "|" + name + "|" + email + "|" + kkCode
                + "|" + adminRole + "|" + phoneContact + "|" + passwordHash;
    }
}
