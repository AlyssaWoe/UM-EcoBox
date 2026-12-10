package ecobox;

/** Thrown when user input is missing or malformed (unknown stall, bad email, duplicate account, ...). */
public class InvalidInputException extends EcoBoxException {
    public InvalidInputException(String message) {
        super(message);
    }

    @Override
    public String getCode() {
        return "INVALID_INPUT";
    }

    @Override
    public int getHttpStatus() {
        return 400;
    }
}
