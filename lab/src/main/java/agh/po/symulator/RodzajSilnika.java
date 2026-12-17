package agh.po.symulator;

public enum RodzajSilnika {
    BENZYNOWY("Benzynowy 1.6", 120, 6000, 6500),
    DIESEL("Diesel 2.0 TDI", 165, 9500, 4500);

    private final String nazwa;
    private final double waga;
    private final double cena;
    private final int maxObroty;

    RodzajSilnika(String nazwa, double waga, double cena, int maxObroty) {
        this.nazwa = nazwa;
        this.waga = waga;
        this.cena = cena;
        this.maxObroty = maxObroty;
    }

    public Silnik utworz(String producent) {
        Silnik silnik = new Silnik(producent, nazwa, maxObroty);
        silnik.setWaga(waga);
        silnik.setCena(cena);
        return silnik;
    }

    @Override
    public String toString() {
        return nazwa;
    }
}
