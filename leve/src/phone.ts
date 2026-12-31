/** A phone, held upright or on its side, as style.css has it (items L9i and L23z): without the status bar, with the note input
 *  bar at the bottom of the screen, and with the choice of how to write in the pencil at the top (item L73) */
export const onPhone = matchMedia('(max-width: 600px), (min-width: 601px) and (max-height: 500px) and (pointer: coarse)');
/** The three ways to write hang from the pencil on a wider screen too, where they would take a duration's place (item L71c) */
export const inPencil = (): boolean => !!document.querySelector('.app[data-pencil]');
