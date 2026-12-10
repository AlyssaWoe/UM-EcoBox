package ecobox;

/**
 * Abstract parent of every business-rule exception in UM EcoBox.
 * Each subclass overrides getCode() and getHttpStatus(), so the web bridge
 * can turn any rule violation into the right HTTP reply with one catch block
 * (polymorphism on exceptions).
 */
public abstract class EcoBoxException extends Exception {
    public EcoBoxException(String message) {
        super(message);
    }

    /** Short machine-readable code sent to the web GUI, e.g. ACCOUNT_BLOCKED. */
    public abstract String getCode();

    /** HTTP status the web bridge replies with for this situation. */
    public abstract int getHttpStatus();
}
