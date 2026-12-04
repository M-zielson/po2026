package agh.po.symulator;

import org.junit.Test;

import static org.junit.Assert.*;

public class SkrzyniaBiegowTest {
    private final Sprzeglo sprzeglo = new Sprzeglo();
    private final SkrzyniaBiegow skrzynia = new SkrzyniaBiegow("Audi", "Manualna", 6, sprzeglo);

    @Test
    public void poczatkowoJestNaLuzie() throws Exception {
        assertEquals(0, skrzynia.getAktualnyBieg());
        assertEquals(6, skrzynia.getIloscBiegow());
        assertSame(sprzeglo, skrzynia.getSprzeglo());
        assertFalse(sprzeglo.getStanSprzegla());
    }

    @Test
    public void zmieniaBiegiPrzyWcisnietymSprzegle() throws Exception {
        sprzeglo.wcisnij();
        skrzynia.zwiekszBieg();
        assertEquals(1, skrzynia.getAktualnyBieg());
        skrzynia.zwiekszBieg();
        assertEquals(2, skrzynia.getAktualnyBieg());
        skrzynia.zmniejszBieg();
        assertEquals(1, skrzynia.getAktualnyBieg());
        skrzynia.zmniejszBieg();
        assertEquals(0, skrzynia.getAktualnyBieg());
    }

    @Test
    public void niePrzekraczaZakresuBiegow() throws Exception {
        sprzeglo.wcisnij();
        for (int i = 0; i < 10; i++) {
            skrzynia.zwiekszBieg();
        }
        assertEquals(6, skrzynia.getAktualnyBieg());
        for (int i = 0; i < 10; i++) {
            skrzynia.zmniejszBieg();
        }
        assertEquals(0, skrzynia.getAktualnyBieg());
    }

    @Test
    public void odrzucaPodwyzszenieBieguBezSprzegla() throws Exception {
        assertThrows(Exception.class, skrzynia::zwiekszBieg);
        assertEquals(0, skrzynia.getAktualnyBieg());
    }

    @Test
    public void odrzucaRedukcjeILuzPoZwolnieniuSprzegla() throws Exception {
        sprzeglo.wcisnij();
        skrzynia.zwiekszBieg();
        skrzynia.zwiekszBieg();
        sprzeglo.zwolnij();
        assertThrows(Exception.class, skrzynia::zmniejszBieg);
        assertEquals(2, skrzynia.getAktualnyBieg());
        assertThrows(Exception.class, skrzynia::ustawLuz);
        assertEquals(2, skrzynia.getAktualnyBieg());
        assertThrows(Exception.class, skrzynia::zwiekszBieg);
        assertEquals(2, skrzynia.getAktualnyBieg());
    }

    @Test
    public void wrzucaLuzPrzyWcisnietymSprzegle() throws Exception {
        sprzeglo.wcisnij();
        skrzynia.zwiekszBieg();
        skrzynia.zwiekszBieg();
        skrzynia.ustawLuz();
        assertEquals(0, skrzynia.getAktualnyBieg());
    }

    @Test
    public void domyslnaSkrzyniaMaDostepneSprzeglo() throws Exception {
        SkrzyniaBiegow domyslna = new SkrzyniaBiegow();
        assertEquals(5, domyslna.getIloscBiegow());
        assertThrows(Exception.class, domyslna::zwiekszBieg);
        domyslna.getSprzeglo().wcisnij();
        domyslna.zwiekszBieg();
        assertEquals(1, domyslna.getAktualnyBieg());
    }

    @Test
    public void wymagaSprzeglaTakzeNaGranicachZakresuBiegow() throws Exception {
        assertThrows(Exception.class, skrzynia::zmniejszBieg);
        assertThrows(Exception.class, skrzynia::ustawLuz);
        assertEquals(0, skrzynia.getAktualnyBieg());

        sprzeglo.wcisnij();
        for (int i = 0; i < 6; i++) {
            skrzynia.zwiekszBieg();
        }
        sprzeglo.zwolnij();
        assertThrows(Exception.class, skrzynia::zwiekszBieg);
        assertEquals(6, skrzynia.getAktualnyBieg());
    }

    @Test
    public void wcisniecieInnegoSprzeglaNiePozwalaZmienicBiegu() throws Exception {
        Sprzeglo inneSprzeglo = new Sprzeglo();
        inneSprzeglo.wcisnij();

        assertThrows(Exception.class, skrzynia::zwiekszBieg);
        assertEquals(0, skrzynia.getAktualnyBieg());

        sprzeglo.wcisnij();
        skrzynia.zwiekszBieg();
        assertEquals(1, skrzynia.getAktualnyBieg());
    }

    @Test
    public void odrzucaNiepoprawnaLiczbeBiegowIBrakSprzegla() throws Exception {
        assertThrows(IllegalArgumentException.class, () -> new SkrzyniaBiegow("Test", "Test", 0));
        assertThrows(IllegalArgumentException.class, () -> new SkrzyniaBiegow("Test", "Test", -1));
        assertThrows(NullPointerException.class, () -> new SkrzyniaBiegow("Test", "Test", 5, null));
    }
}
