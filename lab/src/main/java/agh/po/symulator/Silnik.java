package agh.po.symulator;

public class Silnik extends Komponent
{
    private final int maxObroty;
    private int obroty;

    public Silnik()
    {
        this("Nieznany", "Standardowy", 6000);
    }

    public Silnik(String producent, String model, int maxObroty)
    {
        super(producent, model);
        if (maxObroty <= 0)
        {
            throw new IllegalArgumentException("Maksymalne obroty muszą być dodatnie.");
        }
        this.maxObroty = maxObroty;
    }

    public void uruchom()
    {
        wlacz();
    }

    public void zatrzymaj()
    {
        wylacz();
    }

    public void wlacz()
    {
        if (!czyUruchomiony())
        {
            obroty = Math.min(800, maxObroty);
        }
    }

    public void wylacz()
    {
        obroty = 0;
    }

    public void zwiekszObroty()
    {
        zwiekszObroty(100);
    }

    public void zwiekszObroty(int zmiana)
    {
        sprawdzZmiane(zmiana);
        if (czyUruchomiony())
        {
            obroty += Math.min(zmiana, maxObroty - obroty);
        }
    }

    public void zmniejszObroty()
    {
        zmniejszObroty(100);
    }

    /** Spadek do zera oznacza zatrzymanie silnika. */
    public void zmniejszObroty(int zmiana)
    {
        sprawdzZmiane(zmiana);
        obroty = Math.max(0, obroty - zmiana);
    }

    private void sprawdzZmiane(int zmiana)
    {
        if (zmiana < 0)
        {
            throw new IllegalArgumentException("Zmiana obrotów musi być nieujemna.");
        }
    }

    public int getMaxObroty()
    {
        return maxObroty;
    }

    public int getObroty()
    {

        return obroty;
    }

    public boolean czyUruchomiony()
    {
        return obroty > 0;
    }
}
