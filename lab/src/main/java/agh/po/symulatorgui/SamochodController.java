package agh.po.symulatorgui;

import java.io.IOException;
import java.net.URL;
import java.util.List;
import java.util.Locale;
import agh.po.symulator.*;
import javafx.application.Platform;
import javafx.fxml.FXML;
import javafx.fxml.FXMLLoader;
import javafx.geometry.Point2D;
import javafx.scene.Scene;
import javafx.scene.control.Label;
import javafx.scene.control.TextField;
import javafx.scene.control.ComboBox;
import javafx.scene.control.Alert;
import javafx.scene.control.Button;
import javafx.scene.image.Image;
import javafx.scene.image.ImageView;
import javafx.scene.layout.StackPane;
import javafx.scene.layout.Pane;
import javafx.scene.layout.VBox;
import javafx.stage.Modality;
import javafx.stage.Stage;

/** Wybór osobnych obiektów samochodu, formularz ich konfiguracji i zdjęcie. */
public class SamochodController implements SamochodListener {
    // To referencja do modelu wybranego auta, a nie kopia danych z formularza.
    private Samochod samochod;

    @FXML private Button wlaczButton, wylaczButton, dodajGazuButton, ujmijGazuButton;
    @FXML private Button biegWyzszyButton, biegNizszyButton, wcisnijSprzegloButton, zwolnijSprzegloButton;
    @FXML private Button jedzButton, dodajAutoButton;
    @FXML private Pane mapaPane;
    @FXML private VBox ikonaAuta;
    @FXML private Button usunAutoButton;
    @FXML private ComboBox<AutoGui> autoComboBox;
    @FXML private TextField markaTextField, modelTextField, rejestracjaTextField, masaTextField, cenaTextField;
    @FXML private TextField startXTextField, startYTextField, celXTextField, celYTextField;
    @FXML private TextField producentSilnikaTextField, modelSilnikaTextField, maxObrotyTextField, cenaSilnikaTextField, wagaSilnikaTextField;
    @FXML private TextField producentSkrzyniTextField, modelSkrzyniTextField, liczbaBiegowTextField, cenaSkrzyniTextField, wagaSkrzyniTextField;
    @FXML private TextField producentSprzeglaTextField, modelSprzeglaTextField, cenaSprzeglaTextField, wagaSprzeglaTextField;
    @FXML private Label statusLabel, pozycjaLabel, obrotyLabel, biegLabel, sprzegloLabel, predkoscLabel;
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
        mapaPane.setOnMouseClicked(event -> {
            if (samochod != null) {
                Point2D punkt = mapaPane.sceneToLocal(event.getSceneX(), event.getSceneY());
                ustawCel(new Pozycja(punkt.getX(), punkt.getY()));
            }
        });
        mapaPane.layoutBoundsProperty().addListener((obserwowane, stare, nowe) -> ustawIkone());
        ikonaAuta.layoutBoundsProperty().addListener((obserwowane, stare, nowe) -> ustawIkone());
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
        if (samochod != null) {
            samochod.removeListener(this);
        }
        if (auto == null) {
            samochod = null;
            refresh();
            return;
        }
        samochod = auto.samochod();
        samochod.addListener(this);
        markaTextField.setText(auto.marka());
        modelTextField.setText(auto.model());
        rejestracjaTextField.setText(auto.rejestracja());
        Pozycja pozycja = samochod.getAktualnaPozycja();
        startXTextField.setText(liczba(pozycja.getX()));
        startYTextField.setText(liczba(pozycja.getY()));
        Pozycja cel = samochod.getCel();
        if (cel == null) {
            cel = auto.cel();
        }
        pokazCel(cel);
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
            predkoscLabel.setText("—");
            return;
        }
        statusLabel.setText(samochod.getSilnik().czyUruchomiony() ? "Włączony" : "Wyłączony");
        Pozycja pozycja = samochod.getAktualnaPozycja();
        pozycjaLabel.setText("(" + liczba(pozycja.getX()) + "; " + liczba(pozycja.getY()) + ")");
        predkoscLabel.setText(liczba(samochod.getPredkosc()));
        obrotyLabel.setText(samochod.getSilnik().getObroty() + " obr./min");
        biegLabel.setText(Integer.toString(samochod.getSkrzynia().getAktualnyBieg()));
        sprzegloLabel.setText(samochod.getSprzeglo().getStanSprzegla() ? "Wciśnięte" : "Zwolnione");
        zdjecieSamochodu.setScaleX(samochod.czyZwroconyWLewo() ? -1 : 1);
        ustawIkone(pozycja);
    }

    @Override
    public void update() {
        if (Platform.isFxApplicationThread()) {
            refresh();
        } else {
            Platform.runLater(this::refresh);
        }
    }

    private void ustawIkone() {
        if (samochod != null) {
            ustawIkone(samochod.getAktualnaPozycja());
        }
    }

    private void ustawIkone(Pozycja pozycja) {
        // Pozycja oznacza środek ikony. Przy brzegu zachowujemy ją w całości na mapie.
        double x = pozycja.getX() - ikonaAuta.getWidth() / 2;
        double y = pozycja.getY() - ikonaAuta.getHeight() / 2;
        ikonaAuta.relocate(Math.clamp(x, 0, Math.max(0, mapaPane.getWidth() - ikonaAuta.getWidth())),
                Math.clamp(y, 0, Math.max(0, mapaPane.getHeight() - ikonaAuta.getHeight())));
    }

    @FXML
    private void onWlaczButton() {
        samochod.wlacz();
    }

    @FXML
    private void onWylaczButton() {
        try {
            samochod.wylacz();
        } catch (Exception blad) {
            pokazBlad(blad.getMessage());
        }
    }

    @FXML
    private void onBiegWyzszyButton() {
        try {
            samochod.zwiekszBieg();
        } catch (Exception blad) {
            pokazBlad(blad.getMessage());
        }
    }

    @FXML
    private void onBiegNizszyButton() {
        try {
            samochod.zmniejszBieg();
        } catch (Exception blad) {
            pokazBlad(blad.getMessage());
        }
    }

    @FXML
    private void onDodajGazuButton() {
        try {
            samochod.dodajGazu();
        } catch (IllegalStateException blad) {
            pokazBlad(blad.getMessage());
        }
    }

    @FXML
    private void onUjmijGazuButton() {
        samochod.ujmijGazu();
    }

    @FXML
    private void onWcisnijSprzegloButton() {
        samochod.wcisnijSprzeglo();
    }

    @FXML
    private void onZwolnijSprzegloButton() {
        samochod.zwolnijSprzeglo();
    }

    @FXML
    private void onJedzButton() {
        try {
            ustawCel(new Pozycja(odczytajLiczbe(celXTextField, false), odczytajLiczbe(celYTextField, false)));
        } catch (IllegalArgumentException blad) {
            pokazBlad(blad.getMessage());
        }
    }

    private void ustawCel(Pozycja cel) {
        samochod.jedzDo(cel);
        pokazCel(cel);
    }

    private void pokazCel(Pozycja cel) {
        celXTextField.setText(liczba(cel.getX()));
        celYTextField.setText(liczba(cel.getY()));
    }

    @FXML
    private void usunAuto() {
        int indeks = autoComboBox.getSelectionModel().getSelectedIndex();
        if (indeks < 0) return;
        AutoGui usuniete = autoComboBox.getItems().remove(indeks);
        usuniete.samochod().interrupt();
        if (autoComboBox.getItems().isEmpty()) {
            autoComboBox.getSelectionModel().clearSelection();
            autoComboBox.setValue(null);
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
            throw new IllegalArgumentException("Wartości muszą być skończone. Ceny i wagi nie mogą być ujemne.");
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
            String marka = markaTextField.getText().strip();
            String model = modelTextField.getText().strip();
            String rejestracja = rejestracjaTextField.getText().strip();
            sprawdzDaneAuta(marka, model, rejestracja);
            Pozycja cel = new Pozycja(odczytajLiczbe(celXTextField, false), odczytajLiczbe(celYTextField, false));
            Silnik silnik = new Silnik(producentSilnikaTextField.getText(), modelSilnikaTextField.getText(),
                    odczytajDodatniaCalkowita(maxObrotyTextField));
            SkrzyniaBiegow skrzynia = new SkrzyniaBiegow(producentSkrzyniTextField.getText(), modelSkrzyniTextField.getText(),
                    odczytajDodatniaCalkowita(liczbaBiegowTextField));
            Sprzeglo sprzeglo = new Sprzeglo(producentSprzeglaTextField.getText(), modelSprzeglaTextField.getText());
            ustawKosztIWage(silnik, cenaSilnikaTextField, wagaSilnikaTextField);
            ustawKosztIWage(skrzynia, cenaSkrzyniTextField, wagaSkrzyniTextField);
            ustawKosztIWage(sprzeglo, cenaSprzeglaTextField, wagaSprzeglaTextField);
            if (!Double.isFinite(silnik.getCena() + skrzynia.getCena() + sprzeglo.getCena())
                    || !Double.isFinite(silnik.getWaga() + skrzynia.getWaga() + sprzeglo.getWaga())) {
                throw new IllegalArgumentException("Suma cen lub wag jest za duża.");
            }
            Pozycja start = new Pozycja(odczytajLiczbe(startXTextField, false), odczytajLiczbe(startYTextField, false));
            dodajSamochod(new AutoGui(marka, model, rejestracja, cel, new Samochod(silnik, skrzynia, sprzeglo, start)));
        } catch (IllegalArgumentException blad) {
            pokazBlad(blad.getMessage());
        }
    }

    @FXML
    private void otworzOknoDodawania() {
        FXMLLoader loader = new FXMLLoader(getClass().getResource("dodaj-samochod-view.fxml"));
        try {
            Scene scena = new Scene(loader.load());
            DodajSamochodController kontroler = loader.getController();
            kontroler.setMainController(this);
            Stage okno = new Stage();
            okno.initOwner(autoComboBox.getScene().getWindow());
            okno.initModality(Modality.WINDOW_MODAL);
            okno.setTitle("Dodaj nowy samochód");
            okno.setScene(scena);
            okno.show();
        } catch (IOException e) {
            pokazBlad("Nie udało się otworzyć formularza dodawania samochodu.");
        }
    }

    void sprawdzDaneAuta(String marka, String model, String rejestracja) {
        if (marka.isBlank() || model.isBlank() || rejestracja.isBlank()) {
            throw new IllegalArgumentException("Uzupełnij markę, model i numer rejestracyjny.");
        }
        String numer = normalizujRejestracje(rejestracja);
        for (AutoGui auto : autoComboBox.getItems()) {
            if (normalizujRejestracje(auto.rejestracja()).equalsIgnoreCase(numer)) {
                throw new IllegalArgumentException("Samochód z tym numerem rejestracyjnym jest już na liście.");
            }
        }
    }

    private String normalizujRejestracje(String numer) {
        return numer.replaceAll("\\s+", "");
    }

    void dodajSamochod(AutoGui auto) {
        autoComboBox.getItems().add(auto);
        autoComboBox.getSelectionModel().select(auto);
    }

    void zakonczPrace() {
        if (samochod != null) {
            samochod.removeListener(this);
        }
        for (AutoGui auto : autoComboBox.getItems()) {
            auto.samochod().interrupt();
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
