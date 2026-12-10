package ecobox;

/** Thrown when an email/password pair does not match any account, or a session token is unknown. */
public class InvalidLoginException extends EcoBoxException {
    public InvalidLoginException(String message) {
        super(message);
    }

    @Override
    public String getCode() {
        return "INVALID_LOGIN";
    }

    @Override
    public int getHttpStatus() {
        return 401;
    }
}
