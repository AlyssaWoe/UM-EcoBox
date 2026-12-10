import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

/** Synthetic JPEG fixtures exercise decoding; they are never evidence of real AI accuracy. */
public class FixturePhoto {
    public static void main(String[] args) throws Exception {
        BufferedImage image = new BufferedImage(96, 72, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = image.createGraphics();
        g.setColor(Color.WHITE); g.fillRect(0, 0, 96, 72);
        g.setColor(args.length > 1 ? new Color("b".equals(args[1]) ? 0x2266cc : 0xcc3322) : Color.GREEN); g.fillRoundRect(12, 16, 72, 40, 10, 10);
        g.dispose(); ImageIO.write(image, "jpg", new File(args[0]));
    }
}
