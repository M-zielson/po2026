package agh.po.symulatorgui;

import agh.po.symulator.Pozycja;
import agh.po.symulator.RodzajSilnika;
import agh.po.symulator.Samochod;
import agh.po.symulator.SkrzyniaBiegow;
import agh.po.symulator.Sprzeglo;
import javafx.fxml.FXML;
import javafx.scene.control.ComboBox;
import javafx.scene.control.Label;
import javafx.scene.control.TextField;
import javafx.stage.Stage;

public class DodajSamochodController {
    @FXML private TextField markaTextField, modelTextField, rejestracjaTextField, liczbaBiegowTextField;
    @FXML private ComboBox<RodzajSilnika> silnikComboBox;
    @FXML private Label bladLabel;

    private SamochodController mainController;

    @FXML
    private void initialize() {
        silnikComboBox.getItems().setAll(RodzajSilnika.values());
        silnikComboBox.getSelectionModel().selectFirst();
    }

    void setMainController(SamochodController mainController) {
        this.mainController = mainController;
    }

    @FXML
    private void zatwierdz() {
        String marka = markaTextField.getText().strip();
        String model = modelTextField.getText().strip();
        String rejestracja = rejestracjaTextField.getText().strip();
        try {
            mainController.sprawdzDaneAuta(marka, model, rejestracja);
            int biegi = Integer.parseInt(liczbaBiegowTextField.getText().strip());
            if (biegi < 1) {
                throw new NumberFormatException();
            }
            RodzajSilnika rodzaj = silnikComboBox.getValue();
            if (rodzaj == null) {
                throw new IllegalArgumentException("Wybierz silnik.");
            }
            SkrzyniaBiegow skrzynia = new SkrzyniaBiegow(marka, "Manualna", biegi);
            skrzynia.setWaga(30);
            skrzynia.setCena(1600);
            Sprzeglo sprzeglo = new Sprzeglo("Sachs", "Standardowe");
            sprzeglo.setWaga(8);
            sprzeglo.setCena(450);
            Samochod samochod = new Samochod(rodzaj.utworz(marka), skrzynia, sprzeglo, new Pozycja());
            mainController.dodajSamochod(new AutoGui(marka, model, rejestracja, new Pozycja(30, 40), samochod));
            zamknij();
        } catch (NumberFormatException e) {
            bladLabel.setText("Liczba biegów musi być dodatnią liczbą całkowitą.");
        } catch (IllegalArgumentException e) {
            bladLabel.setText(e.getMessage());
        }
    }

    @FXML
    private void zamknij() {
        ((Stage) modelTextField.getScene().getWindow()).close();
    }
}
