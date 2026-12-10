package agh.po.symulatorgui;

import java.io.IOException;
import java.net.URL;
import java.util.List;
import java.util.Locale;
import agh.po.symulator.*;
import javafx.fxml.FXML;
import javafx.scene.control.Label;
import javafx.scene.control.TextField;
import javafx.scene.control.ComboBox;
import javafx.scene.control.Alert;
import javafx.scene.control.Button;
import javafx.scene.image.Image;
import javafx.scene.image.ImageView;
import javafx.scene.layout.StackPane;
import javafx.scene.layout.VBox;

/** Wybór osobnych obiektów samochodu, formularz ich konfiguracji i zdjęcie. */
public class SamochodController {
    // To referencja do modelu wybranego auta, a nie kopia danych z formularza.
    private Samochod samochod;

    @FXML private Button wlaczButton, wylaczButton, dodajGazuButton, ujmijGazuButton;
    @FXML private Button biegWyzszyButton, biegNizszyButton, wcisnijSprzegloButton, zwolnijSprzegloButton;
    @FXML private Button jedzButton, dodajAutoButton;
    @FXML private StackPane mapaPane;
    @FXML private VBox ikonaAuta;
    @FXML private Button usunAutoButton;
    @FXML private ComboBox<AutoGui> autoComboBox;
    @FXML private TextField markaTextField, modelTextField, rejestracjaTextField, masaTextField, cenaTextField;
    @FXML private TextField predkoscTextField, czasJazdyTextField, startXTextField, startYTextField, celXTextField, celYTextField;
    @FXML private TextField producentSilnikaTextField, modelSilnikaTextField, maxObrotyTextField, cenaSilnikaTextField, wagaSilnikaTextField;
    @FXML private TextField producentSkrzyniTextField, modelSkrzyniTextField, liczbaBiegowTextField, cenaSkrzyniTextField, wagaSkrzyniTextField;
    @FXML private TextField producentSprzeglaTextField, modelSprzeglaTextField, cenaSprzeglaTextField, wagaSprzeglaTextField;
    @FXML private Label statusLabel, pozycjaLabel, obrotyLabel, biegLabel, sprzegloLabel;
    @FXML private Label zdjecieLabel;
    @FXML private ImageView zdjecieSamochodu;
    @FXML private StackPane symbolSamochodu;

    @FXML
    private void initialize() {
        for (TextField pole : List.of(cenaSilnikaTextField, wagaSilnikaTextField,
                cenaSkrzyniTextField, wagaSkrzyniTextField, cenaSprzeglaTextField, wagaSprzeglaTextField)) {
            pole.textProperty().addListener((obserwowane, stare, nowe) -> przeliczSumy());
        }
        autoComboBox.getItems().addAll(AutoGui.przykladoweAuta());
        autoComboBox.valueProperty().addListener((obserwowane, stare, nowe) -> pokazAuto(nowe));
        autoComboBox.getSelectionModel().selectFirst();
        try {
            URL plik = KonfiguracjaZdjecia.wczytajZdjecie();
            Image obraz = new Image(plik.toExternalForm());
            if (obraz.isError()) {
                throw new IOException("Nie udało się odczytać domyślnego zdjęcia.");
            }
            pokazZdjecie(obraz, "Szerszeń");
        } catch (IOException blad) {
            zdjecieLabel.setText(blad.getMessage());
        }
    }

    private void pokazAuto(AutoGui auto) {
        if (auto == null) {
            samochod = null;
            refresh();
            return;
        }
        samochod = auto.samochod();
        markaTextField.setText(auto.marka());
        modelTextField.setText(auto.model());
        rejestracjaTextField.setText(auto.rejestracja());
        predkoscTextField.setText(liczba(auto.predkosc()));
        czasJazdyTextField.setText(liczba(auto.czasJazdy()));
        startXTextField.setText(liczba(samochod.getPozycja().getX()));
        startYTextField.setText(liczba(samochod.getPozycja().getY()));
        celXTextField.setText(liczba(auto.cel().getX()));
        celYTextField.setText(liczba(auto.cel().getY()));
        producentSilnikaTextField.setText(samochod.getSilnik().getProducent());
        modelSilnikaTextField.setText(samochod.getSilnik().getModel());
        maxObrotyTextField.setText(Integer.toString(samochod.getSilnik().getMaxObroty()));
        producentSkrzyniTextField.setText(samochod.getSkrzynia().getProducent());
        modelSkrzyniTextField.setText(samochod.getSkrzynia().getModel());
        liczbaBiegowTextField.setText(Integer.toString(samochod.getSkrzynia().getIloscBiegow()));
        producentSprzeglaTextField.setText(samochod.getSprzeglo().getProducent());
        modelSprzeglaTextField.setText(samochod.getSprzeglo().getModel());
        cenaSilnikaTextField.setText(liczba(samochod.getSilnik().getCena()));
        wagaSilnikaTextField.setText(liczba(samochod.getSilnik().getWaga()));
        cenaSkrzyniTextField.setText(liczba(samochod.getSkrzynia().getCena()));
        wagaSkrzyniTextField.setText(liczba(samochod.getSkrzynia().getWaga()));
        cenaSprzeglaTextField.setText(liczba(samochod.getSprzeglo().getCena()));
        wagaSprzeglaTextField.setText(liczba(samochod.getSprzeglo().getWaga()));
        refresh();
    }

    /** Odświeża stan modelu bez nadpisywania edytowanego formularza. */
    private void refresh() {
        boolean brakAuta = samochod == null;
        for (Button przycisk : List.of(wlaczButton, wylaczButton, dodajGazuButton, ujmijGazuButton,
                biegWyzszyButton, biegNizszyButton, wcisnijSprzegloButton, zwolnijSprzegloButton, jedzButton, usunAutoButton)) {
            przycisk.setDisable(brakAuta);
        }
        ikonaAuta.setVisible(!brakAuta);
        if (brakAuta) {
            statusLabel.setText("Brak samochodu");
            pozycjaLabel.setText("—");
            obrotyLabel.setText("—");
            biegLabel.setText("—");
            sprzegloLabel.setText("—");
            return;
        }
        statusLabel.setText(samochod.getSilnik().czyUruchomiony() ? "Włączony" : "Wyłączony");
        pozycjaLabel.setText(samochod.getPozycja().getPozycja());
        obrotyLabel.setText(samochod.getSilnik().getObroty() + " obr./min");
        biegLabel.setText(Integer.toString(samochod.getSkrzynia().getAktualnyBieg()));
        sprzegloLabel.setText(samochod.getSprzeglo().getStanSprzegla() ? "Wciśnięte" : "Zwolnione");
        ikonaAuta.setTranslateX(samochod.getPozycja().getX());
        ikonaAuta.setTranslateY(samochod.getPozycja().getY());
    }

    @FXML
    private void onWlaczButton() {
        samochod.wlacz();
        wypiszStan("Włącz");
        refresh();
    }

    @FXML
    private void onWylaczButton() {
        try {
            samochod.wylacz();
            wypiszStan("Wyłącz");
        } catch (Exception blad) {
            pokazBlad(blad.getMessage());
        }
        refresh();
    }

    @FXML
    private void onBiegWyzszyButton() {
        try {
            samochod.getSkrzynia().zwiekszBieg();
            wypiszStan("Bieg w górę");
        } catch (Exception blad) {
            pokazBlad(blad.getMessage());
        }
        refresh();
    }

    @FXML
    private void onBiegNizszyButton() {
        try {
            samochod.getSkrzynia().zmniejszBieg();
            wypiszStan("Bieg w dół");
        } catch (Exception blad) {
            pokazBlad(blad.getMessage());
        }
        refresh();
    }

    @FXML
    private void onDodajGazuButton() {
        try {
            samochod.dodajGazu();
            wypiszStan("Dodaj gazu");
        } catch (IllegalStateException blad) {
            pokazBlad(blad.getMessage());
        }
        refresh();
    }

    @FXML
    private void onUjmijGazuButton() {
        samochod.getSilnik().zmniejszObroty();
        wypiszStan("Ujmij gazu");
        refresh();
    }

    @FXML
    private void onWcisnijSprzegloButton() {
        samochod.getSprzeglo().wcisnij();
        wypiszStan("Wciśnij sprzęgło");
        refresh();
    }

    @FXML
    private void onZwolnijSprzegloButton() {
        samochod.getSprzeglo().zwolnij();
        wypiszStan("Zwolnij sprzęgło");
        refresh();
    }

    @FXML
    private void onJedzButton() {
        try {
            double czas = odczytajLiczbe(czasJazdyTextField, true);
            double predkosc = odczytajLiczbe(predkoscTextField, true);
            Pozycja cel = new Pozycja(odczytajLiczbe(celXTextField, false), odczytajLiczbe(celYTextField, false));
            samochod.jedz(czas, predkosc, cel);
            wypiszStan("Jazda");
        } catch (IllegalArgumentException | IllegalStateException blad) {
            pokazBlad(blad.getMessage());
        }
        refresh();
    }

    @FXML
    private void usunAuto() {
        int indeks = autoComboBox.getSelectionModel().getSelectedIndex();
        if (indeks < 0) return;
        autoComboBox.getItems().remove(indeks);
        if (autoComboBox.getItems().isEmpty()) {
            autoComboBox.getSelectionModel().clearSelection();
            pokazAuto(null);
        } else {
            autoComboBox.getSelectionModel().selectFirst();
        }
    }

    private void pokazBlad(String wiadomosc) {
        Alert alert = new Alert(Alert.AlertType.ERROR);
        alert.setTitle("Błąd");
        alert.setHeaderText(null);
        alert.setContentText(wiadomosc);
        alert.initOwner(autoComboBox.getScene().getWindow());
        alert.showAndWait();
    }

    private void wypiszStan(String akcja) {
        System.out.println(akcja + " [" + autoComboBox.getValue() + "]: " + samochod);
    }

    private String liczba(double wartosc) {
        return String.format(Locale.forLanguageTag("pl-PL"), "%.2f", wartosc);
    }

    private double odczytajLiczbe(TextField pole, boolean nieujemna) {
        double wartosc;
        try {
            wartosc = Double.parseDouble(pole.getText().trim().replace(',', '.'));
        } catch (NumberFormatException blad) {
            throw new IllegalArgumentException("Uzupełnij pola liczbowe. Możesz używać przecinka lub kropki.");
        }
        if (!Double.isFinite(wartosc) || (nieujemna && wartosc < 0)) {
            throw new IllegalArgumentException("Wartości muszą być skończone. Ceny, wagi, czas i prędkość nie mogą być ujemne.");
        }
        return wartosc;
    }

    private int odczytajDodatniaCalkowita(TextField pole) {
        double wartosc = odczytajLiczbe(pole, true);
        if (wartosc < 1 || wartosc != Math.rint(wartosc) || wartosc > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("Maksymalne obroty i liczba biegów muszą być dodatnimi liczbami całkowitymi.");
        }
        return (int) wartosc;
    }

    private void przeliczSumy() {
        przeliczSume(cenaTextField, cenaSilnikaTextField, cenaSkrzyniTextField, cenaSprzeglaTextField);
        przeliczSume(masaTextField, wagaSilnikaTextField, wagaSkrzyniTextField, wagaSprzeglaTextField);
    }

    private void przeliczSume(TextField suma, TextField... skladniki) {
        try {
            double wynik = 0;
            for (TextField pole : skladniki) wynik += odczytajLiczbe(pole, true);
            if (!Double.isFinite(wynik)) throw new IllegalArgumentException();
            suma.setText(liczba(wynik));
        } catch (IllegalArgumentException blad) {
            suma.setText("Uzupełnij poprawne wartości");
        }
    }

    private void ustawKosztIWage(Komponent komponent, TextField cena, TextField waga) {
        komponent.setCena(odczytajLiczbe(cena, true));
        komponent.setWaga(odczytajLiczbe(waga, true));
    }

    @FXML
    private void dodajAuto() {
        try {
            Silnik silnik = new Silnik(producentSilnikaTextField.getText(), modelSilnikaTextField.getText(),
                    odczytajDodatniaCalkowita(maxObrotyTextField));
            SkrzyniaBiegow skrzynia = new SkrzyniaBiegow(producentSkrzyniTextField.getText(), modelSkrzyniTextField.getText(),
                    odczytajDodatniaCalkowita(liczbaBiegowTextField));
            Sprzeglo sprzeglo = new Sprzeglo(producentSprzeglaTextField.getText(), modelSprzeglaTextField.getText());
            ustawKosztIWage(silnik, cenaSilnikaTextField, wagaSilnikaTextField);
            ustawKosztIWage(skrzynia, cenaSkrzyniTextField, wagaSkrzyniTextField);
            ustawKosztIWage(sprzeglo, cenaSprzeglaTextField, wagaSprzeglaTextField);
            Samochod samochod = new Samochod(silnik, skrzynia, sprzeglo,
                    new Pozycja(odczytajLiczbe(startXTextField, false), odczytajLiczbe(startYTextField, false)));
            if (!Double.isFinite(samochod.getCena()) || !Double.isFinite(samochod.getWaga())) {
                throw new IllegalArgumentException("Suma cen lub wag jest za duża.");
            }
            AutoGui auto = new AutoGui(markaTextField.getText(), modelTextField.getText(), rejestracjaTextField.getText(),
                    odczytajLiczbe(predkoscTextField, true), odczytajLiczbe(czasJazdyTextField, true),
                    new Pozycja(odczytajLiczbe(celXTextField, false), odczytajLiczbe(celYTextField, false)), samochod);
            autoComboBox.getItems().add(auto);
            autoComboBox.getSelectionModel().select(auto);
        } catch (IllegalArgumentException blad) {
            Alert komunikat = new Alert(Alert.AlertType.ERROR, blad.getMessage());
            komunikat.setHeaderText("Sprawdź dane samochodu");
            komunikat.initOwner(autoComboBox.getScene().getWindow());
            komunikat.showAndWait();
        }
    }

    private void pokazZdjecie(Image obraz, String nazwa) {
        zdjecieSamochodu.setImage(obraz);
        zdjecieSamochodu.setManaged(true);
        zdjecieSamochodu.setVisible(true);
        symbolSamochodu.setManaged(false);
        symbolSamochodu.setVisible(false);
        zdjecieLabel.setText("Zdjęcie: " + nazwa);
    }

}
