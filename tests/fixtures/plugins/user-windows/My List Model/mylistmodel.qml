// A user's plugin written for the light version's tests (item L10q11 of docs/LEVE.md): a window with a ListModel that
// its script changes (append, insert, setProperty, remove, move, set, and an item got and changed), shown by a
// ListView with a header, a footer, sections whose current label stays at the start, and a highlight at its own
// speed; and a Canvas whose picture is read with toDataURL. Apply writes what changed, the list's header and footer
// (headerItem, footerItem) and the canvas's picture as a staff text at the selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import MuseScore 3.0

MuseScore {
    id: plugin
    title: "My List Model"
    description: "Changes a list of instruments, and writes it with its canvas's picture as a staff text."
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    thumbnailName: "parts.png"
    pluginType: "dialog"
    width: 320
    height: 420

    property string changes: ""

    ListModel {
        id: instruments
        ListElement { name: "Flute"; family: "Woodwinds" }
        ListElement { name: "Oboe"; family: "Woodwinds" }
        ListElement { name: "Clarinet"; family: "Woodwinds" }
        ListElement { name: "Horn"; family: "Brass" }
        ListElement { name: "Trumpet"; family: "Brass" }
        ListElement { name: "Trombone"; family: "Brass" }
        ListElement { name: "Violin"; family: "Strings" }
        ListElement { name: "Cello"; family: "Strings" }
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        spacing: 8

        ListView {
            id: list
            Layout.fillWidth: true
            Layout.preferredHeight: 120
            clip: true
            model: instruments
            highlightMoveVelocity: 200
            header: Text {
                text: "Instruments"
            }
            footer: Text {
                text: instruments.count + " instruments"
            }
            section.property: "family"
            section.labelPositioning: ViewSection.InlineLabels | ViewSection.CurrentLabelAtStart
            section.delegate: Rectangle {
                width: 180
                height: 22
                color: "#dde3f0"
                Text {
                    text: section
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
            id: swatch
            width: 3
            height: 2
            onPaint: {
                var ctx = getContext("2d")
                ctx.fillStyle = "#ff0000"
                ctx.fillRect(0, 0, 1, 2)
                ctx.fillStyle = "#00ff00"
                ctx.fillRect(1, 0, 1, 2)
                ctx.fillStyle = "#0000ff"
                ctx.fillRect(2, 0, 1, 1)
            }
        }

        Label {
            text: "Changes: " + changes
        }

        Button {
            text: "Change"
            onClicked: {
                instruments.append({ name: "Harp", family: "Strings" })
                instruments.insert(0, { name: "Piccolo", family: "Woodwinds" })
                instruments.setProperty(1, "name", "Alto flute")
                instruments.remove(2)
                instruments.move(0, 1, 1)
                instruments.get(0).name = instruments.get(0).name + "!"
                instruments.set(2, { name: "Bass clarinet" })
                instruments.remove(42)
                changes = instruments.count + " " + instruments.get(0).name + " " + instruments.get(instruments.count - 1).name
                    + " " + list.count + " " + (instruments.get(99) === undefined)
            }
        }

        Button {
            text: "Apply"
            onClicked: {
                var names = []
                for (var i = 0; i < instruments.count; i++)
                    names.push(instruments.get(i).name)
                curScore.startCmd()
                var cursor = curScore.newCursor()
                cursor.rewind(Cursor.SELECTION_START)
                var t = newElement(Element.STAFF_TEXT)
                t.text = changes + " | " + names.join(",") + " | " + list.headerItem.text + " | " + list.footerItem.text
                    + " | " + swatch.toDataURL("image/x-portable-pixmap") + " | " + swatch.toDataURL("image/bmp")
                    + " | " + swatch.toDataURL().slice(0, 22) + " | " + swatch.toDataURL("image/gif")
                cursor.add(t)
                curScore.endCmd()
                quit()
            }
        }
    }
}
