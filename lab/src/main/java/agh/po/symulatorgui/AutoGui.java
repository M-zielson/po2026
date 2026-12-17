package agh.po.symulatorgui;

import agh.po.symulator.*;
import java.util.List;
import java.util.Objects;

/** Dane opisu i jazdy powiązane z konkretnym obiektem symulatora. */
public record AutoGui(String marka, String model, String rejestracja,
                      Pozycja cel, Samochod samochod) {
    public AutoGui {
        Objects.requireNonNull(samochod);
        Objects.requireNonNull(cel);
        if (marka == null || marka.isBlank() || model == null || model.isBlank()
                || rejestracja == null || rejestracja.isBlank()) {
            throw new IllegalArgumentException("Uzupełnij markę, model i numer rejestracyjny.");
        }
    }

    @Override public String toString() {
        return marka + " " + model + " (" + rejestracja + ")";
    }

    public static List<AutoGui> przykladoweAuta() {
        return List.of(
                przyklad("Audi", "Szerszeń", "KR 10001", 7000, 6, 8000, 150, 3000, 50, 900, 12),
                przyklad("Fiat", "Panda", "KR 20002", 5500, 5, 3500, 95, 1600, 30, 450, 8),
                przyklad("BMW", "Seria 3", "KR 30003", 7500, 6, 12000, 185, 4500, 65, 1500, 15));
    }

    private static AutoGui przyklad(String marka, String model, String nr,
                                    int maxObroty, int biegi, double cenaSilnika, double wagaSilnika,
                                    double cenaSkrzyni, double wagaSkrzyni, double cenaSprzegla, double wagaSprzegla) {
        Silnik silnik = new Silnik(marka, "Standardowy", maxObroty);
        SkrzyniaBiegow skrzynia = new SkrzyniaBiegow(marka, "Manualna", biegi);
        Sprzeglo sprzeglo = new Sprzeglo("Sachs", "Standardowe");
        silnik.setCena(cenaSilnika);
        silnik.setWaga(wagaSilnika);
        skrzynia.setCena(cenaSkrzyni);
        skrzynia.setWaga(wagaSkrzyni);
        sprzeglo.setCena(cenaSprzegla);
        sprzeglo.setWaga(wagaSprzegla);
        return new AutoGui(marka, model, nr, new Pozycja(30, 40),
                new Samochod(silnik, skrzynia, sprzeglo, new Pozycja()));
    }
}
