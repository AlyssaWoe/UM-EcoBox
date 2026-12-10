package ecobox;

/** Thrown when a container id is unknown or the container is already IN_USE. */
public class ContainerUnavailableException extends EcoBoxException {
    public ContainerUnavailableException(String message) {
        super(message);
    }

    @Override
    public String getCode() {
        return "CONTAINER_UNAVAILABLE";
    }

    @Override
    public int getHttpStatus() {
        return 409;
    }
}
