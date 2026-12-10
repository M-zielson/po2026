package agh.po.symulator;

public class Komponent
{
    private String producent;
    private String model;
    private double cena;
    private double waga;

    public Komponent(String producent, String model)
    {
        this.producent = producent;
        this.model = model;
    }

    public String getProducent()
    {
        return this.producent;
    }

    public String getModel()
    {
        return this.model;
    }

    public double getCena() { return cena; }

    public void setCena(double cena) {
        sprawdzWartosc(cena);
        this.cena = cena;
    }

    public double getWaga() { return waga; }

    public void setWaga(double waga) {
        sprawdzWartosc(waga);
        this.waga = waga;
    }

    private void sprawdzWartosc(double wartosc) {
        if (!Double.isFinite(wartosc) || wartosc < 0) {
            throw new IllegalArgumentException("Cena i waga muszą być skończone i nieujemne.");
        }
    }


}
