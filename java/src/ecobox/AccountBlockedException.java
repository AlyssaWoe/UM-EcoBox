package ecobox;

/** Thrown when a BLOCKED student tries to borrow or self-return a container. */
public class AccountBlockedException extends EcoBoxException {
    public AccountBlockedException(String message) {
        super(message);
    }

    @Override
    public String getCode() {
        return "ACCOUNT_BLOCKED";
    }

    @Override
    public int getHttpStatus() {
        return 403;
    }
}
