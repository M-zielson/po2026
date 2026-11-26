package agh.po.symulator;

import java.util.Objects;

public class SkrzyniaBiegow extends Komponent {
    private int aktualnyBieg;
    private final int iloscBiegow;
    private Sprzeglo sprzeglo;

    public SkrzyniaBiegow()
    {
        this("Nieznany", "Manualna", 5);
    }

    public SkrzyniaBiegow(String producent, String model, int iloscBiegow)
    {
        this(producent, model, iloscBiegow, new Sprzeglo());
    }

    public SkrzyniaBiegow(String producent, String model, int iloscBiegow, Sprzeglo sprzeglo)
    {
        super(producent, model);
        if (iloscBiegow <= 0)
        {
            throw new IllegalArgumentException("Liczba biegów musi być dodatnia.");
        }
        this.iloscBiegow = iloscBiegow;
        ustawSprzeglo(sprzeglo);
    }

    // Samochód łączy skrzynię ze swoim sprzęgłem.
    void ustawSprzeglo(Sprzeglo sprzeglo)
    {
        this.sprzeglo = Objects.requireNonNull(sprzeglo, "sprzęgło");
    }

    public Sprzeglo getSprzeglo()
    {
        return sprzeglo;
    }

    private void sprawdzSprzeglo() throws Exception
    {
        if (!sprzeglo.getStanSprzegla())
        {
            throw new Exception("Zmiana biegu wymaga wciśniętego sprzęgła.");
        }
    }

    public void zwiekszBieg() throws Exception {
        sprawdzSprzeglo();
        if (aktualnyBieg < iloscBiegow)
        {
            aktualnyBieg++;
        }
    }

    public void zmniejszBieg() throws Exception {
        sprawdzSprzeglo();
        if (aktualnyBieg > 0)
        {
            aktualnyBieg--;
        }
    }

    public void ustawLuz() throws Exception {
        sprawdzSprzeglo();
        aktualnyBieg = 0;
    }

    public int getAktualnyBieg()
    {
        return aktualnyBieg;
    }

    public int getIloscBiegow()
    {
        return iloscBiegow;
    }
}
