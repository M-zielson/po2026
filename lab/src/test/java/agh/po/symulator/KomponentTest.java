package agh.po.symulator;

import org.junit.Test;
import static org.junit.Assert.*;

public class KomponentTest {
    @Test
    public void przechowujeCeneIWageKazdejCzesci() {
        for (Komponent czesc : new Komponent[]{new Silnik(), new SkrzyniaBiegow(), new Sprzeglo()}) {
            assertEquals(0, czesc.getCena(), 0);
            assertEquals(0, czesc.getWaga(), 0);
            czesc.setCena(1234.56);
            czesc.setWaga(12.5);
            assertEquals(1234.56, czesc.getCena(), 0.001);
            assertEquals(12.5, czesc.getWaga(), 0.001);
        }
    }

    @Test
    public void odrzucaNiepoprawneWartosciNieZmieniaDanych() {
        Komponent czesc = new Silnik();
        czesc.setCena(100);
        czesc.setWaga(10);
        for (double wartosc : new double[]{-1, Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY}) {
            assertThrows(IllegalArgumentException.class, () -> czesc.setCena(wartosc));
            assertThrows(IllegalArgumentException.class, () -> czesc.setWaga(wartosc));
            assertEquals(100, czesc.getCena(), 0);
            assertEquals(10, czesc.getWaga(), 0);
        }
    }
}
