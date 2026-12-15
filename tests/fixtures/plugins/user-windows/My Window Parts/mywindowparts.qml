// A user's plugin written for the light version's tests (item L10q9 of docs/LEVE.md): a window with a Repeater, a
// ListView, an Image, a Canvas, two FileDialogs and a FileIO, bindings that read the plugin's functions, and
// on…Changed handlers of the controls and of the root object. Apply writes the marking chosen as a staff text at the
// selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import QtQuick.Dialogs
import MuseScore 3.0
import FileIO 3.0

MuseScore {
    id: plugin
    title: "My Window Parts"
    description: "Writes a tempo word chosen in its window as a staff text, from a list, a row of buttons or a text file."
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    thumbnailName: "parts.png"
    pluginType: "dialog"
    width: 360
    height: 470

    property var names: ["Allegro", "Andante", "Largo"]
    property int picked: 0
    property string loaded: ""
    property int changes: 0

    onPickedChanged: {
        changes++
        bar.requestPaint()
    }

    function marking() {
        return names[picked] + (loaded ? " " + loaded : "")
    }

    FileIO {
        id: textFile
    }

    FileDialog {
        id: openDialog
        title: "Open a text"
        nameFilters: ["Text files (*.txt)"]
        fileMode: FileDialog.OpenFile
        onAccepted: {
            textFile.source = openDialog.selectedFile
            plugin.loaded = textFile.read().trim()
        }
    }

    FileDialog {
        id: saveDialog
        title: "Save the marking"
        nameFilters: ["Text files (*.txt)"]
        fileMode: FileDialog.SaveFile
        onAccepted: {
            textFile.source = saveDialog.selectedFile
            textFile.write(marking() + "\n")
        }
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        spacing: 8

        Image {
            source: "parts.png"
            width: 48
            height: 48
            fillMode: Image.PreserveAspectFit
        }

        Label {
            id: summary
            text: "Marking: " + marking()
        }

        RowLayout {
            Repeater {
                id: buttons
                model: names
                delegate: Button {
                    text: modelData
                    highlighted: index === picked
                    onClicked: picked = index
                }
            }
        }

        ListView {
            id: list
            Layout.fillWidth: true
            Layout.preferredHeight: 96
            model: names.length
            currentIndex: picked
            onCurrentIndexChanged: picked = currentIndex
            delegate: Text {
                text: (index + 1) + ". " + names[index]
                MouseArea {
                    anchors.fill: parent
                    onClicked: list.currentIndex = index
                }
            }
        }

        Canvas {
            id: bar
            width: 300
            height: 24
            onPaint: {
                var ctx = getContext("2d")
                ctx.clearRect(0, 0, width, height)
                ctx.fillStyle = "#1f3e9e"
                ctx.fillRect(0, 0, width * (picked + 1) / names.length, height)
            }
        }

        Label {
            id: counter
            text: "Changes: " + changes
        }

        RowLayout {
            Button {
                text: "Open text…"
                onClicked: openDialog.open()
            }
            Button {
                text: "Save marking…"
                onClicked: saveDialog.open()
            }
        }

        Button {
            text: "Apply"
            onClicked: {
                curScore.startCmd()
                var cursor = curScore.newCursor()
                cursor.rewind(Cursor.SELECTION_START)
                var t = newElement(Element.STAFF_TEXT)
                t.text = marking()
                cursor.add(t)
                curScore.endCmd()
                quit()
            }
        }
    }
}
