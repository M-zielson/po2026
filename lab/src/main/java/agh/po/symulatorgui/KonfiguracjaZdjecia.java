package agh.po.symulatorgui;

import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class KonfiguracjaZdjecia {
    // Mała konfiguracja ma jedno pole: ścieżkę zasobu (bez sekwencji escape).
    private static final Pattern FORMAT = Pattern.compile(
            "\\s*\\{\\s*\"zdjecie\"\\s*:\\s*\"(/[a-zA-Z0-9_./-]+)\"\\s*}\\s*");

    private KonfiguracjaZdjecia() {
    }

    static URL wczytajZdjecie() throws IOException {
        try (InputStream plik = KonfiguracjaZdjecia.class.getResourceAsStream("samochod.json")) {
            if (plik == null) {
                throw new IOException("Brak konfiguracji samochod.json.");
            }
            String sciezka = odczytajSciezke(new String(plik.readAllBytes(), StandardCharsets.UTF_8));
            URL zdjecie = KonfiguracjaZdjecia.class.getResource(sciezka);
            if (zdjecie == null) {
                throw new IOException("Brak zdjęcia wskazanego w samochod.json: " + sciezka);
            }
            return zdjecie;
        }
    }

    static String odczytajSciezke(String json) throws IOException {
        Matcher wynik = FORMAT.matcher(json);
        if (!wynik.matches()) {
            throw new IOException("samochod.json musi zawierać pole zdjecie ze ścieżką zasobu.");
        }
        return wynik.group(1);
    }
}
