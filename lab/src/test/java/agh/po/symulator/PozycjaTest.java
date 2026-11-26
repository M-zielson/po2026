package agh.po.symulator;

import org.junit.Test;

import static org.junit.Assert.*;

public class PozycjaTest {
    private static final double EPS = 1e-9;

    private void sprawdzPozycje(Pozycja pozycja, double x, double y) {
        assertEquals(x, pozycja.getX(), EPS);
        assertEquals(y, pozycja.getY(), EPS);
    }

    @Test
    public void przesuwaWedlugWzoruZLaboratorium() {
        Pozycja pozycja = new Pozycja(1, 2);
        Pozycja cel = new Pozycja(4, 6);
        pozycja.przeniesc(0.1, 10, cel);
        sprawdzPozycje(pozycja, 1.6, 2.8);
        sprawdzPozycje(cel, 4, 6);
    }

    @Test
    public void podanyCzasWyznaczaPrzebytaDrogeNieWymuszaDotarciaDoCelu() {
        Pozycja cel = new Pozycja(30, 40);
        Pozycja pozycja = new Pozycja();

        pozycja.przeniesc(2, 5, cel);

        // 2 s * 5 jednostek/s = 10 jednostek, czyli 1/5 drogi do celu.
        sprawdzPozycje(pozycja, 6, 8);
        sprawdzPozycje(cel, 30, 40);
    }

    @Test
    public void dluzszyPodanyCzasDajeProporcjonalnieDalszaPozycje() {
        Pozycja cel = new Pozycja(30, 40);
        Pozycja krotszaJazda = new Pozycja();
        Pozycja dluzszaJazda = new Pozycja();

        krotszaJazda.przeniesc(2.5, 4, cel);
        dluzszaJazda.przeniesc(5, 4, cel);

        sprawdzPozycje(krotszaJazda, 6, 8);
        sprawdzPozycje(dluzszaJazda, 12, 16);
    }

    @Test
    public void wiekszaPodanaPredkoscDajeProporcjonalnieDalszaPozycje() {
        Pozycja cel = new Pozycja(30, 40);
        Pozycja wolniejszaJazda = new Pozycja();
        Pozycja szybszaJazda = new Pozycja();

        wolniejszaJazda.przeniesc(2.5, 4, cel);
        szybszaJazda.przeniesc(2.5, 8, cel);

        sprawdzPozycje(wolniejszaJazda, 6, 8);
        sprawdzPozycje(szybszaJazda, 12, 16);
    }

    @Test
    public void przesuwaWObuKierunkachOsi() {
        Pozycja pozycja = new Pozycja();
        pozycja.przeniesc(1, 2, new Pozycja(5, 0));
        sprawdzPozycje(pozycja, 2, 0);
        pozycja.przeniesc(1, 2, new Pozycja(-5, 0));
        sprawdzPozycje(pozycja, 0, 0);
        pozycja.przeniesc(1, 2, new Pozycja(0, 5));
        sprawdzPozycje(pozycja, 0, 2);
        pozycja.przeniesc(1, 2, new Pozycja(0, -5));
        sprawdzPozycje(pozycja, 0, 0);
    }

    @Test
    public void przesuwaPoSkosieDoUjemnychWspolrzednych() {
        Pozycja pozycja = new Pozycja();
        pozycja.przeniesc(1, 2.5, new Pozycja(-3, -4));
        sprawdzPozycje(pozycja, -1.5, -2);
    }

    @Test
    public void zatrzymujeSieDokladnieWCelu() {
        Pozycja pozycja = new Pozycja();
        Pozycja cel = new Pozycja(3, 4);
        pozycja.przeniesc(1, 5, cel);
        sprawdzPozycje(pozycja, 3, 4);
        pozycja.przeniesc(1, 5, cel);
        sprawdzPozycje(pozycja, 3, 4);
    }

    @Test
    public void niePrzekraczaCeluPrzyDlugimKroku() {
        Pozycja pozycja = new Pozycja();
        pozycja.przeniesc(10, 100, new Pozycja(3, 4));
        sprawdzPozycje(pozycja, 3, 4);
    }

    @Test
    public void kolejneKrokiProwadzaDoCelu() {
        Pozycja pozycja = new Pozycja();
        for (int i = 0; i < 20; i++) {
            pozycja.przeniesc(0.1, 5, new Pozycja(3, 4));
        }
        sprawdzPozycje(pozycja, 3, 4);
    }

    @Test
    public void brakRuchuDlaZerowegoCzasuPredkosciLubOdleglosci() {
        Pozycja pozycja = new Pozycja(1, 2);
        pozycja.przeniesc(0, 10, new Pozycja(3, 4));
        sprawdzPozycje(pozycja, 1, 2);
        pozycja.przeniesc(1, 0, new Pozycja(3, 4));
        sprawdzPozycje(pozycja, 1, 2);
        pozycja.przeniesc(1, 10, new Pozycja(1, 2));
        sprawdzPozycje(pozycja, 1, 2);
        pozycja.przeniesc(1, 10, pozycja);
        sprawdzPozycje(pozycja, 1, 2);
    }

    @Test
    public void odrzucaNiepoprawnyCzasIPredkoscBezZmianyPozycji() {
        Pozycja pozycja = new Pozycja(1, 2);
        Pozycja cel = new Pozycja(3, 4);
        for (double wartosc : new double[]{-1, Double.NaN, Double.POSITIVE_INFINITY,
                Double.NEGATIVE_INFINITY}) {
            assertThrows(IllegalArgumentException.class, () -> pozycja.przeniesc(wartosc, 1, cel));
            assertThrows(IllegalArgumentException.class, () -> pozycja.przeniesc(1, wartosc, cel));
            sprawdzPozycje(pozycja, 1, 2);
        }
    }

    @Test
    public void zmieniaKierunekPoWybraniuNowegoCelu() {
        Pozycja pozycja = new Pozycja();
        pozycja.przeniesc(1, 2, new Pozycja(10, 0));
        sprawdzPozycje(pozycja, 2, 0);

        pozycja.przeniesc(1, 2, new Pozycja(2, 10));
        sprawdzPozycje(pozycja, 2, 2);
    }

    @Test
    public void mozeRuszycDoNowegoCeluPoDotarciuDoPoprzedniego() {
        Pozycja pozycja = new Pozycja();
        pozycja.przeniesc(1, 5, new Pozycja(3, 4));
        sprawdzPozycje(pozycja, 3, 4);

        pozycja.przeniesc(1, 5, new Pozycja());
        sprawdzPozycje(pozycja, 0, 0);
    }

    @Test
    public void odrzucaBrakCelu() {
        Pozycja pozycja = new Pozycja();
        assertThrows(NullPointerException.class, () -> pozycja.przeniesc(1, 1, null));
        sprawdzPozycje(pozycja, 0, 0);
    }
}
