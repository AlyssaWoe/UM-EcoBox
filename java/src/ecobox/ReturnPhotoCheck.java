package ecobox;

import java.io.ByteArrayInputStream;
import java.security.MessageDigest;
import java.util.Base64;
import javax.imageio.ImageIO;

/** Validates JPEG input, calculates the server fingerprint and asks AIHelper for a container check. */
public final class ReturnPhotoCheck {
    private ReturnPhotoCheck() { }

    public static String check(AIHelper ai, byte[] photo) throws InvalidReturnPhotoException, AIServiceException {
        if (photo == null || photo.length < 100 || photo.length > 3_000_000) throw new InvalidReturnPhotoException("Take a clear live photo of the container.");
        try {
            if ((photo[0] & 255) != 255 || (photo[1] & 255) != 216) throw new InvalidReturnPhotoException("A valid camera JPEG is required.");
            java.awt.image.BufferedImage image = ImageIO.read(new ByteArrayInputStream(photo));
            if (image == null || image.getWidth() < 10 || image.getHeight() < 10 || image.getWidth() > 4096 || image.getHeight() > 4096) {
                throw new InvalidReturnPhotoException("The photo could not be read. Retake it with the camera.");
            }
        } catch (java.io.IOException e) { throw new InvalidReturnPhotoException("The photo could not be decoded."); }
        String result = ai.ask("ECOBOX_CONTAINER_PHOTO\n" + Base64.getEncoder().encodeToString(photo));
        JsonValue parsed = JsonValue.parse(result);
        if (!"true".equals(parsed.get("containsContainer").asString("false"))) {
            throw new InvalidReturnPhotoException("No container was detected. Keep a container clearly in frame and take another photo.");
        }
        return result;
    }

    public static String fingerprint(byte[] photo) throws InvalidReturnPhotoException {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(photo);
            StringBuilder value = new StringBuilder();
            for (int i = 0; i < hash.length; i++) value.append(String.format("%02x", hash[i] & 255));
            return value.toString();
        } catch (java.security.NoSuchAlgorithmException e) { throw new InvalidReturnPhotoException("Photo fingerprint unavailable."); }
    }
}
