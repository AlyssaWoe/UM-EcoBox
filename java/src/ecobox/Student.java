package ecobox;

/**
 * A UM student account. Tracks eco points, plastic saved and whether the
 * account is ACTIVE or BLOCKED after an overdue container.
 */
public class Student extends User {
    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_BLOCKED = "BLOCKED";

    /** Point thresholds for the four eco levels shown in the GUI. */
    public static final int[] TIER_POINTS = {0, 50, 150, 300};
    public static final String[] TIER_NAMES = {"Seedling", "Sprout", "Sapling", "Rainforest"};

    private int rewardPoints;
    private int plasticSavedG;
    private int totalCycles;
    private String status;

    public Student(String userId, String name, String email, String kkCode,
                   int rewardPoints, int plasticSavedG, int totalCycles, String status,
                   String passwordHash) {
        super(userId, name, email, kkCode, passwordHash);
        this.rewardPoints = rewardPoints;
        this.plasticSavedG = plasticSavedG;
        this.totalCycles = totalCycles;
        this.status = status;
    }

    public int getRewardPoints() {
        return rewardPoints;
    }

    public int getPlasticSavedG() {
        return plasticSavedG;
    }

    public int getTotalCycles() {
        return totalCycles;
    }

    /** Rebuild current KK impact from confirmed transaction records. */
    void reconcileImpact(int points, int returns) {
        rewardPoints = points;
        totalCycles = returns;
        plasticSavedG = returns * EcoBoxManager.GRAMS_PER_CYCLE;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    /** Adds reward points after an on-time return. */
    public void addPoints(int points) {
        if (points > 0) {
            rewardPoints += points;
        }
    }

    /** Adds a finished cycle and the plastic weight it represents. */
    public void addCycle(int gramsSaved) {
        totalCycles++;
        if (gramsSaved > 0) {
            plasticSavedG += gramsSaved;
        }
    }

    /** Index into TIER_NAMES for the current points. */
    public int getTierIndex() {
        int tier = 0;
        for (int i = 0; i < TIER_POINTS.length; i++) {
            if (rewardPoints >= TIER_POINTS[i]) {
                tier = i;
            }
        }
        return tier;
    }

    public String getTierName() {
        return TIER_NAMES[getTierIndex()];
    }

    /** Points needed to reach the next level, or 0 at the top level. */
    public int getPointsToNextTier() {
        int next = getTierIndex() + 1;
        if (next >= TIER_POINTS.length) {
            return 0;
        }
        return TIER_POINTS[next] - rewardPoints;
    }

    @Override
    public String getRole() {
        return "STUDENT";
    }

    @Override
    public String getDashboardInfo() {
        return "Student: " + name
                + " | College/KK: " + kkCode
                + " | Points: " + rewardPoints + " (" + getTierName() + ")"
                + " | Plastic saved: " + plasticSavedG + " g"
                + " | Cycles: " + totalCycles
                + " | Status: " + status;
    }

    @Override
    public boolean canBorrow() {
        return STATUS_ACTIVE.equals(status);
    }

    @Override
    public String getHomePath() {
        return "/student";
    }

    @Override
    public String toFileLine() {
        return getRole() + "|" + userId + "|" + name + "|" + email + "|" + kkCode
                + "|" + rewardPoints + "|" + plasticSavedG + "|" + totalCycles + "|" + status
                + "|" + passwordHash;
    }
}
