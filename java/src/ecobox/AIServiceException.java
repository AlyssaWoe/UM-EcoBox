package ecobox;

/** Thrown when the AI helper has no key, no network, or an unusable reply. */
public class AIServiceException extends EcoBoxException {
    public AIServiceException(String message) {
        super(message);
    }

    @Override
    public String getCode() {
        return "AI_UNAVAILABLE";
    }

    @Override
    public int getHttpStatus() {
        return 503;
    }
}
