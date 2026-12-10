package ecobox;

/** Thrown when a student who already holds a container tries to borrow a second one. */
public class BorrowLimitException extends EcoBoxException {
    public BorrowLimitException(String message) {
        super(message);
    }

    @Override
    public String getCode() {
        return "BORROW_LIMIT";
    }

    @Override
    public int getHttpStatus() {
        return 409;
    }
}
