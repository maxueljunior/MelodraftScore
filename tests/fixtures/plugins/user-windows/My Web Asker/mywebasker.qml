// A user's plugin written for the light version's tests (item L19 of docs/LEVE.md): a window with a picture of the web
// and a button that asks an address for a text, which the Content-Security-Policy (leve/public/_headers) has to let through.
import QtQuick 2.9
import QtQuick.Controls 2.2
import QtQuick.Layouts 1.1
import MuseScore 3.0

MuseScore {
    title: "My Web Asker"
    description: "Asks the web"
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    pluginType: "dialog"
    requiresScore: true
    width: 300
    height: 200
    onRun: { }
    ColumnLayout {
        Label { id: answer; text: "nothing yet" }
        Image { width: 20; height: 20; source: "https://plugins.example/pic.png" }
        Button {
            text: "Ask"
            onClicked: {
                var xhr = new XMLHttpRequest();
                xhr.onreadystatechange = function () {
                    if (xhr.readyState === XMLHttpRequest.DONE) { console.log("answered " + xhr.status + " " + xhr.responseText); answer.text = "got " + xhr.responseText; }
                };
                xhr.open("GET", "https://plugins.example/words.txt");
                xhr.send();
                answer.text = "asked";
            }
        }
    }
}
