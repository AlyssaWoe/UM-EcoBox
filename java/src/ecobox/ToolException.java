package ecobox;

/** Thrown when the AI asks for a tool with missing or invalid arguments, or without permission. */
public class ToolException extends EcoBoxException {
    private final String code;

    public ToolException(String code, String message) {
        super(message);
        this.code = code;
    }

    @Override
    public String getCode() {
        return code;
    }

    @Override
    public int getHttpStatus() {
        return 400;
    }
}
