package agh.po.symulator;

public class Main {
    public static void main(String[] args)
    {

        Silnik silnik = new Silnik("Audi", "1.8", 7000);
        SkrzyniaBiegow skrzynia = new SkrzyniaBiegow("Audi", "Manualna", 6);
        Sprzeglo sprzeglo = new Sprzeglo("Sachs", "Standardowe");
        Pozycja pozycja = new Pozycja();

        Samochod samochod = new Samochod(silnik, skrzynia, sprzeglo, pozycja);
        System.out.println("Stan początkowy:");
        System.out.println(samochod);

        samochod.wlacz();
        System.out.println("Po uruchomieniu:");
        System.out.println(samochod);

        sprzeglo.wcisnij();
        skrzynia.zwiekszBieg();
        System.out.println("Pierwszy bieg, sprzęgło wciśnięte:");
        System.out.println(samochod);
        sprzeglo.zwolnij();

        sprzeglo.wcisnij();
        skrzynia.zwiekszBieg();
        sprzeglo.zwolnij();
        System.out.println("Drugi bieg:");
        System.out.println(samochod);

        sprzeglo.wcisnij();
        skrzynia.zmniejszBieg();
        sprzeglo.zwolnij();
        System.out.println("Redukcja na pierwszy bieg:");
        System.out.println(samochod);

        pozycja.aktualizujPozycje(10.0, 5.0);
        System.out.println("Po aktualizacji pozycji:");
        System.out.println(samochod);

        samochod.wylacz();
        System.out.println("Po wyłączeniu:");
        System.out.println(samochod);

    }
}
