package ecobox;

/** Thrown when a return photo is missing, reused, or fails validation. */
public class InvalidReturnPhotoException extends EcoBoxException {
    public InvalidReturnPhotoException(String message) {
        super(message);
    }

    @Override
    public String getCode() {
        return "PHOTO_REJECTED";
    }

    @Override
    public int getHttpStatus() {
        return 422;
    }
}
