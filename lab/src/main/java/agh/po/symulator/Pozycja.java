package agh.po.symulator;

import java.util.Objects;

public class Pozycja {
    private static final double TOLERANCJA = 1e-6;
    private double x;
    private double y;

    public Pozycja()
    {
        this(0.0, 0.0);
    }

    public Pozycja(double x, double y)
    {
        this.x = x;
        this.y = y;
    }

    public void aktualizujPozycje(double deltaX, double deltaY)
    {
        x += deltaX;
        y += deltaY;
    }

    /**
     * Oblicza pozycję po jeździe przez podany czas w kierunku celu.
     * Droga wynosi predkosc * dt; jeśli pojazd wcześniej dotrze do celu,
     * zatrzymuje się w nim. Metoda oblicza ruch bez oczekiwania w czasie rzeczywistym.
     *
     * @param dt podany czas jazdy w sekundach, nie termin dotarcia do celu
     * @param predkosc podana prędkość pojazdu w jednostkach pozycji na sekundę
     * @param cel pozycja, w kierunku której jedzie pojazd
     */
    public void przeniesc(double dt, double predkosc, Pozycja cel)
    {
        Objects.requireNonNull(cel, "cel");
        if (!Double.isFinite(dt) || !Double.isFinite(predkosc) || dt < 0 || predkosc < 0)
        {
            throw new IllegalArgumentException("Czas i prędkość muszą być skończone i nieujemne.");
        }
        double roznicaX = cel.x - x;
        double roznicaY = cel.y - y;
        double odleglosc = Math.hypot(roznicaX, roznicaY);
        if (odleglosc == 0 || dt == 0 || predkosc == 0)
        {
            return;
        }
        double droga = predkosc * dt;
        if (droga >= odleglosc)
        {
            x = cel.x;
            y = cel.y;
            return;
        }
        // Wzór z laboratorium dla obu współrzędnych.
        double dx = droga * (roznicaX / odleglosc);
        double dy = droga * (roznicaY / odleglosc);
        aktualizujPozycje(dx, dy);
    }

    public String getPozycja()
    {
        return "(" + x + ", " + y + ")";
    }

    public double getX()
    {
        return x;
    }

    public double getY()
    {
        return y;
    }

    public boolean rowna(Pozycja inna) {
        return Math.hypot(x - inna.x, y - inna.y) <= TOLERANCJA;
    }
}
