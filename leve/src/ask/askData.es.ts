// "What do you want to do?" (item L48) in Spanish: downloaded only by who uses the app in Spanish, with a small model of its
// own (../models/ask-small-es.bin), so nothing here changes an answer in Portuguese or English. The functions, their places
// and their items are askData.ts's; here are the Spanish names, explanations and phrases of each one. The names of the menus
// come from the menus themselves (locales/es.data.ts); the others are checked against the app by tests/unit/leveAskPlaces.
import type { AskOther } from './askCatalog';

/** id@what it does (or, for what the app does not do, why)@phrases */
const SAYS = `
fingering-text@Escribe, junto a la nota, el número del dedo que la toca.@digitaciones;números de los dedos;dedo;qué dedo;con qué dedo tocar;poner la digitación;numerar los dedos;posición de los dedos;dedos de la mano derecha;dedos de la mano izquierda;pulgar;índice;dedo medio;anular;meñique;dedo de la nota;número en la nota;1 2 3 4 5;marcar el pulgar
sticking-text@Dice qué mano toca cada nota de la percusión: D o I.@sticking;qué mano toca;mano de la baqueta;baquetas;derecha o izquierda en la batería;digitación de percusión
nashville-number-text@Escribe el acorde como el número de su grado, al estilo Nashville.@número nashville;acorde en número;cifrado en números;grados en números
roman-numeral-text@Escribe el análisis armónico con números romanos.@números romanos;análisis armónico;grado del acorde;análisis con grados
figured-bass@Escribe los números del bajo cifrado.@bajo continuo;bajo figurado;números del bajo
chord-text@Escribe el nombre del acorde (C, Am, G7) sobre el pentagrama.@cifrado;cifrados;acordes;nombre del acorde;acorde encima de la nota;acordes de guitarra;cifrado americano;acordes encima del pentagrama
add-fretboard-diagram@Pone el dibujo del mástil de la guitarra con los dedos del acorde.@diagrama de acorde;dibujo del acorde;dibujo del mástil;posición del acorde en la guitarra;puntitos del acorde
realize-chord-symbols@Convierte los acordes escritos en notas del pentagrama.@convertir cifrados;cifrado en notas;convertir acordes en notas;desarrollar los acordes
lyrics@Escribe la letra, sílaba por sílaba, debajo de las notas.@letra de la canción;letras;letra debajo de las notas;sílabas;palabras para cantar;texto para cantar;verso;estrofa
copy-lyrics-to-clipboard@Copia toda la letra, para pegarla en otro lugar.@copiar la letra;copiar letras;sacar la letra
title-text@Escribe el nombre de la obra en lo alto de la página.@título;nombre de la canción;nombre de la partitura;nombre de la obra;poner título
subtitle-text@Escribe una segunda línea, más pequeña, debajo del título.@subtítulo;segunda línea del título
composer-text@Escribe quién compuso la música.@compositor;autor de la música;quién compuso;nombre del autor;arreglista;quién hizo la canción
poet-text@Escribe quién hizo la letra.@letrista;autor de la letra;quién escribió la letra
staff-text@Escribe un texto libre junto al pentagrama de un instrumento.@texto libre;escribir texto;comentario en la partitura;anotación;nota para el músico;observación;indicación para el músico
system-text@Escribe un texto que vale para todos los instrumentos.@texto de sistema;texto para todos los instrumentos
expression-text@Escribe el carácter de la música: dolce, con alma, legato.@texto de expresión;expresión;dolce;carácter de la música
rehearsalmark-text@Pone letras o números que marcan las secciones del ensayo.@marca de ensayo;letra de ensayo;letras de ensayo;marcar las partes de la canción;parte a y parte b;estribillo;coro
add-dynamic@Dice si la nota suena fuerte o suave: p, mf, f, sfz. También en Paletas > Dinámicas.@dinámicas;matices;matiz;fuerte y piano;más fuerte;más suave;tocar bajito;tocar fuerte;volumen de la nota;intensidad;sforzando
instrument-change-text@Cambia el instrumento a mitad del pentagrama.@cambiar de instrumento a mitad;el músico cambia de instrumento;cambio de instrumento en la misma pauta
part-text@Escribe el nombre de la parte en lo alto de la página.@nombre de la parte;nombre del instrumento arriba
tempo@Escribe la velocidad de la música: Allegro, o negra igual a 120.@tempo;velocidad de la música;bpm;más rápido;más lento;acelerar la música;allegro;marca de metrónomo;negra igual a 120;tempo de la canción
add-slur@Une notas distintas, tocadas en un soplo o en una sola arcada.@ligadura;ligadura de expresión;ligadura de fraseo;ligar notas;arco encima de las notas;legato;frase;unir dos notas;curva sobre las notas
add-hairpin@Pone el signo de tocar cada vez más fuerte.@crescendo;subir el volumen poco a poco;cada vez más fuerte;regulador;regulador que se abre;creciente;de suave a fuerte;de piano a forte
add-hairpin-reverse@Pone el signo de tocar cada vez más suave.@diminuendo;decrescendo;bajar el volumen poco a poco;cada vez más suave;regulador que se cierra;decreciente;de fuerte a suave;de forte a piano
add-8va@Dice que el pasaje suena una octava más arriba de lo escrito.@8va;octava alta;tocar una octava más arriba;octava arriba con línea
add-8vb@Dice que el pasaje suena una octava más abajo de lo escrito.@8vb;octava baja;tocar una octava más abajo;octava abajo con línea
add-noteline@Une dos notas con una línea recta.@línea entre notas;línea recta de una nota a otra;línea anclada
note-input@Activa la escritura: cada letra o clic se vuelve una nota.@escribir notas;poner notas;añadir nota;agregar notas;empezar a escribir;meter notas;ingresar notas;introducir notas;lápiz
triplet@Pone tres notas en el tiempo de dos.@tresillos;tres notas en el tiempo de dos;tres notas en un tiempo;tres corcheas con un 3
append-measures@Añade cuantos compases quieras al final.@añadir compases;agregar compases;más compases;alargar la partitura;se acabó el espacio;un compás al final;otro compás;un compás más;insertar compases al final
split-measure@Divide un compás en dos en la nota elegida.@dividir compás;partir compás;cortar el compás;separar un compás en dos
join-measures@Une los compases elegidos en uno solo.@unir compases;juntar compases;fusionar compases
del-empty-measures@Quita los compases vacíos que sobraron al final.@quitar compases vacíos;borrar compases en blanco;sobran compases vacíos;eliminar compases del final
time-delete@Borra el pasaje y cierra el hueco, con los compases.@eliminar compás;borrar compás;borrar compases;quitar un compás;eliminar rango;suprimir compás
transpose@Pasa toda la música, o un pasaje, a otra tonalidad.@transportar;transponer;cambiar el tono;cambiar la tonalidad;otra tonalidad;subir el tono;bajar el tono;medio tono arriba;subir un tono;pasar de do mayor a re mayor
explode@Separa los acordes en una nota para cada instrumento.@expandir;separar las voces del acorde;repartir el acorde;distribuir el acorde entre instrumentos;separar soprano y contralto;una voz en cada pentagrama
implode@Junta varios pentagramas en uno solo.@reducir;juntar pentagramas;reducir a un pentagrama;combinar pentagramas
reset-groupings@Rehace la agrupación de las corcheas según el compás.@reagrupar ritmos;ordenar las corcheas;agrupar corcheas;arreglar la agrupación
edit-style@Cambia el aspecto de la partitura: letras, distancias, números de compás.@estilo;aspecto de la partitura;espacio entre pentagramas;distancia entre sistemas
page-settings@Cambia el tamaño del papel, los márgenes y el tamaño de los pentagramas.@tamaño de la página;hoja a4;tamaño carta;márgenes;hoja horizontal;apaisado;agrandar las notas;notas más grandes;pentagrama más grande;tamaño de la hoja;papel;borde de la hoja;espacio en los bordes
measures-per-system@Elige cuántos compases caben en cada línea.@compases por sistema;compases por línea;cuatro compases por línea;compases por renglón
insert-textframe@Pone un cuadro de texto entre los pentagramas.@cuadro de texto;caja de texto;párrafo;marco de texto;explicación del ejercicio
file-new@Empieza una partitura en blanco o con una plantilla.@nuevo;nueva partitura;empezar de cero;partitura en blanco;crear partitura;plantilla;cómo empezar;por dónde empiezo;tu primera partitura;mi primera partitura;primeros pasos
file-open@Abre una partitura guardada en tu dispositivo.@abrir;abrir archivo;abrir partitura;abrir musicxml;abrir midi
file-save@Guarda la partitura en el mismo archivo: en tu dispositivo o, si ya está allí, en Google Drive u OneDrive.@guardar;guardar el archivo;grabar la partitura;no perder el trabajo;salvar
file-save-as@Guarda la partitura con otro nombre o en otra carpeta. Si está en Google Drive u OneDrive, pregunta dónde.@guardar como;guardar con otro nombre;cambiar el nombre del archivo;renombrar archivo
file-save-to-cloud@Guarda la partitura en tu propio Google Drive u OneDrive, en una carpeta llamada Melodraft. Después, cada clic en Guardar escribe en el mismo archivo.@guardar en la nube;nube;google drive;onedrive;one drive;guardar en google drive;guardar en el drive;guardar en onedrive;guardar en internet;copia de seguridad en línea;sincronizar
file-save-a-copy@Guarda una copia y deja la original como está.@guardar una copia;duplicar la partitura;copia del archivo
file-export@Genera PDF, imagen, MP3, MIDI, MusicXML o video.@exportar;guardar en pdf;sacar pdf;hacer un pdf;mp3;archivo de audio;descargar la partitura;imagen de la partitura;png;exportar midi;musicxml;video de la partitura;convertir en imagen;guardar como imagen
file-convert-to-score@Lee una foto, un PDF, un audio o el sonido de un video y escribe la partitura, con la letra que esté impresa. Se pueden elegir las páginas del PDF y los instrumentos del audio. Puede equivocarse en algunas notas.@convertir archivo;foto de la partitura;foto a partitura;pdf a partitura;audio a partitura;escanear partitura;digitalizar;transcribir audio;pasar del papel a la computadora;sacar foto de la partitura;convertir un pdf largo;pdf con muchas páginas;elegir las páginas del pdf;elegir los instrumentos del audio;qué instrumentos suenan en la grabación;mp3 a partitura;convertir video;video a partitura;mp4 a partitura;transcribir un video;sacar las notas de un video;tengo un video y quiero la partitura;convertir un video;abrir mp4;abrir un video;webm;m4a a partitura;convertir m4a;abrir m4a;aac a partitura;nota de voz a partitura;grabación del celular a partitura
print@Imprime la partitura.@imprimir;impresora;pasar al papel;imprimir en papel;sacar en papel;en papel
parts@Muestra o crea la hoja de cada instrumento.@partes;partichelas;particellas;partitura de cada instrumento;separar por instrumento;hoja de cada músico;parte individual;extraer partes;extraer las partes
project-properties@Guarda los datos de la obra: título, autor, derechos.@propiedades del proyecto;derechos de autor;copyright;datos de la obra
action://notation/undo@Vuelve atrás en el último cambio.@deshacer;volver atrás;me equivoqué;ctrl z;cancelar lo que hice
action://notation/redo@Rehace lo que deshiciste.@rehacer;hacer otra vez lo que deshice;ctrl y
action://notation/cut@Quita el pasaje y lo guarda para pegarlo.@cortar;mover un pasaje;cortar y pegar
action://notation/copy@Copia el pasaje elegido.@copiar;copiar pasaje;copiar compás;repetir un pasaje en otro lugar
action://notation/paste@Pega lo que copiaste.@pegar;pegar pasaje;pegar lo copiado
action://notation/delete@Borra lo que esté seleccionado.@eliminar;borrar;quitar;suprimir;borrar nota;quitar una nota;limpiar
notation-select-all@Selecciona toda la partitura.@seleccionar todo;marcar todo;toda la partitura
find@Va directo a un compás, una página o una marca.@encontrar;ir a;ir al compás;ir a la página;buscar compás
preference-dialog@Cambia cómo funciona la aplicación: idioma, colores, atajos.@preferencias;configuración;ajustes;opciones
fullscreen@Usa toda la pantalla del dispositivo.@pantalla completa;pantalla entera
toggle-mixer@Ajusta el volumen y el sonido de cada instrumento.@mezclador;mixer;volumen de cada instrumento;bajar un instrumento;silenciar un instrumento;mute;subir el volumen de un instrumento;subir el volumen de la guitarra;bajar el volumen del piano;cambiar el sonido;callar un instrumento;callar la flauta
toggle-piano-keyboard@Abre un teclado de piano para tocar y escribir notas.@teclado de piano;teclas del piano;piano en pantalla;mostrar el piano;abrir el piano
toggle-instruments@Muestra los instrumentos: añadir, ocultar, cambiar el orden.@diseño;añadir instrumento;agregar instrumento;otro instrumento;quitar instrumento;un pentagrama más;poner una flauta;agregar violín;orden de los instrumentos
toggle-palettes@Abre las Paletas: claves, armaduras, barras, signos.@paletas;símbolos;signos musicales;dónde están los símbolos
inspector@Muestra y cambia los detalles de lo que está seleccionado.@propiedades;detalles de la nota
toggle-braille-panel@Muestra la partitura en braille.@braille;partitura para ciegos;discapacidad visual
toggle-undo-history-panel@Lista todo lo que hiciste, para volver a cualquier punto.@historial;ver lo que hice;volver atrás varias veces
toggle-selection-filter@Elige qué entra en la selección: solo notas, solo letra.@filtro de selección;seleccionar solo las notas
manage-plugins@Activa y abre los complementos de la aplicación.@complementos;plugins;administrar complementos;extensiones
online-handbook@Abre el manual en internet.@manual;manual en línea;ayuda;guía;tutorial;clase;aprender a usar;enséñame a usarlo
p-clave@Cambia la clave: de sol, de fa, de do.@clave;claves;clave de fa;clave de sol;clave de do;cambiar la clave
p-armadura@Pone los sostenidos o bemoles al comienzo del pentagrama.@armadura;armadura de clave;sostenidos al comienzo del pentagrama;bemoles al comienzo del pentagrama;bemol fijo;sostenido fijo;poner los bemoles una sola vez
p-formula@Cambia el compás: 4/4, 3/4, 6/8.@indicación de compás;cifra de compás;cambiar el compás;compás de 3 por 4;3 por 4;6 por 8;compás de vals
p-repeticao@Pone los signos de repetición, D.C., coda y las casillas 1 y 2.@repetición;repetir un pasaje;signo de repetición;barras de repetición;casilla 1 y casilla 2;primera y segunda casilla;coda;da capo;segno;volver al comienzo;barra con puntitos;dos puntitos en la barra;dal segno;repetir el compás anterior
p-barra@Cambia la barra: doble, final, de repetición.@barra de compás;doble barra;barra final;raya gruesa del final;se acabó la música
p-artic@Pone staccato, acento, tenuto, marcato y las arcadas. Los cuatro primeros también están en la barra de notas.@articulación;staccato;picado;puntito encima de la nota;acento;tenuto;marcato;staccatissimo;arco arriba;arco abajo;arcadas
b-sustenido@Sube la nota medio tono.@sostenido;poner sostenido;numeral en la nota
b-bemol@Baja la nota medio tono.@bemol;poner bemol
b-pausa@Escribe un silencio.@silencio;pausa;poner silencio
b-ponto@Alarga la nota en la mitad de su valor.@puntillo;nota con puntillo;punto al lado de la nota;negra con puntillo
b-prolongar@Suma dos notas iguales en una sola, más larga.@ligadura;ligadura de prolongación;ligadura de unión;unir dos notas iguales;prolongar la nota;unir dos notas
b-tocar@Toca la partitura.@reproducir;tocar;escuchar la partitura;oír;play;dar play
b-metronomo@Activa el clic del tiempo mientras suena.@metrónomo;clic del tiempo;marcar el pulso;escuchar el pulso
x-junto@Dos personas no pueden trabajar en la misma partitura al mismo tiempo.@trabajar con un amigo por internet;editar juntos;colaborar;colaboración;dos personas al mismo tiempo;tiempo real con un amigo
x-enviar@Melodraft no envía mensajes. Exportas el archivo y lo envías desde tu aplicación.@mandar por whatsapp;whatsapp;enviar por correo;mandar a alguien;compartir;compartir enlace;publicar
x-compor@Melodraft no compone. Escribe, toca e imprime la música que tú creas.@componer una canción para mí;hazme una canción;crear música solo;inventar melodía;arreglo automático;música automática
x-gravar@Melodraft no graba el micrófono. Las notas entran con el ratón, con el dedo o con el teclado, y puedes convertir un audio que ya tengas, como el de la grabadora del celular.@grabar mi voz;grabar audio;grabarme tocando;grabar el sonido;micrófono
x-vst@El navegador no abre instrumentos VST ni bibliotecas de sonido de fuera.@vst;vsti;soundfont;instalar sonidos;biblioteca de sonidos;kontakt;sf2;usar otra soundfont
x-link@No hay dónde pegar el enlace de un video. Si el video está en tu dispositivo, puedes convertirlo; en Chrome o en Edge de la computadora puedes grabar el sonido de la pestaña.@enlace de youtube;link de youtube;youtube;pegar el enlace del video;spotify
x-conta@El editor no tiene cuenta ni contraseña: solo ábrelo y úsalo. Solo quien publica en la Vitrine crea una.@crear una cuenta;iniciar sesión;entrar en mi cuenta;contraseña;registrarse;registro;olvidé mi contraseña
menu-file-open@Muestra las últimas partituras que abriste.@abrir recientes;partituras recientes;últimas partituras;archivos recientes
file-close@Cierra la partitura abierta.@cerrar;cerrar la partitura;cerrar el archivo;cerrar la pestaña
file-save-selection@Guarda en un archivo nuevo solo el pasaje elegido.@guardar selección;guardar solo un pasaje;guardar un pedazo;guardar solo una parte
quit@Cierra todo y vuelve a Inicio.@salir;salir del programa;cerrar todo;terminar
a-nuvem-abrir@Abre una partitura que está en tu Google Drive u OneDrive, también la que guardaste en otro dispositivo. Las mismas pestañas están en Inicio, al lado de Recientes.@abrir desde google drive;abrir desde el drive;abrir desde onedrive;abrir una partitura de la nube;abrir en otra computadora;seguir en otro dispositivo;buscar en google drive
a-nuvem-como@Cuenta lo que Melodraft ve en tu cuenta, dónde queda el archivo y cuándo se guarda, y tiene el botón para desactivarlo. También está en la flecha al lado de Guardar.@desactivar google drive;desactivar onedrive;desconectar google drive;desconectar mi cuenta de google;quitar el permiso;dónde está mi archivo;dónde se guarda la partitura;melodraft ve mis archivos;privacidad
g-colar@Pega el pasaje con las notas a la mitad o al doble de su duración.@pegar a mitad de duración;pegar a doble duración;pegar más rápido;pegar más lento
notation-swap@Cambia el pasaje elegido por lo que copiaste, y guarda lo que salió.@intercambiar con el portapapeles;cambiar por lo copiado;cambiar un pasaje por otro
g-selecionar@Selecciona de una vez todo lo parecido, o una sección entera.@seleccionar similares;seleccionar iguales;seleccionar sección;seleccionar todo lo parecido;seleccionar más
masterpalette@Abre la lista con todos los símbolos de música.@paleta maestra;todos los símbolos;lista de símbolos;símbolos musicales;símbolo raro
toggle-navigator@Muestra las páginas en miniatura, para moverse por la partitura.@navegador;miniaturas de las páginas;páginas pequeñas;vista general
toggle-timeline@Muestra toda la obra en una cuadrícula: compases, tonalidades y tempos.@línea de tiempo;cuadrícula de compases;mapa de la obra;ver la forma
toggle-percussion-panel@Abre los botones de percusión, para escribir tocándolos.@percusión;panel de percusión;batería;botones de la batería;escribir batería
playback-setup@Elige cómo se ubican los instrumentos y con qué sonidos tocan.@configuración de reproducción;configurar los sonidos;perfil de sonido;sonidos de la reproducción
g-barras-tela@Muestra u oculta las barras: reproducción, notas y estado.@barra de herramientas;mostrar la barra;ocultar la barra;barra de notas;barra de estado;controles de reproducción
menu-workspaces@Guarda cómo está ordenada la pantalla: paneles, paletas y barras.@espacios de trabajo;espacio de trabajo;guardar el orden de la pantalla;diseño de la pantalla
g-exibir@Muestra u oculta lo que no sale en el papel: invisibles, marcos, márgenes.@mostrar invisibles;mostrar formato;mostrar marcos;mostrar márgenes;compases irregulares;marcas grises
dock-restore-default-layout@Vuelve a poner los paneles como venían.@restablecer diseño por defecto;volver la pantalla a la normalidad;ordenar los paneles;recuperar los paneles
b-visao@Muestra la partitura en páginas o corrida, en horizontal o en vertical.@vista de página;vista continua;modo continuo;ver en páginas
b-zoom@Agranda o achica la partitura en la pantalla, sin cambiar el papel. En Dibujar, «Bloquear el zoom» deja que los dedos solo la muevan.@zoom;agrandar en pantalla;achicar en pantalla;acercar;alejar;página entera en la pantalla;ancho de página
b-concerto@Muestra los instrumentos transpositores en el sonido real o en el tono escrito.@afinación de concierto;tono de concierto;sonido real;en do;instrumento transpositor
g-notas@Escribe la nota con su letra: C es do, D es re, E es mi.@nota do;nota re;nota mi;nota fa;nota sol;nota la;nota si;letras de las notas
g-acorde@Pone otra nota junto a la que ya existe, y forma un acorde.@añadir al acorde;hacer un acorde;notas juntas;dos notas al mismo tiempo;escribir acorde;apilar notas;una nota encima de otra
g-intervalos@Añade a la nota otra, a la distancia que elijas, hacia arriba o hacia abajo.@intervalos;añadir intervalo;tercera;quinta;sexta;octava;segunda voz en terceras;tercera arriba;intervalo de tercera;doblar en octavas;una octava arriba de la nota;intervalo de octava;armonizar en terceras
g-quialteras@Pone otro número de notas en el tiempo: 2, 4, 5, 6, 7 y otros.@grupo irregular;grupos irregulares;grupos de valoración especial;grupillos;dosillo;cuatrillo;quintillo;cinquillo;seisillo;septillo;otros grupos irregulares
g-inserir-compassos@Abre compases nuevos antes o después del pasaje, o al comienzo de la música.@insertar compases;insertar compás antes;insertar compás después;compás al comienzo;compás en el medio;insertar compases en el medio;añadir un compás en el medio
g-quadros@Abre un espacio en blanco en la página: arriba, abajo, al lado o al final.@marco;marcos;marco vertical;marco horizontal;espacio en blanco;marco al final;espacio entre pentagramas;marco para el título
g-espaco@Da más o menos espacio a las notas del pasaje.@anchura de compases;ancho del compás;separar las notas;apretar las notas;más espacio entre las notas;menos espacio;notas muy juntas;estirar el compás
g-redefinir@Vuelve a lo predeterminado: posiciones, textos, barras o toda la partitura.@restablecer;restablecer formas y posiciones;volver a lo predeterminado;restablecer toda la partitura;deshacer ajustes manuales;restablecer posiciones;volver a su lugar;arreglar lo que se movió
g-arquivo-estilo@Guarda el aspecto de la partitura en un archivo, para usarlo en otra.@guardar estilo;cargar estilo;copiar el aspecto;estilo de otra partitura
g-trocar-vozes@Intercambia dos voces entre sí.@intercambiar voces;cambiar voz 1 con 2;cambiar voz 1 con 3;invertir voces;cambiar voz 1 y 2
g-slash@Escribe barras en lugar de notas, para improvisar el acompañamiento o marcar el ritmo.@rellenar con barras;notación rítmica con barras;barras de ritmo;slash
g-enarmonia@Escribe la misma nota con otro nombre: sol sostenido o la bemol.@enarmonía;enarmónico;notación enarmónica;cambiar sostenido por bemol;misma nota otro nombre;cambiar bemol por sostenido;escribir con sostenidos;escribir con bemoles
resequence-rehearsal-marks@Rehace el orden de las guías de ensayo: A, B, C.@reordenar las guías de ensayo;ordenar las letras de ensayo;renumerar guías
b-desenhar@Dibujas notas, silencios, alteraciones y ligaduras en el pentagrama, con el lápiz, el dedo o el ratón, y Melodraft los escribe. Cierra el compás con una barra dibujada y tendrá la duración que escribiste; la goma borra. Dos dedos mueven la partitura, y «Bloquear el zoom», en su barra, deja solo mover. Toca una nota escrita para usar en ella los botones y las paletas. Si el dedo solo mueve la partitura, activa «Dibujar con el dedo» en las opciones de la barra. Está en prueba y puede equivocarse en alguna nota.@dibujar las notas;dibujar una ligadura;dibujar un sostenido;dibujar un silencio;dibujar con el lápiz;escribir con el lápiz;escribir a mano;escribir notas a mano;lápiz óptico;lápiz de la tableta;apple pencil;s pen;escritura a mano;caligrafía;garabatear las notas;reconocer lo que dibujo;a mano alzada;dibujar la barra de compás;dibujar el compás;cerrar el compás con una barra;borrar lo que dibujé;goma del lápiz;por compás;convertir por compás;dibujar la barra;dibujar la indicación de compás;goma;goma de borrar;bloquear el zoom;desbloquear el zoom;mover sin hacer zoom;ir a los lados sin hacer zoom;se hace zoom solo;el zoom cambia solo;mover la partitura con dos dedos;qué hacen los dedos;dibujar con el dedo;el dedo no dibuja;volver a dibujar con el dedo;apoyar la mano en la pantalla;barra de dibujar arriba;soy zurdo;qué se puede dibujar
b-duracao@Elige la figura de la nota: redonda, blanca, negra, corchea y las menores.@duración de la nota;redonda;blanca;negra;corchea;semicorchea;fusa;semifusa;cuadrada;figura de la nota;valor de la nota
b-bequadro@Anula el sostenido o el bemol de la nota.@becuadro;poner becuadro;nota natural;anular el sostenido;anular el bemol;quitar el sostenido
b-dobrados@Sube o baja la nota un tono entero.@doble sostenido;doble bemol;dos sostenidos;dos bemoles
b-vozes@Escribe ritmos distintos en el mismo pentagrama: voces 1 a 4.@voces;voz 1;voz 2;voz 3;voz 4;segunda voz;dos voces en el mismo pentagrama
b-inverter@Pasa la plica, la ligadura o el signo al otro lado.@invertir dirección;girar la plica;plica hacia arriba;plica hacia abajo;girar la ligadura;palito de la nota al revés
b-modos@Elige cómo entran las notas: por nombre, por duración, solo el ritmo, cambiando las alturas o en tiempo real.@modos de entrada;entrada por duración;entrada por nombre de nota;solo ritmo;cambiar solo las alturas;tiempo real
b-loop@Toca el mismo pasaje sin parar.@reproducción en bucle;bucle;loop;tocar en bucle;repetir un pasaje al escuchar;marcas de bucle
b-rebobinar@Vuelve la reproducción al comienzo.@retroceder;rebobinar;volver al comienzo de la reproducción;tocar desde el principio
b-velocidade@Toca más lento o más rápido, sin cambiar el tempo escrito.@velocidad;velocidad de reproducción;tocar más lento;tocar más rápido;escuchar más despacio;más lento sin desafinar
b-contagem@Da un compás de clics antes de que empiece la música.@cuenta inicial;cuenta regresiva;contar antes de tocar;compás de entrada;claqueta
b-midi@Escribe las notas que tocas en un teclado conectado a la computadora.@teclado midi;entrada midi;conectar teclado;teclado controlador;conectar el piano digital
b-ajustes-tocar@Elige qué suena: repeticiones, acordes y el sonido al editar.@controles de reproducción;tocar repeticiones;tocar los acordes cifrados;sonido al editar;escuchar al editar;no toca las repeticiones
k-mover@Sube o baja la nota elegida: medio tono o, con Ctrl, una octava.@subir la nota;bajar la nota;mover la nota;una octava arriba;una octava abajo;cambiar la altura de la nota
k-dobrar@Reduce a la mitad o duplica la duración de las notas elegidas.@duplicar la duración;mitad de la duración;notas más largas;notas más cortas
k-ocultar@Oculta en el papel lo que está seleccionado, sin borrarlo. En la computadora, la tecla V.@ocultar;esconder;hacer invisible;ocultar el silencio;ocultar un elemento;ocultar nota;nota invisible
k-repetir@Copia el pasaje elegido y lo pega justo después.@repetir selección;repetir el compás;duplicar el pasaje;repetir lo seleccionado
k-pauta@Pasa las notas al pentagrama de arriba o de abajo, con la misma barra.@mover al pentagrama de arriba;mover al pentagrama de abajo;notas entre los dos pentagramas;cruzar las manos
k-navegar@Se mueve por la partitura: página, comienzo y final.@página siguiente;página anterior;primera página;última página;ir al final;ir al comienzo
p-quebra@Pasa la música a la línea o a la página siguiente a partir de este compás.@salto de sistema;salto de línea;salto de página;salto de sección;pasar a otra línea;pasar a otra página;cambiar de renglón
p-travar@Mantiene los compases en la misma línea, o pasa uno a la línea vecina. Selecciona antes los compases.@bloquear sistema;fijar la línea;crear sistema desde la selección;mover compás al sistema siguiente;mover compás al sistema anterior
p-acidentes@Tiene todas las alteraciones. Las de cuarto de tono, los paréntesis y los corchetes están en el botón Más de la paleta.@alteraciones;alteración;accidentales;alteración de precaución;alteración de cortesía;alteración entre paréntesis;cuarto de tono;microtono
p-andamento@Hace que la música acelere o se retrase poco a poco, o vuelva al tempo: rit., accel., a tempo.@ritardando;rallentando;accelerando;rit;rall;accel;a tempo;tempo primo;frenar poco a poco;acelerar poco a poco;modulación métrica
p-tecnica@Escribe la manera de tocar: pizz., arco, con sordina.@pizzicato;pizz;volver al arco;sordina;con sordina;col legno;sul ponticello;técnica de ejecución
p-altura@Pone dos octavas arriba o abajo, y la tesitura: la nota más grave y la más aguda.@15ma;dos octavas arriba;dos octavas abajo;22ma;tesitura;ámbito;nota más grave y más aguda
p-digitacoes@Pone el número de la cuerda y los dedos de la guitarra: p, i, m, a.@número de cuerda;cuerda;cuerda dentro de un círculo;p i m a;dedos de la mano derecha de la guitarra;posición de pulgar
p-cabecas@Cambia el dibujo de la cabeza de la nota: equis, rombo, triángulo.@cabeza de nota;cabezas de nota;nota con x;nota rombo;forma de la nota
p-ornamentos@Pone trino, mordente y grupeto.@adornos;ornamentos;trino;mordente;grupeto;adorno en la nota
p-acordeao@Pone los registros y signos del acordeón.@acordeón;registro del acordeón;bandoneón;concertina
p-colchetes@Une los pentagramas por la izquierda con llave o corchete.@llaves;corchetes;llave del piano;unir pentagramas;agrupar pentagramas;corchete a la izquierda
p-fermata@Mantiene la nota o el silencio más tiempo de lo que está escrito.@calderón;fermata;corona;poner calderón;mantener la nota sin contar;parar en la nota;ojo encima de la nota
p-respiracao@Marca dónde respirar o cortar el sonido: coma y cesura.@respiración;respiraciones;coma de respiración;cesura;dónde respirar
p-arpejo@Pone el arpegio del acorde y el glissando entre notas.@arpegio;glissando;portamento;acorde arpegiado;deslizar de una nota a otra
p-ornamentais@Pone notas pequeñas antes o después de la nota: acciaccatura, apoyatura.@notas de adorno;apoyatura;acciaccatura;mordente breve;nota pequeña antes de la nota;notita antes de la nota
p-tremolo@Repite la nota muy rápido, o alterna dos notas.@trémolo;redoble;rayitas en la plica
p-harpa@Pone el diagrama de los pedales del arpa.@arpa;pedales del arpa;diagrama de pedales
p-violao@Pone bend, cejilla, sordina de palma, palanca y otros signos de cuerdas.@signos de guitarra;bend;cejilla;ceja;palanca;hammer-on;pull-off;palm mute;capo;transporte de guitarra
p-gaita@Pone los adornos de la gaita.@gaita;gaita escocesa;adornos de gaita
p-sinos@Pone los signos de las campanillas de mano.@campanillas;campanas de mano;handbells
p-barra-ligacao@Junta o separa corcheas y notas más cortas.@barras de agrupación;barra de agrupación;barrado;unir corcheas;juntar corcheas;separar corcheas;sin barra;romper la barra
p-pedal@Marca dónde pisar y soltar el pedal del piano.@pedal;pedal del piano;ped;soltar el pedal;asterisco del pedal
p-linhas@Tiene las líneas que cubren un pasaje: trino, texto, dejar sonar, vibrato.@líneas;línea de trino;línea de texto;línea punteada;dejar sonar;vibrato
p-adicionar@Muestra las paletas que todavía no están en el panel, crea la tuya y busca un signo.@agregar paletas;más paletas;crear paleta;paleta personalizada;buscar paletas
d-pauta@Cambia el pentagrama: número de líneas, tablatura, tamaño, nombre del instrumento.@propiedades del pentagrama;tablatura;tab;pentagrama más pequeño;líneas del pentagrama;nombre del instrumento;tipo de pentagrama
d-compasso@Cambia la duración real del compás, como en la anacrusa, y cómo se cuenta.@propiedades del compás;anacrusa;compás de anacrusa;antecompás;compás irregular;duración del compás;no contar el compás;compás más corto;compás con tiempos de más
d-imagem@Pone una imagen dentro de un marco. Si no hay marco, crea uno en Añadir > Marcos.@imagen;poner imagen;foto en la partitura;logo;dibujo
d-trocar@Cambia el instrumento de todo el pentagrama por otro.@reemplazar instrumento;cambiar el instrumento;cambiar instrumento;sustituir instrumento
d-som-acordes@Elige con qué instrumento suenan los símbolos de acorde: piano, órgano, guitarra, el mismo del pentagrama u otro. También en las Propiedades del símbolo de acorde y en el Mezclador.@sonido de los acordes;instrumento de los acordes;cambiar el instrumento de los acordes;cambiar el sonido de los acordes;acordes en el órgano;acordes con sonido de órgano;acordes con otro sonido;cifrados con otro sonido;acordes en la guitarra;tocar los acordes con otro instrumento;los acordes suenan como piano;timbre de los acordes
d-kit@Elige la línea, la cabeza y la tecla de cada pieza de la percusión.@personalizar kit;editar batería;mapa de batería;línea de cada tambor;cargar batería
d-cordas@Cambia la afinación de las cuerdas de la guitarra o del bajo.@afinación de cuerdas;afinación de la guitarra;afinación abierta;editar cuerdas;datos de las cuerdas
s-pautas-vazias@Oculta los pentagramas de los instrumentos que no tocan en ese sistema. Aparece sin nada seleccionado.@ocultar pentagramas vacíos;esconder pentagramas vacíos;pentagramas sin notas;esconder instrumento que no toca
s-espera@Junta varios compases de silencio en uno solo, con el número encima.@silencios agrupados;compases de espera;silencios de varios compases;juntar silencios;silencio múltiple
s-numeros@Muestra el número de los compases, en todos o solo al comienzo de las líneas, y elige dónde aparece. En una partitura convertida, «Numerar todos los compases» está debajo de ella; en el móvil, después de los otros avisos.@números de compás;número de compás;numerar compases;numeración de los compases;numerar todos los compases;número en todos los compases;un número en cada compás;contar los compases
b-movimentos@Numera los compases de cada movimiento desde el 1, en lugar de contar la partitura de principio a fin. Hace falta más de un movimiento: donde empieza otro, pon un Salto de sección. En una partitura convertida, la misma opción está debajo de ella.@numerar por movimiento;numerar los compases por movimiento;compases por movimiento;reiniciar la numeración;reiniciar la cuenta de los compases;volver al 1 en cada movimiento;cada movimiento empieza en el compás 1;numeración por movimiento
s-cabecalho@Escribe arriba y abajo en todas las páginas: número de página, título, derechos.@encabezado;pie de página;número de página;texto en todas las páginas;derechos de autor en el pie
s-swing@Hace que las corcheas suenen con swing.@swing;corcheas con swing;swing de jazz;jazz
s-fonte@Cambia el dibujo de las notas y de las letras de la partitura.@fuente musical;fuente de la partitura;tipo de letra;tipografía;dibujo de las notas;cambiar la fuente
s-nomes@Muestra, oculta o abrevia los nombres de los instrumentos a la izquierda del pentagrama.@nombres de los instrumentos;ocultar el nombre del instrumento;nombres a la izquierda del pentagrama;abreviar nombres
t-formatar@Cambia la letra del texto que estás escribiendo: negrita, cursiva, tamaño y fuente.@negrita;cursiva;subrayado;tamaño de la letra;fuente del texto;superíndice;subíndice
t-especiais@Pone símbolos de música dentro de un texto.@caracteres especiales;símbolo en el texto;nota dentro del texto;sostenido en el texto
t-estrofe@Empieza la segunda estrofa de la letra, debajo de la primera.@segunda estrofa;segundo verso;varias estrofas;añadir estrofa;tercera estrofa
t-melisma@Separa sílabas con guion y estira una sílaba sobre varias notas con la línea.@melisma;guion en la letra;separar sílabas;línea de extensión;sílaba en varias notas
t-espaco@Pone un espacio dentro de la sílaba, sin pasar a la nota siguiente: Ctrl+Espacio, u Option+Espacio en Mac. El espacio solo pasa a la nota siguiente; Mayús+Espacio vuelve a la anterior.@espacio en la letra;espacio en la sílaba;espacio sin avanzar;dos palabras en la misma nota;dos sílabas en la misma nota;sinalefa
pr-cor@Cambia el color de lo que está seleccionado.@color;colorear;cambiar el color;nota de color;pintar;color de la nota
pr-pequena@Deja la nota más pequeña, como en las notas guía.@nota pequeña;notas guía;nota más chica;cabeza de nota pequeña;tamaño menor
f-idioma@Cambia el idioma de Melodraft.@idioma;lengua;cambiar el idioma;poner en español;language
f-atalhos@Muestra y cambia las teclas de cada función.@atajos;atajos de teclado;teclas rápidas;cambiar atajo
f-aparencia@Cambia el tema claro u oscuro, los colores y el tamaño de las letras de la aplicación.@tema;tema oscuro;modo oscuro;modo noche;alto contraste;apariencia de la aplicación
f-autosave@Guarda sola, cada cierto número de minutos, una copia en este dispositivo de lo que aún no se ha guardado.@guardado automático;guardar automáticamente;guardar solo;autoguardado
a-novidades@Cuenta qué cambió en Melodraft en cada versión.@novedades;qué cambió;qué hay de nuevo;nueva versión;versión de la aplicación;historial de versiones;actualizaciones
a-vitrine@Abre, en otra pestaña, la página donde músicos, profesores, bandas, escuelas y lutieres publican su propio perfil. Solo quien publica crea una cuenta.@vitrine;promocionar mi trabajo;promocionar mi banda;publicar mi perfil;encontrar un profesor de música;encontrar músicos
a-apoiar@Ayuda a mantener Melodraft en línea, con cualquier valor.@apoyar;donar;donación;contribuir
a-original@Muestra la foto o el PDF convertido al lado de la partitura.@original;ver la foto original;comparar con el pdf;foto al lado
a-conferir@Lista los compases que la conversión pudo haber leído mal.@revisar;errores de la conversión;compases dudosos;notas dudosas
a-gravar-aba@Graba el sonido de una pestaña del navegador y escribe la partitura. Solo en Chrome y Edge de la computadora. Puede equivocarse en algunas notas.@grabar el sonido de una pestaña;sonido del navegador;grabar el sonido de un video
a-instalar@Pone Melodraft como aplicación en el dispositivo.@instalar;instalar la app;aplicación;icono en la pantalla;usar sin internet
`;

/** Every name that is not a menu's: English = Spanish. A name of the app (a palette, a page, a button) is the one it shows. */
const NAMES = `
Palettes=Paletas
Clefs=Claves
Key signatures=Armaduras
Time signatures=Indicaciones de compás
Repeats & jumps=Repeticiones y saltos
Barlines=Barras de compás
Articulations=Articulaciones
Note bar=Barra de notas
Draw=Dibujar
Draw with the pen=Dibujar con el lápiz
Sharp=Sostenido
Flat=Bemol
Rest=Silencio
Augmentation dot=Puntillo
Tie=Ligadura de prolongación
Top bar=Barra de arriba
Play=Reproducir
Metronome=Metrónomo
Edit=Editar
Paste half duration or Paste double duration=Pegar a mitad de duración o Pegar a doble duración
Paste at half or double length=Pegar a la mitad o al doble de duración
Right-click a note=Clic derecho en la nota
Select=Seleccionar
Hold a finger on the note=Mantener el dedo en la nota
Select similar=Seleccionar similares
Similar=Similar
Similar on this staff=Similar en este pentagrama
More…=Más…
View=Ver
Toolbars=Barras de Herramientas
Show=Mostrar
Show what is not printed=Mostrar lo que no se imprime
Bottom bar=Barra de abajo
Page view=Vista de página
☰=☰
View mode=Tipo de vista
Continuous view (horizontal)=Vista contínua (horizontal)
Continuous view (vertical)=Vista contínua (vertical)
Zoom=Zoom
Pinch the score with two fingers=Dos dedos en la partitura, abriendo o cerrando
Zoom in=Aumentar zoom
Zoom out=Reducir zoom
Page width=Ancho de página
Whole page=Página completa
Two pages=Dos páginas
Concert pitch=Afinación de concierto
Add=Añadir
Notes=Notas
Intervals=Intervalos
Tuplets=Grupos irregulares
Measures=Compases
Frames=Marcos
Stretch=Anchura de compases
C to B=C a B
Notes by letter=Notas por su letra
Add C to chord=Añadir Do al acorde
Add to chord=Añadir al acorde
Format=Formato
Reset shapes and positions=Restablecer formas y posiciones
Reset=Restablecer
Load style… or Save style…=Cargar estilo… o Guardar estilo…
Load or save style=Cargar o guardar estilo
Tools=Herramientas
Voices=Voces
Exchange voices=Intercambiar voces
Fill with slashes=Rellenar con barras
Slash notation=Barras de ritmo
Enharmonic spelling=Notación enarmónica
Duration=Duración
Note duration=Duración de la nota
Whole note=Redonda
Half note=Blanca
Quarter note=Negra
Eighth note=Corchea
16th note=Semicorchea
32nd note=Fusa
64th note=Semifusa
Double whole note=Cuadrada
Customize toolbar=Personalizar barra de herramientas
Longa=Longa
Natural=Becuadro
Double sharp and double flat=Doble sostenido y doble bemol
Double sharp=Doble sostenido
Double flat=Doble bemol
Voice 1=Voz 1
Voice 2=Voz 2
Voice 3=Voz 3
Voice 4=Voz 4
Flip direction=Invertir dirección
Input by note name or Input by duration=Entrada por nombre de nota o Entrada por duración
Input modes=Modos de entrada
Input by note name=Entrada por nombre de nota
Input by duration=Entrada por duración
Rhythm only (not pitch)=Solo rítmos (no alturas)
Re-pitch existing notes=Reafinar notas existentes
Real-time (metronome)=Tiempo real (metrónomo)
Real-time (foot pedal)=Tiempo real (pedal)
Insert=Insertar
Loop playback=Reproducción en bucle
Set loop marker left=Marcar inicio para reproducción en bucle
Playback settings=Controles de reproducción
Set loop marker right=Marcar final para reproducción en bucle
Rewind=Retroceder
Tempo and playback speed=Tempo y velocidad de reproducción
Playback speed=Velocidad de reproducción
Enable count-in when playing=Activar cuenta inicial antes de reproducir
Count-in=Cuenta inicial
Enable MIDI input=Activar la entrada MIDI
MIDI keyboard=Teclado MIDI
Audio & MIDI=Audio & MIDI
Preferences…=Preferencias…
Written pitch=Afinación como se escribe
MIDI input pitch=Afinación de entrada MIDI
Sounding pitch=Afinación como suena
Play repeats=Reproducir repeticiones
Play chord symbols=Reproducir símbolos de acorde
Hear playback when editing=Reproducir audio durante la edición
Pan score automatically=Desplazar la partitura automáticamente
Keyboard=Teclado
↑ and ↓ arrows=Flechas ↑ y ↓
Arrows=Flechas
Move the note up or down=Subir o bajar la nota
Up=Subir
Down=Bajar
Up octave=Subir una octava
Down octave=Bajar una octava
Q or W=Q o W
Double or halve the duration=Duplicar o reducir la duración
Double duration=Doble duración
Halve duration=Reducir a la mitad duración
Properties=Propiedades
General=General
Visible=Visible
Hide=Ocultar
R=R
Copy and then Paste=Copiar y después Pegar
Repeat selection=Repetir selección
Ctrl+Shift+↑ or ↓=Ctrl+Shift+↑ o ↓
Cut and then Paste=Cortar y después Pegar
Move to another staff=Mover a otro pentagrama
Move to staff above=Mover al pentagrama de arriba
Move to staff below=Mover al pentagrama de abajo
Home, End, Page Up and Page Down=Inicio, Fin, Re Pág y Av Pág
Drag the score with a finger=Arrastrar la partitura con el dedo
Move through the pages=Moverse por las páginas
Layout=Diseño
Line and page breaks=Saltos de línea y de página
System break=Salto de sistema
Page break=Salto de página
Section break=Salto de sección
Move to system=Mover al sistema
Keep measures on a line=Mantener compases en la línea
Move measure(s) to previous system=Mover compás(es) al sistema anterior
Move measure(s) to next system=Mover compás(es) al siguiente sistema
Lock selected system=Bloquear el sistema seleccionado
Create system from selection=Crear sistema desde la selección
Accidentals=Alteraciones
Add parentheses to element=Agregar paréntesis al elemento
More=Más
Add brackets to accidental=Añadir corchete a la alteración
Tempo=Tempo
rit., accel. and a tempo=rit., accel. y a tempo
rit.=rit.
rall.=rall.
accel.=accel.
a tempo=a tempo
Metric modulation=Modulación métrica
Text=Texto
Pizzicato, arco and mute=Pizzicato, arco y sordina
Pizzicato=Pizzicato
Arco=Arco
With a mute=Con sordina
Pitch=Altura
Two octaves and ambitus=Dos octavas y tesitura
15ma alta=15ma alta
15ma bassa=15ma baja
Ambitus=Tesitura
Add palettes=Agregar paletas
Fingerings=Digitaciones
String number and guitar fingers=Número de cuerda y dedos de la guitarra
String number=Número de cuerda
Noteheads=Cabezas de nota
Ornaments=Adornos
Accordion=Acordeón
Brackets=Llaves
Breaths & pauses=Respiraciones y pausas
Fermata=Calderón
Short fermata=Calderón corto
Long fermata=Calderón largo
Arpeggios & glissandos=Arpegios y glissandos
Grace notes=Notas de adorno
Tremolos=Trémolos
Harp=Arpa
Guitar=Guitarra
Standard bend=Bend estándar
Pre-bend=Pre-bend
Grace note bend=Bend de nota de adorno
Slight bend=Ligero bend
Dive=Dive
Dip=Dip
Scoop=Scoop
Capo=Capo
Barré line=Línea barré
Palm mute=Sordina de palma
Bagpipe embellishments=Ornamentación de gaita
Handbells=Campanillas
Beam properties=Barras de agrupación
Beams=Barras de agrupación
Auto beam=Barra de agrupación de notas automática
No beam=Sin agrupar
Join beams=Unir corchetes
Break beam left=Dividir barrado izquierda
Piano pedal=Pedal del piano
Pedal (with ped and line)=Pedal (con símbolo y línea)
Pedal (with ped and asterisk)=Pedal (con símbolo y asterisco)
Pedal (straight hooks)=Pedal (con corchete)
Lines=Líneas
Create custom palette=Crear paleta personalizada
Search palettes=Buscar paletas
Right-click a measure=Clic derecho en el compás
Staff/Part properties…=Propiedades de pentagrama/parte…
Hold a finger on the measure=Mantener el dedo en el compás
Staff properties=Propiedades del pentagrama
Measure properties…=Propiedades del compás…
Measure properties=Propiedades del compás
Right-click a frame=Clic derecho en un marco
Image=Imagen
Hold a finger on a frame=Mantener el dedo en un marco
The instrument's cog=Engranaje del instrumento
Sound of the chords=Sonido de los acordes
Replace instrument=Reemplazar instrumento
Right-click a percussion measure=Clic derecho en un compás de percusión
Customize kit…=Paquete de personalización…
Hold a finger on a percussion measure=Mantener el dedo en un compás de percusión
Customize kit=Paquete de personalización
String tunings=Afines de cuerdas
Score appearance=Apariencia de la partitura
Automatically hide all empty staves=Ocultar automáticamente todos los pentagramas vacíos
Hide empty staves=Ocultar los pentagramas vacíos
Style=Estilo
Rests=Silencios
Multimeasure rests=Silencios agrupados
Measure numbers=Números de compás
Header & footer=Encabezado y pie de página
Score=Partitura
Swing settings=Configuración de Swing
Swing=Swing
Score font=Fuente de la partitura
Instrument names=Nombres de instrumento
Text bar=Barra de texto
Bold, italic, size=Negrita, cursiva, tamaño
Bold, italic and size=Negrita, cursiva y tamaño
Bold face=Negrita
Italic=Cursiva
Underline=Subrayado
Strikethrough=Tachado
Subscript=Subíndice
Superscript=Superíndice
Insert special characters…=Insertar caracteres especiales…
Special characters=Caracteres especiales
While writing lyrics=Al escribir la letra
Enter=Enter
Second verse=Segunda estrofa
Hyphen or underscore=Guion o guion bajo
Lyrics hyphen and line=Guion y línea de la letra
Space in syllable=Espacio en la sílaba
Appearance=Apariencia
Color=Color
Cue size=Nota guía
Language=Idioma
Shortcuts=Atajos del teclado
Keyboard shortcuts=Atajos del teclado
App appearance=Apariencia de la aplicación
Save & publish=Guardar y publicar
Auto save=Guardado automático
Help=Ayuda
Home=Inicio
What’s new=Novedades
Number measures by movement=Numerar los compases por movimiento
Support us=Apoyar
Vitrine, the musicians’ page=Vitrine de músicos
Vitrine=Vitrine
Support Melodraft=Apoya a Melodraft
Side bar (at the bottom on a phone)=Barra lateral (abajo, en el teléfono)
Original=Original
Open from the cloud…=Abrir de la nube…
How it works=Cómo funciona
Google Drive and OneDrive: how it works=Google Drive y OneDrive: cómo funciona
Original beside the score=Original al lado
Review=Revisar
Review the conversion=Revisar la conversión
File=Archivo
Convert file…=Convert file…
Record a tab=Grabar una pestaña
Browser menu=Menú del navegador
Install Melodraft=Instalar Melodraft
`;

const set = (text: string) => new Set(text.split(' '));

const spanish: AskOther = {
  says: SAYS,
  names: NAMES,
  words: {
    empty: set(
      'a al ante o u el la lo los las un una unos unas de del en y e que cual cuales con para pa por si se yo me mi mis tu tus te su sus ' +
        'quiero queria quisiera necesito gustaria como hago hacer haz hacerlo puedo poder puede consigo hay tener tengo tiene donde esta estan queda ' +
        'poner pongo pon ponle poniendo colocar coloco agregar agrego agrega anadir anado anade insertar escribir escribo usar uso ' +
        'eso esto este esta ese esa estos estas aqui aca ahi alli alla favor porfa ayuda ayudame dime debo hace es son sea no ya algo coloca escribe pone ponga pongan necesita tienen quieren quede va van falta notacion ir',
    ),
    around: set(
      'nota notas partitura cancion musica obra piano guitarra violin flauta teclado alumno alumnos alumna alumnas estudiante estudiantes ' +
        'nino ninos mano derecha izquierda',
    ),
    deletes: /^(borr|quit|elimin|supr|sac[aoáu]|saq|limpi)/,
    stem: (word) =>
      word.length < 4
        ? word
        : word
            .replace(/(it[oa]s?)$/, 'o')
            .replace(/(ciones|cion)$/, 'ca')
            .replace(/(ones|on)$/, 'o')
            .replace(/ces$/, 'z')
            .replace(/([lnrdjs])es$/, '$1')
            .replace(/([aeiou])s$/, '$1')
            .replace(/(ando|iendo|arlo|arla|arle|erlo|irlo)$/, '')
            .replace(/[aeio]r?$/, '') || word,
  },
  texts: {
    title: '¿Qué quieres hacer en Melodraft?',
    clear: 'Borrar',
    close: 'Cerrar',
    begin: 'Encuentra una función de Melodraft',
    beginHint: 'Escribe a tu manera lo que quieres hacer, aunque no sepas el nombre exacto. No es una búsqueda en internet: aquí solo aparecen funciones de Melodraft.',
    examples: ['está muy alto para mi voz', 'el piano suena más fuerte que la voz', 'cada músico con su hoja', 'cada do de un color para los alumnos', 'quiero marcar los dedos', 'borrar un compás'],
    menuCalls: (text) => `Así llama el menú a “${text}”.`,
    menuSame: 'Ya conoces el nombre que está en el menú.',
    menuName: 'Este es el nombre que está en el menú.',
    which: '¿Cuál de ellos quieres?',
    seeAll: (name) => `Ver todo de ${name}`,
    where: 'Dónde está',
    whereMenu: 'Dónde está: empieza en',
    menuButton: 'Menú',
    pencil: 'Lápiz (arriba)',
    more: 'Más',
    useNow: 'Usar ahora',
    openPalette: 'Abrir la paleta',
    openPanel: 'Abrir el panel',
    open: 'Abrir',
    showInMenu: 'Mostrar en el menú',
    needScore: 'Para usarlo, abre primero una partitura.',
    needSelection: 'Para usarlo, selecciona primero en la partitura dónde lo quieres.',
    notNow: (why) => `Ahora no se puede usar: ${why}`,
    not: '¿No era esto?',
    themesTitle: 'Elige un tema',
    themesHint: 'Las funciones están separadas por lo que hacen.',
    maybe: 'Puede ser una de estas',
    maybeOne: '¿Será esto?',
    maybeHint: (text) => `“${text}” sirve para más de una función. ¿Cuál quieres?`,
    maybeOneHint: (text) => `No sé si entendí bien “${text}”.`,
    maybeModel: 'No sé bien qué quisiste decir. ¿Es alguna de estas funciones de Melodraft?',
    near: 'Lo más parecido en Melodraft',
    nearHint: 'No sé si es esto. Aquí solo aparecen funciones de Melodraft: las preguntas sobre otros temas no tienen respuesta.',
    deleting: 'Para borrar, selecciona lo que está en la partitura y usa Eliminar.',
    none: 'Ninguna de estas',
    back: 'Volver a las opciones',
    backThemes: 'Volver a los temas',
    cannot: 'Eso Melodraft no lo hace',
    canInstead: 'Lo que sí puedes hacer',
    unknown: 'No encontré esto en Melodraft',
    unknownHint: (text) => `Aquí solo se encuentran funciones de Melodraft, y ninguna corresponde a “${text}”. Prueba con otras palabras, o elige un tema.`,
    saidSure: (name) => `Encontré: ${name}.`,
    saidMaybe: (n) => `${n} opciones.`,
    modelReady: 'Aquí responde una IA.',
    modelReadyMore: 'Solo conoce las funciones de Melodraft, y puede equivocarse. Funciona en este dispositivo: nada de lo que escribes aquí se envía.',
    modelComing: (part) => (part ? `Descargando la IA (18 MB, solo la primera vez): ${part}%` : 'Abriendo la IA…'),
    modelComingMore: 'Mientras llega, responde un diccionario.',
    modelFailed: 'La IA no se abrió esta vez.',
    modelFailedMore: 'Está respondiendo un diccionario. Abre la búsqueda de nuevo para intentarlo otra vez.',
    themes: {
      notas: 'Escribir notas', texto: 'Texto, letra y acordes', sinais: 'Signos y expresión', compassos: 'Compases y tonalidad', som: 'Sonido',
      tela: 'Pantalla y paneles', trocar: 'Mover y corregir', app: 'Ayuda y ajustes', pagina: 'Aspecto de la página', arquivo: 'Abrir, guardar e imprimir',
    },
  },
};
export default spanish;
