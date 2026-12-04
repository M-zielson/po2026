package agh.po.symulatorgui;

import java.io.File;
import javafx.fxml.FXML;
import javafx.scene.control.Alert;
import javafx.scene.control.Button;
import javafx.scene.control.Label;
import javafx.scene.image.Image;
import javafx.scene.image.ImageView;
import javafx.scene.layout.StackPane;
import javafx.stage.FileChooser;

/** Obsługuje na razie tylko zdjęcie; sterowanie samochodem będzie podłączone później. */
public class SamochodController {
    @FXML private Button wybierzZdjecieButton;
    @FXML private Label zdjecieLabel;
    @FXML private ImageView zdjecieSamochodu;
    @FXML private StackPane symbolSamochodu;

    @FXML
    private void wybierzZdjecie() {
        FileChooser okno = new FileChooser();
        okno.setTitle("Wybierz zdjęcie samochodu");
        okno.getExtensionFilters().add(new FileChooser.ExtensionFilter(
                "Obrazy PNG, JPG, GIF, BMP", "*.png", "*.jpg", "*.jpeg", "*.gif", "*.bmp"));
        File plik = okno.showOpenDialog(wybierzZdjecieButton.getScene().getWindow());
        if (plik == null) {
            return;
        }
        Image obraz = new Image(plik.toURI().toString());
        if (obraz.isError()) {
            Alert komunikat = new Alert(Alert.AlertType.ERROR, "Nie udało się wczytać zdjęcia. Wybierz inny plik.");
            komunikat.initOwner(wybierzZdjecieButton.getScene().getWindow());
            komunikat.showAndWait();
            return;
        }
        zdjecieSamochodu.setImage(obraz);
        zdjecieSamochodu.setManaged(true);
        zdjecieSamochodu.setVisible(true);
        symbolSamochodu.setManaged(false);
        symbolSamochodu.setVisible(false);
        zdjecieLabel.setText("Zdjęcie: " + plik.getName());
    }

    @FXML
    private void usunZdjecie() {
        zdjecieSamochodu.setImage(null);
        zdjecieSamochodu.setManaged(false);
        zdjecieSamochodu.setVisible(false);
        symbolSamochodu.setManaged(true);
        symbolSamochodu.setVisible(true);
        zdjecieLabel.setText("Brak zdjęcia — widoczny jest symbol samochodu.");
    }
}
