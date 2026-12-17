package agh.po.symulatorgui;

import javafx.application.Application;
import javafx.fxml.FXMLLoader;
import javafx.scene.Scene;
import javafx.stage.Stage;

public class SamochodApp extends Application {
    private SamochodController kontroler;

    @Override
    public void start(Stage stage) throws Exception {
        // FXML znajduje się w resources, w tym samym pakiecie co ta klasa.
        FXMLLoader loader = new FXMLLoader(getClass().getResource("samochod-view.fxml"));
        stage.setTitle("Symulator samochodu");
        stage.setScene(new Scene(loader.load(), 1000, 600));
        kontroler = loader.getController();
        stage.show();
    }

    @Override
    public void stop() {
        if (kontroler != null) {
            kontroler.zakonczPrace();
        }
    }

    public static void main(String[] args) {
        launch(args);
    }
}
