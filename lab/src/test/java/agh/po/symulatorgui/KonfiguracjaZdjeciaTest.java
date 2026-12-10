package agh.po.symulatorgui;

import java.io.IOException;
import java.io.InputStream;
import org.junit.Test;

import static org.junit.Assert.*;

public class KonfiguracjaZdjeciaTest {
    @Test
    public void domyslneZdjecieSzerszeniaJestDostepneWZasobach() throws IOException {
        var zdjecie = KonfiguracjaZdjecia.wczytajZdjecie();
        assertTrue(zdjecie.toExternalForm().endsWith("/images/szerszen.png"));
        try (InputStream plik = zdjecie.openStream()) {
            assertArrayEquals(new byte[]{(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10}, plik.readNBytes(8));
        }
    }

    @Test
    public void odczytujeSciezkeZKonfiguracji() throws IOException {
        assertEquals("/images/Szerszen.jpg", KonfiguracjaZdjecia.odczytajSciezke(
                "{\n  \"zdjecie\": \"/images/Szerszen.jpg\"\n}"));
    }

    @Test
    public void odrzucaNiepoprawnaKonfiguracje() {
        for (String json : new String[]{"{}", "{\"zdjecie\": null}",
                "{\"zdjecie\": \"C:/Szerszen.jpg\"}", "nie jest jsonem"}) {
            assertThrows(IOException.class, () -> KonfiguracjaZdjecia.odczytajSciezke(json));
        }
    }
}
