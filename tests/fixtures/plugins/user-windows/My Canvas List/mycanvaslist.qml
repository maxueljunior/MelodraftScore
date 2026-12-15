// A user's plugin written for the light version's tests (item L10q10 of docs/LEVE.md): a window with a ListView that
// has a header, a footer, sections and a highlight, and a Canvas that draws a text in its path, a picture of the
// plugin's folder (loadImage, then onImageLoaded), and pixels made with createImageData and put with putImageData,
// then reads two of its pixels back with getImageData. Apply writes the instrument chosen and the two pixels read as a
// staff text at the selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import MuseScore 3.0

MuseScore {
    id: plugin
    title: "My Canvas List"
    description: "Writes an instrument chosen in a list, with what its canvas reads, as a staff text."
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    thumbnailName: "parts.png"
    pluginType: "dialog"
    width: 320
    height: 420

    property var names: ["Flute", "Oboe", "Horn", "Trumpet"]
    property string blue: ""
    property string picture: ""

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        spacing: 8

        ListView {
            id: list
            Layout.fillWidth: true
            Layout.preferredHeight: 200
            model: ListModel {
                ListElement { name: "Flute"; family: "Woodwinds" }
                ListElement { name: "Oboe"; family: "Woodwinds" }
                ListElement { name: "Horn"; family: "Brass" }
                ListElement { name: "Trumpet"; family: "Brass" }
            }
            header: Text {
                text: "Instruments"
            }
            footer: Text {
                text: list.count + " instruments"
            }
            section {
                property: "family"
                criteria: ViewSection.FullString
                delegate: Rectangle {
                    width: 180
                    height: 22
                    color: "#dde3f0"
                    Text {
                        text: section
                    }
                }
            }
            highlight: Rectangle {
                color: "#ffd8a8"
                radius: 4
            }
            delegate: Text {
                text: name
                MouseArea {
                    anchors.fill: parent
                    onClicked: list.currentIndex = index
                }
            }
        }

        Canvas {
            id: art
            width: 140
            height: 60
            Component.onCompleted: loadImage("parts.png")
            onImageLoaded: requestPaint()
            onPaint: {
                var ctx = getContext("2d")
                ctx.clearRect(0, 0, width, height)
                ctx.fillStyle = "#b3261e"
                ctx.font = "bold 28px sans-serif"
                ctx.beginPath()
                ctx.text("Ab", 4, 40)
                ctx.fill()
                var d = ctx.createImageData(10, 10)
                for (var i = 0; i < d.data.length; i += 4) {
                    d.data[i + 2] = 255
                    d.data[i + 3] = 255
                }
                ctx.putImageData(d, 60, 4, 0, 0, 10, 10)
                if (isImageLoaded("parts.png"))
                    ctx.drawImage("parts.png", 80, 6)
                var a = ctx.getImageData(65, 9, 1, 1).data
                var b = ctx.getImageData(104, 10, 1, 1).data
                plugin.blue = a[0] + "," + a[1] + "," + a[2] + "," + a[3]
                plugin.picture = b[0] + "," + b[1] + "," + b[2] + "," + b[3]
            }
        }

        Label {
            id: read
            text: "Pixels: " + blue + " / " + picture
        }

        Button {
            text: "Apply"
            onClicked: {
                curScore.startCmd()
                var cursor = curScore.newCursor()
                cursor.rewind(Cursor.SELECTION_START)
                var t = newElement(Element.STAFF_TEXT)
                t.text = names[list.currentIndex] + " " + blue + " " + picture
                cursor.add(t)
                curScore.endCmd()
                quit()
            }
        }
    }
}
