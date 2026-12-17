package agh.po.symulator;

import java.util.Objects;
import java.util.concurrent.CopyOnWriteArrayList;

public class Samochod extends Thread
{
    private static final int KROK_MS = 100;
    private static final int SPADEK_OBROTOW_NA_SEKUNDE = 100;
    private static final double OBROTY_NA_JEDNOSTKE_PREDKOSCI = 25.0;
    private final Silnik silnik;
    private final SkrzyniaBiegow skrzynia;
    private final Sprzeglo sprzeglo;
    private final Pozycja pozycja;
    private final CopyOnWriteArrayList<SamochodListener> listeners = new CopyOnWriteArrayList<>();
    private Pozycja cel;
    // Ostatni bieg, który napędzał auto. Podczas toczenia zmiana biegu nie powoduje przyspieszenia.
    private int biegRuchu;
    private boolean zwroconyWLewo;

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
        setDaemon(true);
        start();
    }

    public void addListener(SamochodListener listener) {
        listeners.addIfAbsent(Objects.requireNonNull(listener));
    }

    public void removeListener(SamochodListener listener) {
        listeners.remove(listener);
    }

    private void notifyListeners() {
        for (SamochodListener listener : listeners) {
            listener.update();
        }
    }

    public synchronized void wlacz() {
        silnik.wlacz();
        notifyListeners();
    }

    /** Dodanie gazu w tym symulatorze zwiększa obroty silnika. */
    public synchronized void dodajGazu() {
        if (sprzeglo.getStanSprzegla()) {
            throw new IllegalStateException("Nie można dodać gazu przy wciśniętym sprzęgle.");
        }
        silnik.zwiekszObroty();
        notifyListeners();
    }

    public synchronized void ujmijGazu() {
        silnik.zmniejszObroty();
        if (!silnik.czyUruchomiony()) {
            biegRuchu = 0;
        }
        notifyListeners();
    }

    public synchronized void zwiekszBieg() throws Exception {
        skrzynia.zwiekszBieg();
        notifyListeners();
    }

    public synchronized void zmniejszBieg() throws Exception {
        skrzynia.zmniejszBieg();
        if (skrzynia.getAktualnyBieg() == 0) {
            biegRuchu = 0;
        }
        notifyListeners();
    }

    public synchronized void wcisnijSprzeglo() {
        sprzeglo.wcisnij();
        notifyListeners();
    }

    public synchronized void zwolnijSprzeglo() {
        sprzeglo.zwolnij();
        notifyListeners();
    }

    /** Wykonuje pojedynczy krok jazdy z parametrami podanymi przez wywołującego. */
    public synchronized void jedz(double czas, double predkosc, Pozycja cel) {
        if (!silnik.czyUruchomiony()) {
            throw new IllegalStateException("Nie można jechać z wyłączonym silnikiem. Włącz silnik.");
        }
        if (skrzynia.getAktualnyBieg() == 0) {
            throw new IllegalStateException("Nie można jechać na luzie. Włącz bieg.");
        }
        if (sprzeglo.getStanSprzegla()) {
            throw new IllegalStateException("Nie można jechać przy wciśniętym sprzęgle.");
        }
        przesun(czas, predkosc, cel);
        notifyListeners();
    }

    public synchronized void jedzDo(Pozycja nowyCel) {
        Objects.requireNonNull(nowyCel, "cel");
        if (!Double.isFinite(nowyCel.getX()) || !Double.isFinite(nowyCel.getY())) {
            throw new IllegalArgumentException("Współrzędne celu muszą być skończone.");
        }
        cel = new Pozycja(nowyCel.getX(), nowyCel.getY());
    }

    public synchronized Pozycja getCel() {
        return cel == null ? null : new Pozycja(cel.getX(), cel.getY());
    }

    /** Uproszczone przełożenie używane do ruchu na mapie. */
    public synchronized double getPredkosc() {
        int bieg = skrzynia.getAktualnyBieg();
        if (!silnik.czyUruchomiony() || bieg == 0) {
            return 0;
        }
        int przelozenie = sprzeglo.getStanSprzegla() ? biegRuchu : bieg;
        return silnik.getObroty() / OBROTY_NA_JEDNOSTKE_PREDKOSCI * przelozenie;
    }

    public synchronized boolean czyZwroconyWLewo() {
        return zwroconyWLewo;
    }

    private void przesun(double czas, double predkosc, Pozycja cel) {
        double poprzednieX = pozycja.getX();
        pozycja.przeniesc(czas, predkosc, cel);
        if (czas > 0 && predkosc > 0 && pozycja.rowna(cel)) {
            pozycja.aktualizujPozycje(cel.getX() - pozycja.getX(), cel.getY() - pozycja.getY());
        }
        if (pozycja.getX() != poprzednieX) {
            zwroconyWLewo = pozycja.getX() < poprzednieX;
        }
    }

    @Override
    public void run() {
        while (!isInterrupted()) {
            try {
                Thread.sleep(KROK_MS);
            } catch (InterruptedException e) {
                interrupt();
                return;
            }
            wykonajKrok();
        }
    }

    private synchronized void wykonajKrok() {
        double predkosc = getPredkosc();
        if (cel == null || predkosc == 0
                || (pozycja.getX() == cel.getX() && pozycja.getY() == cel.getY())) {
            biegRuchu = 0;
            return;
        }
        przesun(KROK_MS / 1000.0, predkosc, cel);
        if (sprzeglo.getStanSprzegla()) {
            silnik.zmniejszObroty(SPADEK_OBROTOW_NA_SEKUNDE * KROK_MS / 1000);
        } else {
            biegRuchu = skrzynia.getAktualnyBieg();
        }
        if (!silnik.czyUruchomiony() || pozycja.rowna(cel)) {
            biegRuchu = 0;
        }
        notifyListeners();
    }

    public synchronized void wylacz() throws Exception {
        silnik.wylacz();
        biegRuchu = 0;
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
        notifyListeners();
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

    /** Spójny odczyt obu współrzędnych podczas ruchu w tle. */
    public synchronized Pozycja getAktualnaPozycja() {
        return new Pozycja(pozycja.getX(), pozycja.getY());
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
    public synchronized String toString()
    {
        return "Status: silnik=" + (silnik.czyUruchomiony() ? "włączony" : "wyłączony")
                + ", obroty=" + silnik.getObroty()
                + ", bieg=" + skrzynia.getAktualnyBieg()
                + ", sprzęgło=" + (sprzeglo.getStanSprzegla() ? "wciśnięte" : "zwolnione")
                + ", pozycja=" + pozycja.getPozycja();
    }
}
