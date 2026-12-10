package agh.po.symulator;

import java.util.Objects;

public class Samochod
{
    private  Silnik silnik;
    private  SkrzyniaBiegow skrzynia;
    private  Sprzeglo sprzeglo;
    private  Pozycja pozycja;

    public Samochod()
    {
        this(new Silnik(), new SkrzyniaBiegow(), new Sprzeglo(), new Pozycja());
    }

    public Samochod(Silnik silnik, SkrzyniaBiegow skrzynia,
                    Sprzeglo sprzeglo, Pozycja pozycja)
    {
        this.silnik = Objects.requireNonNull(silnik, "silnik");
        this.skrzynia = Objects.requireNonNull(skrzynia, "skrzynia");
        this.sprzeglo = Objects.requireNonNull(sprzeglo, "sprzęgło");
        this.pozycja = Objects.requireNonNull(pozycja, "pozycja");
        this.skrzynia.ustawSprzeglo(this.sprzeglo);
    }

    public void wlacz()
    {

        silnik.wlacz();
    }

    /** Dodanie gazu w tym symulatorze zwiększa obroty silnika. */
    public void dodajGazu() {
        if (sprzeglo.getStanSprzegla()) {
            throw new IllegalStateException("Nie można dodać gazu przy wciśniętym sprzęgle.");
        }
        silnik.zwiekszObroty();
    }

    /** Wykonuje krok jazdy przy uruchomionym silniku i włączonym biegu. */
    public void jedz(double czas, double predkosc, Pozycja cel) {
        if (!silnik.czyUruchomiony()) {
            throw new IllegalStateException("Nie można jechać z wyłączonym silnikiem. Włącz silnik.");
        }
        if (skrzynia.getAktualnyBieg() == 0) {
            throw new IllegalStateException("Nie można jechać na luzie. Włącz bieg.");
        }
        pozycja.przeniesc(czas, predkosc, cel);
    }

    public void wylacz() throws Exception {
        silnik.wylacz();
        boolean byloWcisniete = sprzeglo.getStanSprzegla();
        sprzeglo.wcisnij();
        try
        {
            skrzynia.ustawLuz();
        }
        finally
        {
            if (!byloWcisniete)
            {
                sprzeglo.zwolnij();
            }
        }
    }

    public Silnik getSilnik()
    {
        return silnik;
    }

    public SkrzyniaBiegow getSkrzynia()
    {
        return skrzynia;
    }

    public Sprzeglo getSprzeglo()
    {
        return sprzeglo;
    }

    public Pozycja getPozycja()
    {
        return pozycja;
    }

    /** Suma cen trzech zamontowanych części. */
    public double getCena() {
        return silnik.getCena() + skrzynia.getCena() + sprzeglo.getCena();
    }

    /** Suma wag trzech zamontowanych części, w kilogramach. */
    public double getWaga() {
        return silnik.getWaga() + skrzynia.getWaga() + sprzeglo.getWaga();
    }

    @Override
    public String toString()
    {
        return "Status: silnik=" + (silnik.czyUruchomiony() ? "włączony" : "wyłączony")
                + ", obroty=" + silnik.getObroty()
                + ", bieg=" + skrzynia.getAktualnyBieg()
                + ", sprzęgło=" + (sprzeglo.getStanSprzegla() ? "wciśnięte" : "zwolnione")
                + ", pozycja=" + pozycja.getPozycja();
    }
}
