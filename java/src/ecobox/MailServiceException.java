package ecobox;

/**
 * Thrown when a reminder email cannot be delivered: no provider configured,
 * the provider rejected the message, or the network is down. The web GUI
 * catches this and offers a mailto: draft instead, so the reminder can still
 * be sent from the admin's own mail app.
 */
public class MailServiceException extends EcoBoxException {
    public MailServiceException(String message) {
        super(message);
    }

    @Override
    public String getCode() {
        return "EMAIL_UNAVAILABLE";
    }

    @Override
    public int getHttpStatus() {
        return 503;
    }
}